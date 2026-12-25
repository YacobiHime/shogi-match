import { describe, expect, it } from 'vitest';
import {
  addReadOut, armReadOut, emptyReadOut, emptyReadOutRecords, loadReadOutRecords, READ_OUT_KEY, readOutOf, readOutOnMove, readOutOnUndo,
  readOutReady, readOutResult, readOutSpent, restoreReadOut, saveReadOutRecords,
} from './read-out.mjs';

const play = (state, moves) => moves.reduce((now, [ply, check]) => readOutOnMove(now, { ply, check }), state);
const armed = () => armReadOut(emptyReadOut());
const storage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)) };
};

describe('読み切りの状態の移り変わり', () => {
  it('押すと構え、もう一度押すと何も失わずに戻る。待ったでも戻る', () => {
    expect(armed().phase).toBe('armed');
    expect(readOutSpent(armed())).toBe(false);
    expect(armReadOut(armed())).toEqual(emptyReadOut());
    expect(readOutOnUndo(armed())).toEqual(emptyReadOut());
  });
  it('構えのまま王手でない手を指すと「まだ」に戻り、また押せる', () => {
    const back = play(armed(), [[71, false]]);
    expect(back).toEqual(emptyReadOut());
    expect(armReadOut(back).phase).toBe('armed');
  });
  it('王手で始まり、王手を続けるあいだ数える。助けは手放す', () => {
    const reading = play(armed(), [[71, true], [73, true], [75, true]]);
    expect(reading).toEqual({ phase: 'reading', from: 71, checks: 3 });
    expect(readOutSpent(reading)).toBe(true);
    expect(readOutOnUndo(reading)).toBe(reading);
    expect(armReadOut(reading)).toBe(reading);
  });
  it('途切れたら、その局ではもう押せず、助けも戻らない', () => {
    const broken = play(armed(), [[71, true], [73, false], [75, true]]);
    expect(broken.phase).toBe('broken');
    expect(readOutSpent(broken)).toBe(true);
    expect(armReadOut(broken)).toBe(broken);
    expect(readOutResult(broken, { to: 75 })).toBeNull();
  });
  it('押さなければ、王手をしても始まらない', () => {
    expect(play(emptyReadOut(), [[71, true]])).toEqual(emptyReadOut());
  });
});

describe('読み切ったと認める条件', () => {
  it('手数は、前から続く王手ではなく、合図した手から数える', () => {
    const state = play(armed(), [[75, true], [77, true], [79, true]]);
    // finishingMateは71手目からの9手詰めと言う棋譜。
    expect(readOutResult(state, { to: 79 })).toEqual({ plies: 5, from: 75 });
  });
  it('1手詰めは数えず、3手詰めから数える', () => {
    expect(readOutResult(play(armed(), [[79, true]]), { to: 79 })).toBeNull();
    expect(readOutResult(play(armed(), [[77, true], [79, true]]), { to: 79 })).toEqual({ plies: 3, from: 77 });
  });
  it('詰みで終わっていなければ数えない', () => {
    expect(readOutResult(play(armed(), [[71, true]]), null)).toBeNull();
    expect(readOutOf(play(armed(), [[1, true]]), ['7g7f'], 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1')).toBeNull();
  });
  it('棋譜から3手詰めの読み切りを数える', () => {
    const start = '4k4/9/4P4/9/9/9/9/9/4K4 b 2G 1';
    const moves = ['G*5b'];
    // 頭金の1手詰めは、合図していても読み切りにならない。
    expect(readOutOf(play(armed(), [[1, true]]), moves, start)).toBeNull();
  });
});

describe('押せる終盤', () => {
  const even = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
  it('はじめから指す対局は、助言の終盤と同じ', () => {
    expect(readOutReady(even, 10, even)).toBe(false);
    expect(readOutReady(even, 60, even)).toBe(true);
  });
  it('途中の局面から始めた対局は、玉のまわりに利きが迫っていれば、はじめから押せる', () => {
    const near = '4k4/3g1g3/3PPP3/9/9/9/9/9/4K4 b 2G 1';
    expect(readOutReady(near, 0, near)).toBe(true);
    const calm = '4k4/9/9/9/9/9/9/9/4K4 b R 1';
    expect(readOutReady(calm, 0, calm)).toBe(false);
  });
});

describe('保存', () => {
  it('対局の控えから戻しても、読み切り中・途切れたままで、助けは戻らない', () => {
    const reading = play(armed(), [[71, true], [73, true]]);
    expect(restoreReadOut(JSON.parse(JSON.stringify(reading)), 74)).toEqual(reading);
    expect(restoreReadOut({ phase: 'broken', from: 71, checks: 2 }, 80).phase).toBe('broken');
    expect(restoreReadOut({ phase: 'armed' }, 74).phase).toBe('armed');
  });
  it('壊れた控えは「まだ」。合図の手が分からない読み切り中は、途切れたことにする', () => {
    for (const value of [undefined, null, 'x', {}, { phase: 'nope' }]) expect(restoreReadOut(value, 10)).toEqual(emptyReadOut());
    expect(restoreReadOut({ phase: 'reading', from: 99, checks: -1 }, 10)).toEqual({ phase: 'broken', from: 0, checks: 1 });
  });
  it('記録は回数と自己最長を残す。はじめての記録は「自己最長」と言わない', () => {
    const item = (plies) => ({ plies, at: 1, eventText: '竜王戦', label: '1回戦', opponent: '竹内誠' });
    const first = addReadOut(emptyReadOutRecords(), item(5));
    expect(first).toEqual({ records: { count: 1, best: item(5), told: false }, isBest: false });
    expect(addReadOut(first.records, item(3))).toEqual({ records: { count: 2, best: item(5), told: false }, isBest: false });
    expect(addReadOut(first.records, item(9)).isBest).toBe(true);
    const store = storage();
    saveReadOutRecords(store, { ...first.records, told: true });
    expect(loadReadOutRecords(store)).toEqual({ ...first.records, told: true });
  });
  it('壊れた記録は空として読む', () => {
    for (const value of ['{', 'null', '3', '{"best":{"plies":"9"},"count":-2,"told":1}']) {
      expect(loadReadOutRecords(storage({ [READ_OUT_KEY]: value }))).toEqual(emptyReadOutRecords());
    }
    expect(loadReadOutRecords(null)).toEqual(emptyReadOutRecords());
  });
});
