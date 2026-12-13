import { STARTPOS, K, R, B, G, S, N, L, P } from '../shogi/position';

/** Build an SFEN from a map of USI squares to SFEN pieces, e.g. { '5e': 'R', '3c': 'p', '2b': '+R' }. */
export function sfen(pieces: Record<string, string>, hand = '-', side: 'b' | 'w' = 'b'): string {
  const grid: string[][] = Array.from({ length: 9 }, () => Array(9).fill(''));
  for (const [sq, pc] of Object.entries(pieces)) {
    const file = +sq[0], rank = 'abcdefghi'.indexOf(sq[1]);
    grid[rank][9 - file] = pc;
  }
  const rows = grid.map((row) => {
    let s = '', e = 0;
    for (const c of row) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; }
    return s + (e ? e : '');
  });
  return `${rows.join('/')} ${side} ${hand} 1`;
}

export type Step =
  | { kind: 'info'; text: string; sfen?: string; focus?: string[] }
  | { kind: 'stars'; text: string; sfen: string; stars: string[] }
  | { kind: 'mate'; text: string; sfen: string; n?: number }
  | { kind: 'find'; text: string; sfen: string; answers: string[]; success: string; hint?: string }
  | { kind: 'quiz'; text: string; sfen?: string; focus?: string[]; options: string[]; answer: number; explain: string };

export interface LessonDef { id: string; title: string; icon: number; steps: Step[] }
export interface Chapter { id: string; title: string; blurb: string; lessons: LessonDef[] }

const ZONE = ['a', 'b', 'c'].flatMap((r) => [9, 8, 7, 6, 5, 4, 3, 2, 1].map((f) => `${f}${r}`));

export const CURRICULUM: Chapter[] = [
  {
    id: 'welcome', title: 'Welcome to Shogi', blurb: 'The board, the goal, and why shogi rules.',
    lessons: [
      {
        id: 'board', title: 'The board & the goal', icon: K,
        steps: [
          { kind: 'info', sfen: STARTPOS, text: 'Shogi is played on a 9×9 board. You are **Sente (☗)** at the bottom; you move first and your pieces point **up**. Your opponent, **Gote (☖)**, sits at the top with pieces pointing down at you.' },
          { kind: 'info', sfen: STARTPOS, text: 'Like chess, you win by **checkmating the King**. Unlike chess, **captured pieces switch sides**. Anything you capture goes into your hand, and you can drop it back onto the board later. That is why shogi never fizzles out into a boring draw.' },
          { kind: 'info', sfen: STARTPOS, text: 'Pieces are flat wedges with their name written on them. Each little **arrowhead** is one step that way; a **double chevron** (») means it can slide any distance, and the knight’s **forked arrow** show its jump (two forward, one to the side). You can switch to classic kanji or pure Western letters any time in ⚙ Settings.' },
          { kind: 'quiz', sfen: STARTPOS, text: 'Quick check: whose pieces point **down**, toward you?', options: ['Mine', "My opponent's"], answer: 1, explain: 'A piece always points toward the enemy, so the ones pointing at you belong to Gote.' },
        ],
      },
    ],
  },
  {
    id: 'pieces', title: 'Meet the Pieces', blurb: 'Eight piece types. Learn them one at a time.',
    lessons: [
      {
        id: 'king', title: 'The King 玉', icon: K,
        steps: [
          { kind: 'info', sfen: sfen({ '5e': 'K' }), text: 'The **King (玉)** moves one square in any direction. Lose it and you lose the game, so keep it safe!' },
          { kind: 'stars', sfen: sfen({ '5e': 'K' }), stars: ['4d', '3e', '4f'], text: 'Walk your King over every ★. Tap the King, then tap a highlighted square (or drag it).' },
        ],
      },
      {
        id: 'rook', title: 'The Rook 飛', icon: R,
        steps: [
          { kind: 'info', sfen: sfen({ '5e': 'R' }), text: 'The **Rook (飛, "flying chariot")** slides any number of squares up, down, left or right. It\'s your strongest piece.' },
          { kind: 'stars', sfen: sfen({ '5e': 'R' }), stars: ['1e', '1i', '9i'], text: 'Collect the stars with your Rook. Try to use as few moves as possible.' },
          { kind: 'stars', sfen: sfen({ '5h': 'R', '5d': 'p', '2d': 'p', '2g': 'p' }), stars: ['5d', '2d', '2g'], text: 'Capture all three enemy pawns. Land on a piece to capture it, just like chess.' },
        ],
      },
      {
        id: 'bishop', title: 'The Bishop 角', icon: B,
        steps: [
          { kind: 'info', sfen: sfen({ '5e': 'B' }), text: 'The **Bishop (角, "angle mover")** slides any distance diagonally. Like the chess bishop, it can only ever reach half the squares.' },
          { kind: 'stars', sfen: sfen({ '5e': 'B' }), stars: ['7g', '3g', '1e'], text: 'Collect the stars with your Bishop.' },
        ],
      },
      {
        id: 'gold', title: 'The Gold General 金', icon: G,
        steps: [
          { kind: 'info', sfen: sfen({ '5f': 'G' }), text: 'The **Gold General (金)** moves one step: forward, diagonally forward, sideways or straight back. It **cannot** move diagonally backward. Golds are your best king defenders.' },
          { kind: 'stars', sfen: sfen({ '5f': 'G' }), stars: ['6e', '6d', '5d', '5e'], text: 'Collect the stars with your Gold.' },
          { kind: 'quiz', text: 'Which way can a Gold **not** move?', options: ['Straight forward', 'Sideways', 'Diagonally backward', 'Straight back'], answer: 2, explain: 'Gold moves everywhere except the two diagonal-back squares. Remember the shape: a "heavy" front and a single step back.' },
        ],
      },
      {
        id: 'silver', title: 'The Silver General 銀', icon: S,
        steps: [
          { kind: 'info', sfen: sfen({ '5g': 'S' }), text: 'The **Silver General (銀)** moves one step forward or diagonally in any direction: five squares total. It cannot move sideways or straight back. Silvers are great attackers.' },
          { kind: 'stars', sfen: sfen({ '5g': 'S' }), stars: ['4f', '5e', '6f'], text: 'Collect the stars with your Silver.' },
          { kind: 'quiz', text: 'Silver vs. Gold: which moves can a **Silver** make that a Gold can\'t?', options: ['Sideways', 'Diagonally backward', 'Straight back', 'Jump over pieces'], answer: 1, explain: 'Silver can step diagonally backward, which the Gold can\'t. In exchange it loses sideways and straight-back moves.' },
        ],
      },
      {
        id: 'knight', title: 'The Knight 桂', icon: N,
        steps: [
          { kind: 'info', sfen: sfen({ '8i': 'N', '8h': 'P', '7h': 'P' }), text: 'The **Knight (桂)** jumps two squares forward and one to the side, **only forward**. Like a chess knight, it jumps over anything in the way.' },
          { kind: 'stars', sfen: sfen({ '8i': 'N', '8h': 'P', '7h': 'P', '9g': 'P' }), stars: ['7g', '6e'], text: 'Hop your Knight to the stars. Notice it leaps right over your pawns.' },
          { kind: 'info', text: 'Because it only moves forward, a Knight that reaches the last two ranks would be stuck, so it **must promote** there. You also can\'t drop one onto those ranks.' },
        ],
      },
      {
        id: 'lance', title: 'The Lance 香', icon: L,
        steps: [
          { kind: 'info', sfen: sfen({ '1i': 'L' }), text: 'The **Lance (香, "incense chariot")** slides any distance straight forward, and that\'s it. It never moves backward or sideways.' },
          { kind: 'stars', sfen: sfen({ '1i': 'L', '1d': 'p' }), stars: ['1d'], text: 'Fire your Lance up the file and capture the pawn.' },
        ],
      },
      {
        id: 'pawn', title: 'The Pawn 歩', icon: P,
        steps: [
          { kind: 'info', sfen: sfen({ '5g': 'P' }), text: 'The **Pawn (歩)** moves one square straight forward. Unlike chess, it also **captures straight forward**, with no diagonal captures and no double-step.' },
          { kind: 'stars', sfen: sfen({ '5g': 'P' }), stars: ['5e'], text: 'March your pawn to the star.' },
          { kind: 'stars', sfen: sfen({ '3g': 'P', '3f': 'p' }), stars: ['3f'], text: 'Capture the enemy pawn.' },
          { kind: 'quiz', text: 'How does a shogi pawn capture?', options: ['Diagonally forward, like chess', 'Straight forward, the same way it moves', 'It can\'t capture'], answer: 1, explain: 'Shogi pawns capture exactly the way they move: one step straight ahead.' },
        ],
      },
    ],
  },
  {
    id: 'promotion', title: 'Promotion', blurb: 'Reach the far side and power up.',
    lessons: [
      {
        id: 'promote', title: 'The promotion zone', icon: R,
        steps: [
          { kind: 'info', sfen: sfen({ '5e': 'R', '3g': 'S', '7g': 'P' }), focus: ZONE, text: 'The three ranks farthest from you (highlighted) are the **promotion zone**. When a piece moves **into, within, or out of** the zone, you may flip it over to promote it.' },
          { kind: 'info', text: '**Rook → Dragon (龍)**: rook + one step diagonally. **Bishop → Horse (馬)**: bishop + one step orthogonally. **Silver, Knight, Lance, Pawn → move like a Gold** (shown in red). The **Gold and King never promote**.' },
          { kind: 'find', sfen: sfen({ '5d': 'P' }), answers: ['5d5c+'], text: 'Push your pawn into the zone and promote it to a **tokin (と)**.', success: 'A tokin moves like a Gold, and if it\'s captured the opponent only gets a lowly pawn. Tokins are a shogi superpower.' },
          { kind: 'find', sfen: sfen({ '2h': 'R' }), answers: ['2h2c+', '2h2b+', '2h2a+'], text: 'Send your Rook into the zone and promote it to a **Dragon**.', success: 'A Dragon is the strongest piece on the board. Promoting your rook is often game-winning.' },
          { kind: 'stars', sfen: sfen({ '5e': '+R' }), stars: ['4d', '4a', '3b'], text: 'Your Dragon can now also step diagonally. Collect the stars!' },
          { kind: 'quiz', text: 'A pawn moves to the very last rank. What happens?', options: ['It may stay a pawn', 'It must promote, since it would have no legal moves otherwise', 'It is removed from the board'], answer: 1, explain: 'Pawns and lances must promote on the last rank, and knights on the last two ranks, because otherwise they could never move again.' },
        ],
      },
    ],
  },
  {
    id: 'drops', title: 'Captures & Drops', blurb: 'The rule that makes shogi unique.',
    lessons: [
      {
        id: 'drops', title: 'Dropping pieces', icon: G,
        steps: [
          { kind: 'info', sfen: sfen({ '5e': 'R' }, 'G'), text: 'Captured pieces go into your **hand** (shown beside the board). On your turn, instead of moving, you may **drop** a piece from your hand onto **any empty square**.' },
          { kind: 'stars', sfen: sfen({ '7g': 'P', '3g': 'P' }, 'G'), stars: ['5e'], text: 'Tap the Gold in your hand, then tap the star to drop it there.' },
          { kind: 'stars', sfen: sfen({ '5i': 'K' }, 'GS'), stars: ['4h', '6h'], text: 'Drop both pieces to build a little wall next to your King.' },
          { kind: 'find', sfen: sfen({ '5h': 'R', '5d': 'b', '1a': 'k' }), answers: ['5h5d'], text: 'Capture the enemy Bishop with your Rook.', success: 'The Bishop is now in **your** hand, ready to be dropped.' },
          { kind: 'find', sfen: sfen({ '2b': 'r', '8b': 'g', '5i': 'K' }, 'B'), answers: ['B*5e'], text: 'Drop your new Bishop on the one square where it attacks **both** the Rook and the Gold.', success: 'A double attack (a fork)! They can only save one. Drops make forks appear out of nowhere.' },
          { kind: 'info', text: 'Dropped pieces always land **unpromoted**, even inside the promotion zone. They can promote on a later move.' },
        ],
      },
      {
        id: 'droprules', title: 'The three drop rules', icon: P,
        steps: [
          { kind: 'info', text: 'Drops have three restrictions:\n\n1. **Nifu (二歩)**: you can never have two unpromoted pawns on the same file.\n2. **No dead pieces**: you can\'t drop a piece where it could never move (pawn or lance on the last rank, knight on the last two).\n3. **Uchifuzume (打ち歩詰め)**: you can\'t give checkmate by **dropping** a pawn. Checking with a dropped pawn is fine, and so is mating by moving one.' },
          { kind: 'quiz', sfen: sfen({ '5g': 'P', '5a': 'k', '5i': 'K' }, 'P'), focus: ['5e'], text: 'You have a pawn in hand. Can you drop it on the highlighted square, 5e?', options: ['Yes', 'No, that would be nifu (two pawns on the 5th file)'], answer: 1, explain: 'Your pawn on 5g is already on that file. Drop it on another file instead.' },
          { kind: 'quiz', text: 'Where can you **never** drop a knight?', options: ['On the last two ranks', 'Next to the enemy king', 'Inside the promotion zone'], answer: 0, explain: 'A knight there could never move. Dropping in the zone is fine (on the third rank), and dropping next to the king is legal too.' },
          { kind: 'quiz', sfen: '7nk/9/7G1/9/9/9/9/9/4K4 b P 1', focus: ['1b'], text: 'Dropping your pawn on 1b would checkmate the king. Is it allowed?', options: ['Yes, a checkmate is a checkmate', 'No, pawn-drop checkmate (uchifuzume) is illegal'], answer: 1, explain: 'Uchifuzume! You\'d need to mate with a different piece, or by moving a pawn that\'s already on the board.' },
        ],
      },
    ],
  },
  {
    id: 'mate', title: 'Check & Checkmate', blurb: 'Hunt the King.',
    lessons: [
      {
        id: 'check', title: 'Check', icon: K,
        steps: [
          { kind: 'info', sfen: sfen({ '5i': 'K', '5c': 'r', '1a': 'k' }), text: 'When your King is attacked, it is in **check**, and you must deal with it immediately: move the King, capture the attacker, or block (by moving **or dropping** a piece in between).' },
          { kind: 'find', sfen: sfen({ '5i': 'K', '5c': 'r', '1a': 'k', '7g': 'P', '6g': 'P', '4g': 'P', '3g': 'P' }), answers: ['*'], text: 'Your King is in check from the Rook. Get out of check!', success: 'Safe! Any legal move works here: step aside, or block.' },
          { kind: 'find', sfen: sfen({ '5i': 'K', '5h': 'g', '1a': 'k' }), answers: ['5i5h'], text: 'The enemy Gold is checking you, and nothing protects it. Deal with it in the best way.', success: 'Capture the checker with the King, and now that Gold is yours.' },
        ],
      },
      {
        id: 'mate1', title: 'Checkmate in one', icon: G,
        steps: [
          { kind: 'info', text: '**Checkmate** = the King is in check and there is no escape. In shogi, mates usually come from **drops**: you can place an attacker right next to the King.' },
          { kind: 'mate', sfen: sfen({ '5a': 'k', '5c': 'P' }, 'G'), text: 'The classic **"head gold" (頭金) mate**. Find the checkmate!' },
          { kind: 'mate', sfen: sfen({ '1a': 'k', '1b': 'p', '3b': 'S', '2h': 'R' }), text: 'Use your Rook, with help from the Silver.' },
          { kind: 'mate', sfen: sfen({ '1a': 'k', '1b': 'p', '2a': 'l', '2b': 'n' }, 'N'), text: 'The King is surrounded by its own pieces. Can you find a **smothered mate**?' },
          { kind: 'mate', sfen: sfen({ '4a': 'k', '3a': 'l', '5a': 'n', '3c': '+R' }, 'G'), text: 'Your Dragon is close to the King. Finish it off!' },
        ],
      },
      {
        id: 'mate3', title: 'Your first 3-move mate', icon: S,
        steps: [
          { kind: 'info', text: '**Tsume shogi** puzzles are mating problems where you must give **check every move**. They are the #1 training tool in Japan. Here\'s a 3-move one: you check, they respond, you mate.' },
          { kind: 'mate', n: 3, sfen: '1k7/b8/2B6/9/9/9/9/9/9 b Rr4g4s4n4l18p 1', text: 'Mate in 3. Gote holds every leftover piece in hand (that\'s the tsume convention), so they can block with drops. Check, let them respond, then mate.' },
        ],
      },
    ],
  },
  {
    id: 'matepractice', title: 'Mating Practice', blurb: 'Drill the patterns until you see them instantly.',
    lessons: [
      {
        id: 'matedrill', title: 'Mate-in-1 drill', icon: G,
        steps: [
          { kind: 'info', text: 'Strong players don\'t calculate simple mates: they **recognise** them. Each position below is a real puzzle from our bank. Most finish with a **drop**: look at every square next to the King and ask "what could I put there that can\'t be taken?"' },
          { kind: 'mate', sfen: 'k1S6/lL7/b1S6/9/9/9/9/9/9 b G2rb3g2s4n2l18p 1', text: 'The King is boxed in by its own pieces. Find the drop.' },
          { kind: 'mate', sfen: '7bk/9/6G2/9/9/9/9/9/9 b G2rb2g4s4n4l18p 1', text: 'Corner King. Your Gold on 3c is ready to help.' },
          { kind: 'mate', sfen: '3kB4/9/1n7/9/9/9/9/9/9 b G2rb3g4s3n4l18p 1', text: 'Your Bishop already watches one escape square. Use it.' },
          { kind: 'mate', sfen: 'kl+R6/1g1+R5/9/9/9/9/9/9/9 b 2b3g4s4n3l18p 1', text: 'Two Dragons! No drop needed this time: one of them can deliver mate.' },
          { kind: 'mate', sfen: 'k1l6/pss6/lP7/9/SR7/9/9/9/9 b r2b4gs4n2l16p 1', text: 'Your Pawn is one step from the King. Is that enough?' },
        ],
      },
      {
        id: 'sacmate', title: 'Sacrifice to mate', icon: B,
        steps: [
          { kind: 'info', text: 'In tsume, the first move is often a **sacrifice**: you give up a piece so the King (or a defender) is dragged onto a worse square. Since captured pieces come back as drops, a sacrifice in shogi often costs less than it seems.' },
          { kind: 'mate', n: 3, sfen: 'kns6/gPR6/npS6/9/9/9/9/9/9 b Sr2b3gs2n4l16p 1', text: 'Mate in 3. Start by capturing right next to the King, even though your piece can be taken back.' },
          { kind: 'mate', n: 3, sfen: 'k2S5/np7/p+Bp6/9/9/9/9/9/9 b G2rb3g3s3n4l15p 1', text: 'Mate in 3. Start with a drop the King can take.' },
          { kind: 'mate', n: 3, sfen: '6bsk/6S1p/6sG1/9/9/9/9/9/9 b RNrb3gs3n4l17p 1', text: 'Mate in 3. Your Silver on 3b can go somewhere surprising.' },
        ],
      },
    ],
  },
  {
    id: 'strategy', title: 'Your First Game Plan', blurb: 'Openings and castles in plain English.',
    lessons: [
      {
        id: 'opening', title: 'Opening moves', icon: P,
        steps: [
          { kind: 'info', sfen: STARTPOS, text: 'Two first moves dominate pro shogi: **P-7f** opens your Bishop\'s diagonal, and **P-2f** pushes the pawn in front of your Rook to start an attack.' },
          { kind: 'find', sfen: STARTPOS, answers: ['7g7f'], text: 'Open your Bishop\'s diagonal.', success: 'Now your Bishop on 8h sees all the way across the board.' },
          { kind: 'find', sfen: STARTPOS, answers: ['2g2f'], text: 'Push your Rook\'s pawn instead.', success: 'This starts the Static Rook attack: pawn, pawn, then the Rook breaks through on the 2nd file.' },
          { kind: 'info', text: 'Two big families of openings:\n\n• **Static Rook (居飛車)**: keep the Rook on the right and attack with it.\n• **Ranging Rook (振り飛車)**: swing the Rook to the left side and castle your King on the right. Very beginner-friendly: solid castle, simple plans.' },
        ],
      },
      {
        id: 'castles', title: 'Castles', icon: G,
        steps: [
          { kind: 'info', sfen: sfen({ '2h': 'K', '3h': 'S', '4i': 'G', '5h': 'G', '1i': 'L', '2i': 'N', '1g': 'P', '2g': 'P', '3g': 'P', '4g': 'P', '5g': 'P', '6h': 'R', '7g': 'B', '5a': 'k' }), focus: ['2h', '3h', '4i', '5h'], text: 'The **Mino castle (美濃囲い)**, the go-to castle for Ranging Rook. The King tucks into the corner behind a Silver and two Golds. It\'s quick to build and hard to break.' },
          { kind: 'info', sfen: sfen({ '8h': 'K', '7h': 'G', '7g': 'S', '6g': 'G', '9i': 'L', '8i': 'N', '9g': 'P', '8g': 'P', '7f': 'P', '6f': 'P', '5g': 'P', '2h': 'R', '5a': 'k' }), focus: ['8h', '7h', '7g', '6g'], text: 'The **Yagura castle (矢倉囲い)**, the "fortress" of Static Rook. Strong against attacks from the front.' },
          { kind: 'info', text: 'Golden rule for beginners: **castle your King before you attack.** In shogi, pieces drop out of nowhere, and an uncastled King in the middle gets mated fast.' },
        ],
      },
    ],
  },
  {
    id: 'tactics', title: 'Basic Tactics', blurb: 'Forks, free pieces and drop tricks.',
    lessons: [
      {
        id: 'values', title: 'What pieces are worth', icon: R,
        steps: [
          { kind: 'info', text: 'A common rule of thumb for piece values:\n\n• Pawn **1** · Lance **3** · Knight **4** · Silver **5** · Gold **6** · Bishop **8** · Rook **10**\n• Promoted: Dragon **12**, Horse **10**, and a promoted small piece is worth about a Gold.\n\nUnlike chess, a captured piece **changes sides**, so a trade swings twice: you lose it and your opponent gains it.' },
          { kind: 'quiz', text: 'You can trade your Silver for your opponent\'s Knight. By the rule of thumb, is that good for you?', options: ['Yes, I win material', 'No, I lose a little', 'It\'s exactly even'], answer: 1, explain: 'A Silver (5) is worth a bit more than a Knight (4). In the endgame, though, a Knight in hand can be a killer drop, so context matters!' },
          { kind: 'quiz', text: 'Which piece do strong players fear most in their opponent\'s hand, near their King?', options: ['Pawn', 'Gold', 'Lance'], answer: 1, explain: 'A Gold drop next to the King is the most common mating move in shogi (remember "head gold"). Count the Golds in hand when your King is under attack.' },
          { kind: 'quiz', text: 'Your Rook is attacked. Saving it costs a move, but you could instead play a move that threatens mate. What usually matters more in shogi?', options: ['Always save the Rook', 'Speed: attacking the King first', 'Trade it for a Pawn'], answer: 1, explain: 'In shogi the endgame is a race. Material helps, but being one move faster at the King usually decides the game: "a mate in hand beats a Rook in hand".' },
        ],
      },
      {
        id: 'forks', title: 'Forks with drops', icon: N,
        steps: [
          { kind: 'find', sfen: sfen({ '4f': 'S', '5e': 'r', '5a': 'k', '5i': 'K' }), answers: ['4f5e'], text: 'The enemy Rook is hanging. Grab it!', success: 'Always check: "Can I take something for free?" It\'s the most common way games are won at every level.' },
          { kind: 'find', sfen: sfen({ '5a': 'k', '4c': 'g', '2c': 'r', '5i': 'K' }, 'N'), answers: ['N*3e'], text: 'Drop your Knight to attack the Gold and the Rook at the same time.', success: 'Knight forks are deadly because the Knight can\'t be blocked.' },
          { kind: 'find', sfen: sfen({ '4a': 'k', '6a': 'r', '5c': 'P', '5i': 'K' }, 'S'), answers: ['S*5b'], text: 'Drop your Silver to check the King **and** attack the Rook.', success: 'The King must move, and you take the Rook next. That\'s a royal fork, and your pawn protects the Silver.' },
        ],
      },
      {
        id: 'graduate', title: 'Graduation', icon: K,
        steps: [
          { kind: 'info', text: 'You know every rule of shogi! 🎉\n\nNext steps:\n• Play **Hiyoko** (level 1) with the Coach on. It will warn you before blunders.\n• Do a few **tsume puzzles** a day. That\'s how Japanese players train their eye.\n• After each game, hit **Review** to see where it turned.' },
        ],
      },
    ],
  },
];

export const ALL_LESSONS: LessonDef[] = CURRICULUM.flatMap((c) => c.lessons);
export const lessonById = (id: string) => ALL_LESSONS.find((l) => l.id === id);
