export default function StockHeader({ data }) {
  const isUp = data.change >= 0;
  return (
    <div className="flex items-baseline gap-4 flex-wrap">
      <div>
        <span className="text-3xl font-bold font-mono">{data.ticker}</span>
        <span className="ml-3 text-gray-400 text-base">{data.name}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold font-mono">
          {data.price?.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
        <span className="text-sm text-gray-500">{data.currency}</span>
        <span
          className={`text-base font-semibold px-2 py-0.5 rounded ${
            isUp ? "text-green-400 bg-green-900/30" : "text-red-400 bg-red-900/30"
          }`}
        >
          {isUp ? "+" : ""}
          {data.change?.toFixed(2)} ({isUp ? "+" : ""}
          {data.change_pct?.toFixed(2)}%)
        </span>
      </div>
    </div>
  );
}
