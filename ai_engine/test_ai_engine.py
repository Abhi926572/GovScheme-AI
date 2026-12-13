import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import random
from fastapi.testclient import TestClient
from main import app
from data_generator import generate_synthetic_application


def test_ai_quantum_end_to_end():
    with TestClient(app) as client:
        h = client.get("/health")
        assert h.status_code == 200
        h_json = h.json()
        assert h_json["ml_ready"] is True
        assert h_json["dl_ready"] is True
        assert h_json["quantum_ready"] is True

        rng = random.Random(101)
        legit_app, _, _ = generate_synthetic_application(rng, scenario="legit")
        fraud_app, _, _ = generate_synthetic_application(rng, scenario="forged_doc")

        r_legit = client.post("/analyze", json={"application": legit_app, "existing_records": []})
        r_fraud = client.post("/analyze", json={"application": fraud_app, "existing_records": []})

        assert r_legit.status_code == 200
        assert r_fraud.status_code == 200

        j_legit = r_legit.json()
        j_fraud = r_fraud.json()

        assert j_fraud["composite_risk"] > j_legit["composite_risk"]
        assert "quantum_details" in j_fraud
        assert sum(j_fraud["quantum_details"]["measurement_counts"].values()) == 512
        assert len(j_fraud["deep_learning_details"]["rnn_temporal_attention"]) == 12

        # Test RL online update
        rl_res = client.post(
            "/rl/feedback",
            json={
                "state_id": j_fraud["rl_decision"]["state_id"],
                "action_index": j_fraud["rl_decision"]["action_index"],
                "official_verdict": "FRAUD_CONFIRMED",
            },
        )
        assert rl_res.status_code == 200
        assert rl_res.json()["update"]["total_updates"] >= 1
