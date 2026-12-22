// 心得(docs/design/disciple-mode-design.mdの52-3のK4)が本局でどう効くかを、理由で指す棋士どうしの自己対局で測る(52-7)。
// 同じ能力値・同じ熟練度のAとBが、2つの作戦を先後で入れ替えて指す。Aにだけ心得を渡す(はじめは「端の桂は跳ねない」=
// 端の筋へ動かす、しかも桂を動かす、のよくない手の心得。確かさ1)。--rules offは渡さない比べの組(同じ種)。
// 数えるもの: Aの手のうち1つめの心得の印がすべて起きた手と、それ以外の歩の手(駒を取らない)、端の桂(端の筋へ跳ねる桂)と、
// 端でない桂(3七桂・7七桂など)の手の数、心得で手を変えた数・裏目の数、勝率。
// 使い方: npx vite-node scripts/calibrate/disciple-rule-strength.mjs -- [--rules on|off] [--games 16] [--level 25] [--mastery 40]
//   [--rule bad:edge,piece:N] [--plies 160] [--budget 700] [--seed 1] [--out out.json]
//   --ruleは「good:印,印」か「bad:印,印」。;で区切って2つ以上渡せる。
// 本番と同じ定跡(定跡エディターの上書きデータを含む)で測るため、環境変数を立ててからモジュールを読む。
process.env.OPENING_GUIDE_EDITOR_OVERRIDES = '1';
const fs = await import('node:fs');
const { createNodeEngine } = await import('../lib/node-engine.mjs');
const { playEngineGame } = await import('../../src/core/ai/engine-game.mjs');
const { planCard, planSpec } = await import('../../src/core/disciple/disciple-plans.mjs');
const { moveEffectKeys } = await import('../../src/core/rules/move-effects.mjs');
const { STANDARD_SFEN, createGameRecord, appendUsiMove } = await import('../../src/board/game-state.ts');

const args = process.argv.slice(2);
const option = (key, fallback) => {
  const index = args.indexOf(`--${key}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const useRules = option('rules', 'on') !== 'off';
const games = Number(option('games', 16));
const level = Number(option('level', 25));
const mastery = Number(option('mastery', 40));
const plies = Number(option('plies', 160));
const budget = Number(option('budget', 700));
const seedBase = Number(option('seed', 1));
const out = option('out', '');
const JUDGE_MARGIN = 500;
const PLANS = String(option('plans', 'ibisha+yagura,shiken+mino')).split(',').map((id) => planCard(id));
const rules = String(option('rule', 'bad:edge,piece:N')).split(';').filter(Boolean).map((text, index) => {
  const [dir, keys] = text.split(':').length > 2 ? [text.slice(0, text.indexOf(':')), text.slice(text.indexOf(':') + 1)] : text.split(':');
  return { id: `r${index + 1}`, good: dir === 'good', keys: keys.split(','), w: 1 };
});

const engine = await createNodeEngine();
const search = async ({ moves, nodes, multiPv = 1, searchMoves }) => {
  engine.applyStrengthOptions({ multiPv: Math.max(1, multiPv) });
  await engine.setSearchThreads(1);
  engine.setPosition(`startpos${moves.length ? ` moves ${moves.join(' ')}` : ''}`);
  return engine.go({ nodes, maxTimeMs: 30000, ...(searchMoves ? { searchMoves } : {}) });
};
const levels = { reading: level, plan: level, steady: level, mate: level };

const rows = [];
let score = 0;
for (let game = 0; game < games; game += 1) {
  const aSide = game % 2 === 0 ? 'black' : 'white';
  const bSide = aSide === 'black' ? 'white' : 'black';
  const pair = Math.floor(game / 2) % 2 === 0 ? PLANS : [PLANS[1], PLANS[0]];
  const spec = {
    key: `rule-strength:${game}`, seed: (seedBase * 0x9e3779b1 + game * 7919) >>> 0, event: 'kenshukai', kind: 'game', label: '測定',
    thinkBudgetMs: budget,
    [aSide]: { id: 'a', name: 'A', level, kind: 'kenshukai', reasonRecord: true, reason: { levels, mastery, rules: useRules ? rules : [] } },
    [bSide]: { id: 'b', name: 'B', level, kind: 'kenshukai', reason: { levels, mastery } },
    plans: { [aSide]: planSpec(pair[0], { steps: 1 }), [bSide]: planSpec(pair[1], { steps: 1 }) },
  };
  const started = Date.now();
  const seen = [];
  const result = await playEngineGame({ spec, search, onMove: (entry) => seen.push(entry), isCancelled: () => seen.length >= plies });
  const lastEval = Number(seen.at(-1)?.eval) || 0;
  const winner = result?.end?.winner ?? (lastEval >= JUDGE_MARGIN ? 'black' : lastEval <= -JUDGE_MARGIN ? 'white' : null);
  const point = !winner ? 0.5 : winner === aSide ? 1 : 0;
  score += point;
  // Aの桂の手を、端の筋かどうかで数える(駒を打つ手は数えない)。
  const record = createGameRecord(STANDARD_SFEN);
  let hit = 0;
  let pawn = 0;
  let edgeKnight = 0;
  let knight = 0;
  let ruled = 0;
  let changed = 0;
  let backfired = 0;
  for (let index = 0; index < seen.length; index += 1) {
    const entry = seen[index];
    const mine = (index % 2 === 0 ? 'black' : 'white') === aSide;
    if (mine) {
      const keys = moveEffectKeys(record.position.sfen, entry.move);
      // 1つめの心得の印がすべて起きた手(心得に当たる手)と、それ以外の歩の手(駒を取らない)。
      if (rules[0]?.keys.every((key) => keys.includes(key))) hit += 1;
      else if (keys.includes('piece:P') && !keys.includes('capture') && !entry.move.includes('*')) pawn += 1;
      if (keys.includes('piece:N') && !entry.move.includes('*')) {
        if (keys.includes('edge')) edgeKnight += 1;
        else knight += 1;
      }
      if (entry.d?.g) ruled += 1;
      if (entry.d?.b) changed += 1;
      if (entry.d?.u) backfired += 1;
    }
    if (!appendUsiMove(record, entry.move)) break;
  }
  const row = { game, aSide, aPlan: pair[0].id, point, plies: seen.length, hit, pawn, edgeKnight, knight, ruled, changed, backfired, seconds: Math.round((Date.now() - started) / 1000) };
  rows.push(row);
  console.log(`${game + 1}/${games} A=${aSide} ${pair[0].label} ${point === 1 ? '勝' : point === 0 ? '負' : '分'} ${seen.length}手 心得に当たる手${hit}・ほかの歩${pawn} 端の桂${edgeKnight}・ほかの桂${knight} 心得${ruled}（変えた${changed}・裏目${backfired}） ${row.seconds}秒  累計${score}/${game + 1}`);
}
const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
console.log(`心得${useRules ? 'あり' : 'なし'}: Aの勝率 ${Math.round((score / games) * 100)}%（${games}局） 心得に当たる手${sum('hit')}・ほかの歩${sum('pawn')} 端の桂${sum('edgeKnight')}・ほかの桂${sum('knight')} 心得${sum('ruled')}（変えた${sum('changed')}・裏目${sum('backfired')}）`);
if (out) fs.writeFileSync(out, JSON.stringify({ useRules, games, level, mastery, rules, rows, score }));
process.exit(0);
