// ホームがスマホのブラウザで1画面に収まるかを測る(docs/design/home-roadmap-design.mdの5章)。
// 使い方(先に npm run build と node scripts/check/serve-static.mjs 8766 を起動しておく):
//   node scripts/check/home-fit-check.mjs [--out <写真の置き場所>] [--url http://127.0.0.1:8766/game.html] [--seed seed.json] [--only narrow,desktop]
// 見える大きさ(住所の帯とツールバーを除く)ごとに、ホームの欄(.shogi-home)の中身の下の端が見える高さに入るかを見る。
// 「長い文」の段では、つぎはこれの説明・記録の帯の札・2つ目の入口・同期の印と一言を、いちばん長くなる形に書き換えて測る。
// ホームに行を足したら、これで溢れないことを確かめる(新しい1行にせず、すでにある行の中に入れる)。
// タイルの名前がはみ出していないか(5-7)と、中身が下のタブ・左の列に重なっていないか(6章)も見る。
// 相棒が立つホーム(縦向き・PCやタブレットの横・スマホの横。9章・9-19・9-22の1)では、4つの色のそれぞれで、四隅の札・左右のボタン・
// 文の窓・下のボタン・下の帯が画面に入り、互いに重ならないか、相棒の顔に掛からないか、文が切れないか、押す所が44px・字が12px以上あるかと、
// あそぶ・まなぶのタブと「棋士の道」の地図が溢れないかを見る。色ごとに相棒も替え、きせかえのシートも開いて見る。
// 「今までの形」のホーム(9-20。縦向きはHomeClassic.vue、横向きは前からのタイトル画面)も、同じ大きさで見る(色の欄がclassic)。
// 「育ち」の段は、あそぶの近くの遊びがいちばん多く並ぶ人(育つ景色。10章)。ほかの段は「全部見る」の形で、「はじめて」は3つだけ。
// 1度に何枚かのページを並べて開く(--jobs。省くと8)。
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
/** 見る大きさの名前(コンマ区切り)。省くと全部。 */
const only = option('only', null)?.split(',');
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
  // スマホの横(9-22の1)。いちばん小さい大きさ・小さいiPhone・Android・ブラウザの帯があるとき・ないとき。
  ['low-smallest', 640, 320],
  ['iphone-se-side', 667, 331],
  ['android-side', 740, 360],
  ['landscape', 844, 340],
  ['iphone14-side', 844, 390],
  ['promax-side', 932, 430],
  ['tablet', 820, 1180],
  ['tablet-wide', 1024, 768],
  ['desktop', 1366, 768],
  // 広い画面の境目と、ユーザーの写真の大きさ(タイルの名前がはみ出した。5-7)。
  ['wide-edge', 1100, 700],
  ['laptop', 1280, 720],
  ['fullhd', 1918, 906],
  ['fullhd-full', 1920, 1080],
];

/** 相棒が立つホームで見る色と、その色で立たせる相棒・背景。 */
const SKINS = [['navy', 'yakobihime', 'star'], ['green', 'hanane', 'hall'], ['warm', 'momoka', 'room'], ['blue', 'hanane', 'sky']];
const CLASSIC = ['classic', 'momoka', 'star'];
const ALL_UNLOCKED = ['bg:room', 'bg:hall', 'bg:sky', 'skin:green', 'skin:warm', 'skin:blue'];

/** いちばん長くなる形に書き換える(longは称号のある人。青では称号のない人の形を見る。高さは文の長さで変わるところだけ)。 */
function stress(long) {
  const set = (selector, text) => { const el = document.querySelector(selector); if (el) el.textContent = text; };
  // 今ある文のうち長いもの(竜王戦の対策。ryuo-next.mjsのcounterReason)。
  set('.shogi-title__next-label', '天鷺羽音対策');
  set('.shogi-title__goal', '竜王戦 もう出られるよ');
  set('.shogi-stage__goal b', '竜王戦 もう出られるよ');
  set('.shogi-title__next-desc', '得意の四間飛車（42%）を、本番と同じ後手で試そう。記録には残らないよ');
  set('.shogi-title__bubble', 'おかえり！ 続きから指そう');
  const main = document.querySelector('.shogi-title__record-main');
  if (main && !main.querySelector('[data-stress-badge]')) {
    main.insertAdjacentHTML('beforeend', '<span class="shogi-title__record-badge" data-stress-badge>竜王戦5組</span><span class="shogi-title__record-badge shogi-title__record-badge--streak" data-stress-badge>続けて12日</span>');
  }
  set('.shogi-title__name-text', 'やこびひめ');
  // 相棒が立つホーム(9章・9-19)。文の窓は2行(16字と12字)、理由と2つ目の入口・段級・称号・おしらせはいちばん長い形。
  const all = (selector, text) => document.querySelectorAll(selector).forEach((el) => { el.textContent = text; });
  set('.l-talk p', 'おかえり、今日もいっしょに指そうね。続きから指そう');
  set('.l-why p', '得意の四間飛車（42%）を、本番と同じ後手で試そう。記録には残らないよ');
  const why = document.querySelector('.l-why');
  if (why && !why.querySelector('button')) why.insertAdjacentHTML('beforeend', '<button type="button"></button>');
  set('.l-why button', '続きを指す（決勝T1回戦）');
  set('[data-next-label]', 'やこび姫からの復習の1問を解き直す');
  document.querySelector('.l-cta')?.classList.add('is-long');
  set('.l-me__name b', 'やこびひめやこびひめ');
  document.querySelectorAll('.l-me__grade, .u-rank__shield').forEach((el) => { el.innerHTML = '<span>タイトル</span><span>保持者</span>'; });
  const to = document.querySelector('.l-me__to');
  if (to) to.innerHTML = `<span class="l-me__goal">${long ? '<span class="l-me__long">トップ棋士まで</span>' : '<span class="l-me__long l-me__xl">タイトル保持者まで</span>'}<span>あと120</span></span>${long ? '<em>竜王戦5組</em>' : ''}`;
  all('.u-gauge:first-child > span', 'あと120でアマ三段');
  const gauges = document.querySelector('.u-gauges');
  if (gauges && !gauges.querySelector('.u-gauge--week')) gauges.insertAdjacentHTML('beforeend', '<div class="u-gauge u-gauge--week"><b>稽古</b><span>今週5日</span><i class="l-bar"></i></div>');
  const chips = document.querySelector('.u-chips');
  if (chips) chips.innerHTML = '<span class="u-chip u-chip--name"><span>やこびひめやこびひめ</span></span><span class="u-chip u-chip--badge"><span>竜王戦5組</span></span><span class="u-chip"><span>賞状12</span></span><span class="u-chip"><span>120日</span></span>';
  const tools = document.querySelector('.lobby--room .l-tools');
  if (tools && !tools.querySelector('.l-stat')) tools.insertAdjacentHTML('afterbegin', `<span class="l-stat l-g">${tools.closest('.lobby--wide') ? '120日つづけた</span><span class="l-stat l-g">賞状 12' : '120日'}</span>`);
  document.querySelectorAll('.l-news, .l-today, .u-event').forEach((el) => el.remove());
  const lobby = document.querySelector('.lobby');
  // スマホの横には、おしらせの札がない(9-22の1)。
  // いちばん長いのは、ほかの棋士の結果(docs/design/today-match-design.mdの10-4)。
  if (lobby?.classList.contains('lobby--low')) { /* 足さない */ }
  else if (lobby?.classList.contains('lobby--uma')) lobby.insertAdjacentHTML('beforeend', '<button type="button" class="u-event"><span class="u-event__body"><b class="u-event__lead">挑戦者決定戦 第3局</b><b class="u-event__big is-long">決勝トーナメント1回戦</b><span class="u-event__note">次は金剛寺源一郎 八段</span></span></button>');
  else if (lobby) lobby.insertAdjacentHTML('beforeend', '<button type="button" class="l-news l-g" data-home-banner="today-news"><span class="l-news__body"><span class="l-news__pic"></span><span class="l-news__text"><b>挑戦者決定戦 第3局</b><small>天鷺善彦九段が佐々木八段に勝ち</small></span></span></button>');
  // 今までの形(9-20)。
  set('.shogi-stage__talk p', 'おかえり、今日もいっしょに指そうね。続きから指そう');
  set('.shogi-stage__callout', '得意の四間飛車（42%）を、本番と同じ後手で試そう。記録には残らないよ');
  const cluster = document.querySelector('.shogi-stage__cluster-top');
  if (cluster && !cluster.querySelector('.shogi-stage__sub')) cluster.insertAdjacentHTML('beforeend', '<button type="button" class="shogi-stage__sub"></button>');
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
    subOverGo: Boolean(overlap(sub, go) || overlap(box(document.querySelector('.shogi-title__goal')), go)),
    small,
  };
}

/** 相棒が立つホーム(9章)の部品が画面に入り、互いに重ならないか。 */
function measureStage() {
  const box = (el) => el && el.getBoundingClientRect();
  const vis = (el) => { const b = box(el); return b && b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const parts = ['.l-me', '.u-rank', '.u-gauges', '.u-chips', '.l-tools', '.l-news', '.l-today', '.u-event', '.l-side--left', '.l-side--right', '.u-arrow--prev', '.u-arrow--next', '.l-talk', '.l-why', '.l-cta', '.l-big[data-story-tile]', '.l-big[data-home-pillar]', '.u-story', '.u-squares', '.u-go', '.l-dock', '.shogi-title__tabs', '.dress',
    '.shogi-stage__me', '.shogi-stage__goal', '.shogi-stage__menu-button', '.shogi-stage__banner', '.shogi-stage__col--left', '.shogi-stage__col--right', '.shogi-stage__talk', '.shogi-stage__cluster'];
  const items = parts.map((s) => [s, document.querySelector(s)]).filter(([, el]) => vis(el)).map(([s, el]) => [s, box(el)]);
  // 相棒の顔(絵の中の割合で決めた四角)にも、札とボタンを掛けない。
  const partner = document.querySelector('.lobby__partner, .shogi-stage__partner');
  const classic = partner.classList.contains('shogi-stage__partner');
  const p = box(partner);
  const [faceTop, faceBottom, faceHalf] = partner.matches('.lobby__partner--sprite, .shogi-stage__partner--sprite') ? [0.19, 0.42, 0.2] : [0.05, 0.15, 0.13];
  items.push(['顔', { left: p.left + p.width * (0.5 - faceHalf), right: p.left + p.width * (0.5 + faceHalf), top: p.top + p.height * faceTop, bottom: p.top + p.height * faceBottom }]);
  // 自分の札の中身が、札の外へ出ていないか。
  const card = document.querySelector('.l-me');
  const spillMe = vis(card) ? [...card.querySelectorAll('.l-me__name > *, .l-me__to, .l-me__to > em, .l-bar')].filter((el) => vis(el) && box(el).right > box(card).right + 1).length : 0;
  const overlaps = [];
  if (spillMe) overlaps.push('.l-meの中身が外へ');
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i][1];
      const b = items[j][1];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${items[i][0]}×${items[j][0]}`);
    }
  }
  const outside = items.filter(([, b]) => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1).map(([s, b]) => `${s}(${[b.left, b.top, b.right, b.bottom].map(Math.round)})`);
  const small = [...document.querySelectorAll('[data-home-stage] button')].filter(vis).filter((el) => {
    const b = box(el);
    return b.width < 43.5 || b.height < 43.5;
  }).map((el) => `${el.className.split(' ')[0]}:${Math.round(box(el).height)}`);
  // 字が12pxより小さくなっていないか(飾りの紋章の中の2行の段級だけは除く)。
  // 今までの形は、丸いボタンの字が前から小さい(前のまま残す形なので見ない)。
  const tiny = classic ? [] : [...new Set([...document.querySelectorAll('[data-home-stage] *, .shogi-title__tab-label')].filter((el) => vis(el) && !el.closest('.u-rank__shield') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 11.99).map((el) => el.className || el.tagName))];
  // 文が、枠の中で切れていないか。
  const clipped = ['.l-talk p', '.l-why p', '.l-why button', '.l-cta strong', '.l-cta', '.u-go__cap', '.l-news__text', '.l-me__to', '.u-gauge', '.u-gauge--week', '.u-event__body', '.dress__row', '.shogi-stage__talk p', '.shogi-stage__callout', '.shogi-stage__goal', '.shogi-stage__sub', '.shogi-stage__next-text b'].filter((s) => {
    const el = document.querySelector(s);
    if (!el || !vis(el)) return false;
    // 吹き出しのしっぽ(::after)は数えず、文の範囲が枠の中にあるかを見る。
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const frame = box(el);
    return el.scrollWidth > el.clientWidth + 1 || text.bottom > frame.bottom + 1 || text.top < frame.top - 1;
  });
  return { overlaps, outside, small, tiny, clipped, pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}

/** あそぶ(9-5)・まなぶのタブが1画面に収まり、下のタブに重ならず、札の字が札の外へ出ていないか。スマホの横では、送る箱は面のほう。 */
function measureTab(selector) {
  const play = document.querySelector(selector);
  const panel = play.closest('.shogi-title__panel');
  const bar = document.querySelector('.shogi-title__tabs').getBoundingClientRect();
  const under = [...play.querySelectorAll('button')].filter((el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.bottom > bar.top + 1;
  }).length;
  const small = [...play.querySelectorAll('button')].filter((el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height < 43.5;
  }).map((el) => `${el.className.split(' ')[0]}:${Math.round(el.getBoundingClientRect().height)}`);
  const tiny = panel.closest('.shogi-home--low') ? [...new Set([...play.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().width > 0 && !el.closest('svg') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 11.99).map((el) => el.className || el.tagName))] : [];
  return { overflow: Math.max(play.scrollHeight - play.clientHeight, panel.scrollHeight - panel.clientHeight), under, small, tiny, spill: spillOf(play) };
  /** 札の中の字が、札の枠から出ている札の名前。 */
  function spillOf(root) {
    return [...root.querySelectorAll('button')].filter((card) => {
      const c = card.getBoundingClientRect();
      const range = document.createRange();
      return c.width > 0 && [...card.querySelectorAll('strong, small, b, .shogi-title__label')].some((el) => {
        if (el.getBoundingClientRect().width === 0 || getComputedStyle(el).position === 'absolute') return false;
        range.selectNodeContents(el);
        const t = range.getBoundingClientRect();
        return t.right > c.right + 1 || t.left < c.left - 1 || t.bottom > c.bottom + 1 || t.top < c.top - 1;
      });
    }).map((card) => card.textContent.trim().slice(0, 8));
  }
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
let failed = 0;
/** 相棒が立つホームになる大きさか(useHomeShape.tsのHOME_WIDE_QUERYと同じ)。 */
const isStage = (width, height) => height >= width || (width >= 640 && height >= 320);
/** スマホの横の形か(useHomeShape.tsのHOME_ROOMY_QUERYに足りない横向き)。おしらせの札がない。 */
const isLow = (width, height) => width > height && !(width >= 960 && height >= 560);
// 「はじめて」の段は、まだ何も開いていない人のきせかえ(条件の1行と、押したときの一言が増えて、いちばん高くなる)。
const runs = ['real', 'stress', 'first', 'grown'].flatMap((mode) => SIZES.filter(([name]) => !only || only.includes(name)).flatMap((size) => (isStage(size[1], size[2]) && mode !== 'first' ? (mode === 'grown' ? [SKINS[0], CLASSIC] : [...SKINS, CLASSIC]) : [SKINS[0]]).map((skin) => ({ mode, size, skin }))));
/** 遊びの見せ方(10章)。近くの遊びが7つ並ぶのは、竜王戦を含めて7局指した人。 */
const GROWN = { 'player-rating': { version: 3, rating: 210, games: 7, wins: 3, losses: 4, draws: 0, history: [], events: { ryuo: { wins: 1, losses: 0, draws: 0 } } }, 'home-near:v1': { all: false, seen: [] } };
const VIEW = { real: { 'home-near:v1': { all: true, seen: [] } }, stress: { 'home-near:v1': { all: true, seen: [] } }, first: {}, grown: GROWN };
const describeTab = (m) => `${m.overflow > 1 ? ` 溢れ${m.overflow}px` : ''}${m.under ? ` タブに重なる: ${m.under}` : ''}${m.small.length ? ` 44px未満: ${m.small.join(' ')}` : ''}${m.tiny.length ? ` 12px未満: ${m.tiny.join(' ')}` : ''}${m.spill.length ? ` 字が札の外: ${m.spill.join('・')}` : ''}`;
async function check({ mode, size: [name, width, height], skin: [skin, partner, bg] }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 900 });
  await page.addInitScript(([seed, look]) => {
    if (sessionStorage.getItem('home-fit-seeded')) return;
    sessionStorage.setItem('home-fit-seeded', '1');
    localStorage.clear();
    const prefix = 'yacobihime:shogi-match:';
    localStorage.setItem(`${prefix}welcome:v1`, JSON.stringify({ choice: 'player', at: 1 }));
    localStorage.setItem(`${prefix}player-name:v1`, JSON.stringify({ name: 'やこび' }));
    localStorage.setItem(`${prefix}home-skin:v1`, JSON.stringify({ layoutPicked: true, layout: look.skin === 'classic' ? 'classic' : 'lobby', skin: look.skin, bg: look.bg, bgPicked: true, unlocked: look.unlocked, fresh: [] }));
    localStorage.setItem(`${prefix}partner:v1`, JSON.stringify({ selected: look.partner, met: { hanane: true, momoka: true }, bonds: {} }));
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(`${prefix}${key}`, JSON.stringify(value));
  }, [{ ...VIEW[mode], ...seed }, { skin, bg, partner, unlocked: mode === 'first' ? [] : ALL_UNLOCKED }]);
  await page.goto(url);
  await page.waitForSelector('.shogi-home');
  if (await page.locator('[data-ladder-notice-ok]').count()) await page.click('[data-ladder-notice-ok]');
  // 動きの途中で測らない。おしらせは、進み具合を数え終えてから出る(1.5秒後)。
  await page.addStyleTag({ content: '.shogi-stage *, .lobby *, .lobby { animation: none !important; transition: none !important; }' });
  // 書き換える前にも待つ(あとから届いた本物の札が、書き換えた札に重なって数が増えるため)。
  if (isStage(width, height) && !isLow(width, height) && skin !== 'classic') await page.waitForSelector('[data-home-banner]', { state: 'attached', timeout: 8000 }).catch(() => {});
  // 今日の対局の札は数え終える前に出るので、緑は「稽古」の札が届くのも待つ。
  if (mode === 'stress' && skin === 'green') await page.waitForSelector('.u-gauge--week', { state: 'attached', timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(400);
  if (mode === 'stress') await page.evaluate(stress, skin !== 'blue');
  // 端末が混んでいると、描き終わる前に測ってしまう。部品の位置が0.3秒動かなくなるまで待つ。
  for (let last = '', same = 0, i = 0; same < 2 && i < 20; i += 1) {
    const now = await page.evaluate(() => [...document.querySelectorAll('.shogi-home *')].map((el) => { const b = el.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.width)}`; }).join());
    same = now === last ? same + 1 : 0;
    last = now;
    await page.waitForTimeout(150);
  }
  if (await page.locator('[data-home-stage]').count()) {
    const shot = `${out}/${mode}-${name}-${skin}`;
    const st = await page.evaluate(measureStage);
    const describe = (m) => `${m.overlaps.length ? ` 重なる: ${m.overlaps.join(' ')}` : ''}${m.outside.length ? ` 画面の外: ${m.outside.join(' ')}` : ''}${m.small.length ? ` 44px未満: ${m.small.join(' ')}` : ''}${m.tiny.length ? ` 12px未満: ${m.tiny.join(' ')}` : ''}${m.clipped.length ? ` 文が切れる: ${m.clipped.join(' ')}` : ''}${m.pageOverflowX > 0 ? ` 横はみ出し${m.pageOverflowX}px` : ''}`;
    if (out) await page.screenshot({ path: `${shot}.png` });
    // きせかえのシート(書き換えていないときだけ)。
    let dress = '';
    if (mode !== 'stress' && skin !== 'classic') {
      await page.click('[data-home-dress-open]');
      if (mode === 'first') await page.click('[data-dress="skin:blue"]');
      await page.waitForTimeout(150);
      dress = describe(await page.evaluate(measureStage));
      if (out) await page.screenshot({ path: `${shot}-dress.png` });
      await page.click('[data-home-dress-close]');
    }
    // 横向きは、下の帯の「大会」であそぶの画面へ。
    if (width > height) await page.click('[data-lobby-mode="tournament"]');
    else await page.click('[data-home-tab-button="play"]');
    await page.waitForTimeout(250);
    const play = describeTab(await page.evaluate(measureTab, '.shogi-play'));
    if (out) await page.screenshot({ path: `${shot}-play.png` });
    await page.click('[data-home-tab-button="learn"]');
    await page.waitForTimeout(150);
    const learn = describeTab(await page.evaluate(measureTab, '[data-home-group="learn"]'));
    if (out) await page.screenshot({ path: `${shot}-learn.png` });
    // 棋士の道の地図(横向きの帯と緑の札から開く)。
    await page.click('[data-home-tab-button="home"]');
    await page.waitForTimeout(100);
    let map = '';
    if (await page.locator('[data-lobby-mode="road"]').count()) {
      await page.click('[data-lobby-mode="road"]');
      await page.waitForSelector('[data-pro-road-map]');
      await page.waitForTimeout(150);
      map = await page.evaluate(() => {
        const root = document.querySelector('[data-pro-road-map]');
        const cards = [...root.querySelectorAll('[data-road-station], [data-pro-road-close], [data-pro-road-says]')];
        const outside = cards.filter((el) => { const b = el.getBoundingClientRect(); return b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1; }).length;
        return `${outside ? ` 画面の外: ${outside}` : ''}${root.scrollHeight > root.clientHeight + 1 ? ` 溢れ${root.scrollHeight - root.clientHeight}px` : ''}`;
      });
      if (out) await page.screenshot({ path: `${shot}-road.png` });
    }
    const stage = describe(st);
    const ok = !stage && !dress && !play && !learn && !map;
    if (!ok) failed += 1;
    console.log(`${ok ? 'OK ' : 'NG '} ${mode.padEnd(6)} ${name.padEnd(17)} ${width}x${height} ${skin.padEnd(5)} 相棒のホーム${stage} / きせかえ${dress} / あそぶ${play} / まなぶ${learn} / 棋士の道${map}`);
    await page.close();
    return;
  }
  const m = await page.evaluate(measure);
  const portrait = height > width && height >= 540 && width >= 320;
  const ok = (!portrait || m.scroll <= 0) && m.pageOverflowX <= 0 && !m.subOverGo && m.small.length === 0 && m.spill.length === 0 && m.underBar === 0;
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK ' : 'NG '} ${mode.padEnd(6)} ${name.padEnd(17)} ${width}x${height} ${skin === 'classic' ? 'classic ' : ''}中身 ${m.contentTop}〜${m.contentBottom}/${m.viewHeight}px スクロール ${Math.max(0, m.scroll)}px${m.pageOverflowX > 0 ? ` 横はみ出し${m.pageOverflowX}px` : ''}${m.subOverGo ? ' 2つ目の入口が「はじめる」に重なる' : ''}${m.small.length ? ` 44px未満: ${m.small.join(' ')}` : ''}${m.spill.length ? ` 名前がはみ出す: ${m.spill.join('・')}` : ''}${m.underBar ? ` タブに重なる: ${m.underBar}` : ''}`);
  if (out) await page.screenshot({ path: `${out}/${mode}-${name}${skin === 'classic' ? '-classic' : ''}.png` });
  await page.close();
}
await Promise.all(Array.from({ length: Number(option('jobs', 8)) }, async () => { while (runs.length) await check(runs.shift()); }));
await browser.close();
if (failed) {
  console.log(`${failed}件が収まらない`);
  process.exitCode = 1;
}
