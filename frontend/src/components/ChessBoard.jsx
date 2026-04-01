/**
 * ChessBoard – pure presentational component.
 * Receives board state as props, calls onSquareClick(squareName) on interaction.
 */

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
// Rank indices 0-7 map to ranks 8-1 (top to bottom for white view)
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1];

const PIECE_UNICODE = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};

/** Parse FEN position string into an 8×8 array [rankIdx][fileIdx]. */
function parseFEN(fen) {
  const position = fen.split(" ")[0];
  return position.split("/").map((row) => {
    const squares = [];
    for (const ch of row) {
      if (ch >= "1" && ch <= "8") {
        for (let i = 0; i < parseInt(ch, 10); i++) squares.push(null);
      } else {
        squares.push(ch);
      }
    }
    return squares;
  });
}

/** "e4" → { rankIdx: 4, fileIdx: 4 } */
function squareToIdx(sq) {
  return {
    fileIdx: FILES.indexOf(sq[0]),
    rankIdx: RANKS.indexOf(parseInt(sq[1], 10)),
  };
}

export default function ChessBoard({
  fen,
  selectedSquare,   // string | null  – currently selected square
  legalDests,       // string[]       – legal destinations for selected piece
  bestMoveFrom,     // string | null
  bestMoveTo,       // string | null
  lastMoveFrom,     // string | null
  lastMoveTo,       // string | null
  kingInCheck,      // string | null  – king square when in check
  showBestMove,     // boolean
  onSquareClick,    // (sq: string) => void
  flipped,          // boolean – true = board from black's perspective
}) {
  const board = parseFEN(fen);

  const rankOrder = flipped ? [...RANKS].reverse() : RANKS;
  const fileOrder = flipped ? [...FILES].reverse() : FILES;

  return (
    <div className="select-none">
      {rankOrder.map((rank, ri) => (
        <div key={rank} className="flex">
          {/* Rank label */}
          <div className="w-5 flex items-center justify-center text-xs text-gray-500 font-mono">
            {rank}
          </div>

          {fileOrder.map((file, fi) => {
            const sq = `${file}${rank}`;
            const { rankIdx, fileIdx } = squareToIdx(sq);
            const piece = board[rankIdx]?.[fileIdx] ?? null;

            const isLight = (rankIdx + fileIdx) % 2 === 1;
            const isSelected = sq === selectedSquare;
            const isLegalDest = legalDests?.includes(sq);
            const isBestFrom = showBestMove && sq === bestMoveFrom;
            const isBestTo = showBestMove && sq === bestMoveTo;
            const isLastFrom = sq === lastMoveFrom;
            const isLastTo = sq === lastMoveTo;
            const isCheck = sq === kingInCheck;

            // Determine background
            let bg = isLight ? "#f0d9b5" : "#b58863";
            if (isLastFrom || isLastTo) bg = isLight ? "#cdd16e" : "#aaa23a";
            if (isBestFrom || isBestTo) bg = isLight ? "#84c9e8" : "#5ab0d4";
            if (isSelected) bg = isLight ? "#7fc97f" : "#5aab5a";
            if (isCheck) bg = "#e05252";

            const isWhitePiece = piece && piece === piece.toUpperCase();
            const pieceColor = isWhitePiece ? "#fff" : "#111";
            const pieceShadow = isWhitePiece
              ? "1px 1px 2px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.5)"
              : "1px 1px 2px rgba(255,255,255,0.3)";

            return (
              <div
                key={sq}
                onClick={() => onSquareClick(sq)}
                style={{
                  width: "12.5%",
                  aspectRatio: "1",
                  backgroundColor: bg,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  transition: "background-color 0.12s",
                }}
              >
                {/* Legal move dot / ring */}
                {isLegalDest && !piece && (
                  <div
                    style={{
                      width: "28%",
                      height: "28%",
                      borderRadius: "50%",
                      backgroundColor: "rgba(0,0,0,0.22)",
                      position: "absolute",
                    }}
                  />
                )}
                {isLegalDest && piece && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: "50%",
                      border: "4px solid rgba(0,0,0,0.22)",
                    }}
                  />
                )}

                {/* Best-move arrow indicator */}
                {isBestFrom && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 2,
                      border: "3px solid rgba(30,120,220,0.85)",
                      borderRadius: 3,
                      pointerEvents: "none",
                    }}
                  />
                )}
                {isBestTo && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 2,
                      border: "3px solid rgba(30,120,220,0.85)",
                      borderRadius: 3,
                      pointerEvents: "none",
                    }}
                  />
                )}

                {/* Chess piece */}
                {piece && (
                  <span
                    style={{
                      fontSize: "clamp(20px, 5vw, 44px)",
                      lineHeight: 1,
                      color: pieceColor,
                      textShadow: pieceShadow,
                      position: "relative",
                      zIndex: 1,
                      userSelect: "none",
                    }}
                  >
                    {PIECE_UNICODE[piece]}
                  </span>
                )}
              </div>
            );
          })}

          {/* Invisible spacer to align with file labels */}
          <div className="w-5" />
        </div>
      ))}

      {/* File labels */}
      <div className="flex ml-5 mr-5">
        {fileOrder.map((f) => (
          <div
            key={f}
            className="text-xs text-gray-500 font-mono text-center"
            style={{ width: "12.5%" }}
          >
            {f}
          </div>
        ))}
      </div>
    </div>
  );
}
