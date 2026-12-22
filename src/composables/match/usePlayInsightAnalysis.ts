import type { ShogiEngine } from "../../core/ai/engine.js";
import { completePlayInsight, loadPlayInsight, savePlayInsight, savePlayInsightPartial, summarizePlayInsight } from "../../core/skill/play-insight.mjs";
import { addReviewProblems, buildReviewProblem, loadReviewProblems, saveReviewProblems } from "../../core/problems/review-problems.mjs";
import { loadReviewQueue, recordReviewResult, saveReviewQueue } from "../../core/problems/review-queue.mjs";
import { STANDARD_SFEN } from "../../board/game-state";
import type { EngineFactory } from "./analysisEngines";
import { createScanEngine, scanGameMoves } from "./scanAnalysis";

type PlayInsight = ReturnType<typeof loadPlayInsight>;

type PlayInsightDeps = {
  storage: () => Storage | null;
  engineFactory: () => Promise<EngineFactory>;
  compact: () => boolean;
  /** 対局中は真。裏の解析を止めて、続きは次の機会にする。 */
  paused: () => boolean;
  /** 記録が変わったとき(1局の解析を終えたとき)。 */
  onUpdated: (insight: PlayInsight) => void;
};

/*
 * 自由対局の中身の記録(core/skill/play-insight.mjs)のために、終えた対局を、対局用とは別のエンジンで裏で解析する
 * (docs/design/home-next-adaptive-design.mdの5章)。解析を待つ対局は保存してあるので、リロードしても続きから解析する。
 * 対局が始まったら止める(1局の途中なら、その対局は次の機会に読み直す)。
 * 見逃した詰み(n手詰め)は、振り返りと同じく「あなたの対局から」の問題にして、復習の箱へ入れる。
 */
/**
 * 見逃した詰みを、「あなたの対局から」の問題にして、復習の箱へ入れる(自由対局と竜王戦の裏の解析で共通)。
 * 解析の読み筋が詰みまで確かめられれば、長い詰みも問題にする(review-problems.mjs)。
 * すでに復習の箱にある問題は、間隔を巻き戻さない。
 */
export function saveMissedMates(store: Storage | null, mates: { sfen: string; length: number; line?: string[] }[]) {
  const problems = mates.map(({ sfen, length, line }) => buildReviewProblem({ sfen, mateLength: length, line })).filter((problem) => problem !== null);
  if (!problems.length) return;
  saveReviewProblems(store, addReviewProblems(loadReviewProblems(store), problems));
  let queue = loadReviewQueue(store);
  for (const problem of problems) {
    if (!queue.items[problem.id]) queue = recordReviewResult(queue, problem.id, { firstTry: false });
  }
  saveReviewQueue(store, queue);
}

export function usePlayInsightAnalysis({ storage, engineFactory, compact, paused, onUpdated }: PlayInsightDeps) {
  let engine: ShogiEngine | null = null;
  let running = false;

  async function processQueue() {
    if (running) return;
    running = true;
    try {
      for (;;) {
        if (paused()) break;
        const job = loadPlayInsight(storage()).queue[0];
        if (!job) break;
        if (!engine) engine = await createScanEngine(engineFactory);
        let summary = null;
        if (engine) {
          try {
            const scanned = await scanGameMoves({ worker: engine, moves: job.moves, compact: compact(), isCancelled: paused, resume: (job as { partial?: unknown[] }).partial ?? [] });
            if (scanned.cancelled) {
              // 途中まで読んだところを残し、次の機会に続きから読む(対局を続けて指しても、いつか読み終える。14章)。
              savePlayInsight(storage(), savePlayInsightPartial(loadPlayInsight(storage()), job.at, scanned.results));
              break;
            }
            summary = summarizePlayInsight({ ...scanned, moves: job.moves, color: job.color, initialSfen: STANDARD_SFEN });
          } catch {
            summary = null;
          }
        }
        // エンジンが使えない・解析に失敗したときは、勝ち負けだけ残す(内容の強さは使わず、結果だけで見立てる)。
        if (summary) saveMissedMates(storage(), summary.mates);
        const updated = completePlayInsight(loadPlayInsight(storage()), job, summary);
        savePlayInsight(storage(), updated);
        onUpdated(updated);
      }
    } finally {
      running = false;
      dispose();
    }
  }

  function dispose() {
    engine?.quit();
    engine = null;
  }

  return { processQueue, dispose };
}
