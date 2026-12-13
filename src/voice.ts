import { settings } from './store';

/** Read a move aloud the way Japanese broadcasts do, e.g. "せんて、ななろく ふ". */
const NUM: Record<string, string> = {
  '１': 'いち', '２': 'に', '３': 'さん', '４': 'よん', '５': 'ご', '６': 'ろく', '７': 'なな', '８': 'はち', '９': 'きゅう',
  '一': 'いち', '二': 'に', '三': 'さん', '四': 'よん', '五': 'ご', '六': 'ろく', '七': 'なな', '八': 'はち', '九': 'きゅう',
};
const PIECE: Record<string, string> = {
  '歩': 'ふ', '香': 'きょう', '桂': 'けい', '銀': 'ぎん', '金': 'きん', '角': 'かく', '飛': 'ひしゃ', '玉': 'ぎょく', '王': 'おう',
  'と': 'と', '杏': 'なりきょう', '圭': 'なりけい', '全': 'なりぎん', '馬': 'うま', '龍': 'りゅう', '竜': 'りゅう',
};

/** Convert a move in Japanese notation (７六歩, 同　銀, ５五角打, ３三角成, ２二銀不成) to kana. */
export function moveToKana(jp: string): string {
  let s = jp.replace(/^([１-９][一二三四五六七八九])/, '$1|').replace(/不成/g, '|ならず').replace(/成/g, '|なり').replace(/打/g, '|うつ').replace(/同/g, 'どう|').replace(/　/g, '');
  s = [...s].map((ch) => NUM[ch] ?? PIECE[ch] ?? ch).join('');
  return s.replace(/\|/g, ' ').trim();
}

export function speakMove(jp: string, mover: 0 | 1) {
  const st = settings.get();
  if (!st.voice || typeof speechSynthesis === 'undefined') return;
  try {
    const u = new SpeechSynthesisUtterance(`${mover === 0 ? 'せんて' : 'ごて'}、${moveToKana(jp)}`);
    u.lang = 'ja-JP';
    u.rate = 1.05;
    const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith('ja'));
    if (v) u.voice = v;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch { /* speech unavailable */ }
}
