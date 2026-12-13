"""FastAPI AI + NLP + Deep Learning (CNN/RNN) + RL + Live Qiskit Quantum Microservice."""
from __future__ import annotations

import random
import time
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from data_generator import SCHEMES, build_training_corpus, generate_synthetic_application
from deep_learning_module import DeepLearningFraudEngine
from nlp_ml_module import NlpMlFraudEngine
from quantum_module import QuantumFraudAnalyzer
from rl_module import RLAuditAgent


class TransactionItem(BaseModel):
    step: int
    amount: float
    hour_anomaly: float = 0.1
    velocity: float = 0.1
    round_flag: float = 0.0
    merchant_risk: float = 0.1


class ApplicationPayload(BaseModel):
    applicant_name: str
    national_id: str
    bank_account: str
    district: str = "Central-Plains"
    age: int = 35
    scheme_code: str = "PENSION_ELDERLY"
    claimed_income: float
    estimated_asset_income: Optional[float] = None
    requested_amount: float
    document_text: str
    doc_metadata_edits: int = 0
    prior_claims_count: int = 0
    synthetic_duplicate_hint: float = 0.0
    transactions: List[TransactionItem] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    application: ApplicationPayload
    existing_records: List[Dict[str, Any]] = Field(default_factory=list)
    pending_queue: int = 5


class RLFeedbackRequest(BaseModel):
    state_id: int
    action_index: int
    official_verdict: str  # "FRAUD_CONFIRMED" | "LEGIT_CONFIRMED"


class SimulateRequest(BaseModel):
    scenario: Optional[str] = None  # "legit" | "duplicate" | "forged_doc" | "income_fraud" | "tx_spike" | None


nlp_ml_engine = NlpMlFraudEngine()
dl_engine = DeepLearningFraudEngine()
quantum_engine = QuantumFraudAnalyzer(n_qubits=4, shots=512)
rl_agent = RLAuditAgent()
startup_stats: Dict[str, Any] = {}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    t0 = time.perf_counter()
    corpus = build_training_corpus(n_samples=900, seed=42)
    ml_metrics = nlp_ml_engine.train(corpus)

    # Compute NLP scores for CNN training alignment
    texts = [item[0]["document_text"] for item in corpus]
    nlp_probs = nlp_ml_engine.nlp_clf.predict_proba(nlp_ml_engine.vectorizer.transform(texts))[:, 1].tolist()
    dl_metrics = dl_engine.train(corpus, nlp_probs, epochs=18)

    elapsed = round(time.perf_counter() - t0, 2)
    startup_stats.update({
        "boot_time_sec": elapsed,
        "ml_nlp": ml_metrics,
        "deep_learning": dl_metrics,
        "quantum": {
            "qiskit_version": quantum_engine.evaluate([0.5, 0.5, 0.5, 0.5])["qiskit_version"],
            "n_qubits": quantum_engine.n_qubits,
            "shots": quantum_engine.shots,
            "backend": "Qiskit StatevectorSampler",
        },
    })
    yield


app = FastAPI(
    title="GovScheme AI + Quantum Fraud Shield",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "online",
        "ml_ready": nlp_ml_engine.is_trained,
        "dl_ready": dl_engine.is_trained,
        "quantum_ready": True,
        "rl_updates": rl_agent.total_updates,
        "startup": startup_stats,
    }


@app.get("/models/metrics")
def model_metrics() -> Dict[str, Any]:
    return {
        "ml_nlp": nlp_ml_engine.metrics,
        "deep_learning": dl_engine.metrics,
        "rl_agent": rl_agent.telemetry(),
        "quantum": startup_stats.get("quantum", {}),
        "schemes": SCHEMES,
    }


@app.post("/analyze")
def analyze_application(req: AnalyzeRequest) -> Dict[str, Any]:
    t0 = time.perf_counter()
    app_dict = req.application.model_dump()
    if app_dict.get("estimated_asset_income") is None:
        app_dict["estimated_asset_income"] = app_dict["claimed_income"]

    # 1. NLP + Classical ML Ensemble + Duplicate Detection
    ml_res = nlp_ml_engine.predict(app_dict, req.existing_records)
    nlp_score = ml_res["nlp"]["nlp_fraud_score"]
    dup_score = ml_res["duplicate_score"]

    # 2. Deep Learning: 1D-CNN & LSTM RNN
    dl_res = dl_engine.predict(app_dict, nlp_score, dup_score)

    # 3. Live Qiskit Quantum Computing Simulation (4-qubit entangled feature map + VQC)
    scheme = SCHEMES.get(app_dict["scheme_code"], SCHEMES["PENSION_ELDERLY"])
    income_mismatch_norm = min(
        max(0.0, (app_dict["estimated_asset_income"] - app_dict["claimed_income"]) / max(scheme["max_income"], 1.0)),
        1.0,
    )
    if app_dict["claimed_income"] > scheme["max_income"]:
        income_mismatch_norm = max(income_mismatch_norm, 0.85)

    quantum_signals = [
        income_mismatch_norm,
        nlp_score,
        dl_res["rnn_fraud_score"],
        dup_score,
    ]
    quantum_res = quantum_engine.evaluate(quantum_signals)

    # 4. Composite Hybrid Risk Score (ML + NLP + CNN + RNN + Quantum)
    composite_risk = round(
        float(
            0.28 * ml_res["ml_ensemble_score"]
            + 0.16 * nlp_score
            + 0.18 * dl_res["cnn_fraud_score"]
            + 0.18 * dl_res["rnn_fraud_score"]
            + 0.20 * quantum_res["quantum_fraud_score"]
        ),
        4,
    )
    risk_percent = round(composite_risk * 100.0, 2)
    if composite_risk >= 0.72:
        risk_tier = "CRITICAL"
    elif composite_risk >= 0.50:
        risk_tier = "HIGH"
    elif composite_risk >= 0.28:
        risk_tier = "MEDIUM"
    else:
        risk_tier = "LOW"

    # 5. Reinforcement Learning Triage Decision
    rl_decision = rl_agent.select_action(composite_risk, dup_score, req.pending_queue)

    # Compile unified XAI reasons
    reasons = list(ml_res["reasons"])
    if dl_res["rnn_fraud_score"] >= 0.60:
        peak_step = int(max(range(len(dl_res["rnn_temporal_attention"])), key=lambda i: dl_res["rnn_temporal_attention"][i])) + 1
        reasons.append(f"LSTM RNN flagged abnormal transaction trajectory (peak attention at step #{peak_step})")
    if dl_res["cnn_fraud_score"] >= 0.62:
        reasons.append("1D-CNN detected multi-field tampering / forgery signature across beneficiary features")
    if quantum_res["quantum_fraud_score"] >= 0.60:
        reasons.append(
            f"Qiskit VQC elevated quantum risk (fraud fidelity {quantum_res['fraud_kernel_fidelity']:.2f}, high-parity shots {quantum_res['high_parity_ratio']*100:.1f}%)"
        )
    if not reasons:
        reasons.append("All beneficiary, document NLP, temporal RNN, and quantum checks within normal bounds")

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return {
        "composite_risk": composite_risk,
        "risk_percent": risk_percent,
        "risk_tier": risk_tier,
        "latency_ms": latency_ms,
        "models": {
            "ml_ensemble_score": ml_res["ml_ensemble_score"],
            "rf_score": ml_res["rf_score"],
            "gbdt_score": ml_res["gbdt_score"],
            "isolation_anomaly_score": ml_res["isolation_anomaly_score"],
            "nlp_score": nlp_score,
            "duplicate_score": dup_score,
            "cnn_score": dl_res["cnn_fraud_score"],
            "rnn_score": dl_res["rnn_fraud_score"],
            "quantum_score": quantum_res["quantum_fraud_score"],
        },
        "nlp_details": ml_res["nlp"],
        "deep_learning_details": dl_res,
        "quantum_details": quantum_res,
        "rl_decision": rl_decision,
        "xai_reasons": reasons,
    }


@app.post("/rl/feedback")
def rl_feedback(req: RLFeedbackRequest) -> Dict[str, Any]:
    update = rl_agent.update_from_feedback(req.state_id, req.action_index, req.official_verdict)
    return {
        "update": update,
        "telemetry": rl_agent.telemetry(),
    }


@app.post("/simulate/generate")
def simulate_generate(req: SimulateRequest) -> Dict[str, Any]:
    rng = random.Random()
    app_data, ground_truth, fraud_type = generate_synthetic_application(rng, req.scenario)
    return {
        "application": app_data,
        "ground_truth_is_fraud": bool(ground_truth),
        "scenario_type": fraud_type,
    }
