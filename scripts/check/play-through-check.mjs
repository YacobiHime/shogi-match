// 画面の確認: スマホの大きさで1局を始めから終わりまで指して通し、対局中に出る札と終局のあとの続きを測って一覧にする
// (docs/design/stable-board-layout-design.mdの12章)。画面を1枚ずつ開いて見る点検はphone-size-check.mjs。
// 使い方(先に npm run build と node scripts/check/serve-static.mjs を起動しておく):
//   node scripts/check/play-through-check.mjs [--sizes 360x560,390x664,390x844,844x330] [--only 自由対局,竜王戦] [--seed seed.json]
//     [--out <写真の置き場所>] [--jobs 2] [--url http://127.0.0.1:8766/game.html] [--list]
// 道(--listで一覧)ごと・大きさごとに新しいブラウザの窓で通す。ボタンは指で触るのと同じ形(タップ)で押し、
// 画面の外や下に隠れていて押せなければ「進めない」と書く。
// 長い対局は、リロードで復元される保存を書き換えて、終わりぎわの局面から指す(jump)。
// 出たものは「見に行く所」で、誤りとは限らない。写真と合わせて判断する。見つけたものがあれば終了コード1。

import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { friendlyForms, friendlyPerson, emptyFriendly } from '../../src/core/events/friendly.mjs';
import { createRoster } from '../../src/core/events/ryuo/ryuo-roster.mjs';
import { CLIMAX_COACH_SIEGE, CLIMAX_OPPONENT_LINES } from '../../src/data/climax-voice-lines.mjs';
import { FIND_LINES } from '../../src/data/found-move-lines.mjs';
import { PARTNER_LINES } from '../../src/data/partner-lines.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(name); } catch { /* 次を試す */ }
  }
  throw new Error('Playwrightが見つかりません。リポジトリの外に用意してください。');
}

const options = { sizes: '360x560,390x664,390x844,844x330', out: join(tmpdir(), 'shogi-play-through'), url: 'http://127.0.0.1:8766/game.html', only: '', seed: '', jobs: '2' };
for (let i = 2; i < process.argv.length; i += 1) {
  const key = process.argv[i].replace(/^--/, '');
  if (key === 'list') options.list = true;
  else { options[key] = process.argv[i + 1]; i += 1; }
}
const PREFIX = 'yacobihime:shogi-match:';
/** はじめての案内・名前・「近くの遊び」を済ませた保存。 */
const FIRST = { 'welcome:v1': { choice: 'player', at: 1 }, 'player-name:v1': { name: 'やこび' }, 'home-near:v1': { all: true, seen: [] } };

/**
 * 画面の中で測る(12-3のめやす)。ページの中で動くので、外の値は使えない。
 * 窓(ダイアログ)が開いているときは、いちばん手前の窓の中だけを見る。
 */
function measure() {
  const found = [];
  const vw = innerWidth;
  const vh = innerHeight;
  const name = (el) => [el.tagName.toLowerCase(), ...[...el.classList].slice(0, 2)].join('.');
  const label = (el) => (el.textContent.trim() || el.getAttribute('aria-label') || '').replace(/\s+/g, '').slice(0, 14);
  const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !el.closest('[inert]');
  const related = (el, top) => Boolean(top) && (el.contains(top) || top.contains(el));
  const isMark = (el) => Boolean(el.closest('svg, .shogi-match-root, [aria-hidden="true"]'));
  /** 縦か横に送れる先祖。その中なら、いま画面の外でも送れば見える。 */
  const scroller = (el, axis) => {
    for (let up = el.parentElement; up; up = up.parentElement) {
      const style = getComputedStyle(up);
      if (axis === 'y' && /auto|scroll/.test(style.overflowY) && up.scrollHeight > up.clientHeight + 1) return up;
      if (axis === 'x' && /auto|scroll/.test(style.overflowX) && up.scrollWidth > up.clientWidth + 1) return up;
    }
    return null;
  };
  const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];
  const inView = ([x, y]) => x >= 0 && y >= 0 && x < vw && y < vh;

  const root = document.querySelector('.shogi-game') ?? document.body;
  // 窓が開いていれば、画面のまん中でいちばん手前にある窓の中だけを見る(後ろの画面のボタンは押せなくてよい)。
  const FRONT = '[role=dialog], [role=alertdialog], [role=menu], .shogi-game__confirm, .shogi-game__result';
  const front = [[0.5, 0.5], [0.5, 0.3], [0.8, 0.3], [0.5, 0.7]].map(([x, y]) => document.elementFromPoint(vw * x, vh * y)?.closest(FRONT)).find(Boolean);
  const scope = front ?? root;
  // 表示補助の束は、開いているあいだだけ盤に重なる(もう一度押すと閉じる)。
  const toolsOpen = Boolean(document.querySelector('.shogi-game__display-tools--collapsed[open]'));
  if (document.scrollingElement.scrollWidth > vw) found.push(`はみ出し 横${document.scrollingElement.scrollWidth}`);

  const texts = [];
  for (const el of scope.querySelectorAll('*')) {
    if (!shown(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) continue;
    const style = getComputedStyle(el);
    const size = `${Math.round(box.width)}x${Math.round(box.height)}`;
    const mid = middle(box);
    const top = inView(mid) ? document.elementFromPoint(...mid) : null;

    if (el.matches('button, summary, select, a[href], [role=button]') && style.pointerEvents !== 'none') {
      if (!inView(mid)) {
        if (!scroller(el, mid[1] < 0 || mid[1] >= vh ? 'y' : 'x')) found.push(`進めない 画面の外 ${name(el)}「${label(el)}」 上端${Math.round(box.top)}`);
        continue;
      }
      if (!related(el, top)) {
        // 送り窓の縁で切れているだけなら、送れば押せる。
        const pane = scroller(el, 'y') ?? scroller(el, 'x');
        const area = pane?.getBoundingClientRect();
        const cut = area && (mid[1] < area.top || mid[1] > area.bottom || mid[0] < area.left || mid[0] > area.right);
        const overlay = top?.closest(FRONT);
        let sticky = false;
        for (let up = top; up && !up.contains(el); up = up.parentElement) sticky ||= /sticky/.test(getComputedStyle(up).position);
        // 大会の地図は、表を開いているあいだ下に残してある(押せるのは「竜王への道」のとき)。
        if (el.closest('.ryuo-mountain') && document.querySelector('.ryuo-bracket')) continue;
        if (!cut && !sticky && !(overlay && !overlay.contains(el))) found.push(`重なり 下に隠れたボタン ${name(el)}「${label(el)}」 上に${top ? name(top) : 'なし'}`);
        continue;
      }
      const need = el.closest('.shogi-game__assist-actions, .shogi-game__header') ? 40 : 32;
      // 見た目が小さくても、疑似要素で押せる所を広げてあれば数えない(上下に続けて押せる高さを測る)。
      const pane = scroller(el, 'y')?.getBoundingClientRect();
      const span = () => {
        let total = 0;
        for (const way of [-1, 1]) {
          for (let step = 0; step < need; step += 2) {
            const y = mid[1] + way * step;
            // 送り窓の縁で切れている分は、送れば押せる。
            if (pane && (y < pane.top || y > pane.bottom)) return need;
            if (y < 0 || y >= vh || !related(el, document.elementFromPoint(mid[0], y))) break;
            total += 2;
          }
        }
        return total;
      };
      if (box.height < need - 0.5 && !el.disabled && span() < need - 2) found.push(`押しにくい ${name(el)} ${size}「${label(el)}」`);
    }
    if (el.matches('.shogi-radar:not(.shogi-radar--bare)') && box.width < 160) found.push(`潰れ チャート ${size}`);
    if (el.matches('.formation-thumb') && box.width < 60 && !el.closest('.shogi-game__opening-plan-card')) found.push(`潰れ 小さな盤 ${size}`);
    if (el.matches('.board-background') && box.width < Math.min(vw, vh) * 0.5) found.push(`潰れ 盤 ${size}`);
    if (/auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 4 && el.clientHeight < 110 && related(el, top)) {
      found.push(`潰れ 低い送り窓 ${name(el)} 高さ${el.clientHeight}/${el.scrollHeight}`);
    }

    const words = [...el.childNodes].filter((node) => node.nodeType === 3 && node.textContent.trim());
    if (!words.length || isMark(el) || el.closest('.shogi-game__sr-only, [class$="__sr"], rt')) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const area = range.getBoundingClientRect();
    if (!inView(middle(area))) continue;
    if (!related(el, document.elementFromPoint(...middle(area))) && style.pointerEvents !== 'none') continue;
    const px = parseFloat(style.fontSize);
    if (px < 10.45) found.push(`小さい字 ${name(el)} ${px.toFixed(1)}px「${label(el)}」`);
    // 「…」や行数の上限で切れた文と、はみ出しを隠す枠で切れた文。
    if (/hidden|clip/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth) found.push(`切れ ${name(el)} ${el.clientWidth}/${el.scrollWidth}「${label(el)}」`);
    else if (/hidden|clip/.test(style.overflowY) && el.scrollHeight > el.clientHeight + px * 0.5 && el.clientHeight) found.push(`切れ 縦 ${name(el)} ${el.clientHeight}/${el.scrollHeight}「${label(el)}」`);
    else {
      for (let up = el.parentElement; up && up !== scope; up = up.parentElement) {
        const outer = getComputedStyle(up);
        if (/auto|scroll/.test(outer.overflowY + outer.overflowX)) break;
        if (!/hidden|clip/.test(outer.overflowX + outer.overflowY)) continue;
        const frame = up.getBoundingClientRect();
        if (area.right > frame.right + 2 || area.bottom > frame.bottom + px * 0.4 || area.left < frame.left - 2 || area.top < frame.top - px * 0.4) {
          found.push(`切れ 枠 ${name(el)}「${label(el)}」 枠${name(up)}`);
        }
        break;
      }
    }
    // 1文字ずつ折り返した文(縦書きは除く)。
    const chars = words.map((node) => node.textContent.trim()).join('');
    if (chars.length >= 4 && style.writingMode === 'horizontal-tb' && area.width < px * 2.2 && area.height > px * 3.4) found.push(`切れ 1文字ずつの折り返し ${name(el)}「${label(el)}」`);
    if (style.position !== 'absolute' || el.closest('.shogi-game__dock, .shogi-game__summary, .shogi-game__header')) {
      // 送り窓の外の字は見えていないので、見えている分だけを比べる。
      const seen = { left: area.left, right: area.right, top: area.top, bottom: area.bottom };
      for (let up = el; up && up !== scope; up = up.parentElement) {
        const outer = getComputedStyle(up);
        if (!/auto|scroll|hidden|clip/.test(outer.overflowX + outer.overflowY)) continue;
        const frame = up.getBoundingClientRect();
        seen.left = Math.max(seen.left, frame.left); seen.right = Math.min(seen.right, frame.right);
        seen.top = Math.max(seen.top, frame.top); seen.bottom = Math.min(seen.bottom, frame.bottom);
      }
      texts.push({ el, area: seen, px });
    }
  }
  // 字どうしの重なり。
  for (let i = 0; i < texts.length; i += 1) {
    for (let j = i + 1; j < texts.length; j += 1) {
      const [a, b] = [texts[i], texts[j]];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.area.right, b.area.right) - Math.max(a.area.left, b.area.left);
      const h = Math.min(a.area.bottom, b.area.bottom) - Math.max(a.area.top, b.area.top);
      if (w > 6 && h > Math.min(a.px, b.px) * 0.6) found.push(`重なり 字 ${name(a.el)}「${label(a.el)}」と${name(b.el)}「${label(b.el)}」`);
    }
  }
  // 盤の升と持ち駒の上に、押せなくするものが乗っていないか(盤で指す場面だけ)。
  if (!front && !toolsOpen) {
    const covers = new Map();
    for (const cell of scope.querySelectorAll('.shogi-game__board-shell .operation > div')) {
      const box = cell.getBoundingClientRect();
      if (box.width < 4) continue;
      const mid = middle(box);
      if (!inView(mid)) { found.push('進めない 盤の升が画面の外'); break; }
      const top = document.elementFromPoint(...mid);
      if (top && !top.closest('.operation')) covers.set(name(top), (covers.get(name(top)) ?? 0) + 1);
    }
    for (const [cover, count] of covers) found.push(`重なり 盤の上に${cover} ${count}升`);
  }
  const kinds = new Map();
  for (const line of found) {
    const key = line.replace(/「[^」]*」/g, '').replace(/[\d.]+/g, '#');
    kinds.set(key, { line: kinds.get(key)?.line ?? line, count: (kinds.get(key)?.count ?? 0) + 1 });
  }
  return [...kinds.values()].map(({ line, count }) => (count > 1 ? `${line} ×${count}` : line));
}

/** 盤の目の大きさと位置(対局のあいだ動かないことを確かめる)。 */
const boardBox = () => {
  const box = document.querySelector('.shogi-game__board-shell .board-background')?.getBoundingClientRect();
  return box?.width ? [box.left, box.top, box.width].map((value) => Math.round(value)) : null;
};

/** 1つの道を1つの大きさで通す案内役。 */
class Walk {
  constructor(page, route, size) {
    this.page = page;
    this.tag = `${size.join('x')}-${route}`;
    this.lines = [];
    this.seen = new Set();
    this.board = null;
    this.shots = 0;
  }

  note(place, line) {
    // 同じ道で何度も出る同じ指摘は、最初の1回だけ書く。
    const key = line.replace(/「[^」]*」/g, '').replace(/[\d.]+/g, '#');
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.lines.push(`${this.tag} ${place}: ${line}`);
  }

  wait(ms) { return this.page.waitForTimeout(ms); }

  /** 写真を撮って測る。matchが真なら、盤が前と同じ所にあることも見る。 */
  async see(place, { match = false } = {}) {
    this.shots += 1;
    await this.page.screenshot({ path: join(options.out, `${this.tag}-${String(this.shots).padStart(2, '0')}${place}.png`) });
    for (const line of await this.page.evaluate(measure)) this.note(place, line);
    if (!match) return;
    const box = await this.page.evaluate(boardBox);
    if (this.board && box && box.some((value, index) => Math.abs(value - this.board.box[index]) > 1)) {
      this.note(place, `動く 盤 ${this.board.place}[${this.board.box}] → ${place}[${box}]`);
    }
    if (box) this.board ??= { box, place };
  }

  /** 押す所を探す。「=文字」はその文字で始まるボタン、「~文字」はその文字を含むボタン。 */
  find(target) {
    return this.page.evaluateHandle((target) => {
      const byText = /^[=~]/.test(target);
      const all = [...document.querySelectorAll(byText ? 'button, a, summary, [role=button]' : target)]
        .filter((el) => el.getBoundingClientRect().width && el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]') && !el.disabled);
      const hit = (el) => (target.startsWith('==') ? el.textContent.trim() === target.slice(2) : target[0] === '=' ? el.textContent.trim().startsWith(target.slice(1)) : el.textContent.includes(target.slice(1)));
      return (byText ? all.filter(hit) : all).pop() ?? null;
    }, target);
  }

  async has(target) { return Boolean((await this.find(target)).asElement()); }

  /** 指で押す。見つからなければfalse。押せない所にあれば書き残し、続きを見るために中から押す。 */
  async tap(target, { wait = 450, must = false } = {}) {
    const el = (await this.find(target)).asElement();
    if (!el) {
      if (must) throw new Error(`${target} が見つからない`);
      return false;
    }
    // 送り窓の中なら、見える所まで送ってから押す。
    await el.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!top || !(node.contains(top) || top.contains(node))) node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    });
    const spot = await el.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const top = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
      return { x, y, ok: Boolean(top) && (node.contains(top) || top.contains(node)), top: top?.className?.toString?.().slice(0, 40) ?? '画面の外' };
    });
    if (spot.ok) await this.page.touchscreen.tap(spot.x, spot.y);
    else {
      this.note(target, `進めない 押せない ${target} (${Math.round(spot.x)},${Math.round(spot.y)}) 上に${spot.top}`);
      await el.evaluate((node) => node.click());
    }
    await this.wait(wait);
    return true;
  }

  async waitFor(target, timeout = 15000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await this.has(target)) return true;
      await this.wait(200);
    }
    return false;
  }

  /** 盤の升を触る(7七 = 77)。 */
  async square(square) {
    const index = (Math.floor(square / 10) * -1 + 9) + (square % 10 - 1) * 9;
    const box = await this.page.evaluate((index) => {
      // 対局の盤か、教室・問題集の盤。どちらも、いま見えている手前の盤の升。
      const board = [...document.querySelectorAll('.board.operation')].filter((el) => el.children[0].getBoundingClientRect().width && el.checkVisibility({ visibilityProperty: true })).pop();
      const { left, top, width, height } = board.children[index].getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    }, index);
    await this.page.touchscreen.tap(box.x, box.y);
    await this.wait(200);
  }

  /** 自分の持ち駒を触る(左からn番目)。 */
  async hand(nth, side = 'black', type = '') {
    const box = await this.page.evaluate(([nth, side, type]) => {
      const area = [...document.querySelectorAll('.shogi-game__board-shell .hand.operation')][side === 'black' ? 0 : 1];
      // 駒台を左右に広く置く枠(standard)では、持っていない駒の場所も含めて7つ並ぶ。
      const at = type && area.children.length === 8 ? ['pawn', 'lance', 'knight', 'silver', 'gold', 'bishop', 'rook'].indexOf(type) : nth;
      const { left, top, width, height } = area.children[at + 1].getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2, height, width };
    }, [nth, side, type]);
    if (Math.min(box.width, box.height) < 29) this.note('持ち駒', `押しにくい 持ち駒 ${Math.round(box.width)}x${Math.round(box.height)}`);
    await this.page.touchscreen.tap(box.x, box.y);
    await this.wait(200);
  }

  /** 成るかどうかの選択を押す(出ていなければ何もしない)。 */
  async tapPromotion(selector) {
    const box = await this.page.evaluate((selector) => {
      const el = [...document.querySelectorAll(selector)].find((item) => item.getBoundingClientRect().width);
      const rect = el?.getBoundingClientRect();
      return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
    }, selector);
    if (box) await this.page.touchscreen.tap(box.x, box.y);
  }

  async move(from, to) { await this.square(from); await this.square(to); }

  snapshotOf() {
    return this.page.evaluate((prefix) => {
      const key = Object.keys(localStorage).find((name) => name.startsWith(prefix) && name.includes('%2F') && localStorage.getItem(name).includes('"startSfen"'));
      return key ? { key, value: JSON.parse(localStorage.getItem(key)) } : null;
    }, PREFIX);
  }

  /** 指している対局の保存を書き換え、リロードで続きから開く(リロードの復元の確かめも兼ねる)。 */
  async jump(change = {}) {
    const saved = await this.snapshotOf();
    if (!saved) throw new Error('対局の保存がない');
    const next = typeof change === 'function' ? change(saved.value) : { ...saved.value, ...change };
    await this.page.evaluate(([key, value]) => {
      sessionStorage.setItem('play-through-jump', JSON.stringify([key, value]));
    }, [saved.key, next]);
    await this.page.reload();
    await this.page.waitForSelector('.shogi-game__board-shell .board.operation', { state: 'attached' });
    await this.wait(900);
  }

  /** ホームから遊びを開く。targetの入口がなければ(背の低い横画面の左の列など)、tileの名前の札から入る。 */
  async enter(tab, target, tile) {
    await this.page.waitForSelector('[data-home-stage], .shogi-title__tile', { state: 'attached' });
    await this.wait(500);
    await this.tap('[data-ladder-notice-ok]');
    await this.tap(`[data-home-tab-button="${tab}"]`);
    // 横向きの小さい画面では、終盤戦の札が「ホーム」にある。
    if (!await this.has(target) && !await this.has(tile)) await this.tap('[data-home-tab-button="home"]');
    if (!await this.has(target)) await this.tap(tile, { must: true, wait: 700 });
    if (await this.has(target)) await this.tap(target, { wait: 900 });
  }

  /** 物語の場面・はじめの札をとばす。 */
  async skipScenes() {
    for (let i = 0; i < 8; i += 1) {
      if (!await this.tap('[data-novel-skip-now], [data-novel-skip], [data-scene-skip], [data-milestone-close], [data-news-close], [data-guide-close]', { wait: 500 })) return;
    }
  }
}

/**
 * 1手で詰む局面(頭金)。先手番はプレイヤーが先手のとき、後手番は後手のとき。
 * 先手: 5三の「と」と持ち駒の金で、5二金打まで。
 */
const MATE_SFEN = { black: '4k4/9/4P4/9/9/9/PPPP1PPPP/1B5R1/LNSGKGSNL b Gg 1', white: 'lnsgkgsnl/1r5b1/pppp1pppp/9/9/9/4p4/9/4K4 w Gg 1' };
const MATE_SQUARE = { black: 52, white: 58 };

/** いまの対局を、1手で勝つ局面にして勝つ。 */
async function winNow(walk) {
  const { value } = await walk.snapshotOf();
  const side = value.activePlayerColor === 'white' ? 'white' : 'black';
  await walk.jump((saved) => ({ ...saved, startSfen: MATE_SFEN[side], moves: [], suspended: false }));
  walk.board = null;
  await walk.see('詰みの局面', { match: true });
  await walk.hand(0, side, 'gold');
  await walk.see('持ち駒を選んだ', { match: true });
  await walk.square(MATE_SQUARE[side]);
  await walk.wait(500);
  await walk.see('決まり手', { match: true });
}

async function resign(walk) {
  if (!await walk.tap('=投了')) {
    await walk.tap('.shogi-game__menu-toggle', { must: true });
    await walk.see('メニュー');
    await walk.tap('.shogi-game__menu-item--danger', { must: true });
  }
  await walk.see('投了の確認');
  await walk.tap('.shogi-game__confirm-danger', { must: true });
}

/** 結果の窓から先(上から下まで送って見る)。 */
async function seeScroll(walk, place, selector) {
  await walk.see(place);
  const steps = await walk.page.evaluate((selector) => {
    const pane = [...document.querySelectorAll(selector)].flatMap((el) => [el, ...el.querySelectorAll('*')])
      .find((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 8);
    pane?.setAttribute('data-play-pane', '');
    return pane ? Math.min(4, Math.ceil(pane.scrollHeight / pane.clientHeight) - 1) : 0;
  }, selector);
  for (let i = 1; i <= steps; i += 1) {
    await walk.page.evaluate((i) => { const pane = document.querySelector('[data-play-pane]'); pane.scrollTop = pane.clientHeight * 0.9 * i; }, i);
    await walk.wait(200);
    await walk.see(`${place}-下${i}`);
  }
  await walk.page.evaluate(() => { const pane = document.querySelector('[data-play-pane]'); if (pane) { pane.scrollTop = 0; pane.removeAttribute('data-play-pane'); } });
}

/** 対局準備の「変更」で開く選択シートを見て、閉じる。 */
async function seePicker(walk, row, name) {
  if (!await walk.tap(`[data-pregame-row="${row}"] .shogi-game__pregame-change:not([data-plan-recommend])`)) { walk.note(name, `道 選択シートの行がない ${row}`); return; }
  await walk.see(`${name}を選ぶ`);
  if (await walk.tap('.plan-sheet__card', { wait: 700 })) {
    await seeScroll(walk, `${name}のくわしい画面`, '.plan-sheet');
    await walk.tap('.plan-sheet__back');
  }
  await walk.tap('.plan-sheet__close, .pregame-picker__close', { must: true });
}

/** 相手が指し終わるのを待つ。 */
async function myTurn(walk, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const busy = await walk.page.evaluate(() => /考え|相手の番|CPUの番/.test(document.querySelector('.shogi-game__header')?.textContent ?? ''));
    if (!busy) return;
    await walk.wait(300);
  }
  walk.note('対局', '道 相手の手番が終わらない');
}

/** 1手指して、相手の手と助言を見る。 */
async function playTurn(walk) {
  const { value } = await walk.snapshotOf();
  const black = value.activePlayerColor !== 'white';
  await myTurn(walk);
  await walk.square(black ? 77 : 33);
  await walk.see('駒を選んだ', { match: true });
  await walk.square(black ? 76 : 34);
  await walk.wait(700);
  await walk.see('指した直後', { match: true });
  await myTurn(walk);
  await walk.wait(2500);
  await walk.see('助言', { match: true });
  if (await walk.tap('=待った', { wait: 700 })) await walk.see('待ったのあと', { match: true });
}

/** 先手の局面を、後手から見た同じ局面にする(盤を回して、先後を入れ替える)。 */
function flipSfen(sfen) {
  const [board, color, hand, ply] = sfen.split(' ');
  const swap = (text) => text.replace(/[a-z]/gi, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
  const cells = board.match(/\+?[a-z]|\d|\//gi).reverse().join('');
  return [swap(cells), color === 'b' ? 'w' : 'b', swap(hand), ply].join(' ');
}

/** 局面へ飛ぶ。局面と升は先手の向きで書き、プレイヤーが後手なら回す。atは升の変換。 */
async function jumpTo(walk, sfen, change = {}) {
  const { value } = await walk.snapshotOf();
  const black = value.activePlayerColor !== 'white';
  await walk.jump((saved) => ({ ...saved, startSfen: black ? sfen : flipSfen(sfen), moves: [], suspended: false, ...change }));
  return { side: black ? 'black' : 'white', at: (square) => (black ? square : 110 - square) };
}

/** 成るかどうかの選択を、盤の四隅と端の列で出す。選ぶ札が画面からはみ出したり、押しにくかったりしないか。 */
const PROMOTE_MOVES = [
  ['左上の隅', '3k5/9/9/9/9/9/9/9/R3K4 b - 1', 99, 91], ['右上の隅', '3k5/9/9/9/9/9/9/9/4K3R b - 1', 19, 11],
  ['左の端', '3k5/9/9/P8/9/9/9/9/4K4 b - 1', 94, 93], ['右の端', '3k5/9/9/8P/9/9/9/9/4K4 b - 1', 14, 13],
  ['左下の隅', 'R2k5/9/9/9/9/9/9/9/4K4 b - 1', 91, 99], ['右下の隅', '3k4R/9/9/9/9/9/9/9/4K4 b - 1', 11, 19],
];
async function seePromotions(walk) {
  for (const [place, sfen, from, to] of PROMOTE_MOVES) {
    const { at } = await jumpTo(walk, sfen);
    await walk.move(at(from), at(to));
    await walk.see(`成る選択-${place}`, { match: true });
    const [yes, no] = await walk.page.evaluate(() => ['.promote', '.not-promote'].map((selector) => {
      const box = document.querySelector(`.shogi-game__board-shell ${selector}`)?.getBoundingClientRect();
      if (!box) return null;
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      return { x, y, w: box.width, h: box.height, inside: box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1, hit: Boolean(document.elementFromPoint(x, y)?.closest(selector)) };
    }));
    if (!yes || !no) { walk.note(place, `道 成る選択が出ない ${place}`); continue; }
    for (const [choice, box] of [['成る', yes], ['成らない', no]]) {
      if (!box.inside || !box.hit) walk.note(place, `進めない 成る選択「${choice}」が画面の外か下に隠れている ${place}`);
      if (box.w < 32 || box.h < 32) walk.note(place, `押しにくい 成る選択「${choice}」 ${Math.round(box.w)}x${Math.round(box.h)}`);
    }
    await walk.page.touchscreen.tap(yes.x, yes.y);
    await walk.wait(600);
  }
  await walk.see('成ったあと', { match: true });
}

/** 持ち駒7種類・2桁の枚数で、打つ駒を選んで打つ。 */
async function seeHands(walk) {
  const { side, at } = await jumpTo(walk, '4k4/9/9/9/9/9/9/9/4K4 b RB2G2S2N2L12Prb2g2s2n2l5p 1');
  await walk.see('持ち駒7種類', { match: true });
  for (let nth = 0; nth < 7; nth += 1) await walk.hand(nth, side);
  await walk.see('持ち駒の端を選んだ', { match: true });
  await walk.square(at(55));
  await walk.wait(500);
  await walk.see('打ったあと', { match: true });
  await myTurn(walk);
}

const MIDDLE = 'ln1gk2nl/1r4gs1/p1ppppbpp/1p1s2p2/7P1/2P1P1P2/PP1P1P2P/1BGS1S1R1/LN2KG1NL b Pp 1';

/** 表示補助を全部付けて、駒を選ぶ。閃きと、やこび姫の長い台詞も見る。 */
async function seeTools(walk) {
  const { at } = await jumpTo(walk, MIDDLE);
  if (await walk.has('.shogi-game__display-tools--collapsed .shogi-game__display-tools-summary')) await walk.tap('.shogi-game__display-tools-summary');
  await walk.see('表示補助', { match: true });
  for (const tool of ['.shogi-game__command--attack', '[data-material-toggle]', '[data-blunder-guard]']) {
    if (!await walk.has(tool)) await walk.tap('.shogi-game__display-tools-summary');
    await walk.tap(`${tool}[aria-pressed="false"]`);
  }
  if (await walk.has('.shogi-game__display-tools--collapsed[open]')) await walk.tap('.shogi-game__display-tools-summary');
  await walk.square(at(28));
  await walk.see('利きと危ないマス', { match: true });
  await walk.square(at(28));
  if (await walk.tap('.shogi-game__awakening', { wait: 4500 })) await walk.see('閃き', { match: true });
  if (await walk.tap('[data-coach-why]')) await walk.see('助言の理由', { match: true });
  if (await walk.tap('[data-coach-talk]')) {
    await walk.see('さっきの話', { match: true });
    await walk.tap('[data-coach-talk]');
  }
  await walk.page.evaluate(() => {
    const text = document.querySelector('.shogi-game__dialogue-text');
    if (text) text.textContent = '相手の飛車が2筋にいるから、このまま角道を開けておくと、あとで桂馬を跳ねられたときに角の頭をねらわれちゃうよ。先に金を上がって守っておこう！それから、銀を前に出すのは、そのあとで大丈夫だからね。';
  });
  await walk.see('長い台詞', { match: true });
}

/** ≡のメニューと、棋譜の書き出し・図鑑の棚・意見のシート。 */
async function seeMenu(walk) {
  await walk.tap('.shogi-game__menu-toggle', { must: true });
  await seeScroll(walk, 'メニュー', '.shogi-game__menu');
  if (await walk.tap('[data-kifu-export]', { wait: 700 })) await walk.see('棋譜の書き出し');
  if (await walk.tap('[data-feedback-open]', { wait: 700 })) {
    await seeScroll(walk, '意見のシート', '[role=dialog]');
    await walk.page.keyboard.press('Escape');
    await walk.wait(300);
    await walk.tap('[data-feedback-close], [data-feedback-cancel]');
  }
  await walk.tap('.shogi-game__menu-close');
  await walk.tap('[data-match-dex]');
  await seeScroll(walk, '図鑑の棚', '[data-dex-shelf]');
  if (await walk.tap('[data-dex-kind]', { wait: 1200 })) {
    await walk.see('対局中の図鑑');
    await walk.page.goBack();
    await walk.wait(700);
  }
  await walk.tap('.shogi-game__dex-shelf-close');
  await walk.see('図鑑から戻った', { match: true });
}

async function openMenuItem(walk, text) {
  if (await walk.tap(`=${text}`)) return;
  await walk.tap('.shogi-game__menu-toggle', { must: true });
  await walk.tap(`=${text}`, { must: true });
}

async function suspendAndResume(walk) {
  if (!await walk.tap('=中断')) await openMenuItem(walk, '対局を中断する');
  await walk.see('中断の確認');
  await walk.tap('=中断する', { must: true, wait: 1000 });
  await walk.see('中断したホーム');
  await walk.tap('~対局を再開', { must: true, wait: 1500 });
  await walk.see('再開', { match: true });
}

/** 作戦カードと、作戦の札(中断・飛車の振り先・完全形まで続けるか)。 */
async function seePlans(walk) {
  if (await walk.tap('.shogi-game__opening-guide [data-plan-open]', { wait: 700 })) {
    await seeScroll(walk, '作戦のシート', '.plan-sheet');
    await walk.tap('.plan-sheet__card, [data-plan-recommended]', { wait: 700 });
    await seeScroll(walk, '作戦のくわしい画面', '.plan-sheet');
    await walk.tap('[data-plan-replay-play]', { wait: 900 });
    await walk.tap('.plan-sheet__choose', { must: true, wait: 900 });
    await walk.see('作戦カード', { match: true });
  }
  const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
  const plan = { selectedStrategy: 'bougin', selectedCastle: '', castleAuto: false, openingPlanCompletionLocked: false, strategyCompletionLocked: false, castleCompletionLocked: false, openingGuideAbandoned: false, openingGuideStartedAtPly: 0 };
  const states = [
    ['飛車の振り先', START, { ...plan, selectedStrategy: '', selectedCastle: RANGING_CASTLE }],
    ['作戦の中断', START, { ...plan, openingGuideAbandoned: true }],
  ];
  for (const [place, sfen, change] of states) {
    await jumpTo(walk, sfen, change);
    await walk.see(place, { match: true });
  }
}
const RANGING_CASTLE = 'mino';

/** 技の演出(手筋の名前の帯)と、危機センサー・終盤の速度計。 */
async function seeWaza(walk) {
  const { at, side } = await jumpTo(walk, '4k2r1/9/4ppppp/9/9/9/4PPPPP/9/4K2R1 b Nbg 1');
  await walk.hand(0, side);
  await walk.square(at(34));
  await walk.wait(350);
  await walk.see('技の帯', { match: true });
  await myTurn(walk);
  await walk.wait(2500);
  await walk.see('技のあと', { match: true });
}

/** 結果の窓と、そこから開くもの。 */
async function seeResult(walk, place = '結果') {
  if (!await walk.waitFor('.shogi-game__result-panel', 12000)) throw new Error('結果の窓が出ない');
  await walk.wait(900);
  await seeScroll(walk, place, '.shogi-game__result');
  if (await walk.tap('.shogi-game__result-record summary')) await seeScroll(walk, '対局の記録', '.shogi-game__result');
}

/** 振り返り → 棋譜解析 → その他のメニュー。 */
async function seeReview(walk) {
  await walk.tap('.shogi-game__guided-start--result', { must: true, wait: 2500 });
  walk.board = null;
  for (let i = 0; i < 6; i += 1) {
    await walk.see(`振り返り${i + 1}`, { match: true });
    if (!await walk.tap('=答えを見る') && !await walk.tap('.shogi-game__guided-primary', { wait: 900 })) await walk.wait(1500);
    if (!await walk.has('.shogi-game__guided')) break;
  }
  if (await walk.has('.shogi-game__guided')) await walk.tap(await walk.has('=閉じる') ? '=閉じる' : '=やめる');
  await walk.see('棋譜解析');
  await walk.tap('.shogi-game__analysis-nav [aria-label="開始局面へ"]');
  await walk.tap('.shogi-game__analysis-nav [aria-label="一手進む"]');
  await walk.see('解析の1手目');
  if (await walk.tap('.shogi-game__analysis-more')) {
    await seeScroll(walk, '解析のその他', '.shogi-game__analysis-menu');
    await walk.tap('.shogi-game__analysis-more');
  }
  if (await walk.tap('.shogi-game__kansousen', { wait: 900 })) {
    await walk.see('感想戦');
    await walk.tap('.shogi-game__kansousen');
  }
}

const boardOpen = (walk) => walk.page.evaluate(() => {
  const pieces = document.querySelectorAll('.board .piece-image');
  return pieces.length > 0 && pieces.length < 4;
});

/** 礼とひとこと。 */
async function seeGreeting(walk) {
  if (!await walk.tap('[data-greeting-chip]')) return;
  await walk.wait(400);
  await walk.see('礼とひとこと', { match: true });
  if (await walk.tap('[data-greeting-word]:not([data-greeting-word="resign"])', { wait: 900 })) await walk.see('ひとことのあと', { match: true });
}

/** 対局の前の札(相手の紹介・場面)をとばして、盤が出るまで。 */
async function startEventGame(walk) {
  walk.board = null;
  await walk.see('対局の前の札');
  for (let i = 0; i < 10; i += 1) {
    if (await walk.tap('[data-novel-skip-now], [data-novel-skip], [data-scene-skip]', { wait: 600 })) continue;
    if (await walk.tap('[data-versus]', { wait: 900 })) continue;
    if (await walk.page.evaluate(() => Boolean(document.querySelector('.shogi-game__board-shell')) && !document.querySelector('.shogi-game--home'))) break;
    await walk.wait(500);
  }
  await walk.wait(600);
  await walk.see('開幕の札');
  await walk.wait(2600);
}

/** 大会の入口の画面と、出場。 */
async function seeEntry(walk, event) {
  await walk.skipScenes();
  await seeScroll(walk, '入口', '.shogi-game--home');
  const go = { ryuo: '[data-tournament-enter]', meijin: '[data-meijin-enter]' }[event];
  await walk.tap(go, { must: true, wait: 1200 });
  await walk.skipScenes();
  await seeEvent(walk, '大会の画面');
}

/** 大会の画面(上から下まで)。はじめの場面・節目の札は、見てから進める。 */
async function seeEvent(walk, place) {
  await walk.wait(700);
  if (await walk.has('[data-award-done]')) {
    await seeScroll(walk, `${place}-賞状`, '[data-season-award]');
    await walk.tap('[data-award-done]', { wait: 900 });
  }
  await walk.see(`${place}-はじめ`);
  await walk.skipScenes();
  if (await walk.has('[data-award-done]')) {
    await seeScroll(walk, `${place}-賞状`, '[data-season-award]');
    await walk.tap('[data-award-done]', { wait: 900 });
  }
  await seeScroll(walk, place, '.shogi-tournament, .team-battle');
}

/** 次の対局・期の終わりまで進める(中継の一覧の「結果まで進める」、観戦の終わり、結果の画面)。 */
const ADVANCE = [
  '[data-live-finish]', '[data-live-skip]:not(:disabled)', '[data-live-finale-done]', '[data-meijin-finale-done]',
  '[data-to-result]', '[data-meijin-to-result]', '[data-meijin-next]', '[data-season-next]',
];
async function advance(walk, play, place) {
  const seen = new Set();
  for (let i = 0; i < 90; i += 1) {
    if (await walk.has('[data-award-done]')) {
      await walk.wait(800);
      await seeScroll(walk, '賞状', '[data-season-award]');
      await walk.tap('[data-award-done]', { wait: 900 });
      return 'award';
    }
    if (await walk.has(play)) return 'play';
    if (await walk.has('[data-novel-skip-now], [data-novel-skip], [data-scene-skip], [data-milestone-close]')) {
      await walk.skipScenes();
      continue;
    }
    let pressed = '';
    for (const selector of ADVANCE) {
      if (!await walk.has(selector)) continue;
      if (!seen.has(selector) && selector !== '[data-live-finish]') {
        seen.add(selector);
        await seeScroll(walk, `${place}-${selector.replace(/[^a-z-]/g, ' ').trim().split(' ')[0].replace('data-', '')}`, '.shogi-tournament');
      }
      if (await walk.tap(selector, { wait: 500 })) { pressed = selector; break; }
    }
    if (!pressed) await walk.wait(700);
  }
  return '';
}

async function seeTournamentGame(walk) {
  await startEventGame(walk);
  await walk.see('始め', { match: true });
  await seeGreeting(walk);
  await playTurn(walk);
  await seeMenu(walk);
}

async function leaveResult(walk) {
  await walk.tap('.shogi-game__result-panel .shogi-game__rematch', { must: true, wait: 1200 });
}

async function seeTournamentResult(walk, place = '結果') {
  await seeResult(walk, place);
  if (await walk.tap('[data-kansenki-open]', { wait: 700 })) {
    await seeScroll(walk, `${place}の観戦記`, '[data-kansenki]');
    await walk.tap('[data-kansenki-close]', { must: true });
  }
  await leaveResult(walk);
}

/** 何局か指した人にする。はじめの2局の結果の窓には、1局の名前や知らせを出さない(first-play-design.mdの14章)。 */
async function seedPlayed(walk) {
  await walk.page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ version: 3, rating: 210, games: 7, wins: 3, losses: 4, draws: 0, history: [], events: {} })), `${PREFIX}player-rating`);
  await walk.page.reload();
}

/** 1手だけ指す(playTurnは最後に待ったをして0手に戻る。0手の対局は中継に残らない)。 */
async function playMove(walk) {
  const { value } = await walk.snapshotOf();
  const black = value.activePlayerColor !== 'white';
  await myTurn(walk);
  await walk.square(black ? 77 : 33);
  await walk.square(black ? 76 : 34);
  await walk.wait(900);
}

/** 結果の窓の「中継で振り返る」。戻り先の名鑑やシートが、中継の手前に重なっていないかも見る。 */
async function seeMyRelay(walk) {
  await walk.tap('[data-my-relay]', { must: true, wait: 2500 });
  if (!await walk.waitFor('[data-relay]', 8000)) throw new Error('中継で振り返る: 中継が開かない');
  await walk.see('中継で振り返る');
  const front = await walk.page.evaluate(() => Boolean(document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('[data-relay]')));
  if (!front) walk.note('中継で振り返る', '道 中継の手前に、ほかの画面が重なっている');
  await walk.tap('[data-relay-close]', { must: true, wait: 900 });
  await walk.see('中継を閉じた');
}

/** 自分の対局の中継で、名前の付いた手の解説・札・見どころを見る。棋譜は読み直しながら出るので、その手が来るまで待つ。 */
async function seeNamedRelay(walk, ply, name) {
  await walk.tap('[data-my-relay]', { must: true, wait: 1500 });
  await seeNamedMove(walk, ply, name);
  await walk.tap('[data-relay-close]', { must: true, wait: 900 });
}
/** 開いている中継で、その手の札と解説を見る。sayは、解説の欄に出るはずの言葉。 */
async function seeNamedMove(walk, ply, name, { place = name, say = name } = {}) {
  const ready = await walk.page.waitForFunction((at) => Number(document.querySelector('[data-relay-seek]')?.max) >= at, ply, { timeout: 90000 }).catch(() => null);
  if (!ready) throw new Error(`中継の${place}: ${ply}手目まで来ない`);
  await walk.page.evaluate((at) => {
    const seek = document.querySelector('[data-relay-seek]');
    seek.value = String(at);
    seek.dispatchEvent(new Event('input', { bubbles: true }));
  }, ply - 1);
  // 前の手から再生して、その手の札が出るのを待つ。
  const playing = await walk.page.evaluate(() => document.querySelector('[data-relay-play]')?.getAttribute('aria-pressed') === 'true');
  if (!playing) await walk.tap('[data-relay-play]', { must: true, wait: 0 });
  const card = await walk.page.waitForFunction((word) => document.querySelector('[data-relay-card]')?.textContent.includes(word), name, { timeout: 30000 }).catch(() => null);
  if (!card) walk.note(`中継の${place}`, '道 札が出ない');
  await walk.see(`中継の${place}の札`);
  const told = await walk.page.waitForFunction((word) => document.querySelector('[data-relay-talk-scroll]')?.textContent.includes(word), say, { timeout: 20000 }).catch(() => null);
  if (!told) walk.note(`中継の${place}`, `道 解説に「${say}」が出ない`);
  await walk.see(`中継の${place}の解説`);
}

/** 40手まで反則なく進む手順(同じ局面にならない)。勝負メシ(20手)と封じ手(41手目)の札を出すのに使う。 */
const QUIET_MOVES = '6g6f 4c4d 9g9f 9c9d 1g1f 1c1d 7g7f 3c3d 5g5f 5c5d 4g4f 6c6d 3g3f 7c7d 7i7h 3a3b 7h6g 3b4c 3i4h 7a6b 4h4g 6b6c 6i7h 4a3b 4i5h 6a5b 5i6h 5a4b 6h6i 4b3a 6i7i 8a7c 2i3g 9a9b 8g8f 2a3c 9i9h 1a1b 1i1h 2c2d 2h2i 8c8d 8h7g'.split(' ');
const START_SFEN = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

/** タイトル戦の二日制(勝負メシ・封じ手・2日目の朝)。ふつうの局の保存を、タイトル戦の札に書き換えて出す。 */
async function seeTitleMatch(walk) {
  const title = (saved, plies, meal = '') => ({
    ...saved, startSfen: START_SFEN, moves: QUIET_MOVES.slice(0, plies), suspended: false,
    ryuoGame: {
      ...saved.ryuoGame,
      stage: { ...(saved.ryuoGame.stage ?? {}), weight: 'title', twoDay: true, eventText: '名人戦 七番勝負 第2局', venue: '山形県天童市', need: 4, winsUser: 1, winsOpponent: 0, marks: ['win'], stakes: '名人まであと3勝', scenery: 'title' },
      day: { rates: [], think: [], meal, mealAt: meal ? 24 : 0, power: false, rush: false, seal: null, sealBreak: '' },
    },
  });
  const { value } = await walk.snapshotOf();
  const black = value.activePlayerColor !== 'white';
  await walk.jump((saved) => title(saved, black ? 22 : 23));
  walk.board = null;
  await walk.see('勝負メシの札', { match: true });
  if (await walk.tap('[data-lunch-choice]')) {
    await walk.see('お昼の休憩', { match: true });
    await walk.wait(2200);
    await walk.see('休憩の札', { match: true });
    if (await walk.tap('[data-day-break-open], [data-day-summary-open]')) {
      await seeScroll(walk, '1日目のまとめ', '[data-title-day]');
      await walk.tap('[data-day-close]', { must: true });
    }
  }
  await walk.jump((saved) => title(saved, black ? 40 : 41, 'ざるそば'));
  await walk.wait(800);
  await walk.see('封じ手の番', { match: true });
  await (black ? walk.move(97, 98) : walk.move(93, 92)).catch(() => {});
  await (black ? walk.move(96, 95) : walk.move(94, 95));
  await walk.wait(400);
  await walk.see('封じ手の確認');
  await walk.tap('[data-seal-confirm-ok]', { wait: 700 });
  for (let step = 1; step <= 8 && await walk.has('[data-seal-break]'); step += 1) {
    await seeScroll(walk, `封じ手の休憩${step}`, '[data-seal-break]');
    if (await walk.tap('[data-seal-start]', { wait: 700 })) break;
    if (!await walk.tap('[data-novel-skip-now], [data-novel-skip]', { wait: 900 })
      && !await walk.tap('[data-seal-summary-next], [data-seal-card]', { wait: 900 })) await walk.wait(1000);
  }
  await walk.see('2日目の朝');
  await walk.wait(4500);
  await walk.see('開封のあと', { match: true });
}

/** CPUどうしで指した逆転の1局(docs/design/game-climax-design.md)。最後は詰み。readは、勝った側の手番ごとの勝率。 */
const COMEBACK = {
  black: {
    moves: '5g5f 8c8d 4g4f 3a4b 3g3f 8b5b 2g2f 8d8e 3i4h 5b8b 7i6h 8e8f 8g8f 7a7b 4h4g 8b8f P*8g 8f8e 4i5h 8e8g+ 6h7i 7c7d 5h5g 7b7c 2f2e 6c6d 6i7h 8g8f 7i6h 8f8e 4g5h 3c3d 6h7i P*8g 5h4g 7c6b 2e2d 8g8h+ 7i8h 2c2d 2h2d B*3c 2d3d 6b6c 7h7i 8e2e 3f3e 2e2h 6g6f 2h2i 5i5h 2i1i 5h6h N*8e 6f6e 1i4i 6e6d 4i4h 5g5h 4h2h 6d6c+ 2h1g P*8f 1g2h 3d7d L*8c S*6b 6a6b 7d7a+ 6b6a 6c6b'.split(' '),
    read: [[20,1],[22,5],[24,4],[26,6],[28,10],[30,13],[32,7],[34,0],[36,0],[38,0],[40,0],[42,1],[44,0],[46,0],[48,0],[50,0],[52,0],[54,0],[56,0],[58,1],[60,15],[62,57],[64,57],[66,100],[68,100],[70,100]],
  },
  white: {
    moves: '2g2f 8c8d 2f2e 4a3b 2e2d 2c2d 2h2d P*2c 2d2h 8d8e 6i7h 7a7b 3i4h 6c6d 7i6h 3c3d 4i5h 7b6c 5g5f 3a4b 5i6i 7c7d 4h5g 5a4a 3g3f 6a5b 5g4f 8a7c 3f3e 7d7e 3e3d 6c5d 4f3e 8e8f 8g8f 5d4e 2h2f 8b8f P*8g 8f8d P*2d 2c2d 2i3g 2d2e 2f1f 4e5d 1f3f 6d6e P*2d 7e7f 3d3c+ 4b3c 7g7f P*3d 3e3d 3c3d P*3c 2b3c 8h3c+ 3b3c P*3e 3d4e B*7e 8d8b 3f1f B*4d 5f5e 4d5e 3g4e 5d4e S*5f 4e5f 1f5f 5e9i+ S*7a 8b9b 5f5c+ 5b5c 7e5c+ R*3i P*5i L*5e 7a6b 5e5h+ 6i5h G*4b 5c6c 4a3a L*3d 3c3d 2d2c+ L*5f 5h6i S*5h 6i7i 5h5i G*2b 9i2b 2c2b 3a2b B*7e S*7g 7e6f 6e6f 6h7g 5i6h+ 7i6h 3i5i+'.split(' '),
    read: [[21,53],[23,51],[25,50],[27,50],[29,39],[31,35],[33,38],[35,35],[37,24],[39,22],[41,17],[43,14],[45,24],[47,21],[49,27],[51,16],[53,44],[55,43],[57,62],[59,81],[61,72],[63,80],[65,84],[67,68],[69,80],[71,86],[73,95],[75,91],[77,98],[79,97],[81,98],[83,96],[85,95],[87,98],[89,100],[91,100],[93,99],[95,100],[97,99],[99,100],[101,99],[103,100],[105,100],[107,100]],
  },
};

/** 逆転の1局の、終わりからback手前へ飛ぶ。climaxは、対局中の山場の控え。 */
async function jumpToComeback(walk, back, climax = (_plies) => ({})) {
  const { value } = await walk.snapshotOf();
  const side = value.activePlayerColor === 'white' ? 'white' : 'black';
  const moves = COMEBACK[side].moves.slice(0, -back);
  await walk.jump((saved) => ({
    ...saved, startSfen: START_SFEN, moves, suspended: false,
    tally: { ...saved.tally, climax: { read: COMEBACK[side].read.filter(([ply]) => ply <= moves.length), after: [], reversals: [], clock: [], siege: null, shown: [], name: '', ...climax(moves.length) } },
  }));
  walk.board = null;
  return COMEBACK[side].moves[moves.length];
}
/** USIの手を盤で指す(打つ手は使わない)。 */
async function playUsi(walk, usi) {
  const square = (text) => Number(text[0]) * 10 + text.charCodeAt(1) - 96;
  await walk.move(square(usi.slice(0, 2)), square(usi.slice(2, 4)));
  if (usi.endsWith('+')) await walk.tapPromotion('.shogi-game__board-shell .promote');
}
/** 「画像にする」を開いて、画像ができるのを待って見て、閉じる(docs/design/highlight-card-design.mdの8章)。 */
async function seeShare(walk, label) {
  await walk.tap('[data-share-open]', { must: true });
  const made = await walk.page.waitForSelector('[data-share-card][data-state="ready"]', { timeout: 20000 }).catch(() => null);
  if (!made) walk.note(label, '道 画像ができない');
  await walk.wait(300);
  await walk.see(label);
  await walk.tap('[data-share-close]', { must: true });
}
/** 山場の帯が出るのを待って見る。 */
async function seeBand(walk, kind, timeout = 20000) {
  const shown = await walk.page.waitForSelector(`[data-climax-kind="${kind}"]`, { timeout }).catch(() => null);
  if (!shown) { walk.note('山場', `道 ${kind}の帯が出ない`); return; }
  await walk.wait(180);
  await walk.see(`山場-${kind}`, { match: true });
}

/**
 * 飛車に4回続けて王手され、最後にその飛車を金で取った手順(先手があなた)。次のCPUの手は王手にならないので、
 * 対局と同じ流れ(CPUの手 → 助言の読み → 帯 → 一言)で「しのいだ」が出る。
 */
const SIEGE = {
  sfen: 'lnsgkgsnl/7b1/ppppp1ppp/9/4r4/4G4/PPPP3PP/1B7/LNSG1K1NL b - 1',
  moves: '4i3i 5e3e 3i4i 3e4e 4i3i 4e3e 3i4i 3e4e 5f4e'.split(' '),
};
/** 王手をしのいで、帯のあとの相棒の一言を見る。 */
async function seeSiegeVoice(walk, label, lines) {
  await walk.jump((saved) => ({
    ...saved, startSfen: SIEGE.sfen, moves: SIEGE.moves, suspended: false, activePlayerColor: 'black', selectedPlayerColor: 'black',
    searchNodes: 464000, coachLevel: 'detailed', tally: { ...saved.tally, climax: null },
  }));
  walk.board = null;
  await seeBand(walk, 'siege', 30000);
  const said = await walk.page.waitForFunction((all) => all.some((line) => document.querySelector('.shogi-game')?.textContent.includes(line)), lines, { timeout: 9000 }).catch(() => null);
  if (!said) walk.note(label, '道 相棒が話さない');
  await walk.wait(250);
  await walk.see(label, { match: true });
}
/** 羽生マジックを明かす直前(CPUの手番)へ飛ぶ。角を引いた手で損をした、という控えを入れておく。 */
async function jumpToMagic(walk) {
  const cp = (value) => ({ type: 'cp', value });
  await walk.jump((saved) => ({
    ...saved, startSfen: START_SFEN, moves: COMEBACK.white.moves.slice(0, 68), suspended: false, activePlayerColor: 'white', selectedPlayerColor: 'white',
    // 自然な取り返しを指す強さ(Lv44)にする。
    searchNodes: 464000, coachLevel: 'detailed', tally: { ...saved.tally, rare: { reads: [[67, cp(0)], [68, cp(-600)]], chances: [[68, 0.004]], magic: null } },
  }));
  walk.board = null;
}

const ROUTES = {
  /** 対局準備 → 作戦カード → 対局(成る・打つ・待った・中断・リロード) → 詰ませる → 結果 → 振り返り → 棋譜解析 → ホーム。 */
  async 自由対局(walk) {
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await seeScroll(walk, '対局準備', '.shogi-game__pregame');
    for (const [row, name] of [['strength', '強さ'], ['opponent', '対局相手'], ['playerPlan', 'あなたの作戦']]) await seePicker(walk, row, name);
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(400);
    await walk.see('振り駒');
    await walk.wait(2600);
    await walk.see('始め', { match: true });
    await playTurn(walk);
    await seePromotions(walk);
    await seeHands(walk);
    await seeTools(walk);
    await seeMenu(walk);
    await suspendAndResume(walk);
    await winNow(walk);
    await seeResult(walk);
    await seeReview(walk);
    await walk.tap('[data-review-complete]', { must: true, wait: 1200 });
    await walk.see('ホームへ戻った');
  },

  /** 1局の山場と名前: しのいだ・逆転の帯 → 逆転の1局を詰ませる → 名前の付いた結果の窓 → 画像 → リロードしても同じ名前。 */
  async 山場(walk) {
    await seedPlayed(walk);
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(3200);
    // しのいだかは、王手が途切れたあとに届いた勝率で決まる。逆転を先に控えておき、1つだけ出す。
    let move = await jumpToComeback(walk, 3, (plies) => ({ siege: { ply: plies, checks: 5 }, reversals: [plies] }));
    await walk.see('しのぎの前', { match: true });
    await playUsi(walk, move);
    await seeBand(walk, 'siege');
    // 帯のあとに、相棒(やこび姫)が一言いう(8章)。詰みや危険の知らせには譲り、負けている局面では帯も出ないので、互角の駒組みで見る。
    await seeSiegeVoice(walk, 'しのいだ一言', CLIMAX_COACH_SIEGE);
    move = await jumpToComeback(walk, 3);
    await walk.see('逆転の前', { match: true });
    await playUsi(walk, move);
    await seeBand(walk, 'reversal');
    await walk.wait(1500);
    await walk.see('逆転のあと', { match: true });
    move = await jumpToComeback(walk, 1, () => ({ reversals: [51] }));
    await playUsi(walk, move);
    await seeResult(walk);
    const nameOf = () => walk.page.evaluate(() => document.querySelector('[data-result-name] strong')?.textContent ?? '');
    const name = await nameOf();
    if (!/逆転/.test(name)) walk.note('結果', `道 逆転の名前にならない「${name}」`);
    await seeShare(walk, '画像');
    await walk.page.reload();
    await walk.wait(2500);
    await walk.see('リロードした結果');
    if (await nameOf() !== name) walk.note('リロードした結果', `道 名前が変わった「${name}」→「${await nameOf()}」`);
  },

  /**
   * 羽生マジックを明かすところ(docs/design/magic-move-design.mdの11章)。角を引いた手で損をした、という控えを入れておき、
   * CPUがほぼ必ず取り返す手で形勢が良くなる局面へ飛ぶ。帯・光・緑の升・やこび姫の一言 → 待った → 投了して札に残る。
   */
  async 羽生マジック(walk) {
    await seedPlayed(walk);
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(3200);
    await jumpToMagic(walk);
    await seeBand(walk, 'magic', 30000);
    await walk.wait(1500);
    await walk.see('明かしたあと', { match: true });
    const told = await walk.page.evaluate(() => ({ text: document.querySelector('.shogi-game')?.querySelector('.shogi-game__dialogue')?.textContent.includes('羽生マジック'), marks: document.querySelectorAll('.square-mark--key').length }));
    if (!told.text) walk.note('羽生マジック', '道 やこび姫が明かしていない');
    if (told.marks !== 1) walk.note('羽生マジック', `道 指した駒の升の印が${told.marks}個`);
    const kept = (await walk.snapshotOf()).value;
    if (kept.highlights?.at(-1)?.kind !== 'magic') walk.note('羽生マジック', '道 札の控えがない');
    // リロードしても二度は明かさず、印と控えが残る。待ったで取り消すと、控えも消える。
    await walk.page.reload();
    await walk.wait(2500);
    await walk.see('明かしたあとのリロード', { match: true });
    const again = (await walk.snapshotOf()).value;
    if (!again.tally?.rare?.magic || again.highlights?.filter(({ kind }) => kind === 'magic').length !== 1) walk.note('羽生マジック', '道 リロードで控えが変わった');
    await walk.tap('=待った', { must: true, wait: 900 });
    const back = (await walk.snapshotOf()).value;
    if (back.moves.length !== 67 || back.tally?.rare?.magic || back.highlights?.length) walk.note('羽生マジック', '道 待ったで控えが消えない');
    await resign(walk);
    await seeResult(walk);
  },

  /** 羽音と百花が相棒のときの「しのいだ」の一言。顔と名前の付いた吹き出しで出る(docs/design/game-climax-design.mdの8章)。 */
  async 相棒の一言(walk) {
    await seedPlayed(walk);
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(3200);
    for (const [id, name] of [['hanane', '羽音'], ['momoka', '百花']]) {
      // 相棒は、対局を戻すときに保存から読み直す。
      await walk.page.evaluate(([key, selected]) => localStorage.setItem(key, JSON.stringify({ selected, met: { hanane: 1, momoka: 1 }, bonds: { hanane: 40, momoka: 40 } })), [`${PREFIX}partner:v1`, id]);
      // 百花の呼び方({call})のところで切り、あとの部分で確かめる。
      await seeSiegeVoice(walk, `${name}の一言`, PARTNER_LINES[id].siege.map(({ text }) => text.split('{call}').at(-1)));
      const face = await walk.page.evaluate(() => document.querySelector('.shogi-game__dialogue-partner')?.textContent ?? '');
      if (!face.includes(name)) walk.note(`${name}の一言`, `道 名前が出ていない「${face}」`);
    }
  },

  /** 大会で羽生マジックを明かしたあとの、相手の一言(8章)。終局のあと、自分の対局の中継でも同じ名前で明かす(magic-move-design.mdの13章)。 */
  async 大会の羽生マジック(walk) {
    await seedPlayed(walk);
    await walk.enter('play', '[data-tournament="ryuo"]', '~大会');
    await seeEntry(walk, 'ryuo');
    await walk.tap('[data-tournament-play]', { must: true, wait: 900 });
    await startEventGame(walk);
    await jumpToMagic(walk);
    await seeBand(walk, 'magic', 30000);
    const lines = Object.values(CLIMAX_OPPONENT_LINES).flatMap(({ magic }) => magic);
    const spoke = await walk.page.waitForFunction((all) => all.some((line) => document.querySelector('[data-presence-line]')?.textContent.includes(line)), lines, { timeout: 4000 }).catch(() => null);
    if (!spoke) walk.note('羽生マジックの一言', '道 相手が話さない');
    await walk.wait(250);
    await walk.see('羽生マジックの一言', { match: true });
    const reveal = (await walk.snapshotOf()).value.moves.length;
    await resign(walk);
    await seeResult(walk);
    await seeNamedRelay(walk, reveal, '羽生マジック');
  },

  /**
   * 中継の神の一手(1回目・2回目)と羽生マジックを、解説が羽音・善彦・ふつうの棋士の3人で見る(docs/design/magic-move-design.mdの13章)。
   * めったに出ない場面なので、名前の付いた自分の対局を控えに入れておく。羽音の対局は善彦が、善彦の対局は羽音が解説する。
   */
  async 中継の名前の付いた手(walk) {
    await seedPlayed(walk);
    const moves = COMEBACK.white.moves.slice(0, 36);
    const people = [
      ['羽音', { id: 'yoshihiko', name: '天鷺善彦', dan: '九段', story: 'yoshihiko' }],
      ['善彦', { id: 'hanane', name: '天鷺羽音', dan: '四段', story: 'hanane' }],
      ['棋士', { id: 'check-opponent', name: '石田太郎', dan: '五段', story: null }],
    ];
    const games = people.map(([, opponent], index) => ({
      id: `ryuo:${index + 1}`, at: index + 1, event: 'ryuo', eventText: '第1期竜王戦', label: '6組ランキング戦', venue: '', weight: 'plain', userColor: 'white',
      user: { name: 'ひめ', dan: '四段', rating: 210 }, opponent: { rating: 900, level: null, kind: 'pro', age: null, character: null, repertoire: null, ...opponent },
      winner: 'white', reason: 'resign', moves, times: moves.map(() => 2), mate: null,
      rare: [{ ply: 18, k: 'god', p: 0.0004, u: 1 }, { ply: 24, k: 'god', p: 0.03 }, { ply: 31, k: 'magic', from: 30 }],
    }));
    await walk.page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [`${PREFIX}my-games:v1`, games]);
    await walk.enter('play', '[data-tournament="ryuo"]', '~大会');
    await seeEntry(walk, 'ryuo');
    for (const [index, [who]] of people.entries()) {
      // 中継を閉じると、一覧へ戻る。
      if (!await walk.has('[data-relay-list]')) await walk.tap('[data-relay-open]', { must: true, wait: 900 });
      if (!await walk.has(`[data-relay-entry="mine:ryuo:${index + 1}"]`)) await walk.tap('[data-relay-section="mine"]', { must: true, wait: 500 });
      await walk.tap(`[data-relay-entry="mine:ryuo:${index + 1}"]`, { must: true, wait: 1500 });
      await seeNamedMove(walk, 18, '神の一手', { place: `${who}の神の一手` });
      await seeNamedMove(walk, 24, '神の一手', { place: `${who}の2回目の神の一手`, say: '100人に3人' });
      await seeNamedMove(walk, 31, '羽生マジック', { place: `${who}の羽生マジック` });
      await walk.tap('[data-relay-close]', { must: true, wait: 900 });
    }
  },

  /**
   * 対局中の神の一手。用語集の「羽生マジック」と同じ、NHK杯の5二銀を打つ局面で、読みと予測を本当に動かして確かめる。
   * PCの深さでは、ほかの手でも勝てると読まれて境目をまたぐので(docs/design/magic-move-design.mdの11-4)、出るはずとするのはスマホの大きさだけ。
   */
  async 神の一手(walk) {
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(3200);
    const { side, at } = await jumpTo(walk, 'ln1g5/1r4k2/p2pppn2/2ps2p2/1p7/2P6/PPSPPPPLP/2G2K1pr/LN4G1b b BG2SLPnp 1', { searchNodes: 464000, coachLevel: 'detailed' });
    // 指す前の局面の読みと、予測の読み込みを待つ。
    await walk.wait(9000);
    await walk.hand(2, side);
    await walk.square(at(52));
    const shown = await walk.page.waitForFunction(() => /正に神の一手だよ|正《まさ》に神の一手|神の一手だよ/.test(document.querySelector('.shogi-game')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => null);
    const wide = await walk.page.evaluate(() => innerWidth > 1000);
    if (!shown && !wide) walk.note('神の一手', '道 神の一手とほめない');
    await walk.see('神の一手', { match: true });
    await myTurn(walk);
    const kept = (await walk.snapshotOf()).value;
    if (shown && kept.highlights?.at(-1)?.kind !== 'god') walk.note('神の一手', `道 札の控えがない ${JSON.stringify(kept.highlights)}`);
  },

  /**
   * 気づきにくい好手(docs/design/magic-move-design.mdの12章)。Lv1どうしの自己対局に出た、強い人なら8割が指すのに
   * Lv1では8%しか選ばない手を、読みと予測を本当に動かして指す。ほめた回数の控え → リロード → 待ったで消える。
   */
  async 気づきにくい好手(walk) {
    await walk.page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ version: 3, rating: 30, games: 20, wins: 8, losses: 12, draws: 0, history: [], events: {} })), `${PREFIX}player-rating`);
    await walk.page.reload();
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(3200);
    const moves = '3i4h 8c8d 5i6h 5a5b 7g7f 5b4b 8h7g 3a3b 7i7h 2c2d 4i5h 3b2c 5g5f 1c1d 5f5e 4a3b 5e5d 3b3a 6h7i 5c5d 5h5i 5d5e 4h5g 3c3d 2h6h 5e5f 5g5f 6c6d 6g6f 8b5b 5i5h 5b5f 5h5g'.split(' ');
    // 待ったの残りの回数を使い切らないよう、いつも始めの保存から飛ぶ。
    const { value: first } = await walk.snapshotOf();
    /** turn回目のほめ言葉を見る。前にほめた手は、控えに入れておく。 */
    const seePraise = async (turn, place) => {
      await walk.jump(() => ({
        ...first, startSfen: START_SFEN, moves, suspended: false, activePlayerColor: 'white', selectedPlayerColor: 'white', coachLevel: 'detailed',
        tally: { ...first.tally, rare: { reads: [], chances: [], magic: null, finds: [2, 4].slice(0, turn) } },
      }));
      walk.board = null;
      // 指す前の読みは、相手が指したあとか待ったのあとに走る(飛んだ直後には走らない)。1往復先へ飛んで、待ったで戻す。
      await walk.tap('=待った', { must: true, wait: 900 });
      // 指す前の局面の読みと、予測の読み込みを待つ。
      await walk.wait(9000);
      await playUsi(walk, '5b5f');
      const shown = await walk.page.waitForFunction((praise) => document.querySelector('.shogi-game')?.textContent.includes(praise), FIND_LINES[turn]('☖5六飛'), { timeout: 15000 }).catch(() => null);
      if (!shown) walk.note(place, '道 ほめない');
      await walk.see(place, { match: true });
      await myTurn(walk);
    };
    // 1局のうちで言い方が変わる。最後に1回目の言葉を見て、控えを確かめる。
    for (const turn of [1, 2, 0]) await seePraise(turn, turn ? `気づきにくい好手の${turn + 1}回目` : '気づきにくい好手');
    const finds = async () => JSON.stringify((await walk.snapshotOf()).value.tally?.rare?.finds);
    if (await finds() !== '[32]') walk.note('気づきにくい好手', `道 控えが違う ${await finds()}`);
    await walk.page.reload();
    await walk.wait(2500);
    if (await finds() !== '[32]') walk.note('気づきにくい好手', '道 リロードで控えが変わった');
    await walk.tap('=待った', { must: true, wait: 900 });
    if (await finds() !== '[]') walk.note('気づきにくい好手', '道 待ったで控えが消えない');
  },

  /** 大会の結果の窓でも、逆転の1局の名前・観戦記・画像が同じ名前になるか(竜王戦の1局目)。 */
  async 大会の山場(walk) {
    await seedPlayed(walk);
    await walk.enter('play', '[data-tournament="ryuo"]', '~大会');
    await seeEntry(walk, 'ryuo');
    await walk.tap('[data-tournament-play]', { must: true, wait: 900 });
    await startEventGame(walk);
    // 逆転の帯のあとに、相手が名札の下の1行で一言いう(8章)。
    let move = await jumpToComeback(walk, 3);
    await playUsi(walk, move);
    await seeBand(walk, 'reversal');
    const lines = Object.values(CLIMAX_OPPONENT_LINES).flatMap(({ reversal }) => reversal);
    const spoke = await walk.page.waitForFunction((all) => all.some((line) => document.querySelector('[data-presence-line]')?.textContent.includes(line)), lines, { timeout: 4000 }).catch(() => null);
    if (!spoke) walk.note('逆転の一言', '道 相手が話さない');
    await walk.wait(250);
    await walk.see('逆転の一言', { match: true });
    move = await jumpToComeback(walk, 1, () => ({ reversals: [51] }));
    await playUsi(walk, move);
    if (!await walk.waitFor('[data-result-name]', 20000)) throw new Error('結果の窓に1局の名前が出ない');
    const name = await walk.page.evaluate(() => document.querySelector('[data-result-name] strong').textContent);
    await seeResult(walk);
    await walk.tap('[data-kansenki-open]', { must: true, wait: 700 });
    await seeScroll(walk, '観戦記', '[data-kansenki]');
    const written = await walk.page.evaluate(() => document.querySelector('[data-kansenki-name]')?.textContent.trim() ?? '');
    if (!written.includes(name)) walk.note('観戦記', `道 名前が違う「${name}」と「${written}」`);
    await walk.tap('[data-kansenki-close]', { must: true });
    await seeShare(walk, '画像');
  },

  /** 学習対局: 作戦カード・飛車の振り先・危機センサー・長い台詞・投了・解析レベル。 */
  async 学習対局(walk) {
    await walk.enter('play', '[data-play-match]', '~自由対局');
    await walk.tap('=学習対局', { must: true });
    await seeScroll(walk, '対局準備', '.shogi-game__pregame');
    await walk.tap('.shogi-game__pregame-start', { must: true });
    await walk.wait(3200);
    await walk.see('始め', { match: true });
    await seePlans(walk);
    await seeTools(walk);
    await seeWaza(walk);
    await seeMenu(walk);
    await resign(walk);
    await seeResult(walk);
  },

  async 竜王戦(walk) {
    await walk.enter('play', '[data-tournament="ryuo"]', '~大会');
    await seeEntry(walk, 'ryuo');
    await walk.tap('[data-tournament-play]', { must: true, wait: 900 });
    await seeTournamentGame(walk);
    await winNow(walk);
    await seeTournamentResult(walk);
    await seeEvent(walk, '大会へ戻った');
    // 2局目からは負けて、期の終わりの画面と賞状まで。
    for (let game = 1; game <= 6 && await advance(walk, '[data-tournament-play]', `${game}局目のあと`) === 'play'; game += 1) {
      await seeEvent(walk, `${game + 1}局目の前`);
      await walk.tap('[data-tournament-play]', { must: true, wait: 900 });
      await startEventGame(walk);
      await resign(walk);
      await seeTournamentResult(walk, `${game + 1}局目の結果`);
    }
    await seeEvent(walk, '期の終わり');
  },

  async 名人戦(walk) {
    await walk.enter('play', '[data-tournament="meijin"]', '~大会');
    await seeEntry(walk, 'meijin');
    await walk.tap('[data-meijin-play]', { must: true, wait: 900 });
    await startEventGame(walk);
    await walk.see('始め', { match: true });
    await seeTitleMatch(walk);
    await winNow(walk);
    await seeTournamentResult(walk);
    await seeEvent(walk, '大会へ戻った');
    for (let game = 1; game <= 12 && await advance(walk, '[data-meijin-play]', `${Math.min(game, 2)}局目のあと`) === 'play'; game += 1) {
      await walk.tap('[data-meijin-play]', { must: true, wait: 900 });
      await startEventGame(walk);
      await resign(walk);
      if (!await walk.waitFor('.shogi-game__result-panel', 12000)) throw new Error('結果の窓が出ない');
      await leaveResult(walk);
    }
    await seeEvent(walk, '期の終わり');
  },

  async ペア将棋(walk) {
    await walk.enter('play', '[data-tournament="pair"]', '~大会');
    await seeScroll(walk, 'シート', '[data-pair-sheet]');
    await walk.tap('[data-pair-single]', { must: true, wait: 900 });
    await startEventGame(walk);
    await walk.see('始め', { match: true });
    await seeGreeting(walk);
    await playTurn(walk);
    await winNow(walk);
    await seeTournamentResult(walk);
  },

  async お祭り(walk) {
    await walk.enter('play', '[data-tournament="weekly"]', '~大会');
    await seeScroll(walk, 'シート', '[data-weekly-sheet]');
    await walk.tap('[data-weekly-book]', { must: true });
    await seeScroll(walk, '判子帳', '[data-weekly-sheet]');
    await walk.tap('[data-weekly-back]', { must: true });
    await walk.tap('[data-weekly-start]', { must: true, wait: 900 });
    await startEventGame(walk);
    await walk.see('始め', { match: true });
    await playTurn(walk);
    await playMove(walk);
    await resign(walk);
    await seeResult(walk);
    await seeMyRelay(walk);
  },

  async 五人抜き(walk) {
    await walk.enter('play', '[data-tournament="gonin"]', '~大会');
    await seeScroll(walk, 'はじめ', '[data-gonin-sheet]');
    await walk.tap('[data-gonin-start]', { must: true, wait: 900 });
    for (let no = 1; no <= 5; no += 1) {
      await startEventGame(walk);
      if (no === 1 || no === 5) await walk.see(`${no}人目の始め`, { match: true });
      await winNow(walk);
      if (no === 5) break;
      await seeTournamentResult(walk, `${no}人目に勝った結果`);
      // 札を選ぶ(背水のあとは2枚)。
      await seeScroll(walk, `${no}人抜きの札`, '[data-gonin-sheet]');
      for (let i = 0; i < 3 && !await walk.has('[data-gonin-take]'); i += 1) await walk.tap(`[data-gonin-offer-card]:nth-child(${i + 1})`, { must: true });
      await walk.see(`${no}人抜きの札を選んだ`);
      await walk.tap('[data-gonin-take]', { must: true, wait: 900 });
      // 手持ちの札を使って、戻す。
      await seeScroll(walk, `次の${no + 1}人目`, '[data-gonin-sheet]');
      if (await walk.tap('[data-gonin-hand-card]:first-child:not(:disabled)', { wait: 600 })) {
        await walk.see(`次の${no + 1}人目に札を使う`);
        await walk.tap('[data-gonin-hand-card][aria-pressed="true"]', { must: true });
      }
      await walk.tap('[data-gonin-play]', { must: true, wait: 900 });
    }
    await seeTournamentResult(walk, '大将に勝った結果');
    await seeScroll(walk, '終わり', '[data-gonin-sheet]');
    // 負けたら、結果の窓からすぐ1人目へ。
    await walk.tap('[data-gonin-start]', { must: true, wait: 900 });
    await startEventGame(walk);
    await resign(walk);
    if (!await walk.waitFor('[data-gonin-replay]', 12000)) throw new Error('やり直すボタンが出ない');
    await seeTournamentResult(walk, '負けた結果');
    await startEventGame(walk);
    await walk.see('やり直した1人目', { match: true });
  },

  async 今日の対局(walk) {
    await walk.enter('play', '[data-tournament="today"]', '~大会');
    await seeScroll(walk, 'シート', '[data-today-sheet]');
    await walk.tap('[data-today-begin]', { must: true, wait: 900 });
    await seeScroll(walk, '対局の準備', '[data-today-sheet]');
    if (await walk.tap('[data-today-detail]')) {
      await seeScroll(walk, '日程と道のり', '[data-today-sheet]');
      await walk.tap('[data-today-back]', { must: true });
    }
    await walk.tap('[data-today-play]', { must: true, wait: 900 });
    await startEventGame(walk);
    await walk.see('始め', { match: true });
    await playTurn(walk);
    await winNow(walk);
    await seeTournamentResult(walk);
    await walk.see('対局のあと');
  },

  /** 好敵手に申し込む1局(名鑑のくわしい情報から)。形を選ぶ・手の内がそろう・中断して名鑑から再開・リロード・もう一局・名鑑のその人へ戻る。 */
  async 好敵手(walk) {
    const roster = createRoster({ seed: 4242, userGroup: 6 });
    const rival = Object.values(roster.players).find((member) => !member.story && member.repertoire?.usage && member.group === 6);
    const forms = friendlyForms(rival, friendlyPerson(emptyFriendly(), rival.id));
    roster.vsUser = { [rival.id]: { wins: 1, losses: 3, streak: -3, lastNo: 0, lastEvent: 'ryuo', lastWin: false, byEvent: { ryuo: { wins: 1, losses: 3 } } } };
    await walk.page.evaluate(([prefix, values]) => { for (const [key, value] of Object.entries(values)) localStorage.setItem(`${prefix}${key}`, JSON.stringify(value)); }, [PREFIX, {
      'ryuo-roster': roster, 'rivals:v1': { seeded: true, people: {}, rivals: [{ id: rival.id, name: rival.name, dan: rival.dan }], past: [], note: null },
      // 2つは受けた形にしておき、この1局に勝つと手の内が全部そろう(結果の窓の文がいちばん長い)。
      'friendly:v1': { people: { [rival.id]: { ...friendlyPerson(emptyFriendly(), rival.id), forms: Object.fromEntries(forms.slice(1).map(({ id }) => [id, 'met'])) } }, run: null },
    }]);
    await walk.page.evaluate((key) => localStorage.setItem(key, 'book'), `${PREFIX}note-tab`);
    await walk.page.reload();
    const read = (key) => walk.page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), `${PREFIX}${key}`);
    const officialText = async () => JSON.stringify([(await read('ryuo-roster')).vsUser, (await read('rivals:v1')).people, (await read('player-rating'))?.games ?? 0]);
    const official = await officialText();
    /** 名鑑のその人のくわしい情報が開いているか。 */
    const seeMember = async (place) => {
      if (!await walk.waitFor(`[data-member-detail="${rival.id}"]`, 8000)) throw new Error(`${place}: 名鑑のその人が開かない`);
      await walk.wait(500);
      await seeScroll(walk, place, '[data-book-detail]');
    };
    await walk.enter('note', '[data-book-filter="watch"]', '~やこびノート');
    if (!await walk.has(`[data-member-detail="${rival.id}"]`)) await walk.tap(`[data-book-member="${rival.id}"]`, { must: true });
    await seeMember('くわしい情報');
    await walk.tap('[data-invite-form]:nth-child(2)', { must: true });
    await walk.see('形を選んだ');
    await walk.tap('[data-book-invite]', { must: true, wait: 900 });
    await startEventGame(walk);
    await walk.see('始め', { match: true });
    await playTurn(walk);
    if (!await walk.tap('=中断')) await openMenuItem(walk, '対局を中断する');
    await walk.tap('=中断する', { must: true, wait: 1000 });
    await walk.see('中断したホーム');
    await walk.enter('note', '[data-book-filter="watch"]', '~やこびノート');
    if (!await walk.has(`[data-member-detail="${rival.id}"]`)) await walk.tap(`[data-book-member="${rival.id}"]`, { must: true });
    await seeMember('中断のある名鑑');
    await walk.tap('[data-book-resume]', { must: true, wait: 1500 });
    await walk.see('再開', { match: true });
    await winNow(walk);
    await seeResult(walk);
    await walk.page.reload();
    if (!await walk.waitFor('[data-friendly-replay]', 15000)) throw new Error('リロードのあと、結果の窓が戻らない');
    await walk.see('リロードした結果');
    await walk.tap('[data-friendly-replay]', { must: true, wait: 900 });
    await startEventGame(walk);
    walk.board = null;
    await walk.see('もう一局', { match: true });
    await resign(walk);
    await seeResult(walk, '負けた結果');
    await walk.tap('[data-friendly-back]', { must: true, wait: 1200 });
    await seeMember('名鑑へ戻った');
    const { people } = await read('friendly:v1');
    const { wins, losses } = people[rival.id];
    if (wins !== 1 || losses !== 1) walk.note('名鑑へ戻った', `道 非公式の記録が合わない ${wins}勝${losses}敗`);
    if (!people[rival.id].known) walk.note('名鑑へ戻った', '道 手の内を全部受けたのに、この人のことが増えない');
    if (await officialText() !== official) walk.note('名鑑へ戻った', '道 公式の成績かレーティングが動いた');
    // もう1局。結果の窓から、名鑑ではなく中継へ。
    await walk.tap('[data-book-invite]', { must: true, wait: 900 });
    await startEventGame(walk);
    await playMove(walk);
    await resign(walk);
    await seeResult(walk, '3局目の結果');
    await seeMyRelay(walk);
  },

  async 団体戦(walk) {
    await walk.enter('play', '[data-tournament="team"]', '~大会');
    await walk.skipScenes();
    await seeScroll(walk, '形をえらぶ', '[data-team-battle]');
    await walk.tap('[data-pick-card="pro"]', { must: true, wait: 700 });
    if (!await walk.has('[data-team-draft-open]')) await walk.tap('[data-pick-card="pro"]', { must: true, wait: 700 });
    await walk.wait(700);
    await walk.skipScenes();
    await seeScroll(walk, '入口', '[data-team-battle]');
    if (await walk.tap('[data-team-draft-open]')) {
      await seeScroll(walk, 'ドラフト', '[data-team-draft-sheet]');
      await walk.tap('[data-team-draft-auto]');
      await walk.tap('[data-team-draft-sheet] [data-team-close], [data-team-draft-sheet] .shogi-tournament__sheet-close');
    }
    await walk.tap('[data-pick-action="enter"]', { must: true, wait: 900 });
    await walk.skipScenes();
    await seeScroll(walk, '大会の画面', '[data-team-battle]');
    for (let i = 0; i < 20 && !await walk.has('[data-team-play]'); i += 1) await walk.tap('[data-team-choose="user"]', { wait: 700 }) || await walk.wait(700);
    await walk.see('次の対局');
    await walk.tap('[data-team-play]', { must: true, wait: 900 });
    await startEventGame(walk);
    await walk.see('始め', { match: true });
    if (await walk.tap('[data-team-peek-open]', { wait: 900 })) {
      await walk.see('仲間の盤');
      await walk.tap('[data-team-peek-close]', { must: true });
    }
    await playTurn(walk);
    for (let i = 0; i < 20 && !await walk.has('[data-team-news]'); i += 1) await walk.wait(500);
    await walk.see('仲間の速報', { match: true });
    await winNow(walk);
    await seeTournamentResult(walk);
    await seeEvent(walk, '大会へ戻った');
  },

  /** 終盤戦: 押すとすぐ始まる。指して、投了して、結果を見る。 */
  async 終盤戦(walk) {
    await walk.enter('learn', '[data-endgame-tile]', '~終盤戦');
    await walk.wait(2000);
    await walk.see('始め', { match: true });
    await walk.wait(4000);
    await walk.see('助言', { match: true });
    await resign(walk);
    await seeResult(walk);
  },

  async 将棋教室(walk) {
    await walk.enter('learn', '=将棋教室', '~将棋教室');
    await seeScroll(walk, '始める所', '.shogi-tutorial');
    await walk.tap('[data-placement="beginner"]', { must: true, wait: 900 });
    if (await walk.has('[data-tutorial-map]')) {
      await seeScroll(walk, '地図', '.shogi-tutorial');
      await walk.tap('[data-tutorial-continue], [data-map-current]', { must: true, wait: 900 });
    }
    // 最初の課(将棋盤を見てみよう)。まちがえた時の札も見る。
    await walk.see('課の始め');
    for (let i = 0; i < 6 && !await walk.has('[data-tutorial-mark]') && !await boardOpen(walk); i += 1) await walk.tap('[data-tutorial-bubble]', { wait: 500 });
    await walk.see('動かす課題');
    await walk.move(55, 54);
    await walk.wait(500);
    await walk.see('ちがう所へ動かした');
    await walk.tap('=やり直す');
    await walk.move(55, 44);
    await walk.wait(900);
    await walk.see('できた');
    await walk.tap('[data-tutorial-bubble]', { wait: 700 });
    await walk.see('えらぶ課題');
    await walk.tap('=3七');
    await walk.see('ちがう答え');
    await walk.tap('=7三', { wait: 700 });
    await walk.see('正しい答え');
    await walk.tap('[data-tutorial-bubble]', { wait: 700 });
    await walk.move(55, 66);
    await walk.wait(400);
    await walk.move(66, 67);
    await walk.wait(700);
    await walk.see('課の終わり');
    await walk.tap('[data-tutorial-bubble]', { wait: 700 });
    await walk.see('クリアの知らせ');
    await walk.tap('[data-stage-clear]', { wait: 900 });
    await walk.see('次の課');
    // 残りの課は、とばしながら形を見る。
    for (let i = 0; i < 14; i += 1) {
      if (!await walk.tap('[data-next-chapter]', { wait: 900 }) && !await walk.tap('[data-tutorial-skip]', { wait: 900 })) break;
      await walk.see(`とばした先${i + 1}`);
      await walk.tap('[data-tutorial-bubble]', { wait: 500 });
      await walk.see(`とばした先${i + 1}の続き`);
    }
  },

  async 問題集(walk) {
    await walk.enter('learn', '=問題集', '~問題集');
    await seeScroll(walk, '選ぶ', '.shogi-problems, .shogi-dex');
    await walk.tap('==詰将棋', { must: true });
    await seeScroll(walk, '詰将棋の種類', '.shogi-problems, .shogi-dex');
    await walk.tap('[data-tsume-kind="tsume"]', { must: true });
    await walk.tap('[data-tsume-ply="1"]', { must: true });
    await walk.see('1手詰めの一覧');
    await walk.tap('.shogi-tutorial__continue', { must: true, wait: 900 });
    await walk.see('問題');
    await walk.tap('=ヒント', { wait: 600 });
    await walk.see('ヒント');
    // 1問目は▲2三角成まで。成らないと詰まないので、まちがいの形も見られる。
    await walk.move(41, 23);
    await walk.tapPromotion('.not-promote');
    await walk.wait(900);
    await walk.see('ちがう手');
    await walk.tap('=もう一度', { wait: 700 });
    await walk.tap('=答えを見る', { wait: 700 });
    await walk.see('答え');
    await walk.tap('=解き直す', { wait: 700 });
    await walk.move(41, 23);
    await walk.tapPromotion('.promote');
    await walk.wait(1200);
    await walk.see('正解');
    await walk.tap('=次の問題', { must: true, wait: 900 });
    await walk.see('次の問題');
  },

  async 解答選手権(walk) {
    await walk.enter('play', '[data-tournament="tsume"]', '~大会');
    await seeScroll(walk, '入口', '[data-tsume-champ]');
    await walk.tap('[data-tsume-division]', { must: true, wait: 300 });
    await walk.see('区間の札');
    await walk.wait(1500);
    await walk.see('問題');
    await walk.tap('[data-tsume-hint]');
    await walk.see('ヒント');
    await walk.tap('[data-tsume-back]');
    await walk.see('やめる確認');
    await walk.tap('=続ける');
    for (let i = 0; i < 60 && !await walk.has('[data-tsume-result]'); i += 1) {
      if (await walk.has('[data-tsume-section-end]')) {
        await seeScroll(walk, '区間の結果', '[data-tsume-champ]');
        await walk.tap('[data-tsume-next-section]', { must: true, wait: 1700 });
      } else if (!await walk.tap('[data-tsume-skip]', { wait: 1300 })) await walk.wait(500);
    }
    await seeScroll(walk, '結果', '[data-tsume-champ]');
    if (await walk.tap('[data-tsume-retry]', { wait: 900 })) await walk.see('解き直し');
  },
};

if (options.list) { console.log(Object.keys(ROUTES).join('\n')); process.exit(0); }
const seed = options.seed ? JSON.parse(readFileSync(options.seed, 'utf8')) : {};
mkdirSync(options.out, { recursive: true });
const { chromium } = loadPlaywright();
const browser = await chromium.launch();

async function run(route, size) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const walk = new Walk(page, route, size);
  for (const file of readdirSync(options.out)) if (file.startsWith(`${walk.tag}-`)) rmSync(join(options.out, file));
  page.on('pageerror', (error) => walk.note('エラー', error.message));
  await page.route(/firestore|googleapis/, (request) => request.abort());
  await page.addInitScript(([prefix, first]) => {
    if (!sessionStorage.getItem('play-through')) {
      sessionStorage.setItem('play-through', '1');
      localStorage.clear();
      for (const [key, value] of Object.entries(first)) localStorage.setItem(`${prefix}${key}`, JSON.stringify(value));
    }
    const jump = sessionStorage.getItem('play-through-jump');
    if (!jump) return;
    sessionStorage.removeItem('play-through-jump');
    const [key, value] = JSON.parse(jump);
    localStorage.setItem(key, JSON.stringify(value));
  }, [PREFIX, { ...FIRST, ...seed }]);
  try {
    await page.goto(options.url);
    await ROUTES[route](walk);
  } catch (error) {
    walk.lines.push(`${walk.tag} 道の途中で止まった: ${error.message.split('\n')[0]}`);
    await page.screenshot({ path: join(options.out, `${walk.tag}-99止まった.png`) }).catch(() => {});
  }
  await context.close();
  console.log(walk.lines.length ? walk.lines.join('\n') : `${walk.tag}: よし`);
  return walk.lines.length;
}

const sizes = options.sizes.split(',').map((size) => size.split('x').map(Number));
const only = options.only ? options.only.split(',') : Object.keys(ROUTES);
const queue = only.flatMap((route) => sizes.map((size) => [route, size]));
let count = 0;
await Promise.all(Array.from({ length: Number(options.jobs) }, async () => {
  while (queue.length) {
    const found = await run(...queue.shift());
    count += found;
  }
}));
await browser.close();
console.log(`見つけた所 ${count}件 / 写真: ${options.out}`);
process.exitCode = count ? 1 : 0;
