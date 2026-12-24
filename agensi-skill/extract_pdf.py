import subprocess
import tempfile
from pathlib import Path
import argparse
import sys
import shutil

try:
    import pymupdf
except ImportError:
    pymupdf = None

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

    # Limit PDF file size to 25 MB.
    max_file_size = 25 * 1024 * 1024

    if path.stat().st_size > max_file_size:
        raise ValueError("PDF file exceeds the 25 MB size limit.")

    extracted_pages = []

    try:
        with pymupdf.open(str(path)) as pdf:
            # Limit PDF documents to 100 pages.
            if len(pdf) > 100:
                raise ValueError("PDF exceeds the 100-page limit.")

            for page_number, page in enumerate(pdf, start=1):
                page_text = page.get_text().strip()

                if len(page_text) >= 15:
                    extracted_pages.append(
                        f"--- Page {page_number} (Digital) ---\n"
                        f"{page_text}"
                    )
                else:
                    if shutil.which("tesseract") is None:
                        extracted_pages.append(
                            f"--- Page {page_number} (Unreadable) ---\n"
                            "OCR unavailable: Tesseract is not installed."
                        )
                        continue

                    pixmap = page.get_pixmap(dpi=200)

                    with tempfile.NamedTemporaryFile(suffix=".png") as image_file:
                        pixmap.save(image_file.name)

                        result = subprocess.run(
                            ["tesseract", image_file.name, "stdout", "-l", "eng"],
                            capture_output=True,
                            text=True,
                            check=True,
                            timeout=60
                        )

                    extracted_pages.append(
                        f"--- Page {page_number} (OCR) ---\n"
                        f"{result.stdout.strip()}"
                    )

        return "\n\n".join(extracted_pages)

    except ValueError:
        raise

    except subprocess.TimeoutExpired as error:
        raise RuntimeError(
            "Tesseract OCR timed out after 60 seconds."
        ) from error

    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            f"Tesseract OCR failed: {error.stderr.strip() if error.stderr else str(error)}"
        ) from error

    except Exception as error:
        raise RuntimeError(
            f"Failed to process PDF: {error}"
        ) from error

def main():
    parser = argparse.ArgumentParser(
        description="Extract text from digital, scanned, and mixed PDF documents."
    )

    parser.add_argument(
        "pdf_path",
        help="Path to the PDF file to process."
    )

    args = parser.parse_args()

    if pymupdf is None:
        print(
            "Error: PyMuPDF is not installed. Install it using: "
            "python -m pip install pymupdf",
            file=sys.stderr
        )
        sys.exit(1)

    try:
        extracted_text = extract_text_from_pdf(args.pdf_path)
        print(extracted_text)

    except (FileNotFoundError, ValueError, RuntimeError) as error:
        print(f"Error: {error}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
