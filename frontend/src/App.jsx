import { useState, useCallback } from "react";
import SearchBar from "./components/SearchBar";
import StockHeader from "./components/StockHeader";
import SignalPanel from "./components/SignalPanel";
import PriceChart from "./components/PriceChart";
import VolumeChart from "./components/VolumeChart";
import MACDChart from "./components/MACDChart";
import RSIChart from "./components/RSIChart";
import IndicatorsGrid from "./components/IndicatorsGrid";

const DEFAULT_TICKERS = ["SPY", "QQQ", "AAPL", "MSFT", "GLD"];

export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState("6mo");

  const fetchTicker = useCallback(
    async (ticker, customPeriod) => {
      const p = customPeriod || period;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/quote/${ticker}?period=${p}`);
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.detail || "Error fetching data");
        }
        const json = await res.json();
        setData(json);
      } catch (e) {
        setError(e.message);
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [period]
  );

  const handlePeriodChange = (p) => {
    setPeriod(p);
    if (data) fetchTicker(data.ticker, p);
  };

  const periods = ["1mo", "3mo", "6mo", "1y", "2y"];

  return (
    <div className="min-h-screen bg-dark-900 text-gray-100">
      {/* Header */}
      <header className="border-b border-dark-600 px-6 py-4 flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-blue-600 flex items-center justify-center font-bold text-sm">
            S
          </div>
          <span className="font-semibold text-lg tracking-tight">
            Stock & ETF Dashboard
          </span>
          <span className="text-xs text-gray-500 ml-1">
            (datos con ~15 min de demora)
          </span>
        </div>
        <div className="flex-1 max-w-md ml-4">
          <SearchBar onSelect={(ticker) => fetchTicker(ticker)} />
        </div>
      </header>

      <div className="px-6 py-6 max-w-screen-2xl mx-auto">
        {/* Quick-pick tickers */}
        {!data && !loading && (
          <div className="mb-8">
            <p className="text-gray-500 text-sm mb-3">Selecciona un ticker para comenzar:</p>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_TICKERS.map((t) => (
                <button
                  key={t}
                  onClick={() => fetchTicker(t)}
                  className="px-4 py-2 rounded-lg bg-dark-700 border border-dark-600 hover:border-blue-500 hover:bg-dark-600 transition-all text-sm font-mono font-semibold"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center h-64">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-gray-400 text-sm">Cargando datos...</p>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-900/30 border border-red-700 px-5 py-4 text-red-300 text-sm">
            Error: {error}
          </div>
        )}

        {data && !loading && (
          <div className="space-y-5">
            {/* Header row */}
            <div className="flex items-start justify-between flex-wrap gap-4">
              <StockHeader data={data} />

              {/* Period selector */}
              <div className="flex gap-1 bg-dark-800 border border-dark-600 rounded-lg p-1">
                {periods.map((p) => (
                  <button
                    key={p}
                    onClick={() => handlePeriodChange(p)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      period === p
                        ? "bg-blue-600 text-white"
                        : "text-gray-400 hover:text-gray-200 hover:bg-dark-700"
                    }`}
                  >
                    {p.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* Signal + Indicators */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <div className="xl:col-span-1">
                <SignalPanel signal={data.signal} />
              </div>
              <div className="xl:col-span-2">
                <IndicatorsGrid latest={data.latest} />
              </div>
            </div>

            {/* Price Chart */}
            <PriceChart data={data} />

            {/* Volume Chart */}
            <VolumeChart data={data} />

            {/* MACD + RSI side by side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <MACDChart data={data} />
              <RSIChart data={data} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
