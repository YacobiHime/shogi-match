import { describe, expect, it } from 'vitest';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { HANANE, YOSHIHIKO } from '../ryuo/ryuo-story.mjs';
import { PAIR_ORDER, isOurSeat, lastPlyOf, pairSeat, pairSeats, pairUndoPlies } from './pair-seats.mjs';
import { PAIR_LINKS, pairLink, pairLinkText } from './pair-link.mjs';
import { PAIR_SEARCH, choosePairMove, followScore, pairLossLimit, pairMateLevel, plainBalance, setupScore } from './pair-choice.mjs';
import { strengthValueOfLevel, thinkPairMove } from './pair-think.mjs';
import { PAIR_KEY, beginPair, describePair, emptyPairState, loadPair, pairLabel, pairRecord, recordPairGame, savePair } from './pair-cup.mjs';
import { PAIR_LINES, pairLine } from '../../../data/pair-lines.mjs';
import { parseSfenState } from '../../rules/piece-movement.mjs';
import { awardText } from '../season-award.mjs';
import { pairPart } from '../parts/pair.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const begin = (options = {}) => beginPair(emptyPairState(), { kind: 'cup', partner: 'yakobihime', roster, world: { difficulty: 9, world: 20 }, userLevel: 20, seed: 7, ...options });

describe('ペア将棋の手番(docs/design/pair-shogi-design.md)', () => {
  it('先手なら1手目、後手なら2手目があなた。ペアの中ではいつもあなたが先', () => {
    expect([0, 1, 2, 3, 4].map((ply) => pairSeat(ply, 'black'))).toEqual(['user', 'rival1', 'mate', 'rival2', 'user']);
    expect([0, 1, 2, 3, 4].map((ply) => pairSeat(ply, 'white'))).toEqual(['rival1', 'user', 'rival2', 'mate', 'rival1']);
    for (const color of /** @type {const} */ (['black', 'white'])) {
      expect([...pairSeats(color)].sort()).toEqual([...PAIR_ORDER].sort());
      for (let ply = 0; ply < 12; ply += 1) expect(isOurSeat(pairSeat(ply, color))).toBe((ply % 2 === 0) === (color === 'black'));
    }
  });

  it('それぞれの最後の手と、待ったで戻す手数が分かる', () => {
    expect(lastPlyOf(0, 'black', 'user')).toBe(0);
    expect(lastPlyOf(6, 'black', 'user')).toBe(5);
    expect(lastPlyOf(6, 'black', 'mate')).toBe(3);
    expect(lastPlyOf(6, 'white', 'mate')).toBe(4);
    // あなたの番(4手指したあと)なら4手、相棒の番(2手)なら2手戻すと、あなたの前の手番になる。
    expect(pairUndoPlies(4, 'black')).toBe(4);
    expect(pairUndoPlies(2, 'black')).toBe(2);
    expect(pairUndoPlies(0, 'black')).toBe(0);
    expect(pairUndoPlies(1, 'white')).toBe(0);
    for (const color of /** @type {const} */ (['black', 'white'])) for (let ply = 2; ply < 20; ply += 1) {
      const back = pairUndoPlies(ply, color);
      if (back) expect(pairSeat(ply - back, color)).toBe('user');
    }
  });
});

describe('ペア将棋の連携', () => {
  /** 先手の飛車(2八)と歩(2四)。後手の角が3三、歩が2三。 */
  const link = (sfenBefore, usi, extra = {}) => pairLink({ sfenBefore, usi, partnerMove: '', rivalMove: '9c9d', ...extra })?.id ?? '';

  it('仲間がねらった駒を取ると「ねらいどおり」。相手がいま動かした駒を取るだけなら数えない', () => {
    // 先手の銀(4五)が3四の銀をねらい、先手の飛車(3八)で取る。
    const sfen = '4k4/9/9/6s2/5S3/9/9/6R2/4K4 b - 1';
    expect(link(sfen, '3h3d', { partnerMove: '5f4e' })).toBe('aim');
    expect(link(sfen, '3h3d', { partnerMove: '5f4e', rivalMove: '4c3d' })).toBe('');
    // 仲間の駒の利きがなければ、つながりではない。
    expect(link('4k4/9/9/6s2/9/8S/9/6R2/4K4 b - 1', '3h3d', { partnerMove: '1g1f' })).toBe('');
  });

  it('取り返されて損をする手は「ねらいどおり」にしない', () => {
    // 3四の歩を、守りの銀がいるのに飛車で取る。
    const sfen = '4k4/9/5s3/6p2/5S3/9/9/6R2/4K4 b - 1';
    expect(link(sfen, '3h3d', { partnerMove: '5f4e' })).toBe('');
    expect(link(sfen, '4e3d', { partnerMove: '5f4e' })).toBe('carry');
  });

  it('仲間の駒を続けて動かし、取る・成る・王手なら「つないだ」。ただ進めただけなら数えない', () => {
    expect(link('4k4/9/9/9/5S3/9/9/9/4K4 b - 1', '4e4d', { partnerMove: '5f4e' })).toBe('');
    expect(link('4k4/9/5S3/9/9/9/9/9/4K4 b - 1', '4c4b+', { partnerMove: '5d4c' })).toBe('carry');
  });

  it('ただで取られる仲間の駒を守ると「かばった」。歩や、もともと守られている駒では数えない', () => {
    // 先手の銀(5五)が後手の飛車(5三の筋)に当たっている。5九の玉では守れない。
    const sfen = '4k4/9/4r4/9/4S4/9/9/7R1/4K4 b G 1';
    expect(link(sfen, 'G*5f', { partnerMove: '4f5e' })).toBe('save');
    expect(link(sfen.replace('4S4', '4P4'), 'G*5f', { partnerMove: '5f5e' })).toBe('');
    expect(link('4k4/9/4r4/9/4S4/4G4/9/7R1/4K4 b G 1', 'G*4f', { partnerMove: '4f5e' })).toBe('');
  });

  it('相棒が待っていた手を指すと「読みが合った」。序盤と、ただの取り返しでは数えない', () => {
    const sfen = '4k4/9/9/6s2/9/8S/9/6R2/4K4 b - 1';
    expect(link(sfen, '3h3d', { partnerMove: '1g1f', expected: '3h3d', ply: 40 })).toBe('mind');
    expect(link(sfen, '3h3d', { partnerMove: '1g1f', expected: '3h3d', ply: 8 })).toBe('');
    expect(link(sfen, '3h3d', { partnerMove: '1g1f', expected: '3h3d', ply: 40, rivalMove: '3c3d' })).toBe('');
    // 静かな手は、ほめる理由が見えないので数えない。
    expect(link(sfen, '3h2h', { partnerMove: '1g1f', expected: '3h2h', ply: 40 })).toBe('');
  });

  it('詰みを仲間の駒が支えていれば「二人で詰み」', () => {
    // 5三の歩が5二の金を支える頭金。
    expect(link('4k4/9/4P4/9/9/9/9/9/4K4 b G 1', 'G*5b', { partnerMove: '5d5c', checkmate: true })).toBe('mate');
    expect(link('4k4/9/4P4/9/9/9/9/9/P3K4 b G 1', 'G*5b', { partnerMove: '9h9i', checkmate: true })).toBe('');
  });

  it('札の言葉は、指した人で言い分ける', () => {
    expect(pairLinkText('aim', 'user', '羽音')).toEqual({ label: 'ねらいどおり', line: '羽音がねらった駒を取った' });
    expect(pairLinkText('aim', 'mate', '羽音').line).toBe('あなたがねらった駒を取った');
    for (const id of /** @type {const} */ (['mate', 'mind', 'aim', 'carry', 'save'])) expect(PAIR_LINKS[id].label).toBeTruthy();
  });
});

describe('ペア将棋の相棒の指し方', () => {
  const cp = (rank, move, value, pv = [move]) => ({ rank, move, score: { type: 'cp', value }, pv });
  // 先手の銀(4五、あなたが動かした)が3四の銀をねらっている。先手の飛車は3八。
  const sfen = '4k4/9/9/6s2/5S3/9/P8/6R2/4K4 b - 1';

  it('羽音はもとの手を指し、百花はあなたのねらいの続きを選ぶ', () => {
    const candidates = [cp(1, '9g9f', 200), cp(2, '3h3d', 150), cp(3, '5i5h', 100)];
    const input = { level: 25, sfen, base: '5i5h', candidates, userMove: '5f4e' };
    expect(choosePairMove({ ...input, partner: 'hanane' }).move).toBe('5i5h');
    expect(choosePairMove({ ...input, partner: 'momoka' })).toMatchObject({ move: '3h3d', reason: 'follow-capture', loss: 50 });
  });

  it('上限より損な手は、上限の中でいちばん損な手に抑える(いちばん良い手に替えると、相棒だけで勝ってしまう)', () => {
    const limit = pairLossLimit(25);
    const candidates = [cp(1, '9g9f', 900), cp(2, '3h2h', 900 - limit + 10), cp(3, '5i5h', 900 - limit - 200)];
    expect(choosePairMove({ partner: 'hanane', level: 25, sfen, base: '5i5h', candidates })).toMatchObject({ move: '3h2h', capped: true });
    // 上限の中の手は、いちばん良くなくても、そのまま指す。
    expect(choosePairMove({ partner: 'hanane', level: 25, sfen, base: '3h2h', candidates })).toMatchObject({ move: '3h2h', capped: false });
  });

  it('見て分かる悪手(駒をただで取られる)は、損が上限の中でも指さない', () => {
    // 先手の飛車(3八)を3四の銀の前(3五)へ出すと、ただで取られる。
    const { board } = parseSfenState(sfen);
    expect(plainBalance(board, 'black', '3h3e')).toBeLessThan(-900);
    expect(plainBalance(board, 'black', '3h3d')).toBeGreaterThan(0);
    const candidates = [cp(1, '9g9f', 400), cp(2, '5i5h', 300), cp(3, '3h3e', -300)];
    for (const partner of ['hanane', 'momoka', 'yakobihime']) {
      expect(choosePairMove({ partner, level: 6, sfen, base: '3h3e', candidates, userMove: '5f4e' }).move, partner).not.toBe('3h3e');
    }
  });

  it('詰みがあれば指し、詰まされる手はほかの手があるかぎり選ばない', () => {
    const mate = [{ rank: 1, move: '3h3d', score: { type: 'mate', value: 3 }, pv: ['3h3d'] }, cp(2, '9g9f', 2000)];
    expect(choosePairMove({ partner: 'yakobihime', level: 10, sfen, base: '9g9f', candidates: mate })).toMatchObject({ move: '3h3d', reason: 'mate' });
    const mated = [cp(1, '9g9f', -900), { rank: 2, move: '5i5h', score: { type: 'mate', value: -2 }, pv: ['5i5h'] }];
    expect(choosePairMove({ partner: 'hanane', level: 10, sfen, base: '5i5h', candidates: mated }).move).toBe('9g9f');
  });

  it('作戦の次の手は、損が小さければ百花とやこび姫が指す。羽音は自分の考えで指す', () => {
    const candidates = [cp(1, '9g9f', 60), cp(2, '5i5h', 40), cp(3, '3h2h', 20)];
    const input = { level: 25, sfen: '4k4/9/9/9/9/9/P8/6R2/4K4 b - 1', base: '9g9f', candidates, planMove: '3h2h' };
    expect(choosePairMove({ ...input, partner: 'momoka' })).toMatchObject({ move: '3h2h', reason: 'plan' });
    expect(choosePairMove({ ...input, partner: 'yakobihime' }).move).toBe('3h2h');
    expect(choosePairMove({ ...input, partner: 'hanane' }).move).toBe('9g9f');
  });

  it('やこび姫は、相手が応じたあとに、あなたの好手が残る手を選ぶ', () => {
    // 飛車を3八へ寄せると、相手が玉を動かしたあと、3四の銀が取れる。
    const board = parseSfenState('4k4/9/9/6s2/9/9/9/7R1/4K4 b - 1').board;
    expect(setupScore(board, 'black', ['2h3h', '5a6a', '3h3d'])).toMatchObject({ reason: 'setup-capture' });
    expect(setupScore(board, 'black', ['2h9h', '5a6a', '5i5h']).score).toBe(0);
    expect(setupScore(board, 'black', ['2h3h']).score).toBe(0);
  });

  it('百花の点は、あなたの駒が取られていれば0。あなたの駒を守る手は「守る」', () => {
    const { board } = parseSfenState('4k4/9/4r4/9/4S4/9/9/7R1/4K4 b G 1');
    expect(followScore(board, 'black', 'G*5f', '4f5e').reason).toBe('guard');
    expect(followScore(board, 'black', 'G*5f', '4f4e').score).toBe(0);
  });

  it('強さはあなたの近く。羽音がいちばん強く、損の上限は強いほど小さい', () => {
    expect(pairMateLevel('hanane', 20)).toBeGreaterThan(pairMateLevel('momoka', 20));
    expect(pairMateLevel('hanane', 50)).toBe(50);
    expect(pairMateLevel('momoka', 0)).toBeGreaterThanOrEqual(5);
    expect(pairLossLimit(5)).toBe(1000);
    expect(pairLossLimit(40)).toBe(250);
    expect(pairLossLimit(25)).toBeGreaterThan(250);
  });

  describe('相棒の1手(pair-think.mjs)', () => {
    const legalMoves = ['9g9f', '3h3d', '5i5h', '3h2h', '5i4h'];
    const input = { partner: 'hanane', level: 25, sfen, legalMoves, moveHistory: ['5f4e', '9c9d'], userMove: '5f4e', random: () => 0.5 };
    /** 読みの代わり。呼ばれた引数を控え、2つの読みが重ならないかも見る。 */
    const fake = (rows) => {
      const calls = [];
      let running = 0;
      const search = async (options) => {
        calls.push(options);
        running += 1;
        expect(running).toBe(1);
        await Promise.resolve();
        running -= 1;
        const candidates = rows.filter(({ move }) => !options.searchMoves || options.searchMoves.includes(move)).slice(0, options.multiPv);
        return { move: candidates[0]?.move, candidates };
      };
      return { calls, search };
    };

    it('エンジンが使えなければ、合法手から指す', async () => {
      const { move, expected } = await thinkPairMove({ ...input, search: null });
      expect(legalMoves).toContain(move);
      expect(expected).toBe('');
    });

    it('読みは1つずつ順に行い、候補から指す。あなたに指してほしい手は、読み筋の3手目', async () => {
      const { calls, search } = fake([cp(1, '3h3d', 300, ['3h3d', '5a5b', '3d3b+']), cp(2, '9g9f', 260), cp(3, '5i5h', 240)]);
      const result = await thinkPairMove({ ...input, partner: 'momoka', search, probe: async () => null });
      expect(result).toMatchObject({ move: '3h3d', reason: 'follow-capture', expected: '3d3b+' });
      expect(result.blunders).toEqual({ b: [], h: [] });
      // 最後の確かめの読みは、決めた数の候補と、決めた範囲の探索量。
      const last = calls.at(-1);
      expect(last.multiPv).toBe(PAIR_SEARCH.multiPv);
      expect(last.nodes).toBeGreaterThanOrEqual(PAIR_SEARCH.minNodes);
      expect(last.nodes).toBeLessThanOrEqual(PAIR_SEARCH.maxNodes);
    });

    it('読みが何も返さなくても、合法手を指す', async () => {
      const { move } = await thinkPairMove({ ...input, search: async () => null, probe: async () => null });
      expect(legalMoves).toContain(move);
    });

    it('強さの識別値は、Lvの設定から引く', () => {
      expect(strengthValueOfLevel(20)).not.toBe(strengthValueOfLevel(21));
      expect(strengthValueOfLevel(999)).toBe(strengthValueOfLevel(0));
    });
  });
});

describe('ペア杯', () => {
  it('4組8人が重ならない。相手の2人には、名鑑の値から呼び名が付く', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const { run } = begin({ seed });
      const ids = run.teams.flatMap(({ members }) => members);
      expect(new Set(ids).size).toBe(8);
      expect(run.pending.opponents).toEqual(run.teams[1].members);
      for (const id of run.teams.slice(1).flatMap(({ members }) => members)) expect(run.players[id].level).toBeGreaterThanOrEqual(0);
      expect(run.teams.slice(1).every(({ label }) => label)).toBe(true);
    }
  });

  it('羽音と組んでいるときは、羽音が相手に出ない。ほかの相棒なら、天鷺親子が反対の山にいることがある', () => {
    const stories = (partner) => Array.from({ length: 40 }, (_, seed) => Object.values(begin({ seed: seed + 1, partner }).run.players).map(({ story }) => story)).flat();
    expect(stories('hanane')).not.toContain(HANANE);
    expect(stories('momoka')).toContain(HANANE);
    expect(stories('momoka')).toContain(YOSHIHIKO);
  });

  it('準決勝に勝つと、反対の山の勝者と先後を入れ替えて決勝。決勝に勝つと優勝で、賞状は相棒との連名', () => {
    const first = begin();
    const text = JSON.stringify(first);
    const semi = pairPart.record(first, 'win', { pair: { links: 5, minds: 2 } });
    expect(JSON.stringify(first)).toBe(text);
    expect(semi.milestone).toMatchObject({ seal: '進' });
    const { run } = semi.state;
    expect(run.round).toBe(2);
    expect(['t2', 't3']).toContain(run.pending.teamId);
    expect(run.pending.color).not.toBe(first.run.pending.color);
    const final = pairPart.record(semi.state, 'win', { playerName: 'やこび', pair: { links: 3, minds: 0 } });
    expect(final.milestone).toMatchObject({ seal: '優', weight: 'big' });
    expect(final.awards).toHaveLength(1);
    expect(awardText(/** @type {any} */ (final.awards)[0])).toMatchObject({ title: 'ペア杯', prize: '優勝', notes: ['やこび姫と二人で', '連携八回'] });
    expect(pairRecord(final.state, 'yakobihime')).toEqual({ games: 2, wins: 2, bestLinks: 5, minds: 2, cups: 1 });
    expect(pairPart.ending(null, final.state)).toMatchObject({ done: true, doneText: 'ペア杯で優勝しました！' });
    expect(describePair(final.state)?.teams.find(({ you }) => you)).toMatchObject({ champion: true, out: false });
  });

  it('負けたら、ほかの組のどれかが優勝する', () => {
    const lost = recordPairGame(begin(), 'loss').state;
    expect(lost.run.phase).toBe('done');
    expect(['t1', 't2', 't3']).toContain(lost.run.result.champion);
    const view = describePair(lost);
    expect(view?.teams.filter(({ champion }) => champion)).toHaveLength(1);
    expect(view?.teams.find(({ you }) => you)?.out).toBe(true);
  });

  it('1局だけは、勝っても負けてもそこで終わる。相手のLvは今日の対局と同じ小さい差', () => {
    const state = begin({ kind: 'single' });
    expect(state.run.teams).toHaveLength(2);
    for (const outcome of /** @type {const} */ (['win', 'loss'])) expect(recordPairGame(state, outcome).state.run.phase).toBe('done');
    expect(pairPart.record(state, 'win').milestone).toBeNull();
    const levels = Object.values(state.run.players).map(({ level }) => level);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(3);
  });

  it('組の呼び名は、珍しい組み合わせを先に見る', () => {
    const player = (age, party, story) => ({ age, repertoire: { party }, story });
    expect(pairLabel(player(17, 'static', HANANE), player(43, 'both', YOSHIHIKO))).toBe('天鷺親子');
    expect(pairLabel(player(20, 'ranging'), player(50, 'ranging'))).toBe('若手とベテランのペア');
    expect(pairLabel(player(30, 'ranging'), player(35, 'ranging'))).toBe('振り飛車党のペア');
    expect(pairLabel(player(30, 'static'), player(35, 'both'))).toBe('なんでも指すペア');
  });

  it('保存は、読めなければはじめの形に戻る。次の相手の写しがない期は捨てる', () => {
    const box = new Map();
    const storage = /** @type {any} */ ({ getItem: (key) => box.get(key) ?? null, setItem: (key, value) => box.set(key, value) });
    expect(loadPair(storage)).toEqual(emptyPairState());
    const state = begin();
    savePair(storage, state);
    expect(loadPair(storage).run.pending).toEqual(state.run.pending);
    box.set(PAIR_KEY, '{');
    expect(loadPair(storage)).toEqual(emptyPairState());
    box.set(PAIR_KEY, JSON.stringify({ ...state, run: { ...state.run, players: {} } }));
    expect(loadPair(storage).run).toBeNull();
  });
});

describe('相棒の一言', () => {
  const REASONS = {
    yakobihime: ['setup-capture', 'setup-promote', 'setup-check', 'plan', 'mate', 'check', 'capture', 'defend', 'best'],
    hanane: ['mate', 'check', 'capture', 'defend', 'best'],
    momoka: ['follow-capture', 'follow-piece', 'follow-step', 'follow-aim', 'guard', 'plan', 'mate', 'check', 'capture', 'defend', 'best'],
  };
  it('3人とも、選ぶ理由ごとに、はじめから出る一言がある', () => {
    for (const [partner, reasons] of Object.entries(REASONS)) for (const key of [...reasons, 'start', 'win', 'loss']) {
      expect(PAIR_LINES[partner][key]?.some(({ from }) => from === 1), `${partner}:${key}`).toBe(true);
    }
  });
  it('読みが合った話は、その対局で本当に合ったときだけ言う', () => {
    const said = (minds) => [0, 1, 2, 3].map((seed) => pairLine('hanane', 'win', { level: 5, seed, minds })).join('');
    expect(said(0)).not.toContain('読みと何度か重なった');
    expect(said(2)).toContain('読みと何度か重なった');
  });
  it('羽音は「！」と敬語を使わない。だれも、指す升や手を言わない', () => {
    const all = (partner) => Object.values(PAIR_LINES[partner]).flat().map(({ text }) => text);
    for (const text of all('hanane')) expect(text).not.toMatch(/[！!]|です|ます/);
    for (const partner of Object.keys(PAIR_LINES)) for (const text of all(partner)) {
      expect(text).not.toMatch(/[1-9１-９][一二三四五六七八九]/);
      expect(text.length).toBeLessThanOrEqual(36);
    }
  });
});
