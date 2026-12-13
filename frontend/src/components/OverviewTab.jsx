import React, { useState } from 'react';
import { Search, ShieldAlert, Cpu, Zap } from 'lucide-react';
import CaseDetailDrawer from './CaseDetailDrawer.jsx';

export default function OverviewTab({
  records,
  bitStats,
  selectedRecord,
  onSelectRecord,
  onReview,
  onSimulate,
  busy,
}) {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('ALL');
  const [schemeFilter, setSchemeFilter] = useState('ALL');

  const filtered = records.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.application.applicant_name.toLowerCase().includes(q) ||
      r.application.national_id.toLowerCase().includes(q) ||
      r.application.bank_account.toLowerCase().includes(q) ||
      r.appId.toLowerCase().includes(q);
    const matchesTier = tierFilter === 'ALL' || r.analysis.risk_tier === tierFilter;
    const matchesScheme = schemeFilter === 'ALL' || r.application.scheme_code === schemeFilter;
    return matchesSearch && matchesTier && matchesScheme;
  });

  const highRiskCount = records.filter(
    (r) => r.analysis.risk_tier === 'CRITICAL' || r.analysis.risk_tier === 'HIGH'
  ).length;
  const protectedFunds = records
    .filter((r) => r.analysis.composite_risk >= 0.5 || r.reviewStatus === 'FLAGGED_FRAUD')
    .reduce((acc, r) => acc + (r.application.requested_amount || 0), 0);

  return (
    <div>
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label"><span>Audited Applications</span><ShieldAlert size={16} color="#22d3ee" /></div>
          <div className="kpi-val">{records.length}</div>
          <div className="kpi-sub">Real-time ML + DL + Quantum pipeline</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>High / Critical Risk</span><Zap size={16} color="#f43f5e" /></div>
          <div className="kpi-val" style={{ color: '#fda4af' }}>{highRiskCount}</div>
          <div className="kpi-sub">
            {records.length ? ((highRiskCount / records.length) * 100).toFixed(1) : '0.0'}% flagged for review
          </div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Welfare Funds Protected</span><span style={{ color: '#10b981' }}>₹</span></div>
          <div className="kpi-val" style={{ color: '#6ee7b7' }}>₹{protectedFunds.toLocaleString()}</div>
          <div className="kpi-sub">Blocked or held from risky claims</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>MongoDB Bit Memory</span><Cpu size={16} color="#a855f7" /></div>
          <div className="kpi-val" style={{ color: '#d8b4fe' }}>
            {(bitStats?.totalBitsAllocated || 0).toLocaleString()} <span style={{ fontSize: '0.9rem' }}>bits</span>
          </div>
          <div className="kpi-sub">
            {bitStats?.compressionGainPercent || 0}% bit-packed savings vs raw JSON
          </div>
        </div>
      </div>

      <div className="card">
        <div className="filter-row">
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
            <input
              style={{ width: '100%', paddingLeft: 32 }}
              placeholder="Search beneficiary, National ID, Bank Account, or App ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
            <option value="ALL">All Risk Tiers</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
          <select value={schemeFilter} onChange={(e) => setSchemeFilter(e.target.value)}>
            <option value="ALL">All Schemes</option>
            <option value="PENSION_ELDERLY">Senior Pension</option>
            <option value="SCHOLARSHIP_MERIT">Merit Scholarship</option>
            <option value="HOUSING_SUBSIDY">Housing Grant</option>
            <option value="FARMER_RELIEF">Farmer Subsidy</option>
            <option value="FOOD_RATION">Food & Ration Aid</option>
          </select>
          <button className="btn" disabled={busy} onClick={() => onSimulate('income_fraud')}>
            + Income Fraud
          </button>
          <button className="btn" disabled={busy} onClick={() => onSimulate('duplicate')}>
            + Duplicate ID
          </button>
          <button className="btn" disabled={busy} onClick={() => onSimulate('tx_spike')}>
            + Tx Spike
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Scheme</th>
                <th>Composite Risk</th>
                <th>ML / NLP</th>
                <th>CNN / RNN</th>
                <th>Qiskit Quantum</th>
                <th>RL Policy Action</th>
                <th>Bit Size</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((rec) => {
                const isSelected = selectedRecord?.appId === rec.appId;
                const m = rec.analysis.models;
                return (
                  <tr
                    key={rec.appId}
                    className={isSelected ? 'selected-row' : ''}
                    onClick={() => onSelectRecord(rec)}
                  >
                    <td>
                      <strong>{rec.application.applicant_name}</strong>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {rec.application.national_id} &bull; {rec.application.bank_account}
                      </div>
                    </td>
                    <td>{rec.application.scheme_code}</td>
                    <td>
                      <span className={`badge ${rec.analysis.risk_tier}`}>
                        {rec.analysis.risk_tier} {rec.analysis.risk_percent}%
                      </span>
                    </td>
                    <td>
                      {(m.ml_ensemble_score * 100).toFixed(0)}% / {(m.nlp_score * 100).toFixed(0)}%
                    </td>
                    <td>
                      {(m.cnn_score * 100).toFixed(0)}% / {(m.rnn_score * 100).toFixed(0)}%
                    </td>
                    <td style={{ color: '#d8b4fe', fontWeight: 600 }}>
                      {(m.quantum_score * 100).toFixed(0)}%{' '}
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        |{rec.bitStorageMeta?.qiskitTopState4b}⟩
                      </span>
                    </td>
                    <td>
                      <code style={{ fontSize: '0.75rem', color: '#93c5fd' }}>
                        {rec.analysis.rl_decision?.recommended_action}
                      </code>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                      {rec.bitStorageMeta?.totalBits} bits
                    </td>
                    <td>
                      <span className={`badge ${rec.reviewStatus}`}>{rec.reviewStatus}</span>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                    No applications match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CaseDetailDrawer
        record={selectedRecord}
        onClose={() => onSelectRecord(null)}
        onReview={onReview}
        busy={busy}
      />
    </div>
  );
}
