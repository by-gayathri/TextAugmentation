"""
server.py  –  FastAPI backend for TextForge
Run:  uvicorn server:app --reload --port 8000 --timeout-keep-alive 120
"""
from __future__ import annotations
import io
import csv
import json
import traceback
from typing import List, Optional

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from augmentor import TextAugmentor

app = FastAPI(title="TextForge API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request / Response models ─────────────────────────────────────────────────

class AugmentRequest(BaseModel):
    sentences: List[str]
    techniques: dict          # {"synonym": bool, "swap": bool, ...}
    intensity: float = 0.2
    num_variations: int = 2
    bt_lang: str = "de"


class AugmentResult(BaseModel):
    original: str
    augmented: str
    techniques: str
    variation: int


# ── Routes ────────────────────────────────────────────────────────────────────

@app.post("/augment", response_model=List[AugmentResult])
async def augment(req: AugmentRequest):
    if not any(req.techniques.values()):
        raise HTTPException(400, "Enable at least one technique.")
    if not req.sentences:
        raise HTTPException(400, "No sentences provided.")

    aug = TextAugmentor(
        techniques=req.techniques,
        intensity=req.intensity,
        bt_lang=req.bt_lang,
    )

    results = []
    try:
        for sent in req.sentences:
            for v in range(req.num_variations):
                aug_text, applied = aug.augment(sent)
                # Surface any per-sentence errors as a 500 with detail
                for a in applied:
                    if a.startswith("ERROR"):
                        raise HTTPException(status_code=500, detail=a)
                results.append(AugmentResult(
                    original=sent,
                    augmented=aug_text,
                    techniques=", ".join(applied),
                    variation=v + 1,
                ))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}\n{traceback.format_exc()}")

    return results


@app.post("/warmup-backtrans")
async def warmup_backtrans(bt_lang: str = "de"):
    """
    Pre-load MarianMT models so the first /augment call doesn't time out.
    Call this once after starting the server if you plan to use Back-Translation.
    """
    try:
        from augmentor import _get_marian, _LANG_MODEL
        lang = bt_lang.lower() if bt_lang.lower() in _LANG_MODEL else "de"
        fwd, bwd = _LANG_MODEL[lang]
        _get_marian(fwd)
        _get_marian(bwd)
        return {"status": "ok", "lang": lang, "models_loaded": [fwd, bwd]}
    except Exception as exc:
        raise HTTPException(500, f"Model load failed: {exc}")


@app.post("/upload-csv-columns")
async def get_csv_columns(file: UploadFile = File(...)):
    """Return column names from an uploaded CSV so the UI can let the user pick."""
    content = await file.read()
    reader = csv.reader(io.StringIO(content.decode("utf-8", errors="ignore")))
    headers = next(reader, [])
    return {"columns": headers, "content": content.decode("utf-8", errors="ignore")}


@app.get("/download-csv")
async def download_csv(data: str):
    """Receive JSON-encoded results list and return a CSV file."""
    rows = json.loads(data)
    buf = io.StringIO()
    if rows:
        writer = csv.DictWriter(buf, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=textforge_results.csv"},
    )
