import { useState, useEffect, useRef } from "react";

export default function SearchBar({ onSelect }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const search = (q) => {
    if (!q.trim()) {
      setResults([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((d) => {
        setResults(d.results || []);
        setOpen(true);
      })
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  };

  const handleChange = (e) => {
    const v = e.target.value;
    setQuery(v);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(v), 300);
  };

  const handleSelect = (symbol) => {
    setQuery(symbol);
    setOpen(false);
    onSelect(symbol);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && query.trim()) {
      setOpen(false);
      onSelect(query.trim().toUpperCase());
    }
  };

  const typeColor = (t) => {
    const map = { EQUITY: "blue", ETF: "green", MUTUALFUND: "yellow", FUTURE: "orange", INDEX: "purple" };
    return map[t] || "gray";
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Buscar ticker (ej: AAPL, SPY, BTC-USD)..."
          className="w-full bg-dark-700 border border-dark-600 rounded-lg px-4 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-4 h-4 border border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-dark-800 border border-dark-600 rounded-lg shadow-xl overflow-hidden">
          {results.map((r) => (
            <button
              key={r.symbol}
              onClick={() => handleSelect(r.symbol)}
              className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-dark-700 transition-colors text-left"
            >
              <span className="font-mono font-bold text-sm text-white min-w-[60px]">{r.symbol}</span>
              <span className="text-gray-400 text-sm truncate flex-1">{r.name}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded bg-${typeColor(r.type)}-900/50 text-${typeColor(r.type)}-400 border border-${typeColor(r.type)}-800`}
              >
                {r.type || "—"}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
