// 棋士の1年の物語の場面(docs/design/pro-year-design.mdの12章・20〜36章)。デビューの日・羽音との公式戦・タイトル戦の前夜・番勝負のあとの夜など。
// 本文は台本のファイル(src/story/scenes/pro-year/<id>.md。書き方はdocs/guide/novel-authoring-guide.md)。どの場面をいつ見せるかはpro-year-story.mjs。
// ここは台本を読み、画面に出す形にする処理だけで、開いたときに読む
// (対局画面・pro-year.mjsから静的にimportしない。最初に読むJSに台本が全部入ってしまう。docs/structure-review.mdの7-1)。
// 物語のストーリー選択のサブからも読み直せる。

import { NOVEL_PEOPLE, sceneText } from '../events/team/team-story.mjs';
import { STUDY_LINES, proYearRival, rivalResultText, seenProYearScene } from './pro-year-story.mjs';
import { scenesFromFiles } from '../story/scene-files.mjs';

/**
 * 場面のid → 場面(本文はsrc/story/scenes/pro-year/<id>.md)。差し込み({title}・{result}など)の意味は、
 * docs/guide/novel-authoring-guide.mdの10章の表と、下のDEFAULT_VARS。
 */
export const PRO_YEAR_SCENES = scenesFromFiles(import.meta.glob('../../story/scenes/pro-year/*.md', { query: '?raw', import: 'default', eager: true }));

/**
 * ストーリー選択から読み直すときに、そのときの対局がないので入れる言葉。
 * 奨励会からのデビューの言葉(date・kishi・mentor・peers・half。18章)は、記録がなくても読める既定の言葉か空。
 */
const DEFAULT_VARS = Object.freeze({
  title: 'タイトル', holder: 'タイトル保持者の', event: '棋戦', round: '本戦',
  date: 'デビューの日', kishi: '', mentor: '師匠', peers: '仲間', half: '',
  // 防衛戦の夜(20-3の5)。
  challenger: '若手の棋士', streak: '3', eternal: '永世称号',
  // 相手が羽音・善彦のとき(22-3の6)。recordは空なら行ごと出さない。
  series: '番勝負は、まだ続いている。', result: 'タイトル戦の番勝負が終わった。', record: '',
  // 場合分けを増やした台本の差し込み(31-3)。読み直しのときは、どの季節にも読める1行と、決まった数。
  scenery: '窓の外は、もう暗い。', crowns: '2', total: '3',
  // 勝ち方・負け方と調子(32-3)。
  score: '4勝2敗', won: '獲得', run: '4', played: '6',
  // 番勝負で心に残る手(43章)。
  game: '2', piece: '角',
  // 何年目か・絆の深い人(33-2)。
  years: '5', bondName: '師匠',
  // 研究会で指したことがあるかで変える羽音の1行(23章。研究会に出ていないのに「何度も指した」と言わない)。
  study: STUDY_LINES.pro.studied, studyBig: STUDY_LINES.big.studied,
});

/**
 * 場面を画面に出す形にする(名前と、棋戦の言葉を差し込む)。
 * 棋戦の言葉を先に入れ、名前をあとで入れる(言葉の中に{name}を書けるように。22-3の6)。中身が空になった行は出さない(`{record}`だけの行)。
 * 声だけの人(善彦)の名前の札は、行の名前を使う。
 * @param {string} id
 * @param {{ playerName?: string, momokaCall?: string, vars?: { title?: string, holder?: string, event?: string, round?: string, date?: string, kishi?: string, mentor?: string, peers?: string, half?: string, challenger?: string, streak?: string, eternal?: string, series?: string, result?: string, record?: string, study?: string, studyBig?: string, scenery?: string, crowns?: string, total?: string, score?: string, won?: string, run?: string, played?: string, years?: string, bondName?: string, game?: string, piece?: string } }} [options]
 */
export function proYearScene(id, { playerName = '', momokaCall = '', vars = {} } = {}) {
  const scene = PRO_YEAR_SCENES[id];
  if (!scene) return null;
  const words = { ...DEFAULT_VARS, ...Object.fromEntries(Object.entries(vars).filter(([, value]) => value)) };
  const fill = (text) => sceneText(
    String(text).replace(/\{(title|holder|event|round|date|kishi|mentor|peers|half|challenger|streak|eternal|series|result|record|study|studyBig|scenery|crowns|total|score|won|run|played|years|bondName|game|piece)\}/g, (_, key) => words[key]),
    playerName,
    momokaCall,
  );
  return {
    id: scene.id,
    title: scene.title,
    summary: fill(scene.summary),
    background: scene.background,
    cast: [...scene.cast],
    // 演出の欄もそのまま渡す。
    lines: scene.lines
      .map((entry) => ({
        ...entry,
        name: entry.who === 'extra' ? fill(entry.name ?? '') : NOVEL_PEOPLE[/** @type {keyof typeof NOVEL_PEOPLE} */ (entry.who)]?.name ?? '',
        text: fill(entry.text),
      }))
      .filter((entry) => entry.text.trim()),
  };
}

/**
 * 番勝負が終わったあとの節目の夜(連覇・永世称号・全冠制覇・失冠。20-3の4)。保存の`sceneQueue`に積んだもののうち、
 * まだ見ていない最初の場面。結果の札を見終えたあと、1年の画面で出す。
 * @param {any} state
 * @returns {{ key: string, id: string, vars: Record<string, string> } | null}
 */
export function queuedProYearScene(state) {
  const queue = Array.isArray(state?.sceneQueue) ? state.sceneQueue.map((item) => rivalQueued(state, item)) : [];
  return queue.find((item) => item?.key && item.id in PRO_YEAR_SCENES && !seenProYearScene(state, item.key)) ?? null;
}

/**
 * 22章より前の版で積んだ失冠の夜(`pro-title-lost`)のうち、タイトルを取ったのが羽音・善彦のものを、相手ごとの場面に読みかえる
 * (docs/design/pro-year-design.mdの23章。羽音に取られた夜に、羽音が慰めの電話をかけてこないように)。見た印の鍵も読みかえる。
 * @param {any} state
 * @param {any} item
 */
function rivalQueued(state, item) {
  if (item?.id !== 'pro-title-lost' || !item.vars?.challenger) return item;
  const winner = Object.values(state?.players ?? {}).find((player) => player?.name === item.vars.challenger);
  const rival = proYearRival(winner);
  if (!rival) return item;
  const id = `pro-lost-${rival}`;
  const title = item.vars.title ?? '';
  return {
    key: `${id}:${String(item.key).split(':').slice(1).join(':')}`,
    id,
    vars: { title, result: rivalResultText({ rival, kind: 'lost', title: title || 'タイトル' }) },
  };
}
