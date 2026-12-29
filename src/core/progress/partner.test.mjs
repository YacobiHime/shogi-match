import { describe, expect, it } from 'vitest';
import {
  activePartner,
  BOND_LEVELS,
  bondLevel,
  bondView,
  choosePartner,
  emptyPartnerState,
  enteredSchoolTeam,
  loadPartner,
  meetPartners,
  MIN_BOND_PLIES,
  PARTNER_KEY,
  partnerCards,
  recordPartnerGame,
  rememberLastGame,
  savePartner,
} from './partner.mjs';
import { PARTNER_LINES, PARTNER_PRAISE_EVENTS, partnerLine, partnerResultEvent } from '../../data/partner-lines.mjs';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('相棒(docs/design/jantama-reference-design.mdの11章)', () => {
  it('はじめはやこび姫で、対局中に話す相棒はいない(今の助言のまま)', () => {
    const state = emptyPartnerState();
    expect(state.selected).toBe('yakobihime');
    expect(activePartner(state)).toBeNull();
  });

  it('高校の団体戦に出ると羽音と百花、大会で羽音と指すと羽音に出会う', () => {
    expect(enteredSchoolTeam({ current: { format: 'school' }, history: [] })).toBe(true);
    expect(enteredSchoolTeam({ current: null, history: [{ format: 'pro' }] })).toBe(false);
    expect(enteredSchoolTeam({ current: null, history: [{ format: 'school' }] })).toBe(true);
    const a = meetPartners(emptyPartnerState(), { playedHanane: true });
    expect(a.fresh).toEqual(['hanane']);
    const b = meetPartners(a.state, { teamSchool: true });
    expect(b.fresh).toEqual(['momoka']);
    expect(meetPartners(b.state, { teamSchool: true }).fresh).toEqual([]);
  });

  it('出会っていない相棒は選べず、相手が羽音の対局では羽音は相棒にならない', () => {
    const start = emptyPartnerState();
    expect(choosePartner(start, 'hanane')).toBe(start);
    const met = meetPartners(start, { teamSchool: true }).state;
    const hanane = choosePartner(met, 'hanane');
    expect(activePartner(hanane)).toBe('hanane');
    expect(activePartner(hanane, { opponentStory: 'hanane' })).toBeNull();
    expect(activePartner(choosePartner(met, 'momoka'), { opponentStory: 'hanane' })).toBe('momoka');
  });

  it('絆は指し終えて+1・勝って+1・大会で+1。10手未満とやこび姫は数えない', () => {
    const met = choosePartner(meetPartners(emptyPartnerState(), { teamSchool: true }).state, 'momoka');
    const short = recordPartnerGame(met, { partner: 'momoka', plies: MIN_BOND_PLIES - 1, won: true });
    expect(short.gained).toBe(0);
    expect(recordPartnerGame(met, { partner: null, plies: 80, won: true }).gained).toBe(0);
    const loss = recordPartnerGame(met, { partner: 'momoka', plies: 60, won: false });
    expect(loss.gained).toBe(1);
    const big = recordPartnerGame(loss.state, { partner: 'momoka', plies: 60, won: true, tournament: true });
    expect(big.gained).toBe(3);
    expect(big.state.bonds.momoka).toBe(4);
    const up = recordPartnerGame(big.state, { partner: 'momoka', plies: 60, won: false });
    expect(up.levelUp).toBe(true);
    expect(up.after?.level).toBe(2);
  });

  it('絆の段はLv1(0)・Lv2(5)・Lv3(15)・Lv4(30)・Lv5(50)', () => {
    expect(BOND_LEVELS).toEqual([0, 5, 15, 30, 50]);
    expect([0, 4, 5, 14, 15, 30, 49, 50, 200].map(bondLevel)).toEqual([1, 1, 2, 2, 3, 4, 4, 5, 5]);
    expect(bondView(10)).toMatchObject({ level: 2, next: 15, rest: 5, progress: 0.5 });
    expect(bondView(60)).toMatchObject({ level: 5, next: null, rest: 0, progress: 1 });
  });

  it('ノートの札は、出会っていない相棒に出会い方を見せ、Lv5で絆の場面の場所を開く', () => {
    const cards = partnerCards(emptyPartnerState());
    expect(cards.map((c) => c.id)).toEqual(['yakobihime', 'hanane', 'momoka']);
    expect(cards[0]).toMatchObject({ unlocked: true, selected: true, bond: null });
    expect(cards[1]).toMatchObject({ unlocked: false, selected: false });
    expect(cards[1].meet).toMatch(/団体戦/);
    const deep = { selected: 'hanane', met: { hanane: true }, bonds: { hanane: 50 } };
    expect(partnerCards(deep)[1]).toMatchObject({ selected: true, sceneOpen: true });
  });

  it('保存して読み直せ、壊れた値と出会っていない相棒の選択は捨てる', () => {
    const storage = memoryStorage();
    const state = choosePartner(meetPartners(emptyPartnerState(), { playedHanane: true }).state, 'hanane');
    savePartner(storage, { ...state, bonds: { hanane: 7 } });
    expect(loadPartner(storage)).toEqual({ selected: 'hanane', met: { hanane: true }, bonds: { hanane: 7 }, last: null });
    storage.setItem(PARTNER_KEY, JSON.stringify({ selected: 'momoka', met: {}, bonds: { momoka: 'x' } }));
    expect(loadPartner(storage)).toEqual(emptyPartnerState());
    storage.setItem(PARTNER_KEY, '{');
    expect(loadPartner(storage)).toEqual(emptyPartnerState());
  });

  it('最後のCPUとの対局を1つだけ残し、10手未満は残さない(ホームの相棒。22-4)', () => {
    const storage = memoryStorage();
    const short = rememberLastGame(emptyPartnerState(), { at: 1000, outcome: 'win', plies: MIN_BOND_PLIES - 1 });
    expect(short.last).toBeNull();
    const won = rememberLastGame(emptyPartnerState(), { at: 1000, outcome: 'win', plies: 80, mate: 9, god: 1, feat: '桂馬で詰み' });
    const lost = rememberLastGame(won, { at: 2000, outcome: 'loss', plies: 60 });
    expect(lost.last).toEqual({ at: 2000, outcome: 'loss', mate: 0, god: 0, feat: '' });
    savePartner(storage, won);
    expect(loadPartner(storage).last).toEqual({ at: 1000, outcome: 'win', mate: 9, god: 1, feat: '桂馬で詰み' });
    storage.setItem(PARTNER_KEY, JSON.stringify({ ...won, last: { at: 'x', outcome: 'win' } }));
    expect(loadPartner(storage).last).toBeNull();
  });
});

describe('相棒の掛け声', () => {
  const events = ['start', 'tournament', 'check', 'god', 'reversal', 'defense', 'mate', 'win', 'loss', 'draw'];

  it('羽音と百花は、どの場面にも台詞がある', () => {
    for (const partner of ['hanane', 'momoka']) {
      for (const event of events) {
        const level = event === 'tournament' ? 4 : 1;
        expect(partnerLine(partner, event, { level }), `${partner} ${event}`).not.toBe('');
      }
    }
    expect(Object.values(PARTNER_PRAISE_EVENTS)).toEqual(['god', 'reversal', 'defense', 'siege']);
  });

  it('羽音は「！」と敬語を使わない(docs/guide/characters.md)', () => {
    const texts = Object.values(PARTNER_LINES.hanane).flat().map((line) => line.text);
    for (const text of texts) {
      expect(text).not.toMatch(/[！!]/);
      expect(text).not.toMatch(/です|ます|ございま|ください/);
    }
  });

  it('百花は敬語を使わない(同級生。docs/design/team-battle-design.mdの0章)', () => {
    const texts = Object.values(PARTNER_LINES.momoka).flat().map((line) => line.text);
    for (const text of texts) expect(text).not.toMatch(/です|ます|ございま|ください/);
  });

  it('絆の段で台詞が増え、名前と評価値を差し込む', () => {
    const low = new Set([0, 1, 2, 3, 4, 5].map((seed) => partnerLine('momoka', 'start', { level: 1, seed, call: 'りんさん' })));
    const high = new Set([0, 1, 2, 3, 4, 5].map((seed) => partnerLine('momoka', 'start', { level: 5, seed, call: 'りんさん' })));
    expect(high.size).toBeGreaterThan(low.size);
    expect([...low].join('')).toContain('りんさん');
    expect(partnerLine('hanane', 'god', { level: 1, evalText: '+1234' })).toContain('評価値+1234');
    expect(partnerLine('hanane', 'tournament', { level: 3 })).toBe('');
  });

  it('結果の窓の場面は、詰ませた勝ち・投了の勝ち・負け・千日手', () => {
    expect(partnerResultEvent({ won: true, lost: false, checkmate: true })).toBe('mate');
    expect(partnerResultEvent({ won: true, lost: false, checkmate: false })).toBe('win');
    expect(partnerResultEvent({ won: false, lost: true, checkmate: true })).toBe('loss');
    expect(partnerResultEvent({ won: false, lost: false, checkmate: false })).toBe('draw');
  });
});
