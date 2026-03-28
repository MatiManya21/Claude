# Stock & ETF Dashboard

Tablero de análisis técnico para acciones y ETFs con datos en tiempo real (demora ~15-20 min) vía **Yahoo Finance** (gratis, sin API key).

## Características

### Indicadores técnicos
| Indicador | Descripción |
|---|---|
| **SMA 20 / 50 / 200** | Medias móviles simples para tendencia |
| **EMA 20** | Media exponencial para tendencia de corto plazo |
| **RSI (14)** | Fuerza relativa: sobrecomprado (>70) / sobrevendido (<30) |
| **MACD (12,26,9)** | Convergencia/divergencia de medias + histograma |
| **Bandas de Bollinger (20, 2σ)** | Volatilidad y posición relativa del precio |
| **Volumen + Media Vol 20d** | Confirmación de fuerza en las transacciones |
| **ATR (14)** | Rango verdadero promedio (volatilidad) |

### Señal compuesta
El sistema calcula un **score de -10 a +10** combinando todos los indicadores:

| Componente | Puntos |
|---|---|
| Golden/Death Cross (SMA50 vs SMA200) | ±2 |
| Precio vs SMA50 | ±1 |
| Precio vs SMA200 | ±1 |
| Precio vs EMA20 | ±1 |
| RSI (zona alcista/bajista) | ±0.5 a ±1.5 |
| MACD vs Línea de señal | ±1 |
| MACD vs cero | ±0.5 |
| Volumen vs media 20d | ±1 |
| Posición en Bandas de Bollinger | ±0.25 a ±0.5 |

**Dirección + Fuerza:**
- `≥ +50%` → **Alcista Fuerte**
- `+20% a +50%` → **Alcista Moderado**
- `+5% a +20%` → **Alcista Débil**
- `-5% a +5%` → **Neutral**
- `-20% a -5%` → **Bajista Débil**
- `-50% a -20%` → **Bajista Moderado**
- `≤ -50%` → **Bajista Fuerte**

## Stack técnico
- **Backend**: Python + FastAPI + yfinance + pandas + numpy
- **Frontend**: React 18 + Vite + Recharts + Tailwind CSS

## Instalación y uso

### Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173) en el navegador.

## Tickers soportados
Cualquier ticker disponible en Yahoo Finance:
- Acciones: `AAPL`, `MSFT`, `TSLA`, `NVDA`
- ETFs: `SPY`, `QQQ`, `GLD`, `TLT`, `VTI`
- Cripto: `BTC-USD`, `ETH-USD`
- Índices: `^GSPC`, `^NDX`
