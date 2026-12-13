"""Reinforcement Learning (Online Q-Learning) Audit Triage Policy Agent."""
from __future__ import annotations

from typing import Any, Dict, List

import numpy as np

ACTIONS = [
    "AUTO_APPROVE",
    "MANUAL_VERIFY",
    "FREEZE_DISBURSEMENT",
    "FORENSIC_ESCALATE",
]


class RLAuditAgent:
    """Tabular-Feature Q-Learning Agent that learns audit triage policy from official feedback."""

    def __init__(self, alpha: float = 0.18, gamma: float = 0.85, epsilon: float = 0.08) -> None:
        self.alpha = alpha
        self.gamma = gamma
        self.epsilon = epsilon
        # State buckets: risk_tier (0..3) x dup_flag (0..1) x queue_load (0..2) -> 24 states x 4 actions
        self.q_table = np.zeros((24, len(ACTIONS)), dtype=np.float32)
        self._bootstrap_policy()
        self.total_updates = 0
        self.cumulative_reward = 0.0
        self.reward_history: List[Dict[str, Any]] = []

    def _bootstrap_policy(self) -> None:
        """Initialize domain-aligned Q-priors so cold-start triage is sensible before online updates."""
        for risk_tier in range(4):
            for dup in range(2):
                for qload in range(3):
                    s = self._encode_state(risk_tier, dup, qload)
                    if risk_tier == 0 and dup == 0:
                        self.q_table[s] = [0.88, 0.25, -0.45, -0.70]
                    elif risk_tier == 1 and dup == 0:
                        self.q_table[s] = [0.15, 0.82, 0.30, -0.15]
                    elif risk_tier == 2 or (risk_tier == 1 and dup == 1):
                        self.q_table[s] = [-0.55, 0.45, 0.86, 0.55]
                    else:
                        self.q_table[s] = [-0.95, 0.10, 0.65, 0.94]

    @staticmethod
    def _encode_state(risk_tier: int, dup_flag: int, queue_load: int) -> int:
        return (risk_tier * 6) + (dup_flag * 3) + queue_load

    def get_state_tuple(self, composite_risk: float, duplicate_score: float, pending_queue: int) -> tuple[int, int, int]:
        if composite_risk < 0.28:
            risk_tier = 0
        elif composite_risk < 0.55:
            risk_tier = 1
        elif composite_risk < 0.78:
            risk_tier = 2
        else:
            risk_tier = 3
        dup_flag = 1 if duplicate_score >= 0.55 else 0
        queue_load = 0 if pending_queue < 8 else (1 if pending_queue < 20 else 2)
        return risk_tier, dup_flag, queue_load

    def select_action(
        self, composite_risk: float, duplicate_score: float, pending_queue: int = 5
    ) -> Dict[str, Any]:
        risk_tier, dup_flag, queue_load = self.get_state_tuple(composite_risk, duplicate_score, pending_queue)
        state_idx = self._encode_state(risk_tier, dup_flag, queue_load)
        q_vals = self.q_table[state_idx]
        best_idx = int(np.argmax(q_vals))
        return {
            "state_id": state_idx,
            "state_tuple": {
                "risk_tier": risk_tier,
                "duplicate_flag": dup_flag,
                "queue_load": queue_load,
            },
            "recommended_action": ACTIONS[best_idx],
            "action_index": best_idx,
            "q_values": {ACTIONS[i]: round(float(q_vals[i]), 4) for i in range(len(ACTIONS))},
        }

    def update_from_feedback(
        self,
        state_id: int,
        action_index: int,
        official_verdict: str,
    ) -> Dict[str, Any]:
        """Update Q-values online based on official reviewer verdict ('FRAUD_CONFIRMED' or 'LEGIT_CONFIRMED')."""
        s = int(np.clip(state_id, 0, 23))
        a = int(np.clip(action_index, 0, len(ACTIONS) - 1))

        if official_verdict == "FRAUD_CONFIRMED":
            reward_map = [-1.5, 0.6, 1.1, 1.35]
        else:  # LEGIT_CONFIRMED
            reward_map = [1.2, 0.3, -0.8, -1.25]

        reward = reward_map[a]
        best_next = float(np.max(self.q_table[s]))
        old_q = float(self.q_table[s, a])
        new_q = old_q + self.alpha * (reward + self.gamma * best_next - old_q)
        self.q_table[s, a] = new_q

        self.total_updates += 1
        self.cumulative_reward = round(self.cumulative_reward + reward, 3)
        self.reward_history.append({
            "step": self.total_updates,
            "state_id": s,
            "action": ACTIONS[a],
            "verdict": official_verdict,
            "reward": reward,
            "cumulative_reward": self.cumulative_reward,
        })
        if len(self.reward_history) > 50:
            self.reward_history = self.reward_history[-50:]

        return {
            "updated_state": s,
            "action": ACTIONS[a],
            "reward": reward,
            "new_q_value": round(float(new_q), 4),
            "total_updates": self.total_updates,
            "cumulative_reward": self.cumulative_reward,
        }

    def telemetry(self) -> Dict[str, Any]:
        return {
            "algorithm": "Online Q-Learning Audit Triage Agent",
            "actions": ACTIONS,
            "alpha": self.alpha,
            "gamma": self.gamma,
            "epsilon": self.epsilon,
            "total_updates": self.total_updates,
            "cumulative_reward": self.cumulative_reward,
            "reward_history": self.reward_history[-20:],
            "q_table_summary": [
                {
                    "risk_tier": r,
                    "dup_flag": d,
                    "q_values": {
                        ACTIONS[i]: round(float(self.q_table[self._encode_state(r, d, 0), i]), 3)
                        for i in range(len(ACTIONS))
                    },
                }
                for r in range(4)
                for d in range(2)
            ],
        }
