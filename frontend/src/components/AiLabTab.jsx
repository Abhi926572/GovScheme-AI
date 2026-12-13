import React from 'react';
import { Brain, Activity, Layers, Award } from 'lucide-react';

export default function AiLabTab({ telemetry, selectedRecord }) {
  const ml = telemetry?.ml_nlp || {};
  const dl = telemetry?.deep_learning || {};
  const rl = telemetry?.rl_agent || {};

  const cnnActs = selectedRecord?.analysis?.deep_learning_details?.cnn_feature_activations || [];
  const rnnAttn = selectedRecord?.analysis?.deep_learning_details?.rnn_temporal_attention || [];
  const txs = selectedRecord?.application?.transactions || [];

  return (
    <div>
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label"><span>Classical ML + NLP</span><Brain size={16} color="#3b82f6" /></div>
          <div className="kpi-val">{ml.ensemble_roc_auc ? `${(ml.ensemble_roc_auc * 100).toFixed(1)}%` : '--'}</div>
          <div className="kpi-sub">Ensemble ROC-AUC (RF + GBDT + IsoForest)</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>PyTorch 1D-CNN</span><Layers size={16} color="#8b5cf6" /></div>
          <div className="kpi-val">{dl.cnn_val_accuracy ? `${(dl.cnn_val_accuracy * 100).toFixed(1)}%` : '--'}</div>
          <div className="kpi-sub">{dl.cnn_params || 0} trainable parameters</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>PyTorch LSTM RNN</span><Activity size={16} color="#ec4899" /></div>
          <div className="kpi-val">{dl.rnn_val_accuracy ? `${(dl.rnn_val_accuracy * 100).toFixed(1)}%` : '--'}</div>
          <div className="kpi-sub">{dl.rnn_params || 0} trainable parameters</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>RL Q-Learning Agent</span><Award size={16} color="#10b981" /></div>
          <div className="kpi-val" style={{ color: '#6ee7b7' }}>{rl.cumulative_reward ?? 0}</div>
          <div className="kpi-sub">{rl.total_updates ?? 0} live official feedback updates</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h4 className="section-title">
            <Activity size={16} color="#ec4899" /> LSTM RNN Temporal Attention & Transaction Sequence
          </h4>
          <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Inspecting: <strong>{selectedRecord?.application?.applicant_name || 'Select a case in Overview'}</strong>
          </p>
          {rnnAttn.length > 0 ? (
            <div>
              {rnnAttn.map((w, idx) => {
                const tx = txs[idx] || {};
                const pct = Math.min(100, w * 400);
                return (
                  <div className="histogram-row" key={idx}>
                    <span className="histogram-state">Step #{idx + 1}</span>
                    <div className="histogram-bar-wrap">
                      <div
                        className="histogram-bar"
                        style={{
                          width: `${pct}%`,
                          background: w > 0.11 ? 'linear-gradient(90deg, #f43f5e, #f59e0b)' : 'linear-gradient(90deg, #3b82f6, #22d3ee)',
                        }}
                      />
                    </div>
                    <span style={{ width: 150, textAlign: 'right', color: 'var(--text-muted)' }}>
                      attn {(w * 100).toFixed(1)}% &bull; ₹{Math.round(tx.amount || 0).toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.83rem' }}>Select a case to view RNN temporal attention.</p>
          )}
        </div>

        <div className="card">
          <h4 className="section-title">
            <Layers size={16} color="#8b5cf6" /> 1D-CNN Feature Strip Activations & Training Loss
          </h4>
          {cnnActs.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                Convolutional channel activation intensity across 16 beneficiary/NLP feature positions:
              </div>
              <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 74, padding: '8px 10px', background: '#070c17', borderRadius: 8, border: '1px solid var(--border)' }}>
                {cnnActs.map((v, i) => {
                  const maxA = Math.max(...cnnActs, 0.1);
                  const h = Math.max(8, (v / maxA) * 56);
                  return (
                    <div
                      key={i}
                      title={`Pos ${i + 1}: ${v}`}
                      style={{
                        flex: 1,
                        height: `${h}px`,
                        background: 'linear-gradient(180deg, #a855f7, #3b82f6)',
                        borderRadius: 3,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>
            PyTorch Training Loss Curves ({dl.epochs || 18} epochs):
          </div>
          <div className="mono-box" style={{ whiteSpace: 'normal', fontSize: '0.74rem' }}>
            <div><strong>CNN Loss:</strong> {(dl.cnn_loss_curve || []).slice(0, 6).join(' → ')} ... {(dl.cnn_loss_curve || []).slice(-1)[0]}</div>
            <div style={{ marginTop: 4 }}><strong>RNN Loss:</strong> {(dl.rnn_loss_curve || []).slice(0, 6).join(' → ')} ... {(dl.rnn_loss_curve || []).slice(-1)[0]}</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h4 className="section-title">
          <Award size={16} color="#10b981" /> Reinforcement Learning Q-Table Policy (Live Online Updates)
        </h4>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Risk Tier</th>
                <th>Duplicate Flag</th>
                <th>Q(AUTO_APPROVE)</th>
                <th>Q(MANUAL_VERIFY)</th>
                <th>Q(FREEZE_DISBURSEMENT)</th>
                <th>Q(FORENSIC_ESCALATE)</th>
              </tr>
            </thead>
            <tbody>
              {(rl.q_table_summary || []).map((row, idx) => (
                <tr key={idx}>
                  <td>Tier {row.risk_tier}</td>
                  <td>{row.dup_flag ? 'Duplicate=1' : 'Duplicate=0'}</td>
                  {['AUTO_APPROVE', 'MANUAL_VERIFY', 'FREEZE_DISBURSEMENT', 'FORENSIC_ESCALATE'].map((act) => {
                    const qv = row.q_values[act];
                    const best = Math.max(...Object.values(row.q_values));
                    return (
                      <td key={act} style={{ fontFamily: 'var(--font-mono)', color: qv === best ? '#6ee7b7' : 'var(--text-muted)', fontWeight: qv === best ? 700 : 400 }}>
                        {qv}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
