// ホームがスマホのブラウザで1画面に収まるかを測る(docs/home-roadmap-design.mdの5章)。
// 使い方(先に npm run build と node scripts/serve-static.mjs 8766 を起動しておく):
//   node scripts/home-fit-check.mjs [--out <写真の置き場所>] [--url http://127.0.0.1:8766/game.html] [--seed seed.json]
// 見える大きさ(住所の帯とツールバーを除く)ごとに、ホームの欄(.shogi-home)の中身の下の端が見える高さに入るかを見る。
// 「長い文」の段では、つぎはこれの説明・記録の帯の札・2つ目の入口・同期の印と一言を、いちばん長くなる形に書き換えて測る。
// ホームに行を足したら、これで溢れないことを確かめる(新しい1行にせず、すでにある行の中に入れる)。
// タイルの名前がはみ出していないか(5-7)と、中身が下のタブ・左の列に重なっていないか(6章)も見る。
// 縦向きの相棒が立つホーム(9章)では、四隅の札・左右のボタン・文の窓・下のボタンが画面に入り、互いに重ならないかと、
// あそぶのタブが溢れないかを見る。
// Playwrightはリポジトリの依存に入れない。入っている環境(require('playwright')か/opt/node-tools)のものを使う。

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(name); } catch { /* 次を試す */ }
  }
  throw new Error('Playwrightが見つかりません。リポジトリの外に用意してください。');
}

const args = process.argv.slice(2);
const option = (key, fallback) => {
  const index = args.indexOf(`--${key}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const out = option('out', null);
const url = option('url', 'http://127.0.0.1:8766/game.html');
const seedFile = option('seed', null);
const seed = seedFile ? JSON.parse(readFileSync(seedFile, 'utf8')) : {};
if (out) mkdirSync(out, { recursive: true });

/** 縦向きで1画面に収める大きさ(5-1の表)。横向き・タブレット・PCは今の配置で収まるかを見る。 */
const SIZES = [
  ['iphone-se-safari', 375, 553],
  ['small-android', 360, 640],
  ['iphone14-safari', 390, 664],
  ['android-chrome', 412, 780],
  ['iphone14-full', 390, 844],
  ['narrow', 320, 568],
  ['landscape', 844, 340],
  ['tablet', 820, 1180],
  ['desktop', 1366, 768],
  // 広い画面の境目と、ユーザーの写真の大きさ(タイルの名前がはみ出した。5-7)。
  ['wide-edge', 1100, 700],
  ['laptop', 1280, 720],
  ['fullhd', 1918, 906],
];

/** いちばん長くなる形に書き換える(高さは文の長さで変わるところだけ)。 */
function stress() {
  const set = (selector, text) => { const el = document.querySelector(selector); if (el) el.textContent = text; };
  // 今ある文のうち長いもの(竜王戦の対策。ryuo-next.mjsのcounterReason)。
  set('.shogi-title__next-label', '天鷺羽音対策');
  set('.shogi-title__next-desc', '得意の四間飛車（42%）を、本番と同じ後手で試そう。記録には残らないよ');
  set('.shogi-title__bubble', 'おかえり！ 続きから指そう');
  const main = document.querySelector('.shogi-title__record-main');
  if (main && !main.querySelector('[data-stress-badge]')) {
    main.insertAdjacentHTML('beforeend', '<span class="shogi-title__record-badge" data-stress-badge>竜王戦5組</span><span class="shogi-title__record-badge shogi-title__record-badge--streak" data-stress-badge>続けて12日</span>');
  }
  set('.shogi-title__name-text', 'やこびひめ');
  // 相棒が立つホーム(9章)。文の窓は2行(16字と12字)、呼びかけと2つ目の入口はいちばん長い形。
  set('.shogi-stage__talk p', 'おかえり、今日もいっしょに指そうね。続きから指そう');
  set('.shogi-stage__callout', '得意の四間飛車（42%）を、本番と同じ後手で試そう。記録には残らないよ');
  const top = document.querySelector('.shogi-stage__cluster-top');
  if (top && !top.querySelector('.shogi-stage__sub')) top.insertAdjacentHTML('beforeend', '<button type="button" class="shogi-stage__sub"></button>');
  set('.shogi-stage__sub', '続きを指す（決勝T1回戦）');
  set('.shogi-stage__next-text b', '将棋教室ではじめる');
  document.querySelector('.shogi-stage__next-text b')?.classList.add('shogi-stage__next-long');
  set('.shogi-stage__me b', 'やこびひめ');
  const wrap = document.querySelector('.shogi-title__next-wrap');
  let sub = document.querySelector('.shogi-title__next-sub');
  if (wrap && !sub) {
    wrap.insertAdjacentHTML('beforeend', '<button type="button" class="shogi-title__next-sub"></button>');
    sub = wrap.querySelector('.shogi-title__next-sub');
  }
  wrap?.classList.add('shogi-title__next-wrap--sub');
  if (sub) sub.textContent = '続きを指す（決勝T1回戦）';
  const sync = document.querySelector('.shogi-title__sync');
  if (sync && !sync.querySelector('.shogi-title__sync-mark')) sync.insertAdjacentHTML('beforeend', '<span class="shogi-title__sync-mark shogi-title__sync-mark--choose">!</span>');
  const row = document.querySelector('.shogi-title__record-row');
  if (row && !row.querySelector('.shogi-title__sync-toast')) row.insertAdjacentHTML('beforeend', '<p class="shogi-title__sync-toast">ほかの端末の記録と違います。どちらを使うか選んでね</p>');
}

function measure() {
  const home = document.querySelector('.shogi-home');
  const rect = home.getBoundingClientRect();
  const children = [...home.children].filter((el) => getComputedStyle(el).display !== 'none' && getComputedStyle(el).position !== 'absolute');
  const bottom = Math.max(...children.map((el) => el.getBoundingClientRect().bottom));
  const top = Math.min(...children.map((el) => el.getBoundingClientRect().top));
  const box = (el) => (el ? el.getBoundingClientRect() : null);
  const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const sub = box(document.querySelector('.shogi-title__next-sub'));
  const go = box(document.querySelector('.shogi-title__next-go'));
  const small = [...home.querySelectorAll('button')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height < 43.5;
  }).map((el) => `${el.className.split(' ')[0]}:${Math.round(el.getBoundingClientRect().height)}`);
  // タイルの名前がタイルの枠からはみ出していないか(5-7)。
  const spill = [...home.querySelectorAll('.shogi-title__tile')].filter((tile) => {
    const label = tile.querySelector('.shogi-title__label');
    if (!label || label.getBoundingClientRect().width === 0) return false;
    const t = tile.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    return l.right > t.right - 2 || l.left < t.left + 2 || label.scrollWidth > label.clientWidth + 1;
  }).map((tile) => tile.querySelector('.shogi-title__label').textContent.trim());
  // 見えているタブの中身が、下のタブ(左の列)に重なっていないか(6章)。
  const bar = box(document.querySelector('.shogi-title__tabs'));
  const underBar = [...home.querySelectorAll('.shogi-title__panel:not(.shogi-title__panel--off) button, .shogi-title__hero')]
    .filter((el) => el.getBoundingClientRect().width > 0 && overlap(el.getBoundingClientRect(), bar)).length;
  return {
    spill,
    underBar,
    scroll: home.scrollHeight - home.clientHeight,
    contentTop: Math.round(top - rect.top),
    contentBottom: Math.round(bottom - rect.top),
    viewHeight: Math.round(rect.height),
    pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    subOverGo: Boolean(overlap(sub, go)),
    small,
  };
}

/** 相棒が立つホーム(9章)の部品が画面に入り、互いに重ならないか。 */
function measureStage() {
  const box = (el) => el && el.getBoundingClientRect();
  const vis = (el) => { const b = box(el); return b && b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const parts = ['.shogi-stage__me', '.shogi-stage__menu-button', '.shogi-stage__banner', '.shogi-stage__col--left', '.shogi-stage__col--right', '.shogi-stage__talk', '.shogi-stage__cluster', '.shogi-title__tabs'];
  const items = parts.map((s) => [s, document.querySelector(s)]).filter(([, el]) => vis(el)).map(([s, el]) => [s, box(el)]);
  const overlaps = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i][1];
      const b = items[j][1];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${items[i][0]}×${items[j][0]}`);
    }
  }
  const outside = items.filter(([, b]) => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1).map(([s]) => s);
  const small = [...document.querySelectorAll('[data-home-stage] button')].filter(vis).filter((el) => {
    const b = box(el);
    return b.width < 43.5 || b.height < 43.5;
  }).map((el) => `${el.className.split(' ')[0]}:${Math.round(box(el).height)}`);
  // 文の窓・呼びかけ・2つ目の入口の文が、枠の中で切れていないか。
  const clipped = ['.shogi-stage__talk p', '.shogi-stage__callout', '.shogi-stage__sub', '.shogi-stage__next-text b'].filter((s) => {
    const el = document.querySelector(s);
    if (!el || !vis(el)) return false;
    // 吹き出しのしっぽ(::after)は数えず、文の範囲が枠の中にあるかを見る。
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const frame = box(el);
    return el.scrollWidth > el.clientWidth + 1 || text.bottom > frame.bottom + 1 || text.top < frame.top - 1;
  });
  return { overlaps, outside, small, clipped, pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}

/** あそぶのタブ(9-5)が1画面に収まり、下のタブに重ならないか。 */
function measurePlay() {
  const play = document.querySelector('.shogi-play');
  const bar = document.querySelector('.shogi-title__tabs').getBoundingClientRect();
  const under = [...play.querySelectorAll('button')].filter((el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.bottom > bar.top + 1;
  }).length;
  const small = [...play.querySelectorAll('button')].filter((el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height < 43.5;
  }).map((el) => `${el.className.split(' ')[0]}:${Math.round(el.getBoundingClientRect().height)}`);
  return { overflow: play.scrollHeight - play.clientHeight, under, small };
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
let failed = 0;
for (const mode of ['real', 'stress']) {
  for (const [name, width, height] of SIZES) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 900 });
    await page.addInitScript((seed) => {
      if (sessionStorage.getItem('home-fit-seeded')) return;
      sessionStorage.setItem('home-fit-seeded', '1');
      localStorage.clear();
      const prefix = 'yacobihime:shogi-match:';
      localStorage.setItem(`${prefix}welcome:v1`, JSON.stringify({ choice: 'player', at: 1 }));
      localStorage.setItem(`${prefix}player-name:v1`, JSON.stringify({ name: 'やこび' }));
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(`${prefix}${key}`, JSON.stringify(value));
    }, seed);
    await page.goto(url);
    await page.waitForSelector('.shogi-home');
    if (await page.locator('[data-ladder-notice-ok]').count()) await page.click('[data-ladder-notice-ok]');
    await page.waitForTimeout(400);
    if (mode === 'stress') await page.evaluate(stress);
    await page.waitForTimeout(100);
    if (await page.locator('[data-home-stage]').count()) {
      // 相棒が立つホーム(縦向き。9章)。
      const st = await page.evaluate(measureStage);
      const stOk = !st.overlaps.length && !st.outside.length && !st.small.length && !st.clipped.length && st.pageOverflowX <= 0;
      await page.click('[data-home-tab-button="play"]');
      await page.waitForTimeout(250);
      const pl = await page.evaluate(measurePlay);
      const plOk = pl.overflow <= 1 && !pl.under && !pl.small.length;
      if (!stOk || !plOk) failed += 1;
      console.log(`${stOk && plOk ? 'OK ' : 'NG '} ${mode.padEnd(6)} ${name.padEnd(17)} ${width}x${height} 相棒のホーム${st.overlaps.length ? ` 重なる: ${st.overlaps.join(' ')}` : ''}${st.outside.length ? ` 画面の外: ${st.outside.join(' ')}` : ''}${st.small.length ? ` 44px未満: ${st.small.join(' ')}` : ''}${st.clipped.length ? ` 文が切れる: ${st.clipped.join(' ')}` : ''}${st.pageOverflowX > 0 ? ` 横はみ出し${st.pageOverflowX}px` : ''} / あそぶ${pl.overflow > 1 ? ` 溢れ${pl.overflow}px` : ''}${pl.under ? ` タブに重なる: ${pl.under}` : ''}${pl.small.length ? ` 44px未満: ${pl.small.join(' ')}` : ''}`);
      if (out) await page.screenshot({ path: `${out}/${mode}-${name}-play.png` });
      await page.click('[data-home-tab-button="home"]');
      await page.waitForTimeout(250);
      if (out) await page.screenshot({ path: `${out}/${mode}-${name}.png` });
      await page.close();
      continue;
    }
    const m = await page.evaluate(measure);
    const portrait = height > width && height >= 540 && width >= 320;
    const ok = (!portrait || m.scroll <= 0) && m.pageOverflowX <= 0 && !m.subOverGo && m.small.length === 0 && m.spill.length === 0 && m.underBar === 0;
    if (!ok) failed += 1;
    console.log(`${ok ? 'OK ' : 'NG '} ${mode.padEnd(6)} ${name.padEnd(17)} ${width}x${height} 中身 ${m.contentTop}〜${m.contentBottom}/${m.viewHeight}px スクロール ${Math.max(0, m.scroll)}px${m.pageOverflowX > 0 ? ` 横はみ出し${m.pageOverflowX}px` : ''}${m.subOverGo ? ' 2つ目の入口が「はじめる」に重なる' : ''}${m.small.length ? ` 44px未満: ${m.small.join(' ')}` : ''}${m.spill.length ? ` 名前がはみ出す: ${m.spill.join('・')}` : ''}${m.underBar ? ` タブに重なる: ${m.underBar}` : ''}`);
    if (out) await page.screenshot({ path: `${out}/${mode}-${name}.png` });
    await page.close();
  }
}
await browser.close();
if (failed) {
  console.log(`${failed}件が収まらない`);
  process.exitCode = 1;
}
