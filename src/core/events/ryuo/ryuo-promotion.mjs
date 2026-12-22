// 竜王戦の組から昇級する人数の決まり(docs/design/tournament-design.mdの「決めたこと（2026-12-11）」の案B)。
// 6組は、規模が小さく昇級の枠がランキング戦の決勝の2人までで埋まるとき、昇級者決定戦の優勝者1名を昇級に足す。
// 期の処理(ryuo.mjs)と名簿の昇級(ryuo-roster.mjs)の両方が使うので、どちらにも依存しない形で置く。

/** 6組に昇級者決定戦を足す、規模の昇級の人数の上限(これより多い規模は、もとから敗者復活の枠が昇級)。 */
export const SIXTH_DECIDER_MAX_PROMOTE = 2;

/**
 * 6組の昇級者決定戦を足す期か。敗者復活ありで、規模の昇級の人数が2名以下のとき。
 * @param {number} promote 規模の昇級の人数
 * @param {boolean} revival 敗者復活あり
 */
export function sixthDecider(promote, revival) {
  return Boolean(revival) && promote <= SIXTH_DECIDER_MAX_PROMOTE;
}

/**
 * その組から昇級する人数。6組の昇級者決定戦がある期は、規模の人数に1名足す。
 * @param {number} group
 * @param {number} promote 規模の昇級の人数
 * @param {boolean} revival 敗者復活あり
 */
export function groupPromoteCount(group, promote, revival) {
  return group === 6 && sixthDecider(promote, revival) ? promote + 1 : promote;
}

/**
 * 6組の昇級者決定戦に、ランキング戦の準優勝の人も入るか(規模の昇級が1名で、準優勝がそのまま上がらないとき)。
 * @param {number} group
 * @param {number} promote
 * @param {boolean} revival
 */
export function deciderTakesRunnerUp(group, promote, revival) {
  return group === 6 && sixthDecider(promote, revival) && promote < 2;
}
