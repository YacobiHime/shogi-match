// 画面の確認: はじめての人が、開いてから大会で1勝するまでの道を通し、段ごとの手間を数える(docs/design/first-play-design.mdの14章)。
// 3つの道(将棋を知らない人・ルールは分かる人・すぐ大会に出たい人)を、保存が空の状態から、画面のいちばん目立つボタンだけを押して進む。
// 段ごとに、押した回数・画面の数・新しく出た文字・待った時間・いちどに見えた選べるものを数える。
// 使い方(先に npm run build と node scripts/check/serve-static.mjs を起動しておく):
//   npx vite-node scripts/check/first-play-check.mjs -- [--sizes 390x664,390x844,1366x768] [--only はじめて,ルールは分かる,すぐ大会]
//     [--out <写真の置き場所>] [--json <書き出し先>] [--url http://127.0.0.1:8766/game.html]
// 教室の問題は、教室と同じ判定(tutorial-runner)で解いて盤を押す。対局は、はじめの6手だけ指し、終わりはあと1手で詰む所へ飛ぶ
// (数えるのは窓と札。対局そのものの長さは数えない)。
// 文字は、前の画面になかった分だけを数える。待ちは、次に押せるようになるまでの時間から、押すための最小の間を引いたもの。

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TUTORIAL_LESSONS } from '../../src/core/school/tutorial-curriculum.mjs';
import { attemptTutorialMove, createStepState, mateInOneMove, tutorialHint } from '../../src/core/school/tutorial-runner.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(name); } catch { /* 次を試す */ }
  }
  throw new Error('Playwrightが見つかりません。リポジトリの外に用意してください。');
}

const options = { sizes: '390x664,390x844,1366x768', out: join(tmpdir(), 'shogi-first-play'), url: 'http://127.0.0.1:8766/game.html', only: '', json: '' };
const args = process.argv.slice(2).filter((arg) => arg !== '--');
for (let i = 0; i < args.length; i += 2) options[args[i].replace(/^--/, '')] = args[i + 1];

/** 手前の窓か画面に見えている文字と、押せるもの。 */
function readScreen() {
  const vw = innerWidth;
  const vh = innerHeight;
  const FRONT = '[role=dialog], [role=alertdialog], [role=menu], .shogi-game__confirm, .shogi-game__result';
  const front = [[0.5, 0.5], [0.5, 0.3], [0.8, 0.3], [0.5, 0.7]].map(([x, y]) => document.elementFromPoint(vw * x, vh * y)?.closest(FRONT)).find(Boolean);
  const scope = front ?? document.querySelector('.shogi-game') ?? document.body;
  const at = (x, y) => (x >= 0 && y >= 0 && x < vw && y < vh ? document.elementFromPoint(x, y) : null);
  const choices = [...scope.querySelectorAll('button, a[href], summary, [role=button]')].filter((el) => {
    const box = el.getBoundingClientRect();
    if (!box.width || el.disabled || el.closest('[inert]') || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    const top = at(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(top) && (el.contains(top) || top.contains(el));
  }).length;
  // 押せない飾りの札も文字は読むので、見る間だけ当たり判定を付ける。
  const style = document.createElement('style');
  style.textContent = '*{pointer-events:auto!important}';
  document.head.append(style);
  const texts = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.replace(/\s+/g, '');
    const el = node.parentElement;
    if (!text || !el || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    if (el.closest('style, script, [inert], .board, .hand, .shogi-match-root, svg, rt, [aria-hidden="true"], [class*="sr-only"], [class$="__sr"]')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const seen = [...range.getClientRects()].some((box) => {
      const top = at(box.left + box.width / 2, box.top + box.height / 2);
      return Boolean(top) && (el.contains(top) || top.contains(el));
    });
    // 時計は読む文ではない。
    if (seen && !/^[\d:]+$/.test(text)) texts.push(text);
  }
  style.remove();
  return { choices, texts };
}

class Walk {
  constructor(page, tag) {
    this.page = page;
    this.tag = tag;
    this.rows = [];
    this.known = new Set();
    this.shots = 0;
    this.stage('開く');
  }

  /** 段を変える。 */
  stage(name) {
    this.row = { stage: name, taps: 0, screens: 0, chars: 0, waitMs: 0, choices: 0, lines: [] };
    this.rows.push(this.row);
  }

  wait(ms) { return this.page.waitForTimeout(ms); }

  /** いまの画面を読む。screenが真なら、新しい画面(窓・札)として数える。 */
  async read({ screen = false, shot = '' } = {}) {
    const { choices, texts } = await this.page.evaluate(readScreen);
    for (const text of texts) {
      if (this.known.has(text)) continue;
      this.known.add(text);
      this.row.chars += [...text].length;
      this.row.lines.push(text);
    }
    if (screen) {
      this.row.screens += 1;
      this.row.choices = Math.max(this.row.choices, choices);
    }
    if (shot) {
      this.shots += 1;
      await this.page.screenshot({ path: join(options.out, `${this.tag}-${String(this.shots).padStart(2, '0')}${shot}.png`) });
    }
  }

  /** 見えていて、ほかの窓や札に隠れていないもの(見えている範囲の外にあるものは、送れば見えるので含める)。 */
  find(target) {
    return this.page.evaluateHandle((target) => {
      const inFront = (el) => {
        const box = el.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return !top || el.contains(top) || top.contains(el);
      };
      const byText = /^[=~]/.test(target);
      const all = [...document.querySelectorAll(byText ? 'button, a, summary, [role=button]' : target)]
        .filter((el) => el.getBoundingClientRect().width && el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]') && !el.disabled);
      const list = byText ? all.filter((el) => (target[0] === '=' ? el.textContent.trim().startsWith(target.slice(1)) : el.textContent.includes(target.slice(1)))) : all;
      return list.filter(inFront).pop() ?? null;
    }, target);
  }

  async has(target) { return Boolean((await this.find(target)).asElement()); }

  /** targetsのどれかが出るまで待つ。待った時間を数える。出たものを返す。 */
  async until(targets, timeout = 20000) {
    const list = [targets].flat();
    const begin = Date.now();
    while (Date.now() - begin < timeout) {
      for (const target of list) {
        if (await this.has(target)) {
          this.row.waitMs += Math.max(0, Date.now() - begin - 50);
          return target;
        }
      }
      await this.wait(60);
    }
    throw new Error(`${this.row.stage}: ${list.join(' / ')} が出ない`);
  }

  async tap(target) {
    await this.until(target);
    const el = (await this.find(target)).asElement();
    if (!el) return;
    await el.evaluate((node) => node.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
    const box = await el.boundingBox();
    if (!box) return;
    const covered = await el.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return Boolean(top) && !node.contains(top) && !top.contains(node);
    });
    if (covered) { this.row.lines.push(`(隠れて押せない ${target})`); await el.evaluate((node) => node.click()); }
    else await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    this.row.lines.push(`▶押す ${await el.evaluate((node) => (node.textContent.trim() || node.getAttribute('aria-label') || '').replace(/\s+/g, '').slice(0, 30))}`);
    this.row.taps += 1;
    await this.wait(250);
  }

  /** 盤の升(5五なら55)。 */
  async square(square) {
    const index = (9 - Math.floor(square / 10)) + (square % 10 - 1) * 9;
    const box = await this.page.evaluate((index) => {
      const board = [...document.querySelectorAll('.board.operation')].filter((el) => el.children[0].getBoundingClientRect().width && el.checkVisibility({ visibilityProperty: true })).pop();
      const { left, top, width, height } = board.children[index].getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    }, index);
    await this.page.mouse.click(box.x, box.y);
    this.row.taps += 1;
    await this.wait(120);
  }

  /** 駒台の駒。heldは、いま持っている駒の種類(sfenの持ち駒から)。 */
  async hand(type, color, held) {
    const box = await this.page.evaluate(([type, color, held]) => {
      const area = [...document.querySelectorAll('.hand.operation')].filter((el) => el.checkVisibility({ visibilityProperty: true })).slice(-2)[color === 'black' ? 0 : 1];
      const boxes = [...area.children].slice(1).map((el) => el.getBoundingClientRect());
      const order = ['P', 'L', 'N', 'S', 'G', 'B', 'R'];
      // 広い駒台は、持っていない駒の場所も含めて7つ。詰める駒台は、持っている駒だけ(縦に並べるものは大きい駒から)。
      const shown = boxes.length === order.length ? order : order.filter((kind) => held.includes(kind));
      if (boxes.length > 1 && boxes.length < order.length && Math.abs(boxes[0].left - boxes[1].left) < 2) shown.reverse();
      const { left, top, width, height } = boxes[shown.indexOf(type)];
      // 小さい盤では駒の枠が駒台より縦に長いので、駒台に入っている分の真ん中を押す。
      const tray = area.getBoundingClientRect();
      const bottom = Math.min(top + height, tray.bottom);
      return { x: left + width / 2, y: (Math.max(top, tray.top) + bottom) / 2 };
    }, [type, color, held]);
    await this.page.mouse.click(box.x, box.y);
    this.row.taps += 1;
    await this.wait(120);
  }

  async usi(usi, color = 'black', sfen = '') {
    const at = (text) => Number(text[0]) * 10 + text.charCodeAt(1) - 96;
    if (usi[1] === '*') await this.hand(usi[0], color, (sfen.split(' ')[2] ?? '').replace(color === 'black' ? /[^A-Z]/g : /[^a-z]/g, '').toUpperCase());
    else await this.square(at(usi.slice(0, 2)));
    await this.square(at(usi.slice(2, 4)));
    await this.wait(150);
    const box = await this.page.evaluate((promote) => {
      const el = [...document.querySelectorAll(promote ? '.promote' : '.not-promote')].find((item) => item.getBoundingClientRect().width);
      const rect = el?.getBoundingClientRect();
      return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
    }, usi.endsWith('+'));
    if (box) { await this.page.mouse.click(box.x, box.y); this.row.taps += 1; await this.wait(120); }
  }
}

// ---- 教室

/** 動かす駒を、目標のマスまで運ぶ最短の手順(幅優先)。 */
function pathTo(step, state) {
  let line = [{ state, moves: [] }];
  const seen = new Set([state.sfen]);
  for (let depth = 0; depth < 4; depth += 1) {
    const next = [];
    for (const { state: now, moves } of line) {
      for (let file = 1; file <= 9; file += 1) {
        for (let rank = 1; rank <= 9; rank += 1) {
          const usi = `${now.square}${file}${String.fromCharCode(96 + rank)}`;
          let result;
          try { result = attemptTutorialMove(step, now, usi); } catch { continue; }
          if (result.outcome === 'correct') return [...moves, usi];
          if (result.outcome === 'wrong' || !result.state || seen.has(result.state.sfen)) continue;
          seen.add(result.state.sfen);
          next.push({ state: result.state, moves: [...moves, usi] });
        }
      }
    }
    line = next;
  }
  throw new Error('動かす道が見つからない');
}

/** 盤の課題を1つ解く。 */
async function solveBoard(walk, step) {
  let state = createStepState(step);
  if (step.type === 'move-piece') {
    for (const usi of pathTo(step, state)) await walk.usi(usi);
    return;
  }
  for (let i = 0; i < 40 && !state.solved; i += 1) {
    let usi = tutorialHint(step, state, 2).arrows[0] ?? '';
    if (!usi && step.anyDropOf) usi = `${step.anyDropOf}*3e`;
    if (!usi) usi = mateInOneMove(state.sfen);
    if (!usi) throw new Error(`解けない ${step.type}`);
    await walk.usi(usi, 'black', state.sfen);
    const result = attemptTutorialMove(step, state, usi);
    if (result.outcome === 'wrong') throw new Error(`まちがい ${usi}`);
    state = result.state;
    if (result.reply) await walk.wait(900);
  }
}

/** いまのレッスンの名前と、何番目のステップか。 */
const lessonAt = (walk) => walk.page.evaluate(() => {
  const track = document.querySelector('[data-tutorial-steps]');
  if (!track || !track.checkVisibility()) return null;
  const [, step] = /(\d+)\/\d+$/.exec(track.getAttribute('aria-label')) ?? [];
  return { title: document.querySelector('#shogi-tutorial-title').textContent.trim(), index: Number(step) - 1, clear: Boolean(document.querySelector('[data-stage-clear]')) };
});

/** 教室を、stopsのどれかが出るまで進む。レッスンの数を返す。 */
async function playLessons(walk, stops) {
  const done = new Set();
  let last = '';
  let changed = Date.now();
  const end = Date.now() + 900000;
  // 観戦(replay)と、問題集の問題(problem)は、道具では解けない。そのレッスンは飛ばし、飛ばした数を書く(その分は少なめに数える)。
  const beyond = (lesson) => lesson.steps.some(({ type }) => ['replay', 'problem', 'play', 'siege', 'castle-compare', 'attack-test'].includes(type));
  while (Date.now() < end) {
    for (const stop of stops) if (await walk.has(stop)) return done.size;
    const now = await lessonAt(walk);
    if (!now) { await walk.wait(80); walk.row.waitMs += 80; continue; }
    if (now.clear) {
      // 「クリア！」の札は、押せばすぐ進める。
      await walk.read({ screen: true });
      if (await walk.has('[data-stage-clear]')) await walk.tap('[data-stage-clear]').catch(() => {});
      continue;
    }
    const lesson = TUTORIAL_LESSONS.find(({ title }) => title === now.title);
    const step = lesson?.steps[now.index];
    if (!step) throw new Error(`教室: ${now.title} の ${now.index} が見つからない`);
    const key = `${lesson.id}:${now.index}`;
    if (key === last) {
      if (Date.now() - changed > 20000) throw new Error(`教室: ${now.title} の ${now.index + 1} で止まった`);
      // 図鑑の説明は、1つのステップが何枚かに分かれている。
      if (step.type === 'explain' && Date.now() - changed > 900) {
        changed = Date.now();
        await walk.read();
        await walk.tap('[data-tutorial-bubble]').catch(() => {});
        continue;
      }
      await walk.wait(80);
      walk.row.waitMs += 80;
      continue;
    }
    last = key;
    changed = Date.now();
    done.add(lesson.id);
    walk.row.steps = (walk.row.steps ?? 0) + 1;
    await walk.wait(280);
    if (beyond(lesson)) {
      walk.row.skipped = (walk.row.skipped ?? 0) + 1;
      await walk.read({ screen: true });
      await walk.tap('=スキップ');
      continue;
    }
    await walk.read({ screen: now.index === 0, shot: now.index === 0 && done.size <= 3 ? lesson.id : '' });
    if (step.type === 'explain') await walk.tap('[data-tutorial-bubble]');
    else if (step.type === 'choose') {
      await walk.tap(`=${step.options[step.answer]}`);
      await walk.read();
    } else {
      await solveBoard(walk, step);
      await walk.wait(250);
      await walk.read();
      // 格言の札は、押すと進む。
      if (await walk.has('[data-proverb-card]')) { await walk.read({ screen: true }); await walk.tap('[data-proverb-card]'); }
    }
  }
  throw new Error('教室が終わらない');
}

// ---- 対局

const PREFIX = 'yacobihime:shogi-match:';
/**
 * 平手から始まり、あと1手で詰む棋譜(終わりの手がつめの1手)。途中の局面から始めるとレーティングの対局に数えないので、棋譜ごと入れ替える。
 * 相手はでたらめに指した作り物(手はどれも合法)。
 */
const WON_GAME = {
  black: '7g7f 3c3d 2g2f 8c8d 7i7h 7a6b 2f2e 8d8e 4i5h 4a3b 6i7i 1c1d 8h2b 7c7d 2b1a 8b8d L*6h 5a4b 6g6f 1d1e 5i6i 6b7a B*2g 7d7e 7f7e 8d5d 1a2b+ 5d7d 2b3a 4b5b 3a3b 7d7c 2g6c+ 5b5a 3b4a'.split(' '),
  white: '1g1f 3c3d 7g7f 8c8d 2g2f 3a3b 3i4h 8d8e 2f2e 6a5b 6i7h 4a3a 9g9f 2b8h 3g3f 8h9i 2h2f L*4b 5i6h 4c4d 9f9e 5a4a 4h3i B*8c 3f3e 3d3e 2f5f 9i8h+ 5f3f 8h7i 6h5h 7i7h 3f3g 8c4g+ 5h5i 7h6i'.split(' '),
};
const snapshot = (walk) => walk.page.evaluate((prefix) => {
  const key = Object.keys(localStorage).find((name) => name.startsWith(prefix) && name.includes('%2F') && localStorage.getItem(name).includes('"startSfen"'));
  return key ? { key, value: JSON.parse(localStorage.getItem(key)) } : null;
}, PREFIX);
const isMyTurn = (walk) => walk.page.evaluate(() => /あなたの番/.test(document.querySelector('.shogi-game__header')?.textContent ?? ''));

/** 始まるまでの札を読み、はじめの6手を指す。対局のあいだに新しく出た文を数える。 */
async function openingMoves(walk) {
  await walk.read({ screen: true, shot: '対局の始まり' });
  const begin = Date.now();
  while (!await isMyTurn(walk) && Date.now() - begin < 25000) await walk.wait(60);
  walk.row.waitMs += Date.now() - begin;
  await walk.wait(400);
  await walk.read({ screen: true, shot: '対局' });
  const saved = await snapshot(walk);
  const color = saved?.value.activePlayerColor === 'white' ? 'white' : 'black';
  walk.row.level = await walk.page.evaluate(() => /Lv\.(\d+)/.exec(document.querySelector('.shogi-game')?.innerText.replace(/\d+級/g, ' ') ?? '')?.[1] ?? '');
  const flip = (usi) => usi.replace(/(\d)([a-i])/g, (_, file, rank) => `${10 - Number(file)}${String.fromCharCode(202 - rank.charCodeAt(0))}`);
  for (const usi of ['7g7f', '6g6f', '7i7h', '6i5h', '5g5f', '9g9f']) {
    await walk.usi(color === 'black' ? usi : flip(usi), color);
    const from = Date.now();
    while (!await isMyTurn(walk) && Date.now() - from < 25000) await walk.wait(60);
    await walk.wait(500);
    await walk.read();
  }
  await walk.read({ shot: '6手目' });
}

/** あと1手で詰む所へ飛んで勝つ。 */
async function win(walk) {
  const saved = await snapshot(walk);
  const color = saved.value.activePlayerColor === 'white' ? 'white' : 'black';
  await walk.page.evaluate(([key, value]) => sessionStorage.setItem('first-play-jump', JSON.stringify([key, value])), [saved.key, { ...saved.value, moves: WON_GAME[color].slice(0, -1), suspended: false }]);
  await walk.page.reload();
  await walk.page.waitForSelector('.shogi-game__board-shell .board.operation', { state: 'attached' });
  await walk.wait(1500);
  (await walk.page.evaluate(readScreen)).texts.forEach((text) => walk.known.add(text));
  await walk.usi(WON_GAME[color].at(-1), color);
}

/** 結果の窓から、いちばん目立つボタンだけを押して、stopsのどれかまで戻る。 */
async function afterWin(walk, stops, buttons) {
  await walk.until(['.shogi-game__result-panel', ...stops, ...buttons], 30000);
  for (let i = 0; i < 25; i += 1) {
    await walk.wait(1300);
    walk.row.waitMs += 1300;
    await walk.read({ screen: true, shot: '勝ったあと' });
    for (const stop of stops) if (await walk.has(stop)) return;
    const next = await walk.until([...stops, ...buttons], 20000);
    if (stops.includes(next)) { await walk.read({ screen: true, shot: '勝ったあと' }); return; }
    await walk.tap(next);
  }
  throw new Error('勝ったあとが終わらない');
}

const HOME = '[data-next]';
/** 対局の盤が出ているか(対局の準備やホームの後ろにある間は、見えない)。 */
const BOARD = '.shogi-game__board-shell .board.operation > :nth-child(41)';
/** 勝ったあとに、結果の窓より先に閉じるもの(物語の場面・賞状・お知らせ)。 */
const CLOSERS = [
  '[data-novel-skip-now]', '[data-novel-skip]', '[data-scene-skip]', '[data-milestone-close]', '[data-news-close]', '[data-guide-close]', '[data-award-close]',
];

/** 竜王戦の入口から、1局目を始めて、勝って、その次の画面まで。 */
async function firstTournamentWin(walk) {
  walk.stage('竜王戦の入口');
  await walk.until('[data-tournament-enter]');
  await walk.wait(500);
  await walk.read({ screen: true, shot: '竜王戦の入口' });
  await walk.tap('[data-tournament-enter]');
  walk.stage('次の相手');
  await walk.until('[data-tournament-play]');
  await walk.wait(500);
  await walk.read({ screen: true, shot: '次の相手' });
  await walk.tap('[data-tournament-play]');
  walk.milestone = totals(walk.rows);
  walk.stage('大会の1局目(6手)');
  await openingMoves(walk);
  walk.stage('初めて勝ったあと');
  await win(walk);
  await afterWin(walk, ['[data-tournament-play]'], [...CLOSERS, '=竜王戦へ戻る', '[data-live-finish]', '[data-live-skip]']);
}

const totals = (rows) => rows.reduce((sum, row) => ({
  taps: sum.taps + row.taps, screens: sum.screens + row.screens, chars: sum.chars + row.chars, waitMs: sum.waitMs + row.waitMs, choices: Math.max(sum.choices, row.choices),
}), { taps: 0, screens: 0, chars: 0, waitMs: 0, choices: 0 });

/** ホームの「つぎはこれ」が竜王戦を勧めるまで、勧められたものだけをする。 */
async function followNext(walk, { placement = 'beginner' } = {}) {
  for (let round = 1; round <= 12; round += 1) {
    walk.stage(`ホーム${round}`);
    await walk.until(HOME);
    await walk.wait(700);
    await walk.read({ screen: true, shot: `ホーム${round}` });
    const next = await walk.page.evaluate(() => [...document.querySelectorAll('[data-next]')].find((el) => el.getBoundingClientRect().width)?.dataset.next);
    walk.row.next = next;
    await walk.tap(HOME);
    if (next === 'tournament' || next === 'ryuo-entry') {
      if (await walk.until(['[data-tournament-enter]', '[data-tournament="ryuo"]']) !== '[data-tournament-enter]') {
        await walk.read({ screen: true, shot: '大会の選択' });
        await walk.tap('[data-tournament="ryuo"]');
      }
      return;
    }
    if (next === 'tutorial') await school(walk, round, placement);
    else if (next === 'match') await firstMatch(walk, round);
    else throw new Error(`知らない「つぎはこれ」 ${next}`);
    // 結果の窓や教室から、そのまま竜王戦の入口へ来ていれば終わり。
    if (await walk.has('[data-tournament-enter]')) return;
  }
}

/** 教室を、いちばん目立つボタンのとおりに進む。「次の章へ」しかなければ、ホームの勧めが変わる所(巻の終わり)で自分で戻る。 */
async function school(walk, round, placement) {
  walk.stage(`教室${round}`);
  if (await walk.until(['[data-placement="beginner"]', '[data-tutorial-steps]']) !== '[data-tutorial-steps]') {
    await walk.read({ screen: true, shot: 'どのくらい知ってる' });
    await walk.tap(`[data-placement="${placement}"]`);
  }
  walk.row.lessons = 0;
  const played = walk.rows.some((row) => row.stage.startsWith('対局'));
  for (let chapter = 0; chapter < 12; chapter += 1) {
    walk.row.lessons += await playLessons(walk, ['[data-chapter-clear]']);
    await walk.wait(400);
    await walk.read({ screen: true, shot: '章クリア' });
    // 教室が次の遊びへ送り出すボタンを出していれば、それを押す。
    if (await walk.has('[data-tutorial-exit]')) { await walk.tap('[data-tutorial-exit]'); break; }
    const over = await walk.page.evaluate((prefix) => {
      const lessons = JSON.parse(localStorage.getItem(`${prefix}tutorial:v1`))?.lessons ?? {};
      return { v1: Boolean(lessons['v1-c2-boss']), v2: Boolean(lessons['v2-c3-boss']) };
    }, PREFIX);
    if (played ? over.v2 : over.v1) { await walk.tap('=地図へ'); await walk.tap('.shogi-tutorial .shogi-dex__back'); break; }
    await walk.tap('[data-next-chapter]');
  }
  if (await walk.until([HOME, BOARD]) !== HOME) await firstMatch(walk, round, { started: true });
}

/** 自由対局を1局指して勝ち、ホームへ戻る。 */
async function firstMatch(walk, round) {
  walk.stage(`対局${round}(6手)`);
  await walk.until(BOARD);
  await openingMoves(walk);
  walk.stage(`対局${round}に勝ったあと`);
  await win(walk);
  await afterWin(walk, [HOME, '[data-tournament-enter]'], [...CLOSERS, '[data-result-tournament]', '=ホームへ']);
}

const ROUTES = {
  /** 将棋を知らない人: 「つぎはこれ」だけを押す。 */
  async はじめて(walk) {
    await followNext(walk);
    await firstTournamentWin(walk);
  },
  /** ルールは分かる人: ホームの「もう指せる人は」から1局指し、「つぎはこれ」に従う。 */
  async ルールは分かる(walk) {
    walk.stage('ホーム');
    await walk.until(HOME);
    await walk.wait(700);
    await walk.read({ screen: true, shot: 'ホーム' });
    await walk.tap('[data-next-sub]');
    walk.stage('対局の準備');
    const first = await walk.until(['.shogi-game__pregame-start', '[data-tournament-enter]', BOARD]);
    await walk.wait(500);
    if (first.includes('pregame')) {
      await walk.read({ screen: true, shot: '対局の準備' });
      await walk.tap('.shogi-game__pregame-start');
    }
    if (!first.includes('enter')) {
      await firstMatch(walk, 0);
      if (!await walk.has('[data-tournament-enter]')) await followNext(walk, { placement: 'rules' });
    }
    await firstTournamentWin(walk);
  },
  /** すぐ大会に出たい人: ホームの「大会」から竜王戦へ。 */
  async すぐ大会(walk) {
    walk.stage('ホーム');
    await walk.until(HOME);
    await walk.wait(700);
    await walk.read({ screen: true, shot: 'ホーム' });
    await walk.tap('[data-home-pillar="tournament"]');
    if (await walk.until(['[data-tournament="ryuo"]', '[data-tournament-enter]']) !== '[data-tournament-enter]') {
      walk.stage('大会の選択');
      await walk.wait(400);
      await walk.read({ screen: true, shot: '大会の選択' });
      await walk.tap('[data-tournament="ryuo"]');
    }
    await firstTournamentWin(walk);
  },
};

mkdirSync(options.out, { recursive: true });
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const report = [];
const seconds = (ms) => (ms / 1000).toFixed(1);
for (const size of options.sizes.split(',')) {
  const [width, height] = size.split('x').map(Number);
  for (const [name, route] of Object.entries(ROUTES)) {
    if (options.only && !options.only.split(',').includes(name)) continue;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000 });
    // 遊んでいる人の数を送らない。
    await context.route(/firestore|identitytoolkit|googleapis/, (request) => request.abort());
    await context.addInitScript(() => {
      const jump = sessionStorage.getItem('first-play-jump');
      if (!jump) return;
      sessionStorage.removeItem('first-play-jump');
      const [key, value] = JSON.parse(jump);
      localStorage.setItem(key, JSON.stringify(value));
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => console.log(size, name, 'PAGEERROR', error.message));
    const walk = new Walk(page, `${size}-${name}`);
    let failed = '';
    try {
      await page.goto(options.url);
      await walk.until(HOME, 30000);
      await route(walk);
    } catch (error) {
      failed = error.message.split('\n')[0];
      await walk.read({ shot: '止まった所' }).catch(() => {});
    }
    report.push({ size, name, failed, start: walk.milestone, all: totals(walk.rows), rows: walk.rows });
    console.log(`\n## ${name} ${size}${failed ? ` 止まった: ${failed}` : ''}`);
    console.log('| 段 | 押す | 画面 | 新しい文字 | 待ち(秒) | 選べるもの | ほか |\n|---|---|---|---|---|---|---|');
    for (const row of walk.rows) {
      const extra = [row.next && `つぎはこれ=${row.next}`, row.lessons && `レッスン${row.lessons}・${row.steps}ステップ${row.skipped ? `(うち${row.skipped}レッスンは飛ばした)` : ''}`, row.level && `Lv.${row.level}`].filter(Boolean).join('・');
      if (row.taps || row.screens || row.waitMs) console.log(`| ${row.stage} | ${row.taps} | ${row.screens} | ${row.chars} | ${seconds(row.waitMs)} | ${row.choices || ''} | ${extra} |`);
    }
    if (walk.milestone) console.log(`| **大会の1局目まで** | ${walk.milestone.taps} | ${walk.milestone.screens} | ${walk.milestone.chars} | ${seconds(walk.milestone.waitMs)} | ${walk.milestone.choices} | |`);
    await context.close();
  }
}
await browser.close();
if (options.json) writeFileSync(options.json, JSON.stringify(report, null, 1));
if (report.some(({ failed }) => failed)) process.exitCode = 1;
