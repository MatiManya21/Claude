import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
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
            {typeof p.value === "number"
              ? (p.value / 1e6).toFixed(2) + "M"
              : "—"}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function VolumeChart({ data }) {
  const chartData = useMemo(() => {
    const { dates, ohlcv, indicators } = data;
    const volSma = indicators.volume_sma20;
    return dates.map((date, i) => {
      const vol = ohlcv.volume[i];
      const sma = volSma[i];
      const isAbove = vol != null && sma != null && vol > sma;
      return {
        date,
        volume: vol,
        volume_sma20: sma,
        fill: isAbove ? "#22c55e" : "#ef4444",
      };
    });
  }, [data]);

  return (
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-gray-300 mb-4">
        Volumen{" "}
        <span className="text-xs font-normal text-gray-500">
          (verde = sobre media 20d · rojo = bajo media)
        </span>
      </h3>
      <ResponsiveContainer width="100%" height={160}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#21262d" vertical={false} />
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
            tickFormatter={(v) => `${(v / 1e6).toFixed(0)}M`}
            width={45}
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="volume" name="Volumen" isAnimationActive={false}>
            {chartData.map((entry, index) => (
              <rect key={index} fill={entry.fill} fillOpacity={0.7} />
            ))}
          </Bar>
          <Line
            type="monotone"
            dataKey="volume_sma20"
            name="Media Vol 20d"
            stroke="#f59e0b"
            strokeWidth={1.5}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
