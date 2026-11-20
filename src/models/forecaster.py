"""Probabilistic Time-Series Forecaster with Multi-Horizon Pinball Loss.

Implements an Artificial Neural Network (ANN #1) that ingests historical
market prices, solar irradiance, ambient temperatures, and temporal features,
and predicts probabilistic quantile distributions (P10, P50, P90) over a
future rolling horizon (e.g., 24 steps = 6 hours).

Mathematical Foundations:
  Pinball Loss for quantile q in (0, 1):
    L_q(y, y_hat) = max(q * (y - y_hat), (1 - q) * (y_hat - y))
  Optimizing across q in [0.10, 0.50, 0.90] yields calibrated downside risk,
  median expectation, and upside peaker surge probabilities.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import math
import os
from typing import Dict, List, Optional, Tuple, Union

import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim

from src.utils.logger import get_logger

logger = get_logger("models.forecaster")


class PinballLoss(nn.Module):
    """Multi-quantile pinball (tilted absolute error) loss function."""

    def __init__(self, quantiles: Optional[List[float]] = None):
        super().__init__()
        self.quantiles = quantiles or [0.10, 0.50, 0.90]

    def forward(
        self,
        pred: torch.Tensor,
        target: torch.Tensor,
    ) -> torch.Tensor:
        """Compute the average pinball loss across all samples and quantiles.

        Args:
            pred: Predicted quantiles, shape (Batch, Horizon, Targets, Quantiles)
            target: Ground truth values, shape (Batch, Horizon, Targets)

        Returns:
            Scalar tensor loss.
        """
        # Expand target to match quantiles dimension: (B, H, T, Q)
        target_expanded = target.unsqueeze(-1)
        error = target_expanded - pred

        losses = []
        for i, q in enumerate(self.quantiles):
            err_q = error[..., i]
            loss_q = torch.max(q * err_q, (q - 1.0) * err_q)
            losses.append(loss_q)

        total_loss = torch.stack(losses, dim=-1).mean()
        return total_loss


class QuantileTimeSeriesForecaster(nn.Module):
    """Temporal Recurrent Forecaster with Multi-Quantile Prediction Heads."""

    def __init__(
        self,
        input_dim: int = 6,
        hidden_dim: int = 64,
        num_layers: int = 2,
        lookback_steps: int = 96,
        horizon_steps: int = 24,
        target_dim: int = 2,
        quantiles: Optional[List[float]] = None,
        dropout: float = 0.1,
    ):
        super().__init__()
        self.input_dim = input_dim
        self.hidden_dim = hidden_dim
        self.num_layers = num_layers
        self.lookback_steps = lookback_steps
        self.horizon_steps = horizon_steps
        self.target_dim = target_dim
        self.quantiles = quantiles or [0.10, 0.50, 0.90]
        self.num_quantiles = len(self.quantiles)

        # Recurrent temporal feature encoder
        self.gru = nn.GRU(
            input_size=input_dim,
            hidden_size=hidden_dim,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )

        # Multi-layer projection head
        self.head = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, horizon_steps * target_dim * self.num_quantiles),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Forward pass.

        Args:
            x: Input sequences of shape (Batch, Lookback, InputDim)

        Returns:
            Tensor of shape (Batch, Horizon, TargetDim, NumQuantiles)
        """
        batch_size = x.size(0)
        gru_out, _ = self.gru(x)
        # Use final time step hidden representation
        last_hidden = gru_out[:, -1, :]

        projected = self.head(last_hidden)
        # Reshape to (Batch, Horizon, TargetDim, NumQuantiles)
        out = projected.view(
            batch_size,
            self.horizon_steps,
            self.target_dim,
            self.num_quantiles,
        )
        return out

    # ------------------------------------------------------------------
    # Inference helper with safe NumPy conversions
    # ------------------------------------------------------------------

    def predict_quantiles(
        self,
        x_input: Union[np.ndarray, torch.Tensor],
    ) -> Dict[str, np.ndarray]:
        """Generate formatted probabilistic quantile forecasts.

        Converts internally using .tolist() to avoid NumPy 2.x C-API conflicts.

        Args:
            x_input: Array of shape (Lookback, InputDim) or (1, Lookback, InputDim)

        Returns:
            Dictionary with arrays of length horizon_steps:
              - 'price_p10', 'price_p50', 'price_p90'
              - 'solar_p10', 'solar_p50', 'solar_p90'
        """
        self.eval()
        with torch.no_grad():
            if isinstance(x_input, np.ndarray):
                if x_input.ndim == 2:
                    x_tensor = torch.tensor(x_input, dtype=torch.float32).unsqueeze(0)
                else:
                    x_tensor = torch.tensor(x_input, dtype=torch.float32)
            else:
                x_tensor = x_input if x_input.ndim == 3 else x_input.unsqueeze(0)

            raw_preds = self.forward(x_tensor)
            # Safe conversion to python list -> numpy array
            preds_np = np.array(raw_preds[0].cpu().tolist(), dtype=np.float32)

            # Target 0: Spot Price ($/MWh)
            # Target 1: Solar Generation (MW)
            return {
                "price_p10": preds_np[:, 0, 0],
                "price_p50": preds_np[:, 0, 1],
                "price_p90": preds_np[:, 0, 2],
                "solar_p10": np.maximum(0.0, preds_np[:, 1, 0]),
                "solar_p50": np.maximum(0.0, preds_np[:, 1, 1]),
                "solar_p90": np.maximum(0.0, preds_np[:, 1, 2]),
            }

    # ------------------------------------------------------------------
    # Supervised Training Harness
    # ------------------------------------------------------------------

    def fit_model(
        self,
        X_train: np.ndarray,
        Y_train: np.ndarray,
        X_val: Optional[np.ndarray] = None,
        Y_val: Optional[np.ndarray] = None,
        epochs: int = 5,
        batch_size: int = 64,
        lr: float = 0.001,
        checkpoint_path: Optional[str] = None,
    ) -> Dict[str, List[float]]:
        """Train the forecaster using Adam and Pinball Loss.

        Avoids torch.utils.data.DataLoader shuffle to guarantee 100% compatibility
        with NumPy 2.x environments.
        """
        optimizer = optim.Adam(self.parameters(), lr=lr)
        criterion = PinballLoss(quantiles=self.quantiles)

        history: Dict[str, List[float]] = {"train_loss": [], "val_loss": []}
        num_samples = len(X_train)

        logger.info(
            "Training Quantile Forecaster: %d samples, %d epochs, batch_size=%d",
            num_samples,
            epochs,
            batch_size,
        )

        for epoch in range(1, epochs + 1):
            self.train()
            # NumPy permutation index array (immune to C-API mismatch)
            indices = np.arange(num_samples)
            np.random.shuffle(indices)

            epoch_losses = []
            for start_idx in range(0, num_samples, batch_size):
                batch_idx = indices[start_idx : start_idx + batch_size]
                x_b = torch.tensor(X_train[batch_idx], dtype=torch.float32)
                y_b = torch.tensor(Y_train[batch_idx], dtype=torch.float32)

                optimizer.zero_grad()
                preds = self.forward(x_b)
                loss = criterion(preds, y_b)
                loss.backward()
                nn.utils.clip_grad_norm_(self.parameters(), max_norm=1.0)
                optimizer.step()

                epoch_losses.append(loss.item())

            train_loss = float(np.mean(epoch_losses))
            history["train_loss"].append(train_loss)

            val_loss_str = ""
            if X_val is not None and Y_val is not None:
                self.eval()
                with torch.no_grad():
                    x_v = torch.tensor(X_val, dtype=torch.float32)
                    y_v = torch.tensor(Y_val, dtype=torch.float32)
                    v_preds = self.forward(x_v)
                    val_loss = float(criterion(v_preds, y_v).item())
                    history["val_loss"].append(val_loss)
                    val_loss_str = f" | Val Loss: {val_loss:.4f}"

            logger.info("Epoch %d/%d | Train Loss: %.4f%s", epoch, epochs, train_loss, val_loss_str)

        if checkpoint_path:
            os.makedirs(os.path.dirname(checkpoint_path), exist_ok=True)
            torch.save(self.state_dict(), checkpoint_path)
            logger.info("Saved forecaster weights to %s", checkpoint_path)

        return history
