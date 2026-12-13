"""NLP & Classical Machine Learning Engine (scikit-learn) for Welfare Fraud Detection."""
from __future__ import annotations

import inspect
import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Tuple

import numpy as np
from sklearn.ensemble import GradientBoostingClassifier, IsolationForest, RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.preprocessing import StandardScaler

from data_generator import SCHEMES, extract_numeric_features

SUSPICIOUS_KEYWORDS = [
    "override", "bypass", "duplicate", "photocopy", "altered", "mismatch",
    "unverified", "fabricated", "tampering", "cropped", "template", "reused",
    "emergency", "repeated editing", "zero income", "unverifiable",
]


class NlpMlFraudEngine:
    """Combines TF-IDF NLP analysis, entity/duplicate matching, RF, GBDT, and Isolation Forest."""

    def __init__(self) -> None:
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), max_features=350, stop_words="english")
        lr_params = {"max_iter": 600}
        if "alpha" in inspect.signature(LogisticRegression.__init__).parameters:
            lr_params["alpha"] = 1.0 / 1.5
        else:
            lr_params["C"] = 1.5
        self.nlp_clf = LogisticRegression(**lr_params)
        self.scaler = StandardScaler()
        self.rf = RandomForestClassifier(n_estimators=120, max_depth=8, random_state=42)
        self.gbdt = GradientBoostingClassifier(n_estimators=100, learning_rate=0.08, max_depth=4, random_state=42)
        self.iso = IsolationForest(contamination=0.32, random_state=42)
        self.metrics: Dict[str, Any] = {}
        self.is_trained = False

    def train(self, corpus: List[Tuple[Dict[str, Any], int, str]]) -> Dict[str, Any]:
        texts = [item[0]["document_text"] for item in corpus]
        y = np.array([item[1] for item in corpus], dtype=np.int64)

        # Holdout split (last 20% for honest evaluation metrics)
        split = int(len(corpus) * 0.8)
        X_text = self.vectorizer.fit_transform(texts)
        self.nlp_clf.fit(X_text[:split], y[:split])
        nlp_probs = self.nlp_clf.predict_proba(X_text)[:, 1]

        X_num = np.array(
            [
                extract_numeric_features(item[0], item[0].get("synthetic_duplicate_hint", 0.0)) + [nlp_probs[i]]
                for i, item in enumerate(corpus)
            ],
            dtype=np.float32,
        )

        X_train, X_val = X_num[:split], X_num[split:]
        y_train, y_val = y[:split], y[split:]

        X_train_s = self.scaler.fit_transform(X_train)
        X_val_s = self.scaler.transform(X_val)

        self.rf.fit(X_train_s, y_train)
        self.gbdt.fit(X_train_s, y_train)
        self.iso.fit(X_train_s[y_train == 0])

        rf_val = self.rf.predict_proba(X_val_s)[:, 1]
        gb_val = self.gbdt.predict_proba(X_val_s)[:, 1]
        ens_val = 0.5 * rf_val + 0.5 * gb_val
        nlp_val = self.nlp_clf.predict_proba(X_text[split:])[:, 1]

        self.metrics = {
            "training_samples": len(corpus),
            "validation_samples": len(y_val),
            "rf_accuracy": round(float(accuracy_score(y_val, rf_val >= 0.5)), 4),
            "gbdt_accuracy": round(float(accuracy_score(y_val, gb_val >= 0.5)), 4),
            "ensemble_roc_auc": round(float(roc_auc_score(y_val, ens_val)), 4),
            "nlp_roc_auc": round(float(roc_auc_score(y_val, nlp_val)), 4),
        }
        self.is_trained = True
        return self.metrics

    def check_duplicates(
        self, app: Dict[str, Any], existing_records: List[Dict[str, Any]]
    ) -> Tuple[float, List[str]]:
        """Detect shared bank accounts, identical national IDs, or near-duplicate names/text."""
        reasons: List[str] = []
        dup_score = float(app.get("synthetic_duplicate_hint", 0.0))

        bank = (app.get("bank_account") or "").strip().upper()
        nid = (app.get("national_id") or "").strip().upper()
        name = (app.get("applicant_name") or "").strip().lower()
        doc = (app.get("document_text") or "").strip().lower()

        matched_bank = 0
        matched_nid = 0
        max_name_sim = 0.0
        max_doc_sim = 0.0

        for rec in existing_records:
            if bank and rec.get("bank_account", "").strip().upper() == bank:
                matched_bank += 1
            if nid and rec.get("national_id", "").strip().upper() == nid:
                matched_nid += 1
            rec_name = rec.get("applicant_name", "").strip().lower()
            if name and rec_name:
                sim = SequenceMatcher(None, name, rec_name).ratio()
                if sim > max_name_sim:
                    max_name_sim = sim
            rec_doc = rec.get("document_text", "").strip().lower()
            if doc and rec_doc:
                dsim = SequenceMatcher(None, doc[:120], rec_doc[:120]).ratio()
                if dsim > max_doc_sim:
                    max_doc_sim = dsim

        if matched_nid > 0:
            dup_score = max(dup_score, 0.92)
            reasons.append(f"Duplicate National ID detected across {matched_nid} existing record(s)")
        if matched_bank > 0:
            dup_score = max(dup_score, 0.84)
            reasons.append(f"Shared Bank Account ({bank}) linked to {matched_bank} other beneficiary(ies)")
        if max_name_sim >= 0.88 and matched_nid == 0:
            dup_score = max(dup_score, 0.65)
            reasons.append(f"Near-duplicate identity fuzzy match ({round(max_name_sim * 100, 1)}% similarity)")
        if max_doc_sim >= 0.82:
            dup_score = max(dup_score, 0.72)
            reasons.append(f"Templated/reused supporting document text ({round(max_doc_sim * 100, 1)}% overlap)")

        return min(dup_score, 1.0), reasons

    def analyze_nlp(self, app: Dict[str, Any]) -> Dict[str, Any]:
        """Run TF-IDF classifier + entity/keyword extraction on supporting text."""
        text = app.get("document_text", "")
        X_txt = self.vectorizer.transform([text])
        nlp_prob = float(self.nlp_clf.predict_proba(X_txt)[0, 1])

        lowered = text.lower()
        flagged_terms = [kw for kw in SUSPICIOUS_KEYWORDS if kw in lowered]
        # Boost slightly if explicit tampering terms appear even in custom text
        keyword_boost = min(len(flagged_terms) * 0.12, 0.45)
        combined_nlp = float(np.clip(0.72 * nlp_prob + 0.28 * keyword_boost, 0.0, 1.0))

        word_count = len(re.findall(r"\w+", text))
        return {
            "nlp_fraud_score": round(combined_nlp, 4),
            "tfidf_classifier_prob": round(nlp_prob, 4),
            "flagged_terms": flagged_terms,
            "word_count": word_count,
            "doc_metadata_edits": int(app.get("doc_metadata_edits", 0)),
        }

    def predict(
        self, app: Dict[str, Any], existing_records: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Run full NLP + duplicate check + ML ensemble + Isolation Forest."""
        dup_score, dup_reasons = self.check_duplicates(app, existing_records)
        nlp_res = self.analyze_nlp(app)
        base_feats = extract_numeric_features(app, dup_score)
        full_feats = np.array([base_feats + [nlp_res["nlp_fraud_score"]]], dtype=np.float32)
        scaled = self.scaler.transform(full_feats)

        rf_prob = float(self.rf.predict_proba(scaled)[0, 1])
        gb_prob = float(self.gbdt.predict_proba(scaled)[0, 1])

        # IsolationForest decision_function: negative = anomaly
        iso_raw = float(self.iso.decision_function(scaled)[0])
        iso_anomaly = float(np.clip(0.5 - iso_raw * 1.8, 0.0, 1.0))

        ml_ensemble = float(np.clip(0.45 * rf_prob + 0.40 * gb_prob + 0.15 * iso_anomaly, 0.0, 1.0))

        # Domain & XAI reason extraction
        reasons = list(dup_reasons)
        scheme = SCHEMES.get(app.get("scheme_code", "PENSION_ELDERLY"), SCHEMES["PENSION_ELDERLY"])
        claimed = float(app.get("claimed_income", 0))
        asset_est = float(app.get("estimated_asset_income", claimed))

        if claimed > scheme["max_income"]:
            reasons.append(f"Claimed income ({int(claimed):,}) exceeds scheme ceiling ({scheme['max_income']:,})")
        if asset_est > claimed * 1.45 and asset_est > scheme["max_income"]:
            reasons.append(
                f"Income declaration mismatch: claimed {int(claimed):,} vs inferred asset capacity {int(asset_est):,}"
            )
        if int(app.get("age", 35)) < scheme["min_age"]:
            reasons.append(f"Applicant age ({app.get('age')}) below scheme minimum ({scheme['min_age']})")
        if nlp_res["flagged_terms"]:
            reasons.append(f"NLP flagged high-risk document terms: {', '.join(nlp_res['flagged_terms'][:4])}")
        if int(app.get("doc_metadata_edits", 0)) >= 3:
            reasons.append(f"Supporting document shows {app.get('doc_metadata_edits')} suspicious metadata revisions")

        return {
            "ml_ensemble_score": round(ml_ensemble, 4),
            "rf_score": round(rf_prob, 4),
            "gbdt_score": round(gb_prob, 4),
            "isolation_anomaly_score": round(iso_anomaly, 4),
            "duplicate_score": round(dup_score, 4),
            "nlp": nlp_res,
            "numeric_features": base_feats,
            "reasons": reasons,
        }
