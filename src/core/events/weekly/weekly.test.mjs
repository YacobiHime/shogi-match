import { describe, expect, it } from 'vitest';
import { CPU_OPENING_STRATEGY_IDS } from '../../ai/cpu-opening-repertoire.mjs';
import { OPENING_CASTLES, openingDefinitionRookStyle, openingPlanCompatibility } from '../../opening/opening-guide.mjs';
import { unlockedEffects, WEEKLY_EFFECTS } from '../../effects/finish-effects.mjs';
import { tournamentTimeControl } from '../../match/time-control.mjs';
import { describeMatchStage } from '../../match/match-stage.mjs';
import { WEEKLY_TEXT, WEEKLY_WORDS } from '../../../data/weekly-lines.mjs';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { weeklyPart } from '../parts/weekly.mjs';
import { weeklyCardNote } from '../tournament-cards.mjs';
import { WEEKLY_RULES, WEEKLY_SLOTS, mondayOf, ruleOfWeek, weekOf, weeklyCalendar, weeklyLevel, weeklyRule } from './weekly-rules.mjs';
import {
  GOLD_STAMP, RED_STAMP, WEEKLY_KEY, beginWeekly, emptyWeekly, loadWeekly, normalizeWeekly, recordWeekly, ruleStyle, saveWeekly, syncWeek, weeklyRecord, weeklyStamps,
} from './weekly-match.mjs';
import { weeklyStart } from './weekly-start.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
/** 決まりruleの週の保存。 */
const weekState = (rule, state = emptyWeekly()) => syncWeek(state, { today: weeklyCalendar('2026-12-21').find((item) => item.rule.id === rule).from, roster });
const begin = (state, slot = 'even', more = {}) => beginWeekly(state, { slot, roster, base: 20, seed: 7, ...more });

describe('週と決まり', () => {
  it('月曜から日曜までが同じ週で、9週で一回りする', () => {
    expect(mondayOf('2026-12-23')).toBe('2026-12-21');
    expect(weekOf('2026-12-21')).toMatchObject({ no: 0, from: '2026-12-21', to: '2026-12-27' });
    expect(weekOf('2026-12-27').no).toBe(0);
    expect(weekOf('2026-12-28')).toMatchObject({ no: 1, rule: { id: WEEKLY_RULES[1].id } });
    expect(weekOf('2027-02-22')).toMatchObject({ no: 9, rule: { id: WEEKLY_RULES[0].id } });
    // 日付を戻しても、その週の決まりに戻るだけ。
    expect(weekOf('2026-12-20')).toMatchObject({ no: -1, rule: { id: WEEKLY_RULES.at(-1).id } });
    expect(ruleOfWeek(-10)).toBe(WEEKLY_RULES.at(-1));
  });

  it('狙いが見える週は3番目。公開済みの2つの週は変わらない(10-2)', () => {
    expect(weekOf('2026-12-21').rule.id).toBe('shiken');
    expect(weekOf('2026-12-28').rule.id).toBe('quick');
    expect(weekOf('2027-01-04')).toMatchObject({ no: 2, rule: { id: 'sight', seal: '狙' } });
    expect(weekOf('2027-01-11').rule.id).toBe('handicap');
    expect(WEEKLY_SLOTS.map(({ id }) => weeklyLevel(weeklyRule('sight'), id, 20, 49))).toEqual([18, 21, 24]);
  });

  it('これから来る順の先頭は今週で、すべての決まりが1回ずつ並ぶ', () => {
    const calendar = weeklyCalendar('2027-01-06');
    expect(calendar[0]).toMatchObject({ no: 2, from: '2027-01-04' });
    expect(calendar[1].from).toBe('2027-01-11');
    expect(new Set(calendar.map(({ rule }) => rule.id)).size).toBe(WEEKLY_RULES.length);
  });

  it('隣の週は、変わる所が違う', () => {
    const kind = (rule) => (rule.styles ? 'style' : rule.handicaps ? 'handicap' : rule.start ? 'start' : rule.time ? 'time' : 'help');
    WEEKLY_RULES.forEach((rule, index) => expect(kind(rule), rule.id).not.toBe(kind(ruleOfWeek(index + 1))));
  });

  it('相手の戦法は、CPUが組める戦法と囲いの組', () => {
    const castles = new Set(OPENING_CASTLES.map(({ id }) => id));
    for (const rule of WEEKLY_RULES.filter(({ styles }) => styles)) {
      for (const { id } of WEEKLY_SLOTS) {
        const style = ruleStyle(rule, id);
        expect(castles.has(style.castle), `${rule.id}:${id}`).toBe(true);
        expect(openingPlanCompatibility(style.strategy, style.castle).compatible, `${rule.id}:${id}`).toBe(true);
        expect(CPU_OPENING_STRATEGY_IDS.includes(style.strategy), `${rule.id}:${id}`).toBe(true);
        expect(style.rook).toBe(openingDefinitionRookStyle(style.strategy, 'strategy'));
        expect(style.rook).not.toBe(rule.party);
      }
    }
    expect(ruleStyle(weeklyRule('quick'), 'even')).toBeNull();
  });

  it('決まりごとの言葉がそろっていて、週の終わりを急かさない', () => {
    expect(Object.keys(WEEKLY_WORDS).sort()).toEqual(WEEKLY_RULES.map(({ id }) => id).sort());
    for (const { what, tip } of Object.values(WEEKLY_WORDS)) expect(`${what}${tip}`).not.toMatch(/あと\d|残り|日まで|今だけ|限定/);
  });
});

describe('相手と1局', () => {
  it('週のあいだは同じ3人で、週が変わると選び直す', () => {
    const first = syncWeek(emptyWeekly(), { today: '2026-12-21', roster });
    expect(syncWeek(first, { today: '2026-12-27', roster })).toBe(first);
    const { rivals } = first.week;
    expect(new Set(Object.values(rivals)).size).toBe(3);
    for (const { id, groups } of WEEKLY_SLOTS) {
      const member = roster.players[rivals[id]];
      expect(groups).toContain(member.group);
      expect(member.story ?? '').toBe('');
      // 四間飛車の週の相手は、居飛車党でない。
      expect(member.repertoire.party).not.toBe('static');
    }
    const next = syncWeek(first, { today: '2026-12-28', roster });
    expect(next.week).toMatchObject({ no: 1, rule: 'quick', beaten: [] });
    expect(next.week.rivals).not.toEqual(rivals);
  });

  it('相手のLvは、おすすめの強さから決まる', () => {
    const rule = weeklyRule('shiken');
    expect(WEEKLY_SLOTS.map(({ id }) => weeklyLevel(rule, id, 20, 49))).toEqual([17, 20, 23]);
    expect(weeklyLevel(rule, 'soft', 1, 49)).toBe(0);
    expect(weeklyLevel(rule, 'hard', 49, 49)).toBe(49);
    const { run } = begin(weekState('shiken'), 'hard');
    expect(run.players[run.pending.opponentId].level).toBe(23);
    expect(run.pending.style).toMatchObject({ strategy: 'shiken', castle: 'furibisha-anaguma' });
  });

  it('手番は1局ごとに入れ替え、駒落ちはいつも下手', () => {
    const one = begin(weekState('shiken'));
    const two = begin(one);
    expect(two.run.pending.color).not.toBe(one.run.pending.color);
    const handicap = begin(weekState('handicap', two), 'soft');
    expect(handicap.run.pending).toMatchObject({ handicap: '2pieces', color: 'black', style: null });
    expect(handicap.lastColor).toBe(two.lastColor);
  });

  it('待ったなしの週だけ、閃きと待ったが0になる。設定は書き換えない', () => {
    const state = begin(weekState('nohelp'));
    expect(state.run.settings).toMatchObject({ hintLimit: 0, undoLimit: 0 });
    expect(state.settings).toMatchObject({ hintLimit: 3, undoLimit: 3 });
  });

  it('早指しの週だけ、持ち時間が付く', () => {
    expect(tournamentTimeControl({ event: 'weekly', season: begin(weekState('quick')).run })).toMatchObject({ key: 'fischer', main: 300, increment: 5 });
    expect(tournamentTimeControl({ event: 'weekly', season: begin(weekState('shiken')).run })).toBeNull();
  });

  it('対局の札には、お祭りの名前と決まりを出す', () => {
    const stage = describeMatchStage({ event: 'weekly', season: begin(weekState('attack')).run, userName: 'やこび' });
    expect(stage).toMatchObject({ weight: 'plain', eventText: '今週のお祭り', label: '速攻の週　いつもの', twoDay: false });
  });

  it.each(['soft', 'even', 'hard'])('局面から始める週: %sの始まりの局面を作れる', async (slot) => {
    for (const seed of [1, 2, 3, 4]) {
      const anaguma = await weeklyStart(weeklyRule('anaguma'), slot, seed);
      expect(anaguma).toMatchObject({ label: '穴熊くずし' });
      // 相手の玉は端の1段目(後手番なら先手の端)にいる。
      const board = anaguma.sfen.split(' ')[0].split('/');
      expect(anaguma.color === 'black' ? /^k|k$/.test(board[0]) : /^K|K$/.test(board[8])).toBe(true);
      const endgame = await weeklyStart(weeklyRule('endgame'), slot, seed);
      expect(endgame.sfen.split(' ')[1]).toBe(endgame.color === 'black' ? 'b' : 'w');
      // ひかえめといつものは、実戦で勝った側を持つ。
      expect(/持った側が勝ったよ/.test(endgame.intro)).toBe(slot !== 'hard');
    }
    expect(await weeklyStart(weeklyRule('quick'), slot, 1)).toBeNull();
  });
});

describe('判子', () => {
  it('初めて勝つと朱、手ごわい相手に勝つと金。負けても減らない', () => {
    const red = recordWeekly(begin(weekState('shiken'), 'soft'), 'win');
    expect(red.step).toBe('red');
    expect(red.state.week.beaten).toEqual(['soft']);
    expect(weeklyRecord(red.state, 'shiken')).toEqual({ games: 1, wins: 1, stamp: RED_STAMP });
    expect(recordWeekly(begin(red.state, 'even'), 'win').step).toBe('');
    const gold = recordWeekly(begin(red.state, 'hard'), 'win');
    expect(gold.step).toBe('gold');
    const lost = recordWeekly(begin(gold.state, 'hard'), 'loss');
    expect(lost.step).toBe('');
    expect(weeklyRecord(lost.state, 'shiken')).toEqual({ games: 3, wins: 2, stamp: GOLD_STAMP });
    expect(weeklyStamps(lost.state)).toEqual({ count: 1, gold: 1, all: 9 });
    // いきなり手ごわい相手に勝てば、はじめから金。
    expect(recordWeekly(begin(weekState('quick'), 'hard'), 'win').step).toBe('gold');
  });

  it('相手の狙いを見せるかは、次の1局の用意に書く。保存から読んでも残る(10-3)', () => {
    const data = new Map();
    const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const state = begin(weekState('sight'));
    expect(state.run.pending.sight).toBe(true);
    saveWeekly(storage, state);
    expect(loadWeekly(storage).run.pending.sight).toBe(true);
    // 千日手の指し直しでも見える。ほかの週では見えない。
    expect(weeklyPart.record(state, 'draw').state.run.pending.sight).toBe(true);
    expect(begin(weekState('quick')).run.pending.sight).toBe(false);
  });

  it('週の変わり目をまたいでも、始めた週の判子になる', () => {
    const playing = begin(syncWeek(emptyWeekly(), { today: '2026-12-27', roster }));
    const moved = syncWeek(playing, { today: '2026-12-28', roster });
    expect(moved.week.rule).toBe('quick');
    expect(moved.run).toBe(playing.run);
    const { state } = recordWeekly(moved, 'win');
    expect(weeklyRecord(state, 'shiken').stamp).toBe(RED_STAMP);
    expect(weeklyRecord(state, 'quick').stamp).toBe(0);
    expect(state.week.beaten).toEqual([]);
  });

  it('終局の窓: 判子の札と1行。9つそろうと称号を言う', () => {
    const first = weeklyPart.record(begin(weekState('shiken'), 'soft'), 'win');
    expect(first.milestone).toMatchObject({ seal: '四', title: WEEKLY_TEXT.first, weight: 'mid' });
    expect(first.line).toBe('「四間飛車の週」の判子をもらったよ（1/9）');
    const gold = weeklyPart.record(begin(first.state, 'hard'), 'win');
    expect(gold.line).toContain('金になったよ');
    expect(weeklyPart.record(begin(gold.state, 'hard'), 'win')).toMatchObject({ milestone: null, line: '' });
    let state = emptyWeekly();
    let line = '';
    for (const { id } of WEEKLY_RULES) ({ state, line } = weeklyPart.record(begin(weekState(id, state)), 'win'));
    expect(line).toBe(WEEKLY_TEXT.title);
    expect(weeklyStamps(state).count).toBe(WEEKLY_RULES.length);
    expect(line).toContain(`${WEEKLY_RULES.length}つ`);
  });

  it('千日手は、駒落ちと局面から始める週では同じ形で指し直す', () => {
    const start = { sfen: 'x b - 1', color: 'white', label: '終盤戦', intro: '' };
    const state = begin(weekState('endgame'), 'even', { start });
    expect(state.run.pending.color).toBe('white');
    const again = weeklyPart.record(state, 'draw');
    expect(again.replay).toBe(true);
    expect(again.state.run.pending).toEqual(state.run.pending);
  });

  it('集めた種類の数で、決め手の演出が開く', () => {
    const none = { mates: 0, bestMate: 0 };
    expect([...unlockedEffects(none, { weekly: 1 })]).toEqual(['plain']);
    expect(unlockedEffects(none, { weekly: WEEKLY_EFFECTS.sakura }).has('sakura')).toBe(true);
    expect(unlockedEffects(none, { weekly: WEEKLY_EFFECTS.sakura }).has('momiji')).toBe(false);
    const all = unlockedEffects(none, { weekly: 9 });
    expect(['sakura', 'momiji', 'kaminari'].every((id) => all.has(id))).toBe(true);
    // 金の光は竜王か名人の証し。
    expect(all.has('kin')).toBe(false);
  });
});

describe('保存', () => {
  const memory = () => {
    const data = new Map();
    return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  };
  it('書いて読むと同じ。壊れていても、はじめの形で遊べる', () => {
    const storage = memory();
    const state = begin(weekState('shiken'));
    expect(saveWeekly(storage, state)).toBe(true);
    expect(loadWeekly(storage)).toEqual(JSON.parse(JSON.stringify(state)));
    for (const broken of ['{', '[]', '{"version":9}', '{"version":1,"week":{"no":"a"},"run":{"rule":"なし"},"records":{"shiken":3,"quick":{"stamp":9}}}']) {
      storage.setItem(WEEKLY_KEY, broken);
      const loaded = loadWeekly(storage);
      expect(loaded.week).toBeNull();
      expect(loaded.run).toBeNull();
      expect(weeklyRecord(loaded, 'shiken').stamp).toBe(0);
      expect(weeklyRecord(loaded, 'quick').stamp).toBeLessThanOrEqual(GOLD_STAMP);
    }
    expect(loadWeekly({ getItem() { throw new Error('読めない'); } })).toEqual(emptyWeekly());
    expect(saveWeekly({ setItem() { throw new Error('書けない'); } }, state)).toBe(false);
    expect(normalizeWeekly(null)).toEqual(emptyWeekly());
  });
  it('札の1行', () => {
    expect(weeklyCardNote('四間飛車の週', { count: 0, all: 8 })).toBe('四間飛車の週');
    expect(weeklyCardNote('四間飛車の週', { count: 3, all: 8 })).toBe('四間飛車の週・判子3/8');
  });
});
