import ChessGame from "./components/ChessGame";

export default function App() {
  return (
    <div className="min-h-screen bg-dark-900 text-gray-100">
      {/* Header */}
      <header className="border-b border-dark-600 px-6 py-4 flex items-center gap-3">
        <div className="w-7 h-7 rounded bg-dark-600 border border-dark-500 flex items-center justify-center text-lg leading-none">
          ♟
        </div>
        <span className="font-semibold text-lg tracking-tight">Chess Move Analyzer</span>
        <span className="text-xs text-gray-500">
          Analizador de jugadas con motor Stockfish
        </span>
      </header>

      <main className="px-4 md:px-6 py-6 max-w-screen-xl mx-auto">
        <ChessGame />
      </main>
    </div>
  );
}
