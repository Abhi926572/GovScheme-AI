# GovScheme AI + Quantum Fraud Shield

Real-time **Government Welfare Scheme Fraud Detection System** combining:
- **React.js + Vite** real-time administrative dashboard with WebSocket live updates
- **Node.js + Express + WebSockets (`ws`)** orchestration gateway
- **MongoDB + Bit-Level Storage Engine (`bitStorage.js`)** packing beneficiary records, 8-bit anomaly masks, 4-bit Qiskit top states, 10-bit quantized AI scores, 1-bit even parity, and deflate-compressed metadata payloads into 32-bit packed bit-words (`packedBitWords`) measured strictly in **bits**
- **Python FastAPI AI + Quantum Engine (`ai_engine/`)**:
  - **NLP & Classical ML (`scikit-learn`)**: TF-IDF + Logistic Regression document analyzer, entity/duplicate identity & bank graph matcher, Random Forest, Gradient Boosting, and Isolation Forest
  - **Deep Learning (`PyTorch`)**: 1D-CNN (`FraudCNN1D`) for beneficiary/document feature tampering & LSTM RNN (`TransactionRNN` with temporal attention) for 12-step transaction sequences
  - **Reinforcement Learning (`rl_module.py`)**: Online Q-Learning Audit Triage Agent updated live by official reviewer verdicts
  - **Quantum Computing (`Qiskit StatevectorSampler`)**: Live 4-qubit ZZ-entangled Variational Quantum Circuit (`quantum_module.py`) returning real-time shot counts, quantum kernel fidelity, circuit diagram, and OpenQASM 2.0

## Bit-Level Storage Architecture Note
Every record in the `bit_applications` MongoDB collection is encoded by `BitWriter` (`server/bitStorage.js`) into exact variable-width bit fields (`165-bit` fixed header + `bit_compressed_payload` bitstream) inside 32-bit packed bit-words, and decoded/verified bit-by-bit via `BitReader` and an even-parity check bit. All application storage metrics are tracked and reported strictly in **bits**. (At the lower OS/MongoDB WiredTiger storage engine layer, physical disk/RAM pages remain byte/page-addressed by the host system.)

## Setup & Installation

1. **Python AI + Qiskit Engine (`ai_engine/`)**
```powershell
cd ai_engine
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

2. **Node.js Gateway (`server/`)**
```powershell
cd server
npm install
```

3. **React.js Frontend (`frontend/`)**
```powershell
cd frontend
npm install
```

## Running Locally

1. **Start Python FastAPI AI + Qiskit Engine (Port 8000)**
```powershell
cd ai_engine
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

2. **Start Node.js + WebSocket + MongoDB Gateway (Port 4000)**
```powershell
cd server
npm start
```
*(Uses `MONGODB_URI` if set, or automatically starts an embedded local MongoDB instance via `mongodb-memory-server` persisted under `server/.mongo-data`.)*

3. **Start React.js Admin Dashboard (Port 5173)**
```powershell
cd frontend
npm run dev
```

Or run `./start-all.ps1` from the project root.

## Running Tests

```powershell
# Bit-level storage engine tests
cd server
npm test

# AI + Quantum end-to-end tests
cd ai_engine
.\venv\Scripts\python.exe -m pytest test_ai_engine.py
```
