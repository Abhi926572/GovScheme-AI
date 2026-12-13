import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeRecordToBits, decodeBitsToRecord } from './bitStorage.js';

test('BitWriter and BitReader round-trip strictly in bits with parity verification', () => {
  const sample = {
    appId: 'APP-TEST-001',
    createdAt: '2026-12-13T11:00:00.000Z',
    reviewStatus: 'PENDING',
    groundTruthFraud: true,
    scenarioType: 'income_fraud',
    application: {
      applicant_name: 'Vikram Verma',
      national_id: 'NID-99104512',
      bank_account: 'BNK-SHARED-101',
      district: 'North-Metro',
      age: 42,
      scheme_code: 'HOUSING_SUBSIDY',
      scheme_label: 'Urban & Rural Housing Grant',
      claimed_income: 48000,
      estimated_asset_income: 540000,
      requested_amount: 280000,
      document_text: 'Altered income certificate with duplicate routing.',
      doc_metadata_edits: 6,
      prior_claims_count: 3,
      transactions: [{ step: 1, amount: 45000, hour_anomaly: 0.9, velocity: 0.8, round_flag: 1, merchant_risk: 0.85 }],
    },
    analysis: {
      composite_risk: 0.8245,
      risk_percent: 82.45,
      risk_tier: 'CRITICAL',
      latency_ms: 41.2,
      models: {
        ml_ensemble_score: 0.85,
        nlp_score: 0.78,
        cnn_score: 0.81,
        rnn_score: 0.88,
        quantum_score: 0.79,
        duplicate_score: 0.84,
        rf_score: 0.86,
        gbdt_score: 0.84,
        isolation_anomaly_score: 0.72,
      },
      nlp_details: { flagged_terms: ['altered', 'duplicate'] },
      deep_learning_details: { cnn_feature_activations: [0.5, 0.8], rnn_temporal_attention: [0.1] },
      quantum_details: { measurement_counts: { '1101': 120, '0101': 90 }, quantum_fraud_score: 0.79 },
      rl_decision: { recommended_action: 'FORENSIC_ESCALATE', action_index: 3, state_id: 21 },
      xai_reasons: ['Income mismatch detected'],
    },
  };

  const bitDoc = encodeRecordToBits(sample);
  assert.equal(bitDoc.fixedHeaderBits, 165);
  assert.ok(bitDoc.bitLength > 165);
  assert.ok(bitDoc.bitLength < bitDoc.rawEquivalentBits, 'Bit-packed stream should use fewer bits than raw UTF-8 JSON');

  const decoded = decodeBitsToRecord(bitDoc);
  assert.equal(decoded.appId, 'APP-TEST-001');
  assert.equal(decoded.application.applicant_name, 'Vikram Verma');
  assert.equal(decoded.application.scheme_code, 'HOUSING_SUBSIDY');
  assert.equal(decoded.analysis.risk_tier, 'CRITICAL');
  assert.equal(decoded.bitStorageMeta.parityValid, true);
  assert.equal(decoded.bitStorageMeta.qiskitTopState4b, '1101');
  assert.ok(Math.abs(decoded.analysis.models.quantum_score - 0.79) < 0.002);
});
