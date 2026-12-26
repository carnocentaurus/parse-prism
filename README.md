# ParsePrism

A web-based PDF invoice and receipt data extraction application that extracts text locally in the browser—using PDF text-layer parsing with automatic OCR fallback—and structures financial data through a serverless Google Gemini API endpoint. The repository also includes a standalone AI agent skill (`invoice-receipt-extractor`) for Python-based PDF text extraction and structured JSON generation.

![React](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)
![PDF.js](https://img.shields.io/badge/PDF.js-6.0-EC1C24)
![Tesseract.js](https://img.shields.io/badge/Tesseract.js-7.0-2B5B84)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-API-8E75B2?logo=googlegemini&logoColor=white)
![Python](https://img.shields.io/badge/Skill_Python-3.9%2B-3776AB?logo=python&logoColor=white)

**Live Demo:** [https://parse-prism.vercel.app/](https://parse-prism.vercel.app/)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Live Demo](#live-demo)
- [Screenshots](#screenshots)
- [How It Works](#how-it-works)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [AI Agent Skill](#ai-agent-skill)
- [Supported Output Schema](#supported-output-schema)
- [Error Handling and Limitations](#error-handling-and-limitations)
- [Security Considerations](#security-considerations)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Author](#author)

---

## Overview

ParsePrism converts unstructured PDF invoices and receipts into structured, exportable financial records.

### Problem It Solves

Invoices and receipts arrive in inconsistent layouts—ranging from clean, digitally generated PDFs to flat, scanned image documents. Manually transcribing vendor details, dates, reference numbers, taxes, totals, and line items into spreadsheets or accounting tools is slow and error-prone. ParsePrism automates text extraction in the browser and uses structured AI output generation to normalize document contents into a consistent schema.

### Intended Users

- Developers and teams building or evaluating lightweight document-extraction workflows.
- Bookkeepers, operations staff, and small business owners who need quick structured previews and CSV exports from PDF invoices and receipts.
- AI agent users looking for a standalone, local Python extraction skill ([`agensi-skill/`](agensi-skill/SKILL.md)).

### Supported Document Types

- **Digital PDFs:** Documents with embedded, selectable text layers.
- **Scanned PDFs:** Image-only PDFs processed via client-side Optical Character Recognition (OCR) in the web app, or Tesseract OCR in the standalone skill.
- **Mixed-Format PDFs:** Supported with per-page digital/OCR switching in the standalone [`agensi-skill/extract_pdf.py`](agensi-skill/extract_pdf.py) script (see [Error Handling and Limitations](#error-handling-and-limitations) for how the web application handles mixed PDFs).

### Why AI-Assisted Extraction

Traditional rule-based or regex parsers break when vendor templates change. By pairing local text/OCR extraction with Gemini's schema-enforced JSON output (`responseSchema` at low temperature), ParsePrism adapts to varied layouts while flagging ambiguous or potentially misread fields in `confidenceNotes`.

---

## Features

Verified capabilities implemented in the web application:

- **PDF Upload Interface:** Drag-and-drop and file-browser upload restricted to `application/pdf` files ([`src/components/DocDropzone.tsx`](src/components/DocDropzone.tsx)).
- **Digital PDF Text Extraction:** Extracts text layers page by page in the browser using `pdfjs-dist` ([`src/services/pdfParser.ts`](src/services/pdfParser.ts)).
- **Automatic OCR Fallback:** Automatically rasterizes PDF pages to an off-screen HTML `<canvas>` (at `1.5x` scale) and runs English OCR via `tesseract.js` when selectable text is absent or negligible (`< 15` non-whitespace characters) ([`src/services/pdfParser.ts`](src/services/pdfParser.ts)).
- **Gemini-Powered Structured Extraction:** Sends extracted text to a serverless endpoint ([`api/extract.ts`](api/extract.ts)) backed by Google's `@google/genai` SDK (`gemini-3.5-flash-lite`) with strict JSON schema enforcement.
- **Structured Financial Data Preview:** Displays document classification (`invoice` or `receipt`), vendor and customer names, document date, invoice/reference number, payment method, subtotal, discount, tax amount, grand total, itemized line-item breakdown, and AI confidence notes ([`src/components/DataPreviewTable.tsx`](src/components/DataPreviewTable.tsx)).
- **Missing-Currency Warning:** Displays an explicit banner when the currency cannot be confidently identified, avoiding guessed currency symbols ([`src/components/DataPreviewTable.tsx`](src/components/DataPreviewTable.tsx)).
- **CSV Export:** Exports flattened document metadata and line items to a downloadable `ParsePrism_<filename>.csv` file directly in the browser ([`src/components/DataPreviewTable.tsx`](src/components/DataPreviewTable.tsx)).
- **Request Validation and Payload Limits:** Enforces `POST`-only requests, `1 MB` maximum request body size, `900,000`-character maximum `rawText` length, and runtime type validation on AI responses ([`api/extract.ts`](api/extract.ts)).

---

## Live Demo

Try the deployed web application without local setup:

**[https://parse-prism.vercel.app/](https://parse-prism.vercel.app/)**

> **Note:** Availability depends on the live Vercel deployment and its configured Gemini API quota.

---

## Screenshots

### PDF Upload Dropzone

![ParsePrism PDF upload screen](screenshots/pdf-upload-screen.png)

### Local PDF Extraction & OCR Processing

![ParsePrism extracting PDF screen](screenshots/extracting-pdf-screen.png)

### Extracted Schema Output & CSV Export

![ParsePrism extracted output screen](screenshots/extracted-output-screen.png)

---

## How It Works

ParsePrism splits document processing between the user's browser and a lightweight serverless backend:

```text
Browser (Client-Side)                              Serverless Backend (Vercel)
───────────────────────                              ───────────────────────────
1. PDF Upload (DocDropzone)
        │
        ▼
2. Digital Text Extraction (pdfjs-dist)
        │
        ├─ >= 15 non-whitespace chars ──────────────────────────┐
        │                                                       │
        └─ < 15 chars ──► 3. Canvas Rasterization (1.5x)        │
                             + OCR (tesseract.js, eng)          │
                                    │                           │
                                    ▼                           ▼
4. POST /api/extract { rawText } ──────────────────────► 5. Validate body (<= 1 MB)
                                                            & rawText (<= 900k chars)
                                                                    │
                                                                    ▼
                                                         6. Call Gemini API
                                                            (gemini-3.5-flash-lite +
                                                             JSON responseSchema)
                                                                    │
                                                                    ▼
7. Render DataPreviewTable ◄────────────────────────────    Validate & return JSON
   + Export to CSV
```

### Step-by-Step Pipeline

1. **PDF Document Upload (Browser):** The user drops or selects a PDF file in [`DocDropzone`](src/components/DocDropzone.tsx).
2. **Digital Text Extraction (Browser):** [`extractTextFromPdf`](src/services/pdfParser.ts) loads the PDF into memory via `pdfjs-dist` and reads each page's text content.
3. **OCR Fallback When Necessary (Browser):** If the stripped digital text across the document has fewer than 15 characters, [`extractOcrText`](src/services/pdfParser.ts) renders each page onto an off-screen `<canvas>` at `1.5x` scale and runs `tesseract.js` (`eng`, `PSM.SINGLE_BLOCK`).
4. **Backend Request (Browser → Server):** [`structureTextWithAI`](src/services/geminiService.ts) sends `{ rawText }` via `POST` to `/api/extract`. The raw PDF binary is never uploaded to the server.
5. **AI Interpretation & Validation (Server):** [`api/extract.ts`](api/extract.ts) validates the request, sends `rawText` with extraction rules and `extractionSchema` to `gemini-3.5-flash-lite` (`temperature: 0.1`), and verifies the returned JSON structure with `isExtractedDocData`.
6. **Results Display (Browser):** [`DataPreviewTable`](src/components/DataPreviewTable.tsx) renders the structured summary fields, itemized line-item table, and `confidenceNotes`.
7. **CSV Export (Browser):** Clicking **Export to CSV** generates a CSV blob client-side and triggers a file download.

---

## Technology Stack

### Frontend

- **React** (`^19.2.6`) & **React DOM** (`^19.2.6`) — UI components and state management
- **TypeScript** (`~6.0.2`) — static typing across client and API code
- **Tailwind CSS** (`@tailwindcss/vite` `^4.3.1`) — utility-first styling

### PDF Processing and OCR (Web App)

- **PDF.js** (`pdfjs-dist` `^6.0.227`) — browser-side PDF parsing and page rasterization
- **Tesseract.js** (`tesseract.js` `^7.0.0`) — browser-side WebAssembly OCR for scanned PDFs

### Backend and API

- **Vercel Serverless Functions** ([`api/extract.ts`](api/extract.ts)) — Fetch-standard serverless `POST` handler
- **Node.js Types** (`@types/node` `^24.12.3`)

### AI Integration

- **Google Gen AI SDK** (`@google/genai` `^2.8.0`) — invokes `gemini-3.5-flash-lite` with `responseMimeType: "application/json"` and `responseSchema`

### Deployment and Hosting

- **Vercel** — hosts the Vite static frontend and `/api/extract` serverless function

### Development Tools

- **Vite** (`^8.0.12`) & **@vitejs/plugin-react** (`^6.0.1`) — dev server and production bundler
- **ESLint** (`^10.3.0`), **typescript-eslint** (`^8.59.2`), **eslint-plugin-react-hooks** (`^7.1.1`), **eslint-plugin-react-refresh** (`^0.5.2`)

### Standalone AI Agent Skill (`agensi-skill/`)

- **Python** (`3.9+`)
- **PyMuPDF** (`pymupdf`) — digital text extraction and page rasterization
- **Tesseract OCR** (`tesseract` CLI, optional) — scanned-page OCR

---

## Project Structure

```text
parse-prism/
├── api/
│   └── extract.ts                  # Vercel serverless endpoint (POST /api/extract)
├── agensi-skill/
│   ├── SKILL.md                    # AI agent skill instructions and JSON schema
│   └── extract_pdf.py              # Standalone Python PDF/OCR text extractor
├── public/
│   ├── favicon.svg                 # Application icon
│   └── icons.svg                   # SVG icon sprite
├── screenshots/                    # Application UI screenshots for documentation
├── src/
│   ├── assets/
│   │   ├── fonts/                  # Local font files (Poppins.ttf, Righteous.ttf)
│   │   ├── hero.png                # Static template asset
│   │   ├── react.svg               # React logo asset
│   │   └── vite.svg                # Vite logo asset
│   ├── components/
│   │   ├── DataPreviewTable.tsx    # Structured output display and CSV export
│   │   └── DocDropzone.tsx         # PDF drag-and-drop uploader and loading states
│   ├── hooks/
│   │   └── useExtraction.ts        # Extraction lifecycle state machine
│   ├── services/
│   │   ├── geminiService.ts        # Client wrapper for POST /api/extract
│   │   └── pdfParser.ts            # Browser-side pdfjs-dist + tesseract.js pipeline
│   ├── App.tsx                     # Root application layout
│   ├── index.css                   # Tailwind CSS entry and @font-face declarations
│   └── main.tsx                    # React DOM entry point
├── .gitignore                      # Ignores .env, node_modules, dist, .venv, .vercel, sample PDFs, and skill zip
├── eslint.config.js                # ESLint configuration
├── index.html                      # HTML shell
├── package.json                    # Project dependencies and npm scripts
├── tsconfig.app.json               # TypeScript config for src/
├── tsconfig.json                   # Root TypeScript project references
├── tsconfig.node.json              # TypeScript config for Vite/Node tooling
└── vite.config.ts                  # Vite + React + Tailwind CSS configuration
```

---

## Getting Started

### Prerequisites

- **Node.js** (LTS recommended) and **npm**
- A **Google Gemini API key** (for the `/api/extract` serverless endpoint)
- **Vercel CLI** (recommended if running the full stack including `/api/extract` locally)
- **Python 3.9+** and `pymupdf` (only required if running the standalone [`agensi-skill/extract_pdf.py`](agensi-skill/extract_pdf.py) script)

### 1. Clone the Repository

```bash
git clone https://github.com/carnocentaurus/parse-prism.git
cd parse-prism
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the repository root (already ignored by [`.gitignore`](.gitignore)) and add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### 4. Start the Development Server

Start the Vite frontend development server:

```bash
npm run dev
```

> **Important:** `npm run dev` runs Vite only and does **not** serve the [`api/extract.ts`](api/extract.ts) serverless function on `/api/extract`. To test end-to-end extraction locally with the API route active, run the project using the Vercel CLI (`vercel dev`) with `GEMINI_API_KEY` configured.

### 5. Build for Production

Type-check and build the production bundle:

```bash
npm run build
```

Other available npm scripts in [`package.json`](package.json):

- `npm run lint` — run ESLint across the repository
- `npm run preview` — preview the built `dist/` bundle locally

---

## Environment Variables

| Variable | Required | Where Configured | Purpose |
|---|---|---|---|
| `GEMINI_API_KEY` | Yes (server-side) | `.env` locally / Vercel Project Settings in production | Authenticates server-side requests from [`api/extract.ts`](api/extract.ts) to the Google Gemini API (`@google/genai`). |

### Example `.env` Format

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### Security Note on API Keys

- `GEMINI_API_KEY` is read exclusively on the server via `process.env.GEMINI_API_KEY` in [`api/extract.ts`](api/extract.ts).
- Do **not** prefix secret keys with `VITE_` or reference them in `src/`—doing so would bundle them into client-side JavaScript.
- Never commit `.env` files or real credentials to Git.

---

## API Documentation

### `POST /api/extract`

Implemented in [`api/extract.ts`](api/extract.ts). Accepts extracted document text and returns structured financial data generated by Gemini.

#### Request

- **Method:** `POST`
- **Headers:** `Content-Type: application/json`
- **Body:**

```json
{
  "rawText": "--- Page 1 ---\nACME SUPPLIES\nInvoice #: INV-1042\nDate: 2026-12-15\nTotal: USD 125.00"
}
```

#### Validation & Payload Limits

- HTTP method must be `POST`.
- Request body must not exceed **1 MB (`1,000,000` bytes)** (checked via `Content-Length` and enforced while streaming the body).
- Request body must be valid JSON containing a non-empty `rawText` string (after `.trim()`).
- `rawText.length` must not exceed **900,000 characters**.

#### Successful Response (`200 OK`)

Returns a JSON object matching the `ExtractedDocData` interface:

```json
{
  "vendorName": "ACME SUPPLIES",
  "customerName": "",
  "docDate": "2026-12-15",
  "documentType": "invoice",
  "totalAmount": 125,
  "currency": "USD",
  "subtotal": 0,
  "discount": 0,
  "taxAmount": 0,
  "paymentMethod": "",
  "invoiceOrRefNum": "INV-1042",
  "lineItems": [],
  "confidenceNotes": "Customer name, subtotal, discount, tax amount, payment method, and line items were not present in the extracted text."
}
```

#### Error Responses

| Status | Condition | Example Response Body |
|---|---|---|
| `400` | Missing body, invalid JSON, or missing/empty `rawText` | `{"error": "A non-empty rawText string is required."}` |
| `405` | Non-`POST` HTTP method | `{"error": "Method not allowed."}` |
| `413` | Request body `> 1,000,000` bytes or `rawText.length > 900,000` | `{"error": "Request body is too large. Maximum size is 1 MB."}` |
| `500` | Missing `GEMINI_API_KEY` on server or unexpected Gemini failure | `{"error": "Gemini API key is not configured on the server."}` |
| `502` | Gemini returned JSON that failed `isExtractedDocData` validation | `{"error": "AI returned an invalid response. Please try again."}` |

---

## AI Agent Skill

The repository includes a standalone AI agent skill under [`agensi-skill/`](agensi-skill/SKILL.md): **PDF Invoice & Receipt Data Extractor** (`invoice-receipt-extractor`).

### Purpose & How It Differs from the Web App

- **Standalone Agent Workflow:** Designed for compatible AI agents (published on the [Agensi marketplace](https://www.agensi.io/skills/pdf-invoice-receipt-data-extractor)) rather than browser users.
- **No Web Server or Gemini SDK Call:** [`agensi-skill/extract_pdf.py`](agensi-skill/extract_pdf.py) only extracts text from a local PDF and prints it to `stdout`; the host AI agent itself interprets the text and formats the JSON response according to [`agensi-skill/SKILL.md`](agensi-skill/SKILL.md).
- **Per-Page Hybrid Switching:** Unlike the web app's document-level OCR fallback, `extract_pdf.py` evaluates **each page individually** (`len(page_text) >= 15`), allowing mixed digital-and-scanned PDFs to use fast digital extraction on digital pages and Tesseract OCR only on scanned pages.
- **Different JSON Schema:** The skill uses `null` for missing values and field names such as `documentDate`, `referenceNumber`, and `uncertaintyNotes` (an array of strings), which differ from the web app's schema.

### Python Extraction Workflow

1. Install required and optional dependencies:

   ```bash
   python -m pip install pymupdf
   ```

   Optional (for scanned PDF pages on Ubuntu/Debian):

   ```bash
   sudo apt update
   sudo apt install tesseract-ocr -y
   ```

2. Run the extractor on a PDF file:

   ```bash
   python agensi-skill/extract_pdf.py /path/to/document.pdf
   ```

3. For each page:
   - If `page.get_text().strip()` has `>= 15` characters, it outputs `--- Page N (Digital) ---`.
   - Otherwise, if `tesseract` is available on `PATH`, it renders the page at `200` DPI and runs `tesseract <image> stdout -l eng` (with a `60`-second timeout), outputting `--- Page N (OCR) ---`.
   - If `tesseract` is not installed, it marks the page `--- Page N (Unreadable) ---` rather than failing the whole document.

### Skill Dependencies & Limits

- **Required:** Python 3.9+, `pymupdf`
- **Optional:** `tesseract` CLI with English language data (`eng`)
- **Enforced Limits in `extract_pdf.py`:**
  - Maximum file size: **25 MB**
  - Maximum page count: **100 pages**
  - OCR timeout: **60 seconds per scanned page**

### Skill Distribution

The packaged skill archive (`agensi-skill/invoice-receipt-extractor.zip`) is excluded from Git tracking via [`.gitignore`](.gitignore) and is distributed through GitHub Releases and the [Agensi marketplace](https://www.agensi.io/skills/pdf-invoice-receipt-data-extractor).

- **GitHub Release:** [v1.0.0 — invoice-receipt-extractor.zip](https://github.com/carnocentaurus/parse-prism/releases/tag/v1.0.0)
- **Agensi Marketplace:** [PDF Invoice & Receipt Data Extractor](https://www.agensi.io/skills/pdf-invoice-receipt-data-extractor)

---

## Supported Output Schema

The web application's extraction schema is defined by `ExtractedDocData` in [`src/services/geminiService.ts`](src/services/geminiService.ts) and enforced via `extractionSchema` and `isExtractedDocData` in [`api/extract.ts`](api/extract.ts).

> **Note:** This schema applies to the **ParsePrism web application**. The standalone Agensi skill uses a separate JSON schema defined in [`agensi-skill/SKILL.md`](agensi-skill/SKILL.md).

### Top-Level Fields

| Field | Type | Description | Unavailable / Uncertain Handling |
|---|---|---|---|
| `vendorName` | `string` | Company or entity that issued the document | Empty string (`""`) |
| `customerName` | `string` | Buyer, client, or recipient | Empty string (`""`) |
| `docDate` | `string` | Issue date formatted as `YYYY-MM-DD` when unambiguous | Empty string (`""`) |
| `documentType` | `string` | Document classification: `"invoice"` or `"receipt"` | Empty string (`""`) |
| `totalAmount` | `number` | Final grand total payable or paid after taxes and discounts | `0` |
| `currency` | `string` | ISO 4217 currency code (e.g., `PHP`, `USD`, `EUR`) | Empty string (`""`) |
| `subtotal` | `number` | Amount before taxes and discounts | `0` |
| `discount` | `number` | Total monetary discount applied | `0` |
| `taxAmount` | `number` | Total tax amount (e.g., VAT or sales tax) | `0` |
| `paymentMethod` | `string` | Payment method (e.g., cash, credit card, bank transfer, e-wallet) | Empty string (`""`) |
| `invoiceOrRefNum` | `string` | Invoice number, receipt ID, or transaction reference | Empty string (`""`) |
| `lineItems` | `Array<LineItem>` | Individual products or services listed in the transaction | Empty array (`[]`) |
| `confidenceNotes` | `string` | Notes on blurry, ambiguous, missing, or inconsistent fields | Empty string (`""`) |

### `lineItems[]` Object Fields

| Field | Type | Description | Unavailable Handling |
|---|---|---|---|
| `description` | `string` | Name or description of the product or service | Empty string (`""`) |
| `quantity` | `number` | Number of units purchased | `0` (displayed as `—` in UI) |
| `unitPrice` | `number` | Price per individual unit before quantity multiplication | `0` |
| `amount` | `number` | Total amount for the line item | `0` |

---

## Error Handling and Limitations

- **Mixed-Format PDFs in the Web App:** [`extractTextFromPdf`](src/services/pdfParser.ts) checks total non-whitespace characters across the entire PDF. If a mixed PDF contains `>= 15` characters of digital text on any page, OCR will not run on its scanned image pages. (For true per-page mixed PDFs, use [`agensi-skill/extract_pdf.py`](agensi-skill/extract_pdf.py).)
- **English OCR Only:** Both the web app (`tesseract.js` `'eng'`) and the Python skill (`-l eng`) are configured for English OCR.
- **No Client-Side File Size Limit:** The web app does not cap PDF file size before browser parsing, though very large or high-page-count scanned PDFs may consume significant browser memory during canvas rasterization. The backend enforces a `1 MB` JSON body limit and `900,000`-character `rawText` limit.
- **Currency Formatting:** [`DataPreviewTable`](src/components/DataPreviewTable.tsx) formats currency using `Intl.NumberFormat('en-PH', { style: 'currency', currency: data.currency })` when `currency` is identified. If `currency` is empty, amounts are shown as plain two-decimal numbers with a warning banner.
- **Blocking Alerts on Some Errors:** [`DocDropzone`](src/components/DocDropzone.tsx), [`geminiService.ts`](src/services/geminiService.ts), and [`useExtraction.ts`](src/hooks/useExtraction.ts) use browser `alert()` calls in addition to UI error state for certain failures.
- **Financial Review Required:** AI-extracted financial data and OCR output can contain misread digits, symbols, or line items. Always verify extracted figures against the source document before using them for accounting, bookkeeping, or financial reporting.

---

## Security Considerations

Measures verified in the codebase:

- **Server-Side API Key Isolation:** `GEMINI_API_KEY` is used only in [`api/extract.ts`](api/extract.ts) and is never exposed to client-side code.
- **Client-Side PDF Parsing:** PDF files are parsed and rasterized locally in the browser; only the extracted text (`rawText`) is transmitted to `/api/extract`.
- **Strict Request Validation & Size Limits:** [`api/extract.ts`](api/extract.ts) rejects non-`POST` requests, checks `Content-Length` and streamed byte count (`<= 1,000,000` bytes), validates JSON structure, and caps `rawText` at `900,000` characters.
- **Schema Validation of AI Output:** Responses from Gemini are validated by `isExtractedDocData` before being returned to the client.
- **CSV Quote Escaping:** [`DataPreviewTable`](src/components/DataPreviewTable.tsx) escapes double quotes in vendor names, customer names, and item descriptions when generating CSV output (note: spreadsheet formula-prefix neutralization is not implemented).
- **Subprocess Safety in Skill:** [`agensi-skill/extract_pdf.py`](agensi-skill/extract_pdf.py) invokes `tesseract` using an argument list (no shell interpolation), enforces a 60-second timeout, and deletes temporary PNG files in a `finally` block.

---

## Deployment

ParsePrism is structured for **Vercel** deployment:

- **Frontend:** Built with `npm run build` (`tsc -b && vite build`) into `dist/`.
- **Backend:** [`api/extract.ts`](api/extract.ts) is automatically deployed as a Vercel Serverless Function at `/api/extract`.

### Deploying to Vercel

1. Import the `carnocentaurus/parse-prism` repository into Vercel (or deploy with `vercel`).
2. Add the `GEMINI_API_KEY` environment variable in **Vercel Project Settings → Environment Variables**.
3. Deploy using the default Vite framework preset (`npm run build`, output directory `dist`).

---

## Troubleshooting

- **`404` on `/api/extract` during local `npm run dev`:**
  Vite's dev server only serves the frontend. Run `vercel dev` instead when testing the `/api/extract` endpoint locally.
- **`500 Gemini API key is not configured on the server`:**
  Ensure `GEMINI_API_KEY` is set in `.env` (for `vercel dev`) or in your Vercel project's Environment Variables (for deployed environments).
- **`413 Request body is too large` or `Extracted text is too long`:**
  The extracted `rawText` exceeded `900,000` characters or the JSON payload exceeded `1 MB`. Split large multi-page PDFs into smaller documents.
- **OCR produces garbled text or misses scanned pages:**
  Low-resolution or skewed scans reduce Tesseract accuracy. Ensure the scan is legible and in English. If a mixed PDF has digital text on one page and scanned images on another, process it with [`agensi-skill/extract_pdf.py`](agensi-skill/extract_pdf.py), which evaluates OCR per page.
- **`PyMuPDF is not installed` or `OCR unavailable: Tesseract is not installed` (Agent Skill):**
  Install PyMuPDF (`python -m pip install pymupdf`) and, for scanned pages, install the `tesseract-ocr` system package and confirm `tesseract` is on your `PATH`.

---

## Roadmap

The following items are **proposed future enhancements** and are not currently implemented:

- Per-page digital/OCR detection in the web application's [`pdfParser.ts`](src/services/pdfParser.ts) to match the standalone skill's mixed-PDF handling.
- Multi-language OCR support beyond English (`eng`).
- Batch upload and multi-document CSV export in the web interface.
- JSON export alongside CSV export in [`DataPreviewTable`](src/components/DataPreviewTable.tsx).
- Automated unit and integration test suites for PDF parsing, API validation, and schema handling.

---

## Contributing

Contributions are welcome. To contribute:

1. Fork the repository and create a new branch for your change.
2. Make your edits and verify that linting and builds pass (`npm run lint && npm run build`).
3. Open a pull request describing the problem solved or improvement made.

To report bugs or suggest improvements, open an issue in the GitHub repository with reproduction steps or a clear description of the proposal.

---

## License

This project is licensed under the **MIT License**.

---

## Author

**GitHub:** [https://github.com/carnocentaurus](https://github.com/carnocentaurus)
