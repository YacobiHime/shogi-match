import { describe, expect, it } from 'vitest';
import { PARTNERS, partnerCards, emptyPartnerState } from './partner.mjs';
import {
  emptyPartnerHelp, HANANE_SEARCH, hananeAnswer, helpAimLines, HELP_PARTNERS, mateAnswer, momokaAnswer, partnerHelpReady, restorePartnerHelp,
} from './partner-help.mjs';
import { PARTNER_HELP_TEXT, partnerHelpLine } from '../../data/partner-lines.mjs';

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
/** 5二金打までの1手詰め。 */
const MATE = '4k4/9/4P4/9/9/9/9/9/4K4 b G 1';

describe('頼める条件(docs/design/partner-help-design.mdの3章)', () => {
  const now = { partner: 'hanane', allowed: true, hints: 3 };
  it('羽音か百花が相棒で、閃きが残っていて、まだ頼んでいないとき', () => {
    expect(partnerHelpReady(emptyPartnerHelp(), now)).toBe(true);
    expect(partnerHelpReady(emptyPartnerHelp(), { ...now, partner: 'momoka', hints: 1 })).toBe(true);
    // やこび姫と、相手が本人の対局(相棒がnull)では出ない。
    expect(partnerHelpReady(emptyPartnerHelp(), { ...now, partner: null })).toBe(false);
    expect(partnerHelpReady(emptyPartnerHelp(), { ...now, partner: 'yakobihime' })).toBe(false);
    // 検討・測定・ペア将棋などと、閃きが0のとき。
    expect(partnerHelpReady(emptyPartnerHelp(), { ...now, allowed: false })).toBe(false);
    expect(partnerHelpReady(emptyPartnerHelp(), { ...now, hints: 0 })).toBe(false);
    expect(partnerHelpReady({ ...emptyPartnerHelp(), used: true, id: 'hanane' }, now)).toBe(false);
  });
});

describe('羽音: 詰みがあるかどうか', () => {
  it('王手の連続で詰む読み筋だけを、詰みと言う', () => {
    expect(mateAnswer(MATE, { score: { type: 'mate', value: 1 }, pv: ['G*5b'] })).toBe('mate');
    // 読み筋が短くて確かめられない・王手でない手を含む。
    expect(mateAnswer(MATE, { score: { type: 'mate', value: 3 }, pv: ['G*5b'] })).toBe('unknown');
    expect(mateAnswer(MATE, { score: { type: 'mate', value: 3 }, pv: ['5i5h', '5a4a', 'G*4b'] })).toBe('unknown');
    expect(mateAnswer(MATE, { score: { type: 'mate', value: -4 }, pv: [] })).toBe('none');
  });
  it('大差なのに詰みが読めないときと、読みが止められたときは、言い切らない', () => {
    expect(mateAnswer(MATE, { score: { type: 'cp', value: 5000 }, pv: [] })).toBe('unknown');
    expect(mateAnswer(MATE, { score: { type: 'cp', value: 300 }, pv: [] })).toBe('none');
    expect(mateAnswer(MATE, null)).toBe('unknown');
    // 王手が1つもなければ、読まなくても詰みはない。
    expect(mateAnswer(START, null)).toBe('none');
  });
  it('2つの答えから、言葉を選ぶ', () => {
    expect(hananeAnswer({ mate: 'mate', threat: 'none' })).toBe('mate');
    expect(hananeAnswer({ mate: 'mate', threat: 'unknown' })).toBe('mate');
    expect(hananeAnswer({ mate: 'mate', threat: 'mate' })).toBe('both');
    expect(hananeAnswer({ mate: 'none', threat: 'mate' })).toBe('threat');
    expect(hananeAnswer({ mate: 'none', threat: 'none' })).toBe('safe');
    // どちらかが読み切れなければ、「大丈夫」とは言わない。
    expect(hananeAnswer({ mate: 'none', threat: 'unknown' })).toBe('unknown');
    expect(hananeAnswer({ mate: 'unknown', threat: 'mate' })).toBe('unknown');
  });
  it('読むのは、合わせて2秒まで', () => {
    expect(HANANE_SEARCH.mate.maxTimeMs + HANANE_SEARCH.threat.maxTimeMs).toBeLessThanOrEqual(2000);
  });
});

describe('百花: 相手の狙い', () => {
  const cp = (rank, move, value) => ({ rank, move, score: { type: 'cp', value } });
  it('どれも差の小さい、駒を取らない手なら、のんびり', () => {
    const flipped = START.replace(' b ', ' w ');
    expect(momokaAnswer(flipped, [cp(1, '3c3d', 90), cp(2, '8c8d', 80), cp(3, '7a6b', 40)])).toBe('quiet');
    expect(momokaAnswer(flipped, [cp(1, '3c3d', 700), cp(2, '8c8d', 80), cp(3, '7a6b', 40)])).toBe('aim');
    expect(momokaAnswer(flipped, [{ rank: 1, move: '3c3d', score: { type: 'mate', value: 5 } }, cp(2, '8c8d', 80)])).toBe('aim');
    expect(momokaAnswer(flipped, [cp(1, '3c3d', 90)])).toBe('aim');
    // 駒を取る手は、差が小さくても狙い。
    const open = 'lnsgkgsnl/1r5b1/pppppp1pp/6p2/9/2P6/PP1PPPPPP/1B5R1/LNSGKGSNL w - 1';
    expect(momokaAnswer(open, [cp(1, '2b8h+', 90), cp(2, '8c8d', 80), cp(3, '7a6b', 40)])).toBe('aim');
  });
  it('頼んだ局面で3本、そのあとの自分の2手番は1本。待ったで前に戻ると出ない', () => {
    const state = { used: true, id: 'momoka', ply: 40, sfen: 'x', answer: /** @type {const} */ ('aim') };
    expect(helpAimLines(state, { ply: 40, sfen: 'x' })).toBe(3);
    expect([42, 44, 46].map((ply) => helpAimLines(state, { ply, sfen: 'y' }))).toEqual([1, 1, 0]);
    expect(helpAimLines(state, { ply: 38, sfen: 'y' })).toBe(0);
    expect(helpAimLines({ ...state, id: 'hanane' }, { ply: 40, sfen: 'x' })).toBe(0);
    expect(helpAimLines(emptyPartnerHelp(), { ply: 0, sfen: '' })).toBe(0);
  });
});

describe('控えと言葉', () => {
  it('保存から戻しても、使ったことは戻らない。壊れた控えは、まだ頼んでいない', () => {
    const state = { used: true, id: 'hanane', ply: 61, sfen: MATE, answer: /** @type {const} */ ('both') };
    expect(restorePartnerHelp(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(restorePartnerHelp({ ...state, answer: 'aim' }).answer).toBe('');
    for (const broken of [null, 'x', {}, { ...state, used: 1 }, { ...state, id: 'yakobihime' }, { ...state, ply: -1 }]) expect(restorePartnerHelp(broken)).toEqual(emptyPartnerHelp());
  });
  it('どの答えにも言葉がある。羽音は敬語と「！」を使わず、手や手数を言わない', () => {
    for (const answer of ['mate', 'both', 'threat', 'safe', 'unknown']) {
      const line = partnerHelpLine('hanane', answer);
      expect(line, answer).toBeTruthy();
      expect(line).not.toMatch(/！|です|ます|\d手|[1-9１-９][一二三四五六七八九]/);
    }
    for (const answer of ['aim', 'quiet']) expect(partnerHelpLine('momoka', answer)).toMatch(/！/);
    for (const id of HELP_PARTNERS) expect(PARTNER_HELP_TEXT.ask[id]).toBeTruthy();
  });
  it('ノートの札に、相棒ごとの「ここぞ」がある', () => {
    expect(PARTNERS.every(({ help }) => Boolean(help))).toBe(true);
    expect(partnerCards(emptyPartnerState()).map(({ help }) => help)).toEqual(['次の1手を見せる', '詰みがあるかを答える', '相手の狙いを見せる']);
  });
});
