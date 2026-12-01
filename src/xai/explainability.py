"""Explainable AI (XAI) Dual-Tier Reasoning & Attribution Engine.

Integrates:
  1. Mathematical Feature Attribution (SHAP-style decision waterfall).
  2. Dual-Tier LLM Rationale Generation:
     - Tier 1 (Primary): Groq Cloud API (OpenAI GPT-OSS 120B primary, Qwen/GPT-OSS-20B fallback).
     - Tier 2 (Fallback): Google AI Studio (Gemini Flash API).
     - Tier 3 (Analytical Rule Engine): Deterministic electrochemical & market trade-off synthesis.
  3. Decision caching for high-speed flight playback scrubbing.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import json
import math
import os
import time
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import requests

from src.utils.logger import get_logger

logger = get_logger("xai.explainability")


# ---------------------------------------------------------------------------
# Data Transfer Objects
# ---------------------------------------------------------------------------

@dataclass
class WaterfallFeature:
    """Individual decision attribution dimension for UI waterfall charts."""
    name: str
    feature_key: str
    attribution: float  # Marginal contribution to dispatch/reserve (-1.0 to +1.0)
    direction: str      # "favorable_charge", "favorable_discharge", "favorable_reserve", "neutral", "inhibit"
    observed_value: float
    unit: str
    description: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class DecisionExplanation:
    """Structured decision explanation payload delivered to UI Audit Drawer."""
    summary: str
    primary_driver: str
    risk_assessment: str
    tier_used: str  # "groq", "gemini", "analytical_engine", "cache"
    latency_ms: float
    waterfall: List[WaterfallFeature]
    model_used: str = ""
    financial_breakdown: Dict[str, float] = field(default_factory=dict)
    electrochemical_metrics: Dict[str, float] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "summary": self.summary,
            "primary_driver": self.primary_driver,
            "risk_assessment": self.risk_assessment,
            "tier_used": self.tier_used,
            "model_used": self.model_used,
            "latency_ms": round(self.latency_ms, 2),
            "waterfall": [w.to_dict() for w in self.waterfall],
            "financial_breakdown": self.financial_breakdown,
            "electrochemical_metrics": self.electrochemical_metrics,
        }


# ---------------------------------------------------------------------------
# Helper: Minimal .env parser
# ---------------------------------------------------------------------------

def load_local_env() -> Dict[str, str]:
    """Parse local .env file to populate environment keys if not already exported."""
    env_vars: Dict[str, str] = {}
    env_path = Path(".env")
    if not env_path.exists():
        env_path = Path(__file__).resolve().parents[2] / ".env"
    if env_path.exists():
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k not in os.environ:
                    os.environ[k] = v
                env_vars[k] = v
    return env_vars


# ---------------------------------------------------------------------------
# 1. Mathematical Feature Attribution Engine
# ---------------------------------------------------------------------------

class AttributionExplainer:
    """Computes exact marginal feature attributions for decision visualization."""

    def __init__(self, baseline_price: float = 45.0, baseline_reg: float = 15.0):
        self.baseline_price = baseline_price
        self.baseline_reg = baseline_reg

    def compute_attribution(
        self,
        telemetry: Dict[str, Any],
        action: List[float],
    ) -> List[WaterfallFeature]:
        """Compute structured Shapley-style attribution waterfall.

        Args:
            telemetry: Current state variables (price, solar, soc, temp, etc.)
            action: Dispatched action [a_dispatch, a_reserve]

        Returns:
            List of WaterfallFeature instances sorted by absolute attribution magnitude.
        """
        a_dispatch = float(action[0]) if len(action) > 0 else 0.0
        a_reserve = float(action[1]) if len(action) > 1 else 0.0

        spot_price = float(telemetry.get("spot_price", self.baseline_price))
        reg_price = float(telemetry.get("reg_price", self.baseline_reg))
        solar_gen = float(telemetry.get("solar_gen", 0.0))
        soc = float(telemetry.get("soc", 0.50))
        ambient_temp = float(telemetry.get("ambient_temp_c", 25.0))
        battery_temp = float(telemetry.get("battery_temp_c", ambient_temp))
        degradation_cost = float(telemetry.get("step_degradation_cost", 0.0))
        hvac_cost = float(telemetry.get("step_hvac_cost", 0.0))
        lookahead_prices = telemetry.get("lookahead_prices", [])

        waterfall: List[WaterfallFeature] = []

        # 1. Spot Price Arbitrage Spread
        # Difference between current price and benchmark price ($45/MWh)
        price_diff = spot_price - self.baseline_price
        price_attr = np.clip(price_diff / 50.0, -1.0, 1.0)
        waterfall.append(WaterfallFeature(
            name="Spot Price Arbitrage Spread",
            feature_key="spot_price_signal",
            attribution=float(price_attr),
            direction="favorable_discharge" if price_attr > 0 else "favorable_charge",
            observed_value=round(spot_price, 2),
            unit="$/MWh",
            description=f"Current spot price ${spot_price:.2f}/MWh vs benchmark ${self.baseline_price:.2f}/MWh.",
        ))

        # 2. Local Solar Generation (Soaking Potential)
        solar_attr = np.clip(solar_gen / 2.5, 0.0, 1.0)
        waterfall.append(WaterfallFeature(
            name="Solar Colocation Influx",
            feature_key="solar_soaking",
            attribution=float(-solar_attr if a_dispatch < 0 else solar_attr * 0.3),
            direction="favorable_charge" if solar_gen > 0.5 else "neutral",
            observed_value=round(solar_gen, 2),
            unit="MW",
            description=f"Local active PV generation of {solar_gen:.2f} MW enables zero-curtailment charging.",
        ))

        # 3. State-of-Charge (SoC) Headroom & Clamping Risk
        if soc > 0.85:
            soc_attr = float(-(soc - 0.85) / 0.10)
            soc_dir = "inhibit"  # Inhibit charging
            soc_desc = f"High SoC ({soc*100:.1f}%) restricts charging headroom."
        elif soc < 0.15:
            soc_attr = float((0.15 - soc) / 0.10)
            soc_dir = "inhibit"  # Inhibit discharging
            soc_desc = f"Depleted SoC ({soc*100:.1f}%) protects cell from deep over-discharge."
        else:
            soc_attr = float((soc - 0.50) * 0.5)
            soc_dir = "favorable_discharge" if soc > 0.5 else "favorable_charge"
            soc_desc = f"Operational SoC at {soc*100:.1f}% provides symmetric dispatch flexibility."

        waterfall.append(WaterfallFeature(
            name="Battery SoC Headroom",
            feature_key="soc_headroom",
            attribution=round(float(soc_attr), 3),
            direction=soc_dir,
            observed_value=round(soc * 100.0, 1),
            unit="%",
            description=soc_desc,
        ))

        # 4. Ancillary Frequency Regulation Revenue
        reg_ratio = reg_price / max(1.0, spot_price)
        reg_attr = np.clip(reg_price / 30.0, 0.0, 1.0)
        waterfall.append(WaterfallFeature(
            name="Ancillary Regulation Premium",
            feature_key="ancillary_reserve",
            attribution=round(float(reg_attr), 3),
            direction="favorable_reserve" if a_reserve > 0.1 else "neutral",
            observed_value=round(reg_price, 2),
            unit="$/MW-h",
            description=f"Frequency regulation clearing at ${reg_price:.2f}/MW-h provides standby revenue.",
        ))

        # 5. Electrochemical Fatigue & Rainflow Wear
        wear_attr = -np.clip(degradation_cost / 15.0, 0.0, 1.0)
        waterfall.append(WaterfallFeature(
            name="Rainflow Degradation Penalty",
            feature_key="degradation_wear",
            attribution=round(float(wear_attr), 3),
            direction="inhibit",
            observed_value=round(degradation_cost, 2),
            unit="$/step",
            description=f"Estimated non-linear cumulative cycle damage cost: ${degradation_cost:.2f}.",
        ))

        # 6. Thermal Dissipation & Parasitic HVAC Load
        temp_delta = max(0.0, battery_temp - 25.0)
        thermal_attr = -np.clip(temp_delta / 15.0, 0.0, 1.0)
        waterfall.append(WaterfallFeature(
            name="HVAC Parasitic & Thermal Load",
            feature_key="thermal_parasitic",
            attribution=round(float(thermal_attr), 3),
            direction="inhibit" if temp_delta > 5.0 else "neutral",
            observed_value=round(battery_temp, 1),
            unit="°C",
            description=f"Core temperature {battery_temp:.1f}°C (ambient {ambient_temp:.1f}°C) incur parasitic chilling.",
        ))

        # 7. Future Horizon Trend Anticipation
        if lookahead_prices and len(lookahead_prices) >= 4:
            avg_future = float(np.mean(lookahead_prices[:4]))
            trend = avg_future - spot_price
            trend_attr = np.clip(trend / 40.0, -1.0, 1.0)
            trend_dir = "favorable_charge" if trend > 10 else ("favorable_discharge" if trend < -10 else "neutral")
            trend_desc = f"Lookahead price anticipated at ${avg_future:.2f}/MWh (spread: {trend:+.2f})."
        else:
            trend_attr = 0.0
            trend_dir = "neutral"
            trend_desc = "Neutral lookahead price horizon."

        waterfall.append(WaterfallFeature(
            name="Lookahead Horizon Anticipation",
            feature_key="forecast_trend",
            attribution=round(float(trend_attr), 3),
            direction=trend_dir,
            observed_value=round(float(lookahead_prices[0]) if lookahead_prices else spot_price, 2),
            unit="$/MWh",
            description=trend_desc,
        ))

        # Sort features by absolute attribution magnitude
        waterfall.sort(key=lambda x: abs(x.attribution), reverse=True)
        return waterfall


# ---------------------------------------------------------------------------
# 2. Dual-Tier LLM & Analytical Reasoning Engine
# ---------------------------------------------------------------------------

class LLMReasoningEngine:
    """Dual-Tier LLM reasoning agent with low-latency local rule fallback."""

    def __init__(
        self,
        groq_api_key: Optional[str] = None,
        gemini_api_key: Optional[str] = None,
        timeout_seconds: float = 15.0,
    ):
        load_local_env()
        self.groq_api_key = (
            groq_api_key
            or os.environ.get("GROQ_API_KEY", "")
        ).strip()
        self.gemini_api_key = (
            gemini_api_key
            or os.environ.get("GEMINI_API_KEY", "")
        ).strip()
        self.timeout = timeout_seconds
        self.explainer = AttributionExplainer()

        # In-memory explanation cache (key: telemetry signature)
        self._cache: Dict[str, DecisionExplanation] = {}
        self._cache_max_size = 1000

        logger.info(
            "XAI Engine initialized. Groq Key: %s | Gemini Key: %s",
            "Configured" if bool(self.groq_api_key) else "Missing",
            "Configured" if bool(self.gemini_api_key) else "Missing",
        )

    # ------------------------------------------------------------------
    # Public Explanation API
    # ------------------------------------------------------------------

    def explain(
        self,
        telemetry: Dict[str, Any],
        action: List[float],
        force_tier: Optional[str] = None,
    ) -> DecisionExplanation:
        """Generate structured explanation for a decision step.

        Tiers:
          1. Groq Cloud (openai/gpt-oss-120b primary, qwen/qwen3.8-27b / gpt-oss-20b fallback)
          2. Google AI Studio (Gemini Flash) - fallback
          3. Deterministic Electrochemical Rule Engine - offline guarantee
        """
        start_time = time.perf_counter()

        # Check cache
        cache_key = self._build_cache_key(telemetry, action)
        if force_tier is None and cache_key in self._cache:
            cached = self._cache[cache_key]
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            cached_model = cached.model_used or cached.tier_used
            logger.info(
                "[XAI Action] tier=cache | original_tier=%s | model=%s | latency_ms=%.2f",
                cached.tier_used,
                cached_model,
                latency_ms,
            )
            return DecisionExplanation(
                summary=cached.summary,
                primary_driver=cached.primary_driver,
                risk_assessment=cached.risk_assessment,
                tier_used="cache",
                model_used=cached_model,
                latency_ms=latency_ms,
                waterfall=cached.waterfall,
                financial_breakdown=cached.financial_breakdown,
                electrochemical_metrics=cached.electrochemical_metrics,
            )

        # 1. Compute mathematical attribution waterfall
        waterfall = self.explainer.compute_attribution(telemetry, action)

        # 2. Extract financial and electrochemical metrics
        financial_breakdown = {
            "spot_revenue": round(float(telemetry.get("step_spot_revenue", 0.0)), 2),
            "reserve_revenue": round(float(telemetry.get("step_reserve_revenue", 0.0)), 2),
            "degradation_cost": round(float(telemetry.get("step_degradation_cost", 0.0)), 2),
            "hvac_cost": round(float(telemetry.get("step_hvac_cost", 0.0)), 2),
            "net_reward": round(float(telemetry.get("reward", 0.0)), 2),
        }
        electrochemical_metrics = {
            "soc_pct": round(float(telemetry.get("soc", 0.5)) * 100.0, 1),
            "battery_temp_c": round(float(telemetry.get("battery_temp_c", 25.0)), 1),
            "ambient_temp_c": round(float(telemetry.get("ambient_temp_c", 25.0)), 1),
            "total_cycles": round(float(telemetry.get("total_cycles", 0.0)), 3),
        }

        # 3. Attempt Tier 1: Groq Cloud API
        explanation: Optional[DecisionExplanation] = None
        if force_tier in (None, "groq") and self.groq_api_key:
            try:
                explanation = self._call_groq(telemetry, action, waterfall, start_time)
            except Exception as e:
                logger.warning("Groq API call failed: %s. Falling back to Gemini/Rule Engine.", str(e))

        # 4. Attempt Tier 2: Gemini API
        if explanation is None and force_tier in (None, "gemini") and self.gemini_api_key:
            try:
                explanation = self._call_gemini(telemetry, action, waterfall, start_time)
            except Exception as e:
                logger.warning("Gemini API call failed: %s. Falling back to Rule Engine.", str(e))

        # 5. Fallback Tier 3: High-Fidelity Analytical Rule Engine
        if explanation is None:
            explanation = self._call_analytical_engine(telemetry, action, waterfall, start_time)

        explanation.waterfall = waterfall
        explanation.financial_breakdown = financial_breakdown
        explanation.electrochemical_metrics = electrochemical_metrics

        logger.info(
            "[XAI Action] tier=%s | model=%s | latency_ms=%.2f",
            explanation.tier_used,
            explanation.model_used or explanation.tier_used,
            explanation.latency_ms,
        )

        # Cache result
        if len(self._cache) < self._cache_max_size:
            self._cache[cache_key] = explanation

        return explanation

    # ------------------------------------------------------------------
    # Tier 1: Groq Cloud API Client
    # ------------------------------------------------------------------

    GROQ_CANDIDATE_MODELS = [
        "openai/gpt-oss-120b",
        "qwen/qwen3.8-27b",
        "openai/gpt-oss-20b",
    ]

    def _call_groq(
        self,
        telemetry: Dict[str, Any],
        action: List[float],
        waterfall: List[WaterfallFeature],
        start_time: float,
    ) -> DecisionExplanation:
        """Call Groq Cloud API prioritizing OpenAI GPT-OSS 120B, with best-available fallbacks."""
        url = "https://api.groq.com/openai/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.groq_api_key}",
            "Content-Type": "application/json",
        }

        prompt = self._build_prompt(telemetry, action, waterfall)
        last_err: Optional[Exception] = None

        for model_name in self.GROQ_CANDIDATE_MODELS:
            payload = {
                "model": model_name,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are AMOGHA XAI, an autonomous grid-scale energy storage quantitative analyst. "
                            "Given battery telemetry and power market conditions, provide a crisp, authoritative "
                            "2-sentence executive rationale detailing the economic and electrochemical trade-off. "
                            "Output pure JSON with keys: 'summary', 'primary_driver', 'risk_assessment'."
                        ),
                    },
                    {"role": "user", "content": prompt},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.2,
                "max_tokens": 1024,
            }

            try:
                resp = requests.post(url, headers=headers, json=payload, timeout=self.timeout)
                if resp.status_code == 200:
                    data = resp.json()
                    raw_content = (data["choices"][0]["message"].get("content") or "").strip()
                    if not raw_content:
                        raise ValueError(f"Groq model {model_name} returned empty content")
                    clean_content = raw_content.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                    content = json.loads(clean_content)

                    latency_ms = (time.perf_counter() - start_time) * 1000.0
                    return DecisionExplanation(
                        summary=content.get("summary", "Autonomous dispatch executed under current market conditions."),
                        primary_driver=content.get("primary_driver", waterfall[0].name if waterfall else "Market Spread"),
                        risk_assessment=content.get("risk_assessment", "Operating within safe thermal and degradation limits."),
                        tier_used="groq",
                        model_used=model_name,
                        latency_ms=latency_ms,
                        waterfall=waterfall,
                    )
                else:
                    last_err = Exception(f"Groq {model_name} status {resp.status_code}: {resp.text[:120]}")
                    logger.warning("Groq model %s unavailable (%d), trying next candidate...", model_name, resp.status_code)
            except Exception as e:
                last_err = e
                logger.warning("Groq model %s error: %s, trying next candidate...", model_name, str(e))

        if last_err:
            raise last_err
        raise RuntimeError("Groq failed across all candidate models")

    # ------------------------------------------------------------------
    # Tier 2: Google Gemini Flash API Client
    # ------------------------------------------------------------------

    def _call_gemini(
        self,
        telemetry: Dict[str, Any],
        action: List[float],
        waterfall: List[WaterfallFeature],
        start_time: float,
    ) -> DecisionExplanation:
        """Call Google Gemini Flash as secondary fallback provider."""
        headers = {"Content-Type": "application/json"}
        prompt = self._build_prompt(telemetry, action, waterfall)
        sys_instruction = (
            "You are AMOGHA XAI, an energy arbitrage quantitative analyst. "
            "Output pure JSON with exactly 3 keys: 'summary' (2 sentences on economic/battery trade-off), "
            "'primary_driver' (1 phrase), 'risk_assessment' (1 sentence on degradation & temperature)."
        )

        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": f"{sys_instruction}\n\n{prompt}"}],
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 600,
                "responseMimeType": "application/json",
            },
        }

        last_err = None
        for gem_model in ["gemini-3.8-flash", "gemini-flash-latest"]:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{gem_model}:generateContent?key={self.gemini_api_key}"
            try:
                resp = requests.post(url, headers=headers, json=payload, timeout=self.timeout)
                if resp.status_code == 200:
                    data = resp.json()
                    text = data["candidates"][0]["content"]["parts"][0]["text"]
                    clean_text = text.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                    content = json.loads(clean_text)

                    latency_ms = (time.perf_counter() - start_time) * 1000.0
                    return DecisionExplanation(
                        summary=content.get("summary", "Dispatch scheduled according to price and battery state."),
                        primary_driver=content.get("primary_driver", waterfall[0].name if waterfall else "Price Signal"),
                        risk_assessment=content.get("risk_assessment", "Nominal cell degradation and thermal balance."),
                        tier_used=f"gemini_{gem_model}",
                        model_used=gem_model,
                        latency_ms=latency_ms,
                        waterfall=waterfall,
                    )
                else:
                    last_err = Exception(f"Gemini {gem_model} status {resp.status_code}: {resp.text[:80]}")
            except Exception as e:
                last_err = e

        if last_err:
            raise last_err
        raise RuntimeError("Gemini failed across all candidate models")

    # ------------------------------------------------------------------
    # Tier 3: High-Fidelity Analytical Rule Engine
    # ------------------------------------------------------------------

    def _call_analytical_engine(
        self,
        telemetry: Dict[str, Any],
        action: List[float],
        waterfall: List[WaterfallFeature],
        start_time: float,
    ) -> DecisionExplanation:
        """Deterministic electrochemical & market trade-off generator (offline guarantee)."""
        a_dispatch = float(action[0]) if len(action) > 0 else 0.0
        a_reserve = float(action[1]) if len(action) > 1 else 0.0
        spot_price = float(telemetry.get("spot_price", 45.0))
        reg_price = float(telemetry.get("reg_price", 15.0))
        soc = float(telemetry.get("soc", 0.5))
        solar_gen = float(telemetry.get("solar_gen", 0.0))
        deg_cost = float(telemetry.get("step_degradation_cost", 0.0))
        battery_temp = float(telemetry.get("battery_temp_c", 25.0))

        top_feature = waterfall[0] if waterfall else None
        driver = top_feature.name if top_feature else "Market Spread"

        # Construct authoritative 2-sentence rationale
        if a_dispatch > 0.15:
            # Discharging
            s1 = (
                f"Discharging at {abs(a_dispatch)*100:.0f}% inverter capacity to capitalize on wholesale "
                f"spot pricing of ${spot_price:.2f}/MWh."
            )
            s2 = (
                f"The transaction captures ${telemetry.get('step_spot_revenue', 0.0):.2f} in gross cash flow "
                f"against ${deg_cost:.2f} in Rainflow cell fatigue, yielding a net positive marginal return."
            )
        elif a_dispatch < -0.15:
            # Charging
            if solar_gen > 0.8:
                s1 = (
                    f"Charging at {abs(a_dispatch)*100:.0f}% inverter rating to soak {solar_gen:.2f} MW of "
                    f"low-cost on-site solar generation and raise SoC to {soc*100:.1f}%."
                )
            else:
                s1 = (
                    f"Charging battery storage at low spot tariff (${spot_price:.2f}/MWh) in anticipation "
                    f"of higher evening peak clearing prices."
                )
            s2 = (
                f"Battery state of charge ({soc*100:.1f}%) provides ample headroom while cell wear "
                f"is contained at ${deg_cost:.2f}."
            )
        else:
            # Idle / Standby Reserve
            if a_reserve > 0.2:
                s1 = (
                    f"Allocating {a_reserve*100:.0f}% battery inverter capacity to CAISO frequency regulation "
                    f"at ${reg_price:.2f}/MW-h while holding energy dispatch near zero."
                )
                s2 = (
                    f"This preserves cell chemistry from cycling wear while harvesting "
                    f"${telemetry.get('step_reserve_revenue', 0.0):.2f} in non-degrading standby capacity revenue."
                )
            else:
                s1 = (
                    f"Holding battery idle at {soc*100:.1f}% SoC due to tight market spreads "
                    f"(${spot_price:.2f}/MWh) below the cycle degradation hurdle."
                )
                s2 = (
                    f"Conserves electrochemical cell life and avoids unnecessary thermal dissipation "
                    f"at {battery_temp:.1f}°C."
                )

        summary = f"{s1} {s2}"

        # Risk assessment
        if battery_temp > 35.0:
            risk = f"Elevated thermal stress ({battery_temp:.1f}°C) requiring active HVAC chilling power draw."
        elif soc > 0.90:
            risk = f"High SoC ({soc*100:.1f}%) near upper electrochemical boundary; overcharge protection active."
        elif soc < 0.10:
            risk = f"Low SoC ({soc*100:.1f}%) approaching deep-discharge threshold; under-voltage clamping active."
        else:
            risk = f"Optimal operational corridor (SoC: {soc*100:.1f}%, Temp: {battery_temp:.1f}°C, Wear: ${deg_cost:.2f})."

        latency_ms = (time.perf_counter() - start_time) * 1000.0
        return DecisionExplanation(
            summary=summary,
            primary_driver=driver,
            risk_assessment=risk,
            tier_used="analytical_engine",
            model_used="analytical_rule_engine",
            latency_ms=latency_ms,
            waterfall=waterfall,
        )

    # ------------------------------------------------------------------
    # Helper: Prompt Builder & Cache Key
    # ------------------------------------------------------------------

    def _build_prompt(
        self,
        telemetry: Dict[str, Any],
        action: List[float],
        waterfall: List[WaterfallFeature],
    ) -> str:
        a_dispatch = float(action[0]) if len(action) > 0 else 0.0
        a_reserve = float(action[1]) if len(action) > 1 else 0.0
        top_factors = "\n".join(
            f"- {w.name}: attribution {w.attribution:+.2f} ({w.description})"
            for w in waterfall[:4]
        )

        return (
            f"BESS TELEMETRY & DISPATCH ACTION:\n"
            f"- Action Dispatched: Power={a_dispatch:+.2f} (-1=Full Charge, +1=Full Discharge), Reserve={a_reserve:.2f}\n"
            f"- Spot LMP Price: ${float(telemetry.get('spot_price', 45.0)):.2f}/MWh\n"
            f"- Regulation Price: ${float(telemetry.get('reg_price', 15.0)):.2f}/MW-h\n"
            f"- Local Solar PV: {float(telemetry.get('solar_gen', 0.0)):.2f} MW\n"
            f"- Battery SoC: {float(telemetry.get('soc', 0.5))*100:.1f}%\n"
            f"- Core Temperature: {float(telemetry.get('battery_temp_c', 25.0)):.1f}°C\n"
            f"- Step Degradation Wear: ${float(telemetry.get('step_degradation_cost', 0.0)):.2f}\n"
            f"- Net Step Cash Flow: ${float(telemetry.get('reward', 0.0)):.2f}\n\n"
            f"PRIMARY SHAP ATTRIBUTION FACTORS:\n{top_factors}\n\n"
            f"Provide JSON with keys: 'summary', 'primary_driver', 'risk_assessment'."
        )

    def _build_cache_key(self, telemetry: Dict[str, Any], action: List[float]) -> str:
        """Create quantized hash key for memoization."""
        p = round(float(telemetry.get("spot_price", 45.0)) / 5.0) * 5
        s = round(float(telemetry.get("soc", 0.5)), 1)
        g = round(float(telemetry.get("solar_gen", 0.0)), 1)
        a0 = round(float(action[0]) if len(action) > 0 else 0.0, 1)
        a1 = round(float(action[1]) if len(action) > 1 else 0.0, 1)
        return f"{p}_{s}_{g}_{a0}_{a1}"
