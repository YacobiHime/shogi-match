<template>
  <!--
    名人戦(順位戦から名人へ。docs/design/meijin-design.mdの7章)。大会の画面(ShogiTournament.vue)の中に出し、竜王戦と同じ部品の見た目を使う。
    入口: 五重塔と、この期の目標・設定・「出場する」。期の画面: 上の帯、リーグ表(名人戦七番勝負の間は番勝負)、次の一局の枠。結果: 判子と次の期へ。
  -->
  <div class="meijin" data-meijin>
    <!-- 入口 -->
    <div v-if="screen === 'entry'" class="shogi-tournament__stage shogi-tournament__stage--entry meijin__framed" data-meijin-screen="entry">
      <header class="shogi-tournament__topbar meijin__topbar">
        <button type="button" class="shogi-tournament__topbar-back" :aria-label="backLabel" data-meijin-back @click="topBack">
          <span aria-hidden="true">←</span><span class="shogi-tournament__topbar-back-text">{{ backLabel }}</span>
        </button>
        <span class="shogi-tournament__seal" aria-hidden="true">名</span>
        <div class="shogi-tournament__topbar-title">
          <h1 id="shogi-tournament-title">名人戦</h1>
          <p class="shogi-tournament__topbar-sub">{{ career.no ? careerText : "順位戦から名人へ" }}</p>
        </div>
      </header>
      <div class="shogi-tournament__mapwrap">
        <MeijinPagoda :current="entryClass" :holder-name="holderName" :headroom="110" />
        <div class="shogi-tournament__logo" data-meijin-logo>
          <span class="shogi-tournament__seal" aria-hidden="true">名</span>
          <strong>名人戦</strong>
          <span class="shogi-tournament__logo-no">第{{ inProgress ? view?.no : entryNo }}期 {{ PLAY_TRAITS.meijin }}</span>
        </div>
      </div>
      <section class="shogi-tournament__hud" aria-label="エントリー">
        <template v-if="inProgress">
          <p class="shogi-tournament__hud-role">進行中の順位戦</p>
          <p class="shogi-tournament__hud-name">{{ view?.title }} <small>{{ seasonSub }}</small></p>
          <button type="button" class="shogi-tournament__start" data-meijin-continue @click="screen = 'season'">続きから参加する</button>
        </template>
        <template v-else>
          <p class="shogi-tournament__goal-box" data-meijin-goal>
            <small>この期の目標</small><span>{{ entryGoal }}</span>
            <button v-if="lifeGoal" type="button" class="shogi-tournament__goal-next" data-goal-line="meijin" @click="emit('goals')">{{ lifeGoal }}</button>
          </p>
          <!-- やこび姫の一言。2行で切れるので、押すと全部を読める(もう一度押すと戻る。34章)。 -->
          <button type="button" :class="['shogi-tournament__tip-line', 'meijin__tip', { 'meijin__tip--open': tipOpen }]" :aria-expanded="tipOpen" data-meijin-talk @click="tipOpen = !tipOpen">
            <img class="shogi-tournament__tip-face" :src="charaUrl" alt="" draggable="false">
            <span class="shogi-tournament__tip-text">{{ entryTalk }}</span>
            <span class="shogi-tournament__tip-more">{{ tipOpen ? "とじる" : "ぜんぶ" }}</span>
          </button>
          <div class="shogi-tournament__entry-settings">
            <p><small>設定</small><span data-meijin-summary>{{ settingsSummary }}</span></p>
            <button type="button" class="shogi-tournament__sub" data-meijin-change @click="settingsOpen = true">変える</button>
          </div>
          <!-- 自分の代わりに分身を出場させる(docs/design/tournament-relay-design.mdの21章)。期はふつうの期と同じで、「対局する」が「観戦する」になる。 -->
          <button type="button" class="shogi-tournament__sub shogi-tournament__avatar-enter" data-meijin-avatar-enter @click="enter(true)">
            分身を出場させる<small>あなたの能力の分身が指し、中継で観戦する</small>
          </button>
          <button type="button" class="shogi-tournament__start" data-meijin-enter @click="enter()">出場する</button>
        </template>
      </section>

      <div v-if="settingsOpen" class="shogi-tournament__sheet" role="dialog" aria-modal="true" aria-label="設定" data-meijin-settings @click.self="settingsOpen = false">
        <div class="shogi-tournament__sheet-panel shogi-tournament__detail">
          <h2>設定</h2>
          <ul class="shogi-tournament__settings">
            <li v-for="row in settingRows" :key="row.id">
              <button
                type="button"
                class="shogi-tournament__setting"
                :data-meijin-row="row.id"
                :aria-label="`${row.label}: ${row.value}。押すと変更`"
                @click="picker = row.id"
              >
                <span class="shogi-tournament__setting-label">{{ row.label }}</span>
                <span class="shogi-tournament__setting-value">{{ row.value }}<small v-if="row.note">{{ row.note }}</small></span>
                <span class="shogi-tournament__setting-change" aria-hidden="true">変更</span>
              </button>
            </li>
          </ul>
          <button type="button" class="shogi-tournament__sub shogi-tournament__sheet-close" @click="settingsOpen = false">閉じる</button>
        </div>
      </div>
      <PregamePicker
        v-if="pickerConfig"
        :title="pickerConfig.title"
        :sections="pickerConfig.sections"
        :note="pickerConfig.note"
        :action="picker === 'difficulty' ? MEASURE_PICKER_ACTION : null"
        @select="onPick"
        @close="picker = ''"
        @action="picker = ''; emit('measure')"
      />
    </div>

    <!-- 期の画面 -->
    <div v-else-if="screen === 'season' && view" class="shogi-tournament__stage shogi-tournament__stage--meijin" data-meijin-screen="season">
      <header class="shogi-tournament__topbar meijin__topbar">
        <button type="button" class="shogi-tournament__topbar-back" :aria-label="backLabel" data-meijin-back @click="topBack">
          <span aria-hidden="true">←</span><span class="shogi-tournament__topbar-back-text">{{ backLabel }}</span>
        </button>
        <span class="shogi-tournament__seal" aria-hidden="true">名</span>
        <div class="shogi-tournament__topbar-title">
          <h1 id="shogi-tournament-title">{{ view.title }}</h1>
          <p class="shogi-tournament__topbar-sub">{{ seasonSub }}</p>
        </div>
        <!-- ほかの棋士の対局の中継(docs/design/tournament-relay-design.mdの7章)。 -->
        <button v-if="relayAvailable" type="button" class="shogi-tournament__icon-btn shogi-tournament__icon-btn--wide" data-meijin-relay @click="emit('relay', '')">中継</button>
        <!-- 途中で難易度を変える(docs/design/tournament-strength-spread-design.mdの11章) -->
        <WorldDifficultyChip v-if="worldDifficulty !== null" ref="worldChip" :difficulty="worldDifficulty" :choices="difficultyChoices" @change="emit('world-change', $event)" />
      </header>

      <section class="meijin__main" :aria-label="showSeries ? '名人戦七番勝負' : `${view.clsLabel}の順位表`">
        <div class="shogi-tournament__stagehead meijin__head">
          <h2>{{ showSeries ? "名人戦七番勝負" : `${view.clsLabel} 順位戦` }}</h2>
          <!-- 狭い画面では、足場と順位表を同じ場所で切り替える(17-2)。広い画面では両方を出すので、切り替えは出さない。 -->
          <div v-if="climb && !showSeries && !livePanel" class="shogi-tournament__view-switch meijin__switch" role="tablist" aria-label="道のりと順位表の切り替え">
            <button type="button" role="tab" :aria-selected="!tableOpen" data-meijin-view="climb" @click="tableOpen = false">道のり</button>
            <button type="button" role="tab" :aria-selected="tableOpen" data-meijin-view="table" @click="tableOpen = true">順位表</button>
          </div>
          <p data-meijin-goal-line>{{ showSeries ? seriesNote : goalLine }}</p>
        </div>
        <p v-if="view.outlook.text && !showSeries" :class="['meijin__outlook', `meijin__outlook--${view.outlook.status}`]" data-meijin-outlook>
          <b>{{ OUTLOOK_TAG[view.outlook.status] ?? "" }}</b>{{ view.outlook.text }}
        </p>
        <p v-if="view.playoff && !showSeries" class="meijin__outlook" data-meijin-playoff>
          <b>プレーオフ</b>{{ view.playoff.names.join(" → ") }}(順位の下から勝ち抜き)
        </p>
        <RyuoSeries
          v-if="showSeries && seriesShown"
          class="meijin__series"
          :series="[seriesShown]"
          :holder="view.holder"
          :stages="[]"
          :you-name="playerName"
          :next-color="view.pending?.kind === 'finals' ? view.pending.color : ''"
          :defense="view.mode === 'defense'"
          title-name="名人"
          :journey-steps="afterWatch ? undefined : journeySteps ?? undefined"
        />
        <template v-else>
        <MeijinClimb v-if="climb" :class="['meijin__climb', { 'meijin__pane--hidden': tableShown }]" :climb="climb" :animate="climbing" @played="climbing = false" />
        <MeijinLeagueTable
          :class="['meijin__table', { 'meijin__pane--hidden': climb && !tableShown }]"
          :rows="view.rows"
          :rounds="view.rounds"
          :current-round="view.round"
          :lines="view.lines"
          :class-id="view.cls"
          :you-name="playerName"
          :live="liveRows"
          :foe-ids="between.ids"
          @watch="emit('live-open', $event)"
        />
        </template>
      </section>

      <!-- 勝って戻ったときの判子(17-3)。竜王戦の節目と同じ札。押すと閉じ、操作は止めない。 -->
      <button
        v-if="milestoneOpen && milestone"
        type="button"
        :class="['shogi-tournament__milestone', `shogi-tournament__milestone--${milestone.weight}`]"
        role="status"
        aria-live="polite"
        data-milestone
        @click="milestoneOpen = false"
      >
        <span class="shogi-tournament__milestone-seal" aria-hidden="true">{{ milestone.seal }}</span>
        <span class="shogi-tournament__milestone-text">
          <strong>{{ milestone.title }}</strong>
          <small>{{ milestone.sub }}</small>
        </span>
      </button>

      <!-- 分身の回戦の中継ボード(docs/design/tournament-relay-design.mdの22章)。リーグ表の上で、同じ回戦の対局が同時に進む。 -->
      <RelayLivePanel
        v-if="livePanel"
        ref="livePanelEl"
        :panel="livePanel"
        @open="emit('live-open', '')"
        @watch="(key) => emit('live-open', key)"
        @speed="emit('live-speed')"
        @skip="emit('live-skip')"
        @finish="emit('live-finish')"
        @predict="(key, side) => emit('live-predict', key, side)"
      />
      <!-- 自分の出ない番勝負の観戦の最後(23章)。名人の判子と、誰が名人になったか。 -->
      <section v-else-if="afterWatch?.finale" class="shogi-tournament__hud shogi-tournament__finale" aria-label="名人の発表" data-meijin-finale>
        <p class="shogi-tournament__finale-seal" aria-hidden="true">名</p>
        <p v-for="(line, index) in afterWatch.finale.lines" :key="line" :class="['shogi-tournament__finale-line', { 'shogi-tournament__finale-line--crown': index === 0 }]">{{ line }}</p>
        <button type="button" class="shogi-tournament__start" data-meijin-finale-done @click="endAfter">観戦を終える</button>
      </section>
      <section
        v-else-if="view.pending"
        :class="['shogi-tournament__hud', { 'shogi-tournament__hud--boss': view.pending.stakes.boss }]"
        aria-label="次の対局"
        data-pending
        data-meijin-pending
      >
        <div class="shogi-tournament__hud-head">
          <button type="button" class="shogi-tournament__hud-face" :aria-label="`${view.pending.opponent.name}のくわしい情報`" data-meijin-opponent @click="detailOpen = true">
            <img v-if="opponentSprite" :src="opponentSprite" alt="" draggable="false">
            <span v-else :class="`shogi-tournament__hud-face--${opponentTone}`">{{ view.pending.opponent.name.slice(0, 1) }}</span>
          </button>
          <div class="shogi-tournament__hud-info">
            <p class="shogi-tournament__hud-role">
              <span v-if="view.pending.stakes.boss" class="shogi-tournament__boss-tag">山場</span>
              <span v-if="view.pending.opponent.story === 'hanane'" class="shogi-tournament__rival-tag">ライバル</span>
              <span v-else-if="between.rival" class="shogi-tournament__rival-tag shogi-tournament__foe-tag" data-foe-tag>好敵手<small>{{ between.record }}</small></span>
              {{ view.pending.label }}
            </p>
            <p class="shogi-tournament__hud-name">{{ view.pending.opponent.name }} <small>{{ view.pending.opponent.dan }}</small></p>
            <p class="shogi-tournament__hud-chips">
              <span class="shogi-tournament__chip">Lv.{{ view.pending.opponent.level }}</span>
              <span v-if="rankTag(view.pending.opponent.level ?? NaN, userLevel)" class="shogi-tournament__chip" :class="rankTag(view.pending.opponent.level ?? NaN, userLevel) === '格上' ? 'shogi-tournament__chip--rank-up' : 'shogi-tournament__chip--rank-down'" data-rank-tag>{{ rankTag(view.pending.opponent.level ?? NaN, userLevel) }}</span>
              <PowerScouter v-if="!view.spectator" ref="scouter" :opponent-name="view.pending.opponent.name" :opponent-level="view.pending.opponent.level ?? NaN" :user-level="userLevel" :user-name="playerName || 'あなた'" />
              <span v-if="researchChip(view.pending)" class="shogi-tournament__chip shogi-tournament__chip--study">{{ researchChip(view.pending) }}</span>
              <span v-if="favorite" class="shogi-tournament__chip shogi-tournament__chip--opening">{{ favorite }}</span>
              <span v-if="opponentRecord" class="shogi-tournament__chip" data-meijin-opponent-record>{{ opponentRecord }}</span>
              <span class="shogi-tournament__chip">{{ `${view.spectator ? "分身" : "あなた"}が${view.pending.color === "black" ? "先手" : "後手"}` }}</span>
            </p>
          </div>
          <div v-if="view.pending.kind === 'finals' && view.series" class="shogi-tournament__hud-score">
            <strong>{{ view.series.wins.me }}<i>-</i>{{ view.series.wins.them }}</strong>
            <small>第{{ view.series.nextNo }}局</small>
          </div>
        </div>
        <!-- 相手の能力(竜王戦の次の一局と同じ形)。押すと、くわしい情報を開く。 -->
        <button v-if="ability" type="button" class="shogi-tournament__hud-ability" :aria-label="`${view.pending.opponent.name}の能力。押すとくわしく`" data-meijin-ability @click="detailOpen = true">
          <RadarChart class="shogi-tournament__mini-radar" :axes="radarAxes" bare aria-hidden="true" />
          <ul class="shogi-tournament__mini-ranks" aria-hidden="true">
            <li v-for="item in ability.abilities" :key="item.key">
              <span>{{ item.label }}</span>
              <b :class="['player-ability__rank', `player-ability__rank--${item.rank}`]">{{ item.rank }}</b>
            </li>
          </ul>
          <span class="shogi-tournament__mini-specials">
            <span
              v-for="chip in ability.specials.slice(0, 3)"
              :key="chip.id"
              :class="['player-ability__chip', `player-ability__chip--${chip.tier}`]"
            >{{ SPECIAL_MARK[chip.tier] }}{{ chip.label }}</span>
            <span class="shogi-tournament__mini-more">くわしく ›</span>
          </span>
        </button>
        <!-- 広い画面では、空いた高さに相手の得意戦法(使用率)を出す。 -->
        <ul v-if="ability?.openings?.length" class="shogi-tournament__hud-openings" aria-label="相手の得意戦法" data-meijin-openings>
          <li v-for="row in ability.openings.slice(0, 3)" :key="row.id">
            <span>{{ row.label }}</span>
            <span class="shogi-tournament__hud-openings-bar" aria-hidden="true"><span :class="`shogi-tournament__hud-openings-fill--${row.rook}`" :style="{ width: `${Math.max(4, row.share)}%` }" /></span>
            <b>{{ row.share }}%</b>
          </li>
        </ul>
        <button type="button" :class="['shogi-tournament__tip-line', 'meijin__tip', { 'meijin__tip--open': tipOpen }]" :aria-expanded="tipOpen" data-meijin-tip @click="tipOpen = !tipOpen">
          <img class="shogi-tournament__tip-face" :src="charaUrl" alt="" draggable="false">
          <span class="shogi-tournament__tip-text">{{ tipLine }}</span>
          <span class="shogi-tournament__tip-more">{{ tipOpen ? "とじる" : "ぜんぶ" }}</span>
        </button>
        <!-- 分身の期(21章): 「観戦する」はリーグ表の上の回戦の中継ボード(22章)、「結果だけ見る」は待たずに指させて記録する。 -->
        <template v-if="view.spectator">
          <button type="button" class="shogi-tournament__start" data-meijin-watch @click="versusOpen = true">{{ watchText }}</button>
          <button type="button" class="shogi-tournament__sub" data-meijin-watch-skip @click="emit('watch-skip')">結果だけ見る</button>
        </template>
        <button v-else-if="suspendedMoves !== null" type="button" class="shogi-tournament__start shogi-tournament__start--resume" data-meijin-resume @click="emit('resume')">
          対局を再開<small>中断した対局（{{ suspendedMoves }}手目まで）</small>
        </button>
        <button v-else type="button" class="shogi-tournament__start" data-meijin-play @click="versusOpen = true">{{ playText }}</button>
      </section>
      <section v-else-if="view.result" class="shogi-tournament__hud" aria-label="この期の結果">
        <p class="shogi-tournament__hud-role">この期の対局は、すべて終わりました</p>
        <p class="shogi-tournament__hud-name">{{ resultHeadline }} <small>{{ view.result.wins }}勝{{ view.result.losses }}敗</small></p>
        <button type="button" class="shogi-tournament__start" data-meijin-to-result @click="screen = 'result'">結果を見る</button>
      </section>

      <RyuoVersus
        v-if="versusOpen && view.pending"
        :asset-base-url="assetBaseUrl"
        :label="view.pending.label"
        :you="view.pending.color === 'white' ? 'white' : 'black'"
        :rating-text="ratingText"
        :you-name="playerName"
        :opponent="versusOpponent"
        :win="view.pending.stakes.vs"
        :boss="view.pending.stakes.boss"
        :opening="view.pending.kind === 'finals' && view.series?.nextNo === 1"
        @done="startPlay"
      />
      <div v-if="detailOpen && view.pending" class="shogi-tournament__sheet" role="dialog" aria-modal="true" aria-label="相手のくわしい情報" @click.self="detailOpen = false">
        <div class="shogi-tournament__sheet-panel shogi-tournament__detail">
          <h2>{{ view.pending.opponent.name }} <small>{{ view.pending.opponent.dan }}</small></h2>
          <!-- 名簿にいる棋士は、名鑑のくわしい情報と同じ中身(docs/design/player-world-note-design.mdの3-5)。 -->
          <RosterMemberDetail v-if="opponentBookMember" :member="opponentBookMember" :ability="ability" data-meijin-opponent-book />
          <PlayerAbilityPanel v-else-if="ability" :view="ability" />
          <!-- 相手のこの期の対局を、中継で見て対策を考える。 -->
          <button
            v-if="relayAvailable"
            type="button"
            class="shogi-tournament__sub relay-open"
            data-meijin-opponent-relay
            @click="detailOpen = false; emit('relay', view.pending.opponentId)"
          >{{ view.pending.opponent.name }}さんの対局を見る</button>
          <button type="button" class="shogi-tournament__sub shogi-tournament__sheet-close" @click="detailOpen = false">閉じる</button>
        </div>
      </div>
    </div>

    <!-- 最終局の一斉対局(17-4)。自分の最終局を指して戻ったときだけ。 -->
    <div v-else-if="screen === 'final' && view && finalDay" class="shogi-tournament__stage shogi-tournament__stage--meijin" data-meijin-screen="final">
      <header class="shogi-tournament__topbar meijin__topbar">
        <button type="button" class="shogi-tournament__topbar-back" :aria-label="backLabel" data-meijin-back @click="topBack">
          <span aria-hidden="true">←</span><span class="shogi-tournament__topbar-back-text">{{ backLabel }}</span>
        </button>
        <span class="shogi-tournament__seal" aria-hidden="true">名</span>
        <div class="shogi-tournament__topbar-title">
          <h1 id="shogi-tournament-title">{{ view.title }}</h1>
          <p class="shogi-tournament__topbar-sub">{{ view.clsLabel }} 最終局</p>
        </div>
      </header>
      <MeijinFinalDay :day="finalDay" :next-text="finalNextText" :asset-base-url="assetBaseUrl" @done="leaveFinalDay" />
    </div>

    <!-- 結果 -->
    <div v-else-if="screen === 'result' && view?.result" class="shogi-tournament__stage shogi-tournament__stage--entry meijin__framed" data-meijin-screen="result">
      <header class="shogi-tournament__topbar meijin__topbar">
        <button type="button" class="shogi-tournament__topbar-back" :aria-label="backLabel" data-meijin-back @click="topBack">
          <span aria-hidden="true">←</span><span class="shogi-tournament__topbar-back-text">{{ backLabel }}</span>
        </button>
        <span class="shogi-tournament__seal" aria-hidden="true">名</span>
        <div class="shogi-tournament__topbar-title">
          <h1 id="shogi-tournament-title">名人戦</h1>
          <p class="shogi-tournament__topbar-sub">{{ view.title }}の結果</p>
        </div>
      </header>
      <div class="shogi-tournament__mapwrap">
        <MeijinPagoda :current="entryClass" :from="pagodaFrom" :holder-name="holderName" :headroom="110" @landed="onPagodaLanded" />
        <div class="shogi-tournament__logo">
          <span class="shogi-tournament__seal" aria-hidden="true">名</span>
          <strong>{{ view.title }}</strong>
        </div>
      </div>
      <section class="shogi-tournament__hud" aria-label="この期の結果" data-meijin-result>
        <p class="meijin__stamp" :class="`meijin__stamp--${view.result.outcome}`" data-meijin-stamp>{{ resultHeadline }}</p>
        <p class="shogi-tournament__hud-name">{{ view.clsLabel }} <small>{{ view.result.wins }}勝{{ view.result.losses }}敗{{ view.result.place ? `・${view.result.place}位` : "" }}</small></p>
        <!-- 途中で棄権した期(docs/design/tournament-withdraw-design.md)。 -->
        <p v-if="view.result.withdrawn" class="shogi-tournament__hint" data-withdrawn>途中で棄権しました（不戦敗{{ view.result.forfeits }}局）。</p>
        <p class="meijin__record" aria-label="今期の成績">
          <i v-for="game in view.userGames" :key="`${game.kind}-${game.round}`" :class="game.win ? 'is-win' : 'is-loss'">{{ game.win ? "○" : "●" }}</i>
        </p>
        <p class="shogi-tournament__goal-box"><small>次の期</small><span>{{ nextText }}</span></p>
        <!-- 自分の出ない番勝負(A級プレーオフ・名人戦七番勝負)を1局ずつ観戦する(23章)。 -->
        <button v-if="afterCount" type="button" class="shogi-tournament__sub relay-open" data-meijin-watch-after @click="startAfter">
          名人戦の番勝負を観戦<small>{{ afterRevealed >= afterCount ? "見届けた" : `${afterCount}局` }}</small>
        </button>
        <button type="button" class="shogi-tournament__start" data-meijin-next @click="emit('ceremony')">表彰式へ</button>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { RivalView } from "../../composables/match/useRivals";
import { researchChip } from "../../core/events/opponent-memory.mjs";
import { difficultyName, difficultyOptions, rankTag } from "../../core/world/tournament-world.mjs";
import { computed, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import MeijinPagoda from "./MeijinPagoda.vue";
import MeijinClimb from "./MeijinClimb.vue";
import MeijinFinalDay from "./MeijinFinalDay.vue";
import MeijinLeagueTable, { type LeagueRow, type LiveRow } from "./MeijinLeagueTable.vue";
import RelayLivePanel, { type LivePanelView } from "../relay/RelayLivePanel.vue";
import RyuoSeries, { type SeriesView } from "./RyuoSeries.vue";
import RyuoVersus from "./RyuoVersus.vue";
import PlayerAbilityPanel from "../parts/PlayerAbilityPanel.vue";
import RosterMemberDetail from "./RosterMemberDetail.vue";
import RadarChart from "../parts/RadarChart.vue";
import WorldDifficultyChip from "./WorldDifficultyChip.vue";
import PowerScouter from "../parts/PowerScouter.vue";
import PregamePicker, { type PickerSection, type PickerValue } from "../parts/PregamePicker.vue";
import { MEASURE_PICKER_ACTION } from "../../core/skill/skill-estimate.mjs";
import { CLASS_LABELS, CLASS_RULES, MEIJIN_OUTCOME_TEXT, MEIJIN_SCALES, meijinGoalLine, meijinScale } from "../../core/events/meijin.mjs";
import { PLAY_TRAITS } from "../../core/events/play-traits.mjs";
import { meijinClimb } from "../../core/events/meijin-climb.mjs";
import { meijinFinalDay } from "../../core/events/meijin-final-day.mjs";
import { meijinMilestone } from "../../core/events/meijin-milestone.mjs";
import { createMoveSoundPlayer } from "../../core/effects/move-sound";
import { GROUP_MEAN_RATING, WORLD_BASE_RATING } from "../../core/events/ryuo/ryuo-strength.mjs";
import { HANANE_SPRITE } from "../../core/events/ryuo/ryuo-story.mjs";
import { LEARNING_ASSIST_LIMITS } from "../../core/match/learning-setup.mjs";
import { BYOYOMI_CHOICES, byoyomiLabel, byoyomiSeconds } from "../../core/match/byoyomi.mjs";
import { memberAbilityView, memberProfile } from "../../core/events/ryuo/ryuo-book.mjs";

type Brief = { id: string; name: string; dan: string; level: number; story?: string | null; character?: { attack: number } | null; style?: { label?: string } | null; repertoire?: unknown };
type Pending = {
  kind: string; round: number; opponentId: string; color: string; label: string; style: { label?: string } | null;
  opponent: Brief; stakes: { outlook: string; text: string; vs: string; boss: boolean };
};
export type MeijinView = {
  no: number; title: string; mode: string; cls: string; clsLabel: string; phase: string; round: number; rounds: number;
  lines: { promote: number; point: number; relegate: number }; rows: LeagueRow[];
  me: { wins: number; losses: number; place: number } | null;
  outlook: { status: string; text: string };
  pending: Pending | null; holder: Brief | null;
  playoff: { names: string[] } | null; series: SeriesView | null;
  userGames: { kind: string; round: number; win: boolean }[];
  result: { cls: string; wins: number; losses: number; place: number | null; outcome: string; withdrawn?: boolean; forfeits?: number } | null;
  resultSeen: boolean;
  settings: Settings;
  spectator?: boolean;
};
type Settings = { recommended?: boolean; difficulty: number; scale: string; coachLevel: string; hintLimit: number; undoLimit: number; byoyomi: number; watch?: boolean };

const props = defineProps({
  /** 期・挑戦の途中のいまの難易度の番号(途中で変える札に出す。なければnull。docs/design/tournament-strength-spread-design.mdの11章)。 */
  worldDifficulty: { type: Number as PropType<number | null>, default: null },
  view: { type: Object as PropType<MeijinView | null>, default: null },
  /** 次の相手の、前の対局の研究か覚え書きの1行(なければ空。docs/design/opponent-memory-design.mdの5章)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  memoryTip: { type: Function as PropType<(pending: any) => string>, default: () => "" },
  /** 次の相手との間柄(好敵手か・通算成績・札の1行。docs/design/rival-design.md)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rivalView: { type: Function as PropType<(pending: any, event: "ryuo" | "meijin") => RivalView>, default: () => ({ ids: [], rival: false, record: "", tip: "", ahead: "", vsUser: null }) },
  /** 期の保存の形。今期の足場・節目の判子・最終局の一斉対局(docs/design/meijin-design.mdの17章)を、ここから読む。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  season: { type: Object as PropType<any>, default: null },
  /** 自分の対局のあとの、同じ回戦の中継ボードを見ている(35章)。見終わって期が進むまで、足場と判子を待つ。 */
  waiting: { type: Boolean, default: false },
  /** 棋士の名簿(名鑑と同じもの)。次の相手の「くわしく」に名鑑の中身を出す。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: { type: Object as PropType<any>, default: null },
  career: { type: Object as PropType<{ no: number; best: string; titles: number; eternal: boolean; history?: unknown[] }>, required: true },
  /** 次の期(か進行中の期)のプレイヤーのクラス。名人ならmeijin。 */
  entryClass: { type: String as PropType<"C2" | "C1" | "B2" | "B1" | "A" | "meijin">, default: "C2" },
  entryNo: { type: Number, default: 1 },
  /** 羽音のいまの順位戦のクラス。同じクラスのときだけ「羽音さんも同じクラスだよ」と言う。 */
  rivalClass: { type: String, default: "" },
  holderName: { type: String, default: "" },
  defaultDifficulty: { type: Number, default: 9 },
  /** 世界の物差しが決まっているか(core/world/tournament-world.mjs)。決まっていれば、defaultDifficultyは「いつもの世界」の番号。 */
  usualWorld: { type: Boolean, default: false },
  /** 保存した世界の物差し(難易度の選択肢の強さの目安に使う)。 */
  world: { type: Object as PropType<{ level: number; difficulty: number; playerLevel: number; at: number } | null>, default: null },
  /** いまの棋力からのおすすめの番号。 */
  recommendedDifficulty: { type: Number as PropType<number | null>, default: null },
  /** プレイヤーの棋力(Lv)。次の相手の「格上」「格下」の札に使う。 */
  userLevel: { type: Number, default: NaN },
  lastSettings: { type: Object as PropType<Partial<Settings> | null>, default: null },
  assetBaseUrl: { type: String, default: "." },
  playerName: { type: String, default: "あなた" },
  ratingText: { type: String, default: "" },
  suspendedMoves: { type: Number as PropType<number | null>, default: null },
  /** 対局から戻ったとき。進行中の期の画面を直接開く(大会の選択から来たときは、入口の五重塔から)。 */
  openSeason: { type: Boolean, default: false },
  /** 対局から戻ってきた(足場を登る・判子・最終局の一斉対局を1回だけ見せる)。 */
  fromGame: { type: Boolean, default: false },
  /** 対局中継を見られる(棋譜を作るエンジンがある)。 */
  relayAvailable: { type: Boolean, default: false },
  /** 分身の回戦の中継ボードの欄(22章)。ボードを見ていないときはnull。 */
  livePanel: { type: Object as PropType<LivePanelView | null>, default: null },
  /** リーグ表の行ごとの、いま指している対局(棋士のidごと)。 */
  liveRows: { type: Object as PropType<Record<string, LiveRow>>, default: () => ({}) },
  /** 出す七番勝負(まだ見ていない局を伏せた形。23章)。なければview.series。 */
  seriesView: { type: Object as PropType<SeriesView | null>, default: null },
  /** 自分の出ない番勝負の観戦のようす(23章)。観戦していなければnull。 */
  afterWatch: { type: Object as PropType<{ finale: { lines: string[] } | null; showSeries: boolean } | null>, default: null },
  /** 観戦できる番勝負の局の数と、見届けた数。 */
  afterCount: { type: Number, default: 0 },
  afterRevealed: { type: Number, default: 0 },
  /** 棋士人生の目標(案D)の名人戦の道の次の段の1行。押すと大会の画面が3つの道のシートを開く。 */
  lifeGoal: { type: String, default: "" },
});
const worldChip = ref<{ goBack: () => boolean } | null>(null);
/** 棋力スカウター(docs/design/power-scouter-design.md)。戻る操作で先に閉じる。 */
const scouter = ref<{ goBack: () => boolean } | null>(null);
const emit = defineEmits<{
  /** 途中で難易度を変えた(番号)。 */
  "world-change": [difficulty: number];
  /** 難易度のシートの「棋力を測る」(docs/design/first-play-design.mdの13章)。 */
  measure: [];
  enter: [settings: Settings];
  play: [];
  resume: [];
  "result-seen": [];
  /** 棋士人生の目標のシートを開く(案D)。 */
  goals: [];
  back: [];
  /** 結果の「表彰式へ」。賞状は大会の画面が出し、終えたら大会の選択へ。 */
  ceremony: [];
  /** 対局中継の一覧を開く(棋士のidを渡すと、その棋士の対局だけ)。 */
  relay: [playerId: string];
  /** 分身の期の「観戦する」(VS画面のあと)・「結果だけ見る」(21章)。 */
  watch: [];
  "watch-skip": [];
  /** 回戦の中継ボード(22章): 対局の中継を開く(鍵が空なら分身の対局)・速さ・結果まで進める・この回戦の結果へ。 */
  "live-open": [key: string];
  "live-speed": [];
  "live-skip": [];
  "live-finish": [];
  /** 勝敗の予想(24-1)。 */
  "live-predict": [key: string, side: "black" | "white"];
  /** 自分の出ない番勝負の観戦を始める・終える(23章)。 */
  "watch-after": [];
  "watch-after-end": [];
}>();

const charaUrl = computed(() => `${props.assetBaseUrl}/characters/yakobihime-mini.webp?v=4`);
const inProgress = computed(() => Boolean(props.view && !props.view.result));
/**
 * 画面は3つで、入口(五重塔)が名人戦の中の起点。期の画面と結果は入口の1つ先で、左上の戻るは入口へ、
 * 入口の戻るは大会の選択へ(どの画面も同じ場所に、行き先を書いた戻るを置く。docs/design/meijin-design.mdの15章)。
 */
const screen = ref<"entry" | "season" | "final" | "result">(
  props.view?.result && !props.view.resultSeen ? "result" : props.openSeason && props.view && !props.view.result ? "season" : "entry",
);
const backLabel = computed(() => "戻る");
/** 左上の戻る。入口なら大会の選択へ、ほかは入口へ。 */
function topBack() {
  if (screen.value === "entry") {
    emit("back");
    return;
  }
  // 番勝負の観戦中(23章)は、観戦を終えて結果の画面へ。
  if (props.afterWatch) {
    endAfter();
    return;
  }
  // 一斉対局(17-4)は、結果か期の画面の手前の1回だけの場面。戻るは先へ進む。
  if (screen.value === "final") {
    leaveFinalDay();
    return;
  }
  if (screen.value === "result") emit("result-seen");
  screen.value = "entry";
}

// ---- 今期の足場・節目の判子・最終局の一斉対局(docs/design/meijin-design.mdの17章)
const climb = computed(() => meijinClimb(props.season));
const milestone = computed(() => meijinMilestone(props.season));
const finalDay = computed(() => meijinFinalDay(props.season));
/** 狭い画面で、足場の代わりに順位表を出しているか。同じ回戦の中継ボードは表の上で進むので、そのあいだは表。 */
const tableOpen = ref(false);
const tableShown = computed(() => tableOpen.value || Boolean(props.livePanel));
/** 足場の駒を、前の段から動かす。 */
const climbing = ref(false);
const milestoneOpen = ref(false);
const sounds = createMoveSoundPlayer(() => props.assetBaseUrl);
const arrivalTimers: ReturnType<typeof setTimeout>[] = [];
const playedCount = computed(() => props.season?.userGames?.length ?? 0);
/** 対局を1つ終えて戻った(中継ボードがあれば、見終わったあと)。最終局なら一斉対局、期が終われば結果、ほかは足場を登る。 */
function arrive() {
  if (finalDay.value) {
    screen.value = "final";
    return;
  }
  if (props.view?.result) {
    if (!props.season?.spectator) screen.value = "result";
    return;
  }
  screen.value = "season";
  tableOpen.value = false;
  const last = props.season?.userGames?.at(-1);
  climbing.value = last?.kind === "league";
  milestoneOpen.value = Boolean(milestone.value);
  if (milestoneOpen.value) {
    arrivalTimers.push(setTimeout(() => sounds.play("stamp"), 630), setTimeout(() => { milestoneOpen.value = false; }, 3200));
  } else if (climbing.value && last?.win) arrivalTimers.push(setTimeout(() => sounds.play("climb"), 350));
}
onMounted(() => {
  if (props.fromGame && !props.waiting && playedCount.value) arrive();
});
watch(() => [props.season?.id, playedCount.value] as const, ([id, count], [beforeId, before]) => {
  if (id === beforeId && count === before + 1) arrive();
});
onBeforeUnmount(() => arrivalTimers.forEach(clearTimeout));
const finalNextText = computed(() => (props.view?.pending?.kind === "playoff" ? "プレーオフへ" : props.view?.pending ? "名人戦七番勝負へ" : "結果へ"));
function leaveFinalDay() {
  screen.value = props.view?.result ? "result" : "season";
}
/** 結果の五重塔で、駒が登り(下り)はじめる階(17-5)。見終えた期は動かさない。 */
const pagodaFrom = computed<"C2" | "C1" | "B2" | "B1" | "A" | "meijin" | "">(() => {
  const view = props.view;
  if (!view?.result || view.resultSeen) return "";
  return view.mode === "defense" ? "meijin" : view.cls as "C2" | "C1" | "B2" | "B1" | "A";
});
/** 登って着いたときだけ、判子の音を鳴らす(下りたときは鳴らさない)。 */
function onPagodaLanded(up: boolean) {
  if (up) sounds.play("stamp");
}

// ---- 入口と設定
const settingsOpen = ref(false);
const picker = ref("");
// 世界の物差しが決まっていれば、いつもの世界(竜王戦と共有)。なければ、前の期に手動で選んだ番号か、おすすめ。
const difficulty = ref(props.usualWorld || props.lastSettings?.recommended !== false ? props.defaultDifficulty : props.lastSettings.difficulty ?? props.defaultDifficulty);
// おすすめを選んでいた場合は、次の期も新しい棋力に合わせる。手動で選んだ番号は保つ。
watch(() => props.defaultDifficulty, (next, previous) => {
  if (difficulty.value === previous) difficulty.value = next;
});
const scale = ref(props.lastSettings?.scale ?? "full");
const coachLevel = ref(props.lastSettings?.coachLevel ?? "detailed");
const hintLimit = ref(props.lastSettings?.hintLimit ?? 3);
const undoLimit = ref(props.lastSettings?.undoLimit ?? 3);
const byoyomi = ref(byoyomiSeconds(props.lastSettings));
const COACH_OPTIONS = [
  { value: "off", label: "なし" },
  { value: "encourage", label: "応援のみ" },
  { value: "detailed", label: "詳しい助言" },
];
const assistText = (value: number) => LEARNING_ASSIST_LIMITS.find((item) => item.value === value)?.label ?? String(value);
const entryRounds = computed(() => {
  const cls = props.entryClass === "meijin" ? "A" : props.entryClass;
  return meijinScale(scale.value).rounds ?? CLASS_RULES[cls].rounds;
});
const entryGoal = computed(() => meijinGoalLine(props.entryClass === "meijin" ? null : props.entryClass, entryRounds.value));
const entryTalk = computed(() => {
  // 羽音が本当に同じクラスにいるときだけ、一言添える(羽音が昇級したあとも「同じクラス」と言わない)。
  const rival = props.rivalClass && props.rivalClass === props.entryClass ? "！ 羽音さんも同じクラスだよ！" : "";
  switch (props.entryClass) {
    case "C2": return `新四段はC級2組からスタートだよ！ 同じ勝ち数なら順位が上の人が有利、1勝でも多く積もう${rival}`;
    case "A": return `A級は10人の総当たりだよ！ 1位で名人挑戦、将棋界でいちばん熱い1年だね${rival}`;
    case "meijin": return props.rivalClass === "A" ? "名人としてA級を制した挑戦者を迎え撃とう！ A級には羽音さんもいるよ！" : "名人として、A級を制した挑戦者を迎え撃とう！";
    default: return `${CLASS_LABELS[props.entryClass]}だよ！ 1つずつ登っていけば、きっと名人に届くよ${rival}`;
  }
});
const careerText = computed(() => {
  const best = props.career.best === "meijin" ? "名人" : CLASS_LABELS[props.career.best as keyof typeof CLASS_LABELS] ?? "";
  return `参加${props.career.history?.length ?? props.career.no}期・最高 ${best}${props.career.titles ? `・名人${props.career.titles}期` : ""}${props.career.eternal ? "・永世名人" : ""}`;
});
const settingsSummary = computed(() => [
  `難易度 ${difficultyName(difficulty.value)}`,
  `規模 ${meijinScale(scale.value).label}`,
  `助言 ${COACH_OPTIONS.find((item) => item.value === coachLevel.value)?.label ?? ""}`,
  ...(byoyomi.value ? [`秒読み${byoyomiLabel(byoyomi.value)}`] : []),
].join("・"));
const settingRows = computed(() => [
  {
    id: "difficulty", label: "難易度", value: difficultyName(difficulty.value),
    note: difficultyChoices.value.find((option) => option.value === difficulty.value)?.description ?? "",
  },
  { id: "scale", label: "規模", value: meijinScale(scale.value).label, note: `1期 ${entryRounds.value}局` },
  { id: "coach", label: "やこび姫の助言", value: COACH_OPTIONS.find((item) => item.value === coachLevel.value)?.label ?? "", note: "" },
  { id: "assist", label: "閃き・待った", value: `閃き${assistText(hintLimit.value)}・待った${assistText(undoLimit.value)}`, note: "" },
  { id: "byoyomi", label: "秒読みの演出", value: byoyomiLabel(byoyomi.value), note: byoyomi.value ? "0秒になっても負けにはならない" : "" },
]);
/** 強さの目安のいちばん上(名簿でいちばん強い棋士。竜王戦の強さの山と同じ)。 */
const TOP_RATING = 2130;
/** 難易度の選択肢(竜王戦と同じ世界。番号ごとにC級2組と名人の段級位。docs/design/tournament-strength-spread-design.mdの8・9章)。 */
const difficultyChoices = computed(() => difficultyOptions({
  stored: props.world, playerLevel: props.userLevel, base: WORLD_BASE_RATING,
  bottom: { label: "C級2組", rating: GROUP_MEAN_RATING[6] }, top: { label: "名人", rating: TOP_RATING },
  recommended: props.recommendedDifficulty ?? props.defaultDifficulty,
}));
const pickerConfig = computed<{ title: string; sections: PickerSection[]; note: string } | null>(() => {
  const single = (title: string, key: string, value: PickerValue, options: { value: PickerValue; label: string; description?: string }[], note = "") => (
    { title, note, sections: [{ key, value, groups: [{ options }] }] }
  );
  switch (picker.value) {
    case "difficulty":
      return single("難易度", "difficulty", difficulty.value, difficultyChoices.value,
        "数字が大きいほど、相手が強くなるよ。いちばん上の「本物」は、実際の大会と同じ強さ。世界は竜王戦・名人戦と同じだよ。");
    case "scale":
      return single("規模", "scale", scale.value, MEIJIN_SCALES.map((item) => ({
        value: item.id, label: item.label, description: item.rounds ? `1期${item.rounds}局` : "C級10局・B級1組12局・A級9局",
      })), "昇級と降級の人数は変わらないよ。局数が少ないほど、1敗が重くなる。");
    case "coach":
      return single("やこび姫の助言", "coach", coachLevel.value, COACH_OPTIONS);
    case "byoyomi":
      return single("秒読みの演出", "byoyomi", byoyomi.value, BYOYOMI_CHOICES.map((item) => ({ value: item.value, label: item.label })), "10秒から音で知らせるよ。0秒になっても負けにはならないよ。");
    case "assist":
      return {
        title: "閃き・待った",
        note: "",
        sections: [
          { key: "hint", label: "閃き", value: hintLimit.value, groups: [{ options: LEARNING_ASSIST_LIMITS.map((item) => ({ value: item.value, label: item.label })) }] },
          { key: "undo", label: "待った", value: undoLimit.value, groups: [{ options: LEARNING_ASSIST_LIMITS.map((item) => ({ value: item.value, label: item.label })) }] },
        ],
      };
    default:
      return null;
  }
});
function onPick(key: string, value: PickerValue) {
  if (key === "difficulty") difficulty.value = Number(value);
  else if (key === "scale") scale.value = String(value);
  else if (key === "coach") coachLevel.value = String(value);
  else if (key === "hint") hintLimit.value = Number(value);
  else if (key === "undo") undoLimit.value = Number(value);
  else if (key === "byoyomi") byoyomi.value = Number(value);
  if ((pickerConfig.value?.sections.length ?? 0) <= 1) picker.value = "";
}
/** 出場する。watchなら分身を出場させる(21章)。 */
function enter(watch = false) {
  emit("enter", { difficulty: difficulty.value, scale: scale.value, coachLevel: coachLevel.value, hintLimit: hintLimit.value, undoLimit: undoLimit.value, byoyomi: byoyomi.value, watch });
  settingsOpen.value = false;
  screen.value = "season";
}

// ---- 期の画面
const OUTLOOK_TAG: Record<string, string> = { clinched: "決定", self: "自力", others: "他力", out: "" };
const seriesShown = computed(() => props.seriesView ?? props.view?.series ?? null);
/**
 * リーグ表の代わりに七番勝負を出すか。自分が指す七番勝負と、A級の期(と名人の防衛の期)の終わり。
 * 番勝負の観戦(23章)では、いまの局が七番勝負のとき。A級でない期の終わりは、ふだんはリーグ表。
 */
const showSeries = computed(() => {
  if (props.afterWatch) return props.afterWatch.showSeries && Boolean(seriesShown.value);
  const view = props.view;
  if (!seriesShown.value || !view) return false;
  return view.phase === "title" || (view.phase === "done" && (view.cls === "A" || view.mode === "defense"));
});
/** 番勝負の観戦を始める(期の画面へ)・終える(結果の画面へ)。 */
function startAfter() {
  screen.value = "season";
  emit("watch-after");
}
function endAfter() {
  screen.value = "result";
  emit("watch-after-end");
}
// 大会の画面が観戦を終えたとき(戻る操作など)は、結果の画面へ戻す。
watch(() => props.afterWatch, (now, before) => {
  if (!now && before && screen.value === "season" && props.view?.result) screen.value = "result";
});
const goalLine = computed(() => (props.view ? meijinGoalLine(props.view.cls, props.view.rounds) : ""));
const seasonSub = computed(() => {
  const view = props.view;
  if (!view) return "";
  if (view.mode === "defense") return "名人の防衛戦";
  return `${view.clsLabel} ${Math.min(view.round + (view.pending ? 1 : 0), view.rounds)}/${view.rounds}局${view.me ? `・${view.me.wins}勝${view.me.losses}敗` : ""}`;
});
const seriesNote = computed(() => {
  if (props.afterWatch) return "A級の1位が名人に挑む。先に4勝で名人";
  return props.view?.mode === "defense" ? "A級の1位を迎えて、名人を守ろう。先に4勝で防衛" : "A級1位として、名人に挑む。先に4勝で名人";
});
const journeySteps = computed(() => {
  const view = props.view;
  if (!view) return null;
  if (view.mode === "defense") return [{ key: "group", label: "順位戦", record: "—", note: "名人は指さない", state: "watch" }];
  return [{ key: "group", label: "A級順位戦", record: `${view.me?.wins ?? 0}勝${view.me?.losses ?? 0}敗`, note: "1位で挑戦", state: "done" }];
});
const ability = computed(() => memberAbilityView(props.view?.pending?.opponent ?? null));
/** 次の相手との間柄(好敵手か・通算成績)。 */
const between = computed(() => props.rivalView(props.view?.pending, "meijin"));
/** 次の相手を名簿から引いた、名鑑のくわしい情報の形。名簿にいなければnull。 */
const opponentBookMember = computed(() => {
  const id = props.view?.pending?.opponentId ?? props.view?.pending?.opponent?.id;
  const member = id ? props.roster?.players?.[id] : null;
  return member ? memberProfile(props.roster, member) : null;
});
const radarAxes = computed(() => (ability.value?.abilities ?? []).map(({ key, label, value }) => ({ key, label, value })));
const SPECIAL_MARK: Record<string, string> = Object.freeze({ gold: "★", blue: "＋", red: "−" });
/** 次の相手の今期の成績(リーグ表の行から)。 */
const opponentRecord = computed(() => {
  const row = props.view?.pending?.kind === "league" ? props.view.rows.find((item) => item.next) : null;
  return row ? `今期 ${row.wins}勝${row.losses}敗` : "";
});
const favorite = computed(() => ability.value?.openings?.[0] ? `${ability.value.openings[0].label} ${ability.value.openings[0].share}%` : props.view?.pending?.opponent?.style?.label ?? "");
const opponentTone = computed(() => {
  const attack = props.view?.pending?.opponent?.character?.attack ?? 0;
  return attack >= 0.25 ? "attack" : attack <= -0.25 ? "defense" : "balance";
});
const opponentSprite = computed(() => (
  props.view?.pending?.opponent?.story === "hanane" ? `${props.assetBaseUrl}/characters/${HANANE_SPRITE.file}?v=${HANANE_SPRITE.version}` : ""
));
const tipLine = computed(() => {
  const pending = props.view?.pending;
  if (!pending) return "";
  const memory = props.memoryTip(pending);
  if (memory) return memory;
  if (between.value.tip) return between.value.tip;
  if (pending.opponent.story === "hanane") return "羽音さんとの対決だよ！ 昇級争いの大事な一番、序盤でリードしよう！";
  if (pending.kind === "playoff") return "プレーオフは一発勝負だよ！ 勝てば名人挑戦が決まるよ！";
  if (pending.kind === "finals") return "名人戦七番勝負だよ！ 一局ずつ、自分の将棋を出し切ろう！";
  if (between.value.ahead) return between.value.ahead;
  const status = props.view?.outlook.status;
  const aim = status === "self" ? "このまま勝ち続ければ自力昇級だよ！" : status === "clinched" ? "昇級はもう決まってるよ！ 順位を上げて来期に弾みをつけよう！" : status === "out" ? "1勝でも多く取って、来期の順位を上げておこう！" : "まずは目の前の1勝だよ！ ほかの結果はあとからついてくるよ！";
  return `${favorite.value ? `相手の得意は${favorite.value.split(" ")[0]}。` : ""}${aim}`;
});
const playText = computed(() => (props.view?.pending?.kind === "finals" && props.view.series ? `第${props.view.series.nextNo}局を指す` : "対局する"));
const watchText = computed(() => (props.view?.pending?.kind === "finals" && props.view.series ? `第${props.view.series.nextNo}局を観戦する` : "観戦する"));
const versusOpen = ref(false);
const detailOpen = ref(false);
const versusOpponent = computed(() => {
  const opponent = props.view?.pending?.opponent;
  return {
    name: opponent?.name ?? "", char: opponent?.name.slice(0, 1) ?? "", tone: opponentTone.value, sprite: opponentSprite.value,
    dan: opponent?.dan ?? "", style: favorite.value.split(" ")[0] ?? "", bond: between.value.rival ? `好敵手・通算${between.value.record}` : between.value.record ? `通算${between.value.record}` : "",
  };
});
function startPlay() {
  versusOpen.value = false;
  if (props.view?.spectator) emit("watch");
  else emit("play");
}

// ---- 結果
// 途中で棄権した期は「途中で棄権」(docs/design/tournament-withdraw-design.md)。
const resultHeadline = computed(() => (props.view?.result?.withdrawn
  ? "途中で棄権"
  : MEIJIN_OUTCOME_TEXT[props.view?.result?.outcome as keyof typeof MEIJIN_OUTCOME_TEXT] ?? ""));
const nextText = computed(() => {
  if (props.entryClass === "meijin") return "名人として、防衛戦へ";
  return `${CLASS_LABELS[props.entryClass]}で、第${props.entryNo}期の順位戦`;
});

/** 戻る操作。重ねて開いたものを閉じるか、入口へ戻したら真。入口なら偽(大会の選択へ戻る)。 */
function goBack() {
  // 途中で難易度を変えるシートを先に閉じる(11章)。
  if (worldChip.value?.goBack()) return true;
  if (scouter.value?.goBack()) return true;
  if (picker.value) picker.value = "";
  else if (settingsOpen.value) settingsOpen.value = false;
  else if (detailOpen.value) detailOpen.value = false;
  else if (versusOpen.value) versusOpen.value = false;
  else if (screen.value !== "entry") topBack();
  else return false;
  return true;
}
/** 中継ボードの欄の予想のシート(34章)。開いていれば閉じて真。大会の画面の戻る操作が、中継ボードを終える前に呼ぶ。 */
const livePanelEl = ref<InstanceType<typeof RelayLivePanel> | null>(null);
/** やこび姫の一言を全部出しているか(34章)。画面が変わったら戻す。 */
const tipOpen = ref(false);
watch(() => screen.value, () => { tipOpen.value = false; });
function closeLiveSheet() {
  return Boolean(livePanelEl.value?.closeSheet());
}
defineExpose({ goBack, closeLiveSheet });
</script>

<style>
.shogi-game .meijin { display: contents; }
.shogi-game .meijin__tip--open .shogi-tournament__tip-text { display: block; -webkit-line-clamp: unset; }
/* 上の帯は3つの画面で同じ。戻るは、狭い画面でも行き先の文字を出す(竜王戦の帯より中身が少ない)。 */
.shogi-game .meijin__topbar .shogi-tournament__topbar-back-text { display: inline; }
.shogi-game .shogi-tournament__stage.meijin__framed { grid-template-rows: auto minmax(0, 1fr) auto; grid-template-areas: "top" "map" "hud"; }
/* 期の画面: 上の帯、真ん中にリーグ表(番勝負)、下(横長は右)に次の一局の枠。 */
.shogi-game .shogi-tournament__stage--meijin { grid-template-areas: "top" "map" "hud"; }
.shogi-game .meijin__main {
  grid-area: map;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  min-height: 0;
  padding: 0.6rem;
  background: #1e2d3d;
}
.shogi-game .meijin__table { flex: 1 1 0; }
/* 見出しの行の右に、足場と順位表の切り替え。広い画面では両方を出す(17-2)。 */
.shogi-game .meijin__head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 0.6rem; }
.shogi-game .meijin__head p { grid-column: 1 / -1; }
.shogi-game .meijin__head .meijin__switch { grid-area: auto; z-index: auto; margin: 0; padding: 0.15rem; }
.shogi-game .meijin__head .meijin__switch button { padding: 0 0.8rem; }
.shogi-game .meijin__climb { flex: 1 1 0; }
@media (max-width: 599.98px) {
  .shogi-game .meijin__pane--hidden { display: none; }
}
@media (min-width: 600px) {
  .shogi-game .meijin__head .meijin__switch { display: none; }
  .shogi-game .meijin__climb { flex: 0 0 clamp(8.5rem, 24vh, 14rem); }
}
@media (min-width: 600px) and (max-height: 600px) {
  .shogi-game .meijin__head .meijin__switch { display: flex; }
  .shogi-game .meijin__climb { flex: 1 1 0; }
  .shogi-game .meijin__pane--hidden { display: none; }
}
.shogi-game .meijin__series { flex: 1 1 0; min-height: 0; overflow-y: auto; }
.shogi-game .meijin__outlook {
  margin: 0;
  padding: 0.35rem 0.6rem;
  border-radius: 0.5rem;
  color: #fffcf4;
  background: #172632;
  font-size: 0.85em;
  font-weight: 800;
}
.shogi-game .meijin__outlook b { margin-right: 0.45rem; padding: 0 0.4rem; border-radius: 0.3rem; color: #172632; background: #9fb3c8; }
.shogi-game .meijin__outlook--self b,
.shogi-game .meijin__outlook--clinched b { background: #f1a54c; }
.shogi-game .meijin__outlook--out b { display: none; }
.shogi-game .meijin__stamp {
  justify-self: start;
  align-self: flex-start;
  margin: 0.3rem 0 0.2rem 0.3rem;
  padding: 0.2rem 0.9rem;
  border: 3px solid #fffcf4;
  color: #fffcf4;
  background: #5d6f80;
  box-shadow: 3px 3px 0 #0b1320;
  font-size: 1.5em;
  font-weight: 900;
  rotate: -4deg;
}
.shogi-game .meijin__stamp--promote,
.shogi-game .meijin__stamp--meijin,
.shogi-game .meijin__stamp--defend,
.shogi-game .meijin__stamp--challenger { background: #c4604c; }
.shogi-game .meijin__record { display: flex; flex-wrap: wrap; gap: 0.2rem; margin: 0; font-size: 1.1em; font-weight: 900; }
.shogi-game .meijin__record .is-win { color: #f1a54c; }
.shogi-game .meijin__record .is-loss { color: #8094a8; }
@media (min-width: 900px), (orientation: landscape) and (max-height: 600px) {
  .shogi-game .shogi-tournament__stage--meijin { grid-template-areas: "top top" "map hud"; }
  .shogi-game .shogi-tournament__stage.meijin__framed { grid-template-rows: auto minmax(0, 1fr); grid-template-areas: "top top" "map hud"; }
}
@media (min-width: 1200px) and (min-aspect-ratio: 4/3) {
  .shogi-game .shogi-tournament__stage.shogi-tournament__stage--meijin:not(.shogi-tournament__stage--entry):not(.shogi-tournament__stage--result) {
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: "top top" "map hud";
  }
}
</style>
