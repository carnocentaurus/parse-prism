// src/services/geminiService.ts

// ts type for extracted data blueprint
export interface ExtractedDocData {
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

// sends raw doc text to the serverless endpoint and retrieves structured json data
export async function structureTextWithAI(rawText: string): Promise<ExtractedDocData> {
    try {
        const response = await fetch("/api/extract", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ rawText })
        });

        const result: unknown = await response.json().catch(() => null);

        if (!response.ok) {
            const errorMessage =
                typeof result === "object" &&
                result !== null &&
                "error" in result &&
                typeof result.error === "string"
                    ? result.error
                    : "AI processing failed.";

            throw new Error(errorMessage);
        }

        if (typeof result !== "object" || result === null) {
            throw new Error("The server returned an invalid response.");
        }

        return result as ExtractedDocData;
    }
    catch (error) {
        const message = error instanceof Error
            ? error.message
            : "An unexpected error occurred.";

        alert(`Gemini extraction failure: ${message}`);
        throw new Error(`AI processing failed: ${message}`);
    }
}
