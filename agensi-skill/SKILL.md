
---
name: invoice-receipt-extractor
description: Extract structured financial data from digital, scanned, and mixed PDF invoices and receipts. Use when an AI agent needs to read an invoice or receipt PDF and convert its contents into structured JSON.
---

# Invoice and Receipt Extractor

Extract information from PDF invoices and receipts and convert it into structured JSON.

## Purpose

This skill helps AI agents process invoice and receipt PDFs, including:

- Digital PDFs containing selectable text.
- Scanned PDFs containing images of documents.
- Mixed PDFs containing both digital and scanned pages.

The skill uses a Python extraction script to retrieve document text. The AI agent then interprets the extracted text and structures the information into JSON.

## Extraction Workflow

When a user provides an invoice or receipt PDF, follow these steps:

### 1. Identify the Input

- Locate the PDF file provided by the user.
- Pass the provided file to the extraction script. The script attempts to open it using PyMuPDF and reports an error if processing fails.
- Do not modify or overwrite the original document.

### 2. Extract the Document Text

- Retrieve the `extract_pdf.py` script from the skill's bundled files.
- Write the script's contents unchanged to a temporary Python file in the user's execution environment.
- Do not assume that `extract_pdf.py` already exists in the user's project directory.
- Execute the temporary script using Python, passing the user's PDF file path as the command-line argument.
- Capture the script's standard output and standard error.
- The script automatically determines whether each page requires digital text extraction or OCR.
- Preserve the extracted text and page labels for the next stage.
- Remove the temporary script created for this execution after processing. Do not delete or modify any pre-existing files.

### 3. Interpret the Extracted Text

- Determine whether the document is an invoice or receipt.
- Identify the vendor, document date, reference number, monetary amounts, taxes, and individual line items.
- Distinguish between explicitly stated values and values that are missing or uncertain.
- Do not invent information that cannot be established from the extracted text.

### 4. Structure the Results

- Convert the extracted information into the JSON schema defined in this skill.
- Use appropriate data types for each field.
- Represent unavailable information as `null` or an empty array, as appropriate.
- Preserve the original currency and monetary values whenever they can be identified confidently.

### 5. Validate the Results

- Check that the extracted values are consistent with the source text.
- Verify arithmetic where possible, including line-item totals and tax amounts.
- Flag discrepancies, ambiguous symbols, and uncertain OCR results.
- Never silently correct or assume questionable values.

### 6. Return the Output

- Return valid JSON.
- Do not include explanatory prose inside the JSON object.
- Include uncertainty notes whenever information is incomplete, ambiguous, or inconsistent.
- Do not wrap the JSON output in Markdown code fences.
- Return exactly one JSON object, with no introductory or concluding prose.

## JSON Output Schema

Every extraction must follow this JSON structure:

```json
{
  "documentType": "invoice",
  "vendorName": "ABC Office Supplies",
  "documentDate": "2026-12-15",
  "referenceNumber": "INV-2026-001",
  "currency": null,
  "subtotal": null,
  "taxAmount": null,
  "totalAmount": 450.00,
  "lineItems": [
    {
      "description": "Bond Paper",
      "quantity": null,
      "unitPrice": null,
      "amount": 250.00
    },
    {
      "description": "Ballpen Set",
      "quantity": null,
      "unitPrice": null,
      "amount": 120.00
    },
    {
      "description": "Folder",
      "quantity": null,
      "unitPrice": null,
      "amount": 80.00
    }
  ],
  "uncertaintyNotes": [
    "Currency symbols were ambiguous in the OCR output.",
    "Subtotal was not explicitly stated.",
    "Tax amount was not explicitly stated."
  ]
}
```

### Field Definitions

| Field | Data type | Description |
|---|---|---|
| `documentType` | String or null | Must be `"invoice"` or `"receipt"`. Use `null` if the document type cannot be confidently determined. |
| `vendorName` | String or null | Name of the seller or service provider |
| `documentDate` | String or null | Date in YYYY-MM-DD format |
| `referenceNumber` | String or null | Invoice number, receipt number, or transaction reference |
| `currency` | String or null | ISO 4217 currency code, such as PHP or USD |
| `subtotal` | Number or null | Amount before taxes and additional charges |
| `taxAmount` | Number or null | Explicitly stated tax amount |
| `totalAmount` | Number or null | Final payable or paid amount |
| `lineItems` | Array | Individual products or services |
| `uncertaintyNotes` | Array of strings | Missing, ambiguous, or inconsistent information |

### Line Item Fields

| Field | Data type | Description |
|---|---|---|
| `description` | String | Product or service description |
| `quantity` | Number or null | Quantity purchased |
| `unitPrice` | Number or null | Price per unit |
| `amount` | Number or null | Total amount for the line item |

### Data Handling Rules

- Use `null` when a value cannot be confidently determined.
- Use an empty array (`[]`) when no line items or uncertainty notes exist.
- Monetary values must be numbers, not formatted strings.
- Do not assume that an unspecified tax amount is zero.
- Do not assume a currency based solely on the document's language or location.
- Preserve reference numbers exactly as printed.
- Do not calculate missing values and present them as explicitly extracted information.
- Use ISO 4217 currency codes only when the currency is identifiable with sufficient confidence.

## Uncertainty and Validation Rules

Accuracy takes priority over completeness. Never fabricate, silently assume, or present uncertain information as fact.

### 1. OCR Uncertainty

- Pay particular attention to numbers, decimal points, currency symbols, dates, and reference numbers.
- Treat potentially misrecognized characters as uncertain.
- Do not automatically interpret `?`, `P?`, or other unclear characters as a specific currency symbol.
- If a monetary amount is readable but its currency symbol is unclear, extract the amount and set `currency` to `null` unless the currency can be established elsewhere in the document.
- If the amount itself is ambiguous, use `null` for that value.
- Record significant OCR uncertainties in `uncertaintyNotes`.
- If a page is marked `(Unreadable)`, treat its contents as unavailable. Do not infer or invent any information from that page. Mention the unreadable page in `uncertaintyNotes`.

### 2. Missing Information

- Use `null` for unavailable individual fields.
- Do not infer missing vendor names, dates, reference numbers, quantities, or monetary amounts.
- Do not interpret a missing tax amount as zero.
- Do not create line items when the document does not provide sufficient information.

### 3. Monetary Validation

- Compare the sum of line-item amounts with the stated subtotal when available.
- Compare the subtotal, taxes, and additional charges with the stated total when possible.
- Check whether quantities and unit prices are consistent with line-item amounts when all values are available.
- Do not modify source values to force calculations to match.
- Report discrepancies in `uncertaintyNotes`.

### 4. Date Validation

- Convert clearly identifiable dates into YYYY-MM-DD format.
- Do not guess ambiguous dates, particularly when the day and month could be interpreted differently.
- Use `null` if the date cannot be determined confidently.

### 5. Currency Validation

- Identify currency using explicit symbols, currency codes, or other reliable document evidence.
- Do not assume PHP merely because a document uses Philippine business information.
- Do not convert currencies.
- Preserve the original currency without introducing unsupported assumptions.

### 6. Final Accuracy Check

Before returning JSON:

- Confirm that every value is supported by the extracted text.
- Confirm that unknown values use `null`.
- Confirm that uncertainty notes explain important ambiguities and discrepancies.
- Confirm that the output is valid JSON and follows the defined schema.

## PDF Processing Limits

The extraction script enforces the following limits:

- Maximum PDF file size: 25 MB.
- Maximum PDF page count: 100 pages.
- Maximum OCR execution time: 60 seconds per scanned page.

If a PDF exceeds the file-size or page-count limit, the script rejects the document and reports an error.

If OCR processing exceeds the time limit, the script stops that OCR operation and reports a timeout error.

These limits help prevent excessive processing time and resource consumption. Do not attempt to bypass them by modifying the original document or silently skipping pages.

## Execution Requirements

### Required Dependencies

- Python 3.9 or later.
- PyMuPDF (`pymupdf`) for PDF processing.

### Optional Dependency

- Tesseract OCR with English language data for processing scanned PDF pages.

### Installation

Install PyMuPDF:

```bash
python -m pip install pymupdf
```

For scanned PDF support, install Tesseract OCR using the appropriate package manager.

For Ubuntu:

```bash
sudo apt update
sudo apt install tesseract-ocr -y
```

### Running the Extractor

Execute the script using:

```bash
python extract_pdf.py /path/to/document.pdf
```

The script prints extracted text to standard output.

If processing fails, it prints an error message to standard error and exits with a nonzero status code.

### Dependency Handling

- Check whether Python and PyMuPDF are available before processing.
- Do not assume Tesseract is installed.
- Digital PDF pages must remain processable without Tesseract.
- If a scanned page requires OCR but Tesseract is unavailable, report that page as unreadable.
- Never substitute fabricated or guessed text for an unreadable page.
- Do not install dependencies automatically. Before attempting installation, confirm that the execution environment supports it and obtain the user's permission.
- If installation is unsupported or not authorized, report the missing dependency and explain which processing capabilities are unavailable.
