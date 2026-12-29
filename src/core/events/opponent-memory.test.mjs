import { describe, expect, it } from 'vitest';
import { createFormationState } from '../opening/formation-tracker.mjs';
import { getStrengthSearchSettings } from '../ai/strength-settings.mjs';
import { applyCharacter } from '../world/player-character.mjs';
import { createRng } from './ryuo/ryuo-random.mjs';
import { createRepertoire } from './ryuo/ryuo-repertoire.mjs';
import {
  MEMORY_EVENTS, MEMORY_GAMES, MEMORY_PEOPLE, OPPONENT_MEMORY_KEY, clearOpponentMemory, gameForm, gameLabel, judgeResearch, loadOpponentMemory, markLessonUsed, memoryGame, memoryRows, memoryTip,
  rememberGame, rememberLesson, repairStudy, researchArticle, researchChip, researchOpening, researchResult, researchStyle, researchedCharacter, saveOpponentMemory, seriesOf, verdictAdvice, withResearch,
} from './opponent-memory.mjs';

const memoryStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return /** @type {any} */ ({ getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) });
};
const formation = (side = {}, battle = '', color = 'black') => {
  const state = createFormationState();
  return { ...state, battle, [color]: { ...state[color], ...side } };
};
const SHIKEN = { rook: 'ranging', rookName: '四間飛車', battle: '', form: '四間飛車' };
const KAKU = { rook: 'static', rookName: '', battle: '角換わり', form: '角換わり' };
const game = (extra = {}) => /** @type {any} */ ({ at: 1000, event: 'ryuo', label: '3組準決勝', series: '', gameNo: 0, ...SHIKEN, win: true, ...extra });
const opponentWith = (seed, attack = 0) => ({ name: '相手', repertoire: createRepertoire(createRng(seed), 3), character: { attack, traits: [] } });
const pendingOf = (extra = {}) => ({ kind: 'game', label: '3組準決勝', opponentId: 'p1', color: 'black', style: { id: 'old' }, ...extra });
const seasonOf = (extra = {}) => ({ id: 's1', rngState: 77, players: { p1: opponentWith(3) }, ...extra });

describe('相手ごとの記録', () => {
  it('1人につき新しい5局まで、人は60人まで(最後に指したのが古い人から消す)', () => {
    let memory = {};
    for (let index = 0; index < 8; index += 1) memory = rememberGame(memory, 'p1', game({ at: index }));
    expect(memory.p1.games.map(({ at }) => at)).toEqual([3, 4, 5, 6, 7]);
    expect(memory.p1.games).toHaveLength(MEMORY_GAMES);
    for (let index = 0; index < MEMORY_PEOPLE; index += 1) memory = rememberGame(memory, `q${index}`, game({ at: 100 + index }));
    expect(Object.keys(memory)).toHaveLength(MEMORY_PEOPLE);
    expect(memory.p1).toBeUndefined();
    expect(memory.q0).toBeDefined();
  });

  it('保存して読み直せる。壊れた保存は空、知らない値の行だけ捨てる', () => {
    const storage = memoryStorage();
    const memory = rememberLesson(rememberGame({}, 'p1', game()), 'p1', { kind: 'middle', text: '中盤の分かれ目は、5三銀だった', ply: 73, move: '5三銀', label: '3組準決勝', at: 5 });
    saveOpponentMemory(storage, memory);
    expect(loadOpponentMemory(storage)).toEqual(memory);
    for (const broken of ['{', '[]', '3', 'null']) expect(loadOpponentMemory(memoryStorage({ [OPPONENT_MEMORY_KEY]: broken }))).toEqual({});
    const mixed = { p1: { games: [game(), game({ event: 'pair' }), game({ rook: 'x' }), game({ win: 1 }), null], lesson: { kind: 3 } }, p2: { games: 'x' }, p3: null };
    expect(loadOpponentMemory(memoryStorage({ [OPPONENT_MEMORY_KEY]: JSON.stringify(mixed) }))).toEqual({ p1: { games: [game()], lesson: null } });
    expect(loadOpponentMemory(null)).toEqual({});
    clearOpponentMemory(storage);
    expect(loadOpponentMemory(storage)).toEqual({});
  });

  it('短い対局・平手の初めの局面からでない対局・3つの大会のほかは残さない', () => {
    const input = { event: 'ryuo', season: { id: 's1' }, pending: pendingOf(), formation: formation({ rook: '四間飛車' }), color: /** @type {const} */ ('black'), plies: 80, standard: true, win: true, at: 9 };
    expect(memoryGame(input)).toEqual({ at: 9, event: 'ryuo', label: '3組準決勝', series: '', gameNo: 0, ...SHIKEN, win: true });
    expect(memoryGame({ ...input, plies: 19 })).toBeNull();
    expect(memoryGame({ ...input, standard: false })).toBeNull();
    for (const event of ['kenshukai', 'shoreikai', 'team', 'pair', 'weekly', 'pro-year', 'toString']) expect(memoryGame({ ...input, event })).toBeNull();
    expect(Object.keys(MEMORY_EVENTS)).toEqual(['ryuo', 'meijin', 'today']);
  });

  it('番勝負は同じ札になり、1局ごとに相手が替わる対局は札を持たない', () => {
    const season = { id: 's1' };
    expect(seriesOf('ryuo', season, { kind: 'finals', phase: 'finals', gameNo: 1 })).toBe(seriesOf('ryuo', season, { kind: 'finals', phase: 'finals', gameNo: 4 }));
    expect(seriesOf('ryuo', season, { kind: 'finals' })).not.toBe(seriesOf('ryuo', { id: 's2' }, { kind: 'finals' }));
    expect(seriesOf('meijin', season, { kind: 'league' })).toBe('');
    expect(seriesOf('meijin', season, { kind: 'playoff' })).toBe('');
  });

  it('形の名前: 振り飛車は筋、居飛車は戦型・戦法・居飛車の順', () => {
    expect(gameForm(formation({ rook: '四間飛車', tactics: ['ノーマル四間飛車'] }), 'black')).toEqual(SHIKEN);
    expect(gameForm(formation({}, '一手損角換わり'), 'black')).toEqual(KAKU);
    expect(gameForm(formation({ tactics: ['原始棒銀'] }), 'black').form).toBe('棒銀');
    expect(gameForm(formation(), 'black')).toMatchObject({ rook: 'static', form: '居飛車' });
    expect(gameForm(formation({}, '相振り飛車'), 'black')).toMatchObject({ rook: 'ranging', form: '振り飛車' });
    // 相手が振っていても、自分の形は変わらない。
    expect(gameForm(formation({ rook: '中飛車' }, '', 'white'), 'black')).toMatchObject({ rook: 'static' });
  });
});

describe('研究してくるか', () => {
  const memory = (win = true) => rememberGame({}, 'p1', game({ win }));

  it('前の対局がなければ研究しない。決めたら、もう決め直さない', () => {
    const fresh = withResearch(pendingOf(), { event: 'ryuo', season: seasonOf(), memory: {} });
    expect(fresh).toMatchObject({ research: null, style: { id: 'old' } });
    expect(withResearch(fresh, { event: 'ryuo', season: seasonOf(), memory: memory() })).toBe(fresh);
  });

  it('勝った次の対局は必ず研究し、同じ一局なら何度決めても同じ。期の乱数は進めない', () => {
    for (let index = 0; index < 40; index += 1) {
      const season = seasonOf({ id: `s${index}` });
      const before = JSON.stringify(season);
      const first = withResearch(pendingOf(), { event: 'ryuo', season, memory: memory() });
      expect(first.research).toMatchObject(SHIKEN);
      expect(withResearch(pendingOf(), { event: 'ryuo', season, memory: memory() })).toEqual(first);
      expect(JSON.stringify(season)).toBe(before);
    }
  });

  it('負けた次の対局は、半分くらいの確率で研究する', () => {
    let count = 0;
    for (let index = 0; index < 400; index += 1) if (withResearch(pendingOf(), { event: 'meijin', season: seasonOf({ id: `s${index}` }), memory: memory(false) }).research) count += 1;
    expect(count).toBeGreaterThan(160);
    expect(count).toBeLessThan(240);
  });

  it('同じ番勝負の前の局なら、第何局かを言う', () => {
    const season = seasonOf();
    const pending = pendingOf({ kind: 'finals', phase: 'finals', gameNo: 3, label: '七番勝負 第3局' });
    const same = rememberGame({}, 'p1', game({ series: seriesOf('ryuo', season, pending), gameNo: 2 }));
    expect(memoryTip(withResearch(pending, { event: 'ryuo', season, memory: same }), same)).toBe('第2局の四間飛車を研究してきたみたい！');
    expect(memoryTip(withResearch(pending, { event: 'ryuo', season, memory: memory() }), {})).toBe('前の四間飛車を研究してきたみたい！');
  });

  it('選び直す作戦は、その棋士の使う戦法と囲いから出ない', () => {
    const forms = [SHIKEN, KAKU, { ...KAKU, battle: '矢倉', form: '矢倉' }, { ...KAKU, battle: '相掛かり', form: '相掛かり' }, { ...KAKU, battle: '', form: '棒銀' }, { ...KAKU, battle: '', form: '居飛車' }];
    for (let seed = 1; seed <= 60; seed += 1) {
      const opponent = opponentWith(seed, seed % 3 - 1);
      for (const color of /** @type {const} */ (['black', 'white'])) for (const form of forms) {
        const style = researchStyle(createRng(seed), opponent, color, /** @type {any} */ (form));
        const { usage } = opponent.repertoire;
        // 相手の振り飛車に対する居飛車(対抗形)は、使う戦法の表になくても、居飛車の棋士なら指す(pickOpeningの決まり)。
        expect(style.opening === 'ibisha' || style.opening in usage[color]).toBe(true);
        if (style.castle && usage.castles?.[style.opening]) expect(Object.keys(usage.castles[style.opening])).toContain(style.castle);
        if (form.rook === 'static') expect(style.opening).not.toBe('ibisha');
      }
    }
  });
});

describe('当たりと外れ', () => {
  const judge = (research, side, battle, ply, rookHome = true) => judgeResearch({ ...research, gameNo: 0, sameSeries: false }, { formation: formation(side, battle), color: 'black', ply, rookHome })?.kind ?? null;

  it('振り飛車の研究', () => {
    expect(judge(SHIKEN, { rook: '四間飛車' }, '', 8, false)).toBe('hit');
    expect(judge(SHIKEN, { rook: '三間飛車' }, '', 8, false)).toBe('miss');
    expect(judge(SHIKEN, {}, '', 8)).toBeNull();
    expect(judge(SHIKEN, {}, '角換わり', 12)).toBe('miss');
    expect(judge(SHIKEN, {}, '', 22)).toBe('miss');
    expect(judge(SHIKEN, {}, '', 22, false)).toBeNull();
    expect(judge(SHIKEN, {}, '', 30, false)).toBe('miss');
  });

  it('居飛車の研究', () => {
    expect(judge(KAKU, {}, '角換わり', 12)).toBe('hit');
    expect(judge(KAKU, {}, '矢倉', 12)).toBe('miss');
    expect(judge(KAKU, { rook: '四間飛車' }, '', 8, false)).toBe('miss');
    expect(judge(KAKU, {}, '', 20)).toBeNull();
    expect(judge(KAKU, {}, '', 30)).toBe('hit');
    const plain = { ...KAKU, battle: '', form: '居飛車' };
    expect(judge(plain, {}, '相掛かり', 10)).toBe('hit');
    expect(judge(plain, { rook: '中飛車' }, '', 10, false)).toBe('miss');
  });

  it('効くのは序盤だけで、もとの個性は変えない。もう上限の棋士は当たっても変わらない', () => {
    const base = getStrengthSearchSettings(20000);
    const character = { attack: 0, traits: [] };
    const situation = (phase) => /** @type {any} */ ({ phase, opponentRook: 'static', danger: false, kingDanger: false });
    const apply = (kind, phase) => applyCharacter(base, researchedCharacter(character, kind && { kind, ply: 8, form: '四間飛車' }), situation(phase), { skill: 0.5 });
    expect(apply('hit', 'opening')).not.toEqual(apply(null, 'opening'));
    expect(apply('miss', 'opening')).not.toEqual(apply(null, 'opening'));
    for (const phase of ['middle', 'endgame']) for (const kind of ['hit', 'miss']) expect(apply(kind, phase)).toEqual(apply(null, phase));
    expect(character).toEqual({ attack: 0, traits: [] });
    const full = { attack: 0, traits: [{ id: 'opening-study', degree: 2 }] };
    expect(researchedCharacter(full, { kind: 'hit', ply: 8, form: '' })).toBe(full);
    expect(researchedCharacter(null, null)).toBeNull();
  });

  it('対局の控えから戻す。戻した手数より後の判定は捨てる', () => {
    const study = { research: { ...SHIKEN, gameNo: 2, sameSeries: true }, verdict: { kind: 'hit', ply: 8, form: '四間飛車' }, said: 'hit', lesson: true };
    expect(repairStudy(JSON.parse(JSON.stringify(study)), 20)).toEqual(study);
    expect(repairStudy(study, 6)).toEqual({ ...study, verdict: null });
    expect(repairStudy({ research: 3, verdict: { kind: 'x' } }, 6)).toEqual({ research: null, verdict: null, said: '', lesson: false });
    expect(repairStudy(null, 6)).toBeNull();
  });
});

describe('言葉', () => {
  const research = { ...SHIKEN, gameNo: 0, sameSeries: false };
  const hit = /** @type {const} */ ({ kind: 'hit', ply: 8, form: '四間飛車' });
  const miss = /** @type {const} */ ({ kind: 'miss', ply: 8, form: '四間飛車' });

  it('始め・対局中・結果・観戦記', () => {
    expect(researchOpening(research)).toBe('前の四間飛車を研究してきたみたいだよ！');
    expect(verdictAdvice(research, hit).text).toContain('四間飛車を研究してきた');
    expect(verdictAdvice(research, miss).text).toContain('外したよ');
    expect(researchResult(research, hit, true)?.title).toBe('研究を破った');
    expect(researchResult(research, hit, false)?.title).toBe('相手の用意');
    expect(researchResult(research, miss, true)?.title).toBe('研究を外した');
    expect(researchResult(research, miss, false)).toBeNull();
    expect(researchResult(null, null, true)).toBeNull();
    const names = { user: 'あなた', opponent: '田中' };
    expect(researchArticle(research, hit, { ...names, win: true })).toBe('田中は前の四間飛車を研究してきたが、あなたは同じ形で押し切った。');
    expect(researchArticle(research, miss, { ...names, win: true })).toContain('それを外した');
    expect(researchArticle(research, hit, { ...names, win: false })).toContain('用意は実った');
    expect(researchArticle(research, miss, { ...names, win: false })).toBe('');
  });

  it('覚え書きは、研究がないときの札に出る。生かした印は1回だけ', () => {
    const lesson = { kind: 'left-free', text: '動かす前に、離れる駒を見る', ply: 40, move: '5三銀', label: '3組準決勝', at: 5 };
    const memory = rememberLesson({}, 'p1', lesson);
    expect(memoryTip(pendingOf(), memory)).toBe('前の感想戦: 動かす前に、離れる駒を見る');
    expect(memoryTip(pendingOf({ research }), memory)).toBe('前の四間飛車を研究してきたみたい！');
    expect(memoryTip(pendingOf(), {})).toBe('');
    expect(researchChip(pendingOf({ research }))).toBe('四間飛車を研究');
    expect(researchChip(pendingOf())).toBe('');
    const used = markLessonUsed(memory, 'p1');
    expect(used?.p1.lesson?.used).toBe(true);
    expect(markLessonUsed(/** @type {any} */ (used), 'p1')).toBeNull();
    expect(rememberLesson(/** @type {any} */ (used), 'p1', lesson).p1.lesson?.used).toBe(false);
  });

  it('名鑑の行は新しい順で、大会の名前を重ねない', () => {
    const memory = rememberGame(rememberGame({}, 'p1', game({ at: 1 })), 'p1', game({ at: 2, win: false, form: '矢倉' }));
    expect(memoryRows(memory, 'p1').games.map(({ label, win, form }) => [label, win, form])).toEqual([['竜王戦 3組準決勝', false, '矢倉'], ['竜王戦 3組準決勝', true, '四間飛車']]);
    expect(memoryRows(memory, 'nobody')).toEqual({ games: [], lesson: null });
    expect(gameLabel({ event: 'meijin', label: '名人戦 第1局' })).toBe('名人戦 第1局');
  });
});
