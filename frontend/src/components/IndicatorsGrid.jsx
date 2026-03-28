function StatCard({ label, value, sub, color }) {
  const colorMap = {
    green: "text-green-400",
    red: "text-red-400",
    blue: "text-blue-400",
    yellow: "text-yellow-400",
    gray: "text-gray-300",
  };
  return (
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-4">
      <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-1.5">{label}</p>
      <p className={`text-xl font-bold font-mono ${colorMap[color] || colorMap.gray}`}>
        {value ?? "—"}
      </p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

function fmt(v, decimals = 2) {
  if (v == null) return null;
  return v.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export default function IndicatorsGrid({ latest }) {
  const price = latest.price;

  const rsiColor = (rsi) => {
    if (rsi == null) return "gray";
    if (rsi >= 70) return "red";
    if (rsi >= 55) return "green";
    if (rsi >= 45) return "yellow";
    return "red";
  };

  const macdColor = latest.macd != null ? (latest.macd > latest.macd_signal ? "green" : "red") : "gray";
  const sma50Color = price != null && latest.sma50 != null ? (price > latest.sma50 ? "green" : "red") : "gray";
  const sma200Color = price != null && latest.sma200 != null ? (price > latest.sma200 ? "green" : "red") : "gray";
  const volColor = latest.volume != null && latest.volume_sma20 != null
    ? (latest.volume > latest.volume_sma20 ? "green" : "red")
    : "gray";

  const volSub = latest.volume_sma20
    ? `Media 20d: ${(latest.volume_sma20 / 1e6).toFixed(2)}M`
    : null;

  const sma50Diff =
    price != null && latest.sma50 != null
      ? `${((price / latest.sma50 - 1) * 100).toFixed(2)}% vs precio`
      : null;
  const sma200Diff =
    price != null && latest.sma200 != null
      ? `${((price / latest.sma200 - 1) * 100).toFixed(2)}% vs precio`
      : null;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      <StatCard
        label="SMA 20"
        value={fmt(latest.sma20)}
        sub="Media simple 20 días"
        color="blue"
      />
      <StatCard
        label="SMA 50"
        value={fmt(latest.sma50)}
        sub={sma50Diff}
        color={sma50Color}
      />
      <StatCard
        label="SMA 200"
        value={fmt(latest.sma200)}
        sub={sma200Diff}
        color={sma200Color}
      />
      <StatCard
        label="EMA 20"
        value={fmt(latest.ema20)}
        sub="Media exp. 20 días"
        color="blue"
      />
      <StatCard
        label="RSI (14)"
        value={fmt(latest.rsi, 1)}
        sub="70+ sobrecomprado · 30- sobrevendido"
        color={rsiColor(latest.rsi)}
      />
      <StatCard
        label="MACD"
        value={fmt(latest.macd, 4)}
        sub={`Señal: ${fmt(latest.macd_signal, 4) ?? "—"}`}
        color={macdColor}
      />
      <StatCard
        label="Volumen"
        value={latest.volume != null ? `${(latest.volume / 1e6).toFixed(2)}M` : null}
        sub={volSub}
        color={volColor}
      />
      <StatCard
        label="ATR (14)"
        value={fmt(latest.atr)}
        sub="Average True Range"
        color="yellow"
      />
      <StatCard
        label="BB Superior"
        value={fmt(latest.bb_upper)}
        sub={`Media: ${fmt(latest.bb_mid) ?? "—"}`}
        color="gray"
      />
      <StatCard
        label="BB Inferior"
        value={fmt(latest.bb_lower)}
        sub="Banda inferior (2σ)"
        color="gray"
      />
    </div>
  );
}
