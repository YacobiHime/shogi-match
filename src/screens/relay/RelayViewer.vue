<template>
  <!--
    大会のほかの対局の中継(docs/design/tournament-relay-design.mdの6章)。将棋中継の記録を見るように、盤・残り時間・勝率・解説・
    視聴者のコメント・心の声を、1手ずつ再生する。見るだけで、閉じても何も失わない(確認は出さない)。
    棋譜は開いたときに裏のエンジンで作り始め、再生より先の手を作り続ける(core/relay/relay-game.mjs)。
  -->
  <div ref="rootEl" class="relay" role="dialog" aria-modal="true" :aria-label="`対局中継 ${spec.label}`" data-relay tabindex="-1" @keydown="onKey">
    <header class="relay__head">
      <button type="button" class="relay__close" aria-label="中継を閉じる" data-relay-close @click="closeViewer">
        <span aria-hidden="true">←</span><span class="relay__close-text">閉じる</span>
      </button>
      <div class="relay__title">
        <p class="relay__event">
          <span class="relay__badge">中継</span>
          <span class="relay__label">{{ spec.label }}</span>
        </p>
        <p class="relay__chips">
          <span v-if="spec.tags?.next" class="relay__chip relay__chip--next">次の相手</span>
          <span v-if="spec.tags?.rival" class="relay__chip relay__chip--rival">ライバル</span>
          <span v-if="spec.tags?.oshi" class="relay__chip relay__chip--oshi">推し</span>
          <span v-if="spec.tags?.mine" class="relay__chip relay__chip--mine" data-relay-mine>あなたの対局</span>
          <span class="relay__chip">解説 {{ cast.name }}{{ cast.dan }}</span>
        </p>
      </div>
      <p class="relay__audience" :aria-label="`来場者${audienceText}人、コメント${commentCountText}件`">
        <span><b>来場者</b>{{ audienceText }}</span>
        <span><b>コメント</b>{{ commentCountText }}</span>
      </p>
    </header>

    <div class="relay__body">
      <div class="relay__stage">
        <!--
          勝率バー(15章)。盤のすぐ上に置き、盤から目を離さずに見る。先手は青・後手は赤で、名前の札も同じ色にして、
          どちらの色がどちらの棋士かを、名前で分かるようにする。真ん中は「○○優勢」の一言(色だけで伝えない)。
        -->
        <!-- 形勢当ての問いのあいだは、勝率と形勢の一言を「？」で伏せる(答えたら溜めてから開く。52章)。 -->
        <div
          class="relay__rate"
          role="img"
          :aria-label="judgeHidden ? 'AIの勝率は、形勢当ての答えのあとに出ます' : `AIの勝率 先手${players.black.name}${blackPercent}% 後手${players.white.name}${100 - blackPercent}% ${verdictText}`"
          :data-hidden="judgeHidden ? 'true' : undefined"
          data-relay-rate
        >
          <p class="relay__rate-names" aria-hidden="true">
            <span class="relay__rate-name relay__rate-name--black" data-relay-rate-black>
              <i>☗</i><span class="relay__rate-who">{{ players.black.name }}</span><b>{{ judgeHidden ? "？" : blackPercent }}%</b>
            </span>
            <span :class="['relay__rate-verdict', !judgeHidden && verdict.side ? `relay__rate-verdict--${verdict.side}` : '']" data-relay-verdict>{{ judgeHidden ? "形勢は？" : verdictText }}</span>
            <span class="relay__rate-name relay__rate-name--white" data-relay-rate-white>
              <b>{{ judgeHidden ? "？" : 100 - blackPercent }}%</b><span class="relay__rate-who">{{ players.white.name }}</span><i>☖</i>
            </span>
          </p>
          <span :class="['relay__rate-bar', judgeHidden ? 'relay__rate-bar--hidden' : '']" aria-hidden="true"><span :style="{ width: `${judgeHidden ? 50 : blackPercent}%` }" /></span>
        </div>
        <div ref="boardEl" class="relay__board" :style="{ '--relay-width': `${boardWidth}px` }">
          <ShogiMatchBoard
            :sfen="boardSfen"
            :last-move="boardLastMove"
            :allow-move="tsume?.status === 'play'"
            :enable-drag-and-drop="tsume?.status === 'play'"
            layout="compact"
            :asset-base-url="assetBaseUrl"
            :black-player-name="`${spec.black.name}${spec.black.dan ? ` ${spec.black.dan}` : ''}`"
            :white-player-name="`${spec.white.name}${spec.white.dan ? ` ${spec.white.dan}` : ''}`"
            :clocks="clocks"
            :flip="tsume ? tsumeFound?.attacker === 'white' : flipped"
            @usi-move="onTsumeMove"
          />
          <!-- 視聴者のコメント(右から左へ流れる)。押せない飾りで、盤の操作は妨げない。 -->
          <!-- 段は、前のコメントに追いつかない段を上から選ぶ(ニコニコ動画のように重ならない。33章)。 -->
          <div v-if="commentsOn && !reducedMotion && !tsume" ref="danmakuEl" class="relay__danmaku" aria-hidden="true">
            <!-- 止めて出すコメントは、流さずにその場で現れて消える(画面のコマ数が少なくても字が跳ばない。50章)。 -->
            <span
              v-for="item in flying"
              :key="item.id"
              :class="['relay__comment', item.tone ? `relay__comment--${item.tone}` : '', item.big ? 'relay__comment--big' : '', item.still ? 'relay__comment--still' : '']"
              :style="{ top: `${item.top}px`, left: item.still ? `${item.left}px` : undefined, animationDelay: `${item.delay}ms`, animationDuration: `${item.duration}ms` }"
              @animationend="land(item.id)"
            >{{ item.text }}</span>
          </div>
          <!-- 運営のコメント(ニコニコ動画の上コメ)。盤の上の端に3秒止まる。休憩・終局・同じ回戦のほかの結果。 -->
          <p v-if="commentsOn && banner && !tsume" :key="banner.id" class="relay__banner" aria-hidden="true" data-relay-banner>{{ banner.text }}</p>
          <!-- 下に止まる大きなコメント(下コメ。5秒。見せ場の一言だけ。25章)。 -->
          <p v-if="commentsOn && under && !tsume" :key="under.id" :class="['relay__under', under.tone ? `relay__under--${under.tone}` : '', under.text.length > 14 ? 'relay__under--long' : '']" aria-hidden="true" data-relay-under>{{ under.text }}</p>
          <!-- 心の声。対局者の名札の近く(上が後手、下が先手)。 -->
          <!-- 詰将棋を解いているあいだは、盤に重ねるもの(心の声・札)を出さない(47章)。 -->
          <p
            v-for="bubble in (tsume || judgeHidden ? [] : bubbles)"
            :key="`${bubble.side}-${bubble.at}`"
            :class="['relay__thought', `relay__thought--${bubble.side}`]"
            data-relay-thought
          >
            <span class="relay__thought-face" aria-hidden="true">
              <img v-if="faceSprite(bubble.side)" :src="faceSprite(bubble.side)" alt="" draggable="false">
              <i v-else>{{ players[bubble.side].name.slice(0, 1) }}</i>
            </span>
            <span class="relay__thought-text"><small>{{ players[bubble.side].name }}の心の声</small>{{ bubble.text }}</span>
          </p>
          <!-- 休憩・封じ手・秒読み・特殊能力・終局の札。押すと消える(再生は止めない)。 -->
          <button
            v-if="activeCard && !tsume"
            type="button"
            :class="['relay__card', `relay__card--${activeCard.kind}`, activeCard.tier ? `relay__card--${activeCard.tier}` : '']"
            data-relay-card
            @click="activeCard = null"
          >
            <strong>{{ activeCard.title }}</strong>
            <span>{{ activeCard.text }}</span>
            <span v-if="activeCard.kind === 'lunch' || activeCard.kind === 'dinner'" class="relay__card-meals">
              ☗{{ spec.black.name }}：{{ mealOf(activeCard.kind, 'black') }}<br>☖{{ spec.white.name }}：{{ mealOf(activeCard.kind, 'white') }}
            </span>
          </button>
          <p v-if="cursor === 0 && !activeCard" class="relay__opening" data-relay-opening>
            <strong>{{ timeControlText }}</strong>
            <span>{{ statusText || "まもなく対局開始" }}</span>
          </p>
          <p v-else-if="catchingUp" class="relay__waiting" role="status" data-relay-catchup>{{ cursor }}手目 → {{ startAt }}手目まで早送り中…</p>
          <p v-else-if="waiting" class="relay__waiting" role="status">考慮中…</p>
          <p v-if="commentsOn && reducedMotion && latestComment" class="relay__ticker" aria-hidden="true">{{ latestComment }}</p>
          <p v-if="noteToast" class="relay__toast" role="status" data-relay-note-toast>{{ noteToast }}</p>
        </div>
      </div>

      <section class="relay__side" aria-label="解説と操作">
        <!--
          中継の楽しみ(24章)。次の一手クイズ・見どころ再生・大盤解説の札は、欄の切り替えと解説の欄の上に重ねる。
          盤には重ねない(次の一手を考えるのに、盤の全部が見えるように)。
        -->
        <!-- 投了図から詰将棋(47章)。解いているあいだは、盤が詰将棋の局面になり、勝った側を手前にする。 -->
        <div v-if="tsume" class="relay__fun relay__fun--tsume" data-relay-tsume-panel>
          <p class="relay__fun-head"><b>投了図から詰将棋（{{ tsumeFound?.plies }}手詰め）</b><span>{{ players[tsumeFound?.attacker ?? "black"].name }}の側で詰ませよう</span></p>
          <p :class="['relay__fun-text', tsume.status === 'solved' ? 'relay__fun-text--hit' : '']" aria-live="polite" data-relay-tsume-message>{{ tsume.message }}</p>
          <div class="relay__tsume-actions">
            <template v-if="tsume.status === 'play' || tsume.status === 'busy'">
              <button type="button" :disabled="tsume.status !== 'play'" data-relay-tsume-hint @click="tsumeShowHint">ヒント</button>
              <button type="button" :disabled="tsume.status !== 'play'" data-relay-tsume-answer @click="tsumeShowAnswer">答えを見る</button>
            </template>
            <button v-else-if="!tsume.saved" type="button" data-relay-tsume-save @click="tsumeSave">問題集に残す</button>
          </div>
          <button type="button" class="relay__fun-close" data-relay-tsume-close @click="endTsume">{{ tsume.status === "solved" || tsume.status === "answer" ? "閉じる" : "やめる" }}</button>
        </div>
        <!-- 大盤解説会の終わり(3問に届かずに終局したとき。docs/design/board-commentary-event-design.md)。閉じたら、投了図から詰将棋の札へ。 -->
        <div v-else-if="hallEnding && !quiz" class="relay__fun relay__fun--hall" data-relay-hall-ending>
          <p class="relay__fun-head"><b>大盤解説会「抽選」</b><span>{{ HALL_DRAW_TEXT.end }}</span></p>
          <HallBand :seats="hallSeats" :note="hallEndingNote" />
          <button type="button" class="relay__fun-close" data-relay-hall-ending-close @click="closeHallEnding">{{ hallEnding.revealed ? "閉じる" : "結果を見る" }}</button>
        </div>
        <div v-else-if="tsumeOffer" class="relay__fun relay__fun--tsume" data-relay-tsume-offer>
          <p class="relay__fun-head"><b>投了図から詰将棋</b><span>{{ tsumeOfferText }}</span></p>
          <button type="button" class="relay__fun-close relay__fun-go" data-relay-tsume-start @click="startTsume">解いてみる</button>
        </div>
        <!--
          大盤解説の仕事(棋士の1年。docs/design/pro-year-design.mdの14-3の1)。次の一手と形勢当てを半分ずつ、job.quizzes問当てる。
          問いの局面は解説者が選ぶ(52章)。「次の問いまで進める」で、その局面まで進めて止める。
        -->
        <div v-if="job && !quiz" class="relay__fun relay__fun--job" data-relay-job>
          <p class="relay__fun-head">
            <b>{{ job.title }}</b>
            <span>当てもの {{ jobAnswered }}/{{ job.quizzes }}問・当たり{{ jobHits }}問（★{{ jobStars }}）{{ jobAnswered >= job.quizzes ? "。おつかれさま！" : nextJobSpot ? "" : "。この対局の問いはここまで" }}</span>
          </p>
          <span class="relay__job-actions">
            <button v-if="jobAnswered < job.quizzes" type="button" class="relay__fun-close relay__fun-go" :disabled="!nextJobSpot" data-relay-job-quiz @click="goNextSpot">次の問いまで進める</button>
            <button type="button" class="relay__fun-close" data-relay-job-done @click="closeViewer">{{ jobAnswered >= job.quizzes ? "解説を終える" : "ここで終える" }}</button>
          </span>
        </div>
        <!-- 当てものの札(次の一手・形勢当て。52章)。盤には重ねない。 -->
        <div v-else-if="quiz" :class="['relay__fun', 'relay__fun--quiz', `relay__fun--quiz-${quiz.kind}`, { 'relay__fun--hall': hallRound }]" :data-quiz-kind="quiz.kind" data-relay-quiz-panel>
          <p class="relay__fun-head">
            <b>{{ hallHeading || (quiz.kind === "judge" ? "形勢当て" : "次の一手") }}<i class="relay__stars" :aria-label="`難しさ 星${quiz.stars}つ`">{{ "★".repeat(quiz.stars) }}{{ "☆".repeat(3 - quiz.stars) }}</i></b>
            <span>{{ quizQuestion }}</span>
          </p>
          <div v-if="!quiz.pick" class="relay__quiz-choices">
            <button v-for="choice in quiz.choices" :key="choice.usi" type="button" data-relay-quiz-choice @click="answerQuiz(choice.usi)">{{ choice.text }}</button>
          </div>
          <p v-else-if="!quiz.result" class="relay__fun-text" role="status">{{ quiz.kind === "judge" ? `予想：${quiz.pickText}。AIの勝率を開きます…` : `予想：${quiz.pickText}。指されるのを待っています…` }}</p>
          <template v-else>
            <p :class="['relay__fun-text', `relay__fun-text--${quiz.result}`]" role="status" data-relay-quiz-result>
              {{ quiz.result === "hit" ? `的中！ ${quiz.actualText}（★${quiz.stars}）` : `はずれ。正解は ${quiz.actualText}` }}
            </p>
            <p v-if="quiz.reason" class="relay__fun-text relay__quiz-reason" data-relay-quiz-reason>{{ cast.name }}「{{ quiz.reason }}」</p>
          </template>
          <!-- 大盤解説会の5人の帯。解説者が選んだ次の一手の、はじめの3問だけ。 -->
          <HallBand v-if="hallRound" :seats="hallSeats" :note="hallNote" />
          <span class="relay__job-actions">
            <button v-if="quiz.result" type="button" class="relay__fun-close relay__fun-go" data-relay-quiz-resume @click="resumeAfterQuiz">続きを見る</button>
            <button v-if="!(quiz.result && hallRound)" type="button" class="relay__fun-close" data-relay-quiz-close @click="closeQuiz">{{ quiz.result ? "閉じる" : "見送る" }}</button>
          </span>
        </div>
        <div v-else-if="highlight" class="relay__fun" data-relay-highlight>
          <p class="relay__fun-head"><b>見どころ {{ Math.min(highlight.index + 1, highlight.list.length) }}/{{ highlight.list.length }}</b><span>{{ highlight.caption }}</span></p>
          <button type="button" class="relay__fun-close" @click="stopHighlight">やめる</button>
        </div>
        <div v-else-if="variation" class="relay__fun relay__fun--bigboard" data-relay-bigboard-panel>
          <p class="relay__fun-head"><b>大盤解説（変化）</b><span>{{ cast.name }}「ここから {{ variation.text }} と進む変化が考えられます」</span></p>
          <button type="button" class="relay__fun-close" @click="endVariation">戻る</button>
        </div>
        <div class="relay__tabs" role="tablist" aria-label="欄の切り替え">
          <button v-for="item in TABS" :key="item.id" type="button" role="tab" :aria-selected="tab === item.id" :data-relay-tab="item.id" @click="tab = item.id">{{ item.label }}</button>
        </div>
        <div class="relay__panel">
          <!--
            解説と聞き手の言葉は、見たところまでを全部残し、欄の中をスクロールして読み返せる(16章)。
            いちばん下を見ているあいだは新しい言葉に付いていき、上へ戻したら止まって「新しい解説へ」を出す。
          -->
          <div v-if="tab === 'talk'" class="relay__talk" data-relay-talk>
            <div ref="talkEl" class="relay__talk-scroll" aria-live="polite" data-relay-talk-scroll @scroll="onTalkScroll">
              <p v-for="(item, index) in visibleLines" :key="`${item.at}-${index}-${item.role}`" :class="['relay__line', `relay__line--${item.role}`]">
                <b>{{ item.role === "host" ? RELAY_HOST : item.role === "reader" ? RELAY_READER : `${cast.name}` }}</b>{{ item.text }}
              </p>
            </div>
            <button v-if="!talkPinned" type="button" class="relay__talk-latest" data-relay-talk-latest @click="scrollTalkToEnd">▼ 新しい解説へ</button>
            <!-- 次の一手クイズの答えが出るまでは、読み筋(答えの手)を隠す(34章)。 -->
            <!-- 投了図からの詰将棋の札が出ているあいだも、答えになる読み筋を隠す(47章)。 -->
            <p v-if="readingText && !(quiz && !quiz.result) && !tsume && !tsumeOffer" class="relay__reading" data-relay-reading><b>AIの読み筋</b>{{ readingText }}</p>
          </div>
          <div v-else-if="tab === 'graph'" class="relay__graph" data-relay-graph>
            <p class="relay__graph-title"><b>形勢</b><span>上(青)ほど☗{{ players.black.name }}、下(赤)ほど☖{{ players.white.name }}が良い</span></p>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" :aria-label="`勝率の移り変わり。いまは先手${blackPercent}%`" @click="seekGraph">
              <rect x="0" y="0" width="100" height="20" class="relay__graph-up" />
              <line x1="0" y1="20" x2="100" y2="20" class="relay__graph-mid" />
              <polyline :points="ratePoints" class="relay__graph-line" />
              <circle v-for="point in turningPoints" :key="point.ply" :cx="point.x" :cy="point.y" r="1.4" class="relay__graph-dot" />
              <line :x1="cursorX" y1="0" :x2="cursorX" y2="40" class="relay__graph-cursor" />
            </svg>
            <p class="relay__graph-title"><b>消費時間</b><span>☗ 残り{{ remainingLabel('black') }} ／ ☖ 残り{{ remainingLabel('white') }}</span></p>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="1手ごとの考えた時間。上が先手、下が後手" @click="seekGraph">
              <line x1="0" y1="20" x2="100" y2="20" class="relay__graph-mid" />
              <rect v-for="bar in timeBars" :key="bar.ply" :x="bar.x" :y="bar.y" :width="bar.width" :height="bar.height" :class="['relay__bar', `relay__bar--${bar.side}`]" />
              <line :x1="cursorX" y1="0" :x2="cursorX" y2="40" class="relay__graph-cursor" />
            </svg>
          </div>
          <ol v-else ref="kifuEl" class="relay__kifu" data-relay-kifu>
            <li v-for="row in kifuRows" :key="row.no">
              <button type="button" :aria-current="row.no === cursor ? 'step' : undefined" @click="seek(row.no)">
                <span class="relay__kifu-no">{{ row.no }}</span>
                <span class="relay__kifu-move">{{ row.text }}</span>
                <span class="relay__kifu-time">{{ row.time }}</span>
              </button>
            </li>
          </ol>
        </div>
        <p class="relay__move" aria-live="polite" data-relay-move>
          <template v-if="cursor > 0">
            <b>{{ cursor }}手目 {{ currentMoveText }}</b>
            <small>{{ currentTimeText }}</small>
          </template>
          <template v-else><b>対局開始前</b><small>{{ startClockText }}</small></template>
        </p>
        <div class="relay__controls">
          <button type="button" aria-label="開始局面へ" :disabled="cursor === 0" @click="seek(0)">⏮</button>
          <button type="button" aria-label="1手戻る" :disabled="cursor === 0" data-relay-prev @click="seek(cursor - 1)">◁</button>
          <button type="button" class="relay__play" :aria-label="playing ? '止める' : '再生する'" :aria-pressed="playing" data-relay-play @click="togglePlay">
            {{ playing ? "❚❚" : "▶" }}
          </button>
          <button type="button" aria-label="1手進む" :disabled="cursor >= ready" data-relay-next @click="seek(cursor + 1)">▷</button>
          <button type="button" aria-label="いちばん新しい手へ" :disabled="cursor >= ready" @click="seek(ready)">⏭</button>
          <button type="button" class="relay__toggle" :aria-label="`速さ ×${speed}。押すと変える`" data-relay-speed @click="cycleSpeed">×{{ speed }}</button>
          <!-- コメントの出し方(流す・ゆっくり流す・止めて出す・出さない)を選ぶシートを開く(50章)。 -->
          <button
            type="button"
            class="relay__toggle relay__comment-mode"
            :aria-label="`コメント：${commentModeLabel}。押すと出し方を選ぶ`"
            aria-haspopup="dialog"
            :aria-expanded="flowSheetOpen"
            :data-comment-flow="commentsOn ? commentFlow : 'off'"
            data-relay-comments
            @click="flowSheetOpen = true"
          >
            <span>コメ{{ commentsOn ? "" : "✕" }}</span><small v-if="commentsOn && COMMENT_FLOWS[commentFlow].short">{{ COMMENT_FLOWS[commentFlow].short }}</small>
          </button>
        </div>
        <!-- 中継の楽しみ(24章)。次の一手クイズ・見どころ再生・大盤解説・研究ノート。 -->
        <div class="relay__extras">
          <button v-if="quizEnabled" type="button" :disabled="!moveQuizAvailable" data-relay-quiz @click="startQuiz('move')">次の一手<small>★{{ quizStore.move.stars }}</small></button>
          <button v-if="quizEnabled" type="button" :disabled="!judgeQuizAvailable" data-relay-judge @click="startQuiz('judge')">形勢当て<small>★{{ quizStore.judge.stars }}</small></button>
          <button type="button" :disabled="!highlightAvailable" data-relay-highlights @click="startHighlights">見どころ</button>
          <button type="button" :disabled="!bigBoardAvailable" data-relay-bigboard @click="startBigBoard">大盤</button>
          <button type="button" :disabled="cursor === 0 && !sfens.length" data-relay-note @click="saveNote">☆ノート</button>
          <!--
            盤面の反転(32章)。後手の側から見る。押すたびに切り替わる(Fキーでも)。
            再生の列が8つだとスマホで1つが44pxより細くなるので、こちらの列に置く(34章)。
          -->
          <button type="button" :aria-pressed="flipped" aria-label="盤面を反転" data-relay-flip @click="flipped = !flipped">反転</button>
        </div>
        <!-- 当てものを出せない理由(戻っている・前に見た・序盤)。責めずに、どこで出せるかだけ言う(UD:5-3の不可。52章)。 -->
        <p v-if="quizLockText" class="relay__quiz-lock" data-relay-quiz-lock>{{ quizLockText }}</p>
        <input
          class="relay__seek"
          type="range"
          min="0"
          :max="Math.max(1, ready)"
          :value="cursor"
          aria-label="見る手数"
          data-relay-seek
          @input="seek(Number(($event.target as HTMLInputElement).value))"
        >
      </section>
    </div>
    <p v-if="errorText" class="relay__error" role="alert">{{ errorText }}</p>
    <!-- 解説の棋士の色紙をもらったとき(大盤解説会)と、色紙帳。 -->
    <ShikishiGift v-if="hallGift && !shikishiBookOpen" :gift="hallGift" :to="shikishiTo" @close="closeHallGift" @book="shikishiBookOpen = true" />
    <ShikishiBook v-if="shikishiBookOpen" ref="shikishiBookEl" @close="shikishiBookOpen = false" @motto="refreshMotto" />
    <!-- コメントの出し方のシート(50章)。選ぶとすぐ閉じる。外側を押すか、戻る操作でも閉じる。 -->
    <div v-if="flowSheetOpen" class="relay__flow-sheet" role="dialog" aria-modal="true" aria-label="コメントの出し方" data-relay-flow-sheet @click.self="flowSheetOpen = false">
      <div class="relay__flow-panel">
        <h3>コメントの出し方</h3>
        <button
          v-for="option in commentModeOptions"
          :key="option.id"
          type="button"
          :aria-pressed="option.current"
          :data-relay-flow="option.id"
          @click="chooseCommentMode(option.id)"
        >
          <b>{{ option.label }}<span v-if="option.current" aria-hidden="true"> ✓</span></b><small>{{ option.note }}</small>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import HallBand from "./HallBand.vue";
import ShikishiBook from "./ShikishiBook.vue";
import ShikishiGift from "./ShikishiGift.vue";
import { useRelayHall } from "../../composables/match/useRelayHall";
import { HALL_DRAW_TEXT } from "../../data/hall-lines.mjs";
import { loadPlayerName } from "../../core/progress/player-name.mjs";
import { appendUsiMove, createGameRecord, STANDARD_SFEN } from "../../board/game-state";
import {
  blackWinRate, clockText, rateVerdict, relayTimeControl, relayTimeline, remainingText, thinkTimeText, type RelayMoveEntry,
} from "../../core/relay/relay-game.mjs";
import {
  RELAY_HOST, RELAY_READER, createRelayScript, moveTextOf, pvTextOf, relayAudience, relayCast, relayCommentCount,
} from "../../core/relay/relay-commentary.mjs";
import {
  JUDGE_QUIZ_FROM, MOVE_QUIZ_FROM, addNote, highlightPlan, judgeOf, judgeReason, loadNotes, loadQuiz, markSeen, moveQuizFits, quizChoices,
  quizSpots, quizStars, saveNotes, saveQuiz, scoreQuiz, seenPly,
} from "../../core/relay/relay-fun.mjs";
import { judgeTsumeMove, resignTsume, shortestMate, tsumeHint } from "../../core/relay/relay-tsume.mjs";
import { addReviewProblems, buildReviewProblem, loadReviewProblems, saveReviewProblems } from "../../core/problems/review-problems.mjs";
import { loadRelayStore, markRelaySeen, saveRelayStore } from "../../core/relay/relay-store.mjs";
import {
  COMMENT_FLOWS, DANMAKU_GAP_EM, createDanmaku, createStillBoard, estimateTextWidth, flowForFrameInterval, medianFrameInterval, normalizeCommentFlow,
  placeComment, placeStill, type CommentFlow,
} from "../../core/relay/danmaku-lanes.mjs";
import { createFormationState, detectFormationSnapshot, formationMove, updateFormationState } from "../../core/opening/formation-tracker.mjs";
import { HANANE, HANANE_SPRITE } from "../../core/events/ryuo/ryuo-story.mjs";
import { createMoveSoundPlayer, moveSoundForUsi } from "../../core/effects/move-sound";
import { useRelayGenerator } from "../../composables/match/useRelayGenerator";
import type { EngineFactory } from "../../composables/match/analysisEngines";
import hiraganaFormationMaster from "../../data/hiragana_suisho_formations.json";

type Side = "black" | "white";
type Card = { at: number; when: string; kind: string; tier: string; title: string; text: string };

const props = defineProps({
  /** 中継の局の設定(core/relay/relay-games.mjsの項目)。 */
  spec: { type: Object as PropType<any>, required: true },
  /** 解説者を選ぶ棋士(期の棋士)。 */
  pool: { type: Array as PropType<any[]>, default: () => [] },
  oshiId: { type: String, default: "" },
  /** プレイヤーの次の相手のid(その棋士の対局なら、聞き手が「よく見ておこう」と言う)。 */
  nextId: { type: String, default: "" },
  assetBaseUrl: { type: String, default: "." },
  engineFactory: { type: Function as PropType<() => Promise<EngineFactory>>, required: true },
  compact: { type: Boolean, default: false },
  /** 同じ回戦のほかの結果(運営のコメントで少しずつ知らせる。「鈴木蓮七段 勝ち」)。 */
  news: { type: Array as PropType<string[]>, default: () => [] },
  /**
   * 回戦の中継ボード(18章)から開いたときの、いまの手数。棋譜をその手まで作るあいだ盤を早送りで追いかけ、着いたら再生を始める。
   * 0なら、対局開始から。
   */
  startAt: { type: Number, default: 0 },
  /**
   * 本局(20章。エンジンが本当に指している対局)の手の流れ。あれば棋譜を作らず、指された手を受け取る。
   * entriesはいままでの手、endは終局(まだならnull)、subscribeは新しい手と終局の知らせ(戻り値で止める)。
   */
  live: {
    type: Object as PropType<{
      entries: RelayMoveEntry[];
      end: { winner: Side; reason: string } | null;
      subscribe: (onMove: (entry: RelayMoveEntry) => void, onEnd: (end: { winner: Side; reason: string }) => void) => () => void;
    } | null>,
    default: null,
  },
  /** 大盤解説の仕事(棋士の1年)。次の一手をquizzes問出し、閉じるときに当たった数を知らせる。 */
  job: { type: Object as PropType<{ title: string; quizzes: number } | null>, default: null },
});
const emit = defineEmits<{ close: []; seen: [key: string]; "job-done": [hits: number] }>();
/**
 * 大盤解説の仕事の進み(答えた数・当たった数・当たりの★)。仕事の出来高(pro-work.mjsの「5問中N問当たり」)は当たった問題の数で返し、
 * ★は札と記録に出す(★の合計は問題の数より大きくなり、出来高の上限scoreMaxと食い違うため。52-5)。
 */
const jobAnswered = ref(0);
const jobHits = ref(0);
const jobStars = ref(0);
function closeViewer() {
  if (props.job) emit("job-done", jobHits.value);
  emit("close");
}

const TABS = [
  { id: "talk", label: "解説" },
  { id: "graph", label: "グラフ" },
  { id: "kifu", label: "棋譜" },
] as const;
const VIEW_KEY = "yacobihime:shogi-match:relay-view:v1";
/** 1手の間(ミリ秒)の基本と、考えた時間による溜めの上限。 */
const MOVE_BASE_MS = 750;
const THINK_MAX_MS = 2600;
/** 札を出しているあいだ、次の手を待つ時間。 */
const CARD_HOLD_MS = { long: 2200, short: 1100 } as const;
/** 画面のコマ数を測る時間(ミリ秒)と、開いてから測り始めるまでの待ち(開いた直後の重い処理を避ける。50章)。 */
const FRAME_PROBE_MS = 1500;
const FRAME_PROBE_DELAY_MS = 1200;
/** 1行の高さ(字の大きさに対する倍率)と、コメントを置く範囲(盤の欄の高さに対する割合。下の端は下コメと名札に空ける)。 */
const LANE_HEIGHT_EM = 1.35;
const LANE_AREA = { top: 0.03, bottom: 0.8 } as const;
/** 同時に出しておくコメントの上限。 */
const FLYING_MAX = 40;
/** 運営のコメント(上に止まる帯)を出しておく時間。 */
const BANNER_MS = 3000;
/** 下に止まる大きなコメントを見せる時間(下コメ。25章)。 */
const UNDER_MS = 5000;

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
function loadView() {
  try {
    const parsed = JSON.parse(browserStorage()?.getItem(VIEW_KEY) ?? "null");
    return {
      speed: [1, 2, 4].includes(parsed?.speed) ? parsed.speed : 1,
      comments: parsed?.comments !== false,
      // flowは自分で選んだ出し方だけ残す(選んでいなければ、開くたびに画面のコマ数で決める。50章)。
      flow: parsed?.flow ? normalizeCommentFlow(parsed.flow) : null,
    };
  } catch {
    return { speed: 1, comments: true, flow: null };
  }
}
const saved = loadView();

const players = computed<Record<Side, any>>(() => ({ black: props.spec.black, white: props.spec.white }));
const cast = relayCast({ spec: props.spec, pool: props.pool, oshiId: props.oshiId || null });
const script = createRelayScript({ spec: { ...props.spec, news: props.news }, cast, oshiId: props.oshiId || null, nextId: props.nextId || null });
const control = props.spec.control ?? relayTimeControl({ event: props.spec.event, kind: props.spec.kind });

// ---- 棋譜(作られた分)と、台本に足した分
const entries = shallowRef<RelayMoveEntry[]>([]);
const sfens = shallowRef<string[]>([STANDARD_SFEN]);
const finished = ref(false);
const endInfo = shallowRef<{ winner: Side; reason: string } | null>(null);
const errorText = ref("");
const statusText = ref("");
/** 台本を足した手の数(作られた手のうち、次の手が来た分と、終局した最後の手)。再生はここまで進められる。 */
const ready = ref(0);
// 対局開始前(手数0)の言葉とコメントは、台本を作ったときにもうある。1手目の棋譜ができる前から見せる(27章)。
const lines = shallowRef<any[]>([...script.lines]);
const comments = shallowRef<any[]>([...script.comments]);
const thoughts = shallowRef<any[]>([...script.thoughts]);
const cards = shallowRef<Card[]>([...script.cards]);
let formationState = createFormationState();
let timeline = relayTimeline({ entries: [] }, control);

/** 作られた手を受け取る(局面を進め、台本を足せる分だけ足す)。 */
function receive(entry: RelayMoveEntry) {
  const record = createGameRecord(sfens.value.at(-1));
  appendUsiMove(record, entry.move);
  entries.value = [...entries.value, entry];
  sfens.value = [...sfens.value, record.position.sfen];
  feedScript();
}

/** 台本に、まだ足していない手を足す。最後の手は、終局が分かってから足す(終局の言葉を添えるため)。 */
function feedScript() {
  const list = entries.value;
  const limit = finished.value ? list.length : Math.max(0, list.length - 1);
  if (ready.value >= limit) return;
  timeline = relayTimeline({ entries: list }, control);
  for (let index = ready.value; index < limit; index += 1) {
    const sfenAfter = sfens.value[index + 1];
    formationState = updateFormationState(formationState, detectFormationSnapshot(sfenAfter, hiraganaFormationMaster), formationMove(sfenAfter, index + 1));
    script.add({
      index,
      entry: list[index],
      previousEval: index ? list[index - 1].eval : 40,
      sfenBefore: sfens.value[index],
      sfenAfter,
      before: timeline[index],
      after: timeline[index + 1],
      formations: formationState,
      last: finished.value && index === list.length - 1,
      end: finished.value && index === list.length - 1 ? endInfo.value : null,
    });
  }
  ready.value = limit;
  lines.value = [...script.lines];
  comments.value = [...script.comments];
  thoughts.value = [...script.thoughts];
  cards.value = [...script.cards];
}

// ---- 再生
const cursor = ref(0);
const playing = ref(true);
const speed = ref<number>(saved.speed);
const commentsOn = ref<boolean>(saved.comments);
/** コメントの出し方(50章)。chosenFlowは自分で選んだもの(なければ画面のコマ数で決めた出し方を使う)。 */
const chosenFlow = ref<CommentFlow | null>(saved.flow);
const autoFlow = ref<CommentFlow>("flow");
const commentFlow = computed<CommentFlow>(() => chosenFlow.value ?? autoFlow.value);
const flowSheetOpen = ref(false);
const commentModeLabel = computed(() => (commentsOn.value ? COMMENT_FLOWS[commentFlow.value].label : "出さない"));
const commentModeOptions = computed(() => [
  ...(Object.keys(COMMENT_FLOWS) as CommentFlow[]).map((id) => ({
    id: id as CommentFlow | "off", label: COMMENT_FLOWS[id].label, note: COMMENT_FLOWS[id].note, current: commentsOn.value && commentFlow.value === id,
  })),
  { id: "off" as CommentFlow | "off", label: "出さない", note: "コメントを隠す（運営の帯と下の大きな字も）", current: !commentsOn.value },
]);
function chooseCommentMode(id: CommentFlow | "off") {
  if (id === "off") commentsOn.value = false;
  else {
    commentsOn.value = true;
    chosenFlow.value = id;
  }
  flowSheetOpen.value = false;
}
/**
 * 盤面の反転(32章)。分身が後手の対局は、はじめから分身の側(後手が手前)で見る。ほかは先手が手前。
 * 局ごとに選ぶので保存しない(次の局は、また手前が先手か分身の側から)。
 */
const flipped = ref<boolean>(props.spec.white?.id === "user");
const tab = ref<(typeof TABS)[number]["id"]>("talk");
const waiting = ref(false);
/** 考慮中の手(この手数の手を指す前)。0なら考慮中ではない。 */
const thinkingAt = ref(0);
const thinkProgress = ref(0);
const activeCard = shallowRef<Card | null>(null);
const reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
let timer: ReturnType<typeof setTimeout> | undefined;
let frame = 0;
let thinkStart = 0;
let thinkDuration = 1;

watch([speed, commentsOn, chosenFlow], () => {
  try {
    browserStorage()?.setItem(VIEW_KEY, JSON.stringify({ speed: speed.value, comments: commentsOn.value, ...(chosenFlow.value ? { flow: chosenFlow.value } : {}) }));
  } catch {
    // 保存できなくても、その場では使える。
  }
});

/** 考えた時間(秒)を、再生の溜め(ミリ秒)にする。1分で+0.3秒、1時間で+2.6秒ほど。 */
function thinkDelay(seconds: number) {
  const extra = seconds < 60 ? (seconds / 60) * 300 : 300 + Math.log2(seconds / 60) * 560;
  return MOVE_BASE_MS + Math.min(THINK_MAX_MS, extra);
}

function clearTimers() {
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function animateThink() {
  thinkProgress.value = Math.min(1, (performance.now() - thinkStart) / thinkDuration);
  if (thinkProgress.value < 1 && thinkingAt.value) frame = requestAnimationFrame(animateThink);
}

/** 次の手へ。考慮の溜め(時計が早回しで減る)のあと、手を指す。 */
function schedule() {
  clearTimers();
  if (!playing.value) return;
  const next = cursor.value;
  if (next >= ready.value) {
    if (finished.value) {
      playing.value = false;
      waiting.value = false;
    } else {
      // まだ作られていない手。作られたら続ける(watch(ready))。
      waiting.value = true;
    }
    return;
  }
  waiting.value = false;
  const entry = entries.value[next];
  thinkingAt.value = next + 1;
  thinkStart = performance.now();
  thinkDuration = thinkDelay(entry.time) / speed.value;
  thinkProgress.value = 0;
  spawn(next + 1, "think");
  frame = requestAnimationFrame(animateThink);
  timer = setTimeout(advance, thinkDuration);
}

function advance() {
  clearTimers();
  thinkingAt.value = 0;
  thinkProgress.value = 0;
  if (cursor.value >= ready.value) return;
  cursor.value += 1;
  playSound(cursor.value);
  spawn(cursor.value, "move");
  // 解説者が選んだ局面なら、再生を止めて当てものの札を出す(52章)。
  if (askAtSpot(cursor.value)) return;
  const card = cards.value.find((item) => item.at === cursor.value) ?? null;
  activeCard.value = card;
  const hold = card ? (["lunch", "dinner", "seal", "unseal", "end"].includes(card.kind) ? CARD_HOLD_MS.long : CARD_HOLD_MS.short) : 0;
  timer = setTimeout(() => {
    if (activeCard.value === card && card?.kind !== "end") activeCard.value = null;
    schedule();
  }, hold / speed.value + 60);
}

function togglePlay() {
  stopHighlight();
  endVariation();
  if (playing.value) {
    playing.value = false;
    clearTimers();
    thinkingAt.value = 0;
    waiting.value = false;
    return;
  }
  if (cursor.value >= ready.value && finished.value) seek(0);
  playing.value = true;
  schedule();
}

/** その手数へ飛ぶ(再生は止める)。 */
function seek(target: number) {
  stopHighlight();
  endVariation();
  playing.value = false;
  clearTimers();
  thinkingAt.value = 0;
  waiting.value = false;
  flying.value = [];
  danmaku = createDanmaku();
  stillBoard = createStillBoard();
  banner.value = null;
  under.value = null;
  clearUnderWaits();
  cursor.value = Math.max(0, Math.min(ready.value, Math.round(target)));
  activeCard.value = cards.value.find((item) => item.at === cursor.value) ?? null;
}

function cycleSpeed() {
  speed.value = speed.value === 1 ? 2 : speed.value === 2 ? 4 : 1;
}

watch(ready, () => {
  if (catchingUp.value) catchUp();
  else if (playing.value && waiting.value) schedule();
});

/** いまの手数(startAt)へ追いかけているところ。棋譜が作られるたびに盤を進め、着いたら再生を始める。 */
const catchingUp = ref(props.startAt > 0);
function catchUp() {
  const target = props.startAt;
  const reached = ready.value >= target || (finished.value && ready.value >= entries.value.length);
  cursor.value = Math.min(ready.value, target);
  if (!reached) return;
  catchingUp.value = false;
  statusText.value = "";
  seek(Math.min(ready.value, target));
  playing.value = true;
  schedule();
}

function onKey(event: KeyboardEvent) {
  // 詰将棋を解いているあいだは、棋譜を動かさない。
  if (tsume.value) return;
  if (event.key === "ArrowLeft") seek(cursor.value - 1);
  else if (event.key === "ArrowRight") seek(cursor.value + 1);
  else if (event.key === " ") togglePlay();
  else if (event.key === "f" || event.key === "F") flipped.value = !flipped.value;
  else return;
  event.preventDefault();
}

// ---- 駒音(再生中の手だけ。効果音のオン・オフに従う)
// 中継は盤を触らずに進むので、Web Audioで鳴らす(押してからしばらくしか鳴らせないHTMLの音声だと、途中で止まる。
// docs/design/tournament-relay-design.mdの53章)。開いた瞬間(中継を開いた押す操作のすぐあと)に音の出口を開く。
const sounds = createMoveSoundPlayer(() => props.assetBaseUrl, { webAudio: true });
function playSound(ply: number) {
  const entry = entries.value[ply - 1];
  if (!entry) return;
  try {
    const kind = moveSoundForUsi(sfens.value[ply - 1], entry.move);
    if (kind) sounds.play(kind);
  } catch {
    // 音が鳴らなくても、中継は続ける。
  }
}

// ---- 流れるコメント
type Flying = { id: number; text: string; tone: string; big: boolean; top: number; left: number; still: boolean; delay: number; duration: number };
const flying = shallowRef<Flying[]>([]);
const danmakuEl = ref<HTMLElement | null>(null);
let flyId = 0;
let danmaku = createDanmaku();
let stillBoard = createStillBoard();
/** 1つのコメントを見せる時間(ミリ秒)。出し方と再生の速さで決める。大きな字の流れるコメントは少し長く(50章)。 */
function commentMs(big = false) {
  const flow = commentFlow.value;
  return (COMMENT_FLOWS[flow].ms * (big && flow !== "still" ? 1.15 : 1)) / Math.sqrt(speed.value);
}
// 出し方を変えたら、いま出ているコメントは消して、新しい出し方で出し直す(混ざると重なるため)。
watch(commentFlow, () => {
  flying.value = [];
  danmaku = createDanmaku();
  stillBoard = createStillBoard();
});
let measureContext: CanvasRenderingContext2D | null | undefined;
/** 字の幅(px)。canvasで測り、測れなければ見積もる。 */
function textWidth(text: string, fontPx: number, family: string) {
  if (measureContext === undefined) {
    try {
      measureContext = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    } catch {
      measureContext = null;
    }
  }
  if (!measureContext) return estimateTextWidth(text, fontPx);
  measureContext.font = `900 ${fontPx}px ${family}`;
  return measureContext.measureText(text).width;
}
/**
 * コメントを流す。高さは、ニコニコ動画の置き方をもとに、流れているあいだにぶつかるコメントを避けて決める。
 * 探し始める高さは無作為にして、欄の全体に散らす。空きがなければ無作為の高さに置く(33章・45章)。
 */
function launch(list: { text: string; tone: string; big: boolean; delay: number; duration: number }[]) {
  if (!list.length) return;
  const area = danmakuEl.value ?? boardEl.value;
  const height = area?.clientHeight || boardWidth.value;
  const style = danmakuEl.value ? getComputedStyle(danmakuEl.value) : null;
  const fontPx = Number.parseFloat(style?.fontSize ?? "") || Math.min(32, Math.max(16, boardWidth.value * 0.036));
  const family = style?.fontFamily || "sans-serif";
  const bounds = laneBounds(area, height);
  const now = performance.now();
  const still = commentFlow.value === "still";
  const added = list.map((item) => {
    const scale = item.big ? 1.4 : item.tone === "gold" ? 1.12 : 1;
    if (still) {
      const width = textWidth(item.text, fontPx * scale, family);
      const spot = placeStill(stillBoard, {
        start: now + item.delay,
        width,
        height: fontPx * scale * LANE_HEIGHT_EM,
        duration: item.duration,
        areaWidth: boardWidth.value,
        areaHeight: bounds.bottom - bounds.top,
        gap: fontPx * 0.6,
      });
      flyId += 1;
      return {
        id: flyId, text: item.text, tone: item.tone, big: item.big, still: true,
        top: bounds.top + spot.top, left: spot.left, delay: item.delay, duration: item.duration,
      };
    }
    const placed = placeComment(danmaku, {
      start: now + item.delay,
      width: textWidth(item.text, fontPx * scale, family),
      height: fontPx * scale * LANE_HEIGHT_EM,
      duration: item.duration,
      areaWidth: boardWidth.value,
      areaHeight: bounds.bottom - bounds.top,
      gap: fontPx * DANMAKU_GAP_EM,
    });
    flyId += 1;
    return {
      id: flyId, text: item.text, tone: item.tone, big: item.big, still: false,
      top: bounds.top + placed.top, left: 0, delay: placed.start - now, duration: item.duration,
    };
  });
  flying.value = [...flying.value, ...added].slice(-FLYING_MAX);
}
/**
 * コメントを流す段の上と下(コメントの欄の中の位置)。対局者の名札と残り時間には重ねない(34章)。
 * 上半分にある名札の下から、下半分にある名札の上までにする。名札が見つからなければ、欄の割合(LANE_AREA)で決める。
 */
function laneBounds(area: HTMLElement | null, height: number) {
  let top = height * LANE_AREA.top;
  let bottom = height * LANE_AREA.bottom;
  const box = area?.getBoundingClientRect();
  if (box && boardEl.value) {
    for (const el of Array.from(boardEl.value.querySelectorAll(".player-name, .clock"))) {
      const rect = el.getBoundingClientRect();
      if (!rect.height || !rect.width) continue;
      if ((rect.top + rect.bottom) / 2 - box.top < height / 2) top = Math.max(top, rect.bottom - box.top + 2);
      else bottom = Math.min(bottom, rect.top - box.top - 2);
    }
  }
  // 名札が大きくて段が取れないときは、割合に戻す(3段は必ず流せるように)。
  if (bottom - top < height * 0.3) return { top: height * LANE_AREA.top, bottom: height * LANE_AREA.bottom };
  return { top, bottom };
}
const banner = shallowRef<{ id: number; text: string } | null>(null);
let bannerTimer: ReturnType<typeof setTimeout> | undefined;
function showBanner(text: string) {
  flyId += 1;
  banner.value = { id: flyId, text };
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { banner.value = null; }, BANNER_MS / Math.sqrt(speed.value));
}
/** 下に止まる大きなコメント(25章)。 */
const under = shallowRef<{ id: number; text: string; tone: string } | null>(null);
let underTimer: ReturnType<typeof setTimeout> | undefined;
/** 解説の言葉が出てから出す下コメ(lag。49章)の待ち。 */
let underWaits: ReturnType<typeof setTimeout>[] = [];
function clearUnderWaits() {
  underWaits.forEach((wait) => clearTimeout(wait));
  underWaits = [];
}
function showUnder(text: string, tone = "") {
  flyId += 1;
  under.value = { id: flyId, text, tone };
  clearTimeout(underTimer);
  underTimer = setTimeout(() => { under.value = null; }, UNDER_MS / Math.sqrt(speed.value));
}
function spawn(at: number, when: string) {
  if (!commentsOn.value) return;
  const items = comments.value.filter((item) => item.at === at && item.when === when);
  if (!items.length) return;
  // 運営のコメントは上に止め、見せ場の一言は下に止める(動かないので、動きを減らす設定でも出す)。
  const top = items.filter((item) => item.pos === "top");
  if (top.length) showBanner(top[top.length - 1].text);
  // 下コメは、lagのないものは最後の1つをすぐ、lagのあるもの(解説の言葉に合わせる。49章)は順に待って出す。
  const bottom = items.filter((item) => item.pos === "bottom");
  const now = bottom.filter((item) => !item.lag);
  if (now.length) showUnder(now[now.length - 1].text, now[now.length - 1].tone ?? "");
  bottom.filter((item) => item.lag).forEach((item) => {
    underWaits.push(setTimeout(() => showUnder(item.text, item.tone ?? ""), item.lag / Math.sqrt(speed.value)));
  });
  if (reducedMotion) return;
  // 解説へのつっこみ・振り駒の結果への反応(lag)は、解説の言葉が出てから流す(27章)。ほかは順に0.38秒ずつ。
  let plain = 0;
  let lagged = 0;
  launch(items.filter((item) => item.pos !== "top" && item.pos !== "bottom").map((item) => ({
    text: item.text, tone: item.tone ?? "", big: item.size === "big",
    delay: item.lag ? item.lag / Math.sqrt(speed.value) + (lagged++) * 450 : (plain++) * 380,
    duration: commentMs(item.size === "big"),
  })));
}
function land(id: number) {
  flying.value = flying.value.filter((item) => item.id !== id);
}
const latestComment = computed(() => [...comments.value].reverse().find((item) => item.at <= cursor.value)?.text ?? "");

// ---- 表示
const rootEl = ref<HTMLElement | null>(null);
const boardEl = ref<HTMLElement | null>(null);
const kifuEl = ref<HTMLElement | null>(null);
const boardWidth = ref(360);
let resizeObserver: ResizeObserver | undefined;

const blackPercent = computed(() => Math.round(blackWinRate(cursor.value ? entries.value[cursor.value - 1]?.eval ?? 40 : 40) * 100));
/** 勝率バーの真ん中の一言(「鈴木優勢」・「互角」)。 */
const verdict = computed(() => rateVerdict(blackPercent.value));
const verdictText = computed(() => (verdict.value.side ? `${players.value[verdict.value.side as Side].name}${verdict.value.word}` : verdict.value.word));

/** 見たところまでの解説と聞き手の言葉(欄の中でスクロールして読み返す。16章)。考慮中は、その手の「考慮中」の言葉まで。 */
// 形勢当ての問いのあいだは、いまの手の解説(形勢を言うことがある)を答えのあとまで伏せる(52章)。
const visibleLines = computed(() => lines.value
  .filter((item) => (judgeHidden.value ? item.at < cursor.value : item.at <= cursor.value)
    || (thinkingAt.value && item.at === thinkingAt.value && item.when === "think")));
/** 解説の欄。いちばん下を見ているあいだ(pinned)は、新しい言葉が来たら下まで送る。 */
const talkEl = ref<HTMLElement | null>(null);
const talkPinned = ref(true);
/** いちばん下とみなす余り(px)。 */
const TALK_PIN_SLACK = 24;
function onTalkScroll() {
  const el = talkEl.value;
  if (el) talkPinned.value = el.scrollHeight - el.scrollTop - el.clientHeight < TALK_PIN_SLACK;
}
function scrollTalkToEnd() {
  const el = talkEl.value;
  if (el) el.scrollTop = el.scrollHeight;
  talkPinned.value = true;
}
// 解説の欄に戻ったら、いちばん新しい言葉から見せる。
watch(tab, (next) => {
  if (next === "talk") void nextTick(scrollTalkToEnd);
}, { flush: "post" });

/** いま出す心の声(指した手か、考慮中の手のもの)。 */
const bubbles = computed(() => {
  const now = thoughts.value.filter((item) => (item.at === cursor.value && item.when === "move")
    || (thinkingAt.value && item.at === thinkingAt.value && item.when === "think"));
  const bySide = new Map<Side, any>();
  for (const item of now) bySide.set(item.side, item);
  return [...bySide.values()];
});

/** 休憩の札の、対局者の注文。 */
function mealOf(kind: string, side: Side) {
  return kind === "lunch" || kind === "dinner" ? script.meals[kind][side] : "";
}

function faceSprite(side: Side) {
  return players.value[side]?.story === HANANE ? `${props.assetBaseUrl}/characters/${HANANE_SPRITE.file}?v=${HANANE_SPRITE.version}` : "";
}

/** 名札の横の時計。考慮中は、手番の人の時計が早回しで減る。 */
const clocks = computed(() => {
  const point = relayTimeline({ entries: entries.value.slice(0, cursor.value) }, control).at(-1)!;
  const remaining = { ...point.remaining };
  const byoyomi: Record<Side, number | undefined> = { black: undefined, white: undefined };
  for (const side of ["black", "white"] as const) if (point.byoyomi[side]) byoyomi[side] = control.byoyomi;
  if (thinkingAt.value) {
    const side: Side = (thinkingAt.value - 1) % 2 === 0 ? "black" : "white";
    const spent = (entries.value[thinkingAt.value - 1]?.time ?? 0) * thinkProgress.value;
    if (point.byoyomi[side]) byoyomi[side] = Math.max(1, Math.round(control.byoyomi - Math.min(spent, control.byoyomi - 1)));
    else remaining[side] = Math.max(0, Math.round(remaining[side] - spent));
  }
  return { black: remaining.black, white: remaining.white, blackByoyomi: byoyomi.black, whiteByoyomi: byoyomi.white };
});
const remainingLabel = (side: Side) => (clocks.value[side] > 0 ? remainingText(clocks.value[side]) : "秒読み");

const currentMoveText = computed(() => (cursor.value ? kifuText(cursor.value) : ""));
const currentTimeText = computed(() => {
  const entry = entries.value[cursor.value - 1];
  if (!entry) return "";
  const point = relayTimeline({ entries: entries.value.slice(0, cursor.value) }, control).at(-1)!;
  const day = control.days > 1 ? `${point.day}日目 ` : "";
  return `考慮${thinkTimeText(entry.time)}・${day}${clockText(point.clock)}`;
});
const startClockText = computed(() => `${control.days > 1 ? "1日目 " : ""}${clockText(control.start)} 開始`);
const timeControlText = computed(() => `持ち時間 各${thinkTimeText(control.main)}${control.days > 1 ? "・2日制" : ""}`);

/** 指し手の表記の控え(棋譜の欄と手の行で共通)。 */
const textCache = new Map<number, string>();
function kifuText(ply: number) {
  if (!textCache.has(ply)) {
    const entry = entries.value[ply - 1];
    textCache.set(ply, entry ? moveTextOf(sfens.value[ply - 1], entry.move, entries.value[ply - 2]?.move ?? "") : "");
  }
  return textCache.get(ply)!;
}
/** 見たところまでの手数。グラフと棋譜は、ここまでだけ出す(先の形勢や手数で、結末を先に見せない)。 */
const revealed = ref(0);
// すぐに合わせる(当てものは「いまの手が見た一番先の手か」で出題を決めるので、手を進めたその場で数える。52章)。
watch(cursor, (value) => {
  if (value > revealed.value) revealed.value = value;
}, { flush: "sync" });
const kifuRows = computed(() => entries.value.slice(0, revealed.value).map((entry, index) => ({
  no: index + 1, text: kifuText(index + 1), time: thinkTimeText(entry.time),
})));
watch([cursor, tab], async () => {
  if (tab.value !== "kifu") return;
  await nextTick();
  kifuEl.value?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest" });
});

const readingText = computed(() => {
  const entry = entries.value[cursor.value - 1];
  if (!entry?.pv) return "";
  try {
    return pvTextOf(sfens.value[cursor.value], entry.pv, entry.move);
  } catch {
    return "";
  }
});

/** グラフの横幅の手数。見たところが右端に寄りすぎないよう、少し先まで取る。 */
const graphTotal = computed(() => Math.max(40, Math.ceil((revealed.value + 10) / 20) * 20));
const cursorX = computed(() => ((cursor.value / graphTotal.value) * 100).toFixed(2));
const ratePoints = computed(() => {
  const points = [`0,${(40 - blackWinRate(40) * 40).toFixed(2)}`];
  // 形勢当ての問いのあいだは、いまの手の点(答え)を描かない(52章)。
  entries.value.slice(0, judgeHidden.value ? Math.max(0, cursor.value - 1) : revealed.value).forEach((entry, index) => {
    points.push(`${(((index + 1) / graphTotal.value) * 100).toFixed(2)},${(40 - blackWinRate(entry.eval) * 40).toFixed(2)}`);
  });
  return points.join(" ");
});
const turningPoints = computed(() => entries.value.slice(0, judgeHidden.value ? Math.max(0, cursor.value - 1) : revealed.value)
  .map((entry, index) => ({ entry, ply: index + 1 }))
  .filter(({ entry }) => entry.mark === "error" || entry.mark === "decisive")
  .map(({ entry, ply }) => ({ ply, x: (ply / graphTotal.value) * 100, y: 40 - blackWinRate(entry.eval) * 40 })));
const timeBars = computed(() => {
  const width = Math.max(0.3, (100 / graphTotal.value) * 0.8);
  return entries.value.slice(0, revealed.value).map((entry, index) => {
    const height = Math.min(19, Math.sqrt(Math.min(1, entry.time / 5400)) * 19);
    const side: Side = index % 2 === 0 ? "black" : "white";
    return { ply: index + 1, side, x: (index / graphTotal.value) * 100, width, height: Math.max(0.4, height), y: side === "black" ? 20 - Math.max(0.4, height) : 20 };
  });
});
function seekGraph(event: MouseEvent) {
  const target = event.currentTarget as SVGElement;
  const rect = target.getBoundingClientRect();
  if (!rect.width) return;
  seek(((event.clientX - rect.left) / rect.width) * graphTotal.value);
}

const commentPrefix = computed(() => comments.value.filter((item) => item.at <= cursor.value).length);
const audienceText = computed(() => relayAudience(props.spec, cursor.value).toLocaleString("ja-JP"));
const commentCountText = computed(() => relayCommentCount(props.spec, cursor.value, commentPrefix.value).toLocaleString("ja-JP"));

// ---- 中継の楽しみ(24章)
/** 再生を止める(考慮中の溜めも)。 */
function pausePlayback() {
  playing.value = false;
  clearTimers();
  thinkingAt.value = 0;
  waiting.value = false;
}

// 大盤解説の当てもの(24-2・52章)。次の一手(次に指される手を3つから当てる)と形勢当て(いまの局面はどちらが良いか)。
// 出題できるのは、見たことのある一番先の手(revealed)の局面で、前に開いたときに見た手数(seenAtOpen)より先だけ(先を見てから戻って当てない)。
// 解説者が選んだ局面(quizSpots)に来たら、再生を止めて札を出す。当たると視聴者が沸く。
type QuizKind = "move" | "judge";
/**
 * atは、次の一手なら当てる手の手数(問いの局面の次)、形勢当てなら問いの局面の手数。
 * truthは形勢当ての答え(先手よし・互角・後手よし)。starsは難しさ(★1〜3。当てたらその数だけ点)。
 */
type Quiz = {
  kind: QuizKind; at: number; choices: { usi: string; text: string }[]; pick: string; pickText: string;
  result: "hit" | "miss" | null; actualText: string; stars: number; truth: string; reason: string;
};
const JUDGE_CHOICES = [
  { usi: "black", text: "先手よし" },
  { usi: "even", text: "互角" },
  { usi: "white", text: "後手よし" },
] as const;
/** 形勢当てで、答えてから勝率を開くまでの溜め(D:2-2)。 */
const JUDGE_REVEAL_MS = 1200;
/** 連続当たりがこの数ごとに、運営の帯で知らせる。 */
const STREAK_BANNER = 5;
const quiz = shallowRef<Quiz | null>(null);
const quizStore = ref(loadQuiz(browserStorage()));
/** 前に開いたときに見た手数(ここまでは、もう見たので出題しない)。開いたときに1回だけ読む。 */
const seenAtOpen = seenPly(quizStore.value, props.spec.key);
/** 自分の対局は、指した本人が手を知っているので当てものを出さない。 */
const quizEnabled = !props.spec.tags?.mine;
const quizSide = computed<Side>(() => ((quiz.value?.at ?? 1) % 2 === 1 ? "black" : "white"));
let quizTimer: ReturnType<typeof setTimeout> | undefined;
let revealTimer: ReturnType<typeof setTimeout> | undefined;
/** この中継で出した問い(同じ局面で同じ問いを二度出さない)。 */
const askedSpots = new Set<string>();
/** askedSpotsが変わった印(Setは見張れないので、数を見張って出せる問いを計算し直す)。 */
const askedVersion = ref(0);
function wasAsked(kind: QuizKind, ply: number) {
  void askedVersion.value;
  return askedSpots.has(`${kind}:${ply}`);
}
/** 大盤解説会(docs/design/board-commentary-event-design.md)。竜王戦・名人戦の次の一手に、会場の4人も答える。 */
const {
  round: hallRound, heading: hallHeading, note: hallNote, seats: hallSeats, ending: hallEnding, endingNote: hallEndingNote, gift: hallGift,
  refreshMotto, open: openHall, answer: answerHall, settle: settleHall, skip: skipHall, leave: leaveHall, end: endHallAtLast,
  closeEnding: closeHallEnding, closeGift: closeHallGift,
} = useRelayHall({
  spec: props.spec, cast, pool: props.pool, job: props.job, quizStore, save: (store) => saveQuiz(browserStorage(), store), storage: browserStorage,
  speed, pause: pausePlayback, resume: resumeAfterQuiz,
});
const shikishiBookOpen = ref(false);
const shikishiBookEl = ref<{ goBack: () => boolean } | null>(null);
/** 色紙の宛名(名前を決めていなければ書かない)。 */
const userName = loadPlayerName(browserStorage());
const shikishiTo = userName ? `${userName}さんへ` : "";
watch(quiz, (value) => { if (!value) leaveHall(); });
const spotCache = new Map<number, { move: boolean; judge: string }>();
/** 解説者が選んだ出題の局面(棋譜が届くたびに後ろへ伸びる。前に選んだ局面は変わらない)。 */
const spots = computed(() => (quizEnabled ? quizSpots({ entries: entries.value, sfens: sfens.value, cache: spotCache }) : []));
// 見たところまでを残す(閉じて開き直しても、見た手は出題しない)。
watch(revealed, (value) => {
  const next = markSeen(quizStore.value, props.spec.key, value);
  if (next === quizStore.value) return;
  quizStore.value = next;
  saveQuiz(browserStorage(), next);
});
/** この局面で出題できるか(最新の手・前に見たところより先・終局まで見ていない・ほかの札が出ていない)。 */
function canAskAt(ply: number) {
  return quizEnabled && !catchingUp.value && !tsume.value && ply === revealed.value && ply > seenAtOpen
    && !(finished.value && ply >= entries.value.length);
}
function kindFits(kind: QuizKind, ply: number) {
  if (wasAsked(kind, ply)) return false;
  if (kind === "judge") {
    if (ply <= JUDGE_QUIZ_FROM || !entries.value[ply - 1]) return false;
    const rate = blackWinRate(entries.value[ply - 1].eval);
    return rate < 0.95 && rate > 0.05;
  }
  if (ply < MOVE_QUIZ_FROM) return false;
  // 次の手がまだ届いていない(本局の最新の手)ときは、取り返しの見分けだけ省く。
  const answer = entries.value[ply]?.move ?? "";
  return moveQuizFits(sfens.value[ply], answer || "unknown", answer ? entries.value[ply - 1]?.move ?? "" : "");
}
const moveQuizAvailable = computed(() => !quiz.value && canAskAt(cursor.value) && kindFits("move", cursor.value));
const judgeQuizAvailable = computed(() => !quiz.value && canAskAt(cursor.value) && kindFits("judge", cursor.value));
/** 当てものを出せない理由(責めずに、どこで出せるかだけ言う)。出せるときと、出さない対局では空。 */
const quizLockText = computed(() => {
  if (!quizEnabled || quiz.value || tsume.value || catchingUp.value) return "";
  if (finished.value && cursor.value >= entries.value.length) return "";
  if (cursor.value < revealed.value) return "当てものは、最新の手で出題できます";
  if (cursor.value <= seenAtOpen) return `前に見た${seenAtOpen}手目までは出題しないよ`;
  if (cursor.value < MOVE_QUIZ_FROM) return `次の一手は${MOVE_QUIZ_FROM + 1}手目から、形勢当ては${JUDGE_QUIZ_FROM + 1}手目から出題できます`;
  return "";
});
const quizQuestion = computed(() => {
  const current = quiz.value;
  if (!current) return "";
  return current.kind === "judge"
    ? `${current.at}手目。${cast.name}「この局面、どちらが良いと思いますか」`
    : `${current.at}手目、${players.value[quizSide.value].name}はどう指す？`;
});
/** 形勢当ての問いのあいだ(答えを開くまで)、勝率・形勢の一言・グラフのいまの点・読み筋・心の声を伏せる。 */
const judgeHidden = computed(() => quiz.value?.kind === "judge" && !quiz.value.result);
// 解説の行は、上の「伏せる」を見て決まる。見張りはその場で1回読むので、ここより上には置けない(開いてすぐ解説がある棋譜で止まる)。
watch(() => visibleLines.value.length, () => {
  if (talkPinned.value) void nextTick(scrollTalkToEnd);
}, { flush: "post" });

/** 問いを出す(ボタンからも、解説者が選んだ局面からも)。 */
function startQuiz(kind: QuizKind) {
  const ply = cursor.value;
  if (!canAskAt(ply) || !kindFits(kind, ply)) return;
  // 見どころ・大盤解説を先に終える(見どころは元の手数へ戻るので、その局面で出題する。34章)。
  stopHighlight();
  endVariation();
  pausePlayback();
  clearTimeout(quizTimer);
  askedSpots.add(`${kind}:${ply}`);
  askedVersion.value += 1;
  const sfen = sfens.value[ply];
  if (kind === "judge") {
    const truth = judgeOf(blackWinRate(entries.value[ply - 1].eval));
    // 答えを伏せるので、いまの手のコメント・帯も消す(形勢を言うものがあるため)。
    flying.value = [];
    banner.value = null;
    under.value = null;
    clearUnderWaits();
    activeCard.value = null;
    quiz.value = {
      kind, at: ply, choices: JUDGE_CHOICES.map((choice) => ({ ...choice })), pick: "", pickText: "", result: null, actualText: "",
      stars: quizStars({ kind, sfen, judge: truth }), truth, reason: "",
    };
    return;
  }
  const at = ply + 1;
  const previous = entries.value[ply - 1];
  const answer = entries.value[ply] ?? null;
  const expected = answer?.best || (previous?.pv ?? "").split(" ")[0] || "";
  const choices = quizChoices({ sfen, expected, actual: answer?.move ?? "", seed: `${props.spec.key}:${at}` })
    .map((usi) => ({ usi, text: moveTextOf(sfen, usi, previous?.move ?? "") }));
  if (!choices.length) return;
  quiz.value = {
    kind, at, choices, pick: "", pickText: "", result: null, actualText: "",
    stars: answer ? quizStars({ kind, sfen, answer }) : 1, truth: "", reason: "",
  };
  openHall({
    spot: spots.value.some((item) => item.ply === ply && item.kind === "move"), ply: at, sfen, previous: previous?.move ?? "", choices: choices.map((choice) => choice.usi),
  });
}
function answerQuiz(usi: string) {
  const current = quiz.value;
  if (!current || current.pick) return;
  const pickText = current.choices.find((choice) => choice.usi === usi)?.text ?? "";
  quiz.value = { ...current, pick: usi, pickText };
  if (current.kind === "move") {
    answerHall(usi, entries.value[current.at - 1]?.move || (entries.value[current.at - 2]?.pv ?? "").split(" ")[0]);
    playing.value = true;
    schedule();
    return;
  }
  // 形勢当ては、溜めてから勝率を開く(動きを減らす設定でも、待つだけなので同じ)。
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => {
    const now = quiz.value;
    if (!now || now.kind !== "judge" || now.at !== current.at || now.result) return;
    const hit = usi === now.truth;
    const truthText = JUDGE_CHOICES.find((choice) => choice.usi === now.truth)?.text ?? "";
    settleQuiz({
      ...now,
      result: hit ? "hit" : "miss",
      actualText: `${truthText}（先手${blackPercent.value}%）`,
      reason: judgeReason({ sfen: sfens.value[now.at], judge: now.truth, plain: cast.story === HANANE }),
    });
  }, JUDGE_REVEAL_MS / Math.sqrt(speed.value));
}
/** 答え合わせを記録し、沸かせる。 */
function settleQuiz(next: Quiz) {
  const hit = next.result === "hit";
  quizStore.value = scoreQuiz(quizStore.value, next.kind, hit, next.stars);
  saveQuiz(browserStorage(), quizStore.value);
  quiz.value = next;
  if (props.job) {
    jobAnswered.value += 1;
    if (hit) {
      jobHits.value += 1;
      jobStars.value += next.stars;
    }
    emit("job-done", jobHits.value);
  }
  if (hit) celebrateQuiz(next.kind, next.stars, quizStore.value[next.kind].streak);
}
watch(cursor, (value) => {
  const current = quiz.value;
  if (!current) return;
  if (current.kind === "judge") {
    // 形勢当ては、その局面を離れたら閉じる(答える前なら数えない)。
    if (value !== current.at) closeQuiz();
    return;
  }
  if (value === current.at && current.pick && !current.result) {
    const hit = entries.value[current.at - 1]?.move === current.pick;
    const answer = entries.value[current.at - 1];
    const stars = answer ? quizStars({ kind: "move", sfen: sfens.value[current.at - 1], answer }) : current.stars;
    settleQuiz({ ...current, stars, result: hit ? "hit" : "miss", actualText: kifuText(current.at) });
    clearTimeout(quizTimer);
    // 大盤解説会の問いは、再生を止めて会場の答えと抽選を見せ、少しあとに自分で続ける。
    if (settleHall(answer?.move ?? "")) return;
    quizTimer = setTimeout(() => { if (quiz.value?.at === current.at) quiz.value = null; }, 3600 / Math.sqrt(speed.value));
  } else if (value !== current.at - 1 && !(current.result && value === current.at)) {
    quiz.value = null;
  }
});
function closeQuiz() {
  clearTimeout(revealTimer);
  clearTimeout(quizTimer);
  quiz.value = null;
}
/** 答えのあと、再生を続ける。 */
function resumeAfterQuiz() {
  // 色紙の抽選の途中なら、先に結果を開く。
  if (skipHall()) return;
  closeQuiz();
  if (playing.value) return;
  playing.value = true;
  schedule();
}
/** 解説者が選んだ局面に着いたら、再生を止めて問いを出す(advanceから呼ぶ)。出したら真。 */
function askAtSpot(ply: number) {
  if (quiz.value || highlight.value || variation.value) return false;
  const spot = spots.value.find((item) => item.ply === ply);
  if (!spot || !canAskAt(ply) || !kindFits(spot.kind, ply)) return false;
  startQuiz(spot.kind);
  return Boolean(quiz.value);
}
/** 大盤解説の仕事の、次の問いの局面(まだ見ていないところ)。棋譜がまだ届いていなければ、再生して待つ。 */
const nextJobSpot = computed(() => {
  if (!props.job) return null;
  // 出題できるのは見た一番先の手からなので、それより前の局面は選ばない。
  const from = Math.max(revealed.value, seenAtOpen + 1);
  const spot = spots.value.find((item) => item.ply >= from && !wasAsked(item.kind, item.ply));
  if (spot) return spot;
  // まだ選ばれていない局面は、棋譜が届けば選ばれる(終局していなければ、進めれば出会える)。
  return finished.value ? null : { ply: -1, kind: "move" as QuizKind };
});
/** 「次の問いまで進める」。その局面まで進めて止め、問いを出す。まだ棋譜がなければ、再生して着いたところで止まる。 */
function goNextSpot() {
  const spot = nextJobSpot.value;
  if (!spot) return;
  if (spot.ply > 0 && spot.ply <= ready.value) {
    seek(spot.ply);
    startQuiz(spot.kind);
    return;
  }
  if (cursor.value < ready.value) seek(ready.value);
  playing.value = true;
  schedule();
}
/** 的中したとき、視聴者のコメントが沸く(★3はもっと。動きを減らす設定では運営の帯で)。連続当たりの節目は運営の帯。 */
function celebrateQuiz(kind: QuizKind, stars: number, streak: number) {
  if (!commentsOn.value) return;
  const label = kind === "judge" ? "形勢当て" : "次の一手";
  if (streak > 0 && streak % STREAK_BANNER === 0) showBanner(`${label} ${streak}連続的中！`);
  if (reducedMotion) {
    if (!(streak > 0 && streak % STREAK_BANNER === 0)) showBanner(`${label} 的中！`);
    return;
  }
  const texts = stars >= 3
    ? [`${label}的中！！`, "読み切ってる", "解説者より読めてる", "これは見えない", "天才か", "8888"]
    : kind === "judge"
      ? [`${label}的中！`, "形勢判断うまい", "大局観ある", "的中おめ", "8888"]
      : [`${label}的中！！`, "読み筋どおり", "完全に読んでた", "的中おめ", "名人の読み", "8888"];
  launch(texts.map((text, index) => ({ text, tone: "hit", big: index === 0, delay: index * 260, duration: commentMs(index === 0) })));
}

// 見どころ再生(24-3)。形勢が動いた手・長考・決め手・終局を、短く続けて見る。
/** fromは、見どころを始める前に見ていた手数(終わったら・やめたら、そこへ戻る。34章)。 */
type Highlight = { list: ReturnType<typeof highlightPlan>; index: number; caption: string; from: number };
const highlight = shallowRef<Highlight | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | undefined;
/** 見どころの範囲。終局していれば全部、そうでなければ見たところまで(先の結末を見せない)。 */
const highlightRange = computed(() => (finished.value ? ready.value : Math.max(revealed.value, cursor.value)));
const highlightAvailable = computed(() => highlightRange.value >= 10 && !highlight.value);
function startHighlights() {
  const list = highlightPlan(entries.value.slice(0, highlightRange.value), { end: finished.value ? endInfo.value : null });
  if (!list.length) return;
  quiz.value = null;
  endVariation();
  pausePlayback();
  highlight.value = { list, index: -1, caption: "", from: cursor.value };
  stepHighlight(0);
}
function stepHighlight(index: number) {
  const current = highlight.value;
  if (!current) return;
  if (index >= current.list.length) {
    highlight.value = { ...current, index: current.list.length, caption: "見どころは以上です" };
    highlightTimer = setTimeout(stopHighlight, 2200);
    return;
  }
  const item = current.list[index];
  activeCard.value = null;
  cursor.value = Math.max(0, item.ply - 1);
  highlight.value = { ...current, index, caption: item.caption };
  highlightTimer = setTimeout(() => {
    cursor.value = item.ply;
    playSound(item.ply);
    highlightTimer = setTimeout(() => stepHighlight(index + 1), 2600 / speed.value);
  }, 900 / speed.value);
}
/** 見どころを終える。始める前に見ていた手数へ戻す(見どころで見ていた場所を失わない。34章)。 */
function stopHighlight() {
  clearTimeout(highlightTimer);
  highlightTimer = undefined;
  const from = highlight.value?.from;
  highlight.value = null;
  if (from !== undefined && from !== cursor.value) cursor.value = from;
}

// 大盤解説(24-4)。解説者が大盤で、いまの局面からAIの読み筋の手を進めて見せ、終わったら元の局面へ戻す。
type Variation = { sfens: string[]; moves: string[]; index: number; text: string };
const variation = shallowRef<Variation | null>(null);
let variationTimer: ReturnType<typeof setTimeout> | undefined;
const bigBoardAvailable = computed(() => cursor.value > 0 && Boolean(entries.value[cursor.value - 1]?.pv) && !variation.value);
function startBigBoard() {
  const entry = entries.value[cursor.value - 1];
  const base = sfens.value[cursor.value];
  if (!entry?.pv || !base) return;
  const record = createGameRecord(base);
  const list = [base];
  const moves: string[] = [];
  for (const usi of entry.pv.split(" ").filter(Boolean).slice(0, 4)) {
    if (!appendUsiMove(record, usi)) break;
    list.push(record.position.sfen);
    moves.push(usi);
  }
  if (!moves.length) return;
  quiz.value = null;
  stopHighlight();
  pausePlayback();
  variation.value = { sfens: list, moves, index: 0, text: pvTextOf(base, moves.join(" "), entry.move) };
  stepVariation();
}
function stepVariation() {
  const current = variation.value;
  if (!current) return;
  if (current.index >= current.moves.length) {
    variationTimer = setTimeout(endVariation, 2200 / speed.value);
    return;
  }
  variationTimer = setTimeout(() => {
    const now = variation.value;
    if (!now) return;
    try {
      const kind = moveSoundForUsi(now.sfens[now.index], now.moves[now.index]);
      if (kind) sounds.play(kind);
    } catch {
      // 音が鳴らなくても続ける。
    }
    variation.value = { ...now, index: now.index + 1 };
    stepVariation();
  }, 1300 / speed.value);
}
function endVariation() {
  clearTimeout(variationTimer);
  variationTimer = undefined;
  variation.value = null;
}
/** 盤に出す局面(大盤解説の間は、変化の局面)。 */
const boardSfen = computed(() => {
  if (tsume.value) return tsume.value.sfen;
  return variation.value ? variation.value.sfens[variation.value.index] : sfens.value[cursor.value] ?? sfens.value[0];
});
const boardLastMove = computed(() => {
  if (tsume.value) return tsume.value.lastMove;
  if (variation.value) return variation.value.index ? variation.value.moves[variation.value.index - 1] : "";
  return cursor.value > 0 ? entries.value[cursor.value - 1]?.move ?? "" : "";
});

// 投了図から詰将棋(47章)。投了した局面まで見たら、投了した側の受け(読み筋の応手)を1手指した局面で、勝った側の詰みを探す。
// 見つかったときだけ「解いてみる」を出す(見つからない投了図は、何も出さない)。解いた問題は問題集の「あなたの対局」の棚に残せる。
type TsumeRun = { sfen: string; line: string[]; remaining: number; lastMove: string; message: string; status: "play" | "busy" | "solved" | "answer"; saved: boolean };
const tsumeFound = shallowRef<ReturnType<typeof resignTsume>>(null);
const tsume = shallowRef<TsumeRun | null>(null);
let tsumeSearched = false;
let tsumeTimer: ReturnType<typeof setTimeout> | undefined;
const atResignation = computed(() => finished.value && endInfo.value?.reason === "resign" && entries.value.length > 0 && cursor.value >= entries.value.length);
const tsumeOffer = computed(() => Boolean(tsumeFound.value) && atResignation.value && !tsume.value && !quiz.value && !highlight.value && !variation.value);
// 3問に届かずに終局した大盤解説会は、ここで終える(見どころ再生・変化を見ているあいだと、最後の問いの答えを見せているあいだは待つ)。
const hallAtEnd = computed(() => finished.value && entries.value.length > 0 && cursor.value >= entries.value.length && !quiz.value && !highlight.value && !variation.value);
watch(hallAtEnd, (reached) => { if (reached) endHallAtLast(); });
const tsumeDefenseText = computed(() => {
  const found = tsumeFound.value;
  return found ? moveTextOf(found.start, found.defense, entries.value.at(-1)?.move ?? "") : "";
});
const tsumeOfferText = computed(() => (tsumeFound.value
  ? `投了図から${tsumeDefenseText.value}と受けたら${players.value[tsumeFound.value.attacker].name}の${tsumeFound.value.plies}手詰めだよ！ 解いてみる？`
  : ""));
watch(atResignation, (reached) => {
  if (!reached || tsumeSearched) return;
  tsumeSearched = true;
  // 再生の区切りを待ってから探す(詰み探索は画面を止めるので、短い手数から少しずつ。手数ごとに時間の上限)。
  tsumeTimer = setTimeout(() => {
    const last = entries.value.at(-1);
    try {
      tsumeFound.value = resignTsume({ sfen: sfens.value[entries.value.length], pv: String(last?.pv ?? "") });
    } catch {
      tsumeFound.value = null;
    }
  }, 800);
});
function startTsume() {
  const found = tsumeFound.value;
  if (!found) return;
  quiz.value = null;
  stopHighlight();
  endVariation();
  pausePlayback();
  activeCard.value = null;
  tsume.value = {
    sfen: found.sfen, line: [...found.line], remaining: found.plies, lastMove: found.defense, status: "play", saved: false,
    message: `${tsumeDefenseText.value}と受けた局面だよ！ 連続王手で${found.plies}手詰めを決めよう！`,
  };
}
function playTsumeSound(sfen: string, usi: string) {
  try {
    const kind = moveSoundForUsi(sfen, usi);
    if (kind) sounds.play(kind);
  } catch {
    // 音が鳴らなくても続ける。
  }
}
function sfenAfterMove(sfen: string, usi: string) {
  const record = createGameRecord(sfen);
  return appendUsiMove(record, usi) ? record.position.sfen : sfen;
}
function onTsumeMove(usi: string) {
  const current = tsume.value;
  if (!current || current.status !== "play") return;
  tsume.value = { ...current, status: "busy", message: "読んでいます…" };
  // 判定の探索の前に「読んでいます…」を描く。
  setTimeout(() => {
    const verdict = judgeTsumeMove({ sfen: current.sfen, usi, line: current.line, remaining: current.remaining });
    const text = moveTextOf(current.sfen, usi, current.lastMove);
    if (verdict.status === "mated") {
      playTsumeSound(current.sfen, usi);
      tsume.value = { ...current, sfen: sfenAfterMove(current.sfen, usi), lastMove: usi, status: "solved", message: `${text}で詰み！ ${tsumeFound.value?.plies}手詰め、お見事！` };
      return;
    }
    if (verdict.status === "continue") {
      playTsumeSound(current.sfen, usi);
      const middle = sfenAfterMove(current.sfen, usi);
      const next = sfenAfterMove(middle, verdict.reply);
      tsume.value = {
        ...current, sfen: next, line: verdict.line, remaining: verdict.remaining, lastMove: verdict.reply, status: "play",
        message: `${text}に${moveTextOf(middle, verdict.reply, usi)}！ 続けて王手だよ！（残り${verdict.remaining}手）`,
      };
      return;
    }
    const messages: { [status: string]: string } = {
      "not-check": "詰将棋は連続王手だよ！ 王手をかけてみよう！",
      escapes: `${text}だと逃げられちゃうよ！ 別の王手を探そう！`,
      unknown: "その手は読み切れなかったよ！ 別の王手を試してみて！",
      illegal: "その手は指せないよ！",
    };
    tsume.value = { ...current, status: "play", message: messages[verdict.status] ?? "" };
  }, 30);
}
function tsumeShowHint() {
  const current = tsume.value;
  if (!current) return;
  const hint = tsumeHint(current);
  tsume.value = { ...current, message: hint ? `ヒント：${moveTextOf(current.sfen, hint, current.lastMove)}から考えてみよう！` : "今は手が見つからないよ！ 一度やめてやり直してみて！" };
}
/** 答えを見る: いまの局面からの詰み手順を、盤で1手ずつ進めて見せる。 */
function tsumeShowAnswer() {
  const current = tsume.value;
  if (!current) return;
  const line = current.line.length ? current.line : shortestMate(current.sfen, { maxPlies: Math.max(1, current.remaining) }) ?? [];
  if (!line.length) {
    tsume.value = { ...current, message: "答えを読み切れなかったよ…" };
    return;
  }
  const text = pvTextOf(current.sfen, line, current.lastMove, line.length);
  tsume.value = { ...current, status: "answer", message: `答え：${text}` };
  let sfen = current.sfen;
  const step = (index: number) => {
    if (!tsume.value || tsume.value.status !== "answer" || index >= line.length) return;
    tsumeTimer = setTimeout(() => {
      if (!tsume.value || tsume.value.status !== "answer") return;
      playTsumeSound(sfen, line[index]);
      sfen = sfenAfterMove(sfen, line[index]);
      tsume.value = { ...tsume.value, sfen, lastMove: line[index] };
      step(index + 1);
    }, 900);
  };
  step(0);
}
/** 問題集の「あなたの対局」の棚に残す(はじめの局面と、読み筋の答え)。 */
function tsumeSave() {
  const found = tsumeFound.value;
  const current = tsume.value;
  if (!found || !current) return;
  const storage = browserStorage();
  const problem = buildReviewProblem({
    sfen: found.sfen, mateLength: found.plies, line: found.line,
    title: `観戦から（${found.plies}手詰め）`,
    question: `${props.spec.label}の投了図から${tsumeDefenseText.value}と受けた局面だよ！ ${found.plies}手で詰ませよう！`,
    explanation: '観戦した投了図の先の詰みだよ！ プロの読み筋をしっかり見つけたね！',
  });
  if (!problem) return;
  saveReviewProblems(storage, addReviewProblems(loadReviewProblems(storage), [problem]));
  tsume.value = { ...current, saved: true };
  noteToast.value = "問題集の「あなたの対局」に残したよ！";
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { noteToast.value = ""; }, 2600);
}
function endTsume() {
  clearTimeout(tsumeTimer);
  tsume.value = null;
}
/** 戻る操作。中で開いたもの(コメントの出し方のシート・詰将棋)を閉じたら真。 */
function goBack() {
  if (shikishiBookOpen.value) {
    if (!shikishiBookEl.value?.goBack()) shikishiBookOpen.value = false;
    return true;
  }
  if (hallGift.value) {
    closeHallGift();
    return true;
  }
  if (flowSheetOpen.value) {
    flowSheetOpen.value = false;
    return true;
  }
  if (!tsume.value) return false;
  endTsume();
  return true;
}
defineExpose({ goBack });

// 研究ノート(24-5)。いまの局面を残し、やこびノートの「研究ノート」から開く。
const noteToast = ref("");
let noteTimer: ReturnType<typeof setTimeout> | undefined;
function saveNote() {
  const storage = browserStorage();
  const ply = cursor.value;
  const notes = addNote(loadNotes(storage), {
    spec: props.spec, ply, sfen: sfens.value[ply] ?? sfens.value[0], moveText: ply ? `${ply}手目 ${kifuText(ply)}` : "対局開始前",
  });
  saveNotes(storage, notes);
  noteToast.value = "研究ノートに残したよ（やこびノートの「研究ノート」から開ける）";
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { noteToast.value = ""; }, 2600);
}

// ---- 棋譜を作る(本局は、指された手を受け取る)
let stopLive: (() => void) | null = null;
const generator = useRelayGenerator({
  engineFactory: () => props.engineFactory(),
  compact: () => props.compact,
  storage: browserStorage,
});

/**
 * 画面のコマ数を測り、出し方を自分で選んでいなければ、合う出し方にする(50章)。
 * 少ない画面(30コマなど)では、流れる字が1コマで大きく跳んでぶれるので、ゆっくり流すか止めて出す。
 */
let probeTimer: ReturnType<typeof setTimeout> | undefined;
let probeFrame = 0;
function probeFrameRate() {
  if (typeof requestAnimationFrame !== "function" || typeof document === "undefined") return;
  const intervals: number[] = [];
  let last = 0;
  let begin = 0;
  const step = (time: number) => {
    if (document.visibilityState !== "visible") return;
    if (!begin) begin = time;
    else intervals.push(time - last);
    last = time;
    if (time - begin < FRAME_PROBE_MS) {
      probeFrame = requestAnimationFrame(step);
      return;
    }
    const flow = flowForFrameInterval(medianFrameInterval(intervals));
    autoFlow.value = flow;
    if (flow !== "flow" && !chosenFlow.value && commentsOn.value) {
      noteToast.value = `画面の動きがなめらかでないので、コメントを「${COMMENT_FLOWS[flow].label}」にしたよ（「コメ」で変えられる）`;
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => { noteToast.value = ""; }, 4000);
    }
  };
  probeFrame = requestAnimationFrame(step);
}

onMounted(() => {
  if (!chosenFlow.value && !reducedMotion) probeTimer = setTimeout(probeFrameRate, FRAME_PROBE_DELAY_MS);
  const storage = browserStorage();
  saveRelayStore(storage, markRelaySeen(loadRelayStore(storage), props.spec.key));
  emit("seen", props.spec.key);
  if (boardEl.value) {
    resizeObserver = new ResizeObserver(() => { boardWidth.value = boardEl.value?.clientWidth ?? boardWidth.value; });
    resizeObserver.observe(boardEl.value);
    boardWidth.value = boardEl.value.clientWidth;
  }
  rootEl.value?.focus({ preventScroll: true });
  statusText.value = catchingUp.value ? `いまの局面（${props.startAt}手目）まで進めています…` : "中継の準備中…";
  // 対局開始前の札(解説の紹介)と、手数0のコメント(振り駒の反応・解説へのつっこみ)を流してから、1手目へ。
  // つっこみは解説の言葉のあとに遅れて流れるので、そのぶん少し待つ(27章)。途中から開いたときは、いまの手数まで追いかけてから。
  if (catchingUp.value) playing.value = false;
  else {
    spawn(0, "move");
    const lagged = comments.value.some((item) => item.at === 0 && item.lag);
    timer = setTimeout(schedule, lagged ? 3200 : 1500);
  }
  const finish = (end: { winner: Side; reason: string }) => {
    endInfo.value = end;
    finished.value = true;
    feedScript();
    if (catchingUp.value) catchUp();
  };
  // 本局は、指された手をそのまま受け取る(棋譜は作らない)。
  if (props.live) {
    const source = props.live;
    source.entries.forEach((entry) => receive(entry));
    if (source.entries.length && !catchingUp.value) statusText.value = "";
    if (source.end) finish(source.end);
    else {
      stopLive = source.subscribe((entry) => {
        if (!catchingUp.value) statusText.value = "";
        receive(entry);
      }, finish);
    }
    if (catchingUp.value) catchUp();
    return;
  }
  generator.play(props.spec, (entry) => {
    if (!catchingUp.value) statusText.value = "";
    receive(entry);
  }).then((game) => {
    if (!game) return;
    finish(game.end);
  }).catch((error: unknown) => {
    errorText.value = `中継の準備ができませんでした（${error instanceof Error ? error.message : String(error)}）。閉じて、もう一度開いてください。`;
    playing.value = false;
  });
});
onMounted(() => {
  sounds.preload();
  sounds.unlock();
});
onBeforeUnmount(() => {
  sounds.dispose();
  clearTimeout(probeTimer);
  if (probeFrame && typeof cancelAnimationFrame === "function") cancelAnimationFrame(probeFrame);
  clearTimers();
  clearTimeout(bannerTimer);
  clearTimeout(underTimer);
  clearUnderWaits();
  clearTimeout(quizTimer);
  clearTimeout(revealTimer);
  clearTimeout(highlightTimer);
  clearTimeout(variationTimer);
  clearTimeout(noteTimer);
  clearTimeout(tsumeTimer);
  resizeObserver?.disconnect();
  stopLive?.();
  generator.dispose();
});

</script>

<style>
/* 中継の画面。大会の画面の上に重ねる。紺の地にクリームの文字、橙の強調(大会の画面と同じ色)。 */
.shogi-game .relay {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  box-sizing: border-box;
  padding: max(6px, env(safe-area-inset-top)) clamp(8px, 2vw, 16px) max(8px, env(safe-area-inset-bottom));
  color: #fffcf4;
  background: #142231;
  font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Yu Gothic", "Meiryo", sans-serif;
  outline: none;
}
.shogi-game .relay__head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  padding-bottom: 0.35rem;
  border-bottom: 1px solid rgba(255, 252, 244, 0.14);
}
.shogi-game .relay__close {
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0 0.6rem;
  border: 1px solid rgba(255, 252, 244, 0.3);
  border-radius: 0.45rem;
  color: #fffcf4;
  background: transparent;
  font: inherit;
  font-weight: 800;
  cursor: pointer;
}
.shogi-game .relay__title { min-width: 0; }
.shogi-game .relay__event { display: flex; gap: 0.4rem; align-items: center; margin: 0; min-width: 0; font-weight: 900; }
.shogi-game .relay__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .relay__badge { flex: none; padding: 0.05rem 0.4rem; border-radius: 0.3rem; color: #172632; background: #f1a54c; font-size: 0.78em; }
.shogi-game .relay__chips { display: flex; gap: 0.3rem; margin: 0.15rem 0 0; overflow: hidden; white-space: nowrap; }
.shogi-game .relay__chip { flex: none; padding: 0 0.35rem; border-radius: 0.25rem; color: #c9d6e6; background: rgba(255, 252, 244, 0.1); font-size: 0.72rem; font-weight: 700; }
.shogi-game .relay__chip--next { color: #fffcf4; background: #c4604c; }
.shogi-game .relay__chip--rival { color: #fffcf4; background: #8a5ad1; }
.shogi-game .relay__chip--oshi { color: #172632; background: #d8d0ff; }
.shogi-game .relay__chip--mine { color: #172632; background: #f1a54c; }
.shogi-game .relay__audience { display: grid; gap: 0.1rem; margin: 0; color: #c9d6e6; font-size: 0.72rem; text-align: right; font-variant-numeric: tabular-nums; }
.shogi-game .relay__audience b { margin-right: 0.25rem; color: #9fb3c8; font-weight: 700; }
.shogi-game .relay__body {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: 0.4rem;
  min-height: 0;
  padding-top: 0.4rem;
}
.shogi-game .relay__stage { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 0.3rem; min-height: 0; }
.shogi-game .relay__board { position: relative; min-width: 0; min-height: 0; overflow: hidden; }
.shogi-game .relay__board .shogi-match-theme-controls { display: none; }
/* 盤の中の重なり(名札など)を盤の中に閉じ込め、札・心の声・コメントを盤より前に出す。 */
.shogi-game .relay__board > :first-child { isolation: isolate; }
/* 流れるコメント。盤の上を右から左へ(押せない飾り)。 */
/*
  流れるコメントの字は、盤の幅に合わせて大きくする(16章)。画面が大きいほど盤も大きいので、字が小さく見えないようにする。
  --relay-widthは盤の欄の幅(px)。種類ごとの大きさは、この字に対する倍率(em)で持つ。
*/
.shogi-game .relay__danmaku { position: absolute; inset: 0; overflow: hidden; pointer-events: none; font-size: clamp(1rem, calc(var(--relay-width, 400px) * 0.036), 2rem); }
.shogi-game .relay__comment {
  position: absolute;
  left: 100%;
  color: #fff;
  font-size: 1em;
  font-weight: 900;
  /* 行の高さを段の高さ(LANE_HEIGHT_EM)より低くし、上下の段の字が触れないようにする(33章)。 */
  line-height: 1.2;
  white-space: nowrap;
  text-shadow: 0 0 2px #000, 1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000;
  opacity: 0.92;
  animation-name: relay-fly;
  animation-timing-function: linear;
  animation-fill-mode: both;
  /* 字を1枚の絵にして動かす(動くたびに描き直さない)。 */
  will-change: transform;
  backface-visibility: hidden;
}
/* 止めて出すコメント(50章)。動かさず、短いフェードで現れて消える。 */
.shogi-game .relay__comment--still {
  animation-name: relay-still;
  animation-timing-function: ease;
  will-change: opacity;
}
@keyframes relay-still {
  0% { opacity: 0; }
  8% { opacity: 0.95; }
  88% { opacity: 0.95; }
  100% { opacity: 0; }
}
.shogi-game .relay__comment--red { color: #ff9c8c; }
.shogi-game .relay__comment--gold { color: #ffd27a; font-size: 1.12em; }
.shogi-game .relay__comment--pink { color: #ffc4e6; }
/* AI勢は青、初心者と答える人は緑(書き手の種類。12章)。盛り上がりは大きな字。 */
.shogi-game .relay__comment--blue { color: #9fd0ff; }
.shogi-game .relay__comment--green { color: #b4ecb0; }
/* 駒割り勢はオレンジ、海外のファンは薄紫(12-5)。 */
.shogi-game .relay__comment--orange { color: #ffb36b; }
.shogi-game .relay__comment--lavender { color: #d9c8ff; }
.shogi-game .relay__comment--white { color: #fff; }
.shogi-game .relay__comment--big { font-size: 1.4em; }
/* 下に止まる大きなコメント(下コメ。25章)。先手の名札の上、盤の下の端に5秒。縁取りの金色の大きな字。 */
.shogi-game .relay__under {
  position: absolute;
  bottom: 14%;
  left: 50%;
  z-index: 4;
  max-width: 94%;
  margin: 0;
  overflow: hidden;
  color: #ffd27a;
  font-size: clamp(1.2rem, calc(var(--relay-width, 400px) * 0.06), 2.6rem);
  font-weight: 900;
  line-height: 1.2;
  text-align: center;
  text-overflow: ellipsis;
  text-shadow: 0 0 3px #000, 0 2px 4px #000, 0 0 10px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}
/* 長い下コメ(15字から)は字を小さくし、スマホの幅でも切らない(49章)。 */
.shogi-game .relay__under--long { font-size: clamp(0.95rem, calc(var(--relay-width, 400px) * 0.042), 2rem); }
/* 下コメの色(49章)。赤・白と、ゲーミングな虹色(色が流れる。動きを減らす設定では止める)。 */
.shogi-game .relay__under--red { color: #ff8a7a; }
.shogi-game .relay__under--white { color: #fff; }
.shogi-game .relay__under--rainbow {
  color: transparent;
  background: linear-gradient(90deg, #ff5a5a, #ffb347, #fff36b, #6bff8a, #5ad8ff, #8a7bff, #ff6bd8, #ff5a5a);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  text-shadow: none;
  filter: drop-shadow(0 0 2px #000) drop-shadow(0 2px 3px #000);
  animation: relay-rainbow 1.2s linear infinite;
}
@keyframes relay-rainbow { to { background-position: -200% 0; } }
/* 運営のコメント(上に止まる帯)。後手の名札と時計の下、心の声より上。 */
.shogi-game .relay__banner {
  position: absolute;
  top: 13%;
  left: 50%;
  z-index: 4;
  max-width: 92%;
  margin: 0;
  padding: 0.15rem 0.6rem;
  overflow: hidden;
  border: 1px solid rgba(241, 165, 76, 0.8);
  border-radius: 0.3rem;
  color: #ffd27a;
  background: rgba(20, 34, 49, 0.88);
  font-size: clamp(0.85rem, calc(var(--relay-width, 400px) * 0.024), 1.3rem);
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}
@keyframes relay-fly {
  from { transform: translateX(0); }
  to { transform: translateX(calc(-1 * var(--relay-width, 400px) - 100%)); }
}
/* 心の声。上が後手、下が先手の名札の近く(名札と時計は隠さない)。 */
.shogi-game .relay__thought {
  position: absolute;
  left: 50%;
  z-index: 3;
  display: flex;
  gap: 0.4rem;
  align-items: center;
  max-width: min(92%, 26rem);
  margin: 0;
  padding: 0.3rem 0.6rem 0.3rem 0.35rem;
  border: 2px solid rgba(23, 38, 50, 0.85);
  border-radius: 1.2rem;
  color: #172632;
  background: rgba(255, 252, 244, 0.95);
  box-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
  transform: translateX(-50%);
  animation: relay-pop 0.25s ease-out both;
  pointer-events: none;
}
.shogi-game .relay__thought--white { top: 20%; }
.shogi-game .relay__thought--black { bottom: 20%; }
.shogi-game .relay__thought-face {
  display: grid;
  flex: none;
  place-items: center;
  width: 2rem;
  height: 2rem;
  overflow: hidden;
  border-radius: 50%;
  background: #2c4359;
}
.shogi-game .relay__thought-face img { width: 100%; margin-top: 30%; image-rendering: pixelated; }
.shogi-game .relay__thought-face i { color: #fffcf4; font-style: normal; font-weight: 900; }
.shogi-game .relay__thought-text { display: grid; font-size: clamp(0.9rem, calc(var(--relay-width, 400px) * 0.025), 1.3rem); font-weight: 800; line-height: 1.3; }
.shogi-game .relay__thought-text small { color: #5b6f82; font-size: 0.75em; font-weight: 700; }
@keyframes relay-pop {
  from { opacity: 0; transform: translate(-50%, 6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}
.shogi-game .relay__card,
.shogi-game .relay__opening {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 4;
  display: grid;
  gap: 0.2rem;
  justify-items: center;
  min-width: min(80%, 16rem);
  margin: 0;
  padding: 0.7rem 1rem;
  border: 2px solid #f1a54c;
  border-radius: 0.6rem;
  color: #fffcf4;
  background: rgba(20, 34, 49, 0.94);
  box-shadow: 0 6px 0 rgba(0, 0, 0, 0.35);
  font: inherit;
  text-align: center;
  transform: translate(-50%, -50%);
}
.shogi-game .relay__card { cursor: pointer; }
.shogi-game .relay__card strong,
.shogi-game .relay__opening strong { font-size: 1.15rem; }
.shogi-game .relay__card--gold { border-color: #e6c15c; background: rgba(60, 44, 10, 0.94); }
.shogi-game .relay__card--red { border-color: #c4604c; }
.shogi-game .relay__card--blue { border-color: #6fa1d6; }
.shogi-game .relay__card-meals { color: #f7ead5; font-size: 0.85rem; line-height: 1.5; }
.shogi-game .relay__waiting {
  position: absolute;
  right: 0.4rem;
  bottom: 0.4rem;
  margin: 0;
  padding: 0.15rem 0.5rem;
  border-radius: 0.3rem;
  background: rgba(20, 34, 49, 0.85);
  font-size: 0.8rem;
  font-weight: 800;
}
.shogi-game .relay__ticker {
  position: absolute;
  left: 0.4rem;
  right: 0.4rem;
  bottom: 0.3rem;
  margin: 0;
  overflow: hidden;
  color: #fff;
  font-size: clamp(1rem, calc(var(--relay-width, 400px) * 0.03), 1.6rem);
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 1px 1px 0 #000;
}
/* 勝率バー(15章)。先手は青・後手は赤。名前の札をバーと同じ色にする。 */
.shogi-game .relay { --relay-black: #3d78b8; --relay-white: #c8433a; }
.shogi-game .relay__rate { display: grid; gap: 0.2rem; min-width: 0; font-variant-numeric: tabular-nums; }
.shogi-game .relay__rate-names { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 0.4rem; align-items: center; margin: 0; }
.shogi-game .relay__rate-name {
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
  min-width: 0;
  padding: 0.1rem 0.45rem;
  border-radius: 0.3rem;
  color: #fff;
  font-size: 0.85rem;
  font-weight: 800;
  line-height: 1.4;
}
.shogi-game .relay__rate-name--black { justify-self: start; background: var(--relay-black); }
.shogi-game .relay__rate-name--white { justify-self: end; background: var(--relay-white); }
.shogi-game .relay__rate-name i { font-style: normal; }
.shogi-game .relay__rate-name b { font-size: 1rem; font-weight: 900; }
.shogi-game .relay__rate-who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .relay__rate-verdict { color: #e2e8ef; font-size: 0.85rem; font-weight: 900; white-space: nowrap; }
.shogi-game .relay__rate-verdict--black { color: #9fd0ff; }
.shogi-game .relay__rate-verdict--white { color: #ffa79a; }
.shogi-game .relay__rate-bar { position: relative; height: 0.7rem; overflow: hidden; border-radius: 999px; background: var(--relay-white); }
.shogi-game .relay__rate-bar span { display: block; height: 100%; background: var(--relay-black); transition: width 0.3s ease; }
/* 五分の目印(真ん中の線)。 */
.shogi-game .relay__rate-bar::after { content: ""; position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; background: rgba(255, 252, 244, 0.85); transform: translateX(-50%); }
.shogi-game .relay__side {
  display: grid;
  grid-template-rows: auto var(--relay-panel, 8.6rem) auto auto auto;
  gap: 0.3rem;
  min-width: 0;
  min-height: 0;
}
.shogi-game .relay__tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.3rem; }
.shogi-game .relay__tabs button,
.shogi-game .relay__controls button {
  min-height: 40px;
  border: 1px solid rgba(255, 252, 244, 0.25);
  border-radius: 0.4rem;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.06);
  font: inherit;
  font-weight: 800;
  cursor: pointer;
}
.shogi-game .relay__tabs button[aria-selected="true"] { border-color: #f1a54c; color: #172632; background: #f1a54c; }
.shogi-game .relay__panel { min-height: 0; overflow: hidden; border-radius: 0.45rem; background: rgba(255, 252, 244, 0.05); }
/* 解説の欄(16章)。言葉は下から積み、欄の中だけスクロールする。字は画面の幅に合わせて少し大きくする。 */
.shogi-game .relay__talk { position: relative; display: grid; grid-template-rows: minmax(0, 1fr) auto; height: 100%; box-sizing: border-box; padding: 0.35rem 0.5rem; overflow: hidden; }
.shogi-game .relay__talk-scroll { display: flex; flex-direction: column; gap: 0.3rem; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.shogi-game .relay__talk-scroll > :first-child { margin-top: auto; }
.shogi-game .relay__talk-latest {
  position: absolute;
  right: 0.6rem;
  bottom: 2.2rem;
  min-height: 44px;
  padding: 0 0.8rem;
  border: 1px solid #f1a54c;
  border-radius: 999px;
  color: #172632;
  background: #f1a54c;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 800;
  box-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  cursor: pointer;
}
.shogi-game .relay__line { margin: 0; font-size: clamp(0.95rem, 0.75rem + 0.5vw, 1.25rem); line-height: 1.5; }
.shogi-game .relay__line b { margin-right: 0.35rem; padding: 0 0.3rem; border-radius: 0.25rem; font-size: 0.8em; }
.shogi-game .relay__line--commentator b { color: #172632; background: #e6c15c; }
.shogi-game .relay__line--host b { color: #172632; background: #ffc4e6; }
.shogi-game .relay__line--reader b { color: #172632; background: #c9d6e6; }
.shogi-game .relay__reading { margin: 0.1rem 0 0; padding-top: 0.25rem; border-top: 1px dashed rgba(255, 252, 244, 0.2); color: #c9d6e6; font-size: clamp(0.85rem, 0.7rem + 0.35vw, 1.1rem); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .relay__reading b { margin-right: 0.35rem; color: #9fd0ff; }
.shogi-game .relay__graph { display: grid; grid-template-rows: auto minmax(0, 1fr) auto minmax(0, 1fr); gap: 0.1rem; height: 100%; box-sizing: border-box; padding: 0.3rem 0.5rem; }
.shogi-game .relay__graph-title { display: flex; justify-content: space-between; gap: 0.4rem; margin: 0; font-size: 0.72rem; }
.shogi-game .relay__graph-title span { color: #9fb3c8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .relay__graph svg { width: 100%; height: 100%; min-height: 0; border-radius: 0.25rem; background: rgba(200, 67, 58, 0.22); cursor: pointer; }
.shogi-game .relay__graph-up { fill: rgba(61, 120, 184, 0.38); }
.shogi-game .relay__graph-mid { stroke: rgba(255, 252, 244, 0.45); stroke-width: 0.4; stroke-dasharray: 2 2; vector-effect: non-scaling-stroke; }
.shogi-game .relay__graph-line { fill: none; stroke: #fffcf4; stroke-width: 1.4; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.shogi-game .relay__graph-dot { fill: #f1a54c; }
.shogi-game .relay__graph-cursor { stroke: #e6c15c; stroke-width: 1.2; vector-effect: non-scaling-stroke; }
.shogi-game .relay__bar--black { fill: #6fa1d6; }
.shogi-game .relay__bar--white { fill: #e0745e; }
.shogi-game .relay__kifu { height: 100%; margin: 0; padding: 0.2rem; overflow-y: auto; list-style: none; overscroll-behavior: contain; }
.shogi-game .relay__kifu button {
  display: grid;
  grid-template-columns: 2.4em minmax(0, 1fr) auto;
  gap: 0.4rem;
  width: 100%;
  min-height: 44px;
  padding: 0 0.4rem;
  border: 0;
  border-radius: 0.3rem;
  color: #fffcf4;
  background: transparent;
  font: inherit;
  font-size: 0.86rem;
  text-align: left;
  cursor: pointer;
}
.shogi-game .relay__kifu button[aria-current="step"] { color: #172632; background: #f1a54c; font-weight: 900; }
.shogi-game .relay__kifu-no,
.shogi-game .relay__kifu-time { color: inherit; opacity: 0.75; font-variant-numeric: tabular-nums; }
.shogi-game .relay__move { display: flex; gap: 0.5rem; align-items: baseline; justify-content: center; margin: 0; min-height: 1.5em; font-size: 0.95rem; white-space: nowrap; overflow: hidden; }
.shogi-game .relay__move small { color: #9fb3c8; font-size: 0.78rem; }
.shogi-game .relay__controls { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) repeat(2, minmax(0, 1.1fr)); gap: 0.25rem; }
.shogi-game .relay__controls button { min-height: 44px; padding: 0; }
.shogi-game .relay__controls button:disabled { opacity: 0.4; cursor: default; }
.shogi-game .relay__play { color: #172632 !important; background: #f1a54c !important; border-color: #f1a54c !important; font-size: 1.05rem; }
.shogi-game .relay__toggle { font-size: 0.82rem; }
.shogi-game .relay__controls .relay__comment-mode { display: grid; place-content: center; gap: 0; line-height: 1.1; }
.shogi-game .relay__comment-mode small { font-size: 0.62rem; font-weight: 800; opacity: 0.85; }
/* コメントの出し方のシート(50章)。中継の画面の上に重ね、選ぶと閉じる。 */
.shogi-game .relay__flow-sheet { position: absolute; inset: 0; z-index: 20; display: grid; place-items: center; padding: 1rem; background: rgba(8, 14, 20, 0.55); }
.shogi-game .relay__flow-panel { display: grid; gap: 0.4rem; width: min(22rem, 100%); padding: 0.9rem; border: 1px solid rgba(241, 165, 76, 0.6); border-radius: 0.7rem; color: #fffcf4; background: #1d2b38; box-shadow: 0 0.6rem 1.6rem rgba(0, 0, 0, 0.45); }
.shogi-game .relay__flow-panel h3 { margin: 0 0 0.2rem; font-size: 1rem; }
.shogi-game .relay__flow-panel button {
  display: grid; gap: 0.1rem; min-height: 48px; margin: 0; padding: 0.45rem 0.7rem; border: 1px solid rgba(255, 252, 244, 0.25); border-radius: 0.5rem;
  color: #fffcf4; background: rgba(255, 252, 244, 0.06); font: inherit; text-align: left; cursor: pointer;
}
.shogi-game .relay__flow-panel button[aria-pressed="true"] { border-color: #f1a54c; background: rgba(241, 165, 76, 0.18); }
.shogi-game .relay__flow-panel button:focus-visible { outline: 2px solid #f1a54c; outline-offset: 2px; }
.shogi-game .relay__flow-panel b { font-size: 0.95rem; }
.shogi-game .relay__flow-panel small { color: #c8d3de; font-size: 0.78rem; }
/* 見る手数のつまみ。指で動かすので、高さを44px取る(34章。UI 7-4)。 */
.shogi-game .relay__seek { width: 100%; min-height: 44px; margin: 0; accent-color: #f1a54c; }
/* 中継の楽しみ(24章)。次の一手・見どころ・大盤・研究ノートのボタンと、盤の下の端の札。 */
/* 当てもの(次の一手・形勢当て)を足して6つ。自分の対局は当てものを出さないので4つ。数に合わせて等分する(52章)。 */
.shogi-game .relay__extras { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 0.25rem; }
.shogi-game .relay__extras button {
  display: grid; place-items: center; min-height: 44px; padding: 0 0.2rem; border: 1px solid rgba(241, 165, 76, 0.5); border-radius: 0.4rem;
  color: #fffcf4; background: rgba(241, 165, 76, 0.1); font: inherit; font-size: 0.82rem; font-weight: 800; line-height: 1.1; cursor: pointer;
}
.shogi-game .relay__extras button small { color: #f1a54c; font-size: 0.72rem; font-variant-numeric: tabular-nums; }
.shogi-game .relay__extras button:disabled { opacity: 0.4; cursor: default; }
.shogi-game .relay__extras button[aria-pressed="true"] { border-color: #f1a54c; color: #172632; background: #f1a54c; }
/* 札は欄の切り替えと解説の欄(1〜2段目)に重ねる。そのため、その2つの段を決めておく(ほかの段は順に並ぶ)。 */
.shogi-game .relay__tabs { grid-row: 1; grid-column: 1; }
.shogi-game .relay__panel { grid-row: 2; grid-column: 1; }
.shogi-game .relay__fun {
  position: relative; z-index: 2; grid-row: 1 / 3; grid-column: 1; align-self: start; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.35rem;
  box-sizing: border-box; max-height: 100%; margin: 0; padding: 0.45rem 0.55rem; overflow-y: auto;
  border: 2px solid #f1a54c; border-radius: 0.5rem; color: #fffcf4; background: #142231; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45); font-weight: 800;
}
.shogi-game .relay__fun--bigboard { border-color: #9fd0ff; }
.shogi-game .relay__fun--tsume { border-color: #86d4a9; }
.shogi-game .relay__fun--tsume .relay__fun-head b { color: #86d4a9; }
.shogi-game .relay__fun-go { color: #172632; background: #86d4a9; border-color: #86d4a9; font-weight: 900; }
.shogi-game .relay__tsume-actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 0.3rem; }
.shogi-game .relay__tsume-actions:empty { display: none; }
.shogi-game .relay__tsume-actions button { flex: 1 1 6rem; min-height: 44px; padding: 0 0.4rem; border: 2px solid rgba(255, 252, 244, 0.35); border-radius: 0.4rem; color: #fffcf4; background: rgba(255, 252, 244, 0.08); font: inherit; font-weight: 900; cursor: pointer; }
.shogi-game .relay__tsume-actions button:disabled { opacity: 0.5; cursor: default; }
.shogi-game .relay__fun-head { display: grid; gap: 0.1rem; margin: 0; font-size: 0.86rem; line-height: 1.35; }
.shogi-game .relay__fun-head b { color: #f1a54c; font-size: 0.8rem; }
.shogi-game .relay__fun--bigboard .relay__fun-head b { color: #9fd0ff; }
.shogi-game .relay__fun-text { grid-column: 1 / -1; margin: 0; font-size: 0.9rem; }
.shogi-game .relay__fun-text--hit { color: #ffd27a; font-size: 1.05rem; }
.shogi-game .relay__fun-text--miss { color: #c9d6e6; }
.shogi-game .relay__fun-close { grid-row: 1; grid-column: 2; align-self: start; min-height: 44px; padding: 0 0.8rem; border: 1px solid rgba(255, 252, 244, 0.3); border-radius: 0.35rem; color: #fffcf4; background: transparent; font: inherit; font-size: 0.8rem; cursor: pointer; }
.shogi-game .relay__job-actions { grid-row: 1; grid-column: 2; display: flex; gap: 0.3rem; align-self: start; }
.shogi-game .relay__job-actions .relay__fun-close { grid-row: auto; grid-column: auto; }
.shogi-game .relay__quiz-choices { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.3rem; }
.shogi-game .relay__stars { margin-left: 0.4rem; color: #ffd27a; font-style: normal; letter-spacing: 0.05em; }
.shogi-game .relay__quiz-reason { color: #fffcf4; font-size: 0.86rem; font-weight: 700; line-height: 1.45; }
.shogi-game .relay__quiz-lock { margin: 0; color: rgba(255, 252, 244, 0.75); font-size: 0.76rem; font-weight: 700; text-align: center; }
/* 形勢当ての問いのあいだの勝率バーは、斜めの縞で「まだ分からない」を見せる(数字は「？」)。 */
.shogi-game .relay__rate-bar--hidden span { background: repeating-linear-gradient(45deg, #5a6b7c 0 6px, #46576a 6px 12px); }
.shogi-game .relay__rate-bar--hidden { background: repeating-linear-gradient(45deg, #5a6b7c 0 6px, #46576a 6px 12px); }
@media (prefers-reduced-motion: reduce) {
  .shogi-game .relay__rate-bar span { transition: none; }
}
.shogi-game .relay__quiz-choices button { min-height: 44px; padding: 0 0.2rem; border: 2px solid rgba(255, 252, 244, 0.35); border-radius: 0.4rem; color: #fffcf4; background: rgba(255, 252, 244, 0.08); font: inherit; font-weight: 900; cursor: pointer; }
.shogi-game .relay__toast { position: absolute; left: 50%; top: 0.5rem; z-index: 7; margin: 0; padding: 0.3rem 0.7rem; border-radius: 999px; color: #172632; background: #f1a54c; font-size: 0.8rem; font-weight: 900; width: max-content; max-width: 90%; text-align: center; transform: translateX(-50%); }
.shogi-game .relay__comment--hit { color: #ffd27a; text-shadow: 0 0 6px rgba(241, 165, 76, 0.9), 0 1px 2px #000; }
.shogi-game .relay__error { position: absolute; left: 1rem; right: 1rem; bottom: 1rem; margin: 0; padding: 0.6rem; border-radius: 0.4rem; color: #fffcf4; background: #8a2f26; }
/* 背の低い画面は、欄を低くする。 */
@media (max-height: 700px) {
  .shogi-game .relay { --relay-panel: 6rem; }
  .shogi-game .relay__close-text { display: none; }
  .shogi-game .relay__chips { display: none; }
}
/* 幅の狭いスマホでは、名前の長い棋士の「天鷺善彦やや有利」が勝率の札にくっつくので、字と余白を詰める。 */
@media (max-width: 380px) {
  .shogi-game .relay__rate-name { padding-inline: 0.3rem; gap: 0.2rem; }
  .shogi-game .relay__rate-verdict { font-size: 0.76rem; }
}
/*
 * 大盤解説会の帯がある札は、背の低い画面(スマホの横・小さなスマホ)では、問いとボタンの行をまとめ、いまの手の行まで重ねて全部見せる。
 * 高さは、重ねる段の高さに合わせる(札の中身で段が伸びると、盤が縮んで動くため)。
 */
@media (max-height: 700px) {
  .shogi-game .relay__fun--hall { grid-row: 1 / 4; align-content: space-between; gap: 0.15rem 0.35rem; height: 0; min-height: 100%; padding: 0.2rem 0.45rem; }
  .shogi-game .relay__fun--hall .relay__fun-head { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 0 0.6rem; line-height: 1.25; }
  .shogi-game .relay__fun--hall .relay__quiz-choices,
  .shogi-game .relay__fun--hall .relay__fun-text { grid-row: 2; grid-column: 1; align-self: center; }
  .shogi-game .relay__fun--hall .relay__job-actions,
  .shogi-game .relay__fun--hall > .relay__fun-close { grid-row: 2; grid-column: 2; }
  .shogi-game .relay__fun--hall .hall-band { gap: 0.1rem; }
  .shogi-game .relay__fun--hall .hall-band__seat { padding-block: 0; line-height: 1.2; }
  .shogi-game .relay__fun--hall .hall-band__note { min-height: 1.2em; font-size: 0.76rem; line-height: 1.2; }
}
/*
 * 背の低い縦の画面(アドレスバーのあるスマホのブラウザなど): 欄と操作が先に場所を取り、残りの盤が帯のように潰れていた。
 * 盤の大きさを先に決め、入りきらない分は縦に送る(docs/design/player-world-note-design.mdの8-8)。
 */
@media (orientation: portrait) and (max-height: 760px) {
  .shogi-game .relay__body { grid-template-rows: max-content max-content; align-content: space-between; overflow-y: auto; overscroll-behavior: contain; }
  .shogi-game .relay__stage { grid-template-rows: auto clamp(15rem, calc(100dvh - 26rem), 24rem); }
}
/*
 * 横長の画面: 左に勝率と盤、右の列に欄・操作。スマホの横向き(844×390など)も、縦に積むと欄が高さを取って盤が消えるので、
 * 幅が狭くても横長なら2列にする(UD 7-5の「並びを変える」)。
 */
@media (min-width: 900px) and (min-aspect-ratio: 1/1), (orientation: landscape) and (max-height: 600px) {
  .shogi-game .relay__body { grid-template-rows: minmax(0, 1fr); grid-template-columns: minmax(0, 1fr) minmax(19rem, 26rem); gap: 1rem; }
  .shogi-game .relay__side { grid-template-rows: auto minmax(0, 1fr) auto auto auto; }
}
@media (prefers-reduced-motion: reduce) {
  .shogi-game .relay__thought { animation: none; }
  .shogi-game .relay__rate-bar span { transition: none; }
  .shogi-game .relay__under--rainbow { animation: none; }
  .shogi-game .relay__comment--still { animation-name: none; }
}
</style>
