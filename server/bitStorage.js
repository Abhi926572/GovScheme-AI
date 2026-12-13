/**
 * Bit-Level Database Storage Engine (BitWriter / BitReader / BitMemoryCodec)
 *
 * Encodes, packs, verifies, and stores all beneficiary & AI/Quantum audit records
 * strictly at the BIT level inside 32-bit bit-words (1 bit per logical bit)
 * with zero byte-level sizing in the storage ledger.
 */

import zlib from 'node:zlib';

const SCHEME_TO_CODE = {
  PENSION_ELDERLY: 0,
  SCHOLARSHIP_MERIT: 1,
  HOUSING_SUBSIDY: 2,
  FARMER_RELIEF: 3,
  FOOD_RATION: 4,
};
const CODE_TO_SCHEME = Object.fromEntries(
  Object.entries(SCHEME_TO_CODE).map(([k, v]) => [v, k])
);

const SCHEME_LABELS = {
  PENSION_ELDERLY: 'Senior Citizen Dignity Pension',
  SCHOLARSHIP_MERIT: 'National Merit Scholarship',
  HOUSING_SUBSIDY: 'Urban & Rural Housing Grant',
  FARMER_RELIEF: 'Smallholder Farmer Input Subsidy',
  FOOD_RATION: 'Essential Nutrition & Ration Aid',
};

const TIER_TO_CODE = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
const CODE_TO_TIER = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const ACTION_TO_CODE = {
  AUTO_APPROVE: 0,
  MANUAL_VERIFY: 1,
  FREEZE_DISBURSEMENT: 2,
  FORENSIC_ESCALATE: 3,
};
const CODE_TO_ACTION = [
  'AUTO_APPROVE',
  'MANUAL_VERIFY',
  'FREEZE_DISBURSEMENT',
  'FORENSIC_ESCALATE',
];

const STATUS_TO_CODE = {
  PENDING: 0,
  APPROVED: 1,
  FLAGGED_FRAUD: 2,
  ESCALATED: 3,
};
const CODE_TO_STATUS = ['PENDING', 'APPROVED', 'FLAGGED_FRAUD', 'ESCALATED'];

export class BitWriter {
  constructor() {
    this.words = [];
    this.bitLength = 0;
  }

  writeBits(value, width) {
    const v = Number(value) >>> 0;
    for (let i = width - 1; i >= 0; i--) {
      const bit = (v >>> i) & 1;
      const wordIdx = Math.floor(this.bitLength / 32);
      const bitPos = 31 - (this.bitLength % 32);
      if (this.words.length <= wordIdx) {
        this.words.push(0);
      }
      if (bit === 1) {
        this.words[wordIdx] = (this.words[wordIdx] | (1 << bitPos)) >>> 0;
      }
      this.bitLength += 1;
    }
  }

  writeBitString(bitStr) {
    for (let i = 0; i < bitStr.length; i++) {
      this.writeBits(bitStr[i] === '1' ? 1 : 0, 1);
    }
  }

  /**
   * Pack arbitrary UTF-8/ASCII text using 7-bit compact ASCII encoding
   * (characters > 127 are escaped cleanly via JSON unicode escapes first).
   */
  writeCompact7BitString(str) {
    const safeAscii = str.replace(/[^\x00-\x7F]/g, (ch) => {
      const hex = ch.charCodeAt(0).toString(16).padStart(4, '0');
      return `\\u${hex}`;
    });
    this.writeBits(safeAscii.length, 16); // 16-bit character count
    for (let i = 0; i < safeAscii.length; i++) {
      this.writeBits(safeAscii.charCodeAt(i) & 0x7f, 7);
    }
  }

  computeEvenParity(startBit, endBit) {
    let ones = 0;
    for (let idx = startBit; idx < endBit; idx++) {
      const wordIdx = Math.floor(idx / 32);
      const bitPos = 31 - (idx % 32);
      ones += (this.words[wordIdx] >>> bitPos) & 1;
    }
    return ones % 2;
  }
}

export class BitReader {
  constructor(words, bitLength) {
    this.words = words;
    this.bitLength = bitLength;
    this.cursor = 0;
  }

  readBits(width) {
    let val = 0;
    for (let i = 0; i < width; i++) {
      if (this.cursor >= this.bitLength) {
        throw new Error(`BitReader overflow at bit ${this.cursor}/${this.bitLength}`);
      }
      const wordIdx = Math.floor(this.cursor / 32);
      const bitPos = 31 - (this.cursor % 32);
      const bit = (this.words[wordIdx] >>> bitPos) & 1;
      val = ((val << 1) | bit) >>> 0;
      this.cursor += 1;
    }
    return val;
  }

  readCompact7BitString() {
    const charLen = this.readBits(16);
    let out = '';
    for (let i = 0; i < charLen; i++) {
      const code = this.readBits(7);
      out += String.fromCharCode(code);
    }
    return out;
  }
}

export function extractBitString(words, bitLength, maxBits = 512) {
  const limit = Math.min(bitLength, maxBits);
  let bits = '';
  for (let idx = 0; idx < limit; idx++) {
    const wordIdx = Math.floor(idx / 32);
    const bitPos = 31 - (idx % 32);
    bits += ((words[wordIdx] >>> bitPos) & 1) ? '1' : '0';
  }
  return bits;
}

export function verifyParityBit(words, headerBitsWithoutParity, parityBitOffset) {
  let ones = 0;
  for (let idx = 0; idx < headerBitsWithoutParity; idx++) {
    const wordIdx = Math.floor(idx / 32);
    const bitPos = 31 - (idx % 32);
    ones += (words[wordIdx] >>> bitPos) & 1;
  }
  const expected = ones % 2;
  const pWord = Math.floor(parityBitOffset / 32);
  const pPos = 31 - (parityBitOffset % 32);
  const stored = (words[pWord] >>> pPos) & 1;
  return expected === stored;
}

function quantizeScore10b(score) {
  const clamped = Math.max(0, Math.min(1, Number(score) || 0));
  return Math.round(clamped * 1023);
}

function dequantizeScore10b(q) {
  return Number((q / 1023).toFixed(4));
}

/**
 * Encode a complete analyzed application into a bit-packed representation.
 */
export function encodeRecordToBits(record) {
  const writer = new BitWriter();
  const bitSchema = [];

  const pushField = (name, width, value) => {
    const startBit = writer.bitLength;
    writer.writeBits(value, width);
    bitSchema.push({ field: name, startBit, bitWidth: width, endBit: writer.bitLength - 1 });
  };

  const app = record.application;
  const analysis = record.analysis;
  const models = analysis.models;

  // Fixed-width bit-packed header & AI/Quantum telemetry (165 bits total)
  pushField('codec_version', 3, 1);
  pushField('scheme_code', 3, SCHEME_TO_CODE[app.scheme_code] ?? 0);
  pushField('age', 7, Math.min(127, Math.max(0, Math.round(app.age || 35))));
  pushField('claimed_income_100s', 16, Math.min(65535, Math.round((app.claimed_income || 0) / 100)));
  pushField('asset_income_100s', 16, Math.min(65535, Math.round((app.estimated_asset_income || 0) / 100)));
  pushField('requested_amt_100s', 16, Math.min(65535, Math.round((app.requested_amount || 0) / 100)));
  pushField('doc_metadata_edits', 5, Math.min(31, app.doc_metadata_edits || 0));
  pushField('prior_claims', 5, Math.min(31, app.prior_claims_count || 0));

  pushField('composite_risk_10b', 10, quantizeScore10b(analysis.composite_risk));
  pushField('ml_score_10b', 10, quantizeScore10b(models.ml_ensemble_score));
  pushField('nlp_score_10b', 10, quantizeScore10b(models.nlp_score));
  pushField('cnn_score_10b', 10, quantizeScore10b(models.cnn_score));
  pushField('rnn_score_10b', 10, quantizeScore10b(models.rnn_score));
  pushField('quantum_score_10b', 10, quantizeScore10b(models.quantum_score));
  pushField('duplicate_score_10b', 10, quantizeScore10b(models.duplicate_score));

  pushField('risk_tier', 2, TIER_TO_CODE[analysis.risk_tier] ?? 0);
  pushField('rl_action', 2, analysis.rl_decision?.action_index ?? 0);
  pushField('rl_state_id', 5, analysis.rl_decision?.state_id ?? 0);
  pushField('review_status', 2, STATUS_TO_CODE[record.reviewStatus || 'PENDING'] ?? 0);

  // 8-bit anomaly flags bitmask
  let flagsMask = 0;
  if (models.duplicate_score >= 0.55) flagsMask |= 1 << 0;
  if (models.nlp_score >= 0.55) flagsMask |= 1 << 1;
  if (models.cnn_score >= 0.55) flagsMask |= 1 << 2;
  if (models.rnn_score >= 0.55) flagsMask |= 1 << 3;
  if (models.quantum_score >= 0.55) flagsMask |= 1 << 4;
  if ((app.doc_metadata_edits || 0) >= 3) flagsMask |= 1 << 5;
  if ((app.estimated_asset_income || 0) > (app.claimed_income || 0) * 1.4) flagsMask |= 1 << 6;
  if (analysis.composite_risk >= 0.5) flagsMask |= 1 << 7;
  pushField('anomaly_flags_mask', 8, flagsMask);

  // Dominant 4-qubit measured basis state from Qiskit
  const counts = analysis.quantum_details?.measurement_counts || {};
  const topBitStr = Object.keys(counts)[0] || '0000';
  pushField('qiskit_top_state_4b', 4, parseInt(topBitStr, 2) || 0);

  const headerBitsWithoutParity = writer.bitLength;
  const parityBit = writer.computeEvenParity(0, headerBitsWithoutParity);
  const parityBitOffset = writer.bitLength;
  pushField('header_even_parity', 1, parityBit);

  const fixedHeaderBits = writer.bitLength;

  // Compact 7-bit packed metadata & XAI payload
  const payloadObj = {
    appId: record.appId,
    createdAt: record.createdAt,
    applicant_name: app.applicant_name,
    national_id: app.national_id,
    bank_account: app.bank_account,
    district: app.district,
    scheme_label: app.scheme_label || SCHEME_LABELS[app.scheme_code] || app.scheme_code,
    document_text: app.document_text,
    transactions: app.transactions,
    models_extra: {
      rf_score: models.rf_score,
      gbdt_score: models.gbdt_score,
      isolation_anomaly_score: models.isolation_anomaly_score,
    },
    nlp_details: analysis.nlp_details,
    deep_learning_details: analysis.deep_learning_details,
    quantum_details: analysis.quantum_details,
    rl_decision: analysis.rl_decision,
    xai_reasons: analysis.xai_reasons,
    latency_ms: analysis.latency_ms,
    groundTruthFraud: record.groundTruthFraud ?? null,
    scenarioType: record.scenarioType ?? null,
    reviewedBy: record.reviewedBy ?? null,
    reviewedAt: record.reviewedAt ?? null,
  };

  const payloadStartBit = writer.bitLength;
  const compressedBuf = zlib.deflateRawSync(Buffer.from(JSON.stringify(payloadObj), 'utf8'));
  writer.writeBits(compressedBuf.length, 16); // byte count of compressed bitstream (max 65535)
  for (let i = 0; i < compressedBuf.length; i++) {
    writer.writeBits(compressedBuf[i], 8);
  }
  const payloadBits = writer.bitLength - payloadStartBit;
  bitSchema.push({
    field: 'bit_compressed_payload',
    startBit: payloadStartBit,
    bitWidth: payloadBits,
    endBit: writer.bitLength - 1,
  });

  // Standard UTF-8 JSON bit equivalent (for compression efficiency comparison in bits)
  const rawJsonBits = Buffer.byteLength(JSON.stringify(record), 'utf8') * 8;

  return {
    appId: record.appId,
    createdAt: record.createdAt,
    bitLength: writer.bitLength,
    fixedHeaderBits,
    payloadBits,
    headerBitsWithoutParity,
    parityBitOffset,
    rawEquivalentBits: rawJsonBits,
    bitEfficiencyRatio: Number((rawJsonBits / Math.max(writer.bitLength, 1)).toFixed(2)),
    packedBitWords: writer.words,
    bitSchema,
    bitPreview: extractBitString(writer.words, writer.bitLength, 256),
  };
}

/**
 * Decode a MongoDB bit-packed document back into the full application & analysis object.
 */
export function decodeBitsToRecord(doc) {
  const reader = new BitReader(doc.packedBitWords, doc.bitLength);

  const codecVersion = reader.readBits(3);
  const schemeCodeIdx = reader.readBits(3);
  const age = reader.readBits(7);
  const claimedIncome = reader.readBits(16) * 100;
  const assetIncome = reader.readBits(16) * 100;
  const requestedAmount = reader.readBits(16) * 100;
  const docEdits = reader.readBits(5);
  const priorClaims = reader.readBits(5);

  const compositeRisk = dequantizeScore10b(reader.readBits(10));
  const mlScore = dequantizeScore10b(reader.readBits(10));
  const nlpScore = dequantizeScore10b(reader.readBits(10));
  const cnnScore = dequantizeScore10b(reader.readBits(10));
  const rnnScore = dequantizeScore10b(reader.readBits(10));
  const quantumScore = dequantizeScore10b(reader.readBits(10));
  const duplicateScore = dequantizeScore10b(reader.readBits(10));

  const riskTier = CODE_TO_TIER[reader.readBits(2)] || 'LOW';
  const rlActionIdx = reader.readBits(2);
  const rlStateId = reader.readBits(5);
  const reviewStatus = CODE_TO_STATUS[reader.readBits(2)] || 'PENDING';
  const flagsMask = reader.readBits(8);
  const qiskitTopState = reader.readBits(4).toString(2).padStart(4, '0');
  const _parityBit = reader.readBits(1);

  const parityValid = verifyParityBit(
    doc.packedBitWords,
    doc.headerBitsWithoutParity,
    doc.parityBitOffset
  );

  const compByteLen = reader.readBits(16);
  const compBytes = Buffer.allocUnsafe(compByteLen);
  for (let i = 0; i < compByteLen; i++) {
    compBytes[i] = reader.readBits(8);
  }
  const payloadStr = zlib.inflateRawSync(compBytes).toString('utf8');
  const payload = JSON.parse(payloadStr);
  const schemeCode = CODE_TO_SCHEME[schemeCodeIdx] || 'PENSION_ELDERLY';

  return {
    appId: payload.appId,
    createdAt: payload.createdAt,
    reviewStatus,
    reviewedBy: payload.reviewedBy,
    reviewedAt: payload.reviewedAt,
    groundTruthFraud: payload.groundTruthFraud,
    scenarioType: payload.scenarioType,
    application: {
      applicant_name: payload.applicant_name,
      national_id: payload.national_id,
      bank_account: payload.bank_account,
      district: payload.district,
      age,
      scheme_code: schemeCode,
      scheme_label: payload.scheme_label || SCHEME_LABELS[schemeCode] || schemeCode,
      claimed_income: claimedIncome,
      estimated_asset_income: assetIncome,
      requested_amount: requestedAmount,
      document_text: payload.document_text,
      doc_metadata_edits: docEdits,
      prior_claims_count: priorClaims,
      transactions: payload.transactions,
    },
    analysis: {
      composite_risk: compositeRisk,
      risk_percent: Number((compositeRisk * 100).toFixed(2)),
      risk_tier: riskTier,
      latency_ms: payload.latency_ms,
      models: {
        ml_ensemble_score: mlScore,
        nlp_score: nlpScore,
        cnn_score: cnnScore,
        rnn_score: rnnScore,
        quantum_score: quantumScore,
        duplicate_score: duplicateScore,
        rf_score: payload.models_extra?.rf_score ?? mlScore,
        gbdt_score: payload.models_extra?.gbdt_score ?? mlScore,
        isolation_anomaly_score: payload.models_extra?.isolation_anomaly_score ?? 0,
      },
      nlp_details: payload.nlp_details,
      deep_learning_details: payload.deep_learning_details,
      quantum_details: payload.quantum_details,
      rl_decision: {
        ...(payload.rl_decision || {}),
        recommended_action: CODE_TO_ACTION[rlActionIdx] || 'MANUAL_VERIFY',
        action_index: rlActionIdx,
        state_id: rlStateId,
      },
      xai_reasons: payload.xai_reasons,
    },
    bitStorageMeta: {
      codecVersion,
      totalBits: doc.bitLength,
      fixedHeaderBits: doc.fixedHeaderBits,
      payloadBits: doc.payloadBits,
      rawEquivalentBits: doc.rawEquivalentBits,
      bitEfficiencyRatio: doc.bitEfficiencyRatio,
      flagsBitmask8b: flagsMask.toString(2).padStart(8, '0'),
      qiskitTopState4b: qiskitTopState,
      parityValid,
      bitPreview: doc.bitPreview,
      bitSchema: doc.bitSchema,
    },
  };
}
