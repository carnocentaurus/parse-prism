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
            description: "The name of the company or entity that issued the document. Return an empty string if unavailable."
        },
        customerName: {
            type: Type.STRING,
            description: "The name of the customer, buyer, or recipient. Return an empty string if unavailable."
        },
        docDate: {
            type: Type.STRING,
            description: "The date the document was issued, formatted as YYYY-MM-DD if possible. Return an empty string if unavailable."
        },
        documentType: {
            type: Type.STRING,
            description: "Classify the document as 'invoice' or 'receipt'. Return an empty string if it cannot be confidently classified."
        },
        totalAmount: {
            type: Type.NUMBER,
            description: "The final grand total amount payable or paid, after applicable taxes and discounts. Return 0 if unavailable."
        },
        currency: {
            type: Type.STRING,
            description: "The ISO 4217 currency code used in the document (e.g., PHP, USD, EUR). Identify it from currency symbols, codes, or explicit text. Do not guess; return an empty string if uncertain."
        },
        subtotal: {
            type: Type.NUMBER,
            description: "The subtotal before taxes and discounts, as explicitly stated or reliably calculated from the document. Return 0 if unavailable."
        },
        discount: {
            type: Type.NUMBER,
            description: "The total monetary discount applied to the transaction. Return 0 if no discount is present or the amount is unavailable."
        },
        taxAmount: {
            type: Type.NUMBER,
            description: "The total tax amount, including VAT or sales tax. Return 0 if unavailable."
        },
        paymentMethod: {
            type: Type.STRING,
            description: "The payment method used, such as cash, credit card, debit card, bank transfer, or e-wallet. Return an empty string if unavailable."
        },
        invoiceOrRefNum: {
            type: Type.STRING,
            description: "The invoice number, receipt ID, or transaction reference. Return an empty string if unavailable."
        },
        lineItems: {
            type: Type.ARRAY,
            description: "Individual products or services listed in the transaction.",
            items: {
                type: Type.OBJECT,
                properties: {
                    description: {
                        type: Type.STRING,
                        description: "The name or description of the product or service."
                    },
                    quantity: {
                        type: Type.NUMBER,
                        description: "The number of units purchased. Return 0 if unavailable."
                    },
                    unitPrice: {
                        type: Type.NUMBER,
                        description: "The price per individual unit before multiplication by quantity. Return 0 if unavailable."
                    },
                    amount: {
                        type: Type.NUMBER,
                        description: "The total amount for this line item, accounting for its quantity and unit price."
                    }
                },
                required: ["description", "quantity", "unitPrice", "amount"]
            }
        },
        confidenceNotes: {
            type: Type.STRING,
            description: "Briefly identify blurry, ambiguous, missing, or potentially misinterpreted fields. Do not claim certainty when the extracted information is unreliable."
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
