import React from 'react';
import { Atom, Cpu, Sparkles } from 'lucide-react';

export default function QuantumLabTab({ selectedRecord }) {
  const q = selectedRecord?.analysis?.quantum_details;

  if (!q) {
    return (
      <div className="card">
        <p style={{ color: 'var(--text-muted)' }}>Select an application from the Overview tab to inspect its live Qiskit quantum simulation.</p>
      </div>
    );
  }

  const countEntries = Object.entries(q.measurement_counts || {}).slice(0, 12);
  const maxCount = Math.max(...countEntries.map(([, c]) => c), 1);

  return (
    <div>
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label"><span>Qiskit Simulator</span><Atom size={16} color="#a855f7" /></div>
          <div className="kpi-val" style={{ fontSize: '1.15rem', color: '#e9d5ff' }}>Qiskit v{q.qiskit_version}</div>
          <div className="kpi-sub">{q.backend}</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Quantum Risk Score</span><Sparkles size={16} color="#22d3ee" /></div>
          <div className="kpi-val" style={{ color: '#22d3ee' }}>{(q.quantum_fraud_score * 100).toFixed(2)}%</div>
          <div className="kpi-sub">{q.n_qubits} qubits &bull; {q.shots} live shots &bull; depth {q.circuit_depth}</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Fraud Kernel Fidelity</span><Cpu size={16} color="#f43f5e" /></div>
          <div className="kpi-val" style={{ color: '#fda4af' }}>{q.fraud_kernel_fidelity}</div>
          <div className="kpi-sub">Legit centroid fidelity: {q.legit_kernel_fidelity}</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Measurement Entropy</span><Atom size={16} color="#10b981" /></div>
          <div className="kpi-val" style={{ color: '#6ee7b7' }}>{q.measurement_entropy}</div>
          <div className="kpi-sub">High-parity shots (≥2 ones): {(q.high_parity_ratio * 100).toFixed(1)}%</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h4 className="section-title">
            <Atom size={16} color="#a855f7" /> Live 4-Qubit Entangled Variational Circuit ({selectedRecord.application.applicant_name})
          </h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 0 }}>
            Encoded Angle Vector (rad): <code>[{(q.encoded_angles_rad || []).join(', ')}]</code> &bull; Total Gates: <strong>{q.gate_count}</strong>
          </p>
          <div className="mono-box">{q.circuit_diagram}</div>

          <h4 className="section-title" style={{ marginTop: 16 }}>OpenQASM 2.0 Circuit Specification</h4>
          <div className="mono-box" style={{ maxHeight: 190, overflowY: 'auto', color: '#93c5fd' }}>
            {q.openqasm}
          </div>
        </div>

        <div className="card">
          <h4 className="section-title">
            <Sparkles size={16} color="#22d3ee" /> Live StatevectorSampler Measurement Counts ({q.shots} Shots)
          </h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 0 }}>
            Basis bitstrings |q₃q₂q₁q₀⟩ sampled live from the entangled quantum state:
          </p>
          {countEntries.map(([state, count]) => (
            <div className="histogram-row" key={state}>
              <span className="histogram-state">|{state}⟩</span>
              <div className="histogram-bar-wrap">
                <div
                  className="histogram-bar"
                  style={{ width: `${(count / maxCount) * 100}%` }}
                />
              </div>
              <span style={{ width: 92, textAlign: 'right', color: 'var(--text-muted)' }}>
                {count} ({((count / q.shots) * 100).toFixed(1)}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
