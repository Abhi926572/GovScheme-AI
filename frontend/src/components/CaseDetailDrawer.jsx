import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Cpu,
  Atom,
  Brain,
  X,
} from 'lucide-react';

export default function CaseDetailDrawer({ record, onClose, onReview, busy }) {
  if (!record) return null;
  const { application: app, analysis, bitStorageMeta } = record;
  const m = analysis.models;

  return (
    <div className="card" style={{ marginTop: 16, borderColor: 'rgba(34, 211, 238, 0.45)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>{app.applicant_name}</h3>
            <span className={`badge ${analysis.risk_tier}`}>{analysis.risk_tier} ({analysis.risk_percent}%)</span>
            <span className={`badge ${record.reviewStatus}`}>{record.reviewStatus}</span>
            <span className="pill" style={{ padding: '3px 10px', fontSize: '0.73rem' }}>
              RL Policy: {analysis.rl_decision?.recommended_action}
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            {record.appId} &bull; {app.scheme_label || app.scheme_code} &bull; National ID: <code>{app.national_id}</code> &bull; Bank: <code>{app.bank_account}</code> &bull; District: {app.district}
          </p>
        </div>
        <button className="btn" onClick={onClose} title="Close case detail">
          <X size={16} /> Close
        </button>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div>
          <h4 className="section-title"><Brain size={16} color="#22d3ee" /> Multi-Model Risk Breakdown</h4>
          {[
            { label: 'Classical ML Ensemble (RF + GBDT + IsoForest)', val: m.ml_ensemble_score, color: '#3b82f6' },
            { label: 'NLP Document & Entity Analyzer (TF-IDF)', val: m.nlp_score, color: '#06b6d4' },
            { label: 'Deep Learning 1D-CNN (Feature Forgery)', val: m.cnn_score, color: '#8b5cf6' },
            { label: 'Deep Learning LSTM RNN (Transaction Sequence)', val: m.rnn_score, color: '#ec4899' },
            { label: 'Live Qiskit Quantum VQC + Kernel Fidelity', val: m.quantum_score, color: '#a855f7' },
            { label: 'Duplicate Identity / Bank Graph Score', val: m.duplicate_score, color: '#f59e0b' },
          ].map((item) => (
            <div className="bar-row" key={item.label}>
              <div className="bar-label">
                <span>{item.label}</span>
                <strong>{(item.val * 100).toFixed(1)}%</strong>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${Math.min(100, item.val * 100)}%`, background: item.color }}
                />
              </div>
            </div>
          ))}

          <div style={{ marginTop: 14, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <div>Claimed Income: <strong style={{ color: 'var(--text)' }}>₹{app.claimed_income?.toLocaleString()}</strong> &bull; Inferred Asset Capacity: <strong style={{ color: 'var(--text)' }}>₹{app.estimated_asset_income?.toLocaleString()}</strong></div>
            <div style={{ marginTop: 4 }}>Requested Benefit: <strong style={{ color: 'var(--text)' }}>₹{app.requested_amount?.toLocaleString()}</strong> &bull; Doc Edits: <strong>{app.doc_metadata_edits}</strong> &bull; Prior Claims: <strong>{app.prior_claims_count}</strong></div>
          </div>
        </div>

        <div>
          <h4 className="section-title"><ShieldAlert size={16} color="#f59e0b" /> Explainable AI (XAI) Reasons & Supporting Text</h4>
          <ul className="reason-list">
            {(analysis.xai_reasons || []).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>

          <div className="mono-box" style={{ whiteSpace: 'normal', marginTop: 10, color: '#cbd5e1' }}>
            <strong>Supporting Document Extract:</strong><br />
            {app.document_text}
          </div>

          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              className="btn success"
              disabled={busy}
              onClick={() => onReview(record.appId, 'APPROVED', 'LEGIT_CONFIRMED')}
            >
              <CheckCircle2 size={15} /> Approve & Train RL (+Legit)
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={() => onReview(record.appId, 'FLAGGED_FRAUD', 'FRAUD_CONFIRMED')}
            >
              <AlertTriangle size={15} /> Confirm Fraud & Train RL (+Fraud)
            </button>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <Cpu size={13} style={{ verticalAlign: 'middle' }} /> Bit-MongoDB: <strong>{bitStorageMeta?.totalBits} bits</strong> ({bitStorageMeta?.flagsBitmask8b})
              {' '}&bull; <Atom size={13} style={{ verticalAlign: 'middle' }} /> Top Qubit State: <code>|{bitStorageMeta?.qiskitTopState4b}⟩</code>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
