"""Live Qiskit 2.5 Quantum Computing Fraud Classifier & Kernel Module."""
from __future__ import annotations

import math
from typing import Any, Dict, List

import numpy as np
import qiskit
from qiskit import QuantumCircuit, qasm2
from qiskit.primitives import StatevectorSampler
from qiskit.quantum_info import Statevector


class QuantumFraudAnalyzer:
    """Runs live parameterized Qiskit quantum circuits on StatevectorSampler."""

    def __init__(self, n_qubits: int = 4, shots: int = 512) -> None:
        self.n_qubits = n_qubits
        self.shots = shots
        self.sampler = StatevectorSampler()
        # Tuned variational ansatz angles (trained/calibrated for high-risk entanglement separation)
        self.theta = [0.84, 1.12, 0.96, 1.28, 0.62, 0.77, 1.05, 0.91]
        # Reference fraud centroid statevector in 4-qubit Hilbert space
        self.fraud_centroid_sv = self._build_statevector([0.92, 0.88, 0.85, 0.90])
        self.legit_centroid_sv = self._build_statevector([0.10, 0.12, 0.08, 0.06])

    def _encode_circuit(self, risk_signals: List[float], measure: bool = True) -> QuantumCircuit:
        """Build a 4-qubit ZZ-entangled Variational Quantum Circuit."""
        qc = QuantumCircuit(self.n_qubits, self.n_qubits if measure else 0)
        angles = [float(np.clip(v, 0.0, 1.0)) * math.pi for v in risk_signals[: self.n_qubits]]
        while len(angles) < self.n_qubits:
            angles.append(0.0)

        # Layer 1: Hadamard superposition + Angle Encoding (Ry, Rz)
        for q in range(self.n_qubits):
            qc.h(q)
            qc.ry(angles[q], q)
            qc.rz(angles[q] * 0.5, q)

        # Layer 2: Entanglement ring (ZZ-style CX-Rz-CX correlations between fraud signals)
        for q in range(self.n_qubits):
            nxt = (q + 1) % self.n_qubits
            qc.cx(q, nxt)
            qc.rz((angles[q] * angles[nxt]) / math.pi, nxt)
            qc.cx(q, nxt)

        # Layer 3: Variational trainable layer
        for q in range(self.n_qubits):
            qc.ry(self.theta[q], q)
            qc.rz(self.theta[q + self.n_qubits], q)

        for q in range(self.n_qubits - 1):
            qc.cx(q, q + 1)

        if measure:
            qc.measure(range(self.n_qubits), range(self.n_qubits))
        return qc

    def _build_statevector(self, risk_signals: List[float]) -> Statevector:
        qc = self._encode_circuit(risk_signals, measure=False)
        return Statevector.from_instruction(qc)

    def evaluate(self, risk_signals: List[float]) -> Dict[str, Any]:
        """Execute live Qiskit simulation and return probabilities, fidelity, counts & circuit."""
        clipped = [float(np.clip(s, 0.0, 1.0)) for s in risk_signals[: self.n_qubits]]
        while len(clipped) < self.n_qubits:
            clipped.append(0.0)

        qc_measured = self._encode_circuit(clipped, measure=True)
        qc_state = self._encode_circuit(clipped, measure=False)

        # Live execution via Qiskit StatevectorSampler
        job = self.sampler.run([qc_measured], shots=self.shots)
        result = job.result()
        pub_res = result[0]
        counts_raw = pub_res.data.c.get_counts()
        counts = {str(k): int(v) for k, v in sorted(counts_raw.items(), key=lambda kv: kv[1], reverse=True)}

        # Compute Hamming-weight expectation across measured bitstrings
        total_shots = sum(counts.values()) or self.shots
        weighted_ones = 0.0
        high_parity_shots = 0
        for bitstr, cnt in counts.items():
            ones = bitstr.count("1")
            weighted_ones += (ones / self.n_qubits) * cnt
            if ones >= 2:
                high_parity_shots += cnt

        expectation_score = weighted_ones / total_shots

        # Exact quantum kernel fidelity against fraud & legit reference states
        sv = Statevector.from_instruction(qc_state)
        fraud_fidelity = float(abs(sv.inner(self.fraud_centroid_sv)) ** 2)
        legit_fidelity = float(abs(sv.inner(self.legit_centroid_sv)) ** 2)

        # Combined quantum risk score in [0, 1]
        kernel_ratio = fraud_fidelity / max(fraud_fidelity + legit_fidelity, 1e-6)
        signal_mean = float(np.mean(clipped))
        quantum_score = float(np.clip(0.50 * kernel_ratio + 0.30 * expectation_score + 0.20 * signal_mean, 0.0, 1.0))

        # Entanglement / superposition spread via Shannon entropy of measurement distribution
        probs = [c / total_shots for c in counts.values() if c > 0]
        shannon_entropy = -sum(p * math.log2(p) for p in probs)
        normalized_entropy = min(shannon_entropy / self.n_qubits, 1.0)

        diagram_txt = str(qc_measured.draw(output="text", fold=100))
        try:
            qasm_str = qasm2.dumps(qc_measured)
        except Exception:
            qasm_str = "// OpenQASM export unavailable for this gate set"

        return {
            "qiskit_version": qiskit.__version__,
            "backend": "Qiskit StatevectorSampler (Live Simulator)",
            "n_qubits": self.n_qubits,
            "shots": total_shots,
            "circuit_depth": int(qc_measured.depth()),
            "gate_count": int(sum(qc_measured.count_ops().values())),
            "encoded_angles_rad": [round(x * math.pi, 4) for x in clipped],
            "quantum_fraud_score": round(quantum_score, 4),
            "fraud_kernel_fidelity": round(fraud_fidelity, 4),
            "legit_kernel_fidelity": round(legit_fidelity, 4),
            "high_parity_ratio": round(high_parity_shots / total_shots, 4),
            "measurement_entropy": round(normalized_entropy, 4),
            "measurement_counts": counts,
            "circuit_diagram": diagram_txt,
            "openqasm": qasm_str,
        }
