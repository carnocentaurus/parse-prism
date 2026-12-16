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
    """Automatically extract text from each PDF page using digital extraction or OCR."""
    path = Path(pdf_path)

    # Validate the input file.
    if not path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    if not path.is_file():
        raise ValueError(f"Path is not a file: {pdf_path}")

    extracted_pages = []

    try:
        with pymupdf.open(str(path)) as pdf:
            for page_number, page in enumerate(pdf, start=1):
                page_text = page.get_text().strip()

                if len(page_text) >= 15:
                    extracted_pages.append(
                        f"--- Page {page_number} (Digital) ---\n"
                        f"{page_text}"
                    )
                else:
                    pixmap = page.get_pixmap(dpi=200)

                    with tempfile.NamedTemporaryFile(suffix=".png") as image_file:
                        pixmap.save(image_file.name)

                        result = subprocess.run(
                            ["tesseract", image_file.name, "stdout", "-l", "eng"],
                            capture_output=True,
                            text=True,
                            check=True
                        )

                    extracted_pages.append(
                        f"--- Page {page_number} (OCR) ---\n"
                        f"{result.stdout.strip()}"
                    )

        return "\n\n".join(extracted_pages)

    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            f"Tesseract OCR failed: {error.stderr.strip() if error.stderr else str(error)}"
        ) from error

    except Exception as error:
        raise RuntimeError(
            f"Failed to process PDF: {error}"
        ) from error