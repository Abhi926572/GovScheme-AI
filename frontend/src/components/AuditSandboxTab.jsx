import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';

const PRESETS = {
  legit: {
    applicant_name: 'Kavita Iyer',
    national_id: 'NID-77829104',
    bank_account: 'BNK-440912',
    district: 'South-Coast',
    age: 64,
    scheme_code: 'PENSION_ELDERLY',
    claimed_income: 92000,
    estimated_asset_income: 96000,
    requested_amount: 24000,
    doc_metadata_edits: 0,
    prior_claims_count: 0,
    document_text:
      'Verified municipal income certificate issued after field inspection by revenue officer. Senior citizen birth extract verified with municipal archive.',
    txPreset: 'normal',
  },
  fraud_forged: {
    applicant_name: 'Vikram Verma',
    national_id: 'NID-99104512',
    bank_account: 'BNK-SHARED-101',
    district: 'North-Metro',
    age: 29,
    scheme_code: 'HOUSING_SUBSIDY',
    claimed_income: 48000,
    estimated_asset_income: 540000,
    requested_amount: 280000,
    doc_metadata_edits: 8,
    prior_claims_count: 4,
    document_text:
      'URGENT override approved without verification. Duplicate photocopy submitted with altered income digits and fabricated notary reference number.',
    txPreset: 'spike',
  },
};

function makeTransactions(preset) {
  return Array.from({ length: 12 }, (_, idx) => {
    const spike = preset === 'spike' && idx >= 8;
    return {
      step: idx + 1,
      amount: spike ? 48000 + idx * 1500 : 1800 + idx * 120,
      hour_anomaly: spike ? 0.92 : 0.12,
      velocity: spike ? 0.89 : 0.15,
      round_flag: spike ? 1 : 0,
      merchant_risk: spike ? 0.88 : 0.11,
    };
  });
}

export default function AuditSandboxTab({ onSubmitApplication, busy }) {
  const [form, setForm] = useState(PRESETS.fraud_forged);

  const update = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      applicant_name: form.applicant_name,
      national_id: form.national_id,
      bank_account: form.bank_account,
      district: form.district,
      age: Number(form.age),
      scheme_code: form.scheme_code,
      claimed_income: Number(form.claimed_income),
      estimated_asset_income: Number(form.estimated_asset_income),
      requested_amount: Number(form.requested_amount),
      doc_metadata_edits: Number(form.doc_metadata_edits),
      prior_claims_count: Number(form.prior_claims_count),
      document_text: form.document_text,
      transactions: makeTransactions(form.txPreset),
    };
    await onSubmitApplication(payload);
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div>
          <h3 className="section-title" style={{ marginBottom: 2 }}>
            <Sparkles size={17} color="#22d3ee" /> Live Application Audit Sandbox
          </h3>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Submit a beneficiary application to run real-time NLP, ML Ensemble, PyTorch CNN/RNN, RL Policy, Live Qiskit Simulation, and Bit-Packed MongoDB persistence.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" onClick={() => setForm(PRESETS.legit)}>
            Load Legitimate Preset
          </button>
          <button type="button" className="btn" onClick={() => setForm(PRESETS.fraud_forged)}>
            Load Forgery + Spike Preset
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="field">
            Applicant Name
            <input value={form.applicant_name} onChange={(e) => update('applicant_name', e.target.value)} required />
          </label>
          <label className="field">
            National ID
            <input value={form.national_id} onChange={(e) => update('national_id', e.target.value)} required />
          </label>
          <label className="field">
            Bank Account
            <input value={form.bank_account} onChange={(e) => update('bank_account', e.target.value)} required />
          </label>
          <label className="field">
            District
            <input value={form.district} onChange={(e) => update('district', e.target.value)} required />
          </label>
          <label className="field">
            Welfare Scheme
            <select value={form.scheme_code} onChange={(e) => update('scheme_code', e.target.value)}>
              <option value="PENSION_ELDERLY">PENSION_ELDERLY</option>
              <option value="SCHOLARSHIP_MERIT">SCHOLARSHIP_MERIT</option>
              <option value="HOUSING_SUBSIDY">HOUSING_SUBSIDY</option>
              <option value="FARMER_RELIEF">FARMER_RELIEF</option>
              <option value="FOOD_RATION">FOOD_RATION</option>
            </select>
          </label>
          <label className="field">
            Applicant Age
            <input type="number" min="14" max="110" value={form.age} onChange={(e) => update('age', e.target.value)} />
          </label>
          <label className="field">
            Claimed Annual Income (₹)
            <input type="number" min="0" value={form.claimed_income} onChange={(e) => update('claimed_income', e.target.value)} />
          </label>
          <label className="field">
            Inferred Asset / Tax Income (₹)
            <input type="number" min="0" value={form.estimated_asset_income} onChange={(e) => update('estimated_asset_income', e.target.value)} />
          </label>
          <label className="field">
            Requested Benefit Amount (₹)
            <input type="number" min="0" value={form.requested_amount} onChange={(e) => update('requested_amount', e.target.value)} />
          </label>
          <label className="field">
            Supporting PDF Metadata Edits
            <input type="number" min="0" max="31" value={form.doc_metadata_edits} onChange={(e) => update('doc_metadata_edits', e.target.value)} />
          </label>
          <label className="field">
            Prior Claims Count
            <input type="number" min="0" max="31" value={form.prior_claims_count} onChange={(e) => update('prior_claims_count', e.target.value)} />
          </label>
          <label className="field">
            12-Step Transaction Behavior
            <select value={form.txPreset} onChange={(e) => update('txPreset', e.target.value)}>
              <option value="normal">Normal Steady Disbursements</option>
              <option value="spike">Late-Night Burst Withdrawals (RNN Alert)</option>
            </select>
          </label>
        </div>

        <label className="field" style={{ marginTop: 12 }}>
          Supporting Document Text / OCR Extract (Analyzed by NLP Engine)
          <textarea
            rows={3}
            value={form.document_text}
            onChange={(e) => update('document_text', e.target.value)}
            required
          />
        </label>

        <div style={{ marginTop: 14 }}>
          <button type="submit" className="btn primary" disabled={busy}>
            <Send size={15} /> {busy ? 'Running AI + Qiskit Pipeline...' : 'Audit & Store in Bit-MongoDB'}
          </button>
        </div>
      </form>
    </div>
  );
}
