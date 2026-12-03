"""
Optional layer-2 engine: multilingual sentence embeddings (multilingual-e5-small).

    pip install -r requirements.txt
    uvicorn app:app --port 8088
    TABBAT_EMBEDDINGS_URL=http://localhost:8088 npm run dev

POST /match {"query": str, "candidates": [{"id": str, "text": str}]}
returns the best candidate with a calibrated score on the same 0..1 scale as
the in-process TF-IDF matcher, or null. Raw cosine similarities from e5 sit in
a narrow band (~0.7-0.95), so they are rescaled with CAL_LOW/CAL_HIGH, which
should be re-fitted with scripts/eval.mts against this engine before use.
"""
from functools import lru_cache

from fastapi import FastAPI
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer

MODEL = "intfloat/multilingual-e5-small"
CAL_LOW, CAL_HIGH = 0.78, 0.92

app = FastAPI(title="Tabbat embeddings")
model = SentenceTransformer(MODEL)


class Candidate(BaseModel):
    id: str
    text: str


class MatchRequest(BaseModel):
    query: str
    candidates: list[Candidate]


@lru_cache(maxsize=4096)
def embed_passage(text: str):
    return model.encode(f"passage: {text}", normalize_embeddings=True)


@app.post("/match")
def match(req: MatchRequest):
    if not req.candidates:
        return None
    q = model.encode(f"query: {req.query}", normalize_embeddings=True)
    best_id, best = None, -1.0
    for c in req.candidates:
        s = float(q @ embed_passage(c.text))
        if s > best:
            best_id, best = c.id, s
    calibrated = max(0.0, min(1.0, (best - CAL_LOW) / (CAL_HIGH - CAL_LOW)))
    return {"id": best_id, "raw": best, "calibrated": calibrated}


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL}
