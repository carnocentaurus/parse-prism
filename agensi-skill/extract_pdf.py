import pymupdf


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