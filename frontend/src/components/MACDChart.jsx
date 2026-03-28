import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { useMemo } from "react";

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-xs shadow-xl">
      <p className="text-gray-400 mb-1.5">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-mono font-semibold" style={{ color: p.color }}>
            {p.value?.toFixed(4)}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function MACDChart({ data }) {
  const chartData = useMemo(() => {
    const { dates, indicators } = data;
    return dates.map((date, i) => ({
      date,
      macd: indicators.macd[i],
      macd_signal: indicators.macd_signal[i],
      histogram: indicators.macd_histogram[i],
    }));
  }, [data]);

  return (
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
      <div className="flex items-center gap-4 mb-4 flex-wrap">
        <h3 className="text-sm font-semibold text-gray-300">MACD (12, 26, 9)</h3>
        <div className="flex gap-3 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-400 inline-block" /> MACD
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-orange-400 inline-block" /> Señal
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 bg-green-600/60 inline-block rounded-sm" /> Histograma
          </span>
        </div>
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
            tick={{ fill: "#6e7681", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => v.toFixed(2)}
            width={50}
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine y={0} stroke="#374151" strokeWidth={1} />
          <Bar
            dataKey="histogram"
            name="Histograma"
            isAnimationActive={false}
            fill="#22c55e"
            opacity={0.6}
          />
          <Line
            type="monotone"
            dataKey="macd"
            name="MACD"
            stroke="#60a5fa"
            strokeWidth={1.5}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="macd_signal"
            name="Señal"
            stroke="#fb923c"
            strokeWidth={1.5}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
