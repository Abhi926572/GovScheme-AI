"""Synthetic dataset & realistic live application generator for Government Welfare Schemes."""
from __future__ import annotations

import hashlib
import random
from typing import Any, Dict, List, Tuple

SCHEMES: Dict[str, Dict[str, Any]] = {
    "PENSION_ELDERLY": {
        "id_code": 1,
        "label": "Senior Citizen Dignity Pension",
        "max_income": 180000,
        "typical_grant": 24000,
        "min_age": 60,
    },
    "SCHOLARSHIP_MERIT": {
        "id_code": 2,
        "label": "National Merit Scholarship",
        "max_income": 300000,
        "typical_grant": 45000,
        "min_age": 16,
    },
    "HOUSING_SUBSIDY": {
        "id_code": 3,
        "label": "Urban & Rural Housing Grant",
        "max_income": 350000,
        "typical_grant": 150000,
        "min_age": 21,
    },
    "FARMER_RELIEF": {
        "id_code": 4,
        "label": "Smallholder Farmer Input Subsidy",
        "max_income": 250000,
        "typical_grant": 36000,
        "min_age": 18,
    },
    "FOOD_RATION": {
        "id_code": 5,
        "label": "Essential Nutrition & Ration Aid",
        "max_income": 150000,
        "typical_grant": 18000,
        "min_age": 18,
    },
}

LEGIT_DOCS = [
    "Verified municipal income certificate issued after field inspection by revenue officer. Household dependent details match civil registry.",
    "Original bank passbook extract and biometric e-KYC verified at local citizen service center. Supporting ward endorsement attached.",
    "Academic enrollment verified by registrar office with stamped attendance transcript and authentic guardian income declaration.",
    "Landholding record verified against state cadastral registry; seasonal crop sowing declaration countersigned by village officer.",
    "Senior citizen birth extract verified with municipal archive and active pensioner life-certificate attestation.",
]

FRAUD_DOCS = [
    "URGENT override approved without verification. Duplicate photocopy submitted with altered income digits and mismatched seal.",
    "Unverified self-declaration claiming zero income while operating commercial fleet. Document font mismatch and missing registrar stamp.",
    "Template affidavit reused across multiple applicants with identical bank routing and fabricated notary reference number.",
    "Scanned certificate shows cropped signature block, inconsistent registration date, and contradictory occupation statement.",
    "Emergency manual bypass requested; applicant address unverifiable and supporting PDF metadata indicates repeated editing.",
]

FIRST_NAMES = [
    "Aarav", "Priya", "Rohan", "Meera", "Vikram", "Ananya", "Karthik", "Divya",
    "Suresh", "Lakshmi", "Nikhil", "Kavita", "Arjun", "Sneha", "Rajesh", "Pooja",
]
LAST_NAMES = [
    "Sharma", "Patel", "Reddy", "Nair", "Verma", "Iyer", "Singh", "Kulkarni",
    "Gupta", "Das", "Rao", "Joshi", "Mehta", "Pillai",
]
DISTRICTS = [
    "North-Metro", "East-Delta", "West-Highland", "South-Coast", "Central-Plains", "River-Valley"
]


def _hash_id(seed_str: str) -> str:
    return hashlib.sha256(seed_str.encode("utf-8")).hexdigest()[:12].upper()


def generate_transaction_sequence(fraud_type: str, rng: random.Random) -> List[Dict[str, float]]:
    """Generate a 12-step historical transaction sequence for RNN analysis."""
    seq: List[Dict[str, float]] = []
    for step in range(12):
        if fraud_type == "tx_spike":
            is_spike = step in (9, 10, 11) or rng.random() < 0.35
            amount = rng.uniform(18000, 65000) if is_spike else rng.uniform(500, 3000)
            hour_anomaly = rng.uniform(0.7, 1.0) if is_spike else rng.uniform(0.05, 0.3)
            velocity = rng.uniform(0.75, 1.0) if is_spike else rng.uniform(0.1, 0.35)
            round_flag = 1.0 if (is_spike or rng.random() < 0.6) else 0.0
            merchant_risk = rng.uniform(0.65, 0.98) if is_spike else rng.uniform(0.1, 0.4)
        elif fraud_type in ("duplicate", "forged_doc", "income_fraud"):
            amount = rng.uniform(4000, 28000)
            hour_anomaly = rng.uniform(0.3, 0.85)
            velocity = rng.uniform(0.4, 0.85)
            round_flag = 1.0 if rng.random() < 0.5 else 0.0
            merchant_risk = rng.uniform(0.4, 0.85)
        else:
            amount = rng.uniform(800, 6500)
            hour_anomaly = rng.uniform(0.0, 0.25)
            velocity = rng.uniform(0.05, 0.3)
            round_flag = 1.0 if rng.random() < 0.1 else 0.0
            merchant_risk = rng.uniform(0.02, 0.28)

        seq.append({
            "step": step + 1,
            "amount": round(amount, 2),
            "hour_anomaly": round(hour_anomaly, 3),
            "velocity": round(velocity, 3),
            "round_flag": round_flag,
            "merchant_risk": round(merchant_risk, 3),
        })
    return seq


def extract_numeric_features(app: Dict[str, Any], duplicate_score: float = 0.0) -> List[float]:
    """Convert an application + transaction history into a normalized 12-dim feature vector."""
    scheme = SCHEMES.get(app["scheme_code"], SCHEMES["PENSION_ELDERLY"])
    max_inc = float(scheme["max_income"])
    claimed_income = float(app.get("claimed_income", 0))
    estimated_asset_income = float(app.get("estimated_asset_income", claimed_income))
    income_ratio = min(claimed_income / max(max_inc, 1.0), 2.5)
    income_mismatch = max(0.0, (estimated_asset_income - claimed_income) / max(max_inc, 1.0))
    income_mismatch = min(income_mismatch, 3.0)

    age = float(app.get("age", 35))
    age_deficit = max(0.0, (scheme["min_age"] - age) / 20.0)

    requested_amount = float(app.get("requested_amount", scheme["typical_grant"]))
    grant_ratio = min(requested_amount / max(scheme["typical_grant"], 1.0), 3.0)

    txs = app.get("transactions") or []
    if txs:
        avg_amt = sum(t["amount"] for t in txs) / len(txs)
        max_amt = max(t["amount"] for t in txs)
        avg_hour = sum(t["hour_anomaly"] for t in txs) / len(txs)
        avg_vel = sum(t["velocity"] for t in txs) / len(txs)
        round_ratio = sum(t["round_flag"] for t in txs) / len(txs)
        avg_merch = sum(t["merchant_risk"] for t in txs) / len(txs)
    else:
        avg_amt, max_amt, avg_hour, avg_vel, round_ratio, avg_merch = 2000.0, 4000.0, 0.1, 0.15, 0.1, 0.1

    doc_edits = float(app.get("doc_metadata_edits", 0))
    prior_claims = float(app.get("prior_claims_count", 0))

    return [
        round(income_ratio, 4),
        round(income_mismatch, 4),
        round(age_deficit, 4),
        round(grant_ratio, 4),
        round(min(avg_amt / 50000.0, 2.0), 4),
        round(min(max_amt / 70000.0, 2.0), 4),
        round(avg_hour, 4),
        round(avg_vel, 4),
        round(round_ratio, 4),
        round(avg_merch, 4),
        round(min(doc_edits / 10.0, 1.5), 4),
        round(min(duplicate_score + prior_claims * 0.2, 2.0), 4),
    ]


def generate_synthetic_application(
    rng: random.Random,
    scenario: str | None = None,
    shared_bank_pool: List[str] | None = None,
) -> Tuple[Dict[str, Any], int, str]:
    """Generate one synthetic application along with ground-truth label (0/1) and fraud_type."""
    scheme_code = rng.choice(list(SCHEMES.keys()))
    scheme = SCHEMES[scheme_code]

    if scenario is None:
        r = rng.random()
        if r < 0.62:
            fraud_type = "legit"
        elif r < 0.72:
            fraud_type = "duplicate"
        elif r < 0.82:
            fraud_type = "forged_doc"
        elif r < 0.91:
            fraud_type = "income_fraud"
        else:
            fraud_type = "tx_spike"
    else:
        fraud_type = scenario

    is_fraud = 0 if fraud_type == "legit" else 1
    name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
    district = rng.choice(DISTRICTS)

    age = rng.randint(max(scheme["min_age"], 18), 78)
    if fraud_type == "income_fraud" and rng.random() < 0.35:
        age = max(14, scheme["min_age"] - rng.randint(3, 12))

    if fraud_type == "legit":
        claimed_income = rng.randint(int(scheme["max_income"] * 0.25), int(scheme["max_income"] * 0.88))
        estimated_asset_income = int(claimed_income * rng.uniform(0.9, 1.15))
        requested_amount = int(scheme["typical_grant"] * rng.uniform(0.85, 1.05))
        doc_text = rng.choice(LEGIT_DOCS) + f" Applicant {name} residing in {district} verified."
        doc_edits = rng.randint(0, 1)
        prior_claims = rng.randint(0, 1)
        dup_score = rng.uniform(0.0, 0.12)
        bank_acct = f"BNK-{rng.randint(100000, 999999)}"
        national_id = f"NID-{_hash_id(name + str(rng.random()))[:8]}"
    else:
        if fraud_type == "income_fraud":
            claimed_income = rng.randint(18000, int(scheme["max_income"] * 0.5))
            estimated_asset_income = int(scheme["max_income"] * rng.uniform(1.5, 3.2))
            doc_text = rng.choice(FRAUD_DOCS) + f" Claimed minimal income despite high asset footprint in {district}."
            doc_edits = rng.randint(2, 6)
            prior_claims = rng.randint(1, 3)
            dup_score = rng.uniform(0.1, 0.4)
        elif fraud_type == "forged_doc":
            claimed_income = rng.randint(45000, int(scheme["max_income"] * 0.95))
            estimated_asset_income = int(claimed_income * rng.uniform(1.1, 1.8))
            doc_text = rng.choice(FRAUD_DOCS) + f" Metadata tampering detected on PDF certificate for {name}."
            doc_edits = rng.randint(5, 12)
            prior_claims = rng.randint(1, 3)
            dup_score = rng.uniform(0.2, 0.55)
        elif fraud_type == "duplicate":
            claimed_income = rng.randint(40000, int(scheme["max_income"] * 0.85))
            estimated_asset_income = int(claimed_income * rng.uniform(1.0, 1.5))
            doc_text = rng.choice(FRAUD_DOCS) + f" Shared bank routing and recurring identity hash in {district}."
            doc_edits = rng.randint(2, 7)
            prior_claims = rng.randint(2, 5)
            dup_score = rng.uniform(0.68, 0.98)
        else:  # tx_spike
            claimed_income = rng.randint(50000, int(scheme["max_income"] * 0.9))
            estimated_asset_income = int(claimed_income * rng.uniform(1.3, 2.3))
            doc_text = rng.choice(LEGIT_DOCS if rng.random() < 0.35 else FRAUD_DOCS) + " Rapid post-disbursement cash-out alert."
            doc_edits = rng.randint(1, 5)
            prior_claims = rng.randint(1, 4)
            dup_score = rng.uniform(0.15, 0.5)

        requested_amount = int(scheme["typical_grant"] * rng.uniform(1.15, 2.2))
        if shared_bank_pool and fraud_type == "duplicate":
            bank_acct = rng.choice(shared_bank_pool)
        else:
            bank_acct = f"BNK-{rng.randint(100000, 999999)}"
        national_id = f"NID-{_hash_id(name + str(rng.random()))[:8]}"

    app = {
        "applicant_name": name,
        "national_id": national_id,
        "bank_account": bank_acct,
        "district": district,
        "age": age,
        "scheme_code": scheme_code,
        "scheme_label": scheme["label"],
        "claimed_income": claimed_income,
        "estimated_asset_income": estimated_asset_income,
        "requested_amount": requested_amount,
        "document_text": doc_text,
        "doc_metadata_edits": doc_edits,
        "prior_claims_count": prior_claims,
        "transactions": generate_transaction_sequence(fraud_type, rng),
        "synthetic_duplicate_hint": round(dup_score, 3),
    }
    return app, is_fraud, fraud_type


def build_training_corpus(n_samples: int = 900, seed: int = 42) -> List[Tuple[Dict[str, Any], int, str]]:
    rng = random.Random(seed)
    shared_banks = [f"BNK-SHARED-{i}" for i in range(100, 112)]
    return [generate_synthetic_application(rng, None, shared_banks) for _ in range(n_samples)]
