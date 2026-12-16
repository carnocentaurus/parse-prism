import pymupdf

import subprocess
import tempfile
from pathlib import Path


def extract_digital_text(pdf_path: str) -> str:
    """Extract selectable text from a digital PDF."""
    full_text = ""

    with pymupdf.open(pdf_path) as pdf:
        for page_number, page in enumerate(pdf, start=1):
            page_text = page.get_text().strip()

            full_text += (
                f"--- Page {page_number} ---\n"
                f"{page_text}\n\n"
            )

    return full_text.strip()

def extract_ocr_text(pdf_path: str) -> str:
    """Extract text from scanned PDF pages using Tesseract OCR."""
    full_text = ""

    with pymupdf.open(pdf_path) as pdf:
        for page_number, page in enumerate(pdf, start=1):
            # Render the PDF page as an image.
            pixmap = page.get_pixmap(dpi=200)

            # Save the image temporarily for Tesseract.
            with tempfile.NamedTemporaryFile(suffix=".png") as image_file:
                pixmap.save(image_file.name)

                result = subprocess.run(
                    ["tesseract", image_file.name, "stdout", "-l", "eng"],
                    capture_output=True,
                    text=True,
                    check=True
                )

            full_text += (
                f"--- Page {page_number} (OCR) ---\n"
                f"{result.stdout.strip()}\n\n"
            )

    return full_text.strip()

def extract_text_from_pdf(pdf_path: str) -> str:
    """Automatically extract text from digital or scanned PDFs."""
    path = Path(pdf_path)

    # Validate the input file.
    if not path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    if not path.is_file():
        raise ValueError(f"Path is not a file: {pdf_path}")

    try:
        digital_text = extract_digital_text(str(path))

        # Remove page labels and whitespace before checking the text.
        clean_text = digital_text.replace("---", "").strip()

        if len(clean_text) >= 15:
            return digital_text

        return extract_ocr_text(str(path))

    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            f"Tesseract OCR failed: {error.stderr.strip()}"
        ) from error

    except Exception as error:
        raise RuntimeError(
            f"Failed to process PDF: {error}"
        ) from error