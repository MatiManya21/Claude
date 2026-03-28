function SignalBar({ pct }) {
  // pct: -100 to +100
  const clampedPct = Math.max(-100, Math.min(100, pct));
  const isPositive = clampedPct >= 0;
  const barWidth = Math.abs(clampedPct);

  return (
    <div className="relative h-4 bg-dark-600 rounded-full overflow-hidden">
      {/* Center line */}
      <div className="absolute left-1/2 top-0 w-px h-full bg-dark-500 z-10" />
      {/* Bar */}
      <div
        className={`absolute top-0 h-full transition-all duration-500 ${
          isPositive ? "bg-green-500 left-1/2" : "bg-red-500 right-1/2"
        }`}
        style={{ width: `${barWidth / 2}%` }}
      />
    </div>
  );
}

const directionConfig = {
  Bullish: {
    Strong: { bg: "bg-green-900/40", border: "border-green-600", text: "text-green-300", dot: "bg-green-400" },
    Moderate: { bg: "bg-green-900/30", border: "border-green-700", text: "text-green-400", dot: "bg-green-500" },
    Weak: { bg: "bg-green-900/20", border: "border-green-800", text: "text-green-500", dot: "bg-green-600" },
    "—": { bg: "bg-green-900/20", border: "border-green-800", text: "text-green-500", dot: "bg-green-600" },
  },
  Bearish: {
    Strong: { bg: "bg-red-900/40", border: "border-red-600", text: "text-red-300", dot: "bg-red-400" },
    Moderate: { bg: "bg-red-900/30", border: "border-red-700", text: "text-red-400", dot: "bg-red-500" },
    Weak: { bg: "bg-red-900/20", border: "border-red-800", text: "text-red-500", dot: "bg-red-600" },
    "—": { bg: "bg-red-900/20", border: "border-red-800", text: "text-red-500", dot: "bg-red-600" },
  },
  Neutral: {
    "—": { bg: "bg-yellow-900/20", border: "border-yellow-700", text: "text-yellow-400", dot: "bg-yellow-400" },
  },
};

const signalColor = {
  bullish: "text-green-400",
  bearish: "text-red-400",
  neutral: "text-yellow-400",
};

export default function SignalPanel({ signal }) {
  const cfg =
    directionConfig[signal.direction]?.[signal.strength] ||
    directionConfig.Neutral["—"];

  return (
    <div className={`rounded-xl border ${cfg.border} ${cfg.bg} p-5 h-full`}>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-4">
        Señal Compuesta
      </h3>

      {/* Main signal */}
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-3 h-3 rounded-full ${cfg.dot} shadow-lg`} />
        <div className="flex items-baseline gap-2">
          <span className={`text-2xl font-bold ${cfg.text}`}>{signal.direction}</span>
          {signal.strength !== "—" && (
            <span className={`text-sm font-semibold ${cfg.text} opacity-75`}>
              ({signal.strength})
            </span>
          )}
        </div>
      </div>

      {/* Score */}
      <div className="mb-4">
        <div className="flex justify-between text-xs text-gray-500 mb-1">
          <span>Bearish</span>
          <span className={`font-semibold ${cfg.text}`}>
            Score: {signal.score_pct > 0 ? "+" : ""}
            {signal.score_pct}%
          </span>
          <span>Bullish</span>
        </div>
        <SignalBar pct={signal.score_pct} />
      </div>

      {/* Breakdown */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
          Desglose de indicadores
        </p>
        {signal.breakdown.map((item, i) => (
          <div key={i} className="flex items-center justify-between text-xs">
            <span className="text-gray-400 truncate mr-2">{item.name}</span>
            <span
              className={`font-mono font-semibold whitespace-nowrap ${signalColor[item.signal]}`}
            >
              {item.value > 0 ? "+" : ""}
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
