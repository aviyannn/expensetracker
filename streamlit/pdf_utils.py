# streamlit/pdf_utils.py

from __future__ import annotations

from typing import Optional
from io import BytesIO


def extract_text_from_pdf(pdf_bytes: bytes, max_pages: Optional[int] = None) -> str:
    """
    Extracts text from a PDF using PyPDF2 (fast, pure python).
    Returns a single string.

    Args:
      pdf_bytes: raw PDF bytes (e.g., uploaded_file.read()).
      max_pages: optionally limit pages (useful for huge PDFs).

    Notes:
      - If a receipt is scanned as an image (no embedded text), this will return
        very little or empty text. In that case you need OCR (handled via image).
    """
    if not pdf_bytes:
        return ""

    try:
        from PyPDF2 import PdfReader
    except ImportError as e:
        raise ImportError(
            "PyPDF2 is not installed. Run: pip install PyPDF2"
        ) from e

    reader = PdfReader(BytesIO(pdf_bytes))
    texts = []

    num_pages = len(reader.pages)
    if max_pages is not None:
        num_pages = min(num_pages, max_pages)

    for i in range(num_pages):
        page = reader.pages[i]
        page_text = page.extract_text() or ""
        if page_text.strip():
            texts.append(page_text)

    return "\n\n".join(texts).strip()
