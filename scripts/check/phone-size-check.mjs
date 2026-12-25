// 画面の確認: 主な画面をスマホの大きさで順に開き、図・盤・一覧が小さく潰れていないかを測って一覧にする。
// スマホのブラウザはアドレスバーの分だけ背が低い(390×664など)。390×844だけで見ると、潰れに気づけない(docs/design/player-world-note-design.mdの8-8)。
// 使い方(先に npm run build と node scripts/check/serve-static.mjs を起動しておく):
//   node scripts/check/phone-size-check.mjs [--sizes 360x560,390x664,844x330] [--only ノート,名人戦] [--seed seed.json] [--out <写真の置き場所>] [--jobs 3] [--url http://127.0.0.1:8766/game.html]
// --seedは { "保存の名前の後ろ(meijin-careerなど)": 値 } のJSON。大会の途中や、能力のチャートの入ったノートを見るときに渡す。
// 出たものは「見に行く所」で、誤りとは限らない(送れる欄の続きなど)。写真と合わせて判断する。

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(name); } catch { /* 次を試す */ }
  }
  throw new Error('Playwrightが見つかりません。リポジトリの外に用意してください。');
}

const options = { sizes: '360x560,390x664,844x330', out: join(tmpdir(), 'shogi-phone-size'), url: 'http://127.0.0.1:8766/game.html', only: '', seed: '', jobs: '3' };
for (let i = 2; i < process.argv.length; i += 2) options[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const seed = options.seed ? JSON.parse(readFileSync(options.seed, 'utf8')) : {};
mkdirSync(options.out, { recursive: true });

/** 開く画面: [名前, ホームのタブ, 押す所(「=文字」はその文字で始まるボタン。空はタブそのもの)] */
const event = (id) => `[data-tournament="${id}"]`;
const station = (id) => `[data-road-station="${id}"]`;
const SCREENS = [
  ['ノート', 'note', ''], ['竜王戦', 'play', event('ryuo')], ['名人戦', 'play', event('meijin')], ['今日の対局', 'play', event('today')], ['お祭り', 'play', event('weekly')], ['五人抜き', 'play', event('gonin')],
  ['ペア将棋', 'play', event('pair')], ['団体戦', 'play', event('team')], ['解答選手権', 'play', event('tsume')], ['研修会', 'play', station('kenshukai')],
  ['奨励会', 'play', station('shoreikai')], ['棋士の1年', 'play', station('pro-year')], ['師匠の1年', 'play', station('disciple')], ['対局準備', 'play', '[data-play-match]'],
  ['教室', 'learn', '=将棋教室'], ['問題集', 'learn', '=問題集'], ['脳トレ', 'learn', '=脳トレ'],
  ['定跡図鑑', 'dex', '=定跡図鑑'], ['棋譜図鑑', 'dex', '=棋譜図鑑'], ['研究', 'dex', '=研究'],
];

/** 画面の中で測る: 小さい図・盤、低い送り窓、画面の外へ出る横はみ出し、小さい字とボタン。 */
function measure() {
  const found = [];
  const name = (el) => [el.tagName.toLowerCase(), ...[...el.classList].slice(0, 2)].join('.');
  const seen = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    const box = el.getBoundingClientRect();
    const y = box.top + box.height / 2;
    if (y < 0 || y >= innerHeight) return false;
    const top = document.elementFromPoint(Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1), y);
    return Boolean(top) && (el.contains(top) || top.contains(el));
  };
  if (document.scrollingElement.scrollWidth > innerWidth) found.push(`横はみ出し 幅${document.scrollingElement.scrollWidth}`);
  for (const el of document.querySelectorAll('.shogi-game *')) {
    if (el.closest('[inert]') || !seen(el)) continue;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const size = `${Math.round(box.width)}x${Math.round(box.height)}`;
    const text = el.textContent.trim().slice(0, 8);
    if (el.matches('.shogi-radar:not(.shogi-radar--bare)') && box.width < 160) found.push(`チャートが小さい ${name(el)} ${size}`);
    if (el.matches('.formation-thumb') && box.width < 90) found.push(`小さな盤が小さい ${name(el)} ${size}`);
    if (el.matches('.board.operation') && box.width && box.width < 170) found.push(`盤が小さい ${name(el)} ${size}`);
    if (/auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 4 && el.clientHeight < 110) found.push(`送り窓が低い ${name(el)} 高さ${el.clientHeight}/${el.scrollHeight}`);
    if (el.matches('button') && (box.height < 32 || box.width < 28)) found.push(`ボタンが小さい ${name(el)} ${size}「${text}」`);
    if (!el.closest('svg, .shogi-match-root') && [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()) && parseFloat(style.fontSize) < 9) {
      found.push(`字が小さい ${name(el)} ${parseFloat(style.fontSize).toFixed(1)}px「${text}」`);
    }
  }
  const kinds = new Map();
  for (const line of found) {
    const key = line.replace(/「.*」/, '').replace(/[\d.]+/g, '#');
    kinds.set(key, { line: kinds.get(key)?.line ?? line, count: (kinds.get(key)?.count ?? 0) + 1 });
  }
  return [...kinds.values()].map(({ line, count }) => (count > 1 ? `${line} ×${count}` : line));
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch();

async function tap(page, target) {
  const hit = await page.evaluate((target) => {
    const all = [...document.querySelectorAll(target[0] === '=' ? 'button, a, [role=button]' : target)]
      .filter((el) => el.getBoundingClientRect().width && el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]'));
    const el = target[0] === '=' ? all.filter((item) => item.textContent.trim().startsWith(target.slice(1))).pop() : all.pop();
    el?.click();
    return Boolean(el);
  }, target);
  await page.waitForTimeout(450);
  return hit;
}

/** 見えている切り替え(まだ開いていないもの)に番号を付け、名前を返す。 */
const markTabs = (page, key) => page.evaluate((key) => [...document.querySelectorAll('[role=tab]:not([data-size-walk]):not([data-home-tab-button])')]
  .filter((el) => el.getBoundingClientRect().width && el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]'))
  .map((el, index) => { el.dataset.sizeWalk = `${key}-${index}`; return el.textContent.trim().replace(/[\s/]+/g, '').slice(0, 6); }), key);

async function walk([name, tab, target], sizes) {
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log(name, 'PAGEERROR', error.message));
  await page.route(/firestore|googleapis/, (route) => route.abort());
  await page.addInitScript((seed) => {
    const prefix = 'yacobihime:shogi-match:';
    localStorage.clear();
    const first = { 'welcome:v1': { choice: 'player', at: 1 }, 'player-name:v1': { name: 'やこび' }, 'home-near:v1': { all: true, seen: [] } };
    for (const [key, value] of Object.entries({ ...first, ...seed })) localStorage.setItem(`${prefix}${key}`, JSON.stringify(value));
  }, seed);
  await page.goto(options.url);
  await page.waitForSelector('[data-home-stage], .shogi-title__tile', { state: 'attached' });
  await page.waitForTimeout(500);
  await tap(page, '[data-ladder-notice-ok]');
  await tap(page, `[data-home-tab-button="${tab}"]`);
  if (target && !await tap(page, target)) { console.log(name, '入れなかった'); await context.close(); return; }
  await page.waitForTimeout(800);
  // はじめの場面と「続きから」の札を進める。
  for (let i = 0; i < 4 && await tap(page, '[data-novel-skip-now], [data-novel-skip], [data-scene-skip], [data-versus], [data-milestone-close]'); i += 1);
  await tap(page, '=続きから');
  const see = async (label) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      const tag = `${width}x${height}-${name}${label}`;
      await page.screenshot({ path: join(options.out, `${tag}.png`) });
      for (const line of await page.evaluate(measure)) console.log(`${tag}: ${line}`);
    }
  };
  await see('');
  const tabs = await markTabs(page, 'a');
  for (let i = 0; i < tabs.length; i += 1) {
    await tap(page, `[data-size-walk="a-${i}"]`);
    if (i) await see(`-${tabs[i]}`);
    const inner = await markTabs(page, `b${i}`);
    for (let j = 1; j < Math.min(inner.length, 6); j += 1) if (await tap(page, `[data-size-walk="b${i}-${j}"]`)) await see(`-${tabs[i]}-${inner[j]}`);
  }
  await context.close();
}

const sizes = options.sizes.split(',').map((size) => size.split('x').map(Number));
const only = options.only ? options.only.split(',') : null;
const queue = SCREENS.filter(([name]) => !only || only.includes(name));
await Promise.all(Array.from({ length: Number(options.jobs) }, async () => {
  while (queue.length) {
    const screen = queue.shift();
    await walk(screen, sizes).catch((error) => console.log(screen[0], '失敗', error.message.split('\n')[0]));
  }
}));
await browser.close();
console.log(`写真: ${options.out}`);
