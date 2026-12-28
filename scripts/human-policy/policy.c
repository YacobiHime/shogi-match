// 人間の指し手を予測するモデル(shogi-human-policy v0.1.1、MIT)を、ブラウザの1スレッドで動かす推論の核。
// 学習済みの重みは export-weights.py で vendor/human-policy.bin にまとめ、ここと同じ順に読む。
// ビルドは build.sh(clangのwasm32)。計算の中身は元の network.py と同じ。
#include <wasm_simd128.h>

#define EXPORT __attribute__((visibility("default")))
#define T 95       // 升81と持ち駒14
#define D 256      // 隠れ層の幅
#define F 384      // 中間層の幅
#define LAYERS 10
#define HEADS 8
#define HD 32      // 1つの頭の幅
#define G 64       // smolgenの幅
#define FEAT 403   // 387+16
#define PRE 2629
#define TP 96      // 95を4の倍数に切り上げた幅

typedef float f32;
typedef signed char i8;
typedef unsigned char u8;
extern u8 __heap_base;
static unsigned long top = 0;

// ---- メモリ
EXPORT void *alloc(unsigned long bytes) {
  if (!top) top = (unsigned long)&__heap_base;
  top = (top + 15) & ~15ul;
  unsigned long at = top;
  top += bytes;
  unsigned long pages = (top + 65535) >> 16;
  unsigned long have = __builtin_wasm_memory_size(0);
  if (pages > have && __builtin_wasm_memory_grow(0, pages - have) == (unsigned long)-1) return 0;
  return (void *)at;
}

// ---- 数学
static inline f32 sqrtf_(f32 x) { return __builtin_sqrtf(x); }
static inline v128_t vexp(v128_t x) {
  x = wasm_f32x4_max(wasm_f32x4_splat(-87.0f), wasm_f32x4_min(wasm_f32x4_splat(87.0f), x));
  v128_t n = wasm_f32x4_nearest(wasm_f32x4_mul(x, wasm_f32x4_splat(1.44269504088896341f)));
  v128_t r = wasm_f32x4_sub(x, wasm_f32x4_mul(n, wasm_f32x4_splat(0.693359375f)));
  r = wasm_f32x4_add(r, wasm_f32x4_mul(n, wasm_f32x4_splat(2.12194440e-4f)));
  v128_t y = wasm_f32x4_splat(1.9875691500e-4f);
#define P(c) y = wasm_f32x4_add(wasm_f32x4_mul(y, r), wasm_f32x4_splat(c))
  P(1.3981999507e-3f); P(8.3334519073e-3f); P(4.1665795894e-2f); P(1.6666665459e-1f); P(5.0000001201e-1f); P(1.0f); P(1.0f);
#undef P
  v128_t e = wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(n), wasm_i32x4_splat(127)), 23);
  return wasm_f32x4_mul(y, e);
}
// mish(x) = x*tanh(log(1+e^x)) = x*(e^2+2e)/(e^2+2e+2)
static void mish(f32 *x, int n) {
  for (int i = 0; i < n; i += 4) {
    v128_t v = wasm_v128_load(x + i);
    v128_t e = vexp(wasm_f32x4_min(v, wasm_f32x4_splat(20.0f)));
    v128_t a = wasm_f32x4_mul(e, wasm_f32x4_add(e, wasm_f32x4_splat(2.0f)));
    wasm_v128_store(x + i, wasm_f32x4_div(wasm_f32x4_mul(v, a), wasm_f32x4_add(a, wasm_f32x4_splat(2.0f))));
  }
}
static void silu(f32 *x, int n) {
  v128_t one = wasm_f32x4_splat(1.0f);
  for (int i = 0; i < n; i += 4) {
    v128_t v = wasm_v128_load(x + i);
    wasm_v128_store(x + i, wasm_f32x4_div(v, wasm_f32x4_add(one, vexp(wasm_f32x4_neg(v)))));
  }
}
static void relu2(f32 *x, int n) {
  v128_t z = wasm_f32x4_splat(0.0f);
  for (int i = 0; i < n; i += 4) {
    v128_t v = wasm_f32x4_max(z, wasm_v128_load(x + i));
    wasm_v128_store(x + i, wasm_f32x4_mul(v, v));
  }
}

// ---- 線形層。重みは出力16個ずつの束に並べ、束ごとに[入力][16]で持つ。
typedef struct { f32 *w, *b; int in, out; } Lin;
typedef struct { f32 *w, *b; int n; } Norm;

// rows行のx(幅in)から、y(幅out)を作る。
static void matmul(const Lin *l, const f32 *x, f32 *y, int rows) {
  int in = l->in, out = l->out;
  for (int p = 0; p < out; p += 16) {
    const f32 *w = l->w + (long)p * in;
    v128_t b0 = wasm_f32x4_splat(0), b1 = b0, b2 = b0, b3 = b0;
    if (l->b) { b0 = wasm_v128_load(l->b + p); b1 = wasm_v128_load(l->b + p + 4); b2 = wasm_v128_load(l->b + p + 8); b3 = wasm_v128_load(l->b + p + 12); }
    int r = 0;
    for (; r + 1 < rows; r += 2) {
      const f32 *xa = x + (long)r * in, *xb = xa + in, *q = w;
      v128_t a0 = b0, a1 = b1, a2 = b2, a3 = b3, c0 = b0, c1 = b1, c2 = b2, c3 = b3;
      for (int j = 0; j < in; j++, q += 16) {
        v128_t s = wasm_v128_load32_splat(xa + j), t = wasm_v128_load32_splat(xb + j);
        v128_t w0 = wasm_v128_load(q), w1 = wasm_v128_load(q + 4), w2 = wasm_v128_load(q + 8), w3 = wasm_v128_load(q + 12);
        a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(s, w0)); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(s, w1));
        a2 = wasm_f32x4_add(a2, wasm_f32x4_mul(s, w2)); a3 = wasm_f32x4_add(a3, wasm_f32x4_mul(s, w3));
        c0 = wasm_f32x4_add(c0, wasm_f32x4_mul(t, w0)); c1 = wasm_f32x4_add(c1, wasm_f32x4_mul(t, w1));
        c2 = wasm_f32x4_add(c2, wasm_f32x4_mul(t, w2)); c3 = wasm_f32x4_add(c3, wasm_f32x4_mul(t, w3));
      }
      f32 *ya = y + (long)r * out + p, *yb = ya + out;
      wasm_v128_store(ya, a0); wasm_v128_store(ya + 4, a1); wasm_v128_store(ya + 8, a2); wasm_v128_store(ya + 12, a3);
      wasm_v128_store(yb, c0); wasm_v128_store(yb + 4, c1); wasm_v128_store(yb + 8, c2); wasm_v128_store(yb + 12, c3);
    }
    for (; r < rows; r++) {
      const f32 *xa = x + (long)r * in, *q = w;
      v128_t a0 = b0, a1 = b1, a2 = b2, a3 = b3;
      for (int j = 0; j < in; j++, q += 16) {
        v128_t s = wasm_v128_load32_splat(xa + j);
        a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(s, wasm_v128_load(q))); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(s, wasm_v128_load(q + 4)));
        a2 = wasm_f32x4_add(a2, wasm_f32x4_mul(s, wasm_v128_load(q + 8))); a3 = wasm_f32x4_add(a3, wasm_f32x4_mul(s, wasm_v128_load(q + 12)));
      }
      f32 *ya = y + (long)r * out + p;
      wasm_v128_store(ya, a0); wasm_v128_store(ya + 4, a1); wasm_v128_store(ya + 8, a2); wasm_v128_store(ya + 12, a3);
    }
  }
}

static f32 hsum(v128_t v) {
  return wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1) + wasm_f32x4_extract_lane(v, 2) + wasm_f32x4_extract_lane(v, 3);
}
// 行ごとの正規化。modがあれば(1+scale)倍してshiftを足す(棋力の条件付け)。
static void norm(const Norm *m, f32 *x, int rows, const f32 *mod) {
  int n = m->n;
  for (int r = 0; r < rows; r++, x += n) {
    v128_t s = wasm_f32x4_splat(0);
    for (int i = 0; i < n; i += 4) s = wasm_f32x4_add(s, wasm_v128_load(x + i));
    v128_t mean = wasm_f32x4_splat(hsum(s) / n);
    s = wasm_f32x4_splat(0);
    for (int i = 0; i < n; i += 4) { v128_t z = wasm_f32x4_sub(wasm_v128_load(x + i), mean); s = wasm_f32x4_add(s, wasm_f32x4_mul(z, z)); }
    v128_t k = wasm_f32x4_splat(1.0f / sqrtf_(hsum(s) / n + 1e-3f));
    for (int i = 0; i < n; i += 4) {
      v128_t z = wasm_f32x4_mul(wasm_f32x4_sub(wasm_v128_load(x + i), mean), k);
      z = wasm_f32x4_add(wasm_f32x4_mul(z, wasm_v128_load(m->w + i)), wasm_v128_load(m->b + i));
      if (mod) z = wasm_f32x4_add(wasm_f32x4_add(z, wasm_f32x4_mul(z, wasm_v128_load(mod + i))), wasm_v128_load(mod + n + i));
      wasm_v128_store(x + i, z);
    }
  }
}
// x += alpha*y
static void addScaled(f32 *x, const f32 *y, f32 alpha, int n) {
  v128_t a = wasm_f32x4_splat(alpha);
  for (int i = 0; i < n; i += 4) wasm_v128_store(x + i, wasm_f32x4_add(wasm_v128_load(x + i), wasm_f32x4_mul(a, wasm_v128_load(y + i))));
}

// ---- 重み。ファイルは16バイト境界に、[8ビットの表][倍率] か [32ビットの表] を並べたもの。
static Lin ratingContext, clockContext, emb, embF1, embF2, pol, headQ, headK;
static Norm embN, embFN;
static const i8 *preW; static const f32 *preS, *preB, *gateMul, *gateAdd, *promoFrom, *promoTo; static f32 promoBias;
static f32 *smolW;
static struct {
  Lin mod, q, k, v, out, f1, f2, compress, dense1, dense2; Norm n1, n2, ln1, ln2;
} layer[LAYERS];
static const u8 *cur;
static const void *take(long bytes) { const void *p = cur; cur += (bytes + 15) & ~15l; return p; }
static void readLin(Lin *l, int in, int out, int bias) {
  long n = (long)in * out; l->in = in; l->out = out;
  if (n > 4000) {
    const i8 *q = take(n); const f32 *s = take(out * 4l);
    f32 *w = l->w = alloc(n * 4);
    for (int p = 0; p < out; p += 16) {
      v128_t s0 = wasm_v128_load(s + p), s1 = wasm_v128_load(s + p + 4), s2 = wasm_v128_load(s + p + 8), s3 = wasm_v128_load(s + p + 12);
      for (int j = 0; j < in; j++, q += 16, w += 16) {
        v128_t b = wasm_v128_load(q), lo = wasm_i16x8_extend_low_i8x16(b), hi = wasm_i16x8_extend_high_i8x16(b);
        wasm_v128_store(w, wasm_f32x4_mul(s0, wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(lo))));
        wasm_v128_store(w + 4, wasm_f32x4_mul(s1, wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(lo))));
        wasm_v128_store(w + 8, wasm_f32x4_mul(s2, wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(hi))));
        wasm_v128_store(w + 12, wasm_f32x4_mul(s3, wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(hi))));
      }
    }
  } else l->w = (f32 *)take(n * 4);
  l->b = bias ? (f32 *)take(out * 4l) : 0;
}
static void readNorm(Norm *m, int n) { m->n = n; m->w = (f32 *)take(n * 4l); m->b = (f32 *)take(n * 4l); }

/** 計算の途中の置き場所。 */
static f32 *X, *Y, *Z, *Q, *K, *V, *raw, *sm, *hh, *h1, *h2, *mod, *bias, *att, *kt, *pq, *pk;
// 入力(JSが書く): frames[8][81]は駒(0は空、1〜14が手番側、15〜28が相手)、hands[8][14]は枚数。
static u8 *frames, *hands; static f32 *cond;
EXPORT u8 *framesPtr(void) { return frames; }
EXPORT u8 *handsPtr(void) { return hands; }
/** repeat[8]・手数・自分のR・相手のR・Rが分かるか・自分の残り秒の対数・相手・時計が分かるか */
EXPORT f32 *condPtr(void) { return cond; }

/** 重みを読む。使ったバイト数を返す(ファイルの長さと比べる)。 */
EXPORT long init(const u8 *data) {
  cur = data;
  readLin(&ratingContext, 2, 32, 1); readLin(&clockContext, 4, 32, 1);
  preW = take((long)PRE * 1520); preS = take(1520 * 4); preB = take(1520 * 4);
  readLin(&emb, FEAT, D, 1); readNorm(&embN, D);
  gateMul = take(T * D * 4l); gateAdd = take(T * D * 4l);
  readLin(&embF1, D, F, 1); readLin(&embF2, F, D, 1);
  readNorm(&embFN, D);
  const i8 *sq = take((long)G * T * TP); const f32 *ss = take(G * 4l);
  smolW = alloc((long)G * T * TP * 4);
  for (int g = 0; g < G; g++) for (long i = 0; i < T * TP; i++) smolW[g * (long)(T * TP) + i] = sq[g * (long)(T * TP) + i] * ss[g];
  for (int i = 0; i < LAYERS; i++) {
    readLin(&layer[i].mod, 32, 4 * D, 1);
    readLin(&layer[i].q, D, D, 1); readLin(&layer[i].k, D, D, 1); readLin(&layer[i].v, D, D, 1); readLin(&layer[i].out, D, D, 1);
    readNorm(&layer[i].n1, D); readNorm(&layer[i].n2, D);
    readLin(&layer[i].f1, D, F, 1); readLin(&layer[i].f2, F, D, 1);
    readLin(&layer[i].compress, D, 32, 0); readLin(&layer[i].dense1, T * 32, 128, 1); readNorm(&layer[i].ln1, 128);
    readLin(&layer[i].dense2, 128, HEADS * G, 1); readNorm(&layer[i].ln2, HEADS * G);
  }
  readLin(&pol, D, D, 1); readLin(&headQ, D, D, 1); readLin(&headK, D, D, 1);
  promoFrom = take(D * 4l); promoTo = take(D * 4l); promoBias = *(const f32 *)take(4);
  frames = alloc(8 * 81); hands = alloc(8 * 14); cond = alloc(16 * 4);
  X = alloc(T * D * 4); Y = alloc(T * F * 4); Z = alloc(T * D * 4);
  Q = alloc(T * D * 4); K = alloc(T * D * 4); V = alloc(T * D * 4);
  raw = alloc(T * FEAT * 4 + 16); sm = alloc(T * 32 * 4); hh = alloc(128 * 4); h1 = alloc(HEADS * G * 4); h2 = alloc(1520 * 4);
  mod = alloc(4 * D * 4); bias = alloc((long)T * TP * 4); att = alloc(TP * 4); kt = alloc(HD * TP * 4); pq = alloc(T * D * 4); pk = alloc(T * D * 4);
  return cur - data;
}

static void preAdd(f32 *y, int feature, f32 value) {
  if (!value) return;
  v128_t v = wasm_f32x4_splat(value);
  for (int p = 0; p < 1520; p += 16) {
    v128_t b = wasm_v128_load(preW + (long)p * PRE + feature * 16l), lo = wasm_i16x8_extend_low_i8x16(b), hi = wasm_i16x8_extend_high_i8x16(b);
#define A(o, e) wasm_v128_store(y + p + o, wasm_f32x4_add(wasm_v128_load(y + p + o), wasm_f32x4_mul(v, wasm_f32x4_mul(wasm_v128_load(preS + p + o), wasm_f32x4_convert_i32x4(e)))))
    A(0, wasm_i32x4_extend_low_i16x8(lo)); A(4, wasm_i32x4_extend_high_i16x8(lo)); A(8, wasm_i32x4_extend_low_i16x8(hi)); A(12, wasm_i32x4_extend_high_i16x8(hi));
#undef A
  }
}

/** 1局面を読む。あとは logit で手ごとの点を引く。 */
EXPORT void forward(void) {
  const f32 *repeat = cond;
  f32 ply = cond[8], limit = 320.0f;
  f32 context[32] __attribute__((aligned(16))), c2[32] __attribute__((aligned(16)));
  f32 r[2] = { cond[11] > 0 ? (cond[9] - 1500.0f) / 1500.0f : 0, cond[11] > 0 ? (cond[10] - 1500.0f) / 1500.0f : 0 };
  f32 t[4] = { cond[14] > 0 ? cond[12] : 0, cond[14] > 0 ? cond[13] : 0, cond[11], cond[14] };
  matmul(&ratingContext, r, context, 1); matmul(&clockContext, t, c2, 1);
  addScaled(context, c2, 1.0f, 32); silu(context, 32);

  // 入力の表: 局面8つ分の駒(28)・持ち駒(19)・千日手(1)と、手数(3)、今の局面全体のまとめ(16)
  for (long i = 0; i < T * FEAT; i++) raw[i] = 0;
  for (int i = 0; i < 1520; i++) h2[i] = preB[i];
  for (int s = 0; s < 81; s++) { if (frames[s]) preAdd(h2, s * 29 + frames[s] - 1, 1); preAdd(h2, s * 29 + 28, repeat[0]); }
  for (int s = 0; s < 14; s++) { preAdd(h2, 2349 + s * 20 + hands[s], 1); preAdd(h2, 2349 + s * 20 + 19, repeat[0]); }
  f32 e0 = ply / limit, e1 = (limit - ply + 1) / limit;
  e0 = e0 < 0 ? 0 : e0 > 1 ? 1 : e0; e1 = e1 < 0 ? 0 : e1 > 1 ? 1 : e1;
  for (int s = 0; s < T; s++) {
    f32 *x = raw + s * FEAT;
    for (int h = 0; h < 8; h++) {
      if (s < 81) { int p = frames[h * 81 + s]; if (p) x[h * 48 + p - 1] = 1; } else x[h * 48 + 28 + hands[h * 14 + s - 81]] = 1;
      x[h * 48 + 47] = repeat[h];
    }
    x[384] = e0; x[385] = e1; x[386] = 1;
    for (int i = 0; i < 16; i++) x[387 + i] = h2[s * 16 + i];
  }
  matmul(&emb, raw, X, T); mish(X, T * D); norm(&embN, X, T, 0);
  for (int i = 0; i < T * D; i += 4) wasm_v128_store(X + i, wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(X + i), wasm_v128_load(gateMul + i)), wasm_v128_load(gateAdd + i)));
  f32 alpha = 1.0f / sqrtf_(sqrtf_(2.0f * LAYERS));
  matmul(&embF1, X, Y, T); relu2(Y, T * F); matmul(&embF2, Y, Z, T); addScaled(X, Z, alpha, T * D); norm(&embFN, X, T, 0);

  f32 scale = 1.0f / sqrtf_(HD);
  for (int i = 0; i < LAYERS; i++) {
    matmul(&layer[i].mod, context, mod, 1);
    matmul(&layer[i].q, X, Q, T); matmul(&layer[i].k, X, K, T); matmul(&layer[i].v, X, V, T);
    matmul(&layer[i].compress, X, sm, T);
    matmul(&layer[i].dense1, sm, hh, 1); silu(hh, 128); norm(&layer[i].ln1, hh, 1, 0);
    matmul(&layer[i].dense2, hh, h1, 1); silu(h1, HEADS * G); norm(&layer[i].ln2, h1, 1, 0);
    for (int h = 0; h < HEADS; h++) {
      const f32 *g = h1 + h * G;
      for (long c = 0; c < T * TP; c += 4 * TP) { // 4行ずつ(キャッシュに乗る幅)
        long end = c + 4 * TP > T * TP ? T * TP : c + 4 * TP;
        for (long j = c; j < end; j += 4) wasm_v128_store(bias + j, wasm_f32x4_splat(0));
        for (int a = 0; a < G; a += 4) {
          const f32 *w0 = smolW + a * (long)(T * TP), *w1 = w0 + T * TP, *w2 = w1 + T * TP, *w3 = w2 + T * TP;
          v128_t g0 = wasm_f32x4_splat(g[a]), g1 = wasm_f32x4_splat(g[a + 1]), g2 = wasm_f32x4_splat(g[a + 2]), g3 = wasm_f32x4_splat(g[a + 3]);
          for (long j = c; j < end; j += 4) wasm_v128_store(bias + j, wasm_f32x4_add(wasm_v128_load(bias + j), wasm_f32x4_add(
            wasm_f32x4_add(wasm_f32x4_mul(g0, wasm_v128_load(w0 + j)), wasm_f32x4_mul(g1, wasm_v128_load(w1 + j))),
            wasm_f32x4_add(wasm_f32x4_mul(g2, wasm_v128_load(w2 + j)), wasm_f32x4_mul(g3, wasm_v128_load(w3 + j))))));
        }
      }
      for (int d = 0; d < HD; d++) { for (int j = 0; j < T; j++) kt[d * TP + j] = K[j * D + h * HD + d]; kt[d * TP + 95] = 0; }
      for (int s = 0; s < T; s++) {
        const f32 *q = Q + s * D + h * HD; f32 *b = bias + s * TP;
        for (int j = 0; j < TP; j += 4) {
          v128_t a = wasm_f32x4_splat(0);
          for (int d = 0; d < HD; d++) a = wasm_f32x4_add(a, wasm_f32x4_mul(wasm_v128_load32_splat(q + d), wasm_v128_load(kt + d * TP + j)));
          wasm_v128_store(att + j, wasm_f32x4_add(wasm_f32x4_mul(a, wasm_f32x4_splat(scale)), wasm_v128_load(b + j)));
        }
        att[95] = -1e30f;
        f32 m = att[0]; for (int j = 1; j < T; j++) if (att[j] > m) m = att[j];
        v128_t sum = wasm_f32x4_splat(0);
        for (int j = 0; j < TP; j += 4) { v128_t e = vexp(wasm_f32x4_sub(wasm_v128_load(att + j), wasm_f32x4_splat(m))); wasm_v128_store(att + j, e); sum = wasm_f32x4_add(sum, e); }
        f32 inv = 1.0f / hsum(sum);
        v128_t o[8]; for (int d = 0; d < 8; d++) o[d] = wasm_f32x4_splat(0);
        for (int j = 0; j < T; j++) {
          f32 a = att[j] * inv; if (a < 1e-7f) continue;
          v128_t av = wasm_f32x4_splat(a); const f32 *v = V + j * D + h * HD;
          for (int d = 0; d < 8; d++) o[d] = wasm_f32x4_add(o[d], wasm_f32x4_mul(av, wasm_v128_load(v + d * 4)));
        }
        for (int d = 0; d < 8; d++) wasm_v128_store(Z + s * D + h * HD + d * 4, o[d]);
      }
    }
    matmul(&layer[i].out, Z, Q, T); addScaled(X, Q, alpha, T * D); norm(&layer[i].n1, X, T, mod);
    matmul(&layer[i].f1, X, Y, T); relu2(Y, T * F); matmul(&layer[i].f2, Y, Z, T); addScaled(X, Z, alpha, T * D); norm(&layer[i].n2, X, T, mod + 2 * D);
  }
  matmul(&pol, X, Z, T); mish(Z, T * D);
  matmul(&headQ, Z, pq, 88); matmul(&headK, Z, pk, 81);
}
static f32 dot(const f32 *a, const f32 *b) {
  v128_t s = wasm_f32x4_splat(0);
  for (int i = 0; i < D; i += 4) s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_v128_load(a + i), wasm_v128_load(b + i)));
  return hsum(s);
}
/** 手の点(softmaxの前)。fromは升0〜80か、持ち駒81〜87。 */
EXPORT f32 logit(int from, int to, int promote) {
  const f32 *q = pq + from * D, *k = pk + to * D;
  f32 z = dot(q, k) / 16.0f;
  if (promote) z += dot(q, promoFrom) + dot(k, promoTo) + promoBias;
  return z;
}
