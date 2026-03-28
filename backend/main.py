from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Optional
import os

app = FastAPI(title="Stock/ETF Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def compute_rsi(series: pd.Series, period: int = 14) -> pd.Series:
    delta = series.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=period - 1, min_periods=period).mean()
    avg_loss = loss.ewm(com=period - 1, min_periods=period).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    return 100 - (100 / (1 + rs))


def compute_macd(series: pd.Series, fast=12, slow=26, signal=9):
    ema_fast = series.ewm(span=fast, adjust=False).mean()
    ema_slow = series.ewm(span=slow, adjust=False).mean()
    macd_line = ema_fast - ema_slow
    signal_line = macd_line.ewm(span=signal, adjust=False).mean()
    histogram = macd_line - signal_line
    return macd_line, signal_line, histogram


def compute_bollinger(series: pd.Series, period=20, std_dev=2):
    sma = series.rolling(period).mean()
    std = series.rolling(period).std()
    upper = sma + std_dev * std
    lower = sma - std_dev * std
    return upper, sma, lower


def compute_atr(high, low, close, period=14):
    tr1 = high - low
    tr2 = (high - close.shift()).abs()
    tr3 = (low - close.shift()).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    return tr.ewm(com=period - 1, min_periods=period).mean()


def compute_signal(latest: dict) -> dict:
    """
    Composite signal score from -10 to +10.
    Returns direction, strength label, score, and per-indicator breakdown.
    """
    score = 0.0
    breakdown = []

    price = latest.get("price")
    sma50 = latest.get("sma50")
    sma200 = latest.get("sma200")
    ema20 = latest.get("ema20")
    rsi = latest.get("rsi")
    macd = latest.get("macd")
    macd_signal = latest.get("macd_signal")
    vol = latest.get("volume")
    vol_sma20 = latest.get("volume_sma20")
    bb_upper = latest.get("bb_upper")
    bb_lower = latest.get("bb_lower")
    bb_mid = latest.get("bb_mid")

    # --- Trend: SMA Cross (±2) ---
    if sma50 and sma200:
        if sma50 > sma200:
            score += 2
            breakdown.append({"name": "Golden Cross (SMA50>SMA200)", "value": +2, "signal": "bullish"})
        else:
            score -= 2
            breakdown.append({"name": "Death Cross (SMA50<SMA200)", "value": -2, "signal": "bearish"})

    # --- Trend: Price vs SMA50 (±1) ---
    if price and sma50:
        if price > sma50:
            score += 1
            breakdown.append({"name": "Price > SMA50", "value": +1, "signal": "bullish"})
        else:
            score -= 1
            breakdown.append({"name": "Price < SMA50", "value": -1, "signal": "bearish"})

    # --- Trend: Price vs SMA200 (±1) ---
    if price and sma200:
        if price > sma200:
            score += 1
            breakdown.append({"name": "Price > SMA200", "value": +1, "signal": "bullish"})
        else:
            score -= 1
            breakdown.append({"name": "Price < SMA200", "value": -1, "signal": "bearish"})

    # --- Trend: Price vs EMA20 (±1) ---
    if price and ema20:
        if price > ema20:
            score += 1
            breakdown.append({"name": "Price > EMA20", "value": +1, "signal": "bullish"})
        else:
            score -= 1
            breakdown.append({"name": "Price < EMA20", "value": -1, "signal": "bearish"})

    # --- Momentum: RSI (±1.5) ---
    if rsi is not None:
        if rsi >= 70:
            score += 0.5
            breakdown.append({"name": f"RSI Overbought ({rsi:.1f})", "value": +0.5, "signal": "neutral"})
        elif rsi >= 55:
            score += 1.5
            breakdown.append({"name": f"RSI Bullish Zone ({rsi:.1f})", "value": +1.5, "signal": "bullish"})
        elif rsi >= 45:
            score += 0
            breakdown.append({"name": f"RSI Neutral ({rsi:.1f})", "value": 0, "signal": "neutral"})
        elif rsi >= 30:
            score -= 1.5
            breakdown.append({"name": f"RSI Bearish Zone ({rsi:.1f})", "value": -1.5, "signal": "bearish"})
        else:
            score -= 0.5
            breakdown.append({"name": f"RSI Oversold ({rsi:.1f})", "value": -0.5, "signal": "neutral"})

    # --- Momentum: MACD vs Signal (±1) ---
    if macd is not None and macd_signal is not None:
        if macd > macd_signal:
            score += 1
            breakdown.append({"name": "MACD > Signal Line", "value": +1, "signal": "bullish"})
        else:
            score -= 1
            breakdown.append({"name": "MACD < Signal Line", "value": -1, "signal": "bearish"})

    # --- Momentum: MACD vs Zero (±0.5) ---
    if macd is not None:
        if macd > 0:
            score += 0.5
            breakdown.append({"name": "MACD Above Zero", "value": +0.5, "signal": "bullish"})
        else:
            score -= 0.5
            breakdown.append({"name": "MACD Below Zero", "value": -0.5, "signal": "bearish"})

    # --- Volume Confirmation (±1) ---
    if vol and vol_sma20:
        if vol > vol_sma20:
            score += 1
            breakdown.append({"name": "Volume Above Average", "value": +1, "signal": "bullish"})
        else:
            score -= 1
            breakdown.append({"name": "Volume Below Average", "value": -1, "signal": "bearish"})

    # --- Bollinger Bands position (±0.5) ---
    if price and bb_upper and bb_lower and bb_mid:
        bb_range = bb_upper - bb_lower
        if bb_range > 0:
            pct_b = (price - bb_lower) / bb_range  # 0 = lower band, 1 = upper band
            if pct_b > 0.8:
                score += 0.5
                breakdown.append({"name": f"Price Near Upper BB (%B={pct_b:.2f})", "value": +0.5, "signal": "bullish"})
            elif pct_b > 0.5:
                score += 0.25
                breakdown.append({"name": f"Price Above BB Mid (%B={pct_b:.2f})", "value": +0.25, "signal": "bullish"})
            elif pct_b > 0.2:
                score -= 0.25
                breakdown.append({"name": f"Price Below BB Mid (%B={pct_b:.2f})", "value": -0.25, "signal": "bearish"})
            else:
                score -= 0.5
                breakdown.append({"name": f"Price Near Lower BB (%B={pct_b:.2f})", "value": -0.5, "signal": "bearish"})

    # Max possible score ≈ 10, min ≈ -10
    max_score = 10.0
    normalized = max(-1.0, min(1.0, score / max_score))
    pct = round(normalized * 100, 1)

    if pct >= 50:
        direction = "Bullish"
        strength = "Strong"
    elif pct >= 20:
        direction = "Bullish"
        strength = "Moderate"
    elif pct >= 5:
        direction = "Bullish"
        strength = "Weak"
    elif pct > -5:
        direction = "Neutral"
        strength = "—"
    elif pct > -20:
        direction = "Bearish"
        strength = "Weak"
    elif pct > -50:
        direction = "Bearish"
        strength = "Moderate"
    else:
        direction = "Bearish"
        strength = "Strong"

    return {
        "score": round(score, 2),
        "score_pct": pct,
        "direction": direction,
        "strength": strength,
        "breakdown": breakdown,
    }


@app.get("/api/quote/{ticker}")
def get_quote(ticker: str, period: str = "6mo"):
    """
    Returns OHLCV history + technical indicators for a ticker.
    period options: 1mo, 3mo, 6mo, 1y, 2y, 5y
    """
    ticker = ticker.upper().strip()
    valid_periods = {"1mo", "3mo", "6mo", "1y", "2y", "5y"}
    if period not in valid_periods:
        period = "6mo"

    try:
        tkr = yf.Ticker(ticker)
        # Fetch enough history for SMA200 (needs ~200 trading days + requested period)
        hist = tkr.history(period="2y")

        if hist.empty:
            raise HTTPException(status_code=404, detail=f"No data found for ticker '{ticker}'")

        close = hist["Close"]
        high = hist["High"]
        low = hist["Low"]
        volume = hist["Volume"]

        # --- Indicators ---
        sma20 = close.rolling(20).mean()
        sma50 = close.rolling(50).mean()
        sma200 = close.rolling(200).mean()
        ema20 = close.ewm(span=20, adjust=False).mean()

        rsi = compute_rsi(close, 14)
        macd_line, macd_signal, macd_hist = compute_macd(close)
        bb_upper, bb_mid, bb_lower = compute_bollinger(close, 20)
        atr = compute_atr(high, low, close, 14)
        vol_sma20 = volume.rolling(20).mean()

        # Trim to requested period
        period_map = {"1mo": 21, "3mo": 63, "6mo": 126, "1y": 252, "2y": 504, "5y": 1260}
        n = period_map.get(period, 126)
        idx = hist.index[-n:]

        def safe_list(series):
            return [None if pd.isna(v) else round(float(v), 4) for v in series.reindex(idx)]

        def fmt_date(ts):
            return ts.strftime("%Y-%m-%d")

        dates = [fmt_date(d) for d in idx]

        # Latest values for signal
        def last(series):
            v = series.iloc[-1]
            return None if pd.isna(v) else float(v)

        latest = {
            "price": last(close),
            "sma20": last(sma20),
            "sma50": last(sma50),
            "sma200": last(sma200),
            "ema20": last(ema20),
            "rsi": last(rsi),
            "macd": last(macd_line),
            "macd_signal": last(macd_signal),
            "volume": last(volume),
            "volume_sma20": last(vol_sma20),
            "bb_upper": last(bb_upper),
            "bb_mid": last(bb_mid),
            "bb_lower": last(bb_lower),
            "atr": last(atr),
        }

        signal = compute_signal(latest)

        info = tkr.fast_info
        name = ticker
        try:
            name = tkr.info.get("shortName", ticker)
        except Exception:
            pass

        prev_close = float(close.iloc[-2]) if len(close) >= 2 else latest["price"]
        change = latest["price"] - prev_close
        change_pct = (change / prev_close * 100) if prev_close else 0

        return {
            "ticker": ticker,
            "name": name,
            "price": round(latest["price"], 2),
            "change": round(change, 2),
            "change_pct": round(change_pct, 2),
            "currency": getattr(info, "currency", "USD"),
            "dates": dates,
            "ohlcv": {
                "open": safe_list(hist["Open"].reindex(idx)),
                "high": safe_list(high.reindex(idx)),
                "low": safe_list(low.reindex(idx)),
                "close": safe_list(close.reindex(idx)),
                "volume": [None if pd.isna(v) else int(v) for v in volume.reindex(idx)],
            },
            "indicators": {
                "sma20": safe_list(sma20),
                "sma50": safe_list(sma50),
                "sma200": safe_list(sma200),
                "ema20": safe_list(ema20),
                "rsi": safe_list(rsi),
                "macd": safe_list(macd_line),
                "macd_signal": safe_list(macd_signal),
                "macd_histogram": safe_list(macd_hist),
                "bb_upper": safe_list(bb_upper),
                "bb_mid": safe_list(bb_mid),
                "bb_lower": safe_list(bb_lower),
                "volume_sma20": [None if pd.isna(v) else round(float(v), 0) for v in vol_sma20.reindex(idx)],
                "atr": safe_list(atr),
            },
            "latest": {k: (round(v, 4) if v is not None else None) for k, v in latest.items()},
            "signal": signal,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/search")
def search_ticker(q: str):
    """Basic ticker search via yfinance."""
    if not q or len(q) < 1:
        return {"results": []}
    try:
        results = yf.Search(q, max_results=8)
        quotes = results.quotes if results.quotes else []
        out = []
        for item in quotes:
            out.append({
                "symbol": item.get("symbol", ""),
                "name": item.get("shortname") or item.get("longname") or item.get("symbol", ""),
                "type": item.get("quoteType", ""),
                "exchange": item.get("exchange", ""),
            })
        return {"results": out}
    except Exception as e:
        return {"results": [], "error": str(e)}


@app.get("/health")
def health():
    return {"status": "ok"}


# --- Serve React frontend in production ---
# The built frontend files are expected at ../frontend/dist
_STATIC_DIR = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")

if os.path.isdir(_STATIC_DIR):
    app.mount("/assets", StaticFiles(directory=os.path.join(_STATIC_DIR, "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        """Catch-all: serve index.html for any non-API route (SPA routing)."""
        index = os.path.join(_STATIC_DIR, "index.html")
        if os.path.isfile(index):
            return FileResponse(index)
        return {"error": "Frontend not built. Run: cd frontend && npm run build"}
