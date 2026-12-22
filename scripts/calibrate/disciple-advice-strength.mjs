// 師匠の教え(docs/design/disciple-mode-design.mdの51章)で強くなるか・似た局面に何回効くかを、理由で指す棋士どうしの自己対局で測る(51-4)。
// 同じ能力値・同じ熟練度のAとBが、2つの作戦を先後で入れ替えて指す。Aだけ、対局のあとに師匠が教える:
// その局でAが指した手のうち、定跡のあとで損の大きい順に--teach手まで、その局面で深く読んだ最善の手を教えにする(条件の札は全部入れたまま)。
// --advice offは教えない比べの組(同じ種)。教えの手を指した回数(同じ局面・似た局面)と、2つの組の勝率の差を見る。
// 使い方: npx vite-node scripts/calibrate/disciple-advice-strength.mjs -- [--advice on|off] [--games 16] [--level 25] [--mastery 40]
//   [--teach 3] [--nodes 400000] [--plies 160] [--budget 700] [--seed 1] [--out out.json]
// 本番と同じ定跡(定跡エディターの上書きデータを含む)で測るため、環境変数を立ててからモジュールを読む。
process.env.OPENING_GUIDE_EDITOR_OVERRIDES = '1';
const fs = await import('node:fs');
const { createNodeEngine } = await import('../lib/node-engine.mjs');
const { playEngineGame } = await import('../../src/core/ai/engine-game.mjs');
const { planCard, planSpec } = await import('../../src/core/disciple/disciple-plans.mjs');
const { addAdvice, adviceSpec } = await import('../../src/core/disciple/disciple-advice.mjs');
const { rankedCandidates } = await import('../../src/core/relay/relay-game.mjs');
const { STANDARD_SFEN, createGameRecord, appendUsiMove } = await import('../../src/board/game-state.ts');

const args = process.argv.slice(2);
const option = (key, fallback) => {
  const index = args.indexOf(`--${key}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const useAdvice = option('advice', 'on') !== 'off';
const games = Number(option('games', 16));
const level = Number(option('level', 25));
const mastery = Number(option('mastery', 40));
const teachPer = Number(option('teach', 3));
const studyNodes = Number(option('nodes', 400000));
const plies = Number(option('plies', 160));
const budget = Number(option('budget', 700));
const seedBase = Number(option('seed', 1));
const out = option('out', '');
const JUDGE_MARGIN = 500;
const PLANS = String(option('plans', 'ibisha+yagura,shiken+mino')).split(',').map((id) => planCard(id));

const engine = await createNodeEngine();
const search = async ({ moves, nodes, multiPv = 1, searchMoves }) => {
  engine.applyStrengthOptions({ multiPv: Math.max(1, multiPv) });
  await engine.setSearchThreads(1);
  engine.setPosition(`startpos${moves.length ? ` moves ${moves.join(' ')}` : ''}`);
  return engine.go({ nodes, maxTimeMs: 30000, ...(searchMoves ? { searchMoves } : {}) });
};
const levels = { reading: level, plan: level, steady: level, mate: level };

const book = {};
const rows = [];
let score = 0;
for (let game = 0; game < games; game += 1) {
  const aSide = game % 2 === 0 ? 'black' : 'white';
  const bSide = aSide === 'black' ? 'white' : 'black';
  const pair = Math.floor(game / 2) % 2 === 0 ? PLANS : [PLANS[1], PLANS[0]];
  const aPlan = pair[0];
  const bPlan = pair[1];
  const spec = {
    key: `advice-strength:${game}`, seed: (seedBase * 0x9e3779b1 + game * 7919) >>> 0, event: 'kenshukai', kind: 'game', label: '測定',
    thinkBudgetMs: budget,
    [aSide]: { id: 'a', name: 'A', level, kind: 'kenshukai', reasonRecord: true, reason: { levels, mastery, advice: useAdvice ? adviceSpec(book) : [] } },
    [bSide]: { id: 'b', name: 'B', level, kind: 'kenshukai', reason: { levels, mastery } },
    plans: { [aSide]: planSpec(aPlan, { steps: 1 }), [bSide]: planSpec(bPlan, { steps: 1 }) },
  };
  const started = Date.now();
  const seen = [];
  const result = await playEngineGame({ spec, search, onMove: (entry) => seen.push(entry), isCancelled: () => seen.length >= plies });
  const lastEval = Number(seen.at(-1)?.eval) || 0;
  const winner = result?.end?.winner ?? (lastEval >= JUDGE_MARGIN ? 'black' : lastEval <= -JUDGE_MARGIN ? 'white' : null);
  const point = !winner ? 0.5 : winner === aSide ? 1 : 0;
  score += point;
  const aEntries = seen.filter((_, index) => (index % 2 === 0 ? 'black' : 'white') === aSide);
  const taught = aEntries.filter((entry) => entry.d?.s === 'advice');
  const exact = taught.filter((entry) => entry.d?.x).length;
  const similar = taught.length - exact;
  const similarLoss = taught.filter((entry) => !entry.d?.x).map((entry) => Number(entry.loss) || 0);
  // 師匠が教える: Aの手のうち定跡のあとで損の大きい順にteachPer手。その局面で深く読んだ最善の手を教える。
  let added = 0;
  if (useAdvice) {
    const record = createGameRecord(STANDARD_SFEN);
    const positions = [];
    for (let index = 0; index < seen.length; index += 1) {
      const entry = seen[index];
      const mine = (index % 2 === 0 ? 'black' : 'white') === aSide;
      if (mine && entry.d?.s !== 'book' && entry.d?.s !== 'advice') positions.push({ index, sfen: record.position.sfen, loss: Number(entry.loss) || 0, moves: seen.slice(0, index).map((item) => item.move) });
      if (!appendUsiMove(record, entry.move)) break;
    }
    for (const pick of positions.filter((item) => item.loss >= 100).sort((a, b) => b.loss - a.loss).slice(0, teachPer)) {
      const deep = await search({ moves: pick.moves, nodes: studyNodes, multiPv: 1 });
      const best = rankedCandidates(deep)[0]?.move ?? null;
      if (best && addAdvice(book, { sfen: pick.sfen, usi: best, game: String(game) })) added += 1;
    }
  }
  const row = { game, aSide, aPlan: aPlan.id, point, plies: seen.length, exact, similar, similarLoss, added, advice: book.advice?.length ?? 0, seconds: Math.round((Date.now() - started) / 1000) };
  rows.push(row);
  console.log(`${game + 1}/${games} A=${aSide} ${aPlan.label} ${point === 1 ? '勝' : point === 0 ? '負' : '分'} ${seen.length}手 教えの手 同じ局面${exact}・似た局面${similar}（損${similarLoss.join(',') || '-'}） 教えた${added} 教え${row.advice} ${row.seconds}秒  累計${score}/${game + 1}`);
}
const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
console.log(`師匠の教え${useAdvice ? 'あり' : 'なし'}: Aの勝率 ${Math.round((score / games) * 100)}%（${games}局） 教えの手 同じ局面${sum('exact')}・似た局面${sum('similar')}`);
if (out) fs.writeFileSync(out, JSON.stringify({ useAdvice, games, level, mastery, teachPer, rows, score }));
process.exit(0);
