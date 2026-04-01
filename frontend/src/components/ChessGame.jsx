import { useState, useEffect, useCallback, useRef } from "react";
import ChessBoard from "./ChessBoard";
import { RotateCcw, Lightbulb, RefreshCw, ChevronLeft, Eye, EyeOff } from "lucide-react";

const API = "";

// ---------------------------------------------------------------------------
// Helper to derive last move squares from history
// ---------------------------------------------------------------------------
function getLastMove(history) {
  if (!history || history.length === 0) return { from: null, to: null };
  const last = history[history.length - 1];
  return { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) };
}

// ---------------------------------------------------------------------------
// Evaluation bar (vertical, white at bottom)
// ---------------------------------------------------------------------------
function EvalBar({ winPctWhite, evaluation, mateIn }) {
  const whitePct = Math.max(3, Math.min(97, winPctWhite ?? 50));
  const blackPct = 100 - whitePct;

  let evalLabel = "";
  if (mateIn != null) {
    evalLabel = mateIn > 0 ? `M${mateIn}` : `M${Math.abs(mateIn)}`;
  } else if (evaluation != null) {
    const absEval = Math.abs(evaluation / 100);
    evalLabel = (evaluation >= 0 ? "+" : "-") + absEval.toFixed(1);
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-xs text-gray-400 font-mono">{mateIn != null && mateIn < 0 ? evalLabel : ""}</span>
      <div
        className="rounded overflow-hidden border border-dark-600 flex flex-col"
        style={{ width: 24, height: "100%", minHeight: 320 }}
      >
        {/* Black section */}
        <div
          style={{ height: `${blackPct}%`, backgroundColor: "#1a1a1a", transition: "height 0.4s ease" }}
        />
        {/* White section */}
        <div
          style={{ height: `${whitePct}%`, backgroundColor: "#f0f0f0", transition: "height 0.4s ease" }}
        />
      </div>
      <span className="text-xs text-gray-400 font-mono">{mateIn != null && mateIn > 0 ? evalLabel : ""}</span>
      {mateIn == null && (
        <span className="text-xs text-gray-300 font-mono mt-1">{evalLabel}</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Win probability bar (horizontal)
// ---------------------------------------------------------------------------
function WinProbBar({ wpWhite, wpBlack }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-400 mb-1 font-mono">
        <span>Blancas {wpWhite?.toFixed(1)}%</span>
        <span>Negras {wpBlack?.toFixed(1)}%</span>
      </div>
      <div className="h-3 rounded overflow-hidden flex">
        <div
          style={{ width: `${wpWhite ?? 50}%`, backgroundColor: "#e0e0e0", transition: "width 0.4s ease" }}
        />
        <div
          style={{ width: `${wpBlack ?? 50}%`, backgroundColor: "#222", transition: "width 0.4s ease" }}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Analysis panel
// ---------------------------------------------------------------------------
function AnalysisPanel({ analysis, explanation, turn, showBestMove, onToggleBestMove, gameOver, result }) {
  if (!analysis) return null;

  const { best_move_san, best_move_uci, evaluation, mate_in, win_probability_white, win_probability_black, candidates, engine } = analysis;

  const evalColor =
    evaluation > 100 ? "text-gray-100" : evaluation < -100 ? "text-gray-400" : "text-gray-300";

  return (
    <div className="space-y-4">
      {/* Game over banner */}
      {gameOver && (
        <div className="rounded-lg bg-yellow-900/40 border border-yellow-600 px-4 py-3 text-center">
          <p className="text-yellow-300 font-bold text-sm">Partida finalizada</p>
          <p className="text-yellow-200 text-xs mt-1">
            {result === "1-0" ? "Ganan las Blancas" : result === "0-1" ? "Ganan las Negras" : "Tablas"}
          </p>
        </div>
      )}

      {/* Best move */}
      {!gameOver && best_move_san && (
        <div className="rounded-lg bg-dark-700 border border-dark-600 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-400 uppercase tracking-wide">Mejor jugada</span>
            <button
              onClick={onToggleBestMove}
              className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
            >
              {showBestMove ? <EyeOff size={13} /> : <Eye size={13} />}
              {showBestMove ? "Ocultar" : "Ver en tablero"}
            </button>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-bold text-blue-300 font-mono">{best_move_san}</span>
            <span className="text-xs text-gray-500">({best_move_uci})</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Turno: {turn === "white" ? "Blancas" : "Negras"} &bull; Motor: {engine}
          </p>
        </div>
      )}

      {/* Evaluation */}
      <div className="rounded-lg bg-dark-700 border border-dark-600 p-4">
        <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Evaluación</p>
        {mate_in != null ? (
          <p className="text-lg font-bold text-red-400 font-mono">
            Mate en {Math.abs(mate_in)} {mate_in > 0 ? "(Blancas)" : "(Negras)"}
          </p>
        ) : (
          <p className={`text-lg font-bold font-mono ${evalColor}`}>
            {evaluation != null
              ? `${evaluation >= 0 ? "+" : ""}${(evaluation / 100).toFixed(2)}`
              : "—"}
          </p>
        )}
        <WinProbBar wpWhite={win_probability_white} wpBlack={win_probability_black} />
      </div>

      {/* Top candidates */}
      {candidates && candidates.length > 1 && (
        <div className="rounded-lg bg-dark-700 border border-dark-600 p-4">
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Jugadas candidatas</p>
          <div className="space-y-1.5">
            {candidates.map((c, i) => {
              const cp = c.evaluation;
              const label = cp >= 9000 ? `M${Math.ceil((10000 - cp) / 2)}` : cp <= -9000 ? `-M${Math.ceil((10000 + cp) / 2)}` : `${cp >= 0 ? "+" : ""}${(cp / 100).toFixed(2)}`;
              return (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 w-4">{i + 1}.</span>
                    <span className="text-sm font-mono text-gray-200 font-semibold">{c.san}</span>
                    <span className="text-xs text-gray-500">{c.move}</span>
                  </div>
                  <span className="text-xs font-mono text-gray-400">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Educational explanation */}
      <ExplanationPanel explanation={explanation} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Concept type → color mapping
// ---------------------------------------------------------------------------
const CONCEPT_COLORS = {
  mate:         { bg: "bg-red-900/40",    border: "border-red-600",    text: "text-red-300"    },
  mate_threat:  { bg: "bg-red-900/30",    border: "border-red-700",    text: "text-red-400"    },
  check:        { bg: "bg-orange-900/30", border: "border-orange-600", text: "text-orange-300" },
  material:     { bg: "bg-green-900/30",  border: "border-green-600",  text: "text-green-300"  },
  fork:         { bg: "bg-yellow-900/30", border: "border-yellow-600", text: "text-yellow-300" },
  attack:       { bg: "bg-yellow-900/20", border: "border-yellow-700", text: "text-yellow-400" },
  sacrifice:    { bg: "bg-purple-900/30", border: "border-purple-600", text: "text-purple-300" },
  exchange:     { bg: "bg-blue-900/20",   border: "border-blue-700",   text: "text-blue-400"   },
  pin:          { bg: "bg-cyan-900/30",   border: "border-cyan-600",   text: "text-cyan-300"   },
  discovered:   { bg: "bg-pink-900/30",   border: "border-pink-600",   text: "text-pink-300"   },
  castling:     { bg: "bg-indigo-900/30", border: "border-indigo-600", text: "text-indigo-300" },
  development:  { bg: "bg-teal-900/30",   border: "border-teal-600",   text: "text-teal-300"   },
  center:       { bg: "bg-slate-700/40",  border: "border-slate-500",  text: "text-slate-300"  },
  open_file:    { bg: "bg-sky-900/30",    border: "border-sky-600",    text: "text-sky-300"    },
  semi_open:    { bg: "bg-sky-900/20",    border: "border-sky-700",    text: "text-sky-400"    },
  passed_pawn:  { bg: "bg-lime-900/30",   border: "border-lime-600",   text: "text-lime-300"   },
  promotion:    { bg: "bg-yellow-900/40", border: "border-yellow-500", text: "text-yellow-200" },
  positional:   { bg: "bg-dark-700",      border: "border-dark-500",   text: "text-gray-300"   },
};

// ---------------------------------------------------------------------------
// Explanation panel
// ---------------------------------------------------------------------------
function ExplanationPanel({ explanation }) {
  if (!explanation || !explanation.concepts?.length) return null;

  return (
    <div className="rounded-lg bg-dark-700 border border-dark-600 p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <span className="text-base">🎓</span>
        <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold">
          ¿Por qué esta jugada?
        </p>
      </div>

      {/* Headline */}
      <p className="text-sm font-semibold text-gray-100">{explanation.headline}</p>

      {/* Concepts */}
      <div className="space-y-2.5">
        {explanation.concepts.map((c, i) => {
          const palette = CONCEPT_COLORS[c.type] ?? CONCEPT_COLORS.positional;
          return (
            <div
              key={i}
              className={`rounded-lg border px-3 py-2.5 ${palette.bg} ${palette.border}`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-sm leading-none">{c.icon}</span>
                <span className={`text-xs font-bold uppercase tracking-wide ${palette.text}`}>
                  {c.label}
                </span>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">{c.text}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Move history
// ---------------------------------------------------------------------------
function MoveHistory({ history, currentHalfMove }) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  if (!history || history.length === 0) {
    return (
      <div className="text-xs text-gray-600 italic text-center py-4">
        Sin movimientos aún
      </div>
    );
  }

  // Pair moves into rows
  const rows = [];
  for (let i = 0; i < history.length; i += 2) {
    rows.push({ num: history[i].move_number, white: history[i], black: history[i + 1] });
  }

  return (
    <div className="overflow-y-auto max-h-64 pr-1">
      <table className="w-full text-sm font-mono">
        <tbody>
          {rows.map(({ num, white, black }) => (
            <tr key={num} className="border-b border-dark-700">
              <td className="py-1 pr-2 text-gray-600 text-xs w-6">{num}.</td>
              <td className="py-1 pr-3 text-gray-200 font-semibold">{white?.san}</td>
              <td className="py-1 text-gray-400">{black?.san ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div ref={endRef} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main game component
// ---------------------------------------------------------------------------
export default function ChessGame() {
  const [gameState, setGameState] = useState(null);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalDests, setLegalDests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [moveLoading, setMoveLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showBestMove, setShowBestMove] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [moveInput, setMoveInput] = useState("");

  // ---------------------------------------------------------------------------
  // API calls
  // ---------------------------------------------------------------------------
  const createGame = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelectedSquare(null);
    setLegalDests([]);
    try {
      const res = await fetch(`${API}/api/chess/game`, { method: "POST" });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setGameState(data);
      // Persist game id
      localStorage.setItem("chess_game_id", data.game_id);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadGame = useCallback(async (id) => {
    try {
      const res = await fetch(`${API}/api/chess/game/${id}`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }, []);

  const fetchLegalDests = useCallback(async (gameId, square) => {
    try {
      const res = await fetch(`${API}/api/chess/game/${gameId}/legal-moves?from_square=${square}`);
      if (!res.ok) return [];
      const data = await res.json();
      return data.destinations || [];
    } catch {
      return [];
    }
  }, []);

  const sendMove = useCallback(async (gameId, move) => {
    setMoveLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/chess/game/${gameId}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ move }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Invalid move");
      setGameState(data);
      setSelectedSquare(null);
      setLegalDests([]);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setMoveLoading(false);
    }
  }, []);

  const undoMove = useCallback(async () => {
    if (!gameState) return;
    setMoveLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/chess/game/${gameState.game_id}/undo`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Cannot undo");
      setGameState(data);
      setSelectedSquare(null);
      setLegalDests([]);
    } catch (e) {
      setError(e.message);
    } finally {
      setMoveLoading(false);
    }
  }, [gameState]);

  // ---------------------------------------------------------------------------
  // Initialise: restore from localStorage or create new game
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const savedId = localStorage.getItem("chess_game_id");
    if (savedId) {
      loadGame(savedId).then((data) => {
        if (data) {
          setGameState(data);
        } else {
          createGame();
        }
      });
    } else {
      createGame();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Board click handler
  // ---------------------------------------------------------------------------
  const handleSquareClick = useCallback(
    async (sq) => {
      if (!gameState || gameState.is_game_over || moveLoading) return;

      const fen = gameState.fen;
      const turn = gameState.turn; // "white" | "black"

      // Determine what piece (if any) sits on clicked square
      const fenBoard = fen.split(" ")[0];
      const ranks = fenBoard.split("/");
      const fileIdx = sq.charCodeAt(0) - "a".charCodeAt(0);
      const rankIdx = 8 - parseInt(sq[1], 10);
      let piece = null;
      let col = 0;
      for (const ch of ranks[rankIdx]) {
        if (ch >= "1" && ch <= "8") {
          col += parseInt(ch, 10);
        } else {
          if (col === fileIdx) { piece = ch; break; }
          col++;
        }
      }
      const isCurrentTurnPiece =
        piece &&
        (turn === "white" ? piece === piece.toUpperCase() : piece === piece.toLowerCase());

      if (selectedSquare === null) {
        // No piece selected yet
        if (isCurrentTurnPiece) {
          setSelectedSquare(sq);
          const dests = await fetchLegalDests(gameState.game_id, sq);
          setLegalDests(dests);
        }
      } else {
        // A piece is already selected
        if (sq === selectedSquare) {
          // Deselect
          setSelectedSquare(null);
          setLegalDests([]);
        } else if (legalDests.includes(sq)) {
          // Make the move
          await sendMove(gameState.game_id, `${selectedSquare}${sq}`);
        } else if (isCurrentTurnPiece) {
          // Switch selection to another piece of the same colour
          setSelectedSquare(sq);
          const dests = await fetchLegalDests(gameState.game_id, sq);
          setLegalDests(dests);
        } else {
          // Deselect
          setSelectedSquare(null);
          setLegalDests([]);
        }
      }
    },
    [gameState, selectedSquare, legalDests, moveLoading, fetchLegalDests, sendMove]
  );

  // ---------------------------------------------------------------------------
  // Text move input handler
  // ---------------------------------------------------------------------------
  const handleMoveInput = useCallback(
    async (e) => {
      e.preventDefault();
      if (!gameState || !moveInput.trim()) return;
      const ok = await sendMove(gameState.game_id, moveInput.trim());
      if (ok) setMoveInput("");
    },
    [gameState, moveInput, sendMove]
  );

  // ---------------------------------------------------------------------------
  // Derived state
  // ---------------------------------------------------------------------------
  const analysis = gameState?.analysis ?? null;
  const lastMove = getLastMove(gameState?.move_history);
  const bestMoveFrom = analysis?.best_move_uci?.slice(0, 2) ?? null;
  const bestMoveTo = analysis?.best_move_uci?.slice(2, 4) ?? null;

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Creando partida...</p>
        </div>
      </div>
    );
  }

  if (!gameState) return null;

  const turn = gameState.turn;
  const turnLabel = turn === "white" ? "Turno: Blancas" : "Turno: Negras";

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {/* Turn indicator */}
          <div
            className="w-4 h-4 rounded-full border border-gray-600"
            style={{ backgroundColor: turn === "white" ? "#f0f0f0" : "#111" }}
          />
          <span className="text-sm text-gray-300 font-medium">{turnLabel}</span>
          {moveLoading && (
            <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin ml-1" />
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFlipped((f) => !f)}
            title="Rotar tablero"
            className="p-2 rounded-lg bg-dark-700 border border-dark-600 hover:border-gray-400 text-gray-400 hover:text-gray-200 transition-all"
          >
            <RotateCcw size={15} />
          </button>
          <button
            onClick={undoMove}
            disabled={!gameState.move_history.length || moveLoading}
            title="Deshacer jugada"
            className="p-2 rounded-lg bg-dark-700 border border-dark-600 hover:border-gray-400 text-gray-400 hover:text-gray-200 transition-all disabled:opacity-30"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => setShowBestMove((v) => !v)}
            title="Mostrar/ocultar mejor jugada"
            className={`p-2 rounded-lg border transition-all ${
              showBestMove
                ? "bg-blue-700/30 border-blue-500 text-blue-300"
                : "bg-dark-700 border-dark-600 text-gray-400 hover:text-gray-200 hover:border-gray-400"
            }`}
          >
            <Lightbulb size={15} />
          </button>
          <button
            onClick={createGame}
            title="Nueva partida"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 hover:border-blue-500 text-gray-300 hover:text-white text-xs font-semibold transition-all"
          >
            <RefreshCw size={13} />
            Nueva partida
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg bg-red-900/30 border border-red-700 px-4 py-2 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Board + eval bar + analysis */}
      <div className="flex gap-4 items-start">
        {/* Eval bar */}
        <div className="flex-none" style={{ alignSelf: "stretch" }}>
          <EvalBar
            winPctWhite={analysis?.win_probability_white}
            evaluation={analysis?.evaluation}
            mateIn={analysis?.mate_in}
          />
        </div>

        {/* Board */}
        <div className="flex-none w-full max-w-[480px]">
          <ChessBoard
            fen={gameState.fen}
            selectedSquare={selectedSquare}
            legalDests={legalDests}
            bestMoveFrom={bestMoveFrom}
            bestMoveTo={bestMoveTo}
            lastMoveFrom={lastMove.from}
            lastMoveTo={lastMove.to}
            kingInCheck={gameState.is_check ? gameState.king_square : null}
            showBestMove={showBestMove}
            onSquareClick={handleSquareClick}
            flipped={flipped}
          />

          {/* Text move input */}
          {!gameState.is_game_over && (
            <form onSubmit={handleMoveInput} className="mt-3 flex gap-2">
              <input
                type="text"
                value={moveInput}
                onChange={(e) => setMoveInput(e.target.value)}
                placeholder="Escribe jugada (ej: e4, Nf3, O-O)"
                className="flex-1 bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm font-mono text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={moveLoading || !moveInput.trim()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-all disabled:opacity-40"
              >
                Jugar
              </button>
            </form>
          )}
        </div>

        {/* Analysis + history */}
        <div className="flex-1 min-w-0 space-y-4">
          <AnalysisPanel
            analysis={analysis}
            explanation={gameState?.explanation}
            turn={turn}
            showBestMove={showBestMove}
            onToggleBestMove={() => setShowBestMove((v) => !v)}
            gameOver={gameState.is_game_over}
            result={gameState.result}
          />

          {/* Move history */}
          <div className="rounded-lg bg-dark-700 border border-dark-600 p-4">
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-3">Historial de jugadas</p>
            <MoveHistory history={gameState.move_history} />
          </div>
        </div>
      </div>
    </div>
  );
}
