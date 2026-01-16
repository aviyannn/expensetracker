# streamlit/app.py

import os
import pandas as pd
import streamlit as st
from dotenv import load_dotenv

from llm_utils import (
    extract_items_from_receipt_text,
    extract_items_from_receipt_image,
)
from pdf_utils import extract_text_from_pdf

# Load .env from the streamlit/ folder (current working dir when you run from there)
load_dotenv()

st.set_page_config(
    page_title="Receipt Scanner • Expense Tracker",
    layout="centered",
)

st.title("🧾 Receipt Scanner")
st.caption(
    "Upload a receipt PDF or image → extract items → download CSV → later we’ll import into the dashboard."
)

api_key = os.getenv("OPENAI_API_KEY")
if not api_key:
    st.error("OPENAI_API_KEY is not set. Put it in streamlit/.env and restart Streamlit.")
    st.stop()

uploaded = st.file_uploader(
    "Upload receipt (PDF or image)",
    type=["pdf", "png", "jpg", "jpeg"],
)

if uploaded:
    file_bytes = uploaded.read()
    file_name = (uploaded.name or "").lower()

    # Branch: PDF vs image
    if file_name.endswith(".pdf"):
        # ----- PDF path: extract text then items -----
        with st.spinner("Extracting text from PDF…"):
            text = extract_text_from_pdf(file_bytes)

        if not text or not text.strip():
            st.warning(
                "Could not extract text from this PDF. "
                "If it’s a scanned image-only receipt, try uploading it as an image (PNG/JPEG)."
            )
            st.stop()

        with st.expander("Preview extracted text"):
            st.text(text[:3000])

        with st.spinner("Extracting items with OpenAI (text)…"):
            items = extract_items_from_receipt_text(text)

    else:
        # ----- Image path: call OpenAI vision directly -----
        with st.spinner("Extracting items from image with OpenAI…"):
            items = extract_items_from_receipt_image(file_bytes)

    if not items:
        st.warning("No items extracted. The receipt format might be unusual or the image/text unclear.")
        st.stop()

    df = pd.DataFrame(items)

    # Ensure price column is numeric if present
    if "price" in df.columns:
        df["price"] = pd.to_numeric(df["price"], errors="coerce").fillna(0)

    st.subheader("Extracted items")
    st.dataframe(df, use_container_width=True)

    if "price" in df.columns:
        total = float(df["price"].sum())
        st.metric("Total (sum of extracted prices)", f"${total:.2f}")

    st.download_button(
        "Download as CSV",
        data=df.to_csv(index=False).encode("utf-8"),
        file_name="receipt_items.csv",
        mime="text/csv",
    )
else:
    st.info("Upload a PDF or image receipt to begin.")
