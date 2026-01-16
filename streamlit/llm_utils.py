# streamlit/llm_utils.py

import os
import json
import base64
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from openai import OpenAI

# Load .env BEFORE reading the key
# (When you run `streamlit run app.py` inside the /streamlit folder, this will load streamlit/.env)
load_dotenv()

API_KEY = os.getenv("OPENAI_API_KEY")

if not API_KEY:
    raise RuntimeError(
        "OPENAI_API_KEY not found. Make sure it exists in streamlit/.env "
        "OR export it in your terminal: export OPENAI_API_KEY='...'"
    )

client = OpenAI(api_key=API_KEY)


def _safe_json_loads(s: str) -> Optional[Any]:
    """
    Best-effort JSON parsing: extracts the first JSON array/object if the model
    wraps it with extra text.
    """
    s = (s or "").strip()
    if not s:
        return None

    # Direct parse first
    try:
        return json.loads(s)
    except Exception:
        pass

    # Try to locate JSON array
    start = s.find("[")
    end = s.rfind("]")
    if start != -1 and end != -1 and end > start:
        try:
            return json.loads(s[start : end + 1])
        except Exception:
            pass

    # Try to locate JSON object
    start = s.find("{")
    end = s.rfind("}")
    if start != -1 and end != -1 and end > start:
        try:
            return json.loads(s[start : end + 1])
        except Exception:
            pass

    return None


def _clean_items(parsed: Any) -> List[Dict[str, Any]]:
    """
    Shared post-processing for both text and image extractors.
    Ensures correct shape and categories.
    """
    if not isinstance(parsed, list):
        return []

    cleaned: List[Dict[str, Any]] = []
    allowed = {"Food", "Rent", "Utilities", "Transport", "Misc"}

    for row in parsed:
        if not isinstance(row, dict):
            continue

        item = str(row.get("item", "")).strip()
        category = str(row.get("category", "Misc")).strip() or "Misc"

        price = row.get("price", None)
        try:
            price_num = float(price)
        except Exception:
            continue

        if not item:
            continue

        if category not in allowed:
            category = "Misc"

        cleaned.append({"item": item, "price": price_num, "category": category})

    return cleaned


def extract_items_from_receipt_text(receipt_text: str) -> List[Dict[str, Any]]:
    """
    Extract line-items from receipt text.

    Returns:
    [
      {"item": "Milk", "price": 3.49, "category": "Food"},
      ...
    ]
    """
    if not receipt_text or not receipt_text.strip():
        return []

    prompt = f"""
You are extracting structured data from receipt text.

Return ONLY valid JSON (no markdown, no commentary).

Schema:
[
  {{
    "item": string,
    "price": number,
    "category": string  // one of: Food, Rent, Utilities, Transport, Misc
  }}
]

Rules:
- Ignore totals/tax lines unless they are clearly an item.
- Price MUST be a number (no $ sign).
- If category is unclear use "Misc".

Receipt text:
{receipt_text}
""".strip()

    resp = client.responses.create(
        model="gpt-4.1-mini",
        input=prompt,
    )

    raw = getattr(resp, "output_text", "") or ""
    parsed = _safe_json_loads(raw)

    return _clean_items(parsed)


def extract_items_from_receipt_image(image_bytes: bytes) -> List[Dict[str, Any]]:
    """
    Extract line-items directly from a receipt image using OpenAI vision.

    Returns:
    [
      {"item": "Milk", "price": 3.49, "category": "Food"},
      ...
    ]
    """
    if not image_bytes:
        return []

    # Encode image as base64 for the API
    b64 = base64.b64encode(image_bytes).decode("utf-8")

    # Fast vision call: smaller model + low detail for latency
    resp = client.responses.create(
        model="gpt-4.1-mini",  # use a fast, vision-capable model in your account
        input=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "input_text",
                        "text": (
                            "You are extracting structured data from a receipt image.\n\n"
                            "Return ONLY valid JSON (no markdown, no commentary).\n\n"
                            "Schema:\n"
                            "[\n"
                            "  {\n"
                            '    \"item\": string,\n'
                            '    \"price\": number,\n'
                            '    \"category\": string  // one of: Food, Rent, Utilities, Transport, Misc\n'
                            "  }\n"
                            "]\n\n"
                            "Rules:\n"
                            "- Ignore totals/tax lines unless they are clearly an item.\n"
                            "- Price MUST be a number (no $ sign).\n"
                            "- If category is unclear use \"Misc\".\n"
                        ),
                    },
                    {
                        "type": "input_image",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{b64}",
                            "detail": "low",
                        },
                    },
                ],
            }
        ],
    )

    raw = getattr(resp, "output_text", "") or ""
    parsed = _safe_json_loads(raw)

    return _clean_items(parsed)
