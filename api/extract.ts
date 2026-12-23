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

function isExtractedDocData(data: unknown): data is ExtractedDocData {
    if (typeof data !== "object" || data === null) {
        return false;
    }

    const result = data as Record<string, unknown>;

    const stringFields = [
        "vendorName",
        "customerName",
        "docDate",
        "documentType",
        "currency",
        "paymentMethod",
        "invoiceOrRefNum",
        "confidenceNotes"
    ];

    const numberFields = [
        "totalAmount",
        "subtotal",
        "discount",
        "taxAmount"
    ];

    if (!stringFields.every(field => typeof result[field] === "string")) {
        return false;
    }

    if (!numberFields.every(field =>
        typeof result[field] === "number" &&
        Number.isFinite(result[field])
    )) {
        return false;
    }

    if (!Array.isArray(result.lineItems)) {
        return false;
    }

    return result.lineItems.every((item: unknown) => {
        if (typeof item !== "object" || item === null) {
            return false;
        }

        const lineItem = item as Record<string, unknown>;

        return (
            typeof lineItem.description === "string" &&
            typeof lineItem.quantity === "number" &&
            Number.isFinite(lineItem.quantity) &&
            typeof lineItem.unitPrice === "number" &&
            Number.isFinite(lineItem.unitPrice) &&
            typeof lineItem.amount === "number" &&
            Number.isFinite(lineItem.amount)
        );
    });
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

        const contentLength = Number(request.headers.get("content-length") || 0);

        if (contentLength > 1_000_000) {
            return Response.json(
                { error: "Request body is too large. Maximum size is 1 MB." },
                { status: 413 }
            );
        }

        try {
            if (!request.body) {
                return Response.json(
                    { error: "Request body is required." },
                    { status: 400 }
                );
            }

            const reader = request.body.getReader();
            const chunks: Uint8Array[] = [];
            let totalBytes = 0;

            while (true) {
                const { done, value } = await reader.read();

                if (done) break;

                totalBytes += value.length;

                if (totalBytes > 1_000_000) {
                    await reader.cancel();

                    return Response.json(
                        { error: "Request body is too large. Maximum size is 1 MB." },
                        { status: 413 }
                    );
                }

                chunks.push(value);
            }

            const bodyBytes = new Uint8Array(totalBytes);
            let offset = 0;

            for (const chunk of chunks) {
                bodyBytes.set(chunk, offset);
                offset += chunk.length;
            }

            const bodyText = new TextDecoder().decode(bodyBytes);

            let body: ExtractRequest;

            try {
                body = JSON.parse(bodyText) as ExtractRequest;
            } catch {
                return Response.json(
                    { error: "Invalid JSON request body." },
                    { status: 400 }
                );
            }
            
            const rawText = body.rawText;

            if (typeof rawText !== "string" || !rawText.trim()) {
                return Response.json(
                    { error: "A non-empty rawText string is required." },
                    { status: 400 }
                );
            }

            if (rawText.length > 900_000) {
                return Response.json(
                    { error: "Extracted text is too long. Maximum length is 900,000 characters." },
                    { status: 413 }
                );
            }

            const response = await ai.models.generateContent({
                model: "gemini-3.5-flash-lite",
                contents: `
                    Analyze the extracted document text and accurately identify the structured transaction details.

                    GENERAL EXTRACTION RULES:
                    - Extract only information supported by the document text.
                    - Do not invent, assume, or guess missing information.
                    - Return empty strings for unavailable text fields.
                    - Return 0 for unavailable numerical fields.
                    - Preserve the original meaning of descriptions and names.
                    - Correct obvious OCR character errors only when the intended value is clear.
                    - If a field is ambiguous or potentially misread, mention it in confidenceNotes.

                    DOCUMENT TYPE IDENTIFICATION:
                    - Classify the document as either "invoice" or "receipt".
                    - An invoice generally requests payment or records an amount due.
                    - A receipt generally confirms that payment has been made.
                    - Use the document's actual content and labels to determine its type.
                    - If classification is uncertain, return an empty string.

                    CUSTOMER AND VENDOR IDENTIFICATION:
                    - vendorName is the business or entity issuing the document.
                    - customerName is the buyer, client, or recipient.
                    - Do not confuse the vendor with the customer.
                    - Return an empty string if either party cannot be identified.

                    CURRENCY IDENTIFICATION RULES:
                    - Return the ISO 4217 currency code when the currency is clearly identifiable.
                    - Give priority to explicit currency codes and currency names (e.g., PHP, USD, EUR, Philippine Peso, US Dollar).
                    - Currency symbols may be misrecognized by OCR. Do not automatically assume that a symbol such as $, £, or ¥ was recognized correctly.
                    - Do not infer a currency solely from the vendor name, document language, or presumed country.
                    - If the currency symbol is ambiguous and no other reliable evidence identifies the currency, return an empty string.
                    - Never invent or guess a currency code.

                    FINANCIAL AMOUNT RULES:
                    - totalAmount represents the final grand total payable or paid.
                    - subtotal represents the amount before taxes and discounts.
                    - discount represents the total monetary discount applied to the transaction.
                    - taxAmount represents the total tax collected or charged.
                    - Extract explicitly stated amounts whenever available.
                    - Do not confuse subtotal, tax, discount, and grand total.
                    - Do not add taxes or discounts twice.
                    - If a financial field is not explicitly available, return 0 rather than guessing.
                    - Only calculate an amount when the necessary source values are available and the calculation is straightforward.
                    - Ensure the extracted amounts are consistent with the document whenever possible.

                    LINE ITEM RULES:
                    - Extract each individual product or service listed in the transaction.
                    - description represents the product or service name.
                    - quantity represents the number of units purchased.
                    - unitPrice represents the price per individual unit.
                    - amount represents the total cost of that specific line item.
                    - When quantity and unit price are available, verify that amount is consistent with their multiplication.
                    - Do not mistake a line item's total amount for its unit price.
                    - Do not assume quantity is 1 when it is not shown; return 0 if unavailable.
                    - Preserve meaningful item descriptions and their identifying details.
                    - Do not combine separate line items.

                    PAYMENT METHOD RULES:
                    - Extract the payment method only when explicitly indicated.
                    - Examples include cash, credit card, debit card, bank transfer, and e-wallet.
                    - Do not infer payment completion from the presence of a grand total.
                    - Return an empty string if the payment method is unavailable.

                    REFERENCE NUMBER AND DATE RULES:
                    - Extract the invoice number, receipt number, or transaction reference when available.
                    - Format dates as YYYY-MM-DD whenever the original date is unambiguous.
                    - Do not invent missing date components.

                    CONFIDENCE NOTES:
                    - Briefly mention missing, blurry, ambiguous, or potentially misinterpreted information.
                    - Highlight important inconsistencies between financial amounts when detected.
                    - Do not claim that extraction is fully accurate when uncertainty exists.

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

            const result: unknown = JSON.parse(response.text);

            if (!isExtractedDocData(result)) {
                console.error("Gemini returned data with an invalid structure.");

                return Response.json(
                    { error: "AI returned an invalid response. Please try again." },
                    { status: 502 }
                );
            }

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
