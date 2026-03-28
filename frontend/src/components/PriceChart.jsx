import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { useMemo, useState } from "react";

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-xs shadow-xl">
      <p className="text-gray-400 mb-1.5">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-mono font-semibold" style={{ color: p.color }}>
            {p.value?.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function PriceChart({ data }) {
  const [visibleLines, setVisibleLines] = useState({
    close: true,
    sma20: false,
    sma50: true,
    sma200: true,
    ema20: false,
    bb: true,
  });

  const chartData = useMemo(() => {
    const { dates, ohlcv, indicators } = data;
    return dates.map((date, i) => ({
      date,
      close: ohlcv.close[i],
      sma20: indicators.sma20[i],
      sma50: indicators.sma50[i],
      sma200: indicators.sma200[i],
      ema20: indicators.ema20[i],
      bb_upper: indicators.bb_upper[i],
      bb_lower: indicators.bb_lower[i],
      bb_mid: indicators.bb_mid[i],
    }));
  }, [data]);

  const allPrices = chartData.flatMap((d) => [
    d.close,
    visibleLines.sma50 ? d.sma50 : null,
    visibleLines.sma200 ? d.sma200 : null,
    visibleLines.bb ? d.bb_upper : null,
    visibleLines.bb ? d.bb_lower : null,
  ]).filter(Boolean);
  const yMin = Math.min(...allPrices) * 0.995;
  const yMax = Math.max(...allPrices) * 1.005;

  const toggleLine = (key) =>
    setVisibleLines((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleButtons = [
    { key: "sma20", label: "SMA20", color: "#60a5fa" },
    { key: "sma50", label: "SMA50", color: "#f59e0b" },
    { key: "sma200", label: "SMA200", color: "#ef4444" },
    { key: "ema20", label: "EMA20", color: "#a78bfa" },
    { key: "bb", label: "Bollinger", color: "#6b7280" },
  ];

  return (
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Precio + Medias Móviles</h3>
        <div className="flex flex-wrap gap-2">
          {toggleButtons.map(({ key, label, color }) => (
            <button
              key={key}
              onClick={() => toggleLine(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all border ${
                visibleLines[key]
                  ? "opacity-100 bg-dark-600"
                  : "opacity-40 bg-transparent"
              }`}
              style={{ borderColor: color, color }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={340}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
          <XAxis
            dataKey="date"
            tick={{ fill: "#6e7681", fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: "#30363d" }}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[yMin, yMax]}
            tick={{ fill: "#6e7681", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => v.toFixed(0)}
            width={55}
          />
          <Tooltip content={<CustomTooltip />} />

          {/* Bollinger Bands as area */}
          {visibleLines.bb && (
            <>
              <Area
                type="monotone"
                dataKey="bb_upper"
                name="BB Superior"
                stroke="#4b5563"
                strokeWidth={1}
                fill="#374151"
                fillOpacity={0.15}
                dot={false}
                legendType="none"
              />
              <Area
                type="monotone"
                dataKey="bb_lower"
                name="BB Inferior"
                stroke="#4b5563"
                strokeWidth={1}
                fill="#0d1117"
                fillOpacity={1}
                dot={false}
                legendType="none"
              />
              <Line
                type="monotone"
                dataKey="bb_mid"
                name="BB Media"
                stroke="#6b7280"
                strokeWidth={1}
                strokeDasharray="4 4"
                dot={false}
              />
            </>
          )}

          {/* Price */}
          <Line
            type="monotone"
            dataKey="close"
            name="Precio"
            stroke="#3b82f6"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />

          {visibleLines.sma20 && (
            <Line type="monotone" dataKey="sma20" name="SMA20" stroke="#60a5fa" strokeWidth={1.5} dot={false} />
          )}
          {visibleLines.sma50 && (
            <Line type="monotone" dataKey="sma50" name="SMA50" stroke="#f59e0b" strokeWidth={1.5} dot={false} />
          )}
          {visibleLines.sma200 && (
            <Line type="monotone" dataKey="sma200" name="SMA200" stroke="#ef4444" strokeWidth={1.5} dot={false} />
          )}
          {visibleLines.ema20 && (
            <Line type="monotone" dataKey="ema20" name="EMA20" stroke="#a78bfa" strokeWidth={1.5} dot={false} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
