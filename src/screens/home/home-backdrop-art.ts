/**
 * ホームの背景の絵(docs/design/home-roadmap-design.mdの9-19)。部室は写真のような絵(public/home/room-*.webp)、ほかの3つはここで描く。
 * 選んだ1枚だけを組み立てる。文字列はすべてここで決めたもので、記録や入力は入らない。
 */

/** 星: [x, y, 色(0白・1橙・2藤), 形(0点・1小さい十字・2大きい十字)] */
const STARS = [[250,60,1,1],[400,250,2,0],[520,90,0,1],[610,330,1,2],[690,170,2,0],[760,60,1,0],[1110,70,2,1],[1190,170,1,2],[1500,60,0,1],[1540,270,2,0],[1440,360,0,1],[230,250,0,1],[330,430,0,1],[560,480,2,0],[640,560,0,1],[980,430,2,0],[960,560,1,1],[30,560,0,0],[590,30,2,0]];
const STAR_COLORS = ["#fffcf5", "#f1a54d", "#d8d0ff"];

function spark(x: number, y: number, color: number, shape: number) {
  const u = 8;
  const rect = (a: number, b: number, w: number, h: number) => `<rect x="${x + a * u}" y="${y + b * u}" width="${w * u}" height="${h * u}" fill="${STAR_COLORS[color]}"/>`;
  if (shape === 2) return rect(0, -5, 1, 11) + rect(-3, 0, 7, 1) + rect(-1, -1, 3, 3);
  return shape ? rect(0, -2, 1, 5) + rect(-2, 0, 5, 1) : rect(0, 0, 1, 1);
}
/** 段々の山。 */
function steps(x: number, y: number, w: number, h: number, n: number) {
  let d = `M${x - w} ${y + h}`;
  for (let i = 0; i < n; i += 1) d += `H${x - w + (w * i) / n}V${y + h - (h * (i + 1)) / n}`;
  for (let i = n - 1; i >= 0; i -= 1) d += `H${x + w - (w * i) / n}V${y + h - (h * i) / n}`;
  return `${d}Z`;
}
const svg = (body: string) => `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
let gradientNo = 0;
/** 縦のグラデーション。[id, 定義]。 */
function gradient(colors: string[]): [string, string] {
  gradientNo += 1;
  const id = `home-sky-${gradientNo}`;
  return [id, `<linearGradient id="${id}" x2="0" y2="1">${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join("")}</linearGradient>`];
}
const cloud = (x: number, y: number, z: number, o = 1) => `<g transform="translate(${x} ${y}) scale(${z})" opacity="${o}"><path d="M-150 40C-190 40-190-10-145-12-140-60-70-80-35-45-10-100 80-95 90-35 130-60 185-20 160 12 195 40 160 50 140 40Z" fill="#fff"/><path d="M-150 40C-172 40-182 22-175 8-120 34 60 30 172 14 185 40 155 48 140 40Z" fill="#cfe6f5"/></g>`;

function skyArt() {
  const a = gradient(['#4eb2ee','#a5dcf8','#eefaff']),b = gradient(['#a9e07a','#5db83f']),c = gradient(['#8fd35f','#3f9a2d']);
  return svg(`<defs>${a[1]+b[1]+c[1]}</defs><path d="M0 0h1600v900H0z" fill="url(#${a[0]})"/>${cloud(330,190,1.25)+cloud(1010,130,1)+cloud(1400,290,1.45)+cloud(720,330,.8,.85)+cloud(60,380,.9,.8)}<path d="M0 560C200 470 420 500 620 545 860 450 1130 480 1290 530 1430 490 1540 500 1600 520V900H0z" fill="#9fd2c4"/><path d="M0 620C260 540 520 590 800 610 1080 540 1380 560 1600 600V900H0z" fill="url(#${b[0]})"/><path d="M0 740C380 640 760 690 1600 660V900H0z" fill="url(#${c[0]})"/><path d="M930 900C900 800 1060 770 1010 715 980 690 1010 678 1040 672 1075 700 1150 730 1130 790 1120 830 1190 860 1220 900z" fill="#f4e3b4"/><g fill="#2f8436"><circle cx="1330" cy="560" r="44"/><circle cx="1380" cy="575" r="36"/><circle cx="1286" cy="580" r="32"/><circle cx="190" cy="575" r="40"/><circle cx="238" cy="590" r="30"/></g><g fill="#4fa94a"><circle cx="1318" cy="546" r="30"/><circle cx="180" cy="562" r="27"/></g>`);
}
function hallArt() {
  const a = gradient(['#8fcdf0','#c5e8f8','#eef9fd']),b = gradient(['#dfe8ec','#bccbd2']);
  let w = '';
  for(let x=20;x<1600;x+=130)w+=`<path d="M${x} 0h14v560h-14z" fill="#f3f8fa"/><path d="M${x+14} 0h5v560h-5z" fill="#b9d3df"/>`;
  let f = '';
  for(let x=-7;x<=7;x++)f+=`<path d="M${800+x*75} 610L${800+x*260} 900" stroke="#9fb1b9" stroke-width="3" opacity=".45"/>`;
  return svg(`<defs>${a[1]+b[1]}</defs><path d="M0 0h1600v560H0z" fill="url(#${a[0]})"/>${cloud(240,150,1.2,.9)+cloud(700,110,.9,.9)+cloud(980,250,1.1,.8)+cloud(1400,130,1.3,.9)}<path d="M0 500c90-60 170-50 250-15 70-60 190-60 270-5 90-50 180-45 260 5 80-60 200-60 290 0 90-50 180-50 270 0 80-45 170-45 260-5v80H0z" fill="#a9d6b4" opacity=".85"/>${w}<path d="M0 206h1600v12H0z" fill="#f3f8fa"/><path d="M0 548h1600v26H0z" fill="#fff"/><path d="M0 574h1600v36H0z" fill="#d3dee3"/><path d="M0 610h1600v290H0z" fill="url(#${b[0]})"/>${f}<g fill="#fff" opacity=".28"><path d="M250 0h150L120 900H-90zM760 0h90L560 900H430zM1240 0h190L1010 900H770z"/></g>`);
}
/** おしらせの札の下に来る、大きな橙の星(今日の対局の札が出ている日は描かない)。 */
const BANNER_STAR = STARS.find(([x, y]) => x === 1190 && y === 170);
function starArt(clear = false) {
  return svg(`<g shape-rendering="crispEdges"><path d="M0 0h1600v900H0z" fill="#1d303f"/>${STARS.filter((star)=>!clear||star!==BANNER_STAR).map(([x,y,k,z])=>spark(x,y,k,z)).join('')}<path d="${steps(1335,330,560,570,20)}" fill="#2b465b"/><path d="${steps(1335,330,84,86,3)}" fill="#fffcf5"/><path d="M1295 330h80v-14h-80zM1303 316h12v-34h-12zM1319 316h12v-40h-12zM1335 316h12v-40h-12zM1351 316h12v-34h-12z" fill="#f1a54d"/><path d="${steps(200,600,420,300,11)}" fill="#2b465b"/><path d="M1335 420v60h-70v70h130v80h-190v90h260v100h-330v80" fill="none" stroke="#f1a54d" stroke-width="8" stroke-dasharray="8 16"/><path d="M0 850H200V830H460V846H740V826H1000V842H1250V822H1600V900H0z" fill="#1d303f"/></g>`);
}
const ART: Record<string, (clear?: boolean) => string> = { sky: skyArt, hall: hallArt, star: starArt };
/** clearは、札の下の大きな星を描かない(星空の山だけ)。 */
export const backdropArt = (id: string, clear = false) => ART[id]?.(clear) ?? "";

/** 星空の山の、頭の横の小さな月(ドットの三日月に見える満月)。 */
export function moonArt() {
  const n = 17;
  let body = "";
  for (let y = -n; y < n; y += 1) {
    const w = Math.round(Math.sqrt(n * n - (y + 0.5) ** 2));
    body += `<rect x="${n - w}" y="${y + n}" width="${2 * w}" height="1.02" fill="#d8d0ff"/>`;
    const edge = Math.round(Math.sqrt(Math.max(0, n * n - (y + 4.5) ** 2))) - 5;
    if (edge > -w) body += `<rect x="${n - w}" y="${y + n}" width="${Math.max(0, Math.min(w - edge, 5))}" height="1.02" fill="#fffcf5"/>`;
  }
  return `<svg viewBox="0 0 34 34" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}
