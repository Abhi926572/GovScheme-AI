"""PyTorch Deep Learning Models: 1D-CNN (Feature/Document Pattern) & LSTM RNN (Transaction Sequence)."""
from __future__ import annotations

from typing import Any, Dict, List, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

from data_generator import extract_numeric_features


class FraudCNN1D(nn.Module):
    """1D Convolutional Neural Network scanning beneficiary + document signal strip."""

    def __init__(self, in_length: int = 16) -> None:
        super().__init__()
        self.conv1 = nn.Conv1d(in_channels=1, out_channels=12, kernel_size=3, padding=1)
        self.bn1 = nn.BatchNorm1d(12)
        self.conv2 = nn.Conv1d(in_channels=12, out_channels=16, kernel_size=3, padding=1)
        self.relu = nn.ReLU()
        self.pool = nn.AdaptiveAvgPool1d(4)
        self.fc = nn.Sequential(
            nn.Flatten(),
            nn.Linear(16 * 4, 24),
            nn.ReLU(),
            nn.Linear(24, 1),
        )

    def forward_with_maps(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        h1 = self.relu(self.bn1(self.conv1(x)))
        h2 = self.relu(self.conv2(h1))
        pooled = self.pool(h2)
        logits = self.fc(pooled)
        return logits.squeeze(-1), h2.mean(dim=1)  # (B,), (B, L)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        logits, _ = self.forward_with_maps(x)
        return logits


class TransactionRNN(nn.Module):
    """LSTM Recurrent Neural Network with temporal attention for 12-step transaction sequences."""

    def __init__(self, input_dim: int = 5, hidden_dim: int = 24) -> None:
        super().__init__()
        self.lstm = nn.LSTM(input_size=input_dim, hidden_size=hidden_dim, num_layers=1, batch_first=True)
        self.attn = nn.Linear(hidden_dim, 1)
        self.head = nn.Sequential(
            nn.Linear(hidden_dim, 16),
            nn.ReLU(),
            nn.Linear(16, 1),
        )

    def forward_with_attention(self, seq: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        out, _ = self.lstm(seq)  # (B, T, H)
        attn_weights = torch.softmax(self.attn(out).squeeze(-1), dim=-1)  # (B, T)
        context = torch.bmm(attn_weights.unsqueeze(1), out).squeeze(1)  # (B, H)
        logits = self.head(context).squeeze(-1)
        return logits, attn_weights

    def forward(self, seq: torch.Tensor) -> torch.Tensor:
        logits, _ = self.forward_with_attention(seq)
        return logits


def _build_cnn_vector(app: Dict[str, Any], nlp_score: float, dup_score: float) -> List[float]:
    base = extract_numeric_features(app, dup_score)  # 12 floats
    doc_len_norm = min(len(app.get("document_text", "")) / 250.0, 1.5)
    scheme_norm = {"PENSION_ELDERLY": 0.2, "SCHOLARSHIP_MERIT": 0.4, "HOUSING_SUBSIDY": 0.6, "FARMER_RELIEF": 0.8, "FOOD_RATION": 1.0}.get(
        app.get("scheme_code", "PENSION_ELDERLY"), 0.5
    )
    interaction_1 = base[1] * nlp_score
    interaction_2 = base[7] * base[9]
    return base + [nlp_score, doc_len_norm, scheme_norm, round(interaction_1 + interaction_2, 4)]


def _build_rnn_sequence(app: Dict[str, Any]) -> np.ndarray:
    txs = app.get("transactions") or []
    rows = []
    for i in range(12):
        if i < len(txs):
            t = txs[i]
            rows.append([
                min(float(t.get("amount", 0.0)) / 60000.0, 1.5),
                float(t.get("hour_anomaly", 0.0)),
                float(t.get("velocity", 0.0)),
                float(t.get("round_flag", 0.0)),
                float(t.get("merchant_risk", 0.0)),
            ])
        else:
            rows.append([0.05, 0.05, 0.05, 0.0, 0.05])
    return np.array(rows, dtype=np.float32)


class DeepLearningFraudEngine:
    """Trains and serves PyTorch 1D-CNN and LSTM RNN models."""

    def __init__(self) -> None:
        torch.manual_seed(42)
        self.device = torch.device("cpu")
        self.cnn = FraudCNN1D(in_length=16).to(self.device)
        self.rnn = TransactionRNN(input_dim=5, hidden_dim=24).to(self.device)
        self.metrics: Dict[str, Any] = {}
        self.is_trained = False

    def train(
        self,
        corpus: List[Tuple[Dict[str, Any], int, str]],
        nlp_scores: List[float],
        epochs: int = 18,
    ) -> Dict[str, Any]:
        cnn_x = np.array(
            [
                _build_cnn_vector(item[0], nlp_scores[i], item[0].get("synthetic_duplicate_hint", 0.0))
                for i, item in enumerate(corpus)
            ],
            dtype=np.float32,
        )
        rnn_x = np.array([_build_rnn_sequence(item[0]) for item in corpus], dtype=np.float32)
        y = np.array([item[1] for item in corpus], dtype=np.float32)

        split = int(len(corpus) * 0.8)
        cnn_train = torch.tensor(cnn_x[:split]).unsqueeze(1)
        cnn_val = torch.tensor(cnn_x[split:]).unsqueeze(1)
        rnn_train = torch.tensor(rnn_x[:split])
        rnn_val = torch.tensor(rnn_x[split:])
        y_train = torch.tensor(y[:split])
        y_val = torch.tensor(y[split:])

        loss_fn = nn.BCEWithLogitsLoss()
        cnn_opt = torch.optim.Adam(self.cnn.parameters(), lr=0.012)
        rnn_opt = torch.optim.Adam(self.rnn.parameters(), lr=0.012)

        cnn_loader = DataLoader(TensorDataset(cnn_train, y_train), batch_size=64, shuffle=True)
        rnn_loader = DataLoader(TensorDataset(rnn_train, y_train), batch_size=64, shuffle=True)

        cnn_losses: List[float] = []
        rnn_losses: List[float] = []

        self.cnn.train()
        self.rnn.train()
        for _ in range(epochs):
            ep_cnn = 0.0
            for bx, by in cnn_loader:
                cnn_opt.zero_grad()
                out = self.cnn(bx)
                loss = loss_fn(out, by)
                loss.backward()
                cnn_opt.step()
                ep_cnn += float(loss.item())
            cnn_losses.append(round(ep_cnn / max(len(cnn_loader), 1), 4))

            ep_rnn = 0.0
            for bx, by in rnn_loader:
                rnn_opt.zero_grad()
                out = self.rnn(bx)
                loss = loss_fn(out, by)
                loss.backward()
                rnn_opt.step()
                ep_rnn += float(loss.item())
            rnn_losses.append(round(ep_rnn / max(len(rnn_loader), 1), 4))

        self.cnn.eval()
        self.rnn.eval()
        with torch.no_grad():
            cnn_val_probs = torch.sigmoid(self.cnn(cnn_val)).numpy()
            rnn_val_probs = torch.sigmoid(self.rnn(rnn_val)).numpy()

        cnn_acc = float(np.mean((cnn_val_probs >= 0.5) == y_val.numpy()))
        rnn_acc = float(np.mean((rnn_val_probs >= 0.5) == y_val.numpy()))

        self.metrics = {
            "framework": f"PyTorch {torch.__version__}",
            "epochs": epochs,
            "cnn_val_accuracy": round(cnn_acc, 4),
            "rnn_val_accuracy": round(rnn_acc, 4),
            "cnn_loss_curve": cnn_losses,
            "rnn_loss_curve": rnn_losses,
            "cnn_params": sum(p.numel() for p in self.cnn.parameters()),
            "rnn_params": sum(p.numel() for p in self.rnn.parameters()),
        }
        self.is_trained = True
        return self.metrics

    def predict(self, app: Dict[str, Any], nlp_score: float, dup_score: float) -> Dict[str, Any]:
        cnn_vec = np.array([_build_cnn_vector(app, nlp_score, dup_score)], dtype=np.float32)
        rnn_seq = np.array([_build_rnn_sequence(app)], dtype=np.float32)

        self.cnn.eval()
        self.rnn.eval()
        with torch.no_grad():
            cnn_t = torch.tensor(cnn_vec).unsqueeze(1)
            cnn_logits, conv_map = self.cnn.forward_with_maps(cnn_t)
            cnn_prob = float(torch.sigmoid(cnn_logits).item())
            conv_activations = [round(float(v), 4) for v in conv_map.squeeze(0).numpy().tolist()]

            rnn_t = torch.tensor(rnn_seq)
            rnn_logits, attn = self.rnn.forward_with_attention(rnn_t)
            rnn_prob = float(torch.sigmoid(rnn_logits).item())
            attn_weights = [round(float(v), 4) for v in attn.squeeze(0).numpy().tolist()]

        return {
            "cnn_fraud_score": round(cnn_prob, 4),
            "rnn_fraud_score": round(rnn_prob, 4),
            "cnn_feature_activations": conv_activations,
            "rnn_temporal_attention": attn_weights,
        }
