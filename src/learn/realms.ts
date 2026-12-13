/**
 * Optional "Immortal Ascension" skin for the Road to Meijin: each rank is a cultivation realm.
 * Purely cosmetic; the exams (src/learn/path.ts) are unchanged.
 */
export interface Realm { name: string; jp: string; blurb: string; place: string }

/** One realm per rank, same order as RANKS. */
export const REALMS: Realm[] = [
  { name: 'Mortal', jp: '凡人', place: 'Foot of the mountain', blurb: 'A mortal at the foot of Mount Shōgi. The road above is long, but every immortal started here.' },
  { name: 'Qi Condensation', jp: '練気', place: 'Village of First Steps', blurb: 'You sense the qi of the pieces: how each one moves, and why.' },
  { name: 'Foundation Establishment', jp: '築基', place: 'Bamboo Grove', blurb: 'Your foundation is set. Every rule is yours, and you can carry a game to its end.' },
  { name: 'Core Formation', jp: '結丹', place: 'Waterfall of Clear Sight', blurb: 'A golden core forms. You stop leaking pieces and start seeing mates.' },
  { name: 'Nascent Soul', jp: '元嬰', place: 'Mountain Monastery', blurb: 'Your soul takes shape: castles, plans, and the discipline of review.' },
  { name: 'Spirit Severing', jp: '化神', place: 'Cliffs of the Hawk', blurb: 'You cut away hesitation. Your tactics have an edge now.' },
  { name: 'Void Refinement', jp: '煉虚', place: 'Sea of Clouds', blurb: 'Shodan. You refine the void between moves, where most players never look.' },
  { name: 'Body Integration', jp: '合体', place: 'Thunder Peak', blurb: 'Reading and intuition become one body. You win by calculation, not hope.' },
  { name: 'Mahāyāna', jp: '大乗', place: 'Palace of Jade', blurb: 'The great vehicle. Few in the mortal world can stand against you.' },
  { name: 'Tribulation', jp: '渡劫', place: 'Heavenly Lightning', blurb: 'The heavens test you with lightning. Only professionals survive this tribulation.' },
  { name: 'Immortal Ascension', jp: '登仙', place: 'Gate of Heaven', blurb: 'Meijin. You ascend. The oldest title in shogi, and the summit of the mountain.' },
];
