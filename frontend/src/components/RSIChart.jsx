import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  ReferenceArea,
} from "recharts";
import { useMemo } from "react";

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const rsi = payload[0]?.value;
  let zone = "Neutral";
  let color = "#f59e0b";
  if (rsi >= 70) { zone = "Sobrecomprado"; color = "#ef4444"; }
  else if (rsi >= 55) { zone = "Zona Alcista"; color = "#22c55e"; }
  else if (rsi < 30) { zone = "Sobrevendido"; color = "#22c55e"; }
  else if (rsi < 45) { zone = "Zona Bajista"; color = "#ef4444"; }

  return (
    <div className="bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-xs shadow-xl">
      <p className="text-gray-400 mb-1.5">{label}</p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-gray-300">RSI (14)</span>
        <span className="font-mono font-semibold" style={{ color }}>
          {rsi?.toFixed(2)}
        </span>
      </div>
      <div className="mt-1" style={{ color }}>
        {zone}
      </div>
    </div>
  );
};

export default function RSIChart({ data }) {
  const chartData = useMemo(() => {
    const { dates, indicators } = data;
    return dates.map((date, i) => ({
      date,
      rsi: indicators.rsi[i],
    }));
  }, [data]);

  const getRSIColor = (rsi) => {
    if (rsi == null) return "#6b7280";
    if (rsi >= 70) return "#ef4444";
    if (rsi >= 55) return "#22c55e";
    if (rsi < 30) return "#22c55e";
    if (rsi < 45) return "#ef4444";
    return "#f59e0b";
  };

  const lastRSI = data.latest.rsi;

  return (
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">RSI (14)</h3>
        {lastRSI != null && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Actual:</span>
            <span
              className="text-sm font-bold font-mono"
              style={{ color: getRSIColor(lastRSI) }}
            >
              {lastRSI.toFixed(2)}
            </span>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex gap-3 text-xs text-gray-500 mb-3 flex-wrap">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500/40 inline-block" />70+ Sobrecomprado</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500/40 inline-block" />30- Sobrevendido</span>
      </div>

      <ResponsiveContainer width="100%" height={200}>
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
            domain={[0, 100]}
            tick={{ fill: "#6e7681", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            ticks={[0, 30, 45, 55, 70, 100]}
            width={30}
          />
          <Tooltip content={<CustomTooltip />} />

          {/* Reference zones */}
          <ReferenceArea y1={70} y2={100} fill="#ef4444" fillOpacity={0.08} />
          <ReferenceArea y1={0} y2={30} fill="#22c55e" fillOpacity={0.08} />

          <ReferenceLine y={70} stroke="#ef4444" strokeWidth={1} strokeDasharray="4 4" />
          <ReferenceLine y={55} stroke="#22c55e" strokeWidth={0.5} strokeDasharray="3 3" />
          <ReferenceLine y={50} stroke="#374151" strokeWidth={1} />
          <ReferenceLine y={45} stroke="#ef4444" strokeWidth={0.5} strokeDasharray="3 3" />
          <ReferenceLine y={30} stroke="#22c55e" strokeWidth={1} strokeDasharray="4 4" />

          <Line
            type="monotone"
            dataKey="rsi"
            name="RSI"
            stroke="#a78bfa"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
