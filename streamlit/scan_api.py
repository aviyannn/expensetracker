# streamlit/scan_api.py

import os
from typing import Any

from flask import Flask, request, jsonify
from flask_cors import CORS  # NEW
from dotenv import load_dotenv


from llm_utils import (
    extract_items_from_receipt_text,
    extract_items_from_receipt_image,
)
from pdf_utils import extract_text_from_pdf

# Load environment (same .env as Streamlit uses)
load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

@app.route("/api/scan-receipt", methods=["POST"])
def scan_receipt() -> Any:
    """
    Accepts a single file (PDF or image) and returns JSON: {"items": [...]}

    - CSV is intentionally rejected here because the dashboard parses CSV
      directly on the client.
    - For PDF: extract text, then use text-based extractor.
    - For images: call vision-based extractor.
    """
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded (expected field 'file')"}), 400

    uploaded_file = request.files["file"]
    filename = (uploaded_file.filename or "").lower()
    file_bytes = uploaded_file.read()

    if not file_bytes:
        return jsonify({"error": "Empty file"}), 400

    # CSV is handled in the browser, so keep this API focused on OCR.
    if filename.endswith(".csv"):
        return jsonify({"error": "CSV should be parsed on the client"}), 400

    try:
        # PDF path: extract text first
        if filename.endswith(".pdf"):
            text = extract_text_from_pdf(file_bytes)
            if not text.strip():
                return jsonify(
                    {
                        "items": [],
                        "warning": "No text extracted from PDF; it may be image-only.",
                    }
                ), 200
            items = extract_items_from_receipt_text(text)
        else:
            # Image path
            items = extract_items_from_receipt_image(file_bytes)

    except Exception as e:
        # Don’t leak full traceback to client
        return jsonify({"error": f"Failed to scan receipt: {str(e)}"}), 500

    if not isinstance(items, list):
        items = []

    return jsonify({"items": items}), 200


if __name__ == "__main__":
    port = int(os.environ.get("SCAN_API_PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=True)
