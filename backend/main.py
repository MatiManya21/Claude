from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import chess
import chess.engine
import uuid
import os
import math
import shutil
from typing import Optional, Dict
from pydantic import BaseModel

app = FastAPI(title="Chess Move Analyzer API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory game storage
games: Dict[str, Dict] = {}

# Locate Stockfish binary
STOCKFISH_PATH = shutil.which("stockfish")
if STOCKFISH_PATH is None:
    for _p in ["/usr/bin/stockfish", "/usr/local/bin/stockfish", "/opt/homebrew/bin/stockfish"]:
        if os.path.exists(_p):
            STOCKFISH_PATH = _p
            break


# ---------------------------------------------------------------------------
# Evaluation helpers
# ---------------------------------------------------------------------------

def cp_to_win_prob(cp: float) -> float:
    """Convert centipawn score to white win probability [0, 1]."""
    return 1.0 / (1.0 + math.exp(-cp / 400.0 * math.log(10.0)))


def material_score(board: chess.Board) -> int:
    """Basic material count in centipawns (positive = white ahead)."""
    VALUES = {
        chess.PAWN: 100, chess.KNIGHT: 320, chess.BISHOP: 330,
        chess.ROOK: 500, chess.QUEEN: 900, chess.KING: 0,
    }
    score = 0
    for pt, val in VALUES.items():
        score += len(board.pieces(pt, chess.WHITE)) * val
        score -= len(board.pieces(pt, chess.BLACK)) * val
    return score


def _best_move_by_material(board: chess.Board) -> Optional[chess.Move]:
    """1-ply material search fallback when Stockfish is unavailable."""
    best_move = None
    best_score = float("-inf") if board.turn == chess.WHITE else float("inf")
    for move in board.legal_moves:
        board.push(move)
        score = material_score(board)
        board.pop()
        if board.turn == chess.WHITE and score > best_score:
            best_score, best_move = score, move
        elif board.turn == chess.BLACK and score < best_score:
            best_score, best_move = score, move
    return best_move


def analyze_position(board: chess.Board, time_limit: float = 0.15) -> dict:
    """Return analysis dict. Uses Stockfish if available, else material eval."""
    if board.is_game_over():
        result = board.result()
        if result == "1-0":
            wp = 100.0
        elif result == "0-1":
            wp = 0.0
        else:
            wp = 50.0
        return {
            "best_move_uci": None, "best_move_san": None,
            "evaluation": 0, "mate_in": None,
            "win_probability_white": wp,
            "win_probability_black": round(100.0 - wp, 1),
            "candidates": [], "engine": "game_over",
        }

    if STOCKFISH_PATH:
        try:
            with chess.engine.SimpleEngine.popen_uci(STOCKFISH_PATH) as engine:
                result = engine.analyse(
                    board,
                    chess.engine.Limit(time=time_limit),
                    multipv=3,
                )
                items = result if isinstance(result, list) else [result]
                main = items[0]

                score_obj = main["score"].white()
                pv = main.get("pv", [])
                best_move = pv[0] if pv else None

                if score_obj.is_mate():
                    mate_in = score_obj.mate()
                    cp = 10000 if mate_in > 0 else -10000
                else:
                    mate_in = None
                    cp = score_obj.score(mate_score=10000)

                candidates = []
                for item in items:
                    mv_list = item.get("pv", [])
                    if mv_list:
                        mv = mv_list[0]
                        s = item["score"].white()
                        cv = (10000 if s.mate() and s.mate() > 0 else -10000) if s.is_mate() else s.score(mate_score=10000)
                        candidates.append({
                            "move": mv.uci(),
                            "san": board.san(mv),
                            "evaluation": cv,
                        })

                wp = cp_to_win_prob(cp)
                return {
                    "best_move_uci": best_move.uci() if best_move else None,
                    "best_move_san": board.san(best_move) if best_move else None,
                    "evaluation": cp,
                    "mate_in": mate_in,
                    "win_probability_white": round(wp * 100, 1),
                    "win_probability_black": round((1 - wp) * 100, 1),
                    "candidates": candidates,
                    "engine": "stockfish",
                }
        except Exception:
            pass  # fall through to basic eval

    # --- Fallback ---
    cp = material_score(board)
    best_move = _best_move_by_material(board)
    wp = cp_to_win_prob(cp)
    return {
        "best_move_uci": best_move.uci() if best_move else None,
        "best_move_san": board.san(best_move) if best_move else None,
        "evaluation": cp,
        "mate_in": None,
        "win_probability_white": round(wp * 100, 1),
        "win_probability_black": round((1 - wp) * 100, 1),
        "candidates": [],
        "engine": "material",
    }


# ---------------------------------------------------------------------------
# Game state helpers
# ---------------------------------------------------------------------------

def _game_response(game_id: str) -> dict:
    game = games[game_id]
    board: chess.Board = game["board"]
    analysis = analyze_position(board)

    # King square for check highlight
    king_sq = None
    if board.is_check():
        king_sq = chess.square_name(board.king(board.turn))

    return {
        "game_id": game_id,
        "fen": board.fen(),
        "turn": "white" if board.turn == chess.WHITE else "black",
        "fullmove_number": board.fullmove_number,
        "move_history": game["move_history"],
        "is_check": board.is_check(),
        "is_checkmate": board.is_checkmate(),
        "is_stalemate": board.is_stalemate(),
        "is_insufficient_material": board.is_insufficient_material(),
        "is_game_over": board.is_game_over(),
        "result": board.result() if board.is_game_over() else None,
        "king_square": king_sq,
        "analysis": analysis,
    }


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

class MoveRequest(BaseModel):
    move: str  # UCI (e.g. "e2e4") or SAN (e.g. "e4", "Nf3", "O-O")


@app.post("/api/chess/game")
def new_game():
    game_id = str(uuid.uuid4())
    games[game_id] = {"board": chess.Board(), "move_history": []}
    return _game_response(game_id)


@app.get("/api/chess/game/{game_id}")
def get_game(game_id: str):
    if game_id not in games:
        raise HTTPException(status_code=404, detail="Game not found")
    return _game_response(game_id)


@app.post("/api/chess/game/{game_id}/move")
def make_move(game_id: str, request: MoveRequest):
    if game_id not in games:
        raise HTTPException(status_code=404, detail="Game not found")

    game = games[game_id]
    board: chess.Board = game["board"]

    if board.is_game_over():
        raise HTTPException(status_code=400, detail="Game is already over")

    move_str = request.move.strip()
    move: Optional[chess.Move] = None

    # Try UCI first
    try:
        candidate = chess.Move.from_uci(move_str)
        # Handle pawn promotion: default to queen if not specified
        piece = board.piece_at(candidate.from_square)
        if (
            piece
            and piece.piece_type == chess.PAWN
            and chess.square_rank(candidate.to_square) in (0, 7)
            and candidate.promotion is None
        ):
            candidate = chess.Move(candidate.from_square, candidate.to_square, promotion=chess.QUEEN)
        if candidate in board.legal_moves:
            move = candidate
    except Exception:
        pass

    # Try SAN
    if move is None:
        try:
            move = board.parse_san(move_str)
        except Exception:
            pass

    if move is None:
        raise HTTPException(status_code=400, detail=f"Illegal or invalid move: {move_str}")

    san = board.san(move)
    color = "white" if board.turn == chess.WHITE else "black"
    move_number = board.fullmove_number

    board.push(move)

    game["move_history"].append({
        "move_number": move_number,
        "color": color,
        "uci": move.uci(),
        "san": san,
    })

    return _game_response(game_id)


@app.post("/api/chess/game/{game_id}/undo")
def undo_move(game_id: str):
    if game_id not in games:
        raise HTTPException(status_code=404, detail="Game not found")

    game = games[game_id]
    board: chess.Board = game["board"]

    if not board.move_stack:
        raise HTTPException(status_code=400, detail="No moves to undo")

    board.pop()
    if game["move_history"]:
        game["move_history"].pop()

    return _game_response(game_id)


@app.get("/api/chess/game/{game_id}/legal-moves")
def legal_moves(game_id: str, from_square: Optional[str] = None):
    if game_id not in games:
        raise HTTPException(status_code=404, detail="Game not found")

    board: chess.Board = games[game_id]["board"]

    if from_square:
        try:
            sq = chess.parse_square(from_square)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid square name")

        destinations = list({
            chess.square_name(m.to_square)
            for m in board.legal_moves
            if m.from_square == sq
        })
        return {"from": from_square, "destinations": destinations}

    return {"moves": [m.uci() for m in board.legal_moves]}


@app.get("/health")
def health():
    return {"status": "ok", "stockfish_available": STOCKFISH_PATH is not None}


# ---------------------------------------------------------------------------
# Serve built React frontend
# ---------------------------------------------------------------------------
_STATIC_DIR = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")

if os.path.isdir(_STATIC_DIR):
    app.mount("/assets", StaticFiles(directory=os.path.join(_STATIC_DIR, "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        index = os.path.join(_STATIC_DIR, "index.html")
        if os.path.isfile(index):
            return FileResponse(index)
        return {"error": "Frontend not built. Run: cd frontend && npm run build"}
