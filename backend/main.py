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
from typing import Optional, Dict, List, Tuple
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
# Educational explanation engine
# ---------------------------------------------------------------------------

PIECE_ES = {
    chess.PAWN: "peón", chess.KNIGHT: "caballo", chess.BISHOP: "alfil",
    chess.ROOK: "torre", chess.QUEEN: "dama", chess.KING: "rey",
}
PIECE_VAL = {
    chess.PAWN: 100, chess.KNIGHT: 320, chess.BISHOP: 330,
    chess.ROOK: 500, chess.QUEEN: 900, chess.KING: 0,
}
PIECE_PTS = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}
CENTER_CORE = {chess.E4, chess.D4, chess.E5, chess.D5}
CENTER_EXT  = {chess.C3,chess.D3,chess.E3,chess.F3,chess.C4,chess.F4,
               chess.C5,chess.F5,chess.C6,chess.D6,chess.E6,chess.F6}

def _sq(sq: int) -> str:
    return chess.square_name(sq)

def _threatens_mate(board: chess.Board) -> Optional[int]:
    """Return mate-in-N from analysis if it exists, else None."""
    if board.is_checkmate():
        return 0
    # Quick 1-ply check: does any move deliver checkmate?
    for mv in board.legal_moves:
        b2 = board.copy(); b2.push(mv)
        if b2.is_checkmate():
            return 1
    return None

def _detect_fork(board_after: chess.Board, to_sq: int, color: chess.Color) -> List[Tuple[int, chess.Piece]]:
    """Return list of (square, piece) that the piece on to_sq attacks (opponent, non-pawn)."""
    targets = []
    for sq in board_after.attacks(to_sq):
        p = board_after.piece_at(sq)
        if p and p.color != color and p.piece_type != chess.PAWN:
            targets.append((sq, p))
    return targets

def _detect_pin(board_after: chess.Board, mover_color: chess.Color, to_sq: int) -> Optional[Tuple[int, chess.Piece]]:
    """
    Check if the piece we just placed on to_sq pins an opponent piece against their king.
    Returns (pinned_sq, pinned_piece) or None.
    """
    opp = not mover_color
    for sq in range(64):
        p = board_after.piece_at(sq)
        if p and p.color == opp and p.piece_type != chess.KING:
            if board_after.is_pinned(opp, sq):
                pin_mask = board_after.pin(opp, sq)
                if to_sq in chess.SquareSet(pin_mask):
                    return sq, p
    return None

def _is_hanging(board: chess.Board, sq: int) -> bool:
    """True if the piece on sq is attacked and not defended (or attacked by lower value)."""
    p = board.piece_at(sq)
    if not p:
        return False
    attackers = board.attackers(not p.color, sq)
    defenders = board.attackers(p.color, sq)
    if not attackers:
        return False
    if not defenders:
        return True
    # Cheapest attacker < piece value
    min_att = min(PIECE_VAL.get(board.piece_at(a).piece_type, 0) for a in attackers)
    return min_att < PIECE_VAL.get(p.piece_type, 0)

def generate_explanation(board: chess.Board, move: chess.Move, analysis: dict) -> dict:
    """
    Produce an educational explanation of why `move` is the best move.
    `board` is the position BEFORE the move is played.
    Returns {"headline": str, "concepts": [{"type","label","text","icon"}]}.
    """
    concepts: List[dict] = []
    board_after = board.copy()

    piece = board.piece_at(move.from_square)
    captured = board.piece_at(move.to_square)
    # En-passant capture
    if board.is_en_passant(move):
        captured = chess.Piece(chess.PAWN, not board.turn)

    board_after.push(move)

    if piece is None:
        return {"headline": "Mejor jugada del motor", "concepts": []}

    color  = piece.color
    p_name = PIECE_ES.get(piece.piece_type, "pieza")
    from_s = _sq(move.from_square)
    to_s   = _sq(move.to_square)

    # ------------------------------------------------------------------ #
    # 1. Jaque mate
    # ------------------------------------------------------------------ #
    if board_after.is_checkmate():
        concepts.append({
            "type": "mate", "label": "¡Jaque Mate!", "icon": "👑",
            "text": (
                f"El {p_name} en {to_s} da jaque mate: el rey rival está en jaque "
                f"y no tiene ninguna casilla segura ni forma de bloquear ni capturar. "
                f"La partida termina aquí. El jaque mate es el objetivo final del ajedrez."
            ),
        })
        return {
            "headline": f"¡MATE! {p_name.capitalize()} a {to_s} es la jugada ganadora.",
            "concepts": concepts,
        }

    # ------------------------------------------------------------------ #
    # 2. Amenaza de mate inminente (mate en 1 para el siguiente turno)
    # ------------------------------------------------------------------ #
    threat = _threatens_mate(board_after)
    if threat == 1:
        concepts.append({
            "type": "mate_threat", "label": "Amenaza de Mate en 1", "icon": "⚠️",
            "text": (
                f"Después de {p_name} a {to_s}, existe la amenaza de dar jaque mate "
                f"en la próxima jugada. El rival debe responder obligatoriamente para evitarlo, "
                f"lo que limita drásticamente sus opciones."
            ),
        })

    # ------------------------------------------------------------------ #
    # 3. Jaque (sin mate)
    # ------------------------------------------------------------------ #
    if board_after.is_check() and not board_after.is_checkmate():
        king_sq = _sq(board_after.king(not color))
        concepts.append({
            "type": "check", "label": "Jaque", "icon": "✚",
            "text": (
                f"El {p_name} en {to_s} pone al rey rival en jaque (casilla {king_sq}). "
                f"El rival está obligado a salir del jaque en su próxima jugada, "
                f"lo que te permite ganar tiempo o preparar el siguiente ataque. "
                f"En ajedrez, ganar 'tempos' (turnos forzados) es una ventaja táctica fundamental."
            ),
        })

    # ------------------------------------------------------------------ #
    # 4. Captura de material
    # ------------------------------------------------------------------ #
    if captured:
        cap_name = PIECE_ES.get(captured.piece_type, "pieza")
        gain_cp = PIECE_VAL.get(captured.piece_type, 0) - PIECE_VAL.get(piece.piece_type, 0)
        cap_pts = PIECE_PTS.get(captured.piece_type, 0)
        mov_pts = PIECE_PTS.get(piece.piece_type, 0)

        if gain_cp > 0:
            concepts.append({
                "type": "material", "label": "Ganancia de Material", "icon": "💎",
                "text": (
                    f"Captura el {cap_name} rival (vale {cap_pts} {'punto' if cap_pts==1 else 'puntos'}) "
                    f"con el {p_name} (vale {mov_pts} {'punto' if mov_pts==1 else 'puntos'}), "
                    f"ganando {gain_cp/100:.1f} puntos de material. "
                    f"La tabla de valores básica en ajedrez es: "
                    f"Peón=1 · Caballo=3 · Alfil=3 · Torre=5 · Dama=9. "
                    f"La ventaja material es, en general, decisiva a largo plazo."
                ),
            })
        elif gain_cp == 0:
            concepts.append({
                "type": "exchange", "label": "Intercambio de Piezas", "icon": "🔄",
                "text": (
                    f"Intercambia el {p_name} por el {cap_name} rival — mismo valor material. "
                    f"Los intercambios pueden ser estratégicamente útiles para: simplificar la posición "
                    f"cuando tienes ventaja, eliminar piezas activas del rival, o reducir el ataque contrario."
                ),
            })
        else:
            concepts.append({
                "type": "sacrifice", "label": "Sacrificio Táctico", "icon": "🗡️",
                "text": (
                    f"Sacrifica el {p_name} (vale {mov_pts} pts) por el {cap_name} (vale {cap_pts} pts). "
                    f"Aunque implica perder material, el sacrificio puede generar una compensación táctica: "
                    f"jaque al rey, apertura de líneas, ataque imparable, o ganancia de tiempo."
                ),
            })

    # ------------------------------------------------------------------ #
    # 5. Tenedor (Fork)
    # ------------------------------------------------------------------ #
    fork_targets = _detect_fork(board_after, move.to_square, color)
    if len(fork_targets) >= 2:
        # Exclude the square we just captured (already handled)
        fork_targets = [(s, p) for s, p in fork_targets if s != move.to_square]
    if len(fork_targets) >= 2:
        t1_sq, t1_p = fork_targets[0]
        t2_sq, t2_p = fork_targets[1]
        concepts.append({
            "type": "fork", "label": "Tenedor (Fork)", "icon": "🍴",
            "text": (
                f"¡El {p_name} en {to_s} realiza un TENEDOR! "
                f"Ataca simultáneamente al {PIECE_ES[t1_p.piece_type]} en {_sq(t1_sq)} "
                f"y al {PIECE_ES[t2_p.piece_type]} en {_sq(t2_sq)}. "
                f"El rival solo puede mover una pieza, por lo que inevitablemente perderás la otra. "
                f"El tenedor es una de las tácticas más comunes y efectivas del ajedrez."
            ),
        })
    elif len(fork_targets) == 1 and not captured:
        t1_sq, t1_p = fork_targets[0]
        if _is_hanging(board_after, t1_sq):
            concepts.append({
                "type": "attack", "label": "Ataque a Pieza Desprotegida", "icon": "🎯",
                "text": (
                    f"El {p_name} en {to_s} ataca al {PIECE_ES[t1_p.piece_type]} rival en {_sq(t1_sq)}, "
                    f"que está desprotegido o mal defendido. Esto amenaza ganar material en la próxima jugada."
                ),
            })

    # ------------------------------------------------------------------ #
    # 6. Clavada (Pin)
    # ------------------------------------------------------------------ #
    if piece.piece_type in (chess.BISHOP, chess.ROOK, chess.QUEEN):
        pin_result = _detect_pin(board_after, color, move.to_square)
        if pin_result:
            pinned_sq, pinned_p = pin_result
            opp_king_sq = _sq(board_after.king(not color))
            concepts.append({
                "type": "pin", "label": "Clavada (Pin)", "icon": "📌",
                "text": (
                    f"El {p_name} en {to_s} CLAVA al {PIECE_ES[pinned_p.piece_type]} rival en {_sq(pinned_sq)}: "
                    f"la pieza clavada no puede moverse sin exponer al rey en {opp_king_sq}. "
                    f"Una clavada absoluta (la pieza no puede moverse en absoluto) es especialmente poderosa "
                    f"porque la pieza clavada queda prácticamente inactiva."
                ),
            })

    # ------------------------------------------------------------------ #
    # 7. Ataque descubierto
    # ------------------------------------------------------------------ #
    if piece.piece_type not in (chess.QUEEN, chess.KING):
        # Check if moving this piece reveals an attack from one of our other pieces
        for our_sq in range(64):
            our_p = board_after.piece_at(our_sq)
            if not our_p or our_p.color != color or our_sq == move.to_square:
                continue
            if our_p.piece_type not in (chess.BISHOP, chess.ROOK, chess.QUEEN):
                continue
            # Was this piece's attack blocked before the move?
            opp_king_sq_int = board_after.king(not color)
            if opp_king_sq_int is None:
                continue
            attacked_before = board.attacks(our_sq)
            attacked_after  = board_after.attacks(our_sq)
            new_attacks = chess.SquareSet(attacked_after) - chess.SquareSet(attacked_before)
            if opp_king_sq_int in new_attacks:
                concepts.append({
                    "type": "discovered", "label": "Ataque Descubierto", "icon": "💥",
                    "text": (
                        f"Al mover el {p_name} de {from_s}, se descubre el ataque de "
                        f"la {PIECE_ES[our_p.piece_type]} en {_sq(our_sq)} contra el rey rival. "
                        f"El ataque descubierto es muy difícil de defender porque el rival debe "
                        f"responder al jaque mientras la pieza que se mueve puede amenazar otra cosa simultáneamente."
                    ),
                })
                break
            # New attacks on high-value targets
            for na_sq in new_attacks:
                na_p = board_after.piece_at(na_sq)
                if na_p and na_p.color != color and na_p.piece_type in (chess.QUEEN, chess.ROOK):
                    concepts.append({
                        "type": "discovered", "label": "Ataque Descubierto", "icon": "💥",
                        "text": (
                            f"Al mover el {p_name} de {from_s}, la {PIECE_ES[our_p.piece_type]} en {_sq(our_sq)} "
                            f"descubre un ataque contra {PIECE_ES[na_p.piece_type]} rival en {_sq(na_sq)}. "
                            f"El ataque descubierto sorprende al rival con dos amenazas a la vez."
                        ),
                    })
                    break

    # ------------------------------------------------------------------ #
    # 8. Enroque
    # ------------------------------------------------------------------ #
    if piece.piece_type == chess.KING and abs(move.from_square - move.to_square) == 2:
        side = "corto" if move.to_square > move.from_square else "largo"
        concepts.append({
            "type": "castling", "label": f"Enroque {side.capitalize()}", "icon": "🏰",
            "text": (
                f"Enroque {side}: el rey se pone a salvo detrás de los peones y la torre "
                f"se activa al mismo tiempo. El enroque es FUNDAMENTAL en ajedrez: un rey sin enrocar "
                f"es vulnerable a los ataques. Principio: 'Enroca pronto, conecta tus torres'."
            ),
        })

    # ------------------------------------------------------------------ #
    # 9. Desarrollo de pieza (apertura)
    # ------------------------------------------------------------------ #
    if board.fullmove_number <= 12 and piece.piece_type in (chess.KNIGHT, chess.BISHOP):
        start_squares = {
            chess.WHITE: {chess.KNIGHT: {chess.B1, chess.G1}, chess.BISHOP: {chess.C1, chess.F1}},
            chess.BLACK: {chess.KNIGHT: {chess.B8, chess.G8}, chess.BISHOP: {chess.C8, chess.F8}},
        }
        if move.from_square in start_squares.get(color, {}).get(piece.piece_type, set()):
            center_ctrl = sum(1 for sq in board_after.attacks(move.to_square) if sq in CENTER_CORE)
            extra = f" Desde {to_s} controla {center_ctrl} casilla{'s' if center_ctrl!=1 else ''} central{'es' if center_ctrl!=1 else ''}." if center_ctrl else ""
            concepts.append({
                "type": "development", "label": "Desarrollo de Pieza", "icon": "🚀",
                "text": (
                    f"Desarrolla el {p_name} a {to_s}, una casilla activa.{extra} "
                    f"En la apertura, los tres principios fundamentales son: "
                    f"1) Desarrollar piezas rápido, 2) Controlar el centro, 3) Enrocar. "
                    f"Una pieza no desarrollada es una pieza que no ayuda a tu juego."
                ),
            })

    # ------------------------------------------------------------------ #
    # 10. Control del centro
    # ------------------------------------------------------------------ #
    if piece.piece_type == chess.PAWN and move.to_square in CENTER_CORE:
        concepts.append({
            "type": "center", "label": "Ocupar el Centro", "icon": "⬛",
            "text": (
                f"El peón ocupa {to_s}, una casilla central clave. "
                f"Controlar el centro con peones da a tus piezas más espacio y movilidad, "
                f"y dificulta la coordinación rival. Las aperturas más sólidas (e4, d4) "
                f"empiezan precisamente controlando el centro."
            ),
        })
    elif piece.piece_type not in (chess.PAWN, chess.KING) and not captured:
        ctrl_after  = sum(1 for sq in board_after.attacks(move.to_square) if sq in CENTER_CORE)
        ctrl_before = sum(1 for sq in board.attacks(move.from_square) if sq in CENTER_CORE)
        if ctrl_after > ctrl_before and ctrl_after >= 2:
            concepts.append({
                "type": "center", "label": "Control Indirecto del Centro", "icon": "⬛",
                "text": (
                    f"El {p_name} en {to_s} ejerce presión sobre el centro, "
                    f"controlando {ctrl_after} casillas centrales clave (d4/d5/e4/e5). "
                    f"Dominar el centro desde la distancia es la base del juego posicional moderno."
                ),
            })

    # ------------------------------------------------------------------ #
    # 11. Torre en columna abierta o semiabierta
    # ------------------------------------------------------------------ #
    if piece.piece_type == chess.ROOK:
        file_idx = chess.square_file(move.to_square)
        own_pawns_on_file  = [sq for sq in board_after.pieces(chess.PAWN, color)      if chess.square_file(sq) == file_idx]
        opp_pawns_on_file  = [sq for sq in board_after.pieces(chess.PAWN, not color)  if chess.square_file(sq) == file_idx]
        file_letter = chess.FILE_NAMES[file_idx]
        if not own_pawns_on_file and not opp_pawns_on_file:
            concepts.append({
                "type": "open_file", "label": "Torre en Columna Abierta", "icon": "🗼",
                "text": (
                    f"La torre se ubica en la columna {file_letter.upper()}, que está completamente abierta "
                    f"(sin peones de ningún bando). Una torre en columna abierta es extremadamente activa: "
                    f"puede penetrar en la 7.ª u 8.ª fila y amenazar piezas o el rey rival."
                ),
            })
        elif not own_pawns_on_file:
            concepts.append({
                "type": "semi_open", "label": "Torre en Columna Semiabierta", "icon": "🗼",
                "text": (
                    f"La torre ocupa la columna {file_letter.upper()}, semiabierta (sin peones propios). "
                    f"Ejerce presión sobre el peón rival en esa columna y tiene buena actividad."
                ),
            })

    # ------------------------------------------------------------------ #
    # 12. Peón pasado / coronación
    # ------------------------------------------------------------------ #
    if piece.piece_type == chess.PAWN:
        if move.promotion:
            promo_name = PIECE_ES.get(move.promotion, "dama")
            concepts.append({
                "type": "promotion", "label": "¡Coronación!", "icon": "👸",
                "text": (
                    f"El peón corona en {to_s} y se convierte en {promo_name}. "
                    f"La coronación a dama (9 puntos) es casi siempre decisiva: "
                    f"supone pasar de la pieza más débil a la más poderosa del tablero."
                ),
            })
        else:
            rank = chess.square_rank(move.to_square)
            file_idx = chess.square_file(move.to_square)
            promo_rank = 7 if color == chess.WHITE else 0
            dist = abs(promo_rank - rank)
            # Is it a passed pawn?
            is_passed = True
            for opp_sq in board_after.pieces(chess.PAWN, not color):
                opp_file = chess.square_file(opp_sq)
                opp_rank = chess.square_rank(opp_sq)
                if abs(opp_file - file_idx) <= 1:
                    if (color == chess.WHITE and opp_rank > rank) or \
                       (color == chess.BLACK and opp_rank < rank):
                        is_passed = False
                        break
            if is_passed and dist <= 3:
                concepts.append({
                    "type": "passed_pawn", "label": "Peón Pasado", "icon": "♟",
                    "text": (
                        f"Avanza el peón pasado (sin peones rivales que lo bloqueen) a {to_s}, "
                        f"a solo {dist} paso{'s' if dist!=1 else ''} de coronar como dama. "
                        f"Un peón pasado avanzado es una de las ventajas más poderosas en finales: "
                        f"obliga al rival a gastar recursos para detenerlo."
                    ),
                })

    # ------------------------------------------------------------------ #
    # 13. Mejora general si no se detectaron patrones tácticos concretos
    # ------------------------------------------------------------------ #
    tactical_types = {"mate","mate_threat","check","material","fork","attack","sacrifice","pin","discovered"}
    has_tactic = any(c["type"] in tactical_types for c in concepts)
    if not has_tactic and not concepts:
        eval_str = ""
        ev = analysis.get("evaluation")
        if ev is not None:
            eval_str = f" El motor evalúa la posición como {'+' if ev >= 0 else ''}{ev/100:.2f} peones."
        concepts.append({
            "type": "positional", "label": "Mejora Posicional", "icon": "📐",
            "text": (
                f"El {p_name} a {to_s} mejora la actividad y coordinación de las piezas. "
                f"El ajedrez posicional consiste en ir mejorando la posición de cada pieza "
                f"hasta tener una estructura superior que permita un ataque decisivo.{eval_str}"
            ),
        })

    # ------------------------------------------------------------------ #
    # Headline
    # ------------------------------------------------------------------ #
    if concepts:
        labels = " + ".join(c["label"] for c in concepts[:2])
        headline = f"{p_name.capitalize()} {from_s}→{to_s}: {labels}"
    else:
        headline = f"{p_name.capitalize()} {from_s}→{to_s}"

    return {"headline": headline, "concepts": concepts}


# ---------------------------------------------------------------------------
# Game state helpers
# ---------------------------------------------------------------------------

def _game_response(game_id: str) -> dict:
    game = games[game_id]
    board: chess.Board = game["board"]
    analysis = analyze_position(board)

    # Educational explanation for the best move
    explanation = None
    bm_uci = analysis.get("best_move_uci")
    if bm_uci and not board.is_game_over():
        try:
            bm = chess.Move.from_uci(bm_uci)
            explanation = generate_explanation(board, bm, analysis)
        except Exception:
            explanation = None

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
        "explanation": explanation,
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
