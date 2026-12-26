import { describe, expect, it } from 'vitest';
import {
  FRIENDLY_FORMS, FRIENDLY_KEY, FRIENDLY_PLIES, activeFriendly, beginFriendly, emptyFriendly, friendlyFact, friendlyForms, friendlyPerson, friendlyTally, loadFriendly, recordFriendly, repairFriendly,
  saveFriendly,
} from './friendly.mjs';
import { friendlyPart } from './parts/friendly.mjs';
import { createRoster } from './ryuo/ryuo-roster.mjs';
import { seasonPlayerOf } from './ryuo/ryuo.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const member = Object.values(roster.players).find((player) => !player.story && player.repertoire?.usage);
const { id } = member;
const settings = { difficulty: 9, world: 20, hintLimit: 2, undoLimit: 1, coachLevel: 'encourage' };
const begin = (state = emptyFriendly(), options = {}) => beginFriendly(state, { roster, id, settings, userLevel: 20, seed: 7, ...options });
const forms = (state) => friendlyForms(member, friendlyPerson(state, id));

describe('好敵手に申し込む1局(docs/design/rival-design.mdの9章)', () => {
  it('相手の強さと棋風は公式戦と同じ換算で、助けの数は渡した設定のまま', () => {
    const { run } = begin();
    const official = seasonPlayerOf(roster, id, settings, 20);
    expect(run.players[id]).toMatchObject({ level: official.level, character: official.character });
    expect(run.settings).toMatchObject({ hintLimit: 2, undoLimit: 1, coachLevel: 'encourage' });
    expect(run.pending.style.opening).toBeTruthy();
    expect(run.pending.stakes.goal).toBe('非公式は初めて');
    expect(begin(emptyFriendly(), { official: '2勝3敗' }).run.pending.stakes.goal).toBe('公式2勝3敗・非公式は初めて');
  });

  it('名簿は書き換えない(昇級・羽音の強さ・通算に響かない)', () => {
    const before = JSON.stringify(roster);
    recordFriendly(begin(), 'win', 80);
    expect(JSON.stringify(roster)).toBe(before);
  });

  it('おまかせなら前の公式戦を研究してくる。形を頼んだら、研究はせずその形で指す', () => {
    const memory = { [id]: { games: [{ at: 1, event: 'ryuo', label: '1回戦', series: '', gameNo: 0, rook: 'ranging', rookName: '四間飛車', battle: '', form: '四間飛車', win: true }], lesson: null } };
    expect(begin(emptyFriendly(), { memory }).run.pending.research).toMatchObject({ form: '四間飛車' });
    for (const { id: form } of forms(emptyFriendly())) {
      const { pending } = begin(emptyFriendly(), { memory, form }).run;
      expect(pending.style.opening).toBe(form);
      expect(pending.research).toBeNull();
    }
    // その人が使わない形は頼めない。
    expect(begin(emptyFriendly(), { form: 'unknown' }).run.form).toBe('');
  });

  it('手の内は得意な3つ。40手指すか勝てば埋まり、すぐの投了では埋まらない', () => {
    expect(forms(emptyFriendly())).toHaveLength(FRIENDLY_FORMS);
    const [first] = forms(emptyFriendly());
    const quick = recordFriendly(begin(emptyFriendly(), { form: first.id }), 'loss', FRIENDLY_PLIES - 1);
    expect(quick.line).toBe('');
    expect(forms(quick.state)[0].mark).toBe('');
    const met = recordFriendly(begin(quick.state, { form: first.id }), 'loss', FRIENDLY_PLIES);
    expect(met.line).toBe(`${first.label}を受けて立った。手の内 1/3`);
    const won = recordFriendly(begin(met.state, { form: first.id }), 'win', 20);
    expect(won.line).toBe(`${first.label}に勝った。手の内 1/3`);
    // 勝った形に、あとで負けても○のまま。
    const again = recordFriendly(begin(won.state, { form: first.id }), 'loss', 90);
    expect(again).toMatchObject({ line: '' });
    expect(forms(again.state)[0].mark).toBe('won');
    expect(friendlyTally(again.state)).toBe('非公式 1勝3敗（公式の通算には入れません）');
  });

  it('3つとも受けると、対局のあとで聞いた話が1つ分かり、得意な形が入れ替わっても消えない', () => {
    let state = emptyFriendly();
    let line = '';
    for (const { id: form } of forms(state)) ({ state, line } = recordFriendly(begin(state, { form }), 'loss', 60));
    const fact = friendlyFact(member, friendlyPerson(state, id));
    expect(fact).toBeTruthy();
    expect(line).toBe(`手の内を全部受けて立った。${fact}`);
    const changed = { ...member, repertoire: { ...member.repertoire, usage: { black: { mukai: 100 }, white: { mukai: 100 }, castles: {} } } };
    expect(friendlyFact(changed, friendlyPerson(state, id))).toBe(fact);
  });

  it('手番は1局ごとに入れ替わり、千日手は先後を入れ替えて指し直す', () => {
    const first = begin();
    const { color } = first.run.pending;
    const next = begin(recordFriendly(first, 'loss', 60).state);
    expect(next.run.pending.color).not.toBe(color);
    const replay = friendlyPart.record(first, 'draw', {});
    expect(replay.replay).toBe(true);
    expect(replay.state.run.pending.color).not.toBe(color);
    expect(friendlyPerson(replay.state, id)).toMatchObject({ wins: 0, losses: 0 });
  });

  it('保存して読み直せる。壊れた行は捨てる', () => {
    const data = new Map();
    const storage = /** @type {any} */ ({ getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) });
    const state = begin(recordFriendly(begin(), 'win', 80).state);
    saveFriendly(storage, state);
    expect(loadFriendly(storage)).toEqual(JSON.parse(JSON.stringify(state)));
    data.set(FRIENDLY_KEY, '{こわれた');
    expect(loadFriendly(storage)).toEqual(emptyFriendly());
    const broken = repairFriendly({ people: { a: 3, b: { wins: -1, losses: 2, forms: { mukai: 'won', x: 'won', yagura: 9 }, color: 'red' } }, run: { opponentId: 'a', players: {} } });
    expect(broken).toEqual({ people: { b: { wins: 0, losses: 2, forms: { mukai: 'won' }, known: false, color: '' } }, run: null });
    expect(activeFriendly(broken)).toBeNull();
  });
});
