// 団体戦のノベルの場面の、人物・立ち絵・どの場面をいつ見せるか(docs/design/team-battle-design.mdの6章)。
// 場面の本文はsrc/story/scenes/team/<id>.md、画面に出す形にするのはteam-scenes.mjs(開いたときに読む)。最初に読むJSに入るここからは、台本をimportしない。
// 人物と立ち絵は、ほかの場面(棋士の1年・物語・NovelScene.vue)も使う。

import { hananePortraitFile } from '../ryuo/ryuo-story.mjs';
import { PORTRAIT_HEIGHT_CM } from '../../home/portrait-height.mjs';
import { COACH_EXPRESSION_ASSET_VERSION } from '../../coach/coach-expression.mjs';

/** 話す人。narrationは地の文(名前の札なし)。 */
export const NOVEL_PEOPLE = Object.freeze({
  hanane: Object.freeze({ name: '天鷺羽音', faces: Object.freeze(['neutral', 'smile', 'gentle', 'worried']) }),
  momoka: Object.freeze({ name: '桜乃百花', faces: Object.freeze(['neutral', 'wry', 'worried']) }),
  narration: Object.freeze({ name: '', faces: Object.freeze(['neutral']) }),
});

/** 背景(CSSのグラデーションで描く。NovelScene.vueのnovel--<id>)。 */
export const NOVEL_BACKGROUNDS = Object.freeze(['classroom', 'hall', 'venue', 'night']);

/** 1つの場面の行の上限(D:8-2)。 */
export const NOVEL_MAX_LINES = 12;

/** 呼び方を差し込んだ文(名前がなければ「あなた」)。 */
export function sceneText(text, playerName = '', momokaCall = '') {
  const name = String(playerName ?? '').trim();
  return String(text)
    .replaceAll('{you}', momokaCall || (name ? `${name}さん` : 'あなた'))
    .replaceAll('{name}', name || 'あなた');
}

// 身長(portrait-height.mjs)。立ち絵は全身の絵の高さがそろっているので、場面ではこの比で縮める。
export { PORTRAIT_HEIGHT_CM };

/**
 * 絵で見せる身長差の割合(実際の差のこの割合だけ縮める)。ノベルゲームの立ち絵は、実際の身長差より少し小さく見せる
 * (差が大きいと背の低い人の顔が小さく遠くなり、並んで話す絵にならないため。ユーザーの指定 2026-11-01。docs/design/novel-scene-design.mdの9章)。
 */
export const PORTRAIT_HEIGHT_DIFF_RATIO = 0.6;

/**
 * 場面に出ている人のうち、いちばん背の高い人を1としたときの、その人の絵の縮尺(足元をそろえて身長差を出す)。
 * 身長差はPORTRAIT_HEIGHT_DIFF_RATIOの割合に縮めて見せる(羽音147cm・百花158cmなら、実際の0.930ではなく約0.958)。
 * @param {string} who
 * @param {string[]} cast
 */
export function portraitScale(who, cast) {
  const height = (/** @type {string} */ id) => PORTRAIT_HEIGHT_CM[/** @type {keyof typeof PORTRAIT_HEIGHT_CM} */ (id)] ?? 158;
  const tallest = Math.max(...cast.map(height), height(who));
  return 1 - (1 - height(who) / tallest) * PORTRAIT_HEIGHT_DIFF_RATIO;
}

/**
 * 立ち絵の画像の幅÷高さ(全身の絵。ノベルの場面で上半身だけを映す大きさを決める。docs/design/novel-scene-design.mdの7章)。
 * 表情ちがいの絵も同じ大きさ。知らない人は羽音と同じにする。
 * @param {string} who
 */
export function portraitAspect(who) {
  return who === 'momoka' ? 800 / 2325 : 662 / 2325;
}

/**
 * 立ち絵の画像(羽音・百花)。smallは小さい画面用の-320。
 * @param {string} assetBaseUrl
 * @param {string} who
 * @param {string} face
 * @param {{ small?: boolean }} [options]
 */
export function portraitUrl(assetBaseUrl, who, face, { small = false } = {}) {
  if (who === 'hanane') return `${assetBaseUrl}/characters/${hananePortraitFile(face, { small })}?v=1`;
  if (who === 'momoka') {
    const base = face === 'wry' ? 'sakurano-momoka-wry' : face === 'worried' ? 'sakurano-momoka-worried' : 'sakurano-momoka';
    return `${assetBaseUrl}/characters/${base}${small ? '-320' : ''}.webp?v=${COACH_EXPRESSION_ASSET_VERSION}`;
  }
  return '';
}

/**
 * 大会の節目で見せる場面(見たものは経歴に覚え、同じ大会で2回は出さない)。
 * @param {any} run 団体戦の大会
 * @param {'district' | 'prefecture' | 'start' | 'knockout' | 'final' | 'end'} moment
 */
export function momentScene(run, moment) {
  const school = run?.format === 'school';
  if (moment === 'district') return school ? 'school-district' : null;
  if (moment === 'prefecture') return school ? 'school-prefecture' : null;
  if (moment === 'start') return school ? 'school-start' : null;
  if (moment === 'knockout') return school ? 'school-knockout' : 'pro-knockout';
  if (moment === 'final') return school ? 'school-final' : null;
  if (moment === 'end') {
    const won = run?.result?.place === 1;
    if (school) return won ? 'school-champion' : 'school-end';
    return won ? 'pro-champion' : 'pro-end';
  }
  return null;
}

/**
 * 大会の画面の形(team-battle.mjsのteamRunView)から、いま見せる節目の場面(見たものと、見せないときは空)。
 * 高校は地区大会・県大会の始め、全国大会の始め・決勝トーナメント・決勝の前、終わり(docs/design/team-battle-design.mdの15章の8)。
 * @param {any} view
 * @returns {string}
 */
export function teamMomentFor(view) {
  if (!view) return '';
  const seen = view.seen ?? [];
  const show = (/** @type {string | null} */ id) => (id && !seen.includes(id) ? id : '');
  if (view.phase === 'done') return show(momentScene(view, 'end'));
  const played = (view.next?.games ?? []).some((/** @type {{ result: string | null }} */ game) => game.result);
  if (view.format === 'school') {
    const stage = view.stage ?? 'national';
    if (stage === 'district' || stage === 'prefecture') return played ? '' : show(momentScene(view, stage));
  }
  if (view.next?.label && /(^|\s)決勝$/.test(view.next.label)) {
    const final = show(momentScene(view, 'final'));
    if (final) return final;
  }
  if (view.phase === 'ko') return show(momentScene(view, 'knockout'));
  if (view.format === 'school' && view.swiss?.round === 1 && !played) return show(momentScene(view, 'start'));
  return '';
}
