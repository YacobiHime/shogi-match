<template>
  <div>
    <div class="frame" :style="main.frame.style" @click="clickFrame()">
      <!-- 後手の駒台 -->
      <div class="hand" :class="flip ? 'front' : 'back'" :style="main.whiteHandStyle">
        <div
          class="hand-background"
          :class="{ 'drop-shadows': dropShadows }"
          :style="whiteHand.backgroundStyle"
        >
          <img v-if="whiteHand.textureImagePath" class="full" :src="whiteHand.textureImagePath" />
        </div>
        <div
          v-for="pointer in whiteHand.pointers"
          :key="pointer.id"
          :style="pointer.backgroundStyle"
        ></div>
        <div
          v-for="piece in whiteHand.pieces"
          :key="handPieceKey(Color.WHITE, piece.id)"
          :class="{ 'hand-piece--arrived': isArrivedHandPiece(Color.WHITE, piece.id) }"
          :style="piece.style"
        >
          <img class="piece-image" :src="piece.imagePath" />
        </div>
        <div v-for="number in whiteHand.numbers" :key="number.id" :style="number.style">
          {{ number.character }}
        </div>
      </div>

      <!-- 盤面 -->
      <div class="board" :style="main.boardStyle">
        <div v-if="board.background.textureImagePath" :style="board.background.style">
          <img class="full" :src="board.background.textureImagePath" />
        </div>
        <div
          class="board-background"
          :class="{ 'drop-shadows': dropShadows }"
          :style="board.background.style"
        >
          <BoardGrid class="full" :color="boardGridColor || board.background.gridColor" />
        </div>
        <div v-for="square in board.squares" :key="square.id" :style="square.backgroundStyle"></div>
        <div
          v-for="mark in squareMarkViews"
          :key="'square-mark-' + mark.id"
          class="square-mark"
          :class="'square-mark--' + mark.tone"
          :style="mark.style"
        ></div>
        <div
          v-for="mark in attackMarkViews"
          :key="'attack-tint-' + mark.id"
          class="attack-tint"
          :class="mark.tintClass"
          :style="mark.style"
        ></div>
        <!-- 教室の「囲いを組もう」で、駒を置く目的のマスに薄く見せる完成形の駒。 -->
        <div
          v-for="ghost in ghostPieceViews"
          :key="'ghost-' + ghost.id"
          class="ghost-piece"
          :style="ghost.style"
          aria-hidden="true"
        >
          <img class="piece-image" :src="ghost.imagePath" />
        </div>
        <div
          v-for="piece in board.pieces"
          :key="piece.id"
          :class="piece.landed ? ['piece--landed', `piece--land-${piece.landKind ?? 'move'}`] : []"
          :style="piece.style"
        >
          <img class="piece-image" :src="piece.imagePath" />
        </div>
        <div
          v-for="mark in attackMarkViews"
          :key="'attack-count-' + mark.id"
          class="attack-counts"
          :style="mark.countStyle"
          aria-hidden="true"
        >
          <span v-if="mark.white" class="attack-count attack-count--white">{{ mark.white }}</span>
          <span v-if="mark.black" class="attack-count attack-count--black">{{ mark.black }}</span>
        </div>
        <div v-for="label in board.labels" :key="label.id" :style="label.style">
          {{ label.character }}
        </div>
        <div
          v-for="square in board.squares"
          :key="'selection-' + square.id"
          :class="square.selectionClass"
          :style="square.selectionStyle"
        ></div>
        <!-- 駒得の数字。取った駒の値段を、取ったマスの上に浮かべて消す(教室・学習対局)。成りの分は小さく、取った数字の下に出す。 -->
        <div
          v-for="label in floatLabelViews"
          :key="'float-' + label.id"
          class="float-label"
          :class="[`float-label--${label.tone}`, { 'float-label--big': label.big, 'float-label--sub': label.sub, 'float-label--pin': label.pin }]"
          :style="label.style"
          aria-hidden="true"
        ><span>{{ label.text }}</span></div>
        <!-- 教室の盤の上のひとこと。見るマスのそばに、しっぽ付きの札を1つだけ出す(tutorial-callout.mjs)。 -->
        <div
          v-if="calloutView"
          :key="calloutView.key"
          class="board-callout"
          :class="[`board-callout--${calloutView.side}`, calloutView.tone ? `board-callout--${calloutView.tone}` : '']"
          :style="calloutView.style"
          aria-hidden="true"
        >{{ calloutView.text }}</div>
        <div
          v-if="calloutView?.lineStyle"
          :key="calloutView.key + ':line'"
          class="board-callout-line"
          :class="calloutView.tone ? `board-callout-line--${calloutView.tone}` : ''"
          :style="calloutView.lineStyle"
          aria-hidden="true"
        ></div>
        <!-- 利きメガネ: 駒を選んだとき、動かすと取られて損をする行き先を赤い輪で示す。 -->
        <div
          v-for="risk in riskSquareViews"
          :key="'risk-' + risk.id"
          class="risk-ring"
          :style="risk.style"
          aria-hidden="true"
        ></div>
        <!-- 技の演出(docs/design/move-waza-design.mdの4-2)。指した駒のマスに広がる光の輪と、ねらった駒のマスの赤い輪。 -->
        <template v-if="wazaGlowView">
          <div
            v-if="wazaGlowView.burst"
            :key="'waza-burst-' + wazaGlowView.id"
            class="waza-burst"
            :class="[`waza-burst--${wazaGlowView.tier}`, { 'waza-burst--theirs': !wazaGlowView.mine }]"
            :style="wazaGlowView.burst"
            aria-hidden="true"
            data-waza-burst
          ></div>
          <!-- 囲い・戦法の形を作る駒(★3から。玉に近い順に0.06秒ずつ。docs/design/formation-detect-design.mdの6-2)と、★5の盤の縁の光。 -->
          <div
            v-for="piece in wazaGlowView.pieces"
            :key="'waza-piece-' + wazaGlowView.id + '-' + piece.id"
            class="waza-piece"
            :class="`waza-piece--${wazaGlowView.look}`"
            :style="piece.style"
            aria-hidden="true"
            data-waza-piece
          ></div>
          <div
            v-if="wazaGlowView.edge"
            :key="'waza-edge-' + wazaGlowView.id"
            class="waza-edge"
            :style="wazaGlowView.edge"
            aria-hidden="true"
            data-waza-edge
          ></div>
          <div
            v-for="target in wazaGlowView.targets"
            :key="'waza-target-' + wazaGlowView.id + '-' + target.id"
            class="waza-target"
            :style="target.style"
            aria-hidden="true"
            data-waza-target
          ></div>
        </template>
        <!--
          決め手の演出(docs/design/jantama-reference-design.mdの10章)。詰ませた一手に、選んだ演出を9×9の升の上だけで流す。
          押せない(盤の操作を止めない)。黄色の面は使わず、金の光にも暗い縁を重ねる。
        -->
        <div
          v-if="finishFxView"
          :key="'finish-fx-' + finishFxView.id"
          class="finish-fx"
          :class="[`finish-fx--${finishFxView.kind}`, `finish-fx--${finishFxView.tier}`]"
          :style="finishFxView.style"
          aria-hidden="true"
          :data-finish-fx="finishFxView.kind"
        >
          <i class="finish-fx__flash"></i>
          <svg v-if="finishFxView.kind === 'sumi'" class="finish-fx__stroke" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M4 64 C 22 52, 40 48, 58 46 S 86 38, 97 30" pathLength="100" />
          </svg>
          <b v-if="finishFxView.kind === 'sumi'" class="finish-fx__kanji">詰</b>
          <svg v-if="finishFxView.kind === 'kaminari'" class="finish-fx__bolt" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline :points="finishFxView.bolt" />
          </svg>
          <i v-if="finishFxView.kind === 'kin' || finishFxView.kind === 'kaminari'" class="finish-fx__ring"></i>
          <i v-if="finishFxView.kind === 'kin'" class="finish-fx__rays"></i>
          <i
            v-for="bit in finishFxView.bits"
            :key="bit.id"
            class="finish-fx__bit"
            :style="bit.style"
          ></i>
        </div>
      </div>

      <!-- 先手の駒台 -->
      <div class="hand" :class="flip ? 'back' : 'front'" :style="main.blackHandStyle">
        <div
          class="hand-background"
          :class="{ 'drop-shadows': dropShadows }"
          :style="blackHand.backgroundStyle"
        >
          <img v-if="blackHand.textureImagePath" class="full" :src="blackHand.textureImagePath" />
        </div>
        <div
          v-for="pointer in blackHand.pointers"
          :key="pointer.id"
          :style="pointer.backgroundStyle"
        ></div>
        <div
          v-for="piece in blackHand.pieces"
          :key="handPieceKey(Color.BLACK, piece.id)"
          :class="{ 'hand-piece--arrived': isArrivedHandPiece(Color.BLACK, piece.id) }"
          :style="piece.style"
        >
          <img class="piece-image" :src="piece.imagePath" />
        </div>
        <div v-for="number in blackHand.numbers" :key="number.id" :style="number.style">
          {{ number.character }}
        </div>
      </div>

      <svg
        v-for="arrow in arrows"
        :key="arrow.id"
        class="arrows"
        :style="arrow.style"
        aria-hidden="true"
      >
        <line
          :x1="arrow.start.x"
          :y1="arrow.start.y"
          :x2="arrow.shaftEnd.x"
          :y2="arrow.shaftEnd.y"
          :stroke-width="arrow.shaftWidth"
          :stroke="arrow.color"
          :stroke-dasharray="arrow.dash"
          class="arrow-shaft"
          :class="{ 'arrow-shaft--dotted': arrow.dash }"
        />
        <polygon :points="arrow.headPoints" :fill="arrow.color" class="arrow-head" />
      </svg>
      <div
        v-for="arrow in arrows"
        v-show="arrow.labelText"
        :key="'label-' + arrow.id"
        class="arrow-label"
        :style="arrow.labelStyle"
      >
        {{ arrow.labelText }}
      </div>

      <!-- 操作用レイヤー -->
      <div ref="boardOpEl" class="board operation" :style="main.boardStyle">
        <div
          v-for="square in board.squares"
          :key="square.id"
          :style="square.style"
          @click.stop.prevent="clickSquare(square.file, square.rank)"
          @dblclick.stop.prevent="clickSquareR(square.file, square.rank)"
          @contextmenu.stop.prevent="clickSquareR(square.file, square.rank)"
          @pointerdown="onSquarePointerDown($event, square.file, square.rank)"
        ></div>
        <div
          v-if="board.promote"
          class="promote"
          :style="board.promote.style"
          @click.stop.prevent="clickPromote()"
        >
          <img class="piece-image" :src="board.promote.imagePath" draggable="false" />
        </div>
        <div
          v-if="board.doNotPromote"
          class="not-promote"
          :style="board.doNotPromote.style"
          @click.stop.prevent="clickNotPromote()"
        >
          <img class="piece-image" :src="board.doNotPromote.imagePath" draggable="false" />
        </div>
      </div>
      <div ref="blackHandOpEl" class="hand operation" :style="main.blackHandStyle">
        <div
          :style="blackHand.touchAreaStyle"
          @click.stop.prevent="clickHandArea(Color.BLACK)"
        ></div>
        <div
          v-for="pointer in blackHand.pointers"
          :key="pointer.id"
          :style="pointer.style"
          @click.stop.prevent="clickHand(Color.BLACK, pointer.type)"
          @pointerdown.stop="onHandPointerDown($event, Color.BLACK, pointer.type)"
        ></div>
      </div>
      <div ref="whiteHandOpEl" class="hand operation" :style="main.whiteHandStyle">
        <div
          :style="whiteHand.touchAreaStyle"
          @click.stop.prevent="clickHandArea(Color.WHITE)"
        ></div>
        <div
          v-for="pointer in whiteHand.pointers"
          :key="pointer.id"
          :style="pointer.style"
          @click.stop.prevent="clickHand(Color.WHITE, pointer.type)"
          @pointerdown.stop="onHandPointerDown($event, Color.WHITE, pointer.type)"
        ></div>
      </div>

      <!-- 先手の対局者名 -->
      <div
        class="player-name"
        :class="{ active: position.color == 'black', 'player-name--slim': layoutType === BoardLayoutType.SLIM, 'player-name--detail': blackPlayerDetail, 'player-name--countdown': playerCountdown?.color === 'black' }"
        :style="main.blackPlayerName.style"
        :title="blackPlayerDetail ? `${blackPlayerName} ${blackPlayerDetail}` : undefined"
      >
        <span class="player-name-text">☗{{ blackPlayerName }}</span>
        <span v-if="blackPlayerDetail" class="player-name-detail">{{ blackPlayerDetail }}</span>
        <span
          v-if="playerCountdown?.color === 'black'"
          class="player-countdown"
          :class="`player-countdown--${playerCountdown.stage}`"
          :style="{ '--countdown': playerCountdown.fraction }"
          role="timer"
          :aria-label="playerCountdown.label"
          data-player-countdown
        >{{ playerCountdown.stage === "up" ? "時間いっぱい" : playerCountdown.left }}</span>
      </div>

      <!-- 先手の持ち時間 -->
      <div
        v-if="main.blackClock"
        class="clock"
        :class="[blackPlayerTimeSeverity, { 'clock--fast': fastClock === 'black' }]"
        :style="main.blackClock.style"
        data-match-clock="black"
      >
        <span class="clock-text">{{ blackPlayerTimeText }}</span>
      </div>

      <!-- 後手の対局者名 -->
      <div
        class="player-name"
        :class="{ active: position.color == 'white', 'player-name--slim': layoutType === BoardLayoutType.SLIM, 'player-name--detail': whitePlayerDetail, 'player-name--countdown': playerCountdown?.color === 'white' }"
        :style="main.whitePlayerName.style"
        :title="whitePlayerDetail ? `${whitePlayerName} ${whitePlayerDetail}` : undefined"
      >
        <span class="player-name-text">☖{{ whitePlayerName }}</span>
        <span v-if="whitePlayerDetail" class="player-name-detail">{{ whitePlayerDetail }}</span>
        <span
          v-if="playerCountdown?.color === 'white'"
          class="player-countdown"
          :class="`player-countdown--${playerCountdown.stage}`"
          :style="{ '--countdown': playerCountdown.fraction }"
          role="timer"
          :aria-label="playerCountdown.label"
          data-player-countdown
        >{{ playerCountdown.stage === "up" ? "時間いっぱい" : playerCountdown.left }}</span>
      </div>

      <!-- 後手の持ち時間 -->
      <div
        v-if="main.whiteClock"
        class="clock"
        :class="[whitePlayerTimeSeverity, { 'clock--fast': fastClock === 'white' }]"
        :style="main.whiteClock.style"
        data-match-clock="white"
      >
        <span class="clock-text">{{ whitePlayerTimeText }}</span>
      </div>

      <!-- 相手の心の声(43章)。押さずに読むだけ。新しい手のたびにふわっと替わる。 -->
      <div
        v-if="opponentThoughtView"
        :key="'thought-' + opponentThoughtView.thought.id"
        class="opponent-thought"
        :class="{ 'opponent-thought--column': opponentThoughtView.wide }"
        :style="opponentThoughtView.style"
        role="status"
        aria-live="polite"
        :aria-label="`相手の心の声 ${opponentThoughtView.thought.text}`"
        :title="opponentThoughtView.thought.text"
        data-opponent-thought
      >
        <span v-for="(line, index) in opponentThoughtView.thought.lines" :key="index" class="opponent-thought__line">{{ line }}</span>
      </div>

      <!-- 手番 -->
      <div v-if="main.turn" class="turn" :style="main.turn.style">{{ t.nextTurn }}</div>

      <!-- コントロールパネル -->
      <div v-if="main.control" class="control" :style="main.control.left.style">
        <slot name="left-control"></slot>
      </div>
      <div v-if="main.control" class="control" :style="main.control.right.style">
        <slot name="right-control"></slot>
      </div>
    </div>
  </div>

  <!-- ドラッグ中の駒ゴースト -->
  <Teleport :to="ghostTeleportTarget">
    <div
      v-if="drag.active && drag.pieceImagePath"
      :style="{
        position: 'fixed',
        left: drag.ghostX + 'px',
        top: drag.ghostY + 'px',
        width: ghostPieceSize.width + 'px',
        height: ghostPieceSize.height + 'px',
        transform: 'translate(-50%, -50%)',
        'pointer-events': 'none',
        'z-index': '1000000',
      }"
    >
      <img :src="drag.pieceImagePath" style="width: 100%; height: 100%" draggable="false" />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import {
  PieceType,
  Square,
  Piece,
  Color,
  Move,
  ImmutablePosition,
  PositionChange,
  secondsToHHMMSS,
  reverseColor,
  unpromotedPieceType,
} from "tsshogi";
import { computed, reactive, ref, watch, onMounted, onUnmounted, PropType } from "vue";
import {
  BoardImageType,
  BoardLabelType,
  HandPieceOrder,
  KingPieceType,
  PieceStandImageType,
  PromotionSelectorStyle,
} from "@/common/settings/app";
import { Point, RectSize } from "@/common/assets/geometry";
import { newConfig } from "./board/config";
import { StandardLayoutBuilder } from "./board/standard";
import { PortraitLayoutBuilder } from "./board/portrait";
import { BoardLayoutBuilder } from "./board/board";
import {
  CompactHandLayoutBuilder,
  HandLayoutBuilder,
  PortraitHandLayoutBuilder,
} from "./board/hand";
import { BoardLayoutType } from "@/common/settings/layout";
import { CompactLayoutBuilder } from "./board/compact";
import BoardGrid from "./BoardGrid.vue";
import { t } from "@/common/i18n";
import { legalDestinationSquares, movementArrowMoves } from "@/board/position";
import { parallelArrowLaneOffsets } from "./arrow-layout";
import {
  boardParams,
  commonParams,
  handParams,
  compactHandParams,
  portraitHandParams,
  slimViewParams,
} from "./board/params";

type CandidateMove = {
  move: Move;
  score?: number; // 手番側視点の数値スコア（showArrowScore が有効な場合のみ設定）
  promotion?: "成" | "不成";
  guideKind?: "plan" | "unsafe-plan" | "urgent" | "ai" | "move" | "threat-black" | "threat-white";
  // 研究モードの候補の順位(1から)。矢印の先に順位の数字を出し、1位を太く濃く、2位から細く薄くする。
  rank?: number;
};

type State = {
  pointer: Square | Piece | null;
  reservedMove: Move | null;
};

const props = defineProps({
  layoutType: {
    type: String as PropType<BoardLayoutType>,
    required: false,
    default: BoardLayoutType.STANDARD,
  },
  boardImageType: {
    type: String as PropType<BoardImageType>,
    required: true,
  },
  customBoardImageUrl: {
    type: String,
    required: false,
    default: undefined,
  },
  boardImageOpacity: {
    type: Number,
    required: false,
    default: 1.0,
  },
  boardGridColor: {
    type: String,
    required: false,
    default: undefined,
  },
  pieceImageUrlTemplate: {
    type: String,
    required: true,
  },
  kingPieceType: {
    type: String as PropType<KingPieceType>,
    required: true,
  },
  pieceStandImageType: {
    type: String as PropType<PieceStandImageType>,
    required: true,
  },
  customPieceStandImageUrl: {
    type: String,
    required: false,
    default: undefined,
  },
  pieceStandImageOpacity: {
    type: Number,
    required: false,
    default: 1.0,
  },
  handPieceOrder: {
    type: String as PropType<HandPieceOrder>,
    required: false,
    default: HandPieceOrder.STRONGER_TO_LEFT,
  },
  promotionSelectorStyle: {
    type: String as PropType<PromotionSelectorStyle>,
    required: false,
    default: PromotionSelectorStyle.HORIZONTAL,
  },
  boardLabelType: {
    type: String as PropType<BoardLabelType>,
    required: true,
  },
  maxSize: {
    type: RectSize,
    required: true,
  },
  position: {
    type: Object as PropType<ImmutablePosition>,
    required: true,
  },
  lastMove: {
    type: Object as PropType<Move | null>,
    required: false,
    default: null,
  },
  candidates: {
    type: Array as PropType<CandidateMove[]>,
    required: false,
    default: () => [],
  },
  // 選んだ駒の動き方を矢印で見せる(学習対局の「動きの矢印」)。
  movementArrows: {
    type: Boolean,
    required: false,
    default: false,
  },
  // 駒得の数字(＋6／−5)。取ったマスの上に浮かべる。idが変わるたびに動きをやり直す。
  floatLabels: {
    type: Array as PropType<{ id: string | number; file: number; rank: number; text: string; tone: string; big?: boolean; sub?: boolean; offset?: boolean; pin?: boolean }[]>,
    required: false,
    default: () => [],
  },
  // 教室の盤の上のひとこと。位置はtutorial-callout.mjsのplaceCalloutで決めた、先手から見た盤の座標(マスを1とする)。
  callout: {
    type: Object as PropType<{
      at: string; text: string; side: "above" | "below" | "left" | "right";
      x: number; y: number; width: number; height: number; tail: number; reach?: number; tone?: string;
    } | null>,
    required: false,
    default: null,
  },
  // 教室の「囲いを組もう」の完成形。目的のマスに薄く駒を描く。
  ghostPieces: {
    type: Array as PropType<{ file: number; rank: number; type: PieceType; color: Color }[]>,
    required: false,
    default: () => [],
  },
  // 利きメガネ: 選んだ駒(盤の駒は"5e"、持ち駒は"P*")を動かすと取られて損をする行き先(USIのマス)を返す。
  riskDestinations: {
    type: Function as PropType<((source: string) => string[]) | null>,
    required: false,
    default: null,
  },
  attackMarks: {
    type: Array as PropType<{ file: number; rank: number; black: number; white: number }[]>,
    required: false,
    default: () => [],
  },
  // 悪手の理由で取られる駒の升(USIの升。"5e"など)。赤い輪を出す(N2)。
  riskSquares: {
    type: Array as PropType<string[]>,
    required: false,
    default: () => [],
  },
  markSquares: {
    type: Array as PropType<{ file: number; rank: number; tone: string }[]>,
    required: false,
    default: () => [],
  },
  // 技の演出(docs/design/move-waza-design.mdの4-2)。指した駒のマス(USIの升)と、ねらった駒のマス。idが変わるたびに光り直す。
  wazaGlow: {
    type: Object as PropType<{ id: number; square: string; tier: string; mine: boolean; targets: string[]; pieces?: string[]; edge?: boolean; look?: string } | null>,
    required: false,
    default: null,
  },
  // 決め手の演出(docs/design/jantama-reference-design.mdの10章)。kindは演出のid、squareは詰ませた升(USI)、msは長さ。idが変わるたびに流し直す。
  finishEffect: {
    type: Object as PropType<{ id: number; kind: string; tier: string; square: string; ms: number; lite?: boolean } | null>,
    required: false,
    default: null,
  },
  flip: {
    type: Boolean,
    required: false,
  },
  hideClock: {
    type: Boolean,
    required: false,
    default: false,
  },
  mobile: {
    type: Boolean,
    required: false,
    default: false,
  },
  allowEdit: {
    type: Boolean,
    required: false,
  },
  allowMove: {
    type: Boolean,
    required: false,
  },
  enableDragAndDrop: {
    type: Boolean,
    required: false,
    default: true,
  },
  blackPlayerName: {
    type: String,
    required: false,
    default: "先手",
  },
  whitePlayerName: {
    type: String,
    required: false,
    default: "後手",
  },
  // 対局者名の下に小さく添える補足（CPUの棋力など）。
  blackPlayerDetail: {
    type: String,
    required: false,
    default: "",
  },
  whitePlayerDetail: {
    type: String,
    required: false,
    default: "",
  },
  // 大会の秒読みの演出(core/match/byoyomi.mjs)。手番のプレイヤーの名札に、残り秒の輪を出す。
  playerCountdown: {
    type: Object as PropType<{ color: "black" | "white"; left: number; fraction: number; stage: string; label: string } | null>,
    required: false,
    default: null,
  },
  // 早送りで減っている時計(大会の対局で、相手が考えているあいだ。docs/design/tournament-match-presence-design.mdの15章)。
  // 相手の心の声(自由対局の将棋AI(論理)。docs/design/disciple-mode-design.mdの43章)。上側の名札の右(compact)か下(standard)の空いた所に出す。
  // 縦の駒台の配置(portrait。スマホ)では出さない。
  opponentThought: {
    type: Object as PropType<{ id: number; lines: string[]; text: string } | null>,
    required: false,
    default: null,
  },
  fastClock: {
    type: String as PropType<"black" | "white" | "">,
    required: false,
    default: "",
  },
  blackPlayerTime: {
    type: Number,
    required: false,
    default: undefined,
  },
  blackPlayerByoyomi: {
    type: Number,
    required: false,
    default: undefined,
  },
  whitePlayerTime: {
    type: Number,
    required: false,
    default: undefined,
  },
  whitePlayerByoyomi: {
    type: Number,
    required: false,
    default: undefined,
  },
  dropShadows: {
    type: Boolean,
    required: false,
    default: true,
  },
  ghostTeleportTarget: {
    type: [String, Object] as PropType<string | HTMLElement>,
    required: false,
    default: "body",
  },
  arrowImageUrl: {
    type: String,
    required: false,
    default: "/arrow/arrow.svg",
  },
});

const emit = defineEmits<{
  resize: [size: RectSize];
  move: [move: Move];
  edit: [change: PositionChange];
  // 研究モードの局面編集(docs/design/research-mode-design.mdの3-5)。押したマスと持ち駒を知らせ、駒箱から置く・選んだ駒の操作に使う。
  squareClick: [square: string];
  handClick: [color: "black" | "white", type: string];
}>();

const state = reactive({
  pointer: null,
  reservedMove: null,
} as State);

const resetState = () => {
  state.pointer = null;
  state.reservedMove = null;
};

watch(
  [() => props.position, () => props.position.sfen, () => props.allowEdit, () => props.allowMove],
  () => {
    resetState();
    resetDrag();
  },
);

type DragState = {
  pending: boolean; // pointerdown 記録済み、動き待ち
  active: boolean; // ゴースト表示中
  pointerId: number | null;
  source: Square | Piece | null;
  pieceImagePath: string | null;
  ghostX: number;
  ghostY: number;
  startX: number;
  startY: number;
};

const drag = reactive<DragState>({
  pending: false,
  active: false,
  pointerId: null,
  source: null,
  pieceImagePath: null,
  ghostX: 0,
  ghostY: 0,
  startX: 0,
  startY: 0,
});

const resetDrag = () => {
  drag.pending = false;
  drag.active = false;
  drag.pointerId = null;
  drag.source = null;
  drag.pieceImagePath = null;
  document.body.style.cursor = "";
};

// ドラッグ完了後に click イベントを無効化するフラグ（非リアクティブ）
let dragCompletedFlag = false;

const boardOpEl = ref<HTMLElement | null>(null);
const blackHandOpEl = ref<HTMLElement | null>(null);
const whiteHandOpEl = ref<HTMLElement | null>(null);

// ドラッグ中のゴースト駒サイズ
const ghostPieceSize = computed(() => ({
  width: commonParams.piece.width * main.value.ratio,
  height: commonParams.piece.height * main.value.ratio,
}));

// 駒の画像URLを取得
const getPieceImagePath = (piece: Piece): string => {
  const displayColor = config.value.flip ? reverseColor(piece.color) : piece.color;
  const pieceType =
    piece.type === PieceType.KING && piece.color === Color.BLACK ? "king2" : piece.type;
  return config.value.pieceImages[displayColor][pieceType as PieceType | "king2"];
};

// ドラッグ開始候補を記録（盤上の駒）
const beginDragFromSquare = (
  clientX: number,
  clientY: number,
  file: number,
  rank: number,
  pointerId: number,
) => {
  if (!props.enableDragAndDrop) {
    return;
  }
  if (!props.allowMove && !props.allowEdit) {
    return;
  }
  if (state.reservedMove) {
    return;
  }
  const square = new Square(file, rank);
  const piece = props.position.board.at(square);
  if (!piece) {
    return;
  }
  if (!props.allowEdit && piece.color !== props.position.color) {
    return;
  }
  drag.pending = true;
  drag.pointerId = pointerId;
  drag.source = square;
  drag.pieceImagePath = getPieceImagePath(piece);
  drag.startX = clientX;
  drag.startY = clientY;
  drag.ghostX = clientX;
  drag.ghostY = clientY;
};

// ドラッグ開始候補を記録（持ち駒）
const beginDragFromHand = (
  clientX: number,
  clientY: number,
  color: Color,
  type: PieceType,
  pointerId: number,
) => {
  if (!props.enableDragAndDrop) {
    return;
  }
  if (!props.allowMove && !props.allowEdit) {
    return;
  }
  if (state.reservedMove) {
    return;
  }
  if (props.position.hand(color).count(type) === 0) {
    return;
  }
  if (!props.allowEdit && color !== props.position.color) {
    return;
  }
  drag.pending = true;
  drag.pointerId = pointerId;
  drag.source = new Piece(color, type);
  drag.pieceImagePath = getPieceImagePath(new Piece(color, type));
  drag.startX = clientX;
  drag.startY = clientY;
  drag.ghostX = clientX;
  drag.ghostY = clientY;
};

// ドラッグを有効化してゴーストを表示
const activateDrag = () => {
  drag.active = true;
  document.body.style.cursor = "grabbing";
  // ソースをポインタに設定することでハイライト・候補表示を流用
  if (drag.source) {
    state.pointer = drag.source;
  }
};

const DRAG_THRESHOLD_SQ = 25; // 5px の2乗

// カーソル座標から盤上のマスを逆算
// .board.operation div は絶対配置の子のみのため getBoundingClientRect() の width/height が 0 になる。
// そのため rect.right / rect.bottom ではなく boardParams の実寸で範囲チェックする。
const getSquareFromClientPoint = (clientX: number, clientY: number): Square | null => {
  if (!boardOpEl.value) {
    return null;
  }
  const rect = boardOpEl.value.getBoundingClientRect();
  const ratio = main.value.ratio;
  const localX = clientX - rect.left;
  const localY = clientY - rect.top;
  if (
    localX < 0 ||
    localX > boardParams.width * ratio ||
    localY < 0 ||
    localY > boardParams.height * ratio
  ) {
    return null;
  }
  const squareW = boardParams.squareWidth * ratio;
  const squareH = boardParams.squareHeight * ratio;
  const leftPad = boardParams.leftSquarePadding * ratio;
  const topPad = boardParams.topSquarePadding * ratio;
  const xi = Math.floor((localX - leftPad) / squareW);
  const yi = Math.floor((localY - topPad) / squareH);
  if (xi < 0 || xi > 8 || yi < 0 || yi > 8) {
    return null;
  }
  const file = config.value.flip ? xi + 1 : 9 - xi;
  const rank = config.value.flip ? 9 - yi : yi + 1;
  return new Square(file, rank);
};

// カーソル座標から駒台の手番色を特定
// .hand.operation div も同様に width/height が 0 になるためレイアウト種別に応じた実寸を使う。
const getHandColorFromClientPoint = (clientX: number, clientY: number): Color | null => {
  const ratio = main.value.ratio;
  let handW: number, handH: number;
  switch (props.layoutType) {
    case BoardLayoutType.COMPACT:
    case BoardLayoutType.SLIM:
      handW = compactHandParams.width * ratio;
      handH = compactHandParams.height * ratio;
      break;
    case BoardLayoutType.PORTRAIT:
      handW = portraitHandParams.width * ratio;
      handH = portraitHandParams.height * ratio;
      break;
    default:
      handW = handParams.width * ratio;
      handH = handParams.height * ratio;
  }
  const inHand = (el: HTMLElement | null) => {
    if (!el) {
      return false;
    }
    const r = el.getBoundingClientRect();
    const lx = clientX - r.left;
    const ly = clientY - r.top;
    return lx >= 0 && lx <= handW && ly >= 0 && ly <= handH;
  };
  if (inHand(blackHandOpEl.value)) {
    return Color.BLACK;
  }
  if (inHand(whiteHandOpEl.value)) {
    return Color.WHITE;
  }
  return null;
};

// ドロップを処理
const completeDrop = (clientX: number, clientY: number) => {
  if (!drag.active) {
    return;
  }
  const source = drag.source;
  const square = getSquareFromClientPoint(clientX, clientY);
  if (square && source) {
    // ドロップ先に駒がある場合に clickSquare() を呼ぶとキャンセルと同時にその駒を選択してしまうため有効な移動かどうかを先に判定する。
    const moveFrom = source instanceof Square ? source : (source as Piece).type;
    const move = props.allowMove ? props.position.createMove(moveFrom, square) : null;
    const validMove =
      move !== null &&
      (props.position.isValidMove(move) || props.position.isValidMove(move.withPromote()));
    const validEdit = props.allowEdit && props.position.isValidEditing(source, square);
    if (validMove || validEdit) {
      clickSquare(square.file, square.rank);
    } else {
      resetState();
    }
  } else {
    const color = getHandColorFromClientPoint(clientX, clientY);
    if (color !== null) {
      clickHandArea(color);
    } else {
      resetState();
    }
  }
  dragCompletedFlag = true;
};

// グローバルポインタイベントハンドラ
const onGlobalPointerMove = (e: PointerEvent) => {
  if (e.pointerId !== drag.pointerId) {
    return;
  }
  if (!drag.pending && !drag.active) {
    return;
  }
  drag.ghostX = e.clientX;
  drag.ghostY = e.clientY;
  if (!drag.active) {
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (dx * dx + dy * dy > DRAG_THRESHOLD_SQ) {
      activateDrag();
    }
  }
};

const onGlobalPointerUp = (e: PointerEvent) => {
  if (e.pointerId !== drag.pointerId) {
    return;
  }
  if (drag.active) {
    completeDrop(e.clientX, e.clientY);
  }
  resetDrag();
};

const onGlobalPointerCancel = (e: PointerEvent) => {
  if (e.pointerId !== drag.pointerId) {
    return;
  }
  if (drag.active) {
    resetState();
  }
  resetDrag();
};

// 盤上マス：pointerdown
const onSquarePointerDown = (e: PointerEvent, file: number, rank: number) => {
  if (e.button !== 0) {
    return;
  } // 左ボタン・タッチのみ
  if (drag.pending || drag.active) {
    return;
  }
  dragCompletedFlag = false;
  beginDragFromSquare(e.clientX, e.clientY, file, rank, e.pointerId);
};

// 持ち駒：pointerdown
const onHandPointerDown = (e: PointerEvent, color: Color, type: PieceType) => {
  if (e.button !== 0) {
    return;
  } // 左ボタン・タッチのみ
  if (drag.pending || drag.active) {
    return;
  }
  dragCompletedFlag = false;
  beginDragFromHand(e.clientX, e.clientY, color, type, e.pointerId);
};

onMounted(() => {
  document.addEventListener("pointermove", onGlobalPointerMove);
  document.addEventListener("pointerup", onGlobalPointerUp);
  document.addEventListener("pointercancel", onGlobalPointerCancel);
});

onUnmounted(() => {
  document.removeEventListener("pointermove", onGlobalPointerMove);
  document.removeEventListener("pointerup", onGlobalPointerUp);
  document.removeEventListener("pointercancel", onGlobalPointerCancel);
  document.body.style.cursor = "";
});

const clickFrame = () => {
  if (dragCompletedFlag) {
    dragCompletedFlag = false;
    return;
  }
  resetState();
};

const updatePointer = (newPointer: Square | Piece, empty: boolean, color: Color | undefined) => {
  // reactiveで包むとSquare・Pieceのクラスの型が外れ、instanceofで絞り込めなくなるため、元の型に戻す。
  const prevPointer = state.pointer as State["pointer"];
  resetState();
  if (
    newPointer instanceof Square &&
    prevPointer instanceof Square &&
    newPointer.equals(prevPointer)
  ) {
    return;
  }
  if (
    newPointer instanceof Piece &&
    prevPointer instanceof Piece &&
    newPointer.equals(prevPointer)
  ) {
    return;
  }
  if (prevPointer) {
    const editFrom = prevPointer;
    const editTo = newPointer instanceof Square ? newPointer : newPointer.color;
    if (props.allowEdit && props.position.isValidEditing(editFrom, editTo)) {
      emit("edit", {
        move: {
          from: prevPointer,
          to: editTo,
        },
      });
      return;
    }
    if (props.allowMove && newPointer instanceof Square) {
      const moveFrom = prevPointer instanceof Square ? prevPointer : prevPointer.type;
      const moveTo = newPointer;
      const move = props.position.createMove(moveFrom, moveTo);
      if (!move) {
        return;
      }
      const noProm = props.position.isValidMove(move);
      const prom = props.position.isValidMove(move.withPromote());
      if (noProm && prom) {
        state.reservedMove = move;
        return;
      }
      if (noProm) {
        emit("move", move);
        return;
      }
      if (prom) {
        emit("move", move.withPromote());
        return;
      }
    }
  }
  if ((!props.allowMove && !props.allowEdit) || empty) {
    return;
  }
  if (!props.allowEdit && color !== props.position.color) {
    return;
  }
  state.pointer = newPointer;
};

const clickSquare = (file: number, rank: number) => {
  if (dragCompletedFlag) {
    dragCompletedFlag = false;
    return;
  }
  const square = new Square(file, rank);
  emit("squareClick", square.usi);
  const piece = props.position.board.at(square);
  const empty = !piece;
  updatePointer(square, empty, piece?.color);
};

const clickHandArea = (color: Color) => {
  if (dragCompletedFlag) {
    dragCompletedFlag = false;
    return;
  }
  // 局面編集の場合はどの持ち駒でもない領域をクリックしても移動先として認識する。
  // empty = true なので移動先としてのみ利用され選択は残らない。
  updatePointer(new Piece(color, PieceType.PAWN), true, color);
};

const clickHand = (color: Color, type: PieceType) => {
  if (dragCompletedFlag) {
    dragCompletedFlag = false;
    return;
  }
  const empty = props.position.hand(color).count(type) === 0;
  emit("handClick", color === Color.BLACK ? "black" : "white", type);
  updatePointer(new Piece(color, type), empty, color);
};

const clickSquareR = (file: number, rank: number) => {
  // モバイルの端末では異なるマスを素早く連続でタップするとダブルタップ判定されてしまうので、
  // 成・不成選択のUIがキャンセルされないようにイベントを無視する。
  if (props.mobile && !props.allowEdit) {
    return;
  }
  resetState();
  const square = new Square(file, rank);
  if (props.allowEdit && props.position.board.at(square)) {
    emit("edit", { rotate: square });
  }
};

const clickPromote = () => {
  const move = state.reservedMove;
  resetState();
  if (move && props.position.isValidMove(move.withPromote())) {
    emit("move", move.withPromote());
  }
};

const clickNotPromote = () => {
  const move = state.reservedMove;
  resetState();
  if (move && props.position.isValidMove(move)) {
    emit("move", move);
  }
};

const config = computed(() => {
  return newConfig({
    boardImageType: props.boardImageType,
    customBoardImageURL: props.customBoardImageUrl,
    pieceStandImageType: props.pieceStandImageType,
    customPieceStandImageURL: props.customPieceStandImageUrl,
    pieceImageURLTemplate: props.pieceImageUrlTemplate,
    kingPieceType: props.kingPieceType,
    boardImageOpacity: props.boardImageOpacity,
    pieceStandImageOpacity: props.pieceStandImageOpacity,
    handPieceOrder: props.handPieceOrder,
    promotionSelectorStyle: props.promotionSelectorStyle,
    boardLabelType: props.boardLabelType,
    upperSizeLimit: props.maxSize,
    flip: props.flip,
    hideClock: props.hideClock,
  });
});

const layoutBuilder = computed(() => {
  switch (props.layoutType) {
    default:
      return new StandardLayoutBuilder(config.value);
    case BoardLayoutType.COMPACT:
      return new CompactLayoutBuilder(config.value);
    case BoardLayoutType.SLIM:
      return new CompactLayoutBuilder(config.value, slimViewParams);
    case BoardLayoutType.PORTRAIT:
      return new PortraitLayoutBuilder(config.value);
  }
});

let lastFrameSize: RectSize | null = null;
const main = computed(() => {
  const main = layoutBuilder.value.build(props.position);
  if (!lastFrameSize || !lastFrameSize.equals(main.frame.size)) {
    emit("resize", main.frame.size);
    lastFrameSize = main.frame.size;
  }
  return main;
});

// 心の声の吹き出しの置き場所(盤の枠の単位。上側の名札・時計・手番の右か下の、ほかの部品と重ならない所)。
const opponentThoughtView = computed(() => {
  const thought = props.opponentThought;
  if (!thought?.lines?.length) return null;
  const ratio = main.value.ratio;
  const box = (left: number, top: number, width: number, height: number, font: number) => ({
    left: left * ratio + "px",
    top: top * ratio + "px",
    width: width * ratio + "px",
    "max-height": height * ratio + "px",
    "font-size": font * ratio + "px",
  });
  switch (props.layoutType) {
    case BoardLayoutType.COMPACT: {
      // 上の行: 名札(0〜300)の右から枠の右端まで。時計があるときは時計(300〜514)の右から。
      // 手番の札(304〜518)は相手の手番だけ上に出るので、そのあいだは吹き出しを出さない(出すのは相手が指したあと)。
      if (props.position.color === (props.flip ? Color.BLACK : Color.WHITE)) return null;
      const left = props.hideClock ? 312 : 526;
      return { thought, wide: false, style: box(left, 1, 1082 - left, 54, 22) };
    }
    case BoardLayoutType.PORTRAIT:
    case BoardLayoutType.SLIM:
      return null;
    default: {
      // 左の列: 名札・時計・手番の下。
      const top = props.hideClock ? 490 : 555;
      return { thought, wide: true, style: box(0, top, 288, 959 - top - 8, 24) };
    }
  }
});

const boardLayoutBuilder = computed(() => {
  return new BoardLayoutBuilder(config.value, main.value.ratio);
});

const squareMarkViews = computed(() => {
  if (!props.markSquares.length) return [];
  const marks = new Map(props.markSquares.map((mark) => [`${mark.file}${mark.rank}`, mark.tone]));
  return board.value.squares.flatMap((square) => {
    const tone = marks.get(`${square.file}${square.rank}`);
    return tone ? [{ id: square.id, tone, style: square.style }] : [];
  });
});

const floatLabelViews = computed(() => {
  if (!props.floatLabels.length) return [];
  const squares = new Map(board.value.squares.map((square) => [`${square.file}${square.rank}`, square]));
  return props.floatLabels.flatMap((label) => {
    const square = squares.get(`${label.file}${label.rank}`);
    if (!square) return [];
    const height = Number.parseFloat(String(square.style.height)) || 0;
    const top = Number.parseFloat(String(square.style.top)) || 0;
    const size = label.sub ? 0.3 : label.big ? 0.52 : 0.42;
    return [{
      ...label,
      style: {
        ...square.style,
        // 取った駒の数字と一緒に出す成りの分は、同じマスの下寄りにずらして重ならないようにする。
        ...(label.offset ? { top: `${top + height * 0.5}px` } : {}),
        fontSize: `${Math.max(label.sub ? 11 : 14, height * size)}px`,
      },
    }];
  });
});

const FLIPPED_SIDES = { above: "below", below: "above", left: "right", right: "left" } as const;
const calloutView = computed(() => {
  const callout = props.callout;
  if (!callout) return null;
  const file = Number(callout.at[0]);
  const rank = callout.at.charCodeAt(1) - 96;
  const square = board.value.squares.find((item) => item.file === file && item.rank === rank);
  if (!square) return null;
  const w = Number.parseFloat(String(square.style.width)) || 0;
  const h = Number.parseFloat(String(square.style.height)) || 0;
  const left = Number.parseFloat(String(square.style.left)) || 0;
  const top = Number.parseFloat(String(square.style.top)) || 0;
  // 札の座標は先手から見た盤なので、盤を反転しているときは札も反転する。
  const flip = config.value.flip;
  const col = flip ? file - 1 : 9 - file;
  const row = flip ? 9 - rank : rank - 1;
  const x = flip ? 9 - callout.x - callout.width : callout.x;
  const y = flip ? 9 - callout.y - callout.height : callout.y;
  const vertical = callout.side === "above" || callout.side === "below";
  const tail = flip ? (vertical ? callout.width : callout.height) - callout.tail : callout.tail;
  // 札を見るマスから離して置いたときは、札のしっぽから見るマスの手前まで線を引く(先手から見た盤の座標で決めてから画面へ移す)。
  const screen = (bx: number, by: number) => ({
    x: left + ((flip ? 9 - bx : bx) - col) * w,
    y: top + ((flip ? 9 - by : by) - row) * h,
  });
  const baseCol = 9 - file;
  const baseRow = rank - 1;
  const margin = 0.06;
  const ends = !callout.reach
    ? null
    : callout.side === "above"
      ? [screen(baseCol + 0.5, callout.y + callout.height), screen(baseCol + 0.5, baseRow - margin)]
      : callout.side === "below"
        ? [screen(baseCol + 0.5, baseRow + 1 + margin), screen(baseCol + 0.5, callout.y)]
        : callout.side === "left"
          ? [screen(callout.x + callout.width, baseRow + 0.5), screen(baseCol - margin, baseRow + 0.5)]
          : [screen(baseCol + 1 + margin, baseRow + 0.5), screen(callout.x, baseRow + 0.5)];
  const lineStyle = ends
    ? {
      left: `${Math.min(ends[0].x, ends[1].x) - (vertical ? 1 : 0)}px`,
      top: `${Math.min(ends[0].y, ends[1].y) - (vertical ? 0 : 1)}px`,
      width: vertical ? "2px" : `${Math.abs(ends[1].x - ends[0].x)}px`,
      height: vertical ? `${Math.abs(ends[1].y - ends[0].y)}px` : "2px",
    }
    : null;
  return {
    lineStyle,
    key: `${callout.at}:${callout.text}`,
    text: callout.text,
    tone: callout.tone ?? "",
    side: flip ? FLIPPED_SIDES[callout.side] : callout.side,
    style: {
      left: `${left + (x - col) * w}px`,
      top: `${top + (y - row) * h}px`,
      width: `${callout.width * w}px`,
      height: `${callout.height * h}px`,
      fontSize: `${Math.max(11, w * 0.3)}px`,
      "--callout-tail": `${tail * (vertical ? w : h)}px`,
    },
  };
});

const ghostPieceViews = computed(() => {
  if (!props.ghostPieces.length) return [];
  const ghosts = new Map(props.ghostPieces.map((ghost) => [`${ghost.file}${ghost.rank}`, ghost]));
  return board.value.squares.flatMap((square) => {
    const ghost = ghosts.get(`${square.file}${square.rank}`);
    if (!ghost) return [];
    return [{ id: square.id, style: square.style, imagePath: getPieceImagePath(new Piece(ghost.color, ghost.type)) }];
  });
});

const USI_HAND_LETTERS: Partial<Record<PieceType, string>> = {
  [PieceType.PAWN]: "P",
  [PieceType.LANCE]: "L",
  [PieceType.KNIGHT]: "N",
  [PieceType.SILVER]: "S",
  [PieceType.GOLD]: "G",
  [PieceType.BISHOP]: "B",
  [PieceType.ROOK]: "R",
};

const wazaGlowView = computed(() => {
  const glow = props.wazaGlow;
  if (!glow) return null;
  const usiOf = (square: { file: number; rank: number }) => `${square.file}${String.fromCharCode(96 + square.rank)}`;
  const at = board.value.squares.find((square) => usiOf(square) === glow.square);
  const targets = new Set(glow.targets);
  return {
    id: glow.id,
    tier: glow.tier,
    mine: glow.mine,
    burst: at?.style ?? null,
    targets: board.value.squares.flatMap((square) => (targets.has(usiOf(square)) ? [{ id: square.id, style: square.style }] : [])),
    look: glow.look ?? "silver",
    pieces: (glow.pieces ?? []).flatMap((usi, index) => {
      const square = board.value.squares.find((item) => usiOf(item) === usi);
      return square ? [{ id: square.id, style: { ...square.style, animationDelay: `${index * 60}ms` } }] : [];
    }),
    edge: glow.edge ? boardEdgeStyle() : null,
  };
});
/** 9×9の升の外側を囲む枠(★5の盤の縁の光)。升の位置から出す。 */
function boardEdgeStyle() {
  const boxes = board.value.squares.map((square) => {
    const style = square.style as { [key: string]: string };
    const left = parseFloat(style.left);
    const top = parseFloat(style.top);
    return { left, top, right: left + parseFloat(style.width), bottom: top + parseFloat(style.height) };
  });
  if (!boxes.length || boxes.some((box) => Number.isNaN(box.right) || Number.isNaN(box.bottom))) return null;
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return {
    left: `${left}px`,
    top: `${top}px`,
    width: `${Math.max(...boxes.map((box) => box.right)) - left}px`,
    height: `${Math.max(...boxes.map((box) => box.bottom)) - top}px`,
  };
}
/** 決め手の演出の粒の数(重さで増やす。かんたんは半分)。 */
const FINISH_FX_BITS = { normal: 10, big: 16, grand: 24 } as const;
const finishFxView = computed(() => {
  const fx = props.finishEffect;
  if (!fx || fx.kind === "plain") return null;
  const edge = boardEdgeStyle();
  if (!edge) return null;
  const usiOf = (square: { file: number; rank: number }) => `${square.file}${String.fromCharCode(96 + square.rank)}`;
  const at = board.value.squares.find((square) => usiOf(square) === fx.square);
  const width = parseFloat(edge.width);
  const height = parseFloat(edge.height);
  const style = (at?.style ?? {}) as { [key: string]: string };
  // 詰ませた升の中心(9×9の枠の中の割合)。升が見つからなければ真ん中。
  const x = at ? (parseFloat(style.left) + parseFloat(style.width) / 2 - parseFloat(edge.left)) / width : 0.5;
  const y = at ? (parseFloat(style.top) + parseFloat(style.height) / 2 - parseFloat(edge.top)) / height : 0.5;
  const tier = (fx.tier in FINISH_FX_BITS ? fx.tier : "normal") as keyof typeof FINISH_FX_BITS;
  const count = fx.kind === "sakura" || fx.kind === "momiji" || fx.kind === "kin"
    ? Math.round(FINISH_FX_BITS[tier] / (fx.lite ? 2 : 1))
    : 0;
  // 粒の向き・距離・遅れは、毎回同じ形になるよう番号から決める(黄金角で散らす)。
  const bits = Array.from({ length: count }, (_, index) => {
    const angle = (index * 137.5) % 360;
    const distance = 0.22 + ((index * 37) % 30) / 100;
    return {
      id: index,
      style: {
        "--bit-angle": `${angle}deg`,
        "--bit-dx": `${Math.cos((angle * Math.PI) / 180) * distance * width}px`,
        "--bit-dy": `${Math.sin((angle * Math.PI) / 180) * distance * height}px`,
        "--bit-delay": `${(index * 53) % 160}ms`,
        "--bit-size": `${0.55 + ((index * 29) % 5) / 10}`,
      },
    };
  });
  // 稲妻は、詰ませた升の真上の盤の端から升まで、左右に振れながら落ちる。
  const px = x * 100;
  const py = y * 100;
  const bolt = [[px - 6, 0], [px + 5, py * 0.3], [px - 4, py * 0.55], [px + 6, py * 0.78], [px, py]]
    .map(([bx, by]) => `${Math.max(0, Math.min(100, bx)).toFixed(1)},${by.toFixed(1)}`).join(" ");
  return {
    id: fx.id,
    kind: fx.kind,
    tier,
    bolt,
    bits,
    style: {
      ...edge,
      "--fx-x": `${x * 100}%`,
      "--fx-y": `${y * 100}%`,
      "--fx-ms": `${Math.min(1500, Math.max(400, fx.ms))}ms`,
    },
  };
});
const riskSquareViews = computed(() => {
  // 悪手の理由で「取られちゃう」と言った駒の升(N2)。駒を選んでいなくても出す。
  const fixed = new Set(props.riskSquares);
  const fixedViews = fixed.size
    ? board.value.squares.flatMap((square) => (
        fixed.has(`${square.file}${String.fromCharCode(96 + square.rank)}`) ? [{ id: `fixed-${square.id}`, style: square.style }] : []
      ))
    : [];
  return [...fixedViews, ...pointerRiskViews()];
});
function pointerRiskViews() {
  if (!props.riskDestinations || !props.allowMove) return [];
  const pointer = state.pointer;
  const source = pointer instanceof Square
    ? pointer.usi
    : pointer instanceof Piece && USI_HAND_LETTERS[pointer.type]
      ? `${USI_HAND_LETTERS[pointer.type]}*`
      : "";
  if (!source) return [];
  const risky = new Set(props.riskDestinations(source));
  if (!risky.size) return [];
  return board.value.squares.flatMap((square) => (
    risky.has(`${square.file}${String.fromCharCode(96 + square.rank)}`) ? [{ id: square.id, style: square.style }] : []
  ));
}

const attackMarkViews = computed(() => {
  if (!props.attackMarks.length) return [];
  const marks = new Map(props.attackMarks.map((mark) => [`${mark.file}${mark.rank}`, mark]));
  return board.value.squares.flatMap((square) => {
    const mark = marks.get(`${square.file}${square.rank}`);
    if (!mark) return [];
    const height = Number.parseFloat(String(square.style.height)) || 0;
    // 先手だけ・後手だけ・両者が利かせている升を色で分ける。
    const tintClass = mark.black && mark.white
      ? "attack-tint--both"
      : mark.black ? "attack-tint--black" : "attack-tint--white";
    return [{
      id: square.id,
      black: mark.black,
      white: mark.white,
      tintClass,
      style: square.style,
      countStyle: { ...square.style, fontSize: `${Math.max(9, height * 0.26)}px` },
    }];
  });
});

const board = computed(() => {
  const dragSourceSquare = drag.active && drag.source instanceof Square ? drag.source : undefined;
  const selectedSource =
    state.pointer instanceof Square
      ? state.pointer
      : state.pointer instanceof Piece
        ? state.pointer.type
        : null;
  const legalDestinations =
    props.allowMove && selectedSource !== null
      ? legalDestinationSquares(props.position, selectedSource)
      : [];
  return boardLayoutBuilder.value.build(
    props.position.board,
    props.lastMove,
    state.pointer,
    state.reservedMove,
    dragSourceSquare,
    legalDestinations,
  );
});

const handLayoutBuilder = computed(() => {
  switch (props.layoutType) {
    default:
      return new HandLayoutBuilder(config.value, main.value.ratio);
    case BoardLayoutType.COMPACT:
    case BoardLayoutType.SLIM:
      return new CompactHandLayoutBuilder(config.value, main.value.ratio);
    case BoardLayoutType.PORTRAIT:
      return new PortraitHandLayoutBuilder(config.value, main.value.ratio);
  }
});

const blackHand = computed(() => {
  const dragSourceType =
    drag.active && drag.source instanceof Piece && drag.source.color === Color.BLACK
      ? drag.source.type
      : undefined;
  return handLayoutBuilder.value.build(
    props.position.hand(Color.BLACK),
    Color.BLACK,
    state.pointer,
    dragSourceType,
  );
});

/*
 * 直前の手で取った駒が入った駒台の駒。取った駒の行き先が分かるよう、入った駒を跳ねさせる。
 * 駒台の駒のidは、駒を並べる配置では「種類＋番号」、数字で数を出す配置では「種類」。
 * 数字で数を出す配置では同じ駒が残るので、keyを変えて動きをもう一度付ける。
 */
const arrivedHandPiece = computed(() => {
  const move = props.lastMove;
  if (!move?.capturedPieceType) return null;
  const type = unpromotedPieceType(move.capturedPieceType);
  const count = props.position.hand(move.color).count(type);
  if (count < 1) return null;
  return { color: move.color, ids: new Set<string>([`${type}${count - 1}`, type]), key: props.position.sfen };
});
function isArrivedHandPiece(color: Color, id: string) {
  const arrived = arrivedHandPiece.value;
  return !!arrived && arrived.color === color && arrived.ids.has(id);
}
function handPieceKey(color: Color, id: string) {
  return isArrivedHandPiece(color, id) ? `${id}:${arrivedHandPiece.value?.key}` : id;
}

const whiteHand = computed(() => {
  const dragSourceType =
    drag.active && drag.source instanceof Piece && drag.source.color === Color.WHITE
      ? drag.source.type
      : undefined;
  return handLayoutBuilder.value.build(
    props.position.hand(Color.WHITE),
    Color.WHITE,
    state.pointer,
    dragSourceType,
  );
});

/** 動きの矢印。駒を選んでいる間は、ほかの案内の矢印の代わりに、その駒が動ける方向へ青い矢印を出す。 */
const movementCandidates = computed<CandidateMove[]>(() => {
  if (!props.movementArrows || !props.allowMove || !(state.pointer instanceof Square)) return [];
  return movementArrowMoves(props.position, state.pointer).map((move) => ({ move, guideKind: "move" as const }));
});
const shownCandidates = computed(() => (
  movementCandidates.value.length ? movementCandidates.value : props.candidates
));

/** 矢印の色。危険な定跡手は橙、動きの矢印は動けるマスの点と同じ青、それ以外(AI候補・定跡)は赤。 */
function arrowColor(guideKind: CandidateMove["guideKind"]) {
  if (guideKind === "unsafe-plan") return "#ff9d00";
  if (guideKind === "move") return "#1d6fe0";
  // 相手の狙い(N2)。「駒の利き」と同じ色相(先手は青、後手は赤)で、点線にしてAIの候補手と見分ける。
  if (guideKind === "threat-black") return "#2563eb";
  if (guideKind === "threat-white") return "#dc2626";
  return "#fe0000";
}

/** 研究モードの候補の順位による矢印の太さ(1位を太く)と濃さ(2位から薄く)。順位がなければそのまま。 */
function rankWidth(rank?: number) {
  if (!rank) return 1;
  return rank === 1 ? 1.15 : rank === 2 ? 0.85 : 0.7;
}
function rankOpacity(rank?: number) {
  if (!rank) return 1;
  return rank === 1 ? 0.92 : rank === 2 ? 0.75 : rank === 3 ? 0.62 : 0.5;
}
/** 順位の数字の札。読み筋の表の順位の札と同じ赤い丸にする。 */
function rankLabelStyle(rank: number) {
  return {
    background: "#d8483a",
    color: "#fff",
    borderRadius: "999px",
    minWidth: "1.5em",
    textAlign: "center" as const,
    opacity: String(Math.max(0.7, rankOpacity(rank))),
    boxShadow: "0 0 0 2px #fff",
  };
}

/** 矢印の評価の札で、詰みとみなす値(hintScoreForArrowは詰みを±100000から手数を引いた値にする)。 */
const MATE_ARROW_SCORE = 50000;
/**
 * 矢印の評価の札。最善との差を出す。詰みの値は差にすると「-96853」のような意味のない数になるので、言葉にする。
 */
function arrowEvaluationLabel(score: number, best: number): string {
  if (score === best) return "最善";
  if (score >= MATE_ARROW_SCORE) return `${100000 - score}手詰`;
  if (best >= MATE_ARROW_SCORE) return "詰みを逃す";
  if (score <= -MATE_ARROW_SCORE) return "詰まされる";
  return `${score - best}`;
}

/** これより短い狙いの矢印(px)は、「狙い」の札を横へずらす。札の高さは約19pxで、これだけあれば矢印の両端が見える。 */
const SHORT_THREAT_ARROW = 75;

const arrows = computed(() => {
  const arrowWidth = 30 * main.value.ratio;
  const candidates = shownCandidates.value;
  const n = candidates.length;
  const bestScore = candidates.reduce<number | undefined>(
    (best, c) => (c.score !== undefined && (best === undefined || c.score > best) ? c.score : best),
    undefined,
  );
  const geometries = candidates.map((candidate) => {
    const move = candidate.move;
    const boardBase = layoutBuilder.value.boardBasePoint;
    const blackHandBase = layoutBuilder.value.blackHandBasePoint;
    const whiteHandBase = layoutBuilder.value.whiteHandBasePoint;
    const start =
      move.from instanceof Square
        ? boardBase.add(boardLayoutBuilder.value.centerOfSquare(move.from))
        : move.color === Color.BLACK
          ? blackHandBase.add(
              handLayoutBuilder.value.centerOfPieceType(
                props.position.hand(Color.BLACK),
                Color.BLACK,
                move.from,
              ),
            )
          : whiteHandBase.add(
              handLayoutBuilder.value.centerOfPieceType(
                props.position.hand(Color.WHITE),
                Color.WHITE,
                move.from,
              ),
            );
    const end = boardBase.add(boardLayoutBuilder.value.centerOfSquare(move.to));
    const distance = start.distanceTo(end);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const unitX = distance > 0 ? dx / distance : 0;
    const unitY = distance > 0 ? dy / distance : 0;
    const perpendicularX = -unitY;
    const perpendicularY = unitX;
    return {
      candidate,
      move,
      start,
      end,
      distance,
      dx,
      dy,
      unitX,
      unitY,
      perpendicularX,
      perpendicularY,
    };
  });
  const laneOffsets = parallelArrowLaneOffsets(geometries, Math.max(18, arrowWidth * 0.6));

  return geometries.map((geometry, index) => {
    const {
      candidate, move, start, end, distance, dx, dy,
      unitX, unitY, perpendicularX, perpendicularY,
    } = geometry;
    const laneOffset = laneOffsets[index];
    const offset = new Point(perpendicularX * laneOffset, perpendicularY * laneOffset);
    const shiftedStart = start.add(offset);
    const shiftedEnd = end.add(offset);
    const middle = shiftedStart.add(shiftedEnd).multiply(0.5);
    const headLength = Math.min(arrowWidth, distance * 0.4);
    const headHalfWidth = arrowWidth * 0.5;
    const headBase = new Point(
      shiftedEnd.x - unitX * headLength,
      shiftedEnd.y - unitY * headLength,
    );
    const shaftEnd = new Point(
      shiftedEnd.x - unitX * headLength * 0.72,
      shiftedEnd.y - unitY * headLength * 0.72,
    );
    // z-index 決定のためスコアに基づいてランクを計算（同率は同順位）
    let evaluationLabel: string;
    let scoreRank: number;
    if (candidate.guideKind === "unsafe-plan") {
      scoreRank = index + 1;
      evaluationLabel = "定跡注意";
    } else if (candidate.guideKind === "threat-black" || candidate.guideKind === "threat-white") {
      scoreRank = index + 1;
      evaluationLabel = "狙い";
    } else if (candidate.rank) {
      scoreRank = candidate.rank;
      evaluationLabel = String(candidate.rank);
    } else if (candidate.score !== undefined && bestScore !== undefined) {
      scoreRank =
        1 +
        candidates.filter((c) => c.score !== undefined && c.score > candidate.score!).length;
      evaluationLabel = arrowEvaluationLabel(candidate.score, bestScore);
    } else {
      scoreRank = index + 1;
      evaluationLabel = "";
    }
    const labelText = [evaluationLabel, candidate.promotion].filter(Boolean).join("・");
    // 矢印が水平に近いほどラベルをずらす（最大でフォントサイズ12px分）
    // 矢印が水平より下向き（dy > |dx|）のときは上方向にオフセット
    const horizontalFactor = distance > 0 ? Math.abs(dx) / distance : 0;
    const labelOffsetY = dy > 0 ? -horizontalFactor * 12 : horizontalFactor * 12;
    // 短い狙いの矢印は、札が矢印と駒を隠す(小さい盤の1マスの動き)。札を矢印の横の、盤の内側へずらす。
    const beside = Boolean(candidate.guideKind?.startsWith("threat-")) && distance < SHORT_THREAT_ARROW;
    const labelX = beside ? Math.abs(unitY) * (middle.x > main.value.frame.size.width / 2 ? -1 : 1) * (arrowWidth * 0.5 + 18) : 0;
    const labelY = beside ? Math.abs(unitX) * (middle.y > main.value.frame.size.height / 2 ? -1 : 1) * (arrowWidth * 0.5 + 11) : labelOffsetY;
    return {
      id: move.usi,
      color: arrowColor(candidate.guideKind),
      dash: candidate.guideKind?.startsWith("threat-") ? `${arrowWidth * 0.45} ${arrowWidth * 0.35}` : undefined,
      labelText,
      start: shiftedStart,
      shaftEnd,
      shaftWidth: arrowWidth * 0.36 * rankWidth(candidate.rank),
      headPoints: [
        shiftedEnd,
        new Point(
          headBase.x + perpendicularX * headHalfWidth,
          headBase.y + perpendicularY * headHalfWidth,
        ),
        new Point(
          headBase.x - perpendicularX * headHalfWidth,
          headBase.y - perpendicularY * headHalfWidth,
        ),
      ].map(({ x, y }) => `${x},${y}`).join(" "),
      style: {
        left: "0px",
        top: "0px",
        width: main.value.frame.size.width + "px",
        height: main.value.frame.size.height + "px",
        zIndex: 100 + n - scoreRank,
        opacity: String(rankOpacity(candidate.rank)),
      },
      labelStyle: {
        left: middle.x + labelX + "px",
        top: middle.y + labelY + "px",
        color: candidate.guideKind === "unsafe-plan" ? "#d96b00" : arrowColor(candidate.guideKind),
        zIndex: 100 + 2 * n - scoreRank,
        // 相手の狙いを何本か出すときは、札の形は1本のときと同じで、2本目から薄くする(相棒のここぞ)。
        ...(candidate.guideKind?.startsWith("threat-") ? { opacity: String(rankOpacity(candidate.rank)) } : candidate.rank ? rankLabelStyle(candidate.rank) : {}),
      },
    };
  });
});

const formatTime = (time?: number, byoyomi?: number): string => {
  if (time) {
    return secondsToHHMMSS(time);
  } else if (byoyomi !== undefined) {
    return "" + byoyomi;
  }
  return "0:00:00";
};

const timeSeverity = (time?: number, byoyomi?: number) => {
  if (!time && !byoyomi) {
    return "normal";
  }
  const rem = (time || 0) + (byoyomi || 0);
  if (rem <= 5) {
    return "danger";
  } else if (rem <= 10) {
    return "warning";
  }
  return "normal";
};

const blackPlayerTimeText = computed(() => {
  return formatTime(props.blackPlayerTime, props.blackPlayerByoyomi);
});

const blackPlayerTimeSeverity = computed(() => {
  return timeSeverity(props.blackPlayerTime, props.blackPlayerByoyomi);
});

const whitePlayerTimeText = computed(() => {
  return formatTime(props.whitePlayerTime, props.whitePlayerByoyomi);
});

const whitePlayerTimeSeverity = computed(() => {
  return timeSeverity(props.whitePlayerTime, props.whitePlayerByoyomi);
});
</script>

<style scoped>
/* 図鑑・教室の升の色付け。青は駒の動き、赤はねらう駒、緑は大事なマス。
   大事なマスは、木目と見分けにくい黄色を避け、駒が動いた跡（params.tsのlastMoveTo）と同じ緑にする。 */
.square-mark {
  pointer-events: none;
}
.square-mark--reach {
  /* 木目の黄色と混ざって灰色に見えないよう、中央の点で示す。 */
  background:
    radial-gradient(circle, rgba(29, 78, 216, 0.9) 0 17%, transparent 19%),
    rgba(96, 165, 250, 0.22);
}
.square-mark--target {
  background: rgba(220, 38, 38, 0.3);
}
.square-mark--key {
  background: rgba(68, 204, 68, 0.45);
  box-shadow: inset 0 0 0 2px rgba(34, 153, 34, 0.9);
}
/* 玉の逃げ道: 相手の駒が利いていて逃げられないマス。先手の利きと同じ青に、×を重ねる。 */
.square-mark--covered {
  background:
    linear-gradient(45deg, transparent 44%, rgba(29, 78, 216, 0.85) 45% 55%, transparent 56%),
    linear-gradient(-45deg, transparent 44%, rgba(29, 78, 216, 0.85) 45% 55%, transparent 56%),
    rgba(37, 99, 235, 0.22);
  background-size: 60% 60%, 60% 60%, auto;
  background-position: center;
  background-repeat: no-repeat;
}
/* 玉の逃げ道: 自分の玉のまわりで、相手の駒が利いているマス。後手の利きと同じ赤に、×を重ねる。 */
.square-mark--danger {
  background:
    linear-gradient(45deg, transparent 44%, rgba(185, 28, 28, 0.85) 45% 55%, transparent 56%),
    linear-gradient(-45deg, transparent 44%, rgba(185, 28, 28, 0.85) 45% 55%, transparent 56%),
    rgba(220, 38, 38, 0.2);
  background-size: 60% 60%, 60% 60%, auto;
  background-position: center;
  background-repeat: no-repeat;
}
/* 駒得の数字。緑は駒得、赤は駒損。符号と白い縁取りで、色が見分けにくくても木目の上でも読めるようにする。 */
.float-label {
  display: grid;
  place-items: center;
  pointer-events: none;
  z-index: 35;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  animation: float-label-rise 900ms ease-out both;
}
.float-label span {
  padding: 0.08em 0.28em;
  border-radius: 0.35em;
  color: #fff;
  box-shadow: 0 0 0 0.12em #fffcf4, 0 0.12em 0.25em rgba(0, 0, 0, 0.35);
}
.float-label--good span {
  background: #1f8a4c;
}
.float-label--bad span {
  background: #c0392b;
}
.float-label--sub span {
  padding: 0.06em 0.3em;
  font-weight: 800;
}
.float-label--big span {
  box-shadow: 0 0 0 0.14em #fffcf4, 0 0.16em 0.35em rgba(0, 0, 0, 0.45);
}
/* 消さずに残す札(脳トレの直観の一手の選択肢A・B・C)。 */
.float-label.float-label--pin {
  animation: none;
}
@keyframes float-label-rise {
  0% { opacity: 0; transform: translateY(0) scale(0.7); }
  18% { opacity: 1; transform: translateY(-15%) scale(1.08); }
  70% { opacity: 1; transform: translateY(-55%) scale(1); }
  100% { opacity: 0; transform: translateY(-80%) scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .float-label {
    animation: float-label-fade 900ms linear both;
  }
  @keyframes float-label-fade {
    0%, 70% { opacity: 1; }
    100% { opacity: 0; }
  }
}
/*
 * 教室の盤の上のひとこと。木目の上で読めるよう、白地に濃い文字と濃い縁にする(黄色は使わない)。
 * しっぽは見るマスの側に付け、--callout-tailがしっぽの位置。
 */
.board-callout {
  position: absolute;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  z-index: 36;
  pointer-events: none;
  padding: 0 0.3em;
  border: 2px solid #3b2f2a;
  border-radius: 0.6em;
  background: #fffdf7;
  color: #2a211d;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  box-shadow: 0 0.15em 0.4em rgba(0, 0, 0, 0.3);
  animation: board-callout-in 160ms ease-out both;
}
/* 札を見るマスから離したときの線。札の縁と同じ色で、駒の上を細く通す。 */
.board-callout-line {
  position: absolute;
  z-index: 36;
  pointer-events: none;
  background: #3b2f2a;
  box-shadow: 0 0 0 1px rgba(255, 253, 247, 0.85);
  animation: board-callout-in 160ms ease-out both;
}
.board-callout-line--good {
  background: #1f8a4c;
}
.board-callout-line--bad {
  background: #c0392b;
}
.board-callout--good {
  border-color: #1f8a4c;
}
.board-callout--bad {
  border-color: #c0392b;
  color: #8f1d12;
}
.board-callout::after {
  content: "";
  position: absolute;
  width: 0.55em;
  height: 0.55em;
  background: inherit;
  border: inherit;
  border-width: 0 2px 2px 0;
  border-radius: 0 0 0.12em 0;
}
.board-callout--above::after {
  left: calc(var(--callout-tail) - 0.3em);
  bottom: -0.33em;
  transform: rotate(45deg);
}
.board-callout--below::after {
  left: calc(var(--callout-tail) - 0.3em);
  top: -0.33em;
  transform: rotate(-135deg);
}
.board-callout--left::after {
  top: calc(var(--callout-tail) - 0.3em);
  right: -0.33em;
  transform: rotate(-45deg);
}
.board-callout--right::after {
  top: calc(var(--callout-tail) - 0.3em);
  left: -0.33em;
  transform: rotate(135deg);
}
@keyframes board-callout-in {
  from { opacity: 0; transform: scale(0.85); }
  to { opacity: 1; transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .board-callout,
  .board-callout-line {
    animation: none;
  }
}
/* 囲いを組もうの完成形。薄く見せ、置いた駒と見分けられるようにする。 */
.ghost-piece {
  pointer-events: none;
  opacity: 0.38;
  filter: grayscale(0.35);
}
/* 利きメガネ: 動かすと取られるマス。相手の利き(赤)と同じ色相の輪を、動けるマスの印の外側に付ける。 */
.risk-ring {
  pointer-events: none;
  box-shadow: inset 0 0 0 3px rgba(220, 38, 38, 0.85);
  border-radius: 50%;
}
/*
 * 技の演出(docs/design/move-waza-design.mdの4-2)。指した駒のマスから光の輪が広がって消える(段階で色を変える。黄色は使わず、
 * 銀は白、金は橙、虹は紫に暗い縁を重ねる)。ねらった駒は「ねらう駒＝赤」の決まりどおり赤い輪を2回脈打たせる。
 */
.waza-burst {
  pointer-events: none;
  z-index: 3;
  border-radius: 50%;
  box-shadow: 0 0 0 3px rgba(255, 252, 244, 0.95), 0 0 0 6px rgba(23, 38, 50, 0.7), 0 0 22px 8px rgba(255, 252, 244, 0.75);
  animation: waza-burst 900ms ease-out both;
}
.waza-burst--rare {
  box-shadow: 0 0 0 3px rgba(241, 165, 76, 0.98), 0 0 0 6px rgba(23, 38, 50, 0.7), 0 0 26px 10px rgba(241, 165, 76, 0.75);
}
.waza-burst--legend {
  box-shadow: 0 0 0 3px rgba(214, 168, 255, 0.98), 0 0 0 6px rgba(23, 38, 50, 0.7), 0 0 30px 12px rgba(214, 168, 255, 0.8);
}
.waza-burst--theirs {
  box-shadow: 0 0 0 3px rgba(226, 85, 59, 0.95), 0 0 0 6px rgba(23, 38, 50, 0.6), 0 0 18px 6px rgba(226, 85, 59, 0.6);
}
.waza-target {
  pointer-events: none;
  z-index: 3;
  border-radius: 50%;
  box-shadow: inset 0 0 0 3px rgba(220, 38, 38, 0.9), 0 0 10px 2px rgba(220, 38, 38, 0.55);
  animation: waza-target 600ms ease-in-out 2 both;
}
@keyframes waza-burst {
  0% { opacity: 0; transform: scale(0.6); }
  20% { opacity: 1; transform: scale(1); }
  70% { opacity: 0.9; transform: scale(1.35); }
  100% { opacity: 0; transform: scale(1.6); }
}
@keyframes waza-target {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}
/*
 * 囲い・戦法の形を作る駒(docs/design/formation-detect-design.mdの6-2)。黄色の面は使わず、駒の縁を白い輪と系統の色(★の色)で光らせる。
 * 光は1回だけで残さない。★5は盤の縁を虹色で一周光らせる。
 */
.waza-piece {
  pointer-events: none;
  z-index: 3;
  border-radius: 50%;
  box-shadow: inset 0 0 0 2px rgba(255, 252, 244, 0.95), 0 0 0 3px var(--waza-piece-color, #8fd6ff), 0 0 12px 3px var(--waza-piece-color, #8fd6ff);
  opacity: 0;
  animation: waza-piece 1100ms ease-out both;
}
.waza-piece--gold { --waza-piece-color: #f1a54c; }
.waza-piece--rainbow { --waza-piece-color: #c18bff; }
.waza-edge {
  position: absolute;
  pointer-events: none;
  z-index: 3;
  box-sizing: border-box;
  border: 4px solid;
  border-image: linear-gradient(90deg, #ff7a7a, #ffd36b, #7dffa8, #6bc7ff, #c18bff) 1;
  opacity: 0;
  animation: waza-edge 1400ms ease-out both;
}
@keyframes waza-piece {
  0% { opacity: 0; transform: scale(0.7); }
  25% { opacity: 1; transform: scale(1); }
  75% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes waza-edge {
  0% { opacity: 0; }
  20%, 70% { opacity: 1; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .waza-burst { animation: waza-burst-fade 900ms ease-out both; }
  .waza-target { animation: none; }
  .waza-piece { animation: waza-burst-fade 1100ms ease-out both; }
  .waza-edge { animation: waza-burst-fade 1400ms ease-out both; }
}
@keyframes waza-burst-fade {
  0% { opacity: 0; }
  20% { opacity: 1; }
  100% { opacity: 0; }
}
/* 対局の「駒の利き」表示。青は先手、赤は後手、紫は両者が利かせている升。 */
.attack-tint {
  pointer-events: none;
}
.attack-tint--black {
  background: rgba(37, 99, 235, 0.2);
}
.attack-tint--white {
  background: rgba(220, 38, 38, 0.2);
}
.attack-tint--both {
  background: rgba(147, 51, 234, 0.22);
}
.attack-counts {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
  font-weight: 800;
  line-height: 1;
}
.attack-count {
  min-width: 1.15em;
  padding: 0.08em 0.18em;
  border-radius: 0.3em;
  color: #fff;
  text-align: center;
}
.attack-count--white {
  align-self: flex-start;
  background: rgba(185, 28, 28, 0.9);
}
.attack-count--black {
  align-self: flex-end;
  margin-top: auto;
  background: rgba(29, 78, 216, 0.9);
}
.frame {
  color: var(--text-color);
  user-select: none;
  position: relative;
}
.frame > * {
  position: absolute;
}
.board > * {
  position: absolute;
}
.board-background.drop-shadows {
  box-shadow: 3px 3px 6px var(--shadow-color);
}
.legal-destination::after {
  content: "";
  position: absolute;
  inset: 3px;
  background: radial-gradient(
    ellipse at center,
    rgba(255, 255, 255, 0.03) 0%,
    rgba(255, 255, 255, 0.07) 48%,
    rgba(255, 250, 232, 0.15) 76%,
    rgba(255, 238, 184, 0.2) 100%
  );
  animation: legal-destination-breathe 3.2s ease-in-out infinite;
}
@keyframes legal-destination-breathe {
  0%,
  100% {
    opacity: 0.42;
  }
  50% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .legal-destination::after {
    animation: none;
    opacity: 0.72;
  }
}
.hand > * {
  position: absolute;
}
.hand-background.drop-shadows {
  box-shadow: 3px 3px 6px var(--shadow-color);
}
/* 直前の手で動いた駒は、置いた瞬間に少し沈んで戻る。何が動いたかを目で追えるよう、短く小さく動かす。 */
.piece--landed {
  animation: piece-land 220ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
  transform-origin: 50% 85%;
}
@keyframes piece-land {
  0% {
    transform: translateY(-14%) scale(1.08);
  }
  60% {
    transform: translateY(0) scale(0.97, 1.02);
  }
  100% {
    transform: none;
  }
}
/* 取った駒は強めに、打った駒は上から置き、成った駒は裏返す。 */
.piece--land-capture {
  animation: piece-land-capture 260ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
}
.piece--land-drop {
  animation: piece-land-drop 240ms cubic-bezier(0.3, 1.3, 0.5, 1) both;
}
.piece--land-promote {
  animation: piece-land-promote 320ms ease-out both;
  transform-origin: 50% 50%;
}
@keyframes piece-land-capture {
  0% {
    transform: translateY(-22%) scale(1.14);
  }
  55% {
    transform: translateY(0) scale(0.94, 1.04);
  }
  100% {
    transform: none;
  }
}
@keyframes piece-land-drop {
  0% {
    opacity: 0.4;
    transform: translateY(-34%) scale(1.06);
  }
  65% {
    opacity: 1;
    transform: translateY(0) scale(0.97, 1.02);
  }
  100% {
    transform: none;
  }
}
@keyframes piece-land-promote {
  0% {
    transform: scaleX(1) scale(1.08);
  }
  40% {
    transform: scaleX(0.05) scale(1.12);
  }
  100% {
    transform: none;
  }
}
/* 取った駒が駒台に入ったら、小さく跳ねさせて行き先を見せる。 */
.hand-piece--arrived {
  animation: hand-piece-arrive 300ms cubic-bezier(0.3, 1.6, 0.5, 1) both;
}
@keyframes hand-piece-arrive {
  0% {
    opacity: 0;
    transform: scale(0.4);
  }
  70% {
    opacity: 1;
    transform: scale(1.15);
  }
  100% {
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .piece--landed,
  .hand-piece--arrived {
    animation: none;
  }
}
/* 対局者名は名札にし、手番の側を枠と光で示す。色だけに頼らないよう、手番の側には▶も付ける。 */
.player-name {
  background-color: var(--text-bg-color);
  display: flex;
  justify-content: left;
  align-items: center;
  border: 2px solid var(--plate-border-color);
  border-radius: 0.4em;
  box-sizing: border-box;
  font-weight: 700;
  transition: box-shadow 160ms ease, border-color 160ms ease;
}
.player-name.active {
  border-color: var(--plate-active-color);
  background-color: var(--plate-active-bg-color);
  box-shadow: 0 0 0 2px var(--plate-active-color), 0 0 12px 2px var(--plate-active-glow);
}
.player-name.active .player-name-text::before {
  content: "▶";
  margin-right: 0.15em;
  color: var(--plate-active-mark-color);
  font-size: 0.8em;
}
.player-name-text {
  margin-left: 5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 駒台の列に入れる狭い名札(slim)。手番は縁と光で分かるので、印と余白を省いて名前に幅を回す。 */
.player-name--slim .player-name-text { margin-left: 2px; }
.player-name--slim.active .player-name-text::before { content: none; }
/* 補足があるときは2行にし、名前欄の幅が狭い縦画面でも省略されないようにする。 */
.player-name--detail {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  line-height: 1.1;
}
.player-name--detail .player-name-text {
  max-width: calc(100% - 5px);
  font-size: 0.8em;
}
/* 相手の心の声。白地に濃い縁の吹き出し(黄色は使わない)。 */
.opponent-thought {
  position: absolute;
  z-index: 3;
  display: flex;
  flex-direction: column;
  justify-content: center;
  box-sizing: border-box;
  padding: 0.2em 0.6em;
  overflow: hidden;
  border: 1.5px dashed #5d6b78;
  border-radius: 0.9em;
  background: rgba(255, 252, 244, 0.94);
  color: #1d303f;
  line-height: 1.18;
  pointer-events: none;
  animation: opponent-thought-in 0.3s ease-out both;
}
.opponent-thought__line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.opponent-thought__line:first-child { font-weight: 700; }
.opponent-thought__line + .opponent-thought__line { color: #4a5a68; font-size: 0.92em; }
.opponent-thought--column {
  justify-content: flex-start;
  padding: 0.4em 0.6em;
  line-height: 1.3;
}
.opponent-thought--column .opponent-thought__line {
  white-space: normal;
}
.opponent-thought--column .opponent-thought__line + .opponent-thought__line { margin-top: 0.2em; }
@keyframes opponent-thought-in {
  from { opacity: 0; transform: translateY(-0.3em); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .opponent-thought { animation: none; }
}
.player-name--countdown {
  padding-right: 2.1em;
}
/* 秒読みの輪。名札の右端に重ね、残りの割合を輪の長さで、10秒からは赤で示す(音を消しても分かる。U:5-3)。升の強調ではないが、黄色は使わない。 */
.player-countdown {
  position: absolute;
  top: 50%;
  right: 3px;
  display: grid;
  place-items: center;
  width: 1.9em;
  height: 1.9em;
  border-radius: 50%;
  background:
    radial-gradient(circle, #fffcf4 58%, transparent 60%),
    conic-gradient(var(--countdown-color) calc(var(--countdown) * 360deg), rgba(29, 48, 63, 0.18) 0);
  color: #1d303f;
  font-size: 0.78em;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  line-height: 1;
  transform: translateY(-50%);
  --countdown-color: #3d6fa5;
}
.player-countdown--hurry {
  --countdown-color: #c8433a;
  color: #b0322a;
  animation: player-countdown-pulse 1s ease-out infinite;
}
.player-countdown--up {
  width: auto;
  height: auto;
  padding: 0.25em 0.5em;
  border-radius: 0.4em;
  background: #c8433a;
  color: #fff;
  white-space: nowrap;
}
@keyframes player-countdown-pulse {
  0% { box-shadow: 0 0 0 0 rgba(200, 67, 58, 0.55); }
  100% { box-shadow: 0 0 0 0.5em rgba(200, 67, 58, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .player-countdown--hurry { animation: none; }
}
.player-name-detail {
  max-width: calc(100% - 5px);
  margin-left: 5px;
  overflow: hidden;
  font-size: 0.62em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.clock {
  background-color: var(--text-bg-color);
  display: flex;
  justify-content: center;
  align-items: center;
  border: 1px solid black;
  box-sizing: border-box;
}
.clock.warning {
  background-color: var(--text-bg-color-warning);
}
.clock.danger {
  color: var(--text-color-danger);
  background-color: var(--text-bg-color-danger);
}
.clock-text {
  vertical-align: middle;
}
/* 相手が考えているあいだ、時計が早送りで減る(▶▶の印と光)。 */
.clock--fast {
  color: #fff6dd;
  background-color: #7a2e12;
  box-shadow: 0 0 0 2px #f1a54c, 0 0 12px rgba(241, 165, 76, 0.75);
  animation: clock-fast-glow 0.5s ease-in-out infinite alternate;
}
.clock--fast .clock-text::before {
  content: "▶▶ ";
  font-size: 0.75em;
  letter-spacing: -0.15em;
}
@keyframes clock-fast-glow {
  from { box-shadow: 0 0 0 2px #f1a54c, 0 0 6px rgba(241, 165, 76, 0.5); }
  to { box-shadow: 0 0 0 2px #ffd28a, 0 0 16px rgba(241, 165, 76, 0.95); }
}
@media (prefers-reduced-motion: reduce) {
  .clock--fast { animation: none; }
}
/* 成・不成は駒の絵だけでなく「成る」「成らない」の文字も添える。成るほうを明るく目立たせる。 */
.promote,
.not-promote {
  container-type: size;
  border-radius: 6%;
  cursor: pointer;
}
.promote {
  background-color: var(--promote-bg-color);
  box-shadow: inset 0 0 0 3px var(--plate-active-color), 0 0 14px 3px var(--plate-active-glow);
}
.not-promote {
  background-color: var(--not-promote-bg-color);
}
.promote::after,
.not-promote::after {
  position: absolute;
  bottom: -12cqh;
  left: 50%;
  padding: 0.1em 0.5em;
  border-radius: 999px;
  font-size: 17cqh;
  font-weight: 800;
  line-height: 1.25;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}
/* 小さな盤では、「成る」「成らない」の字を読める大きさに保つ。 */
@container (max-width: 60px) {
  .promote::after,
  .not-promote::after {
    bottom: -0.4em;
    padding: 0.05em 0.25em;
    font-size: 10.5px;
  }
}
.promote::after {
  content: "成る";
  color: var(--turn-label-color);
  background: var(--turn-label-bg-color);
}
.not-promote::after {
  content: "成らない";
  color: #fffcf4;
  background: #445c6d;
}
.turn {
  color: var(--turn-label-color);
  background-color: var(--turn-label-bg-color);
  border: 2px solid var(--turn-label-border-color);
  box-sizing: border-box;
  font-weight: 800;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: center;
}
.piece-image {
  max-width: 100%;
  max-height: 100%;
}

.hand.back {
  z-index: 10;
}
.board {
  z-index: 11;
}
.hand.front {
  z-index: 12;
}
.arrows {
  z-index: 20;
  pointer-events: none;
  overflow: visible;
}
.arrow-shaft {
  stroke-linecap: round;
}
/* 線の端を丸めると、すき間が埋まって点線に見えない。 */
.arrow-shaft--dotted {
  stroke-linecap: butt;
}
.arrow-label {
  position: absolute;
  z-index: 21;
  transform: translate(-50%, -50%);
  background: white;
  color: #fe0000;
  font-size: 12px;
  font-weight: bold;
  padding: 1px 4px;
  white-space: nowrap;
  line-height: 1.4;
  pointer-events: none;
}
.board.operation,
.hand.operation {
  touch-action: none;
}
.board.operation,
.hand.operation,
.player-name,
.clock,
.turn,
.control {
  z-index: 30;
}
/*
 * 決め手の演出(docs/design/jantama-reference-design.mdの10章)。和風の5つ(墨・桜・雷・紅葉・金)。9×9の升の枠の中だけで流し、
 * 長さは--fx-ms(0.9〜1.4秒)。升の強調ではないが、木目の上で消えないよう暗い縁を重ねる(黄色の面は使わない)。
 */
.finish-fx {
  position: absolute;
  z-index: 4;
  overflow: hidden;
  pointer-events: none;
}
.finish-fx i,
.finish-fx b,
.finish-fx svg {
  position: absolute;
  pointer-events: none;
}
.finish-fx__flash {
  inset: 0;
  opacity: 0;
  animation: finish-fx-flash var(--fx-ms) ease-out both;
}
.finish-fx--sumi .finish-fx__flash { background: radial-gradient(circle at var(--fx-x) var(--fx-y), rgba(20, 18, 16, 0.28), transparent 65%); }
.finish-fx--sakura .finish-fx__flash { background: radial-gradient(circle at var(--fx-x) var(--fx-y), rgba(255, 183, 206, 0.45), transparent 60%); }
.finish-fx--kaminari .finish-fx__flash { background: rgba(232, 242, 255, 0.55); animation-duration: 360ms; }
.finish-fx--momiji .finish-fx__flash { background: radial-gradient(circle at var(--fx-x) var(--fx-y), rgba(214, 74, 38, 0.32), transparent 62%); }
/* 金は明るい木目に埋もれないよう、中心を明るく外側を少し暗くする。 */
.finish-fx--kin .finish-fx__flash { background: radial-gradient(circle at var(--fx-x) var(--fx-y), rgba(255, 240, 196, 0.8), rgba(241, 165, 76, 0.38) 28%, rgba(23, 38, 50, 0.4) 78%); }
@keyframes finish-fx-flash {
  0% { opacity: 0; }
  15% { opacity: 1; }
  100% { opacity: 0; }
}
/* 墨: 盤を横切る一筆と、筆の「詰」。 */
.finish-fx__stroke {
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.finish-fx__stroke path {
  fill: none;
  stroke: rgba(18, 16, 14, 0.82);
  stroke-width: 7;
  stroke-linecap: round;
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  vector-effect: non-scaling-stroke;
  filter: drop-shadow(0 0 1px rgba(255, 252, 244, 0.6));
  animation: finish-fx-draw calc(var(--fx-ms) * 0.45) cubic-bezier(0.6, 0, 0.3, 1) both;
}
.finish-fx--big .finish-fx__stroke path { stroke-width: 10; }
.finish-fx--grand .finish-fx__stroke path { stroke-width: 14; }
@keyframes finish-fx-draw {
  to { stroke-dashoffset: 0; }
}
.finish-fx__kanji {
  left: 50%;
  top: 50%;
  color: #141210;
  font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif;
  font-size: min(38cqmin, 9rem);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 0 6px rgba(255, 252, 244, 0.85), 0 0 2px rgba(255, 252, 244, 0.95);
  transform: translate(-50%, -50%) scale(1.3);
  opacity: 0;
  animation: finish-fx-kanji var(--fx-ms) ease-out both;
}
@keyframes finish-fx-kanji {
  0%, 30% { opacity: 0; transform: translate(-50%, -50%) scale(1.3); }
  45% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
}
.finish-fx--sumi { container-type: size; }
/* 桜・紅葉・金: 詰ませた升から粒が広がる。 */
.finish-fx__bit {
  left: var(--fx-x);
  top: var(--fx-y);
  width: calc(1.1rem * var(--bit-size));
  height: calc(0.8rem * var(--bit-size));
  margin: calc(-0.4rem * var(--bit-size)) 0 0 calc(-0.55rem * var(--bit-size));
  opacity: 0;
  animation: finish-fx-bit var(--fx-ms) cubic-bezier(0.2, 0.7, 0.3, 1) var(--bit-delay) both;
}
.finish-fx--sakura .finish-fx__bit {
  border-radius: 80% 0 80% 0;
  background: linear-gradient(135deg, #ffd3e1, #f48fb1);
  box-shadow: 0 0 0 1px rgba(122, 32, 66, 0.35);
}
.finish-fx--momiji .finish-fx__bit {
  width: calc(1.2rem * var(--bit-size));
  height: calc(1.2rem * var(--bit-size));
  clip-path: polygon(50% 0, 61% 32%, 96% 22%, 72% 50%, 100% 70%, 62% 66%, 50% 100%, 38% 66%, 0 70%, 28% 50%, 4% 22%, 39% 32%);
  background: linear-gradient(160deg, #f36b3b, #b8281c);
}
.finish-fx--kin .finish-fx__bit {
  width: calc(0.7rem * var(--bit-size));
  height: calc(0.7rem * var(--bit-size));
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #fffbe8, #f6c35a 55%, #c47a12);
  box-shadow: 0 0 0 1.5px rgba(23, 38, 50, 0.7), 0 0 10px 3px rgba(241, 165, 76, 0.9);
}
@keyframes finish-fx-bit {
  0% { opacity: 0; transform: translate(0, 0) rotate(0deg) scale(0.4); }
  12% { opacity: 1; }
  70% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--bit-dx), calc(var(--bit-dy) + 12%)) rotate(calc(var(--bit-angle) + 220deg)) scale(1); }
}
/* 雷: 盤の上の端から詰ませた升へ落ちる稲妻と、升の輪。 */
.finish-fx__bolt {
  inset: 0;
  width: 100%;
  height: 100%;
}
.finish-fx__bolt polyline {
  fill: none;
  stroke: #eef6ff;
  stroke-width: 4;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  filter: drop-shadow(0 0 2px rgba(23, 38, 50, 0.9)) drop-shadow(0 0 8px rgba(120, 180, 255, 0.9));
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  animation: finish-fx-bolt var(--fx-ms) ease-out both;
}
.finish-fx--grand .finish-fx__bolt polyline { stroke-width: 6; }
@keyframes finish-fx-bolt {
  0% { stroke-dashoffset: 100; opacity: 1; }
  14% { stroke-dashoffset: 0; opacity: 1; }
  60% { opacity: 0.9; }
  100% { stroke-dashoffset: 0; opacity: 0; }
}
.finish-fx__ring {
  left: var(--fx-x);
  top: var(--fx-y);
  width: 22%;
  aspect-ratio: 1;
  border-radius: 50%;
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.3);
  animation: finish-fx-ring var(--fx-ms) ease-out both;
}
.finish-fx--kaminari .finish-fx__ring { box-shadow: 0 0 0 3px rgba(238, 246, 255, 0.95), 0 0 0 6px rgba(23, 38, 50, 0.6), 0 0 22px 8px rgba(120, 180, 255, 0.8); animation-delay: 120ms; }
.finish-fx--kin .finish-fx__ring { box-shadow: 0 0 0 3px rgba(255, 227, 163, 0.98), 0 0 0 6px rgba(23, 38, 50, 0.65), 0 0 26px 10px rgba(241, 165, 76, 0.75); }
@keyframes finish-fx-ring {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.8); }
}
/* 金: 詰ませた升から回る光の筋。 */
.finish-fx__rays {
  left: var(--fx-x);
  top: var(--fx-y);
  width: 170%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: repeating-conic-gradient(from 0deg, rgba(255, 246, 214, 0.88) 0deg 5deg, rgba(184, 110, 18, 0.5) 5deg 7deg, transparent 7deg 22deg);
  mask-image: radial-gradient(circle, #000 8%, transparent 62%);
  opacity: 0;
  transform: translate(-50%, -50%) rotate(0deg) scale(0.4);
  animation: finish-fx-rays var(--fx-ms) ease-out both;
}
@keyframes finish-fx-rays {
  0% { opacity: 0; transform: translate(-50%, -50%) rotate(0deg) scale(0.4); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(40deg) scale(1); }
}
.finish-fx--kin.finish-fx--grand,
.finish-fx--kin.finish-fx--big {
  box-shadow: inset 0 0 0 4px rgba(255, 227, 163, 0.9), inset 0 0 0 7px rgba(23, 38, 50, 0.5);
  animation: finish-fx-flash var(--fx-ms) ease-out both;
}
@media (prefers-reduced-motion: reduce) {
  /* 動きをなくし、色の変化だけ残す(G:3-2)。 */
  .finish-fx__bit,
  .finish-fx__rays,
  .finish-fx__bolt { display: none; }
  .finish-fx__stroke path { animation: none; stroke-dashoffset: 0; opacity: 0.6; }
  .finish-fx__kanji { animation: finish-fx-flash var(--fx-ms) ease-out both; transform: translate(-50%, -50%); }
  .finish-fx__ring { animation: finish-fx-flash var(--fx-ms) ease-out both; transform: translate(-50%, -50%); }
}
</style>
