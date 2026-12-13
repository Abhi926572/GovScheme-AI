import React, { useState } from 'react';
import { Cpu, CheckCircle2, ShieldCheck } from 'lucide-react';

export default function BitMemoryTab({ bitStats }) {
  const [selectedDocIdx, setSelectedDocIdx] = useState(0);
  const records = bitStats?.records || [];
  const doc = records[selectedDocIdx] || records[0];

  const renderColoredBits = (bitStr = '') => {
    return bitStr.split('').map((b, i) => (
      <span key={i} className={b === '1' ? 'bit-1' : 'bit-0'}>
        {b}
      </span>
    ));
  };

  return (
    <div>
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label"><span>Total MongoDB Memory</span><Cpu size={16} color="#22d3ee" /></div>
          <div className="kpi-val" style={{ color: '#22d3ee' }}>
            {(bitStats?.totalBitsAllocated || 0).toLocaleString()} <span style={{ fontSize: '0.9rem' }}>bits</span>
          </div>
          <div className="kpi-sub">
            {bitStats?.totalKibibits || 0} Kib &bull; {bitStats?.recordCount || 0} bit-packed documents
          </div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Raw JSON Equivalent</span><Cpu size={16} color="#94a3b8" /></div>
          <div className="kpi-val">{(bitStats?.rawJsonEquivalentBits || 0).toLocaleString()} <span style={{ fontSize: '0.9rem' }}>bits</span></div>
          <div className="kpi-sub">
            Saved {(bitStats?.bitsSavedByBitPacking || 0).toLocaleString()} bits ({bitStats?.compressionGainPercent || 0}% gain)
          </div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Average Record Size</span><Cpu size={16} color="#a855f7" /></div>
          <div className="kpi-val">{(bitStats?.avgBitsPerRecord || 0).toLocaleString()} <span style={{ fontSize: '0.9rem' }}>bits</span></div>
          <div className="kpi-sub">Fixed header: 165 bits + bit-compressed payload</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Bit Parity Integrity</span><ShieldCheck size={16} color="#10b981" /></div>
          <div className="kpi-val" style={{ color: bitStats?.parityFailures === 0 ? '#6ee7b7' : '#fda4af' }}>
            {bitStats?.parityFailures === 0 ? '100% VALID' : `${bitStats?.parityFailures} ERR`}
          </div>
          <div className="kpi-sub">Even-parity bit verification per record</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h4 className="section-title"><Cpu size={16} color="#22d3ee" /> Bit-Packed MongoDB Documents (Measured Strictly in Bits)</h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 0 }}>
            Every record is serialized by <code>BitWriter</code> into 32-bit packed bit-words (1 logical bit = 1 physical bit inside packed bit-words, zero byte-aligned fields).
          </p>
          <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>App ID</th>
                  <th>Total Bits</th>
                  <th>Header / Payload</th>
                  <th>8-bit Flags</th>
                  <th>Parity</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r, i) => (
                  <tr
                    key={r.appId}
                    className={i === selectedDocIdx ? 'selected-row' : ''}
                    onClick={() => setSelectedDocIdx(i)}
                  >
                    <td>
                      <strong>{r.applicantName}</strong>
                      <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>{r.appId}</div>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', color: '#22d3ee', fontWeight: 700 }}>
                      {r.bitLength} bits
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
                      {r.fixedHeaderBits}b + {r.payloadBits}b
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', color: '#d8b4fe' }}>
                      {r.flagsBitmask8b}
                    </td>
                    <td>
                      {r.parityValid ? (
                        <span style={{ color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle2 size={14} /> 1-bit OK
                        </span>
                      ) : (
                        'FAIL'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h4 className="section-title">Bit-Offset Memory Map & Live Bitstream ({doc?.appId || '--'})</h4>
          {doc ? (
            <>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                First 256 bits of packed bitstream (cyan = <code>1</code>, slate = <code>0</code>):
              </div>
              <div className="bit-stream-box">{renderColoredBits(doc.bitPreview)}</div>

              <div className="table-wrap" style={{ maxHeight: 250, overflowY: 'auto', marginTop: 12 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Bit Field</th>
                      <th>Start Bit</th>
                      <th>End Bit</th>
                      <th>Width (Bits)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(doc.bitSchema || []).map((f) => (
                      <tr key={f.field}>
                        <td><code>{f.field}</code></td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{f.startBit}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{f.endBit}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', color: '#22d3ee' }}>{f.bitWidth} bits</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No bit-packed records stored yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
