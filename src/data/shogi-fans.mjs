// 町の将棋好きの8人(架空の人)。詰将棋解答選手権の相手(core/problems/tsume-champ.mjs)と、
// 大盤解説会の会場のお客さん(core/relay/relay-hall.mjs)で、同じ人に会えるようにする。
// shortは狭い帯に出す名前。

export const SHOGI_FANS = Object.freeze([
  Object.freeze({ id: 'a-sora', name: '森川そら', short: '森川', label: '研修会 C2' }),
  Object.freeze({ id: 'a-riku', name: '新田りく', short: '新田', label: '研修会 D1' }),
  Object.freeze({ id: 'a-yui', name: '浅野ゆい', short: '浅野', label: '研修会 C1' }),
  Object.freeze({ id: 'a-takumi', name: '早瀬たくみ', short: '早瀬', label: '研修会 D2' }),
  Object.freeze({ id: 'a-okajima', name: '岡島正', short: '岡島', label: '将棋道場の常連' }),
  Object.freeze({ id: 'a-midori', name: '河原みどり', short: '河原', label: '将棋サークル' }),
  Object.freeze({ id: 'a-sugimoto', name: '杉本健一', short: '杉本', label: '詰将棋の愛好家' }),
  Object.freeze({ id: 'a-noguchi', name: '野口春子', short: '野口', label: '町の将棋教室' }),
]);

export const shogiFan = (id) => SHOGI_FANS.find((fan) => fan.id === id) ?? SHOGI_FANS[0];
