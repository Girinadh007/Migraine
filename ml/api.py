"""
FastAPI endpoint for the Migraine Symptom Classifier + ICHD-3 Hybrid Rule Engine.
Deployable on Render's free tier (uvicorn ml.api:app --host 0.0.0.0 --port $PORT).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ichd3_engine import evaluate_ichd3, reconcile_hybrid

ROOT = Path(__file__).resolve().parent
ARTIFACTS_DIR = ROOT / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "best_model.pkl"
METRICS_PATH = ARTIFACTS_DIR / "benchmark_metrics.json"

app = FastAPI(
    title="NeuroGuard Migraine Classifier API",
    version="1.0.0",
    description="Hybrid ML (Random Forest / XGBoost / SVM / DNN) + ICHD-3 Rule Engine API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BUNDLE: dict[str, Any] | None = None
METRICS: dict[str, Any] | None = None


def load_artifacts() -> None:
    global BUNDLE, METRICS
    if MODEL_PATH.exists():
        BUNDLE = joblib.load(MODEL_PATH)
    if METRICS_PATH.exists():
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            METRICS = json.load(f)


load_artifacts()


class SymptomPayload(BaseModel):
    Age: int = Field(default=30, ge=1, le=120)
    Duration: int = Field(default=1, ge=1, le=3)
    Frequency: int = Field(default=2, ge=1, le=30)
    Location: int = Field(default=1, ge=0, le=2)
    Character: int = Field(default=1, ge=0, le=2)
    Intensity: int = Field(default=2, ge=0, le=3)
    Nausea: int = Field(default=1, ge=0, le=1)
    Vomit: int = Field(default=0, ge=0, le=1)
    Phonophobia: int = Field(default=1, ge=0, le=1)
    Photophobia: int = Field(default=1, ge=0, le=1)
    Visual: int = Field(default=1, ge=0, le=4)
    Sensory: int = Field(default=0, ge=0, le=2)
    Dysphasia: int = Field(default=0, ge=0, le=1)
    Dysarthria: int = Field(default=0, ge=0, le=1)
    Vertigo: int = Field(default=0, ge=0, le=1)
    Tinnitus: int = Field(default=0, ge=0, le=1)
    Hypoacusis: int = Field(default=0, ge=0, le=1)
    Diplopia: int = Field(default=0, ge=0, le=1)
    Defect: int = Field(default=0, ge=0, le=1)
    Conscience: int = Field(default=0, ge=0, le=1)
    Paresthesia: int = Field(default=0, ge=0, le=1)
    DPF: int = Field(default=0, ge=0, le=1)
    # Optional extended ICHD-3 flags
    aggravated_by_activity: bool = True
    thunderclap_onset: bool = False
    motor_weakness: bool = False
    monocular_visual_loss: bool = False
    fever_stiff_neck: bool = False
    new_onset_over_50: bool = False
    headache_days_per_month: int | None = None
    migraine_days_per_month: int | None = None


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "model_loaded": BUNDLE is not None,
        "best_model": BUNDLE["best_model_name"] if BUNDLE else None,
        "features_count": len(BUNDLE["feature_columns"]) if BUNDLE else 0,
    }


@app.get("/metrics")
def get_metrics() -> dict[str, Any]:
    if METRICS is None:
        raise HTTPException(status_code=404, detail="Benchmark metrics not found. Run train_models.py first.")
    return METRICS


@app.post("/predict")
def predict(payload: SymptomPayload) -> dict[str, Any]:
    if BUNDLE is None:
        raise HTTPException(status_code=503, detail="Model artifact missing. Run train_models.py first.")

    raw = payload.model_dump()
    feature_cols = BUNDLE["feature_columns"]
    row = pd.DataFrame([[raw[c] for c in feature_cols]], columns=feature_cols)

    pipe = BUNDLE["pipeline"]
    le = BUNDLE["label_encoder"]
    proba = pipe.predict_proba(row)[0]
    pred_idx = int(proba.argmax())
    pred_label = str(le.inverse_transform([pred_idx])[0])

    probabilities = {
        str(cls): round(float(p), 4)
        for cls, p in sorted(zip(le.classes_, proba), key=lambda t: t[1], reverse=True)
    }

    return {
        "model": BUNDLE["best_model_name"],
        "predicted_subtype": pred_label,
        "confidence": round(float(proba[pred_idx]), 4),
        "probabilities": probabilities,
    }


@app.post("/classify")
def classify_hybrid(payload: SymptomPayload) -> dict[str, Any]:
    ml_result = predict(payload)
    raw = payload.model_dump()
    extras = {
        "aggravated_by_activity": raw["aggravated_by_activity"],
        "thunderclap_onset": raw["thunderclap_onset"],
        "motor_weakness": raw["motor_weakness"],
        "monocular_visual_loss": raw["monocular_visual_loss"],
        "fever_stiff_neck": raw["fever_stiff_neck"],
        "new_onset_over_50": raw["new_onset_over_50"],
        "headache_days_per_month": raw["headache_days_per_month"] or raw["Frequency"],
        "migraine_days_per_month": raw["migraine_days_per_month"] or raw["Frequency"],
    }
    ichd3 = evaluate_ichd3(raw, extras)
    hybrid = reconcile_hybrid(ml_result["predicted_subtype"], ml_result["confidence"], ichd3)
    return {
        "ml": ml_result,
        "ichd3": ichd3,
        "hybrid": hybrid,
    }
