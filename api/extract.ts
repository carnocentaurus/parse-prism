// api/extract.ts

import { GoogleGenAI, Type, type Schema } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

interface ExtractRequest {
    rawText?: string;
}

interface ExtractedDocData {
    vendorName: string;
    customerName: string;
    docDate: string;
    documentType: string;
    totalAmount: number;
    currency: string;
    subtotal: number;
    discount: number;
    taxAmount: number;
    paymentMethod: string;
    invoiceOrRefNum: string;
    lineItems: Array<{
        description: string;
        quantity: number;
        unitPrice: number;
        amount: number;
    }>;
    confidenceNotes: string;
}

const extractionSchema: Schema = {
    type: Type.OBJECT,
    properties: {
        vendorName: {
            type: Type.STRING,
            description: "The name of the company or entity that issued the document."
        },
        docDate: {
            type: Type.STRING,
            description: "The date the document was issued, formatted as YYYY-MM-DD if possible."
        },
        totalAmount: {
            type: Type.NUMBER,
            description: "The absolute grand total amount listed on the document."
        },
        currency: {
            type: Type.STRING,
            description: "The ISO 4217 currency code used in the document (e.g., PHP, USD, EUR). Identify it from currency symbols, codes, or explicit text. Do not assume a currency when it cannot be determined; return an empty string."
        },
        taxAmount: {
            type: Type.NUMBER,
            description: "The total tax amount, listed (VAT, Sales Tax, etc.). Return 0 if not found."
        },
        invoiceOrRefNum: {
            type: Type.STRING,
            description: "The invoice number, receipt ID, or contract reference string."
        },
        lineItems: {
            type: Type.ARRAY,
            description: "Individual breakdown items listed in the transaction grid.",
            items: {
                type: Type.OBJECT,
                properties: {
                    description: {
                        type: Type.STRING,
                        description: "Name or description of the item/service."
                    },
                    amount: {
                        type: Type.NUMBER,
                        description: "The cost/total for this specific line item."
                    }
                },
                required: ["description", "amount"]
            }
        },
        confidenceNotes: {
            type: Type.STRING,
            description: "Brief note if any data fields were blurry, ambiguous, or missing from the text."
        }
    },
    required: ["vendorName", "totalAmount", "currency"] as const
};

export default {
   async fetch(request: Request): Promise<Response> {
        if (request.method !== "POST") {
            return Response.json(
                { error: "Method not allowed." },
                { status: 405 }
            );
        }

        if (!apiKey || !ai) {
            return Response.json(
                { error: "Gemini API key is not configured on the server." },
                { status: 500 }
            );
        }

        try {
            const body = await request.json() as ExtractRequest;
            const rawText = body.rawText;

            if (typeof rawText !== "string" || !rawText.trim()) {
                return Response.json(
                    { error: "A non-empty rawText string is required." },
                    { status: 400 }
                );
            }

            const response = await ai.models.generateContent({
                model: "gemini-3.5-flash-lite",
                contents: `
                    Analyze this extracted document text block and accurately extract the structured transaction details.

                    CURRENCY IDENTIFICATION RULES:
                    - Return the ISO 4217 currency code when the currency is clearly identifiable.
                    - Give priority to explicit currency codes and currency names (e.g., PHP, USD, EUR, Philippine Peso, US Dollar).
                    - Currency symbols may be misrecognized by OCR. Do not automatically assume that a symbol such as $, £, or ¥ was recognized correctly.
                    - Do not infer a currency solely from the vendor name, document language, or presumed country.
                    - If the currency symbol is ambiguous and no other reliable evidence identifies the currency, return an empty string.
                    - Never invent or guess a currency code.

                    DOCUMENT TEXT:
                    ${rawText}`,
                config: {
                    responseMimeType: "application/json",
                    responseSchema: extractionSchema,
                    temperature: 0.1
                }
            });

            if (!response.text) {
                throw new Error("The AI returned an empty response.");
            }

            const result = JSON.parse(response.text) as ExtractedDocData;

            return Response.json(result);
        } catch (error) {
            console.error("Gemini extraction failure:", error);

            return Response.json(
                { error: "AI processing failed. Please try again." },
                { status: 500 }
            );
        }
    }
};
