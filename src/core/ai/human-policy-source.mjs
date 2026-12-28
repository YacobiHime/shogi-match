/**
 * 人間の指し手の予測のファイルの場所。版(?v=)は、ビルドの時点でvendor/の中身のハッシュに置きかわる(vite.config.jsのengineVersionPlugin)。
 */
const WASM_PATH = "./vendor/human-policy.wasm?v=dev";
const WEIGHTS_PATH = "./vendor/human-policy.bin?v=dev";

/**
 * @param {string} engineBaseUrl vendor/を置いた場所
 * @param {string} baseUri ページの場所
 */
export function humanPolicyUrls(engineBaseUrl, baseUri) {
  const base = new URL(engineBaseUrl || ".", baseUri);
  const folder = base.href.endsWith("/") ? base : new URL(`${base.href}/`);
  return { wasm: new URL(WASM_PATH, folder).href, weights: new URL(WEIGHTS_PATH, folder).href };
}
