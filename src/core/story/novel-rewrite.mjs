// 台本の書き直しで、変えるとゲームが壊れる所だけを確かめる(docs/guide/novel-rewrite-agent.md)。画面に依存しない。
// 道具はnpm run novel:rewrite-check(scripts/check/novel-rewrite-check.mjs)。文章・話の運び・題名・背景・演出は、書く人に任せるので見ない。

import { parseNovelScript } from './novel-script.mjs';

/** 頭の項目のうち、出すコードが頼っているので変えないもの(題名・背景・あらすじは変えてよい)。 */
const FIXED_META = ['id', 'cast', 'voices', 'vars', 'start', 'exclaim'];
/** 消してよい差し込み(飾りの言葉)。ほかの差し込みは、その場面でしか分からないこと(結果・相手の名前など)を伝えるので残す。 */
const OPTIONAL = ['name', 'you', 'title', 'scenery', 'crowns', 'total', 'years', 'run', 'won', 'score', 'played', 'event', 'round'];

/** 頭の項目(`id:`など)。 */
function header(source) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const raw of String(source).replace(/\r\n?/g, '\n').split('\n')) {
    const row = raw.trim();
    const meta = row.match(/^([a-z]+)\s*:\s*(.*)$/);
    if (meta && FIXED_META.includes(meta[1]) && !(meta[1] in out)) out[meta[1]] = meta[2].trim();
  }
  return out;
}

const choicesOf = (scene) => scene.lines.flatMap((line) => line.choices ?? []);
const allLines = (scene) => scene.lines.flatMap((line) => [line, ...(line.choices ?? []).flatMap((choice) => choice.reply)]);
const placeholders = (scene) => new Set([...JSON.stringify([allLines(scene).map((line) => [line.name, line.text]), choicesOf(scene).map((choice) => choice.label)]).matchAll(/\{(\w+)\}/g)].map((match) => match[1]));

/**
 * 書き直しの前と後を比べ、直すことを文で返す(空なら合格)。
 * @param {string} before
 * @param {string} after
 * @returns {string[]}
 */
export function rewriteProblems(before, after) {
  const old = parseNovelScript(before).scene;
  const { scene, problems } = parseNovelScript(after);
  const out = problems.map((problem) => `${problem.line ?? '-'}行目: ${problem.message}`);
  const [was, now] = [header(before), header(after)];
  for (const key of FIXED_META) if ((was[key] ?? '') !== (now[key] ?? '')) out.push(`「${key}」は変えません。もとは「${was[key] ?? '(なし)'}」、いまは「${now[key] ?? '(なし)'}」。`);
  const values = (target) => target.lines.filter((line) => line.choices).map((line) => line.choices.map((choice) => choice.value).join(' ')).join(' / ');
  if (values(old) !== values(scene)) out.push(`選択肢の数・順番・{答えの名前}は変えません。もとは「${values(old) || 'なし'}」、いまは「${values(scene) || 'なし'}」。`);
  const [had, has] = [placeholders(old), placeholders(scene)];
  const id = was.id ?? '';
  const optional = (/** @type {string} */ key) => OPTIONAL.includes(key) && !(key === 'title' && /-eve/.test(id));
  for (const key of had) if (!optional(key) && !has.has(key)) out.push(`差し込み「{${key}}」が本文から消えています。この場面でしか分からないことなので残します。`);
  for (const key of has) if (!['name', 'you'].includes(key) && !had.has(key)) out.push(`差し込み「{${key}}」は、もとの本文にありません。`);
  // {record}は、ないときに行ごと消える。ほかの文と同じ行に書くと、消えずに文だけが残る。
  const alone = (/** @type {any} */ target) => allLines(target).some((line) => line.text === '{record}');
  if (alone(old) && !alone(scene)) out.push('「{record}」は、その行に1つだけ書きます(中身がないとき、行ごと消えるため)。');
  const texts = allLines(scene).map((line) => line.text).join('\n');
  if (/^disciple-/.test(id)) {
    if (/湊|紬|蒼/.test(texts)) out.push('弟子の名前は書かず、{disciple}を使います。');
    const spoken = allLines(scene).filter((line) => line.name === '{disciple}').map((line) => line.text).join('\n');
    if (!/^disciple-intro-/.test(id) && /僕|俺|私|ぼく|わたし/.test(spoken)) out.push('この台本は3人の弟子が使います。弟子の台詞に「僕」「私」「俺」を使いません。');
  }
  if (/^pro-(?!bond-)/.test(id) && /[47]局/.test(texts) && !/[47]局/.test(allLines(old).map((line) => line.text).join('\n'))) out.push('番勝負の長さはタイトルで違うので、「7局」「4局」と書きません。');
  if (/hanane|yoshihiko/.test(id) && !/^pro-bond-/.test(id)) {
    const words = (/** @type {any} */ target) => new Set(allLines(target).filter((line) => line.who === 'hanane').flatMap((line) => line.text.match(/応援|がんば|中継/g) ?? []));
    const known = words(old);
    if ([...words(scene)].some((word) => !known.has(word))) out.push('相手が羽音・善彦の場面の羽音は、「応援」「がんばって」「中継で見てる」と言いません。');
  }
  return out;
}
