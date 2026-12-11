import { PieceSvg } from '../ui/Piece';
import { settings } from '../store';
import { K, R, B, G, S, N, L, P, D, H, PS, PN, PL, PP } from '../shogi/position';
import { PIECE_KANJI, PIECE_NAME } from '../shogi/notation';

const ROWS: { t: number; promo: number | null; reading: string; moves: string; promoMoves?: string; chess: string }[] = [
  { t: K, promo: null, reading: 'gyoku / ō', moves: 'One step in any direction.', chess: 'Same as the chess king. Sente\'s is 玉, gote\'s is 王.' },
  { t: R, promo: D, reading: 'hisha', moves: 'Any distance straight.', promoMoves: 'Dragon: rook + one step diagonally.', chess: 'Chess rook.' },
  { t: B, promo: H, reading: 'kaku', moves: 'Any distance diagonally.', promoMoves: 'Horse: bishop + one step straight.', chess: 'Chess bishop.' },
  { t: G, promo: null, reading: 'kin', moves: 'One step: straight in any direction, or diagonally forward.', chess: 'No equivalent. The key defender.' },
  { t: S, promo: PS, reading: 'gin', moves: 'One step: diagonally in any direction, or straight forward.', promoMoves: 'Moves like a gold.', chess: 'No equivalent. The key attacker.' },
  { t: N, promo: PN, reading: 'keima', moves: 'Jumps two forward and one sideways. Forward only!', promoMoves: 'Moves like a gold.', chess: 'A knight that can only jump forward.' },
  { t: L, promo: PL, reading: 'kyōsha', moves: 'Any distance straight forward.', promoMoves: 'Moves like a gold.', chess: 'A rook that only goes forward.' },
  { t: P, promo: PP, reading: 'fu', moves: 'One step forward. Captures the same way.', promoMoves: 'Tokin: moves like a gold.', chess: 'Unlike chess, captures straight ahead.' },
];

const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function Guide() {
  const st = settings.use();
  const style = st.pieceStyle;
  return (
    <div className="page narrow guide">
      <a className="muted small" href="#/learn">← The Path</a>
      <h1>Shogi cheat sheet</h1>
      <p className="muted">Everything on one page: pieces, promotion, the special rules, and how to read game records.</p>

      <div className="card">
        <h2>Pieces</h2>
        <table className="guide-table">
          <thead><tr><th>Piece</th><th>Name</th><th>Moves</th><th>Promoted</th></tr></thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.t}>
                <td><PieceSvg type={r.t} gote={false} style={style} size={44} /></td>
                <td><b>{PIECE_NAME[r.t]}</b> <span className="jp">{PIECE_KANJI[r.t]}</span><br /><small className="muted">{r.reading}</small></td>
                <td>{r.moves}<br /><small className="muted">{r.chess}</small></td>
                <td>{r.promo ? <div className="promo-cell"><PieceSvg type={r.promo} gote={false} style={style} size={40} /><small>{r.promoMoves}</small></div> : <small className="muted">Never promotes</small>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>The rules that are different from chess</h2>
        <ul className="guide-list">
          <li><b>Drops.</b> Captured pieces join <i>your</i> side. Instead of moving, you may drop one onto any empty square. Dropped pieces always land unpromoted.</li>
          <li><b>Promotion zone</b> is the last three ranks. A piece may promote when it moves into, out of, or within the zone. Promotion is optional, unless the piece could never move again (pawn or lance on the last rank, knight on the last two).</li>
          <li><b>Nifu (two pawns).</b> You may not have two unpromoted pawns on the same file.</li>
          <li><b>Uchifuzume.</b> You may not give checkmate by <i>dropping</i> a pawn. Mating with a pawn that moves is fine.</li>
          <li><b>No stalemate trouble.</b> Having no legal move is a loss. In practice this almost never happens.</li>
          <li><b>Sennichite (repetition).</b> The same position four times is a draw, unless one side was giving check every move: then that side loses.</li>
          <li><b>Impasse (jishōgi).</b> If both kings march into enemy territory and can't be mated, the game is decided by counting pieces (rook/bishop 5 points, others 1). Rare in amateur games.</li>
          <li><b>Sente moves first</b> (the black side, ☗). In handicap games the stronger player (gote, ☖) moves first.</li>
        </ul>
      </div>

      <div className="card">
        <h2>Reading notation</h2>
        <p>Squares are a <b>file number</b> (1–9, right to left from sente's view) and a <b>rank</b> (a–i in Western notation, 一–九 in Japanese, top to bottom).</p>
        <div className="notation-grid">
          <div>
            <h3>Western (Hodges)</h3>
            <p><code>P-7f</code> pawn moves to 7f<br /><code>Bx2b+</code> bishop captures on 2b and promotes<br /><code>S-4h=</code> silver moves, declining promotion<br /><code>G*5b</code> gold is dropped on 5b<br /><code>S7g-6f</code> origin added when two silvers could go there</p>
          </div>
          <div>
            <h3>Japanese (KIF)</h3>
            <p><code>▲７六歩</code> sente pawn to 7-6<br /><code>△同　銀</code> silver recaptures on the same square<br /><code>▲２二角成</code> bishop to 2-2, promotes<br /><code>△５二金打</code> gold dropped (打) on 5-2<br /><code>不成</code> declined promotion</p>
          </div>
        </div>
        <p className="muted small">Ranks: {NUMS.map((n, i) => <span key={i} className="rank-pair">{String.fromCharCode(97 + i)} = {i + 1} = {n}</span>)}</p>
      </div>

      <div className="card">
        <h2>Beginner proverbs</h2>
        <ul className="guide-list">
          <li><b>"Bad shape is bad shape."</b> Keep golds next to the king and pieces protecting each other.</li>
          <li><b>"Attack with four, defend with three."</b> An attack needs about four pieces; a castle about three.</li>
          <li><b>"Pawns in hand are never wasted."</b> Trade pawns when you can: each one is a drop for later.</li>
          <li><b>"The king is safe in a castle, not in the centre."</b> Castle before you fight.</li>
          <li><b>"Attack the king's head with a gold drop."</b> Many mates are a gold dropped right in front of the king.</li>
        </ul>
      </div>
    </div>
  );
}
