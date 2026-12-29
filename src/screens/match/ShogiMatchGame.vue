<template>
  <section
    ref="gameRoot"
    class="shogi-game"
    :class="[
      `shogi-game--${uiLayout}`,
      {
        'shogi-game--analysis': reviewMode && analysisOpen,
        'shogi-game--short': uiShort,
        'shogi-game--narrow': uiNarrow,
        'shogi-game--home': homeOpen,
        'shogi-game--dex-over-match': dexOverMatch,
      },
      matchStage && !homeOpen ? `shogi-game--stage-${matchStage.weight}` : '',
      matchStage?.scenery && !homeOpen ? `shogi-game--scenery-${matchStage.scenery}` : '',
      matchStage?.scenery === 'sky' && !homeOpen ? `shogi-game--sky-${matchSky}` : '',
    ]"
    :style="uiLayoutStyle"
    aria-label="将棋対局"
  >
    <div
      v-if="homeOpen"
      class="shogi-home shogi-home--title"
      :class="homeStage && homeClassic ? ['shogi-home--stage', 'shogi-home--classic', { 'shogi-home--viewing': homeViewing }] : homeStage ? ['shogi-home--stage', 'shogi-home--lobby', `shogi-home--skin-${homeSkin.skin}`, `shogi-home--bg-${homeSkin.bg}`, {
        'shogi-home--wide': homeWide, 'shogi-home--low': homeLow, 'shogi-home--viewing': homeViewing, 'shogi-home--dock': homeWide && homeTab === 'home' && !noteAboveBar,
      }] : ['shogi-home--rail', { 'shogi-home--rail-low': homeShape !== 'wide' }]"
      aria-label="ホーム"
    >
      <!-- 相棒が立つホームの背景(docs/design/home-roadmap-design.mdの9-19)。きせかえで選ぶ。ほかのタブでは暗くする。 -->
      <HomeBackdrop v-if="homeStage" :bg="homeBackdropId" :asset-base-url="assetBaseUrl" :wide="homeWide" :dim="homeTab !== 'home'" :hour="homeHour" :clear="homeTodayShown" />
      <template v-if="!homeStage">
      <span
        v-for="star in HOME_STARS"
        :key="star.id"
        class="shogi-home__star"
        :style="star.style"
        aria-hidden="true"
      ></span>
      <span class="shogi-home__moon" aria-hidden="true"></span>
      </template>
      <!--
        タイトル画面。いまの状態に合った「つぎはこれ」を1枚だけ大きく出し、その下に記録の帯と、
        あそぶ・まなぶ・しらべるの3つの入口を並べる。広い画面ではタイトルとやこび姫を左の列に置く。
        3つの入口は混ぜない(Switchのホーム画面の「種類を分けて配置する」)。区分ごとに1行にして上から積み、
        行の中のタイルは、どの画面でも横1列に並べる(区分を横に並べたり、タイルを折り返したりしない)。
        区分は枠で囲まず(囲むとごちゃつく)、行の上の小さな見出しと余白で分ける。
      -->
      <div v-if="!homeStage" class="shogi-title__hero">
        <h1 class="shogi-title__logo">将棋日々</h1>
        <!-- ホームの相棒(docs/design/jantama-reference-design.mdの22章)。絵と吹き出しを押すと一言話す。吹き出しは1行(一言は20字まで)。 -->
        <p
          class="shogi-title__bubble"
          :class="{ 'shogi-title__bubble--other': homeBubbleOther }"
          aria-live="polite"
          data-home-bubble
          @click="tapHomePartner"
        >
          <span v-if="homeBubbleOther" class="shogi-title__bubble-who" :data-home-bubble-speaker="homeBubbleOther.id">
            <img
              class="shogi-game__partner-face"
              :class="`shogi-game__partner-face--${homeBubbleOther.faceKind}`"
              :src="homeBubbleOther.face"
              alt=""
            ><b>{{ homeBubbleOther.name }}</b>
          </span>{{ homeBubble.text }}
        </p>
        <button
          type="button"
          class="shogi-title__chara-button"
          :class="{ 'shogi-title__chara-button--hop': homeHop }"
          :aria-label="`${homePartnerArt.name}と話す`"
          :data-home-partner="homePartnerId"
          @click="tapHomePartner"
        >
          <img
            class="shogi-title__chara"
            :class="`shogi-title__chara--${homePartnerArt.kind}`"
            :src="homePartnerArt.src"
            alt=""
            aria-hidden="true"
          >
        </button>
      </div>
      <nav class="shogi-title__menu" aria-label="メニュー">
        <!--
          つぎはこれの札。2つ目の入口(香落ち・竜王戦の対策と続き・コツ)は札の中の「はじめる」の右に重ねて置く(札のボタンの中にボタンを入れない)。
          ホームをスマホのブラウザで1画面に収めるため(docs/design/home-roadmap-design.mdの5章)。
        -->
        <div class="shogi-title__panels" :data-home-tab="homeTab">
        <!-- 相棒が立つホーム(縦向きと、高さのある横向き。docs/design/home-roadmap-design.mdの9章・9-19)。形はHomeLobby.vue、ここは値と行き先だけ。 -->
        <div
          v-if="homeStage"
          class="shogi-title__panel"
          :class="{ 'shogi-title__panel--lobby': !homeClassic, 'shogi-title__panel--off': homeTab !== 'home' }"
          :inert="homeTab !== 'home'"
          data-home-panel="home"
        >
          <component
            :is="homeClassic ? HomeClassic : HomeLobby"
            v-bind="homeLobbyView"
            :asset-base-url="assetBaseUrl"
            @talk="tapHomePartner"
            @me="openYakobiNoteAt('summary')"
            @name="openNameDialog"
            @menu="homeMenuOpen = true"
            @next="startHomeNext"
            @sub="startHomeLobbySub"
            @partners="openYakobiNoteAt('collection', 'partners')"
            @dress="setHomeDress"
            @view="(on) => { homeViewing = on; homeDressOpen = false; }"
            @sheet="openTournamentSheet"
            @mode="openHomeMode"
            @banner="openHomeBanner"
            @banner-hold="homeBannerTurn.hold"
            @banner-step="homeBannerTurn.step"
            @cycle="cycleHomePartner"
            @pick="pickHomeDress"
          />
        </div>
        <div v-else class="shogi-title__panel shogi-title__panel--home" :class="{ 'shogi-title__panel--off': homeTab !== 'home' }" :inert="homeTab !== 'home'" data-home-panel="home">
        <div class="shogi-title__next-wrap" :class="{ 'shogi-title__next-wrap--sub': homeNextHasSub }">
        <button
          type="button"
          class="shogi-title__next"
          :data-next="homeNext.id"
          @click="startHomeNext"
        >
          <!-- 強くなる道(docs/design/home-roadmap-design.md)。5つの段のどこにいるかを、つぎはこれの見出しの横に見せる。 -->
          <span class="shogi-title__next-eyebrow">
            <span>つぎはこれ</span>
            <span
              class="shogi-title__road"
              role="img"
              :aria-label="`強くなる道 ${homeRoadmapState.current}/${homeRoadmapState.steps.length}：${homeRoadmapStep.label}`"
              data-home-road
            >
              <i
                v-for="step in homeRoadmapState.steps"
                :key="step.id"
                :class="{ 'is-done': step.done, 'is-current': step.current }"
              >{{ step.done ? "✓" : step.number }}</i>
            </span>
            <span class="shogi-title__goal" data-home-goal>{{ homeGoalView.label }} {{ homeGoalView.note }}</span>
          </span>
          <span class="shogi-title__next-icon" aria-hidden="true">
            <template v-if="homeNext.id === 'resume'">
              <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                <g fill="#f1a54c">
                  <rect x="4" y="2" width="2" height="12" />
                  <rect x="7" y="3" width="2" height="10" />
                  <rect x="9" y="4" width="2" height="8" />
                  <rect x="11" y="5" width="2" height="6" />
                </g>
              </svg>
            </template>
            <template v-else-if="homeNextIcon === 'tournament'">
              <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                <g fill="#f1a54c">
                  <rect x="4" y="2" width="8" height="1" />
                  <rect x="4" y="3" width="8" height="4" />
                  <rect x="2" y="3" width="2" height="1" />
                  <rect x="12" y="3" width="2" height="1" />
                  <rect x="5" y="7" width="6" height="1" />
                  <rect x="7" y="8" width="2" height="3" />
                  <rect x="5" y="11" width="6" height="2" />
                </g>
              </svg>
            </template>
            <template v-else-if="homeNextIcon === 'problems'">
              <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                <g fill="#fffcf4">
                  <rect x="5" y="2" width="6" height="1" />
                  <rect x="4" y="3" width="2" height="2" />
                  <rect x="10" y="3" width="2" height="3" />
                  <rect x="8" y="6" width="3" height="1" />
                  <rect x="7" y="7" width="2" height="3" />
                </g>
                <g fill="#f1a54c">
                  <rect x="7" y="12" width="2" height="2" />
                </g>
              </svg>
            </template>
            <template v-else-if="homeNextIcon === 'tutorial'">
              <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                <g fill="#f1a54c">
                  <rect x="1" y="5" width="14" height="1" />
                  <rect x="3" y="4" width="10" height="1" />
                  <rect x="6" y="3" width="4" height="1" />
                  <rect x="12" y="6" width="1" height="4" />
                </g>
                <g fill="#fffcf4">
                  <rect x="4" y="7" width="8" height="5" />
                  <rect x="3" y="12" width="10" height="1" />
                </g>
                <g fill="#f1a54c">
                  <rect x="6" y="9" width="4" height="1" />
                </g>
              </svg>
            </template>
            <template v-else>
              <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                <g fill="#fffcf4">
                  <rect x="2" y="2" width="12" height="1" />
                  <rect x="2" y="13" width="12" height="1" />
                  <rect x="2" y="2" width="1" height="12" />
                  <rect x="13" y="2" width="1" height="12" />
                  <rect x="5" y="2" width="1" height="12" />
                  <rect x="8" y="2" width="1" height="12" />
                  <rect x="11" y="2" width="1" height="12" />
                  <rect x="2" y="5" width="12" height="1" />
                  <rect x="2" y="8" width="12" height="1" />
                  <rect x="2" y="11" width="12" height="1" />
                </g>
                <g fill="#f1a54c">
                  <rect x="3" y="3" width="2" height="2" />
                  <rect x="12" y="9" width="2" height="2" />
                </g>
              </svg>
            </template>
          </span>
          <span class="shogi-title__next-label">{{ homeNext.label }}</span>
          <small class="shogi-title__next-desc">{{ homeNext.description }}</small>
          <span class="shogi-title__next-go" aria-hidden="true">▶ はじめる</span>
        </button>
        <!-- 立て直しのときだけ、小さな2つ目の入口(香落ちで、連敗したLvに挑む)。主役は上の1枚(docs/design/home-next-adaptive-design.mdの6章)。 -->
        <button
          v-if="homeNextHandicap"
          type="button"
          class="shogi-title__next-sub"
          data-next-handicap
          @click="startQuickMatch({ level: homeNext.handicapLevel, handicapId: homeNext.handicapId?.id ?? 'lance' })"
        >{{ homeNext.handicapId?.label ?? "香落ち" }}でLv.{{ homeNext.handicapLevel }}に挑む</button>
        <!-- 竜王戦の期の途中: 主役でない方(対策か続き)を、小さな2つ目の入口にする(docs/design/home-next-adaptive-design.mdの13-3)。 -->
        <button
          v-if="homeNext.sub"
          type="button"
          class="shogi-title__next-sub"
          :data-next-sub="homeNext.sub.id"
          @click="startHomeNextSub"
        >{{ homeNext.sub.label }}</button>
        </div>

        <!--
          記録の帯の横に、プレイヤー名。押すと名前を入れる札を開く(docs/design/player-name-design.md)。
          入れていなければ「名前を入れる」。名前は盤の名札・対局準備・竜王戦の表とVS画面に出る。
        -->
        <div class="shogi-title__record-row">
        <button
          type="button"
          class="shogi-title__name"
          :class="{ 'shogi-title__name--empty': !playerName }"
          :aria-label="playerName ? `プレイヤー名 ${playerName}。押すと変える` : 'プレイヤー名を入れる'"
          data-player-name
          @click="openNameDialog"
        >
          <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
            <g fill="#f1a54c">
              <rect x="10" y="2" width="2" height="2" />
              <rect x="8" y="4" width="2" height="2" />
              <rect x="6" y="6" width="2" height="2" />
              <rect x="4" y="8" width="2" height="2" />
            </g>
            <g fill="#fffcf4">
              <rect x="12" y="2" width="2" height="2" />
              <rect x="10" y="4" width="2" height="2" />
              <rect x="8" y="6" width="2" height="2" />
              <rect x="6" y="8" width="2" height="2" />
              <rect x="3" y="11" width="2" height="2" />
            </g>
          </svg>
          <span class="shogi-title__name-text">{{ playerName || "名前を入れる" }}</span>
        </button>
        <!-- 記録の帯。いまの棋力と所属を見せ、押すとやこびノートを開く。 -->
        <button type="button" class="shogi-title__record" @click="openYakobiNote">
          <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
            <g fill="#f1a54c">
              <rect x="3" y="1" width="10" height="14" />
            </g>
            <g fill="#fffcf4">
              <rect x="4" y="2" width="8" height="12" />
            </g>
            <g fill="#1d303f">
              <rect x="5" y="10" width="2" height="2" />
              <rect x="8" y="7" width="2" height="5" />
              <rect x="11" y="4" width="1" height="8" />
            </g>
          </svg>
          <span class="shogi-title__record-main">
            <strong>R{{ ratingState.rating }}</strong>
            <span>{{ recommendedStrengthPreset.label.replace(/程度$/, "") }}</span>
            <span v-if="homeAffiliation" class="shogi-title__record-badge">{{ homeAffiliation }}</span>
            <span v-if="homeStreak.current >= 2" class="shogi-title__record-badge shogi-title__record-badge--streak" data-home-streak>続けて{{ homeStreak.current }}日</span>
          </span>
          <span class="shogi-title__record-link"><span class="shogi-title__record-link-head">やこび</span>ノート <span aria-hidden="true">›</span></span>
        </button>
        <!--
          引き継ぎ・同期(docs/design/save-transfer-design.md・docs/design/cloud-sync-design.md)。記録の帯の右に置き、同期の状態は右上の印で見せる
          (緑の点=同期済み・琥珀の「!」=どちらを使うか選ぶ・灰色=止まっている。docs/design/home-roadmap-design.mdの5章)。
          状態の文は読み上げ用に隠して残す。データリセットは引き継ぎのシートのいちばん下から開く。
        -->
        <button type="button" class="shogi-title__sync" data-save-transfer-open :data-sync-status="cloudSyncStatus" @click="openSaveTransfer">
          <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
            <g fill="#fffcf4">
              <rect x="5" y="4" width="4" height="1" />
              <rect x="4" y="5" width="6" height="2" />
              <rect x="9" y="6" width="3" height="1" />
              <rect x="2" y="7" width="12" height="4" />
              <rect x="3" y="11" width="10" height="1" />
            </g>
          </svg>
          <span class="shogi-title__sync-label">引き継ぎ</span>
          <span v-if="homeSyncMark" class="shogi-title__sync-mark" :class="`shogi-title__sync-mark--${homeSyncMark}`" aria-hidden="true" :data-sync-mark="homeSyncMark">{{ homeSyncMark === "choose" ? "!" : "" }}</span>
          <span v-if="cloudSyncStatusText" class="shogi-title__sr" data-sync-status-text>{{ cloudSyncStatusText }}</span>
        </button>
        <!-- 同期の一言は行を増やさず、記録の帯のすぐ下に重ねて数秒出す(押せない札。下のタイルはそのまま押せる)。 -->
        <p v-if="cloudSyncToast" class="shogi-title__sync-toast" role="status" data-sync-toast>{{ cloudSyncToast }}</p>
        </div>

        <!--
          ホームの作り直し(docs/design/home-roadmap-design.mdの6章、案B 下のタブ)。ホームのタブは、つぎはこれ・記録の帯・主役の2枚(大会・物語)・あそぶの3つ。
          まなぶ・しらべるは下のタブ(広い画面は左の列)で切り替える。ノートのタブはやこびノートを開く。
        -->
        <div class="shogi-title__groups">
          <section class="shogi-title__group shogi-title__group--pillars" aria-label="大会と物語" data-home-group="pillars">
            <div class="shogi-title__tiles shogi-title__tiles--pillars">
              <button type="button" class="shogi-title__tile shogi-title__tile--pillar shogi-title__tile--ryuo" :class="homeTileClass('tournament')" data-home-pillar="tournament" @click="openTournamentScreen">
                <span v-if="homeTile('tournament').recommended" class="shogi-title__tile-badge">おすすめ</span>
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#f1a54c">
                    <rect x="4" y="2" width="8" height="1" />
                    <rect x="4" y="3" width="8" height="4" />
                    <rect x="2" y="3" width="2" height="1" />
                    <rect x="12" y="3" width="2" height="1" />
                    <rect x="5" y="7" width="6" height="1" />
                    <rect x="7" y="8" width="2" height="3" />
                    <rect x="5" y="11" width="6" height="2" />
                  </g>
                </svg>
                <span class="shogi-title__label">大会</span>
              </button>
              <button type="button" class="shogi-title__tile shogi-title__tile--pillar shogi-title__tile--story" data-story-tile @click="openStory()">
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#fffcf4">
                    <rect x="1" y="3" width="6" height="10" />
                    <rect x="9" y="3" width="6" height="10" />
                  </g>
                  <g fill="#f1a54c">
                    <rect x="7" y="3" width="2" height="11" />
                    <rect x="1" y="13" width="14" height="1" />
                  </g>
                  <g fill="#1d303f">
                    <rect x="2" y="5" width="4" height="1" />
                    <rect x="2" y="7" width="4" height="1" />
                    <rect x="2" y="9" width="3" height="1" />
                    <rect x="10" y="5" width="4" height="1" />
                    <rect x="10" y="7" width="4" height="1" />
                    <rect x="10" y="9" width="3" height="1" />
                  </g>
                </svg>
                <span class="shogi-title__label">物語</span>
              </button>
            </div>
          </section>
          <section class="shogi-title__group shogi-title__group--play" aria-labelledby="shogi-home-play" data-home-group="play">
            <h2 id="shogi-home-play" class="shogi-title__group-title">あそぶ</h2>
            <div class="shogi-title__tiles shogi-title__tiles--play">
              <button type="button" class="shogi-title__tile" :class="homeTileClass('match')" @click="openMatchSetup('normal')">
                <span v-if="homeTile('match').recommended" class="shogi-title__tile-badge">おすすめ</span>
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#fffcf4">
                    <rect x="2" y="2" width="12" height="1" />
                    <rect x="2" y="13" width="12" height="1" />
                    <rect x="2" y="2" width="1" height="12" />
                    <rect x="13" y="2" width="1" height="12" />
                    <rect x="5" y="2" width="1" height="12" />
                    <rect x="8" y="2" width="1" height="12" />
                    <rect x="11" y="2" width="1" height="12" />
                    <rect x="2" y="5" width="12" height="1" />
                    <rect x="2" y="8" width="12" height="1" />
                    <rect x="2" y="11" width="12" height="1" />
                  </g>
                  <g fill="#f1a54c">
                    <rect x="3" y="3" width="2" height="2" />
                    <rect x="12" y="9" width="2" height="2" />
                  </g>
                </svg>
                <span class="shogi-title__label">自由対局</span>
              </button>
              <button v-if="homeEndgameNear" type="button" class="shogi-title__tile" :class="homeTileClass('endgame')" data-endgame-tile @click="startEndgameMatch">
                <span v-if="homeTile('endgame').recommended" class="shogi-title__tile-badge">おすすめ</span>
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#f1a54c">
                    <rect x="7" y="1" width="2" height="2" />
                    <rect x="6" y="3" width="4" height="2" />
                    <rect x="5" y="5" width="6" height="6" />
                    <rect x="4" y="11" width="8" height="2" />
                  </g>
                  <g fill="#fffcf4">
                    <rect x="2" y="13" width="12" height="2" />
                    <rect x="7" y="7" width="2" height="2" />
                  </g>
                </svg>
                <span class="shogi-title__label">終盤戦</span>
              </button>
              <!-- 師匠の1年(docs/design/disciple-mode-design.md)。弟子をとって育てる。将棋が得意でなくても遊べる。 -->
              <button v-if="nearPlay.has('road')" type="button" class="shogi-title__tile" data-disciple-tile @click="openDisciple">
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#f1a54c">
                    <rect x="3" y="2" width="4" height="4" />
                    <rect x="2" y="7" width="6" height="7" />
                  </g>
                  <g fill="#fffcf4">
                    <rect x="10" y="5" width="3" height="3" />
                    <rect x="9" y="9" width="5" height="5" />
                  </g>
                </svg>
                <span class="shogi-title__label">師匠の1年</span>
              </button>
              <!-- 棋士の1年(docs/design/pro-year-design.md)。大会の選択から出して、師匠の1年の隣に置く(39章)。 -->
              <button v-if="nearPlay.has('road')" type="button" class="shogi-title__tile" data-pro-year-tile @click="openTournamentAt('pro-year')">
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#f1a54c">
                    <rect x="2" y="3" width="12" height="11" />
                    <rect x="4" y="1" width="2" height="3" />
                    <rect x="10" y="1" width="2" height="3" />
                  </g>
                  <g fill="#172632">
                    <rect x="3" y="6" width="10" height="7" />
                  </g>
                  <g fill="#fffcf4">
                    <rect x="4" y="7" width="2" height="2" />
                    <rect x="7" y="7" width="2" height="2" />
                    <rect x="10" y="7" width="2" height="2" />
                    <rect x="4" y="10" width="2" height="2" />
                    <rect x="7" y="10" width="2" height="2" />
                  </g>
                  <rect x="10" y="10" width="2" height="2" fill="#f1948a" />
                </svg>
                <span class="shogi-title__label">棋士の1年</span>
              </button>
              <!-- まだ近くにない遊びをたたんでいるとき(10章)。押すと4つ並ぶ。 -->
              <button v-if="!nearPlay.has('road')" type="button" class="shogi-title__tile shogi-title__tile--more" data-play-all @click="nearPlay.setAll(true)">
                <span class="shogi-title__label">ほかの遊びも見る <span aria-hidden="true">›</span></span>
              </button>
            </div>
            <p class="shogi-title__live" role="status">{{ loadNotice }}</p>
          </section>
        </div>
        </div>
          <!--
            あそぶのタブ(スマホの縦向き。docs/design/home-roadmap-design.mdの9-7)。大会の選択の画面の中身をここへ移した。
            大会の札を押すと、大会の選択でその札を押したのと同じ画面を開く。戻るとこのタブへ戻る。
          -->
          <section
            v-if="homeStage"
            class="shogi-title__panel shogi-play"
            :class="{ 'shogi-title__panel--off': homeTab !== 'play' }"
            :inert="homeTab !== 'play'"
            aria-labelledby="shogi-play-tournaments"
            data-home-group="play-tab"
          >
            <!-- はじめのうちは、近くの遊びだけを見せる(docs/design/home-roadmap-design.mdの10章)。期を終えるか「全部見る」を押すと、下の一覧。 -->
            <template v-if="nearPlay.play.value">
            <h2 id="shogi-play-tournaments" class="shogi-play__head">いま遊べる道</h2>
            <PlayNearby :items="nearPlay.play.value.items" :ahead="nearPlay.play.value.ahead" :more="nearPlay.play.value.more" @open="openNearPlay" @all="nearPlay.setAll(true)">
              <ProRoad v-if="nearPlay.play.value.road" :road="proRoadView" :asset-base-url="assetBaseUrl" @open="openRoadStation" />
            </PlayNearby>
            </template>
            <template v-else>
            <h2 id="shogi-play-tournaments" class="shogi-play__head">大会</h2>
            <div class="shogi-play__titles">
              <button type="button" class="shogi-play__card shogi-play__card--big" data-tournament="ryuo" @click="openTournamentFromPlay('ryuo')">
                <span v-if="nearPlay.tag('ryuo')" class="shogi-play__tag">{{ nearPlay.tag("ryuo") }}</span>
                <HomeIcon name="tournament" />
                <span class="shogi-play__name">竜王戦</span>
                <small><PlayNote :trait="PLAY_TRAITS.ryuo" :record="playCardNotes.ryuo" /></small>
              </button>
              <button type="button" class="shogi-play__card shogi-play__card--big" data-tournament="meijin" @click="openTournamentFromPlay('meijin')">
                <span v-if="nearPlay.tag('meijin')" class="shogi-play__tag">{{ nearPlay.tag("meijin") }}</span>
                <HomeIcon name="meijin" />
                <span class="shogi-play__name">名人戦</span>
                <small><PlayNote :trait="PLAY_TRAITS.meijin" :record="playCardNotes.meijin" /></small>
              </button>
              <!-- 今日の対局(docs/design/today-match-design.md)。札の出ないスマホの横や、しばらく休んだあとも、ここから開ける。 -->
              <button type="button" class="shogi-play__card shogi-play__card--today" data-tournament="today" @click="todayMatch.open()">
                <HomeIcon name="tournament" /><span class="shogi-play__name">今日の対局</span><small><PlayNote :trait="PLAY_TRAITS.today" :record="todayMatch.note.value" /></small>
              </button>
              <!-- 今週のお祭り(docs/design/weekly-festival-design.md)。週替わりの決まりで1局。 -->
              <button type="button" class="shogi-play__card shogi-play__card--today" data-tournament="weekly" @click="weeklyFestival.open()">
                <HomeIcon name="weekly" /><span class="shogi-play__name">今週のお祭り</span><small><PlayNote :trait="PLAY_TRAITS.weekly" :record="weeklyFestival.note.value" /></small>
              </button>
              <!-- ペア将棋(docs/design/pair-shogi-design.md)。相棒と組む2対2。 -->
              <button type="button" class="shogi-play__card shogi-play__card--today" data-tournament="pair" @click="pairMatch.open()">
                <HomeIcon name="pair" /><span class="shogi-play__name">ペア将棋</span><small><PlayNote :trait="PLAY_TRAITS.pair" :record="playCardNotes.pair" /></small>
              </button>
            </div>
            <div class="shogi-play__pair shogi-play__pair--three">
              <button type="button" class="shogi-play__card" data-tournament="team" @click="openTournamentFromPlay('team')">
                <HomeIcon name="team" /><span class="shogi-play__name">団体戦</span><small><PlayNote :trait="PLAY_TRAITS.team" :record="playCardNotes.team" /></small>
              </button>
              <button type="button" class="shogi-play__card" data-tournament="tsume" @click="openTournamentFromPlay('tsume')">
                <HomeIcon name="tsume" /><span class="shogi-play__name">詰将棋選手権</span><small><PlayNote :trait="PLAY_TRAITS.tsume" :record="playCardNotes.tsume" /></small>
              </button>
              <!-- 五人抜き(docs/design/gonin-nuki-design.md)。終盤だけの5連戦。 -->
              <button type="button" class="shogi-play__card" data-tournament="gonin" @click="gonin.open()">
                <HomeIcon name="gonin" /><span class="shogi-play__name">五人抜き</span><small><PlayNote :trait="PLAY_TRAITS.gonin" :record="gonin.note.value" /></small>
              </button>
            </div>
            <!-- 棋士の道(docs/design/pro-road-design.md)。研修会・奨励会・棋士の1年・師匠の1年を、1本の道の4つの駅に並べる。 -->
            <h2 class="shogi-play__head">棋士の道</h2>
            <ProRoad class="shogi-play__road" :road="proRoadView" :asset-base-url="assetBaseUrl" @open="openRoadStation" />
            <h2 class="shogi-play__head">物語と自由対局</h2>
            <div class="shogi-play__pair shogi-play__pair--last">
              <button type="button" class="shogi-play__card shogi-play__card--story" data-play-story @click="openStory()">
                <HomeIcon name="story" />
                <span class="shogi-play__name">物語</span>
                <small><PlayNote :trait="PLAY_TRAITS.story" /></small>
              </button>
              <button type="button" class="shogi-play__card" :class="homeTileClass('match')" data-play-match @click="openMatchSetup('normal')">
                <span v-if="nearPlay.tag('match')" class="shogi-play__tag">{{ nearPlay.tag("match") }}</span>
                <HomeIcon name="match" /><span class="shogi-play__name">自由対局</span><small><PlayNote :trait="PLAY_TRAITS.match" /></small>
              </button>
            </div>
            </template>
            <!-- 取り消せない操作は小さく奥に(UD:5-2)。確認は大会の画面のシートのまま。 -->
            <p v-if="tournamentWithdraw.length || worldResetState.available || playTabNotice || nearPlay.canFold.value" class="shogi-play__danger" data-withdraw>
              <button v-if="nearPlay.canFold.value" type="button" data-play-less @click="nearPlay.setAll(false)">近くの遊びだけ見る</button>
              <button
                v-for="item in tournamentWithdraw"
                :key="item.id"
                type="button"
                :data-withdraw-open="item.id"
                @click="openTournamentSheet(`withdraw:${item.id}`)"
              >{{ item.label }}を{{ item.action }}</button>
              <button
                v-if="worldResetState.available"
                type="button"
                data-world-reset
                :disabled="Boolean(worldResetState.blocked)"
                :title="worldResetState.blocked ? `${worldResetState.blocked}なので、終わるか、途中でやめてから戻せるよ。` : undefined"
                @click="openTournamentSheet('world-reset')"
              >棋士の世界を最初に戻す</button>
              <small v-if="playTabNotice" role="status" data-play-notice>{{ playTabNotice }}</small>
            </p>
          </section>
          <section class="shogi-title__panel shogi-title__group shogi-title__group--learn" :class="{ 'shogi-title__panel--off': homeTab !== 'learn' }" :inert="homeTab !== 'learn'" aria-labelledby="shogi-home-school" data-home-group="learn">
            <h2 id="shogi-home-school" class="shogi-title__group-title">まなぶ</h2>
            <!-- 強くなる道(docs/design/home-roadmap-design.mdの9-22)。いまの段の名前と、5つの段の印。押すとその段を始める。 -->
            <button v-if="homeRoadCard" type="button" class="shogi-title__road-card" :aria-label="`${homeRoadCard.aria}。押すと始まる`" data-home-road-card @click="startRoadStep">
              <small>強くなる道</small>
              <strong>{{ homeRoadCard.label }}</strong>
              <span class="shogi-title__road" aria-hidden="true">
                <i v-for="step in homeRoadCard.steps" :key="step.id" :class="{ 'is-done': step.done, 'is-current': step.current }">{{ step.done ? "✓" : step.number }}</i>
              </span>
              <span class="shogi-title__card-go" aria-hidden="true">›</span>
            </button>
            <div class="shogi-title__tiles shogi-title__tiles--learn" :class="{ 'shogi-title__tiles--learn-4': homeStage }">
              <button type="button" class="shogi-title__tile shogi-title__card" :class="homeTileClass('tutorial')" data-learn-card="tutorial" @click="tutorialOpen = true">
                <span v-if="homeTile('tutorial').recommended" class="shogi-title__tile-badge">おすすめ</span>
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#f1a54c">
                    <rect x="1" y="5" width="14" height="1" />
                    <rect x="3" y="4" width="10" height="1" />
                    <rect x="6" y="3" width="4" height="1" />
                    <rect x="12" y="6" width="1" height="4" />
                  </g>
                  <g fill="#fffcf4">
                    <rect x="4" y="7" width="8" height="5" />
                    <rect x="3" y="12" width="10" height="1" />
                  </g>
                  <g fill="#f1a54c">
                    <rect x="6" y="9" width="4" height="1" />
                  </g>
                </svg>
                <span class="shogi-title__label">将棋教室</span>
                <span class="shogi-title__card-info">
                  <span class="shogi-title__card-line">{{ learnCardView.tutorial.line }}</span>
                  <span v-if="learnCardView.tutorial.bar" class="shogi-title__card-bar"><i :style="{ '--card-p': `${Math.round(learnCardView.tutorial.bar.ratio * 100)}%` }"></i><small>{{ learnCardView.tutorial.bar.text }}</small></span>
                  <span v-if="learnCardView.tutorial.chips.length" class="shogi-title__card-chips"><span v-for="chip in learnCardView.tutorial.chips" :key="chip">{{ chip }}</span></span>
                </span>
                <span class="shogi-title__card-go" aria-hidden="true">›</span>
              </button>
              <button type="button" class="shogi-title__tile shogi-title__card" :class="homeTileClass('problems')" data-learn-card="problems" @click="problemSetOpen = true">
                <span v-if="homeTile('problems').recommended" class="shogi-title__tile-badge">おすすめ</span>
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#fffcf4">
                    <rect x="5" y="2" width="6" height="1" />
                    <rect x="4" y="3" width="2" height="2" />
                    <rect x="10" y="3" width="2" height="3" />
                    <rect x="8" y="6" width="3" height="1" />
                    <rect x="7" y="7" width="2" height="3" />
                  </g>
                  <g fill="#f1a54c">
                    <rect x="7" y="12" width="2" height="2" />
                  </g>
                </svg>
                <span class="shogi-title__label">問題集</span>
                <span class="shogi-title__card-info">
                  <span class="shogi-title__card-line">{{ learnCardView.problems.line }}</span>
                  <span v-if="learnCardView.problems.bar" class="shogi-title__card-bar"><i :style="{ '--card-p': `${Math.round(learnCardView.problems.bar.ratio * 100)}%` }"></i><small>{{ learnCardView.problems.bar.text }}</small></span>
                  <span v-if="learnCardView.problems.chips.length" class="shogi-title__card-chips"><span v-for="chip in learnCardView.problems.chips" :key="chip">{{ chip }}</span></span>
                </span>
                <span class="shogi-title__card-go" aria-hidden="true">›</span>
              </button>
              <!-- 終盤戦(docs/design/pro-road-design.mdの3章)。寄せの練習なので、詰みを覚える問題集の隣に置く。前のホーム(下)では「あそぶ」の行のまま。 -->
              <button v-if="homeStage" type="button" class="shogi-title__tile shogi-title__card" :class="homeTileClass('endgame')" data-learn-card="endgame" data-endgame-tile @click="startEndgameMatch">
                <span v-if="homeTile('endgame').recommended" class="shogi-title__tile-badge">おすすめ</span>
                <HomeIcon name="endgame" class="shogi-title__icon" />
                <span class="shogi-title__label">終盤戦</span>
                <span class="shogi-title__card-info"><span class="shogi-title__card-line">名局の終盤を引き継いで、寄せきろう</span></span>
                <span class="shogi-title__card-go" aria-hidden="true">›</span>
              </button>
              <!-- 脳トレ道場(docs/design/brain-training-design.mdの11章)。計算力と記憶力の2つの部屋。 -->
              <button type="button" class="shogi-title__tile shogi-title__card" data-learn-card="brain" data-brain-tile @click="openBrainTraining">
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#fffcf4">
                    <rect x="5" y="4" width="6" height="1" />
                    <rect x="3" y="5" width="10" height="1" />
                    <rect x="1" y="6" width="14" height="4" />
                    <rect x="3" y="10" width="10" height="1" />
                    <rect x="5" y="11" width="6" height="1" />
                  </g>
                  <g fill="#f1a54c">
                    <rect x="6" y="5" width="4" height="6" />
                    <rect x="5" y="6" width="6" height="4" />
                    <rect x="13" y="1" width="1" height="3" />
                    <rect x="12" y="2" width="3" height="1" />
                  </g>
                  <g fill="#1d303f">
                    <rect x="7" y="7" width="2" height="2" />
                  </g>
                </svg>
                <span class="shogi-title__label">脳トレ</span>
                <span class="shogi-title__card-info">
                  <span class="shogi-title__card-line">{{ learnCardView.brain.line }}</span>
                  <span v-if="learnCardView.brain.week" class="shogi-title__card-week"><span v-for="cell in learnCardView.brain.week" :key="cell.label" :class="{ 'is-on': cell.on, 'is-today': cell.today }">{{ cell.label }}</span><small v-if="learnCardView.brain.weekText">{{ learnCardView.brain.weekText }}</small></span>
                </span>
                <span class="shogi-title__card-go" aria-hidden="true">›</span>
              </button>
            </div>
          </section>
          <!-- 図鑑は種類ごとに1枚ずつのタイルにし、押すとその図鑑をすぐ開く。研究と合わせて3つずつ2行(docs/design/home-roadmap-design.mdの7章)。 -->
          <section class="shogi-title__panel shogi-title__group shogi-title__group--dex" :class="{ 'shogi-title__panel--off': homeTab !== 'dex' }" :inert="homeTab !== 'dex'" aria-labelledby="shogi-home-dex" data-home-group="dex">
            <h2 id="shogi-home-dex" class="shogi-title__group-title">しらべる</h2>
            <div class="shogi-title__tiles shogi-title__tiles--dex">
              <button
                v-for="shelf in DEX_SHELF"
                :key="shelf.kind"
                type="button"
                class="shogi-title__tile shogi-title__card"
                :data-dex-tile="shelf.kind"
                @click="openDexFromHome(shelf.kind)"
              >
                <DexIcon class="shogi-title__icon" :kind="shelf.kind" />
                <span class="shogi-title__label">{{ shelf.label }}</span>
                <span class="shogi-title__card-info">{{ dexCardLines[shelf.kind] }}</span>
              </button>
              <!-- 研究モード(docs/design/research-mode-design.md)。好きな局面をAIと一緒に調べる。 -->
              <button type="button" class="shogi-title__tile shogi-title__card" data-research-tile @click="openResearch()">
                <svg class="shogi-title__icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                  <g fill="#fffcf4"><rect x="1" y="2" width="9" height="9" /></g>
                  <g fill="#1d303f"><rect x="2" y="3" width="7" height="7" /></g>
                  <g fill="#fffcf4"><rect x="4" y="5" width="3" height="1" /><rect x="4" y="7" width="3" height="1" /></g>
                  <g fill="#d7d1fd"><rect x="9" y="9" width="2" height="2" /><rect x="11" y="11" width="2" height="2" /><rect x="13" y="13" width="2" height="2" /></g>
                </svg>
                <span class="shogi-title__label">研究</span>
                <span class="shogi-title__card-info">{{ dexCardLines.research }}</span>
              </button>
            </div>
          </section>
        </div>
      </nav>
      <!-- 下のタブ(広い画面は左の列)。まなぶにおすすめがあれば点を付ける(6章)。 -->
      <div ref="homeTabsEl" class="shogi-title__tabs" role="tablist" aria-label="ホームの切り替え">
        <button
          v-for="tab in homeTabs"
          :key="tab.id"
          type="button"
          class="shogi-title__tab"
          :class="{ 'shogi-title__tab--on': homeTabOn(tab.id), 'shogi-title__tab--center': homeStage && tab.id === 'home' }"
          :role="tab.id === 'note' ? undefined : 'tab'"
          :aria-selected="tab.id === 'note' ? undefined : homeTabOn(tab.id)"
          :aria-current="tab.id === 'note' && (noteBesideRail || noteAboveBar) ? 'page' : undefined"
          :data-home-tab-button="tab.id"
          @click="selectHomeTab(tab.id)"
        >
          <svg class="shogi-title__tab-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
            <template v-if="tab.id === 'play'">
              <g fill="#f1a54c"><rect x="4" y="2" width="8" height="1" /><rect x="4" y="3" width="8" height="4" /><rect x="2" y="3" width="2" height="1" /><rect x="12" y="3" width="2" height="1" /><rect x="5" y="7" width="6" height="1" /><rect x="7" y="8" width="2" height="3" /><rect x="5" y="11" width="6" height="2" /></g>
            </template>
            <template v-else-if="tab.id === 'home'">
              <g fill="#f1a54c"><rect x="7" y="1" width="2" height="1" /><rect x="5" y="2" width="6" height="1" /><rect x="3" y="3" width="10" height="2" /><rect x="1" y="5" width="14" height="2" /></g>
              <g fill="#fffcf4"><rect x="3" y="7" width="10" height="8" /></g>
              <g fill="#1d303f"><rect x="7" y="10" width="2" height="5" /></g>
            </template>
            <template v-else-if="tab.id === 'learn'">
              <g fill="#f1a54c"><rect x="1" y="5" width="14" height="1" /><rect x="3" y="4" width="10" height="1" /><rect x="6" y="3" width="4" height="1" /><rect x="12" y="6" width="1" height="4" /></g>
              <g fill="#fffcf4"><rect x="4" y="7" width="8" height="5" /><rect x="3" y="12" width="10" height="1" /></g>
              <g fill="#f1a54c"><rect x="6" y="9" width="4" height="1" /></g>
            </template>
            <template v-else-if="tab.id === 'dex'">
              <g fill="#fffcf4"><rect x="1" y="2" width="9" height="9" /></g>
              <g fill="#1d303f"><rect x="2" y="3" width="7" height="7" /></g>
              <g fill="#fffcf4"><rect x="4" y="5" width="3" height="1" /><rect x="4" y="7" width="3" height="1" /></g>
              <g fill="#d7d1fd"><rect x="9" y="9" width="2" height="2" /><rect x="11" y="11" width="2" height="2" /><rect x="13" y="13" width="2" height="2" /></g>
            </template>
            <template v-else>
              <g fill="#f1a54c"><rect x="3" y="1" width="10" height="14" /></g>
              <g fill="#fffcf4"><rect x="4" y="2" width="8" height="12" /></g>
              <g fill="#1d303f"><rect x="5" y="10" width="2" height="2" /><rect x="8" y="7" width="2" height="5" /><rect x="11" y="4" width="1" height="8" /></g>
            </template>
          </svg>
          <span class="shogi-title__tab-label">{{ tab.label }}</span>
          <span v-if="tab.id === 'learn' && homeLearnRecommended && homeTab !== 'learn'" class="shogi-title__tab-dot" data-home-tab-dot aria-label="おすすめあり"></span>
        </button>
        <!-- 今までの形の横向きと、小さすぎる横向きの≡のメニュー(9-23)。ホームの形を戻す・意見を送るに、ホームから届くようにする。 -->
        <button v-if="!homeStage" type="button" class="shogi-title__tab shogi-title__tab--menu" aria-haspopup="dialog" data-home-menu-open @click="openRailMenu">
          <HomeIcon class="shogi-title__tab-icon" name="menu" />
          <span class="shogi-title__tab-label">メニュー</span>
        </button>
      </div>
      <!-- ≡のメニュー(docs/design/home-roadmap-design.mdの9-8)。下から出るシート。名前・引き継ぎ・意見・設定はホームの札からここへ移した。 -->
      <div v-if="homeMenuOpen" class="shogi-stage__veil" data-home-menu @click.self="homeMenuOpen = false">
        <div class="shogi-stage__sheet" role="dialog" aria-modal="true" aria-label="メニュー">
          <p class="shogi-stage__sheet-logo">将棋日々</p>
          <button v-if="homeStage && !homeClassic" type="button" class="shogi-stage__sheet-row" data-home-dress-menu @click="openFromHomeMenu(openHomeDress)">
            <HomeIcon name="dress" /><span>きせかえ<small>相棒・色・背景</small></span>
            <em v-if="homeSkin.fresh.length" class="shogi-stage__sheet-badge">新しい</em>
            <i aria-hidden="true">›</i>
          </button>
          <!-- ホームの形(9-20)。押すとその場で替わる。どちらの形にもこのメニューがある(9-23)。小さすぎる横向きは、どちらを選んでも前からの画面なので出さない。 -->
          <button v-if="homeShape" type="button" class="shogi-stage__sheet-row" data-home-layout-toggle @click="setHomeLayout(otherHomeLayout(homeSkin.layout).id)">
            <HomeIcon name="layout" /><span>ホームを{{ otherHomeLayout(homeSkin.layout).label }}にする<small>{{ homeClassic ? "色と背景を選べる" : "ここからいつでも戻せる" }}</small></span>
            <i aria-hidden="true">›</i>
          </button>
          <button type="button" class="shogi-stage__sheet-row" data-player-name @click="openFromHomeMenu(openNameDialog)">
            <HomeIcon name="name" /><span>名前を変える<small>{{ playerName || "まだ入れていない" }}</small></span><i aria-hidden="true">›</i>
          </button>
          <button type="button" class="shogi-stage__sheet-row" data-save-transfer-open :data-sync-status="cloudSyncStatus" @click="openFromHomeMenu(openSaveTransfer)">
            <HomeIcon name="sync" />
            <span>引き継ぎと同期<small>{{ cloudSyncStatusText || "別の端末へ記録を運ぶ" }}</small></span>
            <em v-if="homeSyncMark === 'choose'" class="shogi-stage__sheet-badge">選んでね</em>
            <i aria-hidden="true">›</i>
          </button>
          <button v-if="feedbackAllowed" type="button" class="shogi-stage__sheet-row" data-feedback-open @click="openFromHomeMenu(() => openFeedback('note'))">
            <HomeIcon name="mail" /><span>意見を送る<small>開発者に届く</small></span><i aria-hidden="true">›</i>
          </button>
          <button type="button" class="shogi-stage__sheet-row" data-home-settings @click="openYakobiNoteAt('settings')">
            <HomeIcon name="settings" /><span>設定<small>やこびノートの設定</small></span><i aria-hidden="true">›</i>
          </button>
          <button type="button" class="shogi-stage__sheet-close" @click="homeMenuOpen = false">閉じる</button>
        </div>
      </div>
    </div>

    <!-- 棋士の道の地図(docs/design/pro-road-design.md)。横向きのホームの下の帯と、緑の札から開く。駅を閉じるとここへ戻る。 -->
    <ProRoadMap v-if="proRoadOpen && homeOpen" :road="proRoadView" :asset-base-url="assetBaseUrl" :bg="homeBackdropId" @open="openRoadStation" @close="proRoadOpen = false" />

    <ShogiTutorial
      v-if="tutorialOpen"
      :auto-start="tutorialAutoStart"
      ref="tutorialView"
      :asset-base-url="assetBaseUrl"
      :match-report="tutorialReport"
      :welcome-choice="tutorialWelcomeChoice"
      :start-chapter="tutorialStartChapter"
      :exit="tutorialExit"
      @exit="leaveTutorialTo"
      @close="tutorialOpen = false; tutorialReport = null; tutorialAutoStart = false; tutorialStartChapter = null"
      @open-dex="openDexFromTutorial"
      @start-match="startMatchFromTutorial"
      @grant-title="grantTutorialTitle"
    />
    <ShogiBrainTraining
      v-if="brainTrainingOpen"
      ref="brainTrainingView"
      :asset-base-url="assetBaseUrl"
      @close="brainTrainingOpen = false"
    />
    <!-- 研究モード(docs/design/research-mode-design.md)。ホームの「研究」・検討の「研究で開く」・研究の対局から戻ったときに開く。 -->
    <ShogiResearch
      v-if="researchOpen"
      ref="researchView"
      :key="researchKey"
      :asset-base-url="assetBaseUrl"
      :acquire-engine="acquireResearchEngine"
      :engine-factory="ensureEngineFactory"
      :predict-human="humanPolicy.predictWhenReady"
      :open-request="researchOpenRequest"
      :match-return="researchMatchReturn"
      :strength-options="strengthOptions"
      :strength-value="searchNodes"
      @close="closeResearch"
      @start-match="startResearchMatch"
    />
    <!-- 師匠の1年(docs/design/disciple-mode-design.md)。 -->
    <!-- 研究で開いた棋譜(docs/design/disciple-mode-design.mdの33-4)を見ているあいだは隠し、研究を閉じたら師匠の1年へ戻る。 -->
    <ShogiDisciple v-if="discipleOpen" v-show="!researchOpen" ref="discipleView" :asset-base-url="assetBaseUrl" :engine-factory="ensureEngineFactory" :player-name="playerDisplayName(playerName)" :master-openings="masterOpeningChoices" @close="discipleOpen = false" @research="openResearch($event)" />
    <!-- 物語のストーリー選択(docs/design/story-mode-design.md)。 -->
    <ShogiStory
      :player-profile="playerProfile"
      v-if="storyOpen"
      ref="storyView"
      :asset-base-url="assetBaseUrl"
      :player-name="playerDisplayName(playerName)"
      :momoka-call="momokaCallName(playerProfile)"
      :start-episode="storyStart"
      @close="storyOpen = false"
    />
    <ShogiProblemSet
      v-if="problemSetOpen"
      ref="problemSetView"
      :asset-base-url="assetBaseUrl"
      :start-problem-id="problemSetStart?.id ?? ''"
      :start-review="problemSetStart?.review ?? false"
      :drill="problemSetDrill"
      @drill-result="onProblemDrillResult"
      @close="problemSetOpen = false"
    />
    <!-- 図鑑は教室の上に重ねて開き、閉じると教室へ戻る。 -->
    <ShogiOpeningDex
      v-if="dexOpen"
      :initial-id="openingDexInitialId"
      :asset-base-url="assetBaseUrl"
      :back-label="dexBackLabel"
      :can-play="!dexFromMatch"
      @close="dexOpen = false; openingDexInitialId = ''"
      @play-plan="playPlanFromDex"
      @make-opening="openOpeningMaker"
    />
    <!-- 今日の対局のシート(docs/design/today-match-design.mdの5章)。ホームの上に重ねる。 -->
    <TodayMatchSheet
      v-if="homeOpen && todayMatch.view.value"
      ref="todaySheetView"
      :view="todayMatch.view.value"
      :state="todayMatch.state.value"
      :memory-tip="opponentMemory.tip"
      :rival-view="rivals.view"
      :today="todayMatch.today.value"
      :green="homeStage && !homeClassic && homeSkin.skin === 'green'"
      :shape="homeShape"
      :asset-base-url="assetBaseUrl"
      :player-name="playerDisplayName(playerName)"
      :suspended-moves="suspendedMoves.today"
      :world="tournamentWorld"
      :user-level="ratingLevel(ratingState.rating)"
      :recommended-difficulty="ryuoDefaultDifficulty"
      :relay-engine-factory="ensureEngineFactory"
      :compact="mobile || boardLayout === 'portrait'"
      :oshi-id="todayMatch.oshiId.value"
      @close="todayMatch.close()"
      @back="todayMatch.goBack()"
      @detail="todayMatch.openDetail()"
      @news="todayMatch.openNews()"
      @begin="todayMatch.begin($event)"
      @play="startTournamentGame('today')"
      @resume-game="todayMatch.close(); resumeSuspendedMatch()"
      @event="todayMatch.switchEvent()"
      @weekday="todayMatch.setWeekday($event)"
      @pause="todayMatch.pause()"
      @unpause="todayMatch.resume()"
      @settings="todayMatch.setSettings($event)"
      @difficulty="changeTournamentWorld({ event: 'today', difficulty: $event })"
      @proxy-next="todayMatch.leaveProxy($event)"
      @scene-seen="todayMatch.sceneSeen($event)"
      @lazy-error="onLazyLoadError"
    />
    <!-- ペア将棋のシート(docs/design/pair-shogi-design.mdの5-1)。ホームの上に重ねる。 -->
    <PairSheet
      v-if="homeOpen && pairMatch.opened.value"
      ref="pairSheetView"
      :state="pairMatch.state.value"
      :settings="pairMatch.settings.value"
      :green="homeStage && !homeClassic && homeSkin.skin === 'green'"
      :shape="homeShape || 'low'"
      :partners="pairPartnerCards"
      :face="pairFace"
      :suspended-moves="suspendedMoves.pair"
      :world="tournamentWorld"
      :user-level="ratingLevel(ratingState.rating)"
      :recommended-difficulty="ryuoDefaultDifficulty"
      @close="pairMatch.close()"
      @start="startPair"
      @play="startTournamentGame('pair')"
      @resume-game="pairMatch.close(); resumeSuspendedMatch()"
      @settings="pairMatch.setSettings($event)"
      @difficulty="setPairDifficulty"
      @leave="withdrawTournament('pair')"
      @clear="pairMatch.clearRun()"
    />
    <!-- 今週のお祭りのシート(docs/design/weekly-festival-design.mdの7章)。ホームの上に重ねる。 -->
    <WeeklySheet
      v-if="homeOpen && weeklyFestival.opened.value"
      ref="weeklySheetView"
      :state="weeklyFestival.state.value"
      :roster="ryuoRoster"
      :level="weeklyFestival.level()"
      :green="homeStage && !homeClassic && homeSkin.skin === 'green'"
      :shape="homeShape || 'low'"
      :suspended-moves="suspendedMoves.weekly"
      :starting="weeklyFestival.starting.value"
      @close="weeklyFestival.close()"
      @start="startWeekly"
      @resume-game="weeklyFestival.close(); resumeSuspendedMatch()"
      @settings="weeklyFestival.setSettings($event)"
    />
    <!-- 五人抜きのシート(docs/design/gonin-nuki-design.mdの6章)。ホームの上に重ねる。 -->
    <GoninSheet
      v-if="homeOpen && gonin.opened.value"
      ref="goninSheetView"
      :state="gonin.state.value"
      :green="homeStage && !homeClassic && homeSkin.skin === 'green'"
      :shape="homeShape || 'low'"
      :suspended-moves="suspendedMoves.gonin"
      :asset-base-url="assetBaseUrl"
      @close="gonin.close()"
      @start="startGonin"
      @play="startTournamentGame('gonin')"
      @resume-game="gonin.close(); resumeSuspendedMatch()"
      @choose="gonin.choose($event)"
      @take="gonin.take($event)"
      @tournaments="gonin.close(); openTournamentScreen()"
    />
    <OpeningMaker
      v-if="openingMakerOpen"
      ref="openingMakerView"
      :openings="myOpenings"
      :initial-base="openingMakerBase"
      :asset-base-url="assetBaseUrl"
      :exhibit="exhibit"
      @close="closeOpeningMaker"
      @change="changeMyOpenings"
      @play="playMyOpening"
    />
    <ShogiTournament
      v-if="tournamentOpen"
      ref="tournamentView"
      :asset-base-url="assetBaseUrl"
      :back-label="'戻る'"
      :career="ryuoCareer"
      :view="playedRyuoView ?? ryuoView"
      :memory-tip="opponentMemory.tip"
      :rival-view="rivals.view"
      :default-difficulty="tournamentEntryDifficulty"
      :recommended-difficulty="ryuoDefaultDifficulty"
      :world="tournamentWorld"
      :world-review="tournamentWorldReview"
      :user-level="ratingLevel(ratingState.rating)"
      :rating-text="`R${ratingState.rating}`"
      :start-at="tournamentStartAt"
      :home-select="homeStage || proRoadOpen"
      :pro-road="proRoadView"
      @disciple="openDiscipleFromSelect"
      :today-note="todayMatch.note.value"
      :pair-note="playCardNotes.pair"
      @pair="openPairFromSelect"
      @today="openTodayFromSelect"
      :start-sheet="tournamentStartSheet"
      @to-select="onTournamentToSelect"
      :weekly-note="weeklyFestival.note.value"
      :near="nearPlay.select.value"
      :near-back="nearPlay.canFold.value"
      @view-all="nearPlay.setAll"
      @weekly="openWeeklyFromSelect"
      :gonin-note="gonin.note.value"
      @gonin="tournamentOpen = false; gonin.open()"
      :from-game="tournamentFromGame && playedBoard?.event !== 'ryuo'"
      :ryuo-holder="ryuoHolder"
      :player-name="playerDisplayName(playerName)"
      :player-call-name="playerCallName(playerProfile)"
      :momoka-call="momokaCallName(playerProfile)"
      :oshi="ryuoOshi"
      :world-reset="worldResetState"
      :withdraw="tournamentWithdraw"
      @world-reset="resetTournamentWorld"
      @withdraw="withdrawTournament"
      @measure="openMeasureFromTournament"
      @close="tournamentOpen = false"
      @enter="enterRyuoSeason"
      :suspended-moves="suspendedMoves.ryuo"
      @play="startTournamentGame('ryuo')"
      @resume="resumeTournamentGame"
      @open-note="openNoteFromTournament"
      @result-seen="markRyuoResultSeen"
      :world-news="worldNews"
      :goals="tournamentGoalsView"
      @world-news-seen="markWorldNewsSeen"
      :meijin-view="playedMeijinView ?? meijinView"
      :meijin-career="meijinCareer"
      :meijin-entry-class="meijinEntryClass"
      :meijin-rival-class="hananeJunniClass"
      :meijin-entry-no="meijinEntryNo"
      :meijin-holder-name="meijinHolderName"
      :meijin-settings="meijinCareer.settings ?? null"
      :meijin-suspended-moves="suspendedMoves.meijin"
      @meijin-enter="enterMeijinSeason"
      @meijin-play="startTournamentGame('meijin')"
      @meijin-resume="resumeTournamentGame"
      @meijin-result-seen="markMeijinResultSeen"
      :awards="seasonAwards"
      :shoreikai-view="shoreikaiView"
      :shoreikai-career="shoreikaiCareer"
      :shoreikai-mentors="shoreikaiMentors"
      :shoreikai-recommended-rank="shoreikaiRecommendedRank"
      :shoreikai-suspended-moves="suspendedMoves.shoreikai"
      @shoreikai-enter="enterShoreikai"
      @shoreikai-play="startTournamentGame('shoreikai')"
      @shoreikai-resume="resumeTournamentGame"
      @shoreikai-retry="retryShoreikai"
      @shoreikai-close="closeShoreikai"
      :kenshukai-view="kenshukaiView"
      :kenshukai-career="kenshukaiCareer"
      :kenshukai-recommended-class="kenshukaiRecommendedClass"
      :kenshukai-suspended-moves="suspendedMoves.kenshukai"
      @kenshukai-enter="enterKenshukai"
      @kenshukai-play="startTournamentGame('kenshukai')"
      @kenshukai-resume="resumeTournamentGame"
      @kenshukai-transfer="transferKenshukai"
      @kenshukai-close="closeKenshukai"
      :team-view="teamView"
      :team-career="teamCareer"
      :team-draft-members="teamDraftMembers"
      :team-my-abilities="teamMyAbilities"
      :team-my-profile="avatarProfile"
      :team-roster="rivals.roster.value"
      :team-suspended-moves="suspendedMoves.team"
      :team-news="teamNews"
      @team-enter="enterTeam"
      @team-play="startTournamentGame('team')"
      @team-resume="resumeTournamentGame"
      @team-choose="chooseTeam"
      @team-invited="teamInvited"
      @team-roster="ensureRyuoRoster"
      @team-scene-seen="teamSceneSeen"
      @team-finale-seen="teamFinaleSeen"
      @team-ceremony-seen="teamCeremonySeen"
      @team-celebrate="teamCelebrated"
      :tsume-component="TsumeChampionship"
      @tsume-award="addTsumeAward"
      :hanane-rivalry="hananeRivalry"
      @rivalry-scene-seen="seeRivalryScene"
      @lazy-error="onLazyLoadError"
      @team-close="closeTeam"
      :pro-year-state="proYearState"
      :pro-year-settings="proYearState?.settings ?? proYearLastSettings"
      :pro-year-suspended-moves="suspendedMoves['pro-year']"
      :pro-year-cut-busy="proYearCutBusy"
      :pro-year-write-back="proYearWriteBackItems"
      :pro-year-slots="proYearSlotCards"
      :world-difficulty="tournamentWorldDifficulty"
      @world-change="changeTournamentWorld"
      @pro-year-enter="enterProYear"
      @pro-year-advance="advanceProYear"
      @pro-year-play="startTournamentGame('pro-year')"
      @pro-year-cut="startProYearCut"
      @pro-year-cut-cancel="cancelProYearCut"
      @pro-year-resume="resumeTournamentGame"
      @pro-year-auto="autoProYearGame"
      @pro-year-next-year="nextProYear"
      @pro-year-life="proYearLife"
      @pro-year-slot="proYearSlot"
      :ryuo-season="playedBoard?.event === 'ryuo' ? playedBoard.before : ryuoSeason"
      :ryuo-watch="ryuoWatch"
      :avatar-profile="avatarProfile"
      :spectating="Boolean(ryuoSeason?.spectator)"
      :first-visit="isFirstTournament(ryuoFirstSteps)"
      @watch-play="playRyuoWatchGame"
      @watch-progress="noteRyuoWatch"
      @watch-round="applyRyuoWatchRound"
      @watch-settle="settleRyuoSeason"
      @meijin-watch-play="playMeijinWatchGame"
      @meijin-watch-round="applyMeijinWatchRound"
      @meijin-watch-settle="settleMeijinSeason"
      :meijin-season="playedBoard?.event === 'meijin' ? playedBoard.before : meijinSeason"
      :played-board="playedBoard"
      @played-round="applyPlayedRound"
      :relay-engine-factory="ensureEngineFactory"
      :relay-predict="humanPolicy.predictIfReady"
      :compact="mobile || boardLayout === 'portrait'"
      :relay-key="tournamentRelayKey"
      @relay-shown="tournamentRelayKey = ''"
    />
    <!-- 名場面の札を研究で開いているあいだは隠し、研究を閉じたら札へ戻る(docs/design/highlight-card-design.mdの4-3)。 -->
    <YakobiNote
      v-if="yakobiNoteOpen"
      v-show="!researchOpen"
      ref="noteView"
      :class="{ 'shogi-note--beside-rail': noteBesideRail, 'shogi-note--above-bar': noteAboveBar }"
      :style="noteFrameStyle"
      :asset-base-url="assetBaseUrl"
      :back-label="'戻る'"
      :show-back="noteShowsBack"
      :initial-tab="noteInitialTab"
      :initial-album="noteInitialAlbum"
      :state="ratingState"
      :titles="noteTitles"
      :title-choices="noteTitleChoices"
      :featured-title-id="featuredProTitle?.id ?? ''"
      @feature-title="chooseFeaturedTitle"
      :career="ryuoCareer"
      :roster="rivals.roster.value"
      :meijin-career="meijinCareer"
      :awards="seasonAwards"
      :unlocked-plan-ids="[...planUnlocks.unlocked]"
      :insight-games="playInsight.games"
      :ryuo-difficulty="ryuoAbilityDifficulty"
      :ryuo-world="tournamentWorld?.level ?? null"
      :skill-data-consent="skillDataConsent"
      :skill-data-available="skillDataAllowed"
      :play-stats-opt-out="playStatsOptOut"
      :play-stats-available="playStatsAllowed"
      :feedback-available="feedbackAllowed"
      :relay-engine-factory="ensureEngineFactory"
      :home-layout="showHome ? homeSkin.layout : ''"
      :home-background="homeSkin.bg"
      @home-layout="setHomeLayout"
      @close="closeYakobiNote"
      @open-plan="openPlanFromNote"
      @open-dex="openDexFromNote"
      @play-highlight="startHighlightMatch"
      :book-member="friendly.bookMember.value"
      :friendly-suspended="friendlySuspended"
      @invite="startFriendly"
      @resume-game="yakobiNoteOpen = false; resumeSuspendedMatch()"
      @research="openResearch($event)"
      @start-match="startMatchFromNote"
      @start-measure="startMeasureMatch"
      @declare="declareGrade"
      @skill-data-consent="decideSkillDataConsent"
      @play-stats-opt-out="decidePlayStatsOptOut"
      @feedback="openFeedback('note')"
    />
    <ShogiReferenceDex
      v-if="referenceDexKind"
      ref="referenceDexView"
      :kind="referenceDexKind"
      :analysis-engine="dexFromMatch ? null : dexAnalysisEngine"
      :initial-id="referenceDexInitialId"
      :asset-base-url="assetBaseUrl"
      :back-label="dexBackLabel"
      @close="referenceDexKind = ''"
    />

    <header class="shogi-game__header">
      <div
        class="shogi-game__status"
        :class="{ 'shogi-game__status--check': sideToMoveInCheck && !reviewMode }"
        aria-live="polite"
      >
        <strong v-if="cpuThinkingShown && statusText.endsWith(THINKING_WORDS)">{{ statusText.slice(0, -THINKING_WORDS.length) }}<span class="shogi-game__roomy">{{ THINKING_WORDS }}</span><span class="shogi-game__narrow-only">考え中</span></strong>
        <strong v-else>{{ statusText }}</strong>
        <div
          v-if="cpuThinkingShown"
          class="shogi-game__think"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="cpuSearchGauge ? cpuGaugePercent : undefined"
          :aria-label="cpuSearchGauge
            ? `読んだ局面 ${formatNodeCount(Math.floor(cpuSearchGauge.nodes))}／${formatNodeCount(cpuSearchGauge.target)}`
            : '考え中'"
        >
          <div class="shogi-game__think-track">
            <div
              class="shogi-game__think-fill"
              :class="{ 'shogi-game__think-fill--busy': !cpuSearchGauge }"
              :style="cpuSearchGauge ? { width: `${cpuGaugePercent}%` } : undefined"
            />
          </div>
          <small v-if="cpuSearchGauge" class="shogi-game__think-count">
            {{ formatNodeCount(Math.floor(cpuSearchGauge.nodes)) }}／{{ formatNodeCount(cpuSearchGauge.target) }}
          </small>
        </div>
        <div
          v-if="measureAnalyzing"
          class="shogi-game__think"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="measureProgressPercent"
          aria-label="棋力の測定の進み具合"
          data-measuring
        >
          <div class="shogi-game__think-track">
            <div
              class="shogi-game__think-fill"
              :class="{ 'shogi-game__think-fill--busy': !analysisStage }"
              :style="analysisStage ? { width: `${measureProgressPercent}%` } : undefined"
            />
          </div>
          <small class="shogi-game__think-count">
            {{ analysisRunning ? `${ANALYSIS_STAGE_LABELS[analysisStage as keyof typeof ANALYSIS_STAGE_LABELS] ?? "解析"} ${analysisProgress}/${analysisTotal}` : "準備中" }}
          </small>
        </div>
        <span
          v-if="materialChip"
          :class="['shogi-game__material', `shogi-game__material--${materialChip.tone}`]"
          :aria-label="materialChip.aria"
          data-material-chip
        ><span v-if="materialChip.lead" class="shogi-game__roomy">{{ materialChip.lead }}</span>{{ materialChip.text }}</span>
        <span>{{ moveCount }}手目</span>
      </div>
      <div
        class="shogi-game__toolbar"
        :class="{ 'shogi-game__toolbar--learning': matchKind === 'learning' }"
      >
        <!--
          検討(棋譜解析・振り返り)を終えるボタンは、次へ進む唯一の道なので、画面の幅によらずメニューにしまわずに出す。
          押すとどこへ行くかを文字で示す(ホーム・竜王戦・教室・対局準備)。
        -->
        <button
          v-if="reviewMode && !measureAnalyzing"
          type="button"
          class="shogi-game__command shogi-game__command--complete"
          :disabled="!active"
          data-review-complete
          :aria-label="reviewCompleteLabel"
          :title="reviewCompleteLabel"
          @click="completeReview()"
        ><span class="shogi-game__complete-verb">完了</span><small class="shogi-game__complete-dest" aria-hidden="true">{{ reviewCompleteDest }}</small></button>
        <template v-if="!menuCollapsed && !reviewMode">
          <button
            type="button"
            class="shogi-game__command shogi-game__command--danger"
            :disabled="!active"
            @click="requestResign()"
          >投了</button>
          <button
            v-if="showHome && !researchMatch"
            type="button"
            class="shogi-game__command"
            :disabled="!active"
            @click="suspendConfirmOpen = true"
          >中断</button>
        </template>
        <!-- 研究の対局(docs/design/research-mode-design.mdの3-6)。対局の途中でも終局後でも、指した手を分岐に入れて研究へ戻る。 -->
        <button
          v-if="researchMatch && showHome"
          type="button"
          class="shogi-game__command shogi-game__research-return"
          data-research-return
          aria-label="研究に戻る"
          @click="returnToResearch"
        >研究へ</button>
        <!-- 対局中・検討中に図鑑を開く。画面の幅によらずメニューにしまわない。見終わると対局へ戻る。 -->
        <button
          type="button"
          class="shogi-game__command shogi-game__dex-open"
          aria-haspopup="dialog"
          :aria-expanded="dexShelfOpen"
          data-match-dex
          @click="openDexShelf"
        ><DexIcon kind="tesuji" class="shogi-game__dex-open-icon" />図鑑</button>
        <!-- 高校の団体戦は、仲間の盤をのぞく(docs/design/team-battle-design.mdの14章)。対局のはじめから置き、途中で出たり消えたりしない。 -->
        <button
          v-if="teamPeekBoards.length"
          type="button"
          class="shogi-game__command shogi-game__dex-open shogi-game__team-peek-open"
          aria-haspopup="dialog"
          :aria-expanded="teamPeekOpen"
          :aria-label="teamPeekLabel"
          data-team-peek-open
          @click="teamPeekSeat = null; openTeamPeek()"
        >仲間<span v-if="teamPeekMarks" class="shogi-game__team-peek-marks" aria-hidden="true" data-team-peek-marks>{{ teamPeekMarks }}</span></button>
        <button
          type="button"
          class="shogi-game__command shogi-game__menu-toggle"
          :aria-expanded="settingsOpen"
          aria-haspopup="menu"
          :aria-label="menuCollapsed ? 'メニュー' : '設定'"
          @click="toggleSettings"
        >
          <svg v-if="menuCollapsed" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <rect x="3" y="4" width="14" height="2" rx="1" />
            <rect x="3" y="9" width="14" height="2" rx="1" />
            <rect x="3" y="14" width="14" height="2" rx="1" />
          </svg>
          <span v-else>設定</span>
        </button>
      </div>
      <div v-if="settingsOpen" class="shogi-game__menu-backdrop" aria-hidden="true" @click="closeSettings"></div>
      <div v-if="settingsOpen" class="shogi-game__menu" role="menu" @keydown.esc="closeSettings">
        <template v-if="menuCollapsed && !reviewMode">
          <button
            type="button"
            role="menuitem"
            class="shogi-game__menu-item shogi-game__menu-item--danger"
            :disabled="!active"
            @click="closeSettings(); requestResign()"
          >投了する</button>
          <button
            v-if="showHome"
            type="button"
            role="menuitem"
            class="shogi-game__menu-item"
            :disabled="!active"
            @click="closeSettings(); suspendConfirmOpen = true"
          >対局を中断する</button>
        </template>
        <button
          v-if="matchStarted && !pregameOpen"
          type="button"
          role="menuitem"
          class="shogi-game__menu-item"
          data-kifu-export
          @click="exportCurrentKifu"
        >{{ KIFU_EXPORT_TEXT.button }}</button>
        <p v-if="kifuExportNotice" class="shogi-game__menu-notice" role="status" data-kifu-export-notice>{{ kifuExportNotice }}</p>
        <!-- 開発者に意見を送る(docs/design/feedback-design.md)。対局中なら今の局面もつけられる。 -->
        <button
          v-if="feedbackAllowed"
          type="button"
          role="menuitem"
          class="shogi-game__menu-item"
          data-feedback-open
          @click="openFeedback('match')"
        >{{ FEEDBACK_TEXT.open }}</button>
        <!-- 盤の反転は操作列からも切り替えられる。見出しのメニューにも同じ状態を表示する。 -->
        <button
          type="button"
          role="menuitemcheckbox"
          class="shogi-game__menu-item"
          aria-label="盤面を上下反転（ひふみんアイ）"
          :aria-checked="boardFlipOverride"
          @click="boardFlipOverride = !boardFlipOverride"
        >盤を反転（ひふみんアイ）<b>{{ boardFlipOverride ? "ON" : "OFF" }}</b></button>
        <button
          v-if="matchKind === 'learning'"
          type="button"
          role="menuitemcheckbox"
          class="shogi-game__menu-item"
          :aria-checked="movementArrowsEnabled"
          @click="movementArrowsEnabled = !movementArrowsEnabled"
        >選んだ駒の動きを矢印で表示<b>{{ movementArrowsEnabled ? "ON" : "OFF" }}</b></button>
        <button
          type="button"
          role="menuitemcheckbox"
          class="shogi-game__menu-item"
          :aria-checked="soundEnabled"
          data-sound-toggle
          @click="toggleSound"
        >効果音<b>{{ soundEnabled ? "ON" : "OFF" }}</b></button>
        <button
          v-if="matchStage"
          type="button"
          role="menuitemcheckbox"
          class="shogi-game__menu-item"
          :aria-checked="broadcastEnabled"
          data-broadcast-toggle
          @click="toggleBroadcast"
        >中継（勝率と控室）<b>{{ broadcastEnabled ? "ON" : "OFF" }}</b></button>
        <label class="shogi-game__menu-field">
          <span>やこび姫の助言</span>
          <select v-model="coachLevel" aria-label="対局中の助言">
            <option value="off">なし</option>
            <option value="encourage">応援のみ</option>
            <option value="detailed">詳しい助言</option>
          </select>
        </label>
        <button type="button" class="shogi-game__menu-close" @click="closeSettings">閉じる</button>
      </div>
    </header>

    <div
      v-if="pregameOpen"
      class="shogi-game__pregame"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pregame-title"
    >
      <div class="shogi-game__pregame-panel">
        <header class="shogi-game__pregame-titlebar">
          <!-- ホーム画面を表示する構成のときだけタイトルへ戻れる。 -->
          <button
            v-if="showHome"
            type="button"
            class="shogi-game__pregame-back"
            :aria-label="pregameBackLabel"
            data-pregame-back
            @click="leavePregame"
          >
            <span aria-hidden="true">←</span><span class="shogi-game__pregame-back-label">{{ pregameBackLabel }}</span>
          </button>
          <h2 id="pregame-title">対局設定</h2>
        </header>
        <div class="shogi-game__pregame-body">
          <div class="shogi-game__pregame-kind">
            <div class="shogi-game__segmented" role="radiogroup" aria-label="対局の種類">
              <button
                v-for="kind in MATCH_KIND_OPTIONS"
                :key="kind.value"
                type="button"
                role="radio"
                :aria-checked="matchKind === kind.value"
                @click="matchKind = kind.value"
              >
                {{ kind.label }}
              </button>
            </div>
            <small>{{ MATCH_KIND_OPTIONS.find(({ value }) => value === matchKind)?.description }}</small>
          </div>

          <section v-if="matchKind === 'normal'" class="shogi-game__pregame-section" aria-label="対局相手">
            <div class="shogi-game__pregame-row" data-pregame-row="opponent">
              <span class="shogi-game__pregame-row-label">対局相手:</span>
              <span class="shogi-game__pregame-value">{{ freeOpponent === "local" ? "プレイヤー同士" : cpuBrain === "reason" ? REASON_OPPONENT_TEXT.row : "CPU" }}</span>
              <button type="button" class="shogi-game__pregame-change" aria-label="対局相手を変更" @click="pregamePicker = 'opponent'">変更</button>
            </div>
            <p v-if="freeOpponent === 'local'" class="shogi-game__pregame-note">同じ端末で、先手・後手を交互に指すよ。盤の向きは「ひふみんアイ」で変えられるよ。</p>
            <p v-else-if="cpuBrain === 'reason'" class="shogi-game__pregame-note" data-pregame-reason-note>{{ REASON_OPPONENT_TEXT.note }}</p>
          </section>

          <!-- 開始局面で下に出る項目が変わるため、学習対局では最初に選ばせる。 -->
          <div v-if="matchKind === 'learning'" class="shogi-game__pregame-section shogi-game__pregame-start-type">
            <span id="pregame-start-type" class="shogi-game__pregame-row-label">開始局面</span>
            <div class="shogi-game__checks" role="radiogroup" aria-labelledby="pregame-start-type">
              <button
                v-for="option in LEARNING_START_OPTIONS"
                :key="option.value"
                type="button"
                role="radio"
                class="shogi-game__check"
                :aria-checked="learningStartType === option.value"
                @click="learningStartType = option.value as LearningStartType"
              >
                <span class="shogi-game__check-box" aria-hidden="true"></span>
                {{ option.label }}
              </button>
            </div>
          </div>

          <section
            v-for="side in pregameSides"
            :key="side.color"
            class="shogi-game__pregame-section shogi-game__pregame-side"
            :class="{ 'shogi-game__pregame-side--cpu': side.isCpu }"
            :aria-label="side.label"
          >
            <div class="shogi-game__pregame-side-head">
              <span class="shogi-game__pregame-side-label">{{ side.label }}<small v-if="side.role">{{ side.role }}</small></span>
              <img
                class="shogi-game__pregame-avatar"
                :src="pregameKingImageUrl(side.color)"
                alt=""
                draggable="false"
              />
              <span class="shogi-game__pregame-name">
                <strong>{{ side.name }}</strong>
                <small v-if="side.detail">{{ side.detail }}</small>
              </span>
              <!-- 手番（駒落ちでは駒を落とす側）を入れ替える。 -->
              <button
                v-if="side.color === 'white' && normalizedMode === 'cpu'"
                type="button"
                class="shogi-game__pregame-swap"
                :aria-label="pregameUsesHandicap ? '上手と下手を入れ替える' : '先手と後手を入れ替える'"
                :title="pregameUsesHandicap ? '上手と下手を入れ替える' : '先手と後手を入れ替える'"
                @click="swapPregameColors"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7 3v14M7 3 3 7M7 3l4 4M17 21V7M17 21l-4-4M17 21l4-4" />
                </svg>
              </button>
            </div>
            <div v-if="side.rows.length" class="shogi-game__pregame-rows">
              <template v-for="row in side.rows" :key="row.id">
                <div
                  v-if="row.kind === 'plan'"
                  class="shogi-game__pregame-row shogi-game__pregame-row--plan"
                  :data-pregame-row="row.id"
                >
                  <span class="shogi-game__pregame-row-label">{{ row.label }}:</span>
                  <span class="shogi-game__pregame-value">{{ row.value }}</span>
                  <span class="shogi-game__pregame-plan-buttons">
                    <button
                      type="button"
                      class="shogi-game__pregame-change shogi-game__pregame-auto"
                      aria-label="やこび姫のおすすめの作戦を見る"
                      data-plan-recommend
                      @click="openRecommendedPlan('pregame')"
                    >おすすめ</button>
                    <button
                      type="button"
                      class="shogi-game__pregame-change"
                      aria-label="あなたの作戦を変更"
                      @click="openPlanSheet('pregame')"
                    >変更</button>
                  </span>
                </div>
                <div
                  v-else
                  class="shogi-game__pregame-row"
                  :class="{ 'shogi-game__pregame-row--fresh': pregameFreshRows.has(row.id) }"
                  :data-pregame-row="row.id"
                >
                  <span v-if="pregameFreshRows.has(row.id)" class="shogi-game__pregame-fresh" aria-hidden="true"></span>
                  <span class="shogi-game__pregame-row-label">{{ row.label }}:</span>
                  <span class="shogi-game__pregame-value" :class="{ 'shogi-game__pregame-value--muted': row.disabled }">{{ row.value }}</span>
                  <button
                    type="button"
                    class="shogi-game__pregame-change"
                    :disabled="row.disabled"
                    :aria-label="`${side.label}の${row.label}を変更`"
                    @click="openPregameRow(row.id)"
                  >変更</button>
                </div>
              </template>
            </div>
          </section>

          <section class="shogi-game__pregame-section" aria-label="対局の条件">
            <div class="shogi-game__pregame-rows">
              <div
                v-for="row in pregameCommonRows"
                :key="row.id"
                class="shogi-game__pregame-row"
                :class="{ 'shogi-game__pregame-row--fresh': pregameFreshRows.has(row.id) }"
                :data-pregame-row="row.id"
              >
                <span v-if="pregameFreshRows.has(row.id)" class="shogi-game__pregame-fresh" aria-hidden="true"></span>
                <span class="shogi-game__pregame-row-label">{{ row.label }}:</span>
                <span class="shogi-game__pregame-value">{{ row.value }}</span>
                <button
                  type="button"
                  class="shogi-game__pregame-change"
                  :aria-label="`${row.label}を変更`"
                  @click="pregamePicker = row.id"
                >変更</button>
              </div>
            </div>
            <p
              v-if="learningFormationMessage"
              class="shogi-game__pregame-message"
              :class="{ 'shogi-game__pregame-message--error': learningStartBlocked }"
              role="status"
            >{{ learningFormationMessage }}</p>
            <p v-if="ratingRecommendation" class="shogi-game__pregame-message" data-rating-recommendation>
              あなたのレーティング: R{{ ratingState.rating }}（{{ nearestRatingLabel }}・{{ ratingState.games }}局）。
              おすすめの強さ: Lv.{{ playPreset.level }} {{ playPreset.label }}
              <button
                type="button"
                class="shogi-game__pregame-change"
                :disabled="searchNodes === playPreset.value"
                @click="searchNodes = playPreset.value"
              >おすすめにする</button>
            </p>
            <p v-if="pregameUsesHandicap" class="shogi-game__pregame-message">
              駒を落とす側（上手）は後手です。後手の欄の入れ替えボタンで、上手と下手を入れ替えられます。
            </p>
            <p v-if="matchKind === 'learning'" class="shogi-game__pregame-message">
              対局中は「駒の利き」ボタンで、各マスに利いている駒の数を表示できます。
              選んだ駒が動ける方向の矢印は、メニューの「選んだ駒の動きを矢印で表示」で切り替えられます。
            </p>
          </section>
        </div>
        <div class="shogi-game__pregame-footer">
          <p v-if="normalizedMode === 'cpu'" class="shogi-game__pregame-note">
            {{ engineUnavailable ? "簡易CPUで対局します" : engineReady ? "準備できました" : "対局AIを準備しています…" }}
          </p>
          <button
            type="button"
            class="shogi-game__pregame-start"
            :disabled="(normalizedMode === 'cpu' && !engineReady && !engineUnavailable) || learningStartBlocked"
            @click="beginMatch"
          >
            {{ normalizedMode === "cpu" && !engineReady && !engineUnavailable ? "準備中…" : "対局開始" }}
          </button>
        </div>
      </div>
      <PregamePicker
        v-if="pregamePickerConfig"
        :title="pregamePickerConfig.title"
        :sections="pregamePickerConfig.sections"
        :note="pregamePickerConfig.note"
        :action="pregamePicker === 'strength' ? MEASURE_PICKER_ACTION : null"
        @select="onPregamePick"
        @close="pregamePicker = ''"
        @action="pregamePicker = ''; openMeasureStart('pregame')"
      />
    </div>
    <!-- 作戦カードのシート。対局準備の「あなたの作戦」と、対局中のやこび姫補助の欄から開く。 -->
    <OpeningPlanSheet
      v-if="planSheet"
      :title="planSheet === 'cpu' ? 'CPUの作戦をえらぶ' : planSheet === 'pregame' ? 'あなたの作戦をえらぶ' : '作戦をえらぶ'"
      :mode="planSheet === 'cpu' ? 'cpu' : 'player'"
      :entries="planSheetEntries"
      :selected-id="planSheet === 'cpu' ? cpuPlanId : selectedPlanId"
      :selected-castle="planSheet === 'cpu' ? cpuDetailedCastle : selectedCastle"
      :selected-castle-auto="planSheet !== 'cpu' && castleAuto"
      :opponent-rook="planSheet === 'cpu' ? '' : castleAdviceContext(planSheet === 'game' ? 'game' : 'pregame').opponentRook"
      :bishop-exchanged="planSheet === 'cpu' ? false : castleAdviceContext(planSheet === 'game' ? 'game' : 'pregame').bishopExchanged"
      :broad-options="CPU_STRATEGY_OPTIONS"
      :broad-value="cpuStrategyDetailsOpen ? '' : cpuStrategy"
      :allow-clear="Boolean(selectedStrategy || selectedCastle)"
      :show-switch="!planUnlocks.all || showAllPlans"
      :show-all="showAllPlans"
      :note="planSheet === 'game' ? '今の局面から組める作戦だけを、完成までの手数つきで並べているよ。' : ''"
      @choose="choosePlan"
      @clear="clearPlan"
      :recommended-id="planSheet === 'cpu' ? '' : recommendedPlanId"
      :asset-base-url="assetBaseUrl"
      :player-color="planSheet === 'cpu' ? (selectedPlayerColor === 'black' ? 'white' : 'black') : planSheet === 'pregame' ? pregamePlayerColor : playerColorKey"
      @toggle-all="togglePlanSwitch"
      @fortune-result="onFortuneResult"
      @broad="chooseCpuBroadPlan"
      @close="closePlanSheet"
      :initial-detail-id="planSheetDetailId"
      @make="openOpeningMaker()"
    />

    <!--
      対戦相手と戦型の欄。行の数は対局の種類ごとに決め、対局の途中で増やさない(docs/design/stable-board-layout-design.mdの2-4)。
      戦型の行は、決まる前から取っておく。
    -->
    <section
      class="shogi-game__summary"
      :class="matchStage ? `shogi-game__summary--stage-${matchStage.weight}` : ''"
      aria-label="対戦相手と戦型"
    >
      <!--
        大会の1局は、対局の札にする(docs/design/match-stage-design.md)。どの大会の、どの局で、何を賭けているかを、対局中ずっと見せる。
        番勝負は星取り(○勝ち・●負け・◇この局)も出す。タイトル戦は対局場と、二日制の何日目かも出す。
      -->
      <div
        v-if="matchStage"
        class="shogi-game__stage-band"
        :class="[`shogi-game__stage-band--${matchStage.weight}`, matchStage.tone ? `shogi-game__stage-band--${matchStage.tone}` : '']"
        data-match-stage
        :data-stage-weight="matchStage.weight"
      >
        <p class="shogi-game__stage-head">
          <span class="shogi-game__stage-event">{{ matchStage.eventText }}</span>
          <strong>{{ matchStage.shortLabel ?? matchStage.label }}</strong>
          <!--
            昼休みのあとは「1日目・ふりかえり」、封じ手のあとは「2日目・まとめ」のボタン。押すと、そこまでの将棋を盤でふりかえる
            (docs/design/title-match-day-design.mdの1章と9章)。
          -->
          <button
            v-if="stageDayText && titleDay?.meal"
            type="button"
            class="shogi-game__stage-day shogi-game__stage-day--button"
            data-stage-day
            data-day-summary-open
            @click="daySummaryOpen = true"
          >{{ stageDayText }}・{{ titleDay.seal ? "まとめ" : "ふりかえり" }}</button>
          <span v-else-if="stageDayText" class="shogi-game__stage-day" data-stage-day>{{ stageDayText }}</span>
        </p>
        <p v-if="matchStage.venue" class="shogi-game__stage-venue">対局場 {{ matchStage.venue }}</p>
        <p class="shogi-game__stage-line">
          <span
            v-if="matchStage.need"
            class="shogi-game__stage-marks"
            role="img"
            :aria-label="matchStage.score ? `ここまで${matchStage.score}` : 'この局が最初'"
          >
            <i
              v-for="(mark, index) in matchStage.marks"
              :key="index"
              :class="`shogi-game__stage-mark--${mark}`"
            >{{ mark === "win" ? "○" : "●" }}</i>
            <i class="shogi-game__stage-mark--now">◇</i>
          </span>
          <b v-if="matchStage.stakes" class="shogi-game__stage-stakes">{{ matchStage.stakes }}</b>
          <!-- 戦型は星取りの行の右に入れる。星取りのない局でも、この行は取っておく。 -->
          <span v-if="stageFormationText" class="shogi-game__stage-formations" data-stage-formations>{{ stageFormationText }}</span>
        </p>
        <!--
          中継の勝率バー(docs/design/tournament-match-presence-design.mdの3章)。左が先手(青)、右が後手(赤)。数字は自分の勝率だけ。
          助言の読みの評価値から、棋譜解析の振り返りと同じ式で出す。助言が「なし」のときと、設定で中継を切ったときは出さない。
        -->
        <div
          v-if="broadcastShown"
          class="shogi-game__broadcast"
          role="meter"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="broadcastRate === null ? undefined : Math.round(broadcastRate * 100)"
          :aria-label="`AIの読みの勝率 あなた${formatWinRate(broadcastRate)}`"
          data-broadcast
        >
          <span class="shogi-game__broadcast-tag">中継</span>
          <span class="shogi-game__broadcast-bar" aria-hidden="true">
            <i class="shogi-game__broadcast-black" :style="{ width: `${broadcastBlackShare * 100}%` }"></i>
          </span>
          <span class="shogi-game__broadcast-rate">あなた {{ formatWinRate(broadcastRate) }}</span>
        </div>
        <!-- ペア将棋は、相手の行と中継の1行の代わりに、4人の手番の帯(docs/design/pair-shogi-design.mdの5-2)。 -->
        <PairTurns v-if="pairGame" :turns="pairMatch.turns.value" />
        <!-- 押すと、いまの盤の勢いを足して戦闘力を測る(対局中のスカウター。docs/design/power-scouter-design.mdの4章)。 -->
        <button
          v-if="!pairGame"
          type="button"
          class="shogi-game__stage-opponent"
          :disabled="!matchScouterReady"
          :aria-label="matchScouterReady ? `対 ${cpuDisplayName}。スカウターで戦闘力を測る` : `対 ${cpuDisplayName}`"
          data-match-scouter
          @click="matchScouter?.openScouter()"
        >
          <!-- 相手の顔(期の画面と同じ判子。羽音は絵)。表情は形勢で3段(docs/design/tournament-match-presence-design.mdの2章)。 -->
          <span
            v-if="opponentFace"
            class="shogi-game__opponent-face"
            :class="[`shogi-game__opponent-face--${opponentFace.tone}`, `shogi-game__opponent-face--${opponentFace.mood}`]"
            role="img"
            :aria-label="`${opponentFace.name}さん（${opponentFace.moodLabel}）`"
            data-opponent-face
            :data-mood="opponentFace.mood"
          ><img v-if="opponentFace.sprite" :src="opponentFace.sprite" alt="" draggable="false"><span v-else aria-hidden="true">{{ opponentFace.char }}</span></span>
          <span class="shogi-game__stage-name"><span class="shogi-game__stage-vs">対 </span>{{ cpuColor === Color.BLACK ? "☗" : "☖" }}{{ cpuDisplayName }}</span>
          <span v-if="matchScouterReady" class="scouter__open-lens shogi-game__stage-lens" aria-hidden="true"></span>
        </button>
        <!--
          中継の1行。相手の一言・特殊能力の札・ほかの対局の速報を、決まった高さの1行に出す(盤の大きさを変えない)。
          押すと消える。特殊能力の札 → 相手の一言 → 速報の順に、新しいものを上書きする。
        -->
        <p
          v-if="!pairGame"
          class="shogi-game__presence-line"
          :class="presenceLine ? `shogi-game__presence-line--${presenceLine.kind} shogi-game__presence-line--${presenceLine.tone}` : ''"
          role="status"
          aria-live="polite"
          data-presence-line
          @click="presenceLine = null"
        ><span v-if="presenceLine" :key="presenceLine.id" :title="presenceLine.text">{{ presenceLine.text }}</span></p>
      </div>
      <!--
        棋力測定の対局の札(docs/design/skill-measure-design.mdの6章)。測定中だと、対局中ずっと分かるようにする。
        何局目か・相手・補助がお休みなことを、大会の対局の札と同じ場所に1枚で出す。
      -->
      <div v-else-if="measureBand" class="shogi-game__measure-band" data-measure-band>
        <p class="shogi-game__measure-band-head">
          <span class="shogi-game__measure-band-tag">棋力測定</span>
          <strong>{{ measureBand.title }}</strong>
        </p>
        <p class="shogi-game__measure-band-opponent">対 {{ cpuColor === Color.BLACK ? "☗" : "☖" }}{{ cpuDisplayName }}<small v-if="cpuStrengthLabel">{{ cpuStrengthLabel }}</small></p>
        <p class="shogi-game__measure-band-note">{{ measureBand.note }}</p>
      </div>
      <div v-else-if="cpuColor !== null" class="shogi-game__summary-opponent">
        <b>対戦相手</b>
        <span>{{ cpuColor === Color.BLACK ? "☗" : "☖" }}{{ cpuDisplayName }}<small v-if="cpuStrengthLabel">{{ cpuStrengthLabel }}</small></span>
      </div>
      <!-- 戦型。決まるまでは「―」を薄く出して行を取っておく(大会の札では、星取りの行に入れる)。 -->
      <template v-if="!matchStage">
        <div
          v-for="side in summaryFormations"
          :key="side.label"
          class="shogi-game__summary-formation"
          :class="{ 'shogi-game__summary-formation--pending': !side.text }"
          data-summary-formation
        ><b>{{ side.label }}</b><span>{{ side.text || "―" }}</span></div>
      </template>
      <!-- 相手に礼をする・ひとこと話しかける(docs/design/greeting-design.md)。札に重ねて置き、行は増やさない。 -->
      <GreetingTalk
        v-if="greeting.shown.value"
        :place="pairGame ? 'pair' : matchStage ? 'band' : 'plain'"
        :mode="greeting.mode.value"
        :words="greeting.words.value"
        :opened="greeting.opened.value"
        :line="greeting.line.value"
        @press="greeting.press"
        @say="greeting.say"
        @resign="greeting.close(); requestResign()"
        @close="greeting.close"
        @dismiss="greeting.endLine"
      />
    </section>

    <section v-if="uiLayout === 'wide'" class="shogi-game__kifu" aria-label="棋譜">
      <h2>棋譜</h2>
      <ol ref="kifuList">
        <li v-if="!kifuEntries.length" class="shogi-game__kifu-empty">まだ指し手はありません</li>
        <li
          v-for="entry in kifuEntries"
          :key="entry.ply"
          :class="{ 'shogi-game__kifu-current': entry.ply === currentKifuPly }"
        >
          <button
            v-if="reviewMode && !reviewCpuEnabled"
            type="button"
            @click="goToReviewLinePly(entry.ply)"
          ><small>{{ entry.ply }}</small>{{ entry.text }}</button>
          <span v-else><small>{{ entry.ply }}</small>{{ entry.text }}</span>
        </li>
      </ol>
    </section>

    <div
      ref="boardShell"
      class="shogi-game__board-shell"
      :class="boardImpact ? `shogi-game__board-shell--impact-${boardImpact.stage}` : ''"
      :data-impact="boardImpact?.stage"
      @pointerdown.capture="onBoardShellPointerDown"
      @pointerup.capture="onBoardShellPointerUp"
      @pointercancel.capture="reviewSwipe = null"
    >
      <span v-if="boardImpact" :key="boardImpact.id" class="shogi-game__board-impact" aria-hidden="true"></span>
      <!-- 封じ手の番の帯(docs/design/seal-break-design.mdの2-1)。盤の上の端に細く出し、盤はふさがない。 -->
      <p v-if="sealTurn && !sealConfirm" class="shogi-game__seal-band" role="status" data-seal-band>
        <i class="shogi-game__stage-envelope" aria-hidden="true"></i>この手が封じ手
      </p>
      <ShogiMatchBoard
        :sfen="currentSfen"
        :last-move="lastMove"
        :allow-move="canMove"
        :enable-drag-and-drop="enableDragAndDrop"
        :flip="flipBoard"
        :mobile="mobile || boardLayout === 'portrait'"
        :layout="boardLayout"
        :asset-base-url="assetBaseUrl"
        :black-player-name="effectiveBlackPlayerName"
        :white-player-name="effectiveWhitePlayerName"
        :black-player-detail="cpuColor === Color.BLACK ? cpuStrengthLabel : ''"
        :white-player-detail="cpuColor === Color.WHITE ? cpuStrengthLabel : ''"
        :player-countdown="playerCountdown"
        :clocks="matchClocks"
        :fast-clock="matchClocks?.fast ?? ''"
        :opponent-thought="opponentThought"
        :candidates="boardCandidates"
        :attack-marks="boardAttackMarks"
        :float-labels="captureFloatLabels"
        :mark-squares="boardEscapeMarks.length ? boardEscapeMarks : magicMarks"
        :risk-destinations="boardRiskDestinations"
        :risk-squares="boardRiskSquares"
        :waza-glow="wazaGlow"
        :finish-effect="finishFx"
        :threat-arrows="boardThreatArrows"
        :ghost-pieces="planGhosts"
        :movement-arrows="matchKind === 'learning' && movementArrowsEnabled && matchStarted && !pregameOpen"
        @usi-move="onPlayerMove"
      />
      <Transition name="shogi-game__callout">
        <div
          v-if="checkCallout"
          :key="checkCallout.id"
          class="shogi-game__check-callout"
          :class="{ 'shogi-game__check-callout--defend': checkCallout.checkedIsHuman }"
          role="status"
        >
          <strong>王手！</strong>
          <small v-if="checkCallout.explain">{{ checkCallout.explain }}</small>
        </div>
      </Transition>
      <Transition name="shogi-game__callout">
        <div
          v-if="furigomaCallout && !checkCallout"
          :key="furigomaCallout.id"
          class="shogi-game__furigoma"
          :class="{ 'shogi-game__furigoma--shake': furigomaCallout.phase === 'shake' }"
          role="status"
          data-furigoma
          :data-furigoma-phase="furigomaCallout.phase"
          @click="landFurigoma({ skipped: true })"
        >
          <!-- 振っているあいだは、歩の面を見せずに揺らす。撒く音で、表と裏を見せる。 -->
          <span class="shogi-game__furigoma-pieces" aria-hidden="true" :key="furigomaCallout.phase">
            <img
              v-for="(face, index) in furigomaCallout.faces"
              :key="index"
              :src="furigomaPieceUrl(furigomaCallout.phase === 'shake' ? 'fu' : face)"
              :style="{ animationDelay: `${furigomaCallout.phase === 'shake' ? index * 37 : index * 70}ms` }"
              alt=""
            >
          </span>
          <strong>振り駒</strong>
          <small>{{ furigomaCallout.phase === "shake" ? "歩を5枚、振っているよ…" : furigomaCallout.text }}</small>
        </div>
      </Transition>
      <!--
        大会の大一番とタイトル戦の、開幕の札と封じ手の札(docs/design/match-stage-design.md)。盤の操作は妨げず、盤を触るとすぐ消える。
      -->
      <Transition name="shogi-game__callout">
        <div
          v-if="stageCard && (matchStage || stageCard.kind === 'measure') && !checkCallout"
          :key="stageCard.id"
          class="shogi-game__stage-card"
          :class="[`shogi-game__stage-card--${stageCard.kind}`, `shogi-game__stage-card--${matchStage?.weight ?? 'plain'}`]"
          role="status"
          data-stage-card
          :data-stage-card-kind="stageCard.kind"
        >
          <!-- 棋力測定の始まりの札。ふだんどおり指せばよいことと、補助がお休みなことを伝える。 -->
          <template v-if="stageCard.kind === 'measure'">
            <small>棋力測定</small>
            <strong>{{ measureBand?.title }}</strong>
            <span>{{ measureBand?.detail }}</span>
            <b>{{ measureBand?.note }}</b>
          </template>
          <template v-else-if="stageCard.kind === 'opening' && matchStage">
            <!--
              羽音との一局は、札の上に羽音の胸から上(立ち絵)と「ライバル」の名札を出す。
              立ち絵は、この札だけ。ほかの場面(VS画面も)はドット絵(docs/design/hanane-rival-design.mdの12章)。
            -->
            <span v-if="rivalName" class="shogi-game__stage-card-rival" data-stage-card-rival>
              <HananePortrait crop="bust" small :asset-base-url="assetBaseUrl" />
              <em>ライバル {{ rivalName }}</em>
            </span>
            <small>{{ matchStage.eventText }}</small>
            <em v-if="matchStage.longestDay" class="shogi-game__stage-card-longest" data-longest-day>将棋界の一番長い日</em>
            <!-- 師匠の1年で育てた弟子との一局(docs/design/disciple-mode-design.mdの32章)。 -->
            <em v-if="tournamentOpponent?.disciple" class="shogi-game__stage-card-longest" data-stage-card-disciple>弟子との一局</em>
            <em v-else-if="tournamentOpponent?.rivalDisciple" class="shogi-game__stage-card-longest" data-stage-card-disciple>羽音の弟子との一局</em>
            <em v-else-if="rivals.stageText.value" class="shogi-game__stage-card-longest" data-stage-card-foe>{{ rivals.stageText.value }}</em>
            <strong>{{ matchStage.shortLabel ?? matchStage.label }}</strong>
            <span v-if="matchStage.venue" class="shogi-game__stage-card-venue">{{ matchStage.venue }}</span>
            <span v-if="matchStage.weight === 'title'" class="shogi-game__stage-card-sides">
              <span v-for="side in matchStage.sides" :key="side.role" :class="{ 'shogi-game__stage-card-you': side.you }">
                <em>{{ side.role }}</em>{{ side.name }}
              </span>
            </span>
            <b v-if="matchStage.stakes">{{ matchStage.stakes }}</b>
          </template>
          <template v-else-if="stageCard.kind === 'seal' && matchStage">
            <i class="shogi-game__stage-envelope" aria-hidden="true"></i>
            <small>1日目はここまで</small>
            <strong>封じ手</strong>
            <span>この手を封筒にしまって、2日目に開けるよ</span>
            <em v-if="unsealView?.predicted" class="shogi-game__stage-card-predict" data-seal-predict>控室の予想は{{ unsealView.predicted }}</em>
          </template>
          <!-- 2日目の朝(docs/design/seal-break-design.mdの2-6)。このあと開封の札、そして封じ手が盤に指される。 -->
          <template v-else-if="stageCard.kind === 'morning' && matchStage">
            <i class="shogi-game__stage-sun" aria-hidden="true"></i>
            <small>{{ matchStage.eventText }} {{ matchStage.shortLabel ?? matchStage.label }}</small>
            <strong data-morning-card>2日目の朝</strong>
            <span>両対局者が盤の前にそろったよ。立会人が封筒を開けるよ</span>
          </template>
          <!-- お昼の休憩(docs/design/title-match-day-design.mdの8-1)。器の絵と、選んだ勝負メシ・一言・相手の注文。 -->
          <template v-else-if="stageCard.kind === 'lunch' && lunchShown">
            <i class="shogi-game__stage-bowl" aria-hidden="true"></i>
            <small>{{ lunchShown.title }}</small>
            <strong data-lunch-card-meal>{{ lunchShown.meal }}</strong>
            <span v-if="lunchShown.note">{{ lunchShown.note }}</span>
            <em
              v-if="lunchShown.other"
              class="shogi-game__stage-card-predict"
              :class="{ 'shogi-game__stage-card-predict--hit': lunchShown.same }"
              data-lunch-card-other
            >{{ lunchShown.other }}</em>
          </template>
          <!-- 2日目の朝、立会人が封筒を開けて封じ手を読み上げる。控室の予想と同じなら「予想どおり」。 -->
          <template v-else>
            <i class="shogi-game__stage-envelope shogi-game__stage-envelope--open" aria-hidden="true"></i>
            <small>2日目の朝</small>
            <strong>封じ手の開封</strong>
            <span>{{ unsealView?.opener }}</span>
            <b data-unseal-move>{{ unsealView?.move }}</b>
            <em
              v-if="unsealView?.verdict"
              class="shogi-game__stage-card-predict"
              :class="{ 'shogi-game__stage-card-predict--hit': unsealView.matched }"
              data-unseal-verdict
            >{{ unsealView.verdict }}</em>
          </template>
        </div>
      </Transition>
      <!--
        大会の終局の判子(docs/design/tournament-match-presence-design.mdの6章)。勝った瞬間に盤の上へ押し、1.2秒で結果の窓へ。
        言葉は期の画面の節目の判子と同じ。盤を触ると、すぐ結果の窓へ進む。負けたときは押さない。
      -->
      <div
        v-if="finishStampShown && !resultDialogOpen && !reviewMode"
        :key="finishStampShown.id"
        class="shogi-game__finish-stamp"
        :class="`shogi-game__finish-stamp--${finishStampShown.size}`"
        role="status"
        data-finish-stamp
      >
        <b>{{ finishStampShown.seal }}</b>
        <span v-if="finishStampShown.title">{{ finishStampShown.title }}</span>
        <!-- 詰ませて勝ったときの寄せ(docs/design/mate-finish-design.md)。長い寄せほど目立たせ、自己最長なら添える。 -->
        <em v-if="finishMate && !readOut.win.value" :class="['shogi-game__finish-mate', `shogi-game__finish-mate--${finishMate.tier}`]" data-finish-mate>
          {{ finishMate.text }}<small v-if="finishMate.best">自己最長！</small>
        </em>
        <ReadOutFinish v-if="readOut.win.value" :win="readOut.win.value" />
        <i v-if="finishStampShown.confetti" class="shogi-game__confetti" aria-hidden="true">
          <i v-for="piece in 14" :key="piece" :style="{ '--piece': piece }"></i>
        </i>
      </div>
      <!-- 大会でない対局で読み切ったときの言葉(docs/design/read-out-design.mdの3章)。判子は押さず、同じ場所に言葉だけ。 -->
      <div v-if="readOut.win.value && !finishStampShown && !resultDialogOpen && !reviewMode" class="shogi-game__finish-stamp" role="status">
        <ReadOutFinish :win="readOut.win.value" />
      </div>
      <!-- 技の演出(docs/design/move-waza-design.md)。手筋・囲い・戦法の名前の帯。押せない(盤の操作を止めない)。 -->
      <WazaCutin v-if="wazaCutin && !checkCallout && !stageCard && !climax.band.value" :key="wazaCutin.id" :cutin="wazaCutin" />
      <!-- 逆転・しのいだ・間に合った(docs/design/game-climax-design.md)。 -->
      <ClimaxBand v-if="climax.band.value && !checkCallout && !stageCard" :key="`climax-${climax.band.value.id}`" :band="climax.band.value" />
      <!-- 囲い完成の知らせ。教室の「囲いを組もう」と同じく、組み上げた瞬間をほめる(技の演出を消しているとき)。 -->
      <Transition name="shogi-game__callout">
        <div
          v-if="castleCallout && !checkCallout && !furigomaCallout && !stageCard"
          :key="castleCallout.id"
          class="shogi-game__castle-callout"
          :class="{ 'shogi-game__castle-callout--tip': castleCallout.tip }"
          role="status"
          data-castle-callout
        >
          <!-- 教室のコツの形ができた札(21-14-2)。囲いの札と同じ場所・形で、上の行を「教室のコツ」にする。 -->
          <template v-if="castleCallout.tip">
            <small data-tip-callout>{{ castleCallout.tip.head ?? "教室のコツ" }}</small>
            <strong>{{ castleCallout.tip.title }}</strong>
            <small>{{ castleCallout.tip.line }}</small>
          </template>
          <template v-else>
            <small v-if="castleCallout.first">はじめて！</small>
            <strong>{{ castleCallout.label }} 完成！</strong>
            <small>{{ castleCallout.first ? "終局後、コレクションに印がつくよ" : "玉が堅くなったね" }}</small>
          </template>
        </div>
      </Transition>
    </div>

    <!--
      やこび姫の欄(docs/design/stable-board-layout-design.md)。台詞と補助(定跡の案内・札)を1つの入れ物に入れる。
      縦積みでは盤の下の決まった高さの欄にし、中身が変わっても盤を動かさない。横並びとPCでは包みを消し(display: contents)、
      台詞と補助をそれぞれグリッドに置く。
    -->
    <div class="shogi-game__dock" data-dock>
      <section class="shogi-game__coach" aria-label="やこび姫">
        <div class="shogi-game__portrait">
          <img
            ref="portraitImage"
            class="shogi-game__character"
            :src="coachPortraitUrl"
            :srcset="coachPortraitSrcsetValue"
            :sizes="coachPortraitSizesValue"
            :data-expression="coachExpression"
            alt="助言役のやこび姫"
          >
          <!-- 顔を押すと、この対局のさっきの話(直近3つ)を見られる(N11)。 -->
          <button
            v-if="recentTalk.length && matchStarted && !reviewMode"
            type="button"
            class="shogi-game__portrait-talk"
            :aria-expanded="talkOpen"
            aria-label="やこび姫のさっきの話を見る"
            data-coach-talk
            @click="talkOpen = !talkOpen"
          ></button>
        </div>
        <div v-if="talkOpen && recentTalk.length" class="shogi-game__talk" role="dialog" aria-label="さっきの話" data-coach-talk-list @click="talkOpen = false">
          <p class="shogi-game__talk-title">さっきの話</p>
          <p v-for="line in recentTalk" :key="`${line.ply}-${line.text}`"><small>{{ line.ply }}手目</small>{{ line.text }}</p>
        </div>
        <div v-if="activeCoachText" class="shogi-game__dialogue" :class="{ 'shogi-game__dialogue--partner': partnerSpeaking }">
          <!-- 相棒が話すときは、炎の印の代わりに顔と名前を出す(docs/design/jantama-reference-design.mdの11章)。 -->
          <span v-if="partnerSpeaking" class="shogi-game__dialogue-partner" :data-partner-speaker="partnerSpeaking.id">
            <img
              class="shogi-game__partner-face"
              :class="`shogi-game__partner-face--${partnerSpeaking.faceKind}`"
              :src="partnerSpeaking.face"
              alt=""
              draggable="false"
            ><b>{{ partnerSpeaking.short }}</b>
          </span>
          <span v-else class="shogi-game__dialogue-icon" aria-hidden="true">
            <svg viewBox="0 0 26 32" focusable="false">
              <path
                class="shogi-game__flame-outer"
                d="M13 1.5c1.1 4.8-1.6 7-3.6 9.7-2.1 2.9-3.8 5.6-3.8 9.1 0 5.8 3.8 10.2 8.9 10.2 5.8 0 9.9-4.2 9.9-10.1 0-4.8-2.7-9.2-7.2-13.5.3 3.3-.7 5.6-2.6 7.3.5-5.4-1.1-9.3-1.6-12.7Z"
              />
              <path
                class="shogi-game__flame-inner"
                d="M14.8 15.1c.2 2.1-.5 3.4-1.7 4.7-1.1 1.3-1.8 2.6-1.8 4.2 0 2.6 1.7 4.6 4.2 4.6 2.7 0 4.6-2 4.6-4.7 0-2.5-1.6-5.2-5.3-8.8Z"
              />
            </svg>
          </span>
          <span class="shogi-game__dialogue-text"><template
            v-for="(segment, index) in dialogueSegments"
            :key="index"
          ><ruby v-if="segment.ruby">{{ segment.text }}<rt>{{ segment.ruby }}</rt></ruby><template
            v-else
          >{{ segment.text }}</template></template><small
            v-if="reasonShown && adviceReasonText && !hintText && !partnerHelp.reply.value"
            class="shogi-game__dialogue-reason"
            data-coach-reason
          >{{ adviceReasonText }}<button
            v-if="adviceReasonDex"
            type="button"
            class="shogi-game__reason-dex"
            data-coach-reason-dex
            :aria-label="`図鑑で「${adviceReasonDex.name}」を見る`"
            :title="`図鑑で「${adviceReasonDex.name}」を見る`"
            @click="openAdviceDex"
          >？</button></small></span>
          <!-- 「なぜ？」で理由を1行足す(N11)。答えの手は言わない。 -->
          <button
            v-if="adviceReasonText && !hintText && !partnerHelp.reply.value && !reasonShown"
            type="button"
            class="shogi-game__why"
            data-coach-why
            @click="reasonShown = true"
          >なぜ？</button>
        </div>
      </section>

      <section
        v-if="openingGuideShown || phaseGuide || partnerHelp.opened.value"
        class="shogi-game__opening-guide"
        :class="{ 'shogi-game__opening-guide--collapsed': openingGuideCollapsed }"
        :aria-label="openingGuideShown || !phaseGuide ? 'やこび姫補助' : phaseGuide.title"
      >
        <h2>{{ openingGuideShown || !phaseGuide ? "定跡の案内" : phaseGuide.title }}</h2>
        <p v-if="openingGuideShown && !openingGuideAvailable" class="shogi-game__opening-guide-note">駒落ちや完成形スタートの対局では、定跡ガイドはお休みだよ！</p>
        <!--
          定跡の案内が終わったら、同じ欄の中身を、中盤は作戦ボード、終盤は寄せの速度計に替える(docs/design/phase-guide-design.md)。
          答えの手は言わず、考える場所だけを出す。欄の大きさと位置は変えない。
        -->
        <div
          v-if="!openingGuideShown && phaseGuide"
          class="shogi-game__phase-guide"
          :class="`shogi-game__phase-guide--${phaseGuide.phase}`"
          :data-phase-guide="phaseGuide.phase"
          role="status"
        >
          <div class="shogi-game__phase-head">
            <span class="shogi-game__phase-tag" aria-hidden="true">{{ phaseGuide.title }}</span>
            <p v-if="phaseMiddle" class="shogi-game__phase-main" data-phase-policy>{{ phaseMiddle.policy.text }}</p>
            <p v-else-if="phaseEnd" class="shogi-game__phase-main shogi-game__phase-action" data-phase-action>{{ phaseEnd.action.text }}</p>
          </div>
          <p v-if="phaseIntroText" class="shogi-game__phase-intro" data-phase-intro>{{ phaseIntroText }}</p>
          <div v-if="phaseMiddle" class="shogi-game__phase-kings" data-phase-kings>
            <span
              v-for="king in phaseMiddle.kings"
              :key="king.side"
              class="shogi-game__phase-king"
              :aria-label="`${king.label}の堅さ ${king.pips}／5 ${king.word}`"
            >
              <b>{{ king.label }}</b>
              <span class="shogi-game__phase-pips" aria-hidden="true"><i v-for="n in 5" :key="n" :class="{ on: n <= king.pips }" /></span>
              {{ king.word }}
            </span>
          </div>
          <!-- はじめての1行が出ているあいだは、補足の行を休ませる(縦積みの欄で切れないように)。 -->
          <template v-if="phaseMiddle && !phaseIntroText">
            <p v-if="phaseMiddle.fileText" class="shogi-game__phase-note" data-phase-file>{{ phaseMiddle.fileText }}</p>
            <p v-if="phaseMiddle.tesuji" class="shogi-game__phase-note" data-phase-tesuji>{{ PHASE_GUIDE_TEXT.tesuji }}</p>
          </template>
          <div
            v-if="phaseEnd"
            class="shogi-game__phase-meter"
            :class="{ 'shogi-game__phase-meter--flash': phaseAttackFlash }"
            data-phase-meter
          >
            <template v-for="row in [{ ...phaseEnd.attack, kind: 'attack' }, { ...phaseEnd.risk, kind: 'risk' }]" :key="row.kind">
              <b>{{ row.label }}</b>
              <span
                class="shogi-game__phase-bars"
                :class="`shogi-game__phase-bars--${row.kind}`"
                aria-hidden="true"
              ><i v-for="n in 4" :key="n" :class="{ on: n <= row.level }" /></span>
              <span :aria-label="`${row.label} ${row.level}／4 ${row.text}`">{{ row.text }}</span>
            </template>
          </div>
        </div>
        <!--
          作戦は、完成形の小さな盤が描かれた作戦カードで選ぶ(docs/design/opening-guide-ux-design.md)。
          作戦を選んでいないあいだは、何をする欄かを1行で伝えるボタンにたたむ。押すと作戦カードのシートを開く。
          序盤(PLAN_CHOICE_MAX_PLY手目まで)を過ぎたり、今の局面から組める作戦がなくなったりしたら、ボタンごと消す(13章)。
        -->
        <button
          v-if="openingGuideCollapsed"
          type="button"
          class="shogi-game__opening-expand"
          data-plan-open
          @click="openPlanSheet('game')"
        >
          <span>戦法・囲いを選ぶ</span>
          <small>選ぶと、組み上がるまでの手を矢印で案内するよ！</small>
        </button>
        <div v-else-if="planCardShown" class="shogi-game__opening-plan">
          <button
            type="button"
            class="shogi-game__opening-plan-card"
            data-plan-open
            :disabled="!planChoiceOpen"
            :aria-label="`作戦: ${selectedPlanLabel}。${planChoiceOpen ? '押すと作戦を変えられるよ' : ''}`"
            @click="openPlanSheet('game')"
          >
            <FormationThumb
              class="shogi-game__opening-plan-thumb"
              :strategy-id="selectedStrategy"
              :castle-id="selectedCastle"
              :filled-squares="planFilledSquares"
            />
            <span class="shogi-game__opening-plan-text">
              <span class="shogi-game__opening-plan-line" data-plan-strategy><em>戦法</em>{{ selectedStrategyLabel || "なし" }}</span>
              <span class="shogi-game__opening-plan-line" data-plan-castle><em>囲い</em><template v-if="castleAuto && selectedCastleLabel">おすすめ：</template>{{ selectedCastleLabel || "なし" }}</span>
              <small v-if="planProgress && planProgress.total"><span class="shogi-game__roomy">完成まで、</span>あと{{ planProgress.total - planProgress.filled }}マス<span class="shogi-game__roomy">。盤の矢印の手を指そう</span><span v-if="openingGuideStatus" class="shogi-game__tight" aria-hidden="true">・{{ openingGuideStatus }}</span></small>
              <small v-else-if="openingPlanComplete">完成！</small>
            </span>
          </button>
          <div class="shogi-game__opening-plan-actions">
            <button v-if="planChoiceOpen" type="button" data-plan-change @click="openPlanSheet('game')">作戦を変える</button>
            <button
              v-if="planProgress"
              type="button"
              role="switch"
              class="shogi-game__opening-plan-ghosts"
              :aria-checked="planGhostsOn"
              data-plan-ghosts
              aria-label="完成形を盤に出す"
              @click="togglePlanGhosts"
            >完成形<span class="shogi-game__opening-plan-long">を盤に出す</span><span class="shogi-game__opening-plan-switch" aria-hidden="true">{{ planGhostsOn ? "ON" : "OFF" }}</span></button>
          </div>
        </div>
        <!-- 中断したら、理由を一言で伝え、今の局面から近い作戦を並べる。押せばすぐ続けられる。 -->
        <div v-if="planInterruption" class="shogi-game__plan-interrupt" data-plan-interruption role="status">
          <p><b>作戦を変えよう</b>{{ planInterruption.reason }}</p>
          <div>
            <button
              v-for="suggestion in planInterruption.suggestions"
              :key="`${suggestion.kind}:${suggestion.id}`"
              type="button"
              @click="chooseSuggestedPlan(suggestion.kind, suggestion.id)"
            >{{ suggestion.label }}<small>あと{{ suggestion.distance }}手</small></button>
            <button type="button" @click="openPlanSheet('game')">ほかの作戦を見る</button>
          </div>
        </div>
        <!--
          やこび姫の作戦の助言(docs/design/coach-plan-advice-design.md)。AIが飛車を振る手を強く勧めるときに出す。
          根拠は2手に絞って読み直した点数。「にする」で作戦カードに入れ、矢印と薄い駒で案内する。
        -->
        <div v-if="coachPlanOffer" class="shogi-game__plan-interrupt shogi-game__plan-offer" data-plan-offer role="status">
          <p><b>作戦の提案</b>{{ coachPlanOffer.label }}</p>
          <p class="shogi-game__plan-offer-basis" data-plan-offer-basis>
            <span>AIの読み</span>
            <span>飛車を振る {{ coachPlanOffer.swingText }} <b>{{ coachPlanOffer.swingScore }}</b></span>
            <span>振らない一番の手 {{ coachPlanOffer.otherText }} <b>{{ coachPlanOffer.otherScore }}</b></span>
          </p>
          <div>
            <button
              v-if="coachPlanOffer.selectable"
              type="button"
              data-plan-offer-accept
              @click="acceptCoachPlanOffer"
            >{{ coachPlanOffer.label }}にする</button>
            <button type="button" data-plan-offer-dismiss @click="dismissCoachPlanOffer">このまま指す</button>
          </div>
        </div>
        <!-- 囲いの組み替え(docs/design/opening-guide-ux-design.mdの14-4)。おすすめに任せた囲いを組み始めたあと、相手が振った・角換わりになったら1回だけ聞く。 -->
        <div v-if="castleSwitchOffer" class="shogi-game__plan-interrupt shogi-game__castle-switch" data-castle-switch role="status">
          <p><b>囲いの組み替え</b>{{ castleSwitchOffer.text }}</p>
          <div>
            <button type="button" data-castle-switch-accept @click="acceptCastleSwitch">{{ castleSwitchOffer.label }}に組み替える</button>
            <button type="button" data-castle-switch-dismiss @click="dismissCastleSwitch">このまま</button>
          </div>
        </div>
        <!-- この先の形(docs/design/opening-guide-ux-design.mdの14-5)。囲いが完成したら、上の囲いへ続けられる。 -->
        <div v-if="castleEvolveOffer" class="shogi-game__plan-interrupt shogi-game__castle-evolve" data-castle-evolve role="status">
          <p><b>この先の形</b>{{ castleEvolveOffer.from }}から、もっと堅い囲いへ進めるよ！</p>
          <div>
            <button
              v-for="option in castleEvolveOffer.options"
              :key="option.id"
              type="button"
              data-castle-evolve-accept
              @click="acceptCastleEvolve(option.id)"
            >{{ option.label }}へ続ける<small>あと{{ option.distance }}手</small></button>
            <button type="button" data-castle-evolve-dismiss @click="castleEvolveOffer = null">このまま</button>
          </div>
        </div>
        <!--
          タイトル戦の勝負メシ(docs/design/title-match-day-design.mdの2章と8章)。20手を越えたら、対局場の名物から選ぶ。
          強さには関係しない。選ばずに6手指すと「おまかせ」(1品目)が運ばれる。前にこの対局場で勝った品(勝ちメシ)には★。
        -->
        <div v-if="lunchOffer" class="shogi-game__plan-interrupt shogi-game__lunch-offer" data-lunch-offer role="status">
          <p><b>お昼の休憩</b>勝負メシはどれにする？</p>
          <div>
            <button
              v-for="item in lunchOffer"
              :key="item.meal"
              type="button"
              :class="{ 'shogi-game__lunch-win': item.win }"
              :aria-label="item.win ? `${item.meal}（勝ちメシ）` : item.meal"
              data-lunch-choice
              @click="chooseLunch(item.meal)"
            ><span v-if="item.win" class="shogi-game__lunch-star" aria-hidden="true">★</span>{{ item.meal }}</button>
          </div>
        </div>
        <!-- 休憩の札(昼休み・2日目の朝)。次に自分が指すまで、ここまでの将棋を盤でふりかえるのを勧める(docs/design/title-match-day-design.mdの9章)。 -->
        <div v-if="dayBreakOffer" class="shogi-game__plan-interrupt shogi-game__day-break" data-day-break role="status">
          <p><b>{{ dayBreakOffer === "lunch" ? "昼休み" : "2日目の朝" }}</b>{{ dayBreakOffer === "lunch" ? "午前の将棋を盤でふりかえる？" : "1日目の将棋を盤でふりかえる？" }}</p>
          <div>
            <button type="button" data-day-break-open @click="daySummaryOpen = true; dayBreak = null">ふりかえる</button>
            <button type="button" data-day-break-dismiss @click="dayBreak = null">このまま指す</button>
          </div>
        </div>
        <!-- 閃きを押したとき、羽音か百花が相棒なら、だれに聞くかを選ぶ(docs/design/partner-help-design.md)。出ているあいだ、欄のほかの札はしまう。 -->
        <PartnerAsk
          v-if="partnerHelp.opened.value && partnerHelp.partner.value"
          :partner="partnerHelp.partner.value"
          :face="partnerFace(partnerHelp.partner.value)"
          :blocked="partnerHelp.blocked.value"
          @hint="partnerHelp.press"
          @ask="partnerHelp.ask"
          @close="partnerHelp.close"
        />
        <div v-if="rangingRookChoiceRequired" class="shogi-game__rook-choice">
          <span>この囲いでは、先に飛車を振る筋を選んでね！</span>
          <div>
            <button
              v-for="choice in rangingRookChoices"
              :key="choice.id"
              type="button"
              @click="chooseRangingRookStrategy(choice.id)"
            >{{ choice.label }}</button>
          </div>
        </div>
        <div v-if="strategyCompletionChoiceRequired" class="shogi-game__rook-choice shogi-game__strategy-choice">
          <span>{{ strategyCompletionPrompt }}</span>
          <div>
            <button
              v-for="choice in strategyCompletionChoices"
              :key="choice.id"
              type="button"
              @click="chooseStrategyCompletion(choice.id)"
            >{{ choice.label }}</button>
          </div>
        </div>
        <div
          v-if="nearCompletionPrompt"
          class="shogi-game__rook-choice shogi-game__strategy-choice"
        >
          <span>{{ nearCompletionPrompt.label }}までできたよ！{{ nearCompletionPrompt.definitionLabel }}まで続ける？</span>
          <div>
            <button type="button" @click="continueToFullForm">完全形まで続ける</button>
            <button type="button" @click="finishAtNearForm">ここで終える</button>
          </div>
        </div>
        <p v-if="planCardShown && openingGuideStatus" class="shogi-game__opening-status">{{ openingGuideStatus }}</p>
      </section>
    </div>

    <!--
      閃き・待ったの隣に、ひふみんアイ・駒の利き・駒の損得を置く。
      操作列の幅が足りないときは、表示の3つを「表示補助」にまとめ、ボタンを小さくしない。
      駒の利きと駒の損得は、学習対局だけでなく、通常対局・竜王戦でも付け外しできる(押すまでは出さない。補助は本人が選ぶ)。
      棋譜解析中も、閃きと読みは、やこび姫のコメントの下の操作列に置く(通常時の閃き・待ったと同じ場所)。
    -->
    <div ref="assistActions" class="shogi-game__assist-actions" :class="{ 'shogi-game__assist-actions--four': readOut.shown.value }">
      <button
        type="button"
        class="shogi-game__awakening"
        :disabled="!canUseHint"
        :aria-expanded="partnerHelp.partner.value ? partnerHelp.opened.value : undefined"
        @click="partnerHelp.press"
      >
        閃き <small>{{ reviewMode ? "×∞" : measureBand ? "お休み" : `×${readOut.spent.value ? 0 : formatAssistCount(hintsRemaining)}` }}</small>
      </button>
      <!-- 感想戦。押すと、盤で指した手に対局相手のCPUが同じ強さで応える。もう一度押すとやめる。 -->
      <button
        v-if="reviewMode && !guidedReview"
        type="button"
        class="shogi-game__kansousen"
        :aria-pressed="reviewCpuEnabled"
        :disabled="!reviewCpuEnabled && !canStartKansousen"
        @click="toggleKansousen"
      >{{ reviewCpuEnabled ? "感想戦終了" : "感想戦" }}</button>
      <button v-if="!reviewMode || reviewCpuEnabled" type="button" :disabled="!canUndo" @click="undoTurn">
        待った <small>{{ reviewMode ? "×∞" : measureBand ? "お休み" : `×${readOut.spent.value ? 0 : formatAssistCount(undosRemaining)}` }}</small>
      </button>
      <!-- 読み切り(docs/design/read-out-design.md)。押すと構え。次の手が王手なら、閃き・待ったを手放して自分の読みだけで詰ませる。 -->
      <button
        v-if="readOut.shown.value"
        type="button"
        class="shogi-game__read-out"
        :disabled="readOut.button.value.disabled"
        :aria-pressed="readOut.button.value.pressed"
        :aria-label="`${READ_OUT_TEXT.name} ${readOut.button.value.note}（${readOut.button.value.hint}）`"
        :title="readOut.button.value.hint"
        data-read-out
        @click="readOut.press"
      >{{ READ_OUT_TEXT.name }} <small>{{ readOut.button.value.note }}</small></button>
      <details
        ref="assistTools"
        class="shogi-game__display-tools"
        :class="{ 'shogi-game__display-tools--collapsed': assistToolsCollapsed }"
        :open="!assistToolsCollapsed || assistToolsOpen"
        data-display-tools
        @toggle="syncAssistTools"
        @keydown.esc.stop.prevent="closeAssistTools(true)"
      >
        <summary
          class="shogi-game__display-tools-summary"
          :aria-expanded="!assistToolsCollapsed || assistToolsOpen"
          :aria-label="`表示補助${activeDisplayToolCount ? `（${activeDisplayToolCount}項目が有効）` : ''}`"
        >{{ readOut.shown.value ? "補助" : "表示補助" }}<small v-if="activeDisplayToolCount" class="shogi-game__display-tools-count">{{ activeDisplayToolCount }}</small><span aria-hidden="true">{{ assistToolsOpen ? '▾' : '▴' }}</span></summary>
        <div class="shogi-game__display-tools-buttons" aria-label="盤面の表示補助">
          <button
            type="button"
            class="shogi-game__assist-toggle shogi-game__command--flip"
            aria-label="盤面を上下反転（ひふみんアイ）"
            :aria-pressed="boardFlipOverride"
            data-assist-flip
            @click="boardFlipOverride = !boardFlipOverride"
          >ひふみん<wbr>アイ</button>
          <button
            type="button"
            class="shogi-game__assist-toggle shogi-game__command--attack"
            aria-label="駒の利きを表示"
            :aria-pressed="attackGuideEnabled"
            @click="attackGuideEnabled = !attackGuideEnabled"
          >駒の<wbr>利き</button>
          <!-- 駒の損得。押すと、状態表示に自分から見た駒の損得(駒得＋3など)を出し、駒を取ったマスに数字を浮かべる。 -->
          <button
            type="button"
            class="shogi-game__assist-toggle shogi-game__command--material"
            aria-label="駒の損得を表示"
            :aria-pressed="materialGuideEnabled"
            data-material-toggle
            @click="toggleMaterialGuide"
          >駒の<wbr>損得</button>
          <!-- 危機感知センサー。相手の手で取られて損をする形になった駒に赤い輪を出し、やこび姫が知らせる(初心者向けに自動で付く)。 -->
          <button
            type="button"
            class="shogi-game__assist-toggle shogi-game__command--sensor"
            aria-label="危機感知センサー（駒が狙われたら知らせる）"
            :aria-pressed="dangerSensorEnabled"
            data-danger-sensor
            @click="toggleDangerSensor"
          >危機<wbr>センサー</button>
          <!-- 技の演出(docs/design/move-waza-design.md)。手筋・囲い・戦法を使ったら、名前の帯と光を出す(はじめは付いている)。 -->
          <button
            type="button"
            class="shogi-game__assist-toggle shogi-game__command--waza"
            :aria-label="`技の演出（手筋・囲い・戦法の名前を出す。いまは${WAZA_EFFECT_TEXT[wazaEffectChoice]}。押すと切り替え）`"
            :aria-pressed="wazaEffectEnabled"
            :data-waza-mode="wazaEffectChoice"
            data-waza-toggle
            @click="toggleWazaEffect"
          >技の<wbr>演出<small v-if="wazaEffectChoice === 'simple'" class="shogi-game__assist-mode">かんたん</small></button>
          <!-- 危ないマス(docs/design/coach-advice-expansion-design.mdの14章)。駒を選ぶと、動かすと駒損になる行き先に赤い輪。はじめは消えている。 -->
          <button
            type="button"
            class="shogi-game__assist-toggle shogi-game__command--blunder"
            aria-label="危ないマス（動かすと駒損になる行き先に印を出す）"
            :aria-pressed="blunderGuardEnabled"
            data-blunder-guard
            @click="toggleBlunderGuard"
          >危ない<wbr>マス</button>
        </div>
      </details>
      <button
        v-if="reviewMode && !analysisOpen"
        type="button"
        class="shogi-game__analysis-button"
        :disabled="thinking && !analysisRunning"
        @click="openKifuAnalysis"
      >{{ analysisRunning ? "解析中…" : analysisPoints.length ? "解析グラフ" : "棋譜解析" }}</button>
      <button
        v-if="reviewMode && !analysisOpen && !reviewCpuEnabled"
        type="button"
        class="shogi-game__guided-start shogi-game__guided-start--inline"
        @click="startGuidedReview"
      >▶ 対局を振り返る</button>
    </div>

    <!--
      棋譜解析の欄。スマホ縦と背の低い横画面では「1つの帯」(docs/design/stable-board-layout-design.mdの8-3)にして、盤を大きく残す:
      上に振り返り、まん中に細い形勢のグラフ、下に「⏮ ◀ [いまの手] ▶ ⏭ その他」。手の一覧は、いまの手の選択から開く。
    -->
    <section
      v-if="reviewMode && analysisOpen"
      class="shogi-game__analysis"
      :class="{ 'shogi-game__analysis--compact': analysisBand }"
      aria-label="棋譜解析"
    >
      <!-- 対局の振り返り。止まる局面では、盤で手を指して答え合わせする。 -->
      <div v-if="guidedReview" class="shogi-game__guided" aria-live="polite">
        <img
          class="shogi-game__guided-chara"
          :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`"
          alt=""
          aria-hidden="true"
        >
        <div class="shogi-game__guided-body">
          <p class="shogi-game__guided-move">
            <span v-if="guidedReview.phase === 'waiting'">解析中 {{ analysisProgress }}/{{ analysisTotal }}</span>
            <span v-else-if="guidedReview.phase === 'quiz'" class="shogi-game__guided-badge">考えてみよう</span>
            <span v-else-if="guidedReview.phase === 'done'" class="shogi-game__guided-badge">おしまい</span>
            <template v-else>{{ guidedReview.moveLabel || "開始局面" }}</template>
          </p>
          <p class="shogi-game__guided-text">{{ guidedReview.text }}</p>
          <div class="shogi-game__guided-actions">
            <template v-if="guidedReview.phase === 'quiz'">
              <button type="button" @click="revealGuidedReviewAnswer()">答えを見る</button>
              <button type="button" @click="nextGuidedReviewStep">とばす</button>
            </template>
            <button
              v-else-if="guidedReview.phase === 'answer' || (guidedReview.phase === 'paused' && guidedReview.text)"
              type="button"
              class="shogi-game__guided-primary"
              @click="nextGuidedReviewStep"
            >続ける ▶</button>
            <button
              v-else-if="guidedReview.phase === 'playing' || guidedReview.phase === 'paused'"
              type="button"
              @click="toggleGuidedReviewPause"
            >{{ guidedReview.phase === "playing" ? "一時停止" : "再開 ▶" }}</button>
            <!-- やり直しの単位を小さくする。負けた対局では、敗着の答え合わせのあとと振り返りの最後に、その局面から指し直せる。 -->
            <button
              v-if="guidedRetryPly !== null && (guidedReview.phase === 'done' || (guidedReview.phase === 'answer' && guidedReview.quiz?.type === 'losing'))"
              type="button"
              :class="{ 'shogi-game__guided-primary': guidedReview.phase === 'done' }"
              data-retry-from-losing
              @click="retryFromPly(guidedRetryPly)"
            >敗着の前から指し直す</button>
            <button v-if="guidedReview.phase === 'done'" type="button" :class="{ 'shogi-game__guided-primary': guidedRetryPly === null }" @click="startGuidedReview">もう一度</button>
            <button
              v-if="guidedReview.phase !== 'done'"
              type="button"
              class="shogi-game__guided-speed"
              :aria-label="`振り返りの速さ: ${guidedReviewSpeedLabel}。押すと切り替える`"
              @click="cycleGuidedReviewSpeed"
            >速さ: {{ guidedReviewSpeedLabel }}</button>
            <button type="button" @click="stopGuidedReview">{{ guidedReview.phase === "done" ? "閉じる" : "やめる" }}</button>
          </div>
        </div>
      </div>
      <button
        v-else
        type="button"
        class="shogi-game__guided-start"
        :disabled="reviewCpuEnabled"
        @click="startGuidedReview"
      ><span aria-hidden="true">▶</span> 対局を振り返る</button>
      <div class="shogi-game__analysis-info">
        <strong>{{ record.position.color === Color.BLACK ? "先手番" : "後手番" }}</strong>
        <select
          :value="reviewNavigation.cursor"
          :disabled="reviewCpuEnabled"
          aria-label="表示する局面"
          @change="onAnalysisPositionSelect"
        >
          <option v-for="ply in reviewNavigation.line.length + 1" :key="ply - 1" :value="ply - 1">
            {{ analysisPositionOption(ply - 1) }}
          </option>
        </select>
        <button
          v-if="reviewBranchFrom !== null"
          type="button"
          class="shogi-game__analysis-branch"
          :title="`${reviewBranchFrom + 1}手目から分岐中。押すと本筋に戻る`"
          :aria-label="`${reviewBranchFrom + 1}手目から分岐中。本筋に戻る`"
          @click="returnToMainLine"
        >分岐中・本筋へ</button>
        <span v-if="analysisRunning" class="shogi-game__analysis-progress">
          {{ ANALYSIS_STAGE_LABELS[analysisStage as keyof typeof ANALYSIS_STAGE_LABELS] ?? "解析中" }} {{ analysisProgress }}/{{ analysisTotal }}
        </span>
        <button
          type="button"
          class="shogi-game__analysis-close"
          aria-label="解析を閉じる"
          @click="analysisOpen = false; analysisMenuOpen = false"
        >×</button>
      </div>
      <div class="shogi-game__analysis-slider">
        <input
          type="range"
          min="0"
          :max="reviewNavigation.line.length"
          step="1"
          :value="reviewNavigation.cursor"
          :disabled="reviewCpuEnabled"
          aria-label="表示する局面の手数"
          @input="onReviewSliderInput"
          @change="refreshReviewCoachAdvice()"
        >
      </div>
      <EvaluationGraph
        :points="analysisPoints"
        :current-ply="reviewNavigation.cursor"
        :total-ply="reviewNavigation.mainLine.length"
        @select="goToAnalysisPly"
      />
      <!-- 棋力診断は、棋力測定の対局では常に出す。ほかの解析では、グラフの高さを奪わないよう「その他」から開いた人だけに出す。 -->
      <div v-if="skillDiagnosis && (measureSession || skillDiagnosisVisible)" class="shogi-game__skill" data-skill-diagnosis>
        <template v-if="skillDiagnosis.insufficient">
          <strong>棋力診断</strong>
          <span>測れる手が足りません（{{ skillDiagnosis.count }}手）。もう少し長く指した対局で診断できます。</span>
        </template>
        <template v-else>
          <strong>棋力診断: R{{ skillDiagnosis.rating }}（{{ skillDiagnosis.label }}）</strong>
          <span>
            あなたの{{ skillDiagnosis.count }}手の平均損失は{{ skillDiagnosis.averageLoss }}。
            R{{ skillDiagnosis.ratingLow }}〜R{{ skillDiagnosis.ratingHigh }}の範囲の目安です{{ skillDiagnosis.reliability === "reference" ? "（幅の広い参考値）" : "" }}。
          </span>
        </template>
      </div>
      <div class="shogi-game__analysis-actions">
        <div class="shogi-game__analysis-nav">
          <button type="button" aria-label="開始局面へ" :disabled="reviewCpuEnabled || reviewNavigation.cursor === 0" @click="goToAnalysisPly(0)">⏮</button>
          <button type="button" aria-label="一手戻る" :disabled="reviewCpuEnabled || reviewNavigation.cursor === 0" @click="navigateAnalysis(-1)">◀</button>
          <button type="button" aria-label="一手進む" :disabled="reviewCpuEnabled || reviewNavigation.cursor >= reviewNavigation.line.length" @click="navigateAnalysis(1)">▶</button>
          <button type="button" aria-label="最終局面へ" :disabled="reviewCpuEnabled || reviewNavigation.cursor >= reviewNavigation.line.length" @click="goToAnalysisPly(reviewNavigation.line.length)">⏭</button>
        </div>
        <div class="shogi-game__analysis-tools">
          <button
            type="button"
            class="shogi-game__analysis-more"
            :aria-expanded="analysisMenuOpen"
            aria-haspopup="menu"
            @click="analysisMenuOpen = !analysisMenuOpen"
          >その他 <span aria-hidden="true">{{ analysisMenuOpen ? "▴" : "▾" }}</span></button>
        </div>
        <div v-if="analysisMenuOpen" class="shogi-game__analysis-menu" role="menu">
          <button
            type="button"
            role="menuitemcheckbox"
            :aria-checked="boardFlipOverride"
            @click="boardFlipOverride = !boardFlipOverride"
          >ひふみんアイ（盤を反転）：{{ boardFlipOverride ? "ON" : "OFF" }}</button>
          <button
            v-if="skillDiagnosis && !measureSession"
            type="button"
            role="menuitemcheckbox"
            :aria-checked="skillDiagnosisVisible"
            @click="skillDiagnosisVisible = !skillDiagnosisVisible"
          >棋力診断：{{ skillDiagnosisVisible ? "表示中" : "非表示" }}</button>
          <button v-if="reviewNavigation.branch" type="button" role="menuitem" @click="analysisMenuOpen = false; returnToMainLine()">本筋に戻る</button>
          <!-- 研究モードで開く(docs/design/research-mode-design.mdの4章)。この対局の棋譜を、いま見ている手から研究する。 -->
          <button v-if="showHome" type="button" role="menuitem" data-open-research @click="analysisMenuOpen = false; openResearchFromReview()">研究で開く</button>
          <button
            v-if="result?.reason === 'resignation'"
            type="button"
            role="menuitem"
            :disabled="reviewCpuEnabled || !engineReady || analysisRunning"
            @click="analysisMenuOpen = false; goToAnalysisPly(reviewNavigation.mainLine.length); explainReviewResignation()"
          >投了の理由</button>
          <button v-if="analysisRunning" type="button" role="menuitem" @click="analysisMenuOpen = false; cancelKifuAnalysis()">解析を中止</button>
          <label class="shogi-game__analysis-level shogi-game__analysis-level--menu">
            <span>解析レベル</span>
            <select v-model.number="analysisLevelChoice" :disabled="analysisRunning">
              <option v-for="(level, index) in KIFU_ANALYSIS_LEVELS" :key="level.label" :value="index">
                {{ index + 1 }}. {{ level.label }}{{ index <= analyzedLevel ? "（解析済み）" : "" }}
              </option>
            </select>
          </label>
          <button
            v-if="!analysisRunning"
            type="button"
            role="menuitem"
            :disabled="reviewCpuEnabled || analysisLevelChoice <= analyzedLevel"
            @click="analysisMenuOpen = false; runKifuAnalysis()"
          >{{ analyzedLevel < 0 ? "このレベルで解析" : analysisLevelChoice <= analyzedLevel ? "このレベルは解析済み" : "このレベルで読み直す" }}</button>
          <button
            type="button"
            role="menuitem"
            :disabled="reviewCpuEnabled || (!analysisCurrentPoint?.pv?.length && !canAnalyzeReviewPosition)"
            @click="analysisMenuOpen = false; showAnalysisLine()"
          >最善の読み筋</button>
          <button
            type="button"
            role="menuitem"
            :disabled="!canPlaceReviewLine"
            @click="analysisMenuOpen = false; placeReviewLine()"
          >読み筋を盤に並べる</button>
        </div>
      </div>
    </section>

    <div v-if="errorMessage" class="shogi-game__error" role="alert">
      <p>{{ errorMessage }}</p>
      <button type="button" aria-label="メッセージを閉じる" @click="errorMessage = ''">×</button>
    </div>

    <!--
      図鑑の棚。対局中の「図鑑」から開き、選んだ図鑑を閉じると対局へ戻る。
      ホームの「しらべる」は図鑑ごとのタイルなので、棚を挟まない(docs/design/home-roadmap-design.mdの7章)。
    -->
    <div
      v-if="dexShelfOpen"
      class="shogi-game__confirm shogi-game__dex-shelf"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dex-shelf-title"
      data-dex-shelf
      @click.self="dexShelfOpen = false"
      @keydown.esc.stop="dexShelfOpen = false"
    >
      <div class="shogi-game__confirm-panel shogi-game__dex-shelf-panel">
        <h2 id="dex-shelf-title">図鑑でしらべる</h2>
        <p>見終わったら、この対局に戻ります。</p>
        <div class="shogi-game__dex-shelf-items">
          <button
            v-for="shelf in DEX_SHELF"
            :key="shelf.kind"
            type="button"
            class="shogi-game__dex-shelf-item"
            :data-dex-kind="shelf.kind"
            @click="openDexFromShelf(shelf.kind)"
          >
            <DexIcon class="shogi-game__dex-shelf-icon" :kind="shelf.kind" />
            <span>{{ shelf.label }}</span>
            <small>{{ shelf.desc }}</small>
          </button>
        </div>
        <button type="button" class="shogi-game__dex-shelf-close" @click="dexShelfOpen = false">対局に戻る</button>
      </div>
    </div>

    <div
      v-if="suspendConfirmOpen"
      class="shogi-game__confirm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="suspend-confirm-title"
      @click.self="suspendConfirmOpen = false"
    >
      <div class="shogi-game__confirm-panel">
        <h2 id="suspend-confirm-title">対局を中断します。</h2>
        <p>ここまでを保存してホームへ戻ります。ホームの「対局を再開」から続けられます。</p>
        <div>
          <button type="button" @click="suspendMatch">中断する</button>
          <button type="button" @click="suspendConfirmOpen = false">対局を続ける</button>
        </div>
      </div>
    </div>

    <!--
      棋力測定の最初の相手を選ぶ札(docs/design/skill-measure-design.mdの9章)。選んだ目安より少しやさしい相手から始める。
      札ごとに最初の相手の段級位を書く(押す前に分かるように)。
    -->
    <div
      v-if="measureStartFrom"
      class="shogi-game__confirm shogi-game__confirm--over-home shogi-game__confirm--measure"
      role="dialog"
      aria-modal="true"
      aria-labelledby="measure-start-title"
      data-measure-start
      @click.self="cancelMeasureStart"
    >
      <div class="shogi-game__confirm-panel shogi-welcome shogi-measure-start">
        <img
          class="shogi-welcome__chara"
          :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`"
          alt=""
          aria-hidden="true"
        >
        <h2 id="measure-start-title">棋力を測ろう</h2>
        <p>ぴったりの強さを16問のテストで見つけるよ！ どのくらい指せる？ 答えに合わせて難しさを調整するね！</p>
        <ul class="shogi-welcome__choices">
          <li v-for="choice in measureStartOptions" :key="choice.id">
            <button type="button" :data-measure-start-choice="choice.id" @click="chooseMeasureStart(choice)">
              <strong>{{ choice.label }}</strong>
              <small>{{ choice.description }}</small>
              <small class="shogi-measure-start__opponent">はじめの目安：{{ choice.opponent }}くらい（Lv.{{ choice.level }}）</small>
            </button>
          </li>
        </ul>
        <button type="button" class="shogi-welcome__skip" @click="cancelMeasureStart">やめる</button>
      </div>
    </div>

    <!-- 仲間の盤(団体戦のチラ見。docs/design/team-battle-design.mdの14章)。のぞいている間も、自分の対局は止めない。 -->
    <TeamPeekSheet
      v-if="teamPeekOpen && teamPeekBoards.length"
      :boards="teamPeekBoards"
      :games="teamPeekGames"
      :user-ply="moveCount"
      :momoka-call="momokaCallName(playerProfile)"
      :player-name="playerDisplayName(playerName)"
      :asset-base-url="assetBaseUrl"
      :seat="teamPeekSeat"
      @select="teamPeekPrefer"
      @close="teamPeekOpen = false"
    />
    <!--
      団体戦の仲間の速報の札(docs/design/team-battle-design.mdの19章の2)。盤の上の端に重ねて6秒出す(盤の大きさは変えない)。
      押すとその席の仲間の盤を開く。やこび姫の助言を「なし」にしていても出す(チームの大事な知らせ)。
    -->
    <div
      v-if="teamNewsCard && !teamPeekOpen"
      :key="teamNewsCard.id"
      class="shogi-game__team-news"
      :class="teamNewsCard.won ? 'shogi-game__team-news--win' : 'shogi-game__team-news--loss'"
      role="status"
      aria-live="polite"
      data-team-news
    >
      <button type="button" class="shogi-game__team-news-main" data-team-news-open @click="openTeamPeekAt(teamNewsCard.seat)">
        <img v-if="teamNewsCard.face" class="shogi-game__team-news-face" :class="{ 'shogi-game__team-news-face--sprite': teamNewsCard.sprite }" :src="teamNewsCard.face" alt="" draggable="false">
        <span v-else class="shogi-game__team-news-face shogi-game__team-news-face--char" aria-hidden="true">{{ teamNewsCard.name.slice(0, 1) }}</span>
        <span class="shogi-game__team-news-text">
          <small>速報</small>
          <strong>{{ teamNewsCard.seatName }}戦 {{ teamNewsCard.name }} {{ teamNewsCard.won ? "勝ち" : "負け" }}</strong>
          <span class="shogi-game__team-news-marks">
            <span v-for="mark in teamNewsCard.marks" :key="mark.seat" :class="`shogi-game__team-news-mark--${mark.state}`">
              <small>{{ TEAM_SEAT_NAMES[mark.seat] }}</small>{{ mark.state === "win" ? "○" : mark.state === "loss" ? "●" : mark.state === "you" ? "あなた" : "対局中" }}
            </span>
          </span>
          <span class="shogi-game__team-news-tally">{{ teamNewsCard.tally }}</span>
          <span v-if="teamNewsCard.line" class="shogi-game__team-news-line">{{ teamNewsCard.name }}「{{ teamNewsCard.line }}」</span>
        </span>
      </button>
      <button type="button" class="shogi-game__team-news-close" aria-label="速報を閉じる" data-team-news-close @click="teamNewsCard = null">×</button>
    </div>

    <!-- 棋力テスト(docs/design/skill-assessment-design.mdの4章)。札を選んだら、対局の代わりに16問で測る。 -->
    <ShogiSkillTest
      v-if="skillTestOpen"
      :asset-base-url="assetBaseUrl"
      :prior="skillTestPrior"
      :ask-consent="skillDataAllowed && skillDataConsent === ''"
      @close="closeSkillTest"
      @consent="decideSkillDataConsent"
      @finish="finishSkillTest"
    />
    <!--
      棋力テストの結果。棋力はテストだけでなく、これまでの勝ち負けと対局の中身を合わせた見立て(棋力カルテ)。
      測定は竜王戦の難易度を決めるためのものなので、竜王戦へ進む道を主ボタンにする(docs/design/skill-measure-design.mdの10章)。
    -->
    <div
      v-if="skillTestReport"
      class="shogi-game__confirm shogi-game__confirm--over-home shogi-game__confirm--measure"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-test-report-title"
      data-skill-test-report
    >
      <div class="shogi-game__confirm-panel shogi-welcome shogi-skill-report">
        <img
          class="shogi-welcome__chara"
          :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`"
          alt=""
          aria-hidden="true"
        >
        <h2 id="skill-test-report-title">あなたは{{ skillTestReportGrade }}くらい</h2>
        <p class="shogi-skill-report__range">
          R{{ skillTestReport.estimate.rating }}（R{{ skillTestReport.estimate.ratingLow }}〜R{{ skillTestReport.estimate.ratingHigh }}の目安）。{{ skillTestReportSources }}。レーティングに設定したよ
        </p>
        <ul class="shogi-skill-report__abilities" aria-label="力ごとの見立て">
          <li v-for="row in skillTestReportAbilities" :key="row.id" :data-skill-ability="row.id">
            <span class="shogi-skill-report__ability-label">{{ row.label }}</span>
            <span class="shogi-skill-report__bar" aria-hidden="true"><span :style="{ width: `${row.percent}%` }"></span></span>
            <span class="shogi-skill-report__ability-grade">{{ row.grade }}</span>
          </li>
        </ul>
        <p v-if="skillTestReportPraise" class="shogi-skill-report__praise">{{ skillTestReportPraise }}</p>
        <!-- 出てきた手筋の名前(解けたものは色を付ける)。手筋図鑑はホームから開ける(docs/design/skill-assessment-design.mdの10-7)。 -->
        <p v-if="skillTestReport.tesuji.length" class="shogi-skill-report__tesuji" data-skill-report-tesuji>
          出てきた手筋:
          <span v-for="(entry, index) in skillTestReport.tesuji" :key="index" :class="{ 'is-solved': entry.correct }">{{ entry.name }}</span>
        </p>
        <!-- 大会の難易度のシートから測ったときは、その大会へ戻るのがいちばん大きいボタン(docs/design/first-play-design.mdの13章)。 -->
        <template v-if="skillTestFromTournament">
          <p class="shogi-game__measure-welcome">{{ skillTestFromTournament }}は難易度{{ ryuoDefaultDifficulty }}がちょうどいいよ</p>
          <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-skill-report-close @click="closeSkillTestReport">{{ skillTestBackLabel }}</button>
        </template>
        <template v-else-if="showHome">
          <p class="shogi-game__measure-welcome">竜王戦は難易度{{ ryuoDefaultDifficulty }}がちょうどいいよ</p>
          <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-skill-report-tournament @click="enterTournamentFromSkillTest">竜王戦に出る（難易度{{ ryuoDefaultDifficulty }}）</button>
        </template>
        <div class="shogi-game__result-actions">
          <button type="button" class="shogi-game__analysis-button" data-skill-report-game @click="confirmSkillByGame">1局指して確かめる（Lv.{{ skillTestReportLevel }}）</button>
          <button v-if="!skillTestFromTournament" type="button" class="shogi-game__analysis-button" data-skill-report-close @click="closeSkillTestReport">{{ skillTestBackLabel }}</button>
        </div>
        <p class="shogi-game__measure-note">問題の答え・これまでの対局の勝ち負け・対局の中身を合わせた目安です。対局するたびに合わせ直します。</p>
      </div>
    </div>

    <!--
      段級位の作り直し(2026-10-22。docs/design/level-ladder-design.mdの4章)のあと、前の記録を移した人に1回だけ。
      数字が大きく変わって見えるので、段級位の名前が同じ(か、どれになったか)を先に言う。
    -->
    <div
      v-if="ladderNoticeOpen"
      class="shogi-game__confirm shogi-game__confirm--over-home"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ladder-notice-title"
      data-ladder-notice
      @click.self="dismissLadderNoticeDialog"
    >
      <div class="shogi-game__confirm-panel shogi-welcome">
        <img
          class="shogi-welcome__chara"
          :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`"
          alt=""
          aria-hidden="true"
        >
        <h2 id="ladder-notice-title">段級位の物差しをそろえ直したよ</h2>
        <p>CPUの強さを、1Lv上がるごとに同じだけ強くなるようにしたよ。同じLvでも、前より手ごわい相手が多いから、あなたの段級位も新しい物差しに合わせたよ。あなたの強さは前のままだよ。</p>
        <p v-if="ratingState.ladderNotice" class="shogi-game__ladder-notice">
          あなたは<strong>{{ ratingState.ladderNotice.afterLabel }}</strong><template v-if="ratingState.ladderNotice.beforeLabel && ratingState.ladderNotice.beforeLabel !== gradeName(ratingState.ladderNotice.afterLabel)">（前は{{ ratingState.ladderNotice.beforeLabel }}）</template>。<br>
          レーティングの数字は R{{ ratingState.ladderNotice.beforeRating }} → <strong>R{{ ratingState.ladderNotice.afterRating }}</strong> になったよ。
        </p>
        <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-ladder-notice-ok @click="dismissLadderNoticeDialog">わかった</button>
      </div>
    </div>

    <!--
      データリセット(docs/design/data-reset-design.md)。まず消す種類を選び、選んだ種類だけを確認してから消す。
      消すと元に戻せないので、確認の窓の最初のフォーカスは「戻る」(UI_Nintendo_Implementation.mdの3-1)。
    -->
    <div
      v-if="exhibitResetOpen && !resetChoice && !resetTournamentList"
      class="shogi-game__confirm shogi-game__confirm--over-home"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-reset-title"
      data-data-reset
      @click.self="closeExhibitReset"
    >
      <div class="shogi-game__confirm-panel shogi-welcome shogi-data-reset">
        <h2 id="data-reset-title">消す記録を選んでね</h2>
        <p>選んだ記録だけを消すよ。音と盤・駒の見た目は、どれを選んでも残るよ。</p>
        <ul class="shogi-welcome__choices">
          <li v-for="group in RESET_GROUPS" :key="group.id">
            <button
              type="button"
              :class="{ 'shogi-data-reset__all': group.id === 'all' }"
              :data-reset-group="group.id"
              @click="chooseDataReset(group.id)"
            >
              <strong>{{ group.label }}</strong>
              <small>{{ group.summary }}</small>
            </button>
          </li>
        </ul>
        <button ref="exhibitResetCancel" type="button" class="shogi-welcome__skip" @click="closeExhibitReset">やめる</button>
      </div>
    </div>
    <FeedbackSheet
      v-if="feedbackOpen"
      ref="feedbackView"
      :place="feedbackPlace"
      :sfen="feedbackSfen"
      :ply="feedbackPly"
      @close="closeFeedback"
    />
    <SaveTransferSheet
      v-if="saveTransferOpen"
      ref="saveTransferView"
      :cloud="saveCloudUsable"
      :sync="cloudSync.usable ? cloudSync : null"
      :start-step="saveTransferStep"
      :reset="exhibit"
      @close="closeSaveTransfer"
      @reset="openResetFromTransfer"
    />
    <!-- 大会の進み具合は、大会ごとにも選べる(docs/design/data-reset-design.mdの6章) -->
    <div
      v-if="exhibitResetOpen && resetTournamentList && !resetChoice"
      class="shogi-game__confirm shogi-game__confirm--over-home"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-reset-tournament-title"
      data-data-reset-tournament
      @click.self="resetTournamentList = false"
    >
      <div class="shogi-game__confirm-panel shogi-welcome shogi-data-reset">
        <h2 id="data-reset-tournament-title">どの大会を消す？</h2>
        <p>選んだ大会だけを最初からにするよ。棋士の世界（名簿・順位戦）と賞状は残るよ。</p>
        <ul class="shogi-welcome__choices shogi-data-reset__parts">
          <li v-for="part in TOURNAMENT_PARTS" :key="part.id">
            <button type="button" :data-reset-group="part.id" @click="chooseDataReset(part.id)">
              <strong>{{ part.label }}</strong>
              <small>{{ part.summary }}</small>
            </button>
          </li>
          <li class="shogi-data-reset__parts-all">
            <button type="button" class="shogi-data-reset__all" data-reset-group="tournament" @click="chooseDataReset('tournament', true)">
              <strong>大会すべて</strong>
              <small>{{ resetGroup("tournament")?.summary }}（棋士の世界も）</small>
            </button>
          </li>
        </ul>
        <button ref="resetTournamentBack" type="button" class="shogi-welcome__skip" @click="resetTournamentList = false">戻る</button>
      </div>
    </div>
    <div
      v-if="exhibitResetOpen && resetChoiceGroup"
      class="shogi-game__confirm shogi-game__confirm--over-home"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="exhibit-reset-title"
      data-exhibit-reset-dialog
      @click.self="resetChoice = ''"
    >
      <div class="shogi-game__confirm-panel">
        <h2 id="exhibit-reset-title">{{ resetChoiceGroup.id === "all" ? "記録を消して、最初からにします。" : `${resetChoiceGroup.label}を消します。` }}</h2>
        <p>消えるもの：{{ resetChoiceGroup.erases }}。{{ resetChoiceGroup.keeps }}</p>
        <p v-if="cloudSyncSignedIn" data-reset-cloud-note>{{ resetChoiceGroup.id === "all" ? CLOUD_SYNC_TEXT.resetAllSignedIn : CLOUD_SYNC_TEXT.resetSynced }}</p>
        <div>
          <button type="button" class="shogi-game__confirm-danger" data-exhibit-reset-accept @click="acceptExhibitReset">{{ resetChoiceGroup.id === "all" ? "最初からにする" : "消す" }}</button>
          <button ref="resetConfirmCancel" type="button" @click="resetChoice = ''">戻る</button>
        </div>
      </div>
    </div>

    <div
      v-if="discardSuspendedPending"
      class="shogi-game__confirm shogi-game__confirm--over-home"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="discard-suspended-title"
      @click.self="discardSuspendedPending = null"
    >
      <div class="shogi-game__confirm-panel">
        <h2 id="discard-suspended-title">中断した対局があります</h2>
        <p>新しく始めると、中断した対局は消えます。</p>
        <div>
          <button type="button" class="shogi-game__confirm-danger" @click="acceptDiscardSuspended">新しく始める</button>
          <button type="button" @click="discardSuspendedPending = null">やめる</button>
        </div>
      </div>
    </div>

    <!-- プレイヤー名を入れる札。ホームの上に出す。空にして決めると「あなた」に戻る。 -->
    <div
      v-if="nameDialogOpen"
      class="shogi-game__confirm shogi-game__confirm--over-home"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-name-title"
      data-player-name-dialog
      @click.self="nameDialogOpen = false"
    >
      <form class="shogi-game__confirm-panel shogi-game__name-panel" @submit.prevent="acceptPlayerName">
        <h2 id="player-name-title">プレイヤー名</h2>
        <p>盤の名札や竜王戦の表に出る名前だよ（{{ PLAYER_NAME_MAX }}文字まで）。空にすると「あなた」になるよ。</p>
        <div class="shogi-game__name-split">
          <label>
            <span>名字</span>
            <input
              ref="familyInput"
              v-model="familyDraft"
              class="shogi-game__name-input"
              type="text"
              inputmode="text"
              autocomplete="family-name"
              enterkeyhint="next"
              :maxlength="PLAYER_NAME_MAX * 2"
              placeholder="例: 天鷺"
              data-player-name-family
            >
          </label>
          <label>
            <span>名前</span>
            <input
              v-model="givenDraft"
              class="shogi-game__name-input"
              type="text"
              inputmode="text"
              autocomplete="given-name"
              enterkeyhint="done"
              :maxlength="PLAYER_NAME_MAX * 2"
              placeholder="例: 羽音"
              data-player-name-given
            >
          </label>
        </div>
        <fieldset class="shogi-game__name-call">
          <legend>性別</legend>
          <div class="shogi-game__name-modes" role="radiogroup" aria-label="性別">
            <button v-for="option in PLAYER_GENDERS" :key="option.id" type="button" role="radio"
              :aria-checked="genderDraft === option.id" :data-player-gender="option.id || 'unspecified'"
              @click="genderDraft = option.id as typeof genderDraft">{{ option.label }}</button>
          </div>
          <p>女性は女流への進路も対象になるよ。選ばない場合、呼びかけは「さん」になるよ。</p>
        </fieldset>
        <button type="button" :aria-expanded="nicknameOpen" data-player-nickname-toggle @click="nicknameOpen = !nicknameOpen">ニックネームを設定する</button>
        <label v-if="nicknameOpen">ニックネーム（観戦コメントで使う）
          <input v-model="nicknameDraft" class="shogi-game__name-input" autocomplete="nickname" :maxlength="PLAYER_NAME_MAX * 2" data-player-nickname>
        </label>
        <p class="shogi-game__name-preview" aria-live="polite" data-player-name-preview>名札: <strong>{{ namePreview.name || "あなた" }}</strong></p>
        <div>
          <button type="submit" class="shogi-game__confirm-primary" data-player-name-save>この名前にする</button>
          <button type="button" @click="nameDialogOpen = false">やめる</button>
        </div>
      </form>
    </div>

    <!-- 封じ手の記入の確認(docs/design/seal-break-design.mdの2-2)。記入したあとは取り消せないので、はじめは「考え直す」を選ぶ。 -->
    <div
      v-if="sealConfirm"
      class="shogi-game__confirm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="seal-confirm-title"
      data-seal-confirm
      @click.self="sealConfirm = null"
    >
      <div class="shogi-game__confirm-panel">
        <h2 id="seal-confirm-title"><b data-seal-confirm-move>{{ sealConfirm.text }}</b> を封じ手にしますか？</h2>
        <p>封筒に入れたら、2日目の朝まで盤に出ないよ。封じたあとは取り消せないよ。</p>
        <div>
          <button type="button" data-seal-confirm-ok @click="confirmSeal">封じる</button>
          <button type="button" data-seal-confirm-cancel autofocus @click="sealConfirm = null">考え直す</button>
        </div>
      </div>
    </div>
    <!-- 対局中のスカウター。対局の札の相手の行から開く。盤の勝率は「中継」を出す設定のときだけ渡す。 -->
    <PowerScouter
      v-if="tournamentOpponent"
      ref="matchScouter"
      in-match
      :opponent-name="cpuDisplayName"
      :opponent-level="tournamentOpponent.level ?? NaN"
      :user-level="ratingLevel(ratingState.rating)"
      :user-name="playerName || 'あなた'"
      :board-rate="broadcastShown ? broadcastRate : undefined"
    />
    <!-- 封じ手のあとの休憩(ラウンドの合間)。封じ手の札→1日目のまとめ→(ノベル)→2日目を始める・中断。 -->
    <SealBreak
      v-if="sealBreakShown && titleDay"
      ref="sealBreakView"
      :step="sealBreakStep"
      :card="sealBreakCard"
      :summary="daySummaryView"
      :advice="sealBreakAdvice"
      :scene="sealBreakScene"
      :can-suspend="showHome"
      :asset-base-url="assetBaseUrl"
      @step="setSealBreakStep"
      @start="startSecondDay"
      @suspend="suspendAtSealBreak"
    />
    <div
      v-if="resignConfirmOpen"
      class="shogi-game__confirm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="resign-confirm-title"
      @click.self="resignConfirmOpen = false"
    >
      <div class="shogi-game__confirm-panel">
        <h2 id="resign-confirm-title">投了します。</h2>
        <p>この対局は負けになります。</p>
        <div>
          <button type="button" class="shogi-game__confirm-danger" @click="confirmResign">投了する</button>
          <button type="button" @click="resignConfirmOpen = false">対局を続ける</button>
        </div>
      </div>
    </div>

    <div
      v-if="resultDialogOpen && result && resultPresentation && !ryuoGame"
      class="shogi-game__result"
      :class="[`shogi-game__result--${resultPresentation.tone}`, { 'shogi-game__result--quiet': quietResult }]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-result-title"
    >
      <div v-if="resultPresentation.tone === 'victory'" class="shogi-game__confetti" aria-hidden="true">
        <i v-for="index in 12" :key="index" />
      </div>
      <div class="shogi-game__result-panel">
        <h2 id="match-result-title">{{ resultPresentation.title }}</h2>
        <!-- 勝ち負けの次に知りたい、決まり手とレーティングの増減だけを大きく出す。対局の記録は折りたたむ。 -->
        <p class="shogi-game__result-lead">{{ resultPresentation.detail }}</p>
        <GameNameLine v-if="climax.name.value && !quietResult" :name="climax.name.value.name" :highlights="highlights.saved.value" @share="openShareCard" />
        <p v-if="resultPresentation.cheer" class="shogi-game__result-cheer">{{ resultPresentation.cheer }}</p>
        <p
          v-if="ratingChange"
          class="shogi-game__result-rating"
          :class="{ 'shogi-game__result-rating--up': ratingChange.delta > 0 }"
          data-rating-change
        >
          R{{ ratingChange.before }} → <strong>R{{ ratingChange.after }}</strong>
          <span>{{ ratingChange.delta >= 0 ? "+" : "−" }}{{ Math.abs(ratingChange.delta) }}</span>
        </p>
        <!-- 次の級・段までの残り。下がったときも帯だけ出し、強調しない。 -->
        <p v-if="resultGradeUp" class="shogi-game__result-grade-up" data-grade-up>{{ resultGradeUp }}に上がったよ！</p>
        <div v-if="resultNextGoal" class="shogi-game__result-goal" data-next-goal>
          <p>
            <span>次の目標 <b>{{ gradeName(resultNextGoal.label) }}</b></span>
            <span>あと <b>R{{ resultNextGoal.remaining }}</b></span>
          </p>
          <div
            class="shogi-game__result-goal-bar"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="resultNextGoal.percent"
            :aria-label="`${gradeName(resultNextGoal.label)}まで${resultNextGoal.percent}%`"
          ><span :style="{ width: `${resultNextGoal.percent}%` }"></span></div>
        </div>
        <ReadOutResult :win="readOut.win.value" :news="readOut.news.value" />
        <!-- この対局で使えた教室のコツ(docs/design/nyumon-mode-design.mdの22-3)。 -->
        <p v-if="matchTipsUsed.length" class="shogi-game__result-tips" data-result-tips>
          <b>教室のコツ</b>{{ matchTipsUsed.map(({ short }) => short).join("・") }}<small>コツどおり！</small>
        </p>
        <!-- この対局の珍しい出来事(docs/design/jantama-reference-design.mdの9章)。何が起きたかを1行で。初めてなら「はじめて」。 -->
        <p v-for="feat in matchFeats" :key="feat.id" class="shogi-game__result-feat" :data-result-feat="feat.id">
          <b>珍しい出来事</b>{{ feat.label }}<span class="shogi-game__result-feat-stars" :aria-label="`★${feat.stars}`">{{ "★".repeat(feat.stars) }}</span><small>{{ feat.note }}<em v-if="feat.fresh">はじめて</em></small>
        </p>
        <!-- 名前の付かない対局(10手未満など)で、名場面の札に残した場面(docs/design/highlight-card-design.mdの4-1)。2枚でも1行に。 -->
        <p v-if="highlights.saved.value.length && !climax.name.value" class="shogi-game__result-feat" data-result-highlight>
          <b>名場面</b>{{ highlights.saved.value.join("・") }}<small>{{ HIGHLIGHT_TEXT.resultNote }}</small>
        </p>
        <!-- この対局で使えるようになった決め手の演出(docs/design/jantama-reference-design.mdの10章)。選ぶ場所も添える(ご褒美の使い道。D:5-1)。 -->
        <p v-if="effectUnlocks.length" class="shogi-game__result-feat shogi-game__result-feat--effect" data-result-effect>
          <b>決め手の演出</b>「{{ effectUnlocks.join("」「") }}」が使えるようになったよ！<small>やこびノートの着せ替えで選べるよ</small>
        </p>
        <!-- この対局で近くに見えた遊び(育つ景色。docs/design/home-roadmap-design.mdの10-4の4)。増えたときだけ。 -->
        <p v-if="nearPlay.news.value" class="shogi-game__result-feat shogi-game__result-feat--near" data-result-near>
          <b>新しい遊び</b>{{ nearPlay.news.value.label }}<small>{{ nearPlay.news.value.note }}</small>
        </p>
        <!-- 相手の終局の一言と、終わりの礼(docs/design/greeting-design.mdの4-2)。 -->
        <GreetingResult v-if="greeting.ending.value" :ending="greeting.ending.value" @thank="greeting.giveThanks" />
        <!-- 相棒のひとことと絆(docs/design/jantama-reference-design.mdの11章)。負けても一緒に指した分だけ絆は深まる。 -->
        <p v-if="partnerResult" class="shogi-game__result-partner" :data-result-partner="partnerResult.id">
          <img
            class="shogi-game__partner-face"
            :class="`shogi-game__partner-face--${partnerResult.faceKind}`"
            :src="partnerResult.face"
            alt=""
            draggable="false"
          ><span><b>{{ partnerResult.short }}</b>「{{ partnerResult.text }}」<small v-if="partnerResult.gained">絆 Lv{{ partnerResult.level }}<template v-if="partnerResult.levelUp">に深まった！</template><template v-else-if="partnerResult.rest">（次のLvまであと{{ partnerResult.rest }}）</template><template v-else>（いちばん深い絆）</template></small></span>
        </p>
        <!-- 寄せの速度計の大事な瞬間(docs/design/phase-guide-design.mdの10章)。押すと、その局面から検討する。 -->
        <div v-if="gaugeMomentRows.length" class="shogi-game__result-gauge" data-result-gauge>
          <b>{{ PHASE_GUIDE_TEXT.momentsTitle }}</b>
          <button
            v-for="moment in gaugeMomentRows"
            :key="`${moment.key}:${moment.ply}`"
            type="button"
            :class="{ 'shogi-game__result-gauge--good': moment.good === true, 'shogi-game__result-gauge--miss': moment.good === false }"
            data-gauge-moment
            :aria-label="`${moment.move}手目 ${moment.text}、${moment.outcome}。この局面から検討する`"
            @click="openGaugeMoment(moment.ply)"
          >{{ moment.move }}手目 {{ moment.text }}<em>{{ moment.outcome }}</em></button>
        </div>
        <details class="shogi-game__result-record">
          <summary>対局の記録</summary>
          <dl class="shogi-game__result-details">
            <div>
              <dt>手合割</dt>
              <dd>{{ resultPresentation.handicap }}</dd>
            </div>
            <div v-if="normalizedMode === 'cpu'">
              <dt>対戦相手</dt>
              <dd>{{ resultPresentation.opponent }}</dd>
            </div>
            <div>
              <dt>先手戦型</dt>
              <dd>{{ resultPresentation.blackFormations }}</dd>
            </div>
            <div>
              <dt>後手戦型</dt>
              <dd>{{ resultPresentation.whiteFormations }}</dd>
            </div>
          </dl>
        </details>
        <!-- この対局で手に入った印と、使えるようになった着せ替え。次の着せ替えまでの残りも見せる。 -->
        <div v-if="collectionResult && (collectionResult.gained.length || collectionResult.repeated.length || collectionResult.plans.length)" class="shogi-game__result-collection" data-collection-result>
          <p class="shogi-game__result-collection-title">コレクション</p>
          <ul v-if="collectionResult.gained.length">
            <li v-for="gain in collectionResult.gained" :key="gain.label" class="shogi-game__result-collection-new">
              {{ collectionGainText(gain) }}<small v-if="gain.detail">{{ gain.detail }}</small>
            </li>
          </ul>
          <p v-if="collectionResult.repeated.length" class="shogi-game__result-collection-repeat">前にも出した形: {{ collectionResult.repeated.join("・") }}</p>
          <p v-for="theme in collectionResult.themes" :key="theme" class="shogi-game__result-collection-theme">着せ替え{{ theme }}が使えるようになったよ！（やこびノートで選べるよ）</p>
          <p v-if="collectionResult.next" class="shogi-game__result-collection-next">次の着せ替えまで、印あと{{ collectionResult.next.remaining }}個</p>
          <!-- 形を完成させて増えた作戦カード。すぐ次の対局の「あなたの作戦」で使える(ごほうびの使い道)。 -->
          <p v-if="collectionResult.plans.length" class="shogi-game__result-collection-plans" data-new-plans>
            <em>NEW</em>{{ newPlansText(collectionResult.plans) }}を覚えたね！次の対局の「あなたの作戦」で使ってみよう
          </p>
        </div>
        <!-- 次にすること。ふだんは並びに影響しない(display: contents)。スマホの横向きでは右の列にまとめる。 -->
        <div class="shogi-game__result-next">
          <!--
            次の挑戦をいちばん手前に置く。同じLvに続けて負けたときは、挑戦を続ける道を先頭に、
            強さを1つ下げる・香落ちを同じ大きさで並べる(自動では変えない)。教室と棋力測定の対局には出さない。
          -->
          <!-- 竜王戦の次の相手の対策を終えたら、本番(竜王戦の期の画面)へ。もう一度対策も小さく残す(13-5)。 -->
          <!-- 研究の対局(docs/design/research-mode-design.mdの3-6)は、指した手を分岐に入れて研究へ戻るのがいちばん大きいボタン。 -->
          <div v-if="researchMatch" class="shogi-game__result-step" data-research-result>
            <p>指した手は、研究の棋譜に分岐で入るよ。</p>
            <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-research-return @click="returnToResearch">研究に戻る</button>
          </div>
          <div v-else-if="ryuoCounter && !tutorialMatch && !measureSession" class="shogi-game__result-step" data-counter-next>
            <p>{{ ryuoCounterOpponent?.name ?? "" }}さんの対策、おつかれさま！ 本番は{{ ryuoCounter.label }}</p>
            <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-counter-go @click="goToRyuoFromCounter">本番へ</button>
            <button type="button" class="shogi-game__result-step-same" data-counter-again @click="startEventCounter(ryuoCounter.event ?? 'ryuo')">もう一度対策</button>
          </div>
          <!-- 負けた相手に教わった局面の指し直し(docs/design/opponent-memory-design.mdの10章)。終わったら、いつもの出口で大会へ戻る。 -->
          <div v-else-if="lesson.practice.value" class="shogi-game__result-step" data-lesson-next>
            <p>{{ lesson.practice.value.name }}さんに教わった局面、おつかれさま！</p>
            <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-lesson-back @click="leaveFinishedMatch()">{{ lessonBackLabel }}</button>
            <button type="button" class="shogi-game__result-step-same" data-lesson-again @click="lesson.again">もう一度</button>
          </div>
          <div v-else-if="!tutorialMatch && !measureSession && resultRetrySuggestion" class="shogi-game__result-retry" data-retry-suggestion>
            <p>Lv.{{ resultRetrySuggestion.level }}、手ごわいね！ どうする？</p>
            <div class="shogi-game__result-retry-choices">
              <button type="button" class="shogi-game__rematch" data-rematch @click="rematch()">もう一度挑む</button>
              <button
                v-if="resultRetrySuggestion.lowerLevel !== null"
                type="button"
                @click="rematch({ level: resultRetrySuggestion.lowerLevel })"
              >Lv.{{ resultRetrySuggestion.lowerLevel }}で腕ならし</button>
              <button type="button" @click="rematch({ handicapId: resultRetrySuggestion.handicapId })">{{ resultRetrySuggestion.handicapLabel }}で挑む</button>
            </div>
          </div>
          <!-- 初めて勝ったら、次は大会へ(docs/design/first-play-design.mdの14章)。もう一局は小さく残す。 -->
          <div v-else-if="resultTournamentInvite" class="shogi-game__result-step" data-next-step>
            <p>初勝利おめでとう！ 次は大会で竜王を目指そう！</p>
            <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-result-tournament @click="goToTournamentFromResult">竜王戦に出る</button>
            <button type="button" class="shogi-game__result-step-same" data-rematch @click="rematch()">もう一局</button>
          </div>
          <!-- 勝ったら、次のLvへ(香落ちで勝ったら平手へ)。同じ相手ともう一局は、小さく残す(docs/design/home-next-adaptive-design.mdの4-2)。 -->
          <div v-else-if="!tutorialMatch && !measureSession && resultNextStep" class="shogi-game__result-step" data-next-step>
            <p>{{ resultNextStep.reason }}</p>
            <button
              type="button"
              class="shogi-game__rematch shogi-game__rematch--primary"
              data-rematch
              data-next-step-go
              @click="resultNextStep.kind === 'up' ? rematch({ level: resultNextStep.level }) : resultNextStep.kind === 'even' ? rematch({ level: resultNextStep.level, even: true }) : rematch()"
            >{{ resultNextStep.title }}</button>
            <button v-if="resultNextStep.sameTitle" type="button" class="shogi-game__result-step-same" data-next-step-same @click="rematch()">{{ resultNextStep.sameTitle }}</button>
          </div>
          <button
            v-else-if="!tutorialMatch && !measureSession"
            type="button"
            class="shogi-game__rematch shogi-game__rematch--primary"
            data-rematch
            @click="rematch()"
          >もう一局</button>
          <button type="button" class="shogi-game__guided-start shogi-game__guided-start--result" @click="startGuidedReview">
            <span aria-hidden="true">▶</span> 対局を振り返る
          </button>
          <div class="shogi-game__result-actions">
            <!-- 教室の対局は、やこび姫の一言と★を見に教室へ戻る。 -->
            <button v-if="tutorialMatch" type="button" class="shogi-game__rematch" @click="returnToTutorial">教室へ戻る</button>
            <button v-else type="button" class="shogi-game__rematch" @click="leaveFinishedMatch({ toHome: Boolean(lesson.practice.value) })">{{ showHome ? "ホームへ" : "対局準備" }}</button>
            <button type="button" class="shogi-game__analysis-button" @click="startKifuAnalysis">棋譜解析</button>
          </div>
          <label class="shogi-game__analysis-level">
            <span>解析レベル</span>
            <select v-model.number="analysisLevelChoice">
              <option v-for="(level, index) in KIFU_ANALYSIS_LEVELS" :key="level.label" :value="index">
                {{ index + 1 }}. {{ level.label }}
              </option>
            </select>
          </label>
        </div>
      </div>
    </div>
    <div
      v-if="resultDialogOpen && result && resultPresentation && ryuoGame"
      class="shogi-game__result"
      :class="[`shogi-game__result--${resultPresentation.tone}`, { 'shogi-game__result--quiet': quietResult }]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-result-title"
      data-tournament-result
    >
      <div v-if="resultPresentation.tone === 'victory'" class="shogi-game__confetti" aria-hidden="true">
        <i v-for="index in 12" :key="index" />
      </div>
      <div class="shogi-game__result-panel">
        <h2 id="tournament-result-title">{{ resultPresentation.title }}</h2>
        <p class="shogi-game__tournament-name">{{ ryuoGame.label }}</p>
        <p class="shogi-game__tournament-name">{{ pairGame ? `${stageUserName} 対 ${cpuDisplayName}` : ryuoOpponent ? `対 ${ryuoOpponent.name} ${ryuoOpponent.dan}` : "" }}</p>
        <GameNameLine v-if="climax.name.value && !ryuoGame.replay && !quietResult" :name="climax.name.value.name" :highlights="highlights.saved.value" @share="openShareCard" />
        <!-- ペア将棋の連携の数(docs/design/pair-shogi-design.mdの5-3)。 -->
        <p v-if="pairGame && !ryuoGame.replay && pairMatch.tally.value.links" class="shogi-game__result-tips" data-result-pair>
          <b>連携</b>{{ pairMatch.tally.value.links }}回<small v-if="pairMatch.tally.value.minds">読みが合った {{ pairMatch.tally.value.minds }}回</small><small v-if="pairBestLinks">{{ pairMatch.mateName.value }}と自己最多！</small>
        </p>
        <p
          v-if="ratingChange"
          class="shogi-game__result-rating"
          :class="{ 'shogi-game__result-rating--up': ratingChange.delta > 0 }"
          data-rating-change
        >
          R{{ ratingChange.before }} → <strong>R{{ ratingChange.after }}</strong>
          <span>{{ ratingChange.delta >= 0 ? "+" : "−" }}{{ Math.abs(ratingChange.delta) }}</span>
        </p>
        <p v-if="finishMate && !readOut.win.value" class="shogi-game__result-mate" data-result-mate>
          <b>{{ finishMate.label }}</b>で寄せ切り<small v-if="finishMate.best">自己最長</small>
        </p>
        <ReadOutResult :win="readOut.win.value" :news="readOut.news.value" />
        <p v-if="matchTipsUsed.length" class="shogi-game__result-tips" data-result-tips>
          <b>教室のコツ</b>{{ matchTipsUsed.map(({ short }) => short).join("・") }}<small>コツどおり！</small>
        </p>
        <!-- 好敵手の1行(docs/design/rival-design.mdの6章)と、相手の研究の当たり外れ・生かした覚え書き(docs/design/opponent-memory-design.mdの5章)。合わせて2行まで。 -->
        <!-- 好敵手の行は、押すと名鑑のその人へ(1局申し込める。docs/design/rival-design.mdの9章)。 -->
        <template v-for="line in memoryResultLines" :key="line.key">
          <button v-if="line.key === 'rival' && rivalBookId" type="button" class="shogi-game__result-tips shogi-game__result-tips--go" :data-result-memory="line.key" data-result-rival-book @click="openRivalBook"><b>{{ line.title }}<span aria-hidden="true"> ›</span></b>{{ line.text }}</button>
          <p v-else class="shogi-game__result-tips" :data-result-memory="line.key"><b>{{ line.title }}</b>{{ line.text }}</p>
        </template>
        <!-- この対局の珍しい出来事(docs/design/jantama-reference-design.mdの9章)。何が起きたかを1行で。初めてなら「はじめて」。 -->
        <p v-for="feat in matchFeats" :key="feat.id" class="shogi-game__result-feat" :data-result-feat="feat.id">
          <b>珍しい出来事</b>{{ feat.label }}<span class="shogi-game__result-feat-stars" :aria-label="`★${feat.stars}`">{{ "★".repeat(feat.stars) }}</span><small>{{ feat.note }}<em v-if="feat.fresh">はじめて</em></small>
        </p>
        <!-- 名前の付かない対局(10手未満など)で、名場面の札に残した場面(docs/design/highlight-card-design.mdの4-1)。2枚でも1行に。 -->
        <p v-if="highlights.saved.value.length && !climax.name.value" class="shogi-game__result-feat" data-result-highlight>
          <b>名場面</b>{{ highlights.saved.value.join("・") }}<small>{{ HIGHLIGHT_TEXT.resultNote }}</small>
        </p>
        <!-- この対局で使えるようになった決め手の演出(docs/design/jantama-reference-design.mdの10章)。選ぶ場所も添える(ご褒美の使い道。D:5-1)。 -->
        <p v-if="effectUnlocks.length" class="shogi-game__result-feat shogi-game__result-feat--effect" data-result-effect>
          <b>決め手の演出</b>「{{ effectUnlocks.join("」「") }}」が使えるようになったよ！<small>やこびノートの着せ替えで選べるよ</small>
        </p>
        <!-- この対局で近くに見えた遊び(育つ景色。docs/design/home-roadmap-design.mdの10-4の4)。増えたときだけ。 -->
        <p v-if="nearPlay.news.value" class="shogi-game__result-feat shogi-game__result-feat--near" data-result-near>
          <b>新しい遊び</b>{{ nearPlay.news.value.label }}<small>{{ nearPlay.news.value.note }}</small>
        </p>
        <!-- 相手の終局の一言と、終わりの礼(docs/design/greeting-design.mdの4-2)。 -->
        <GreetingResult v-if="greeting.ending.value" :ending="greeting.ending.value" @thank="greeting.giveThanks" />
        <!-- 相棒のひとことと絆(docs/design/jantama-reference-design.mdの11章)。負けても一緒に指した分だけ絆は深まる。 -->
        <p v-if="partnerResult" class="shogi-game__result-partner" :data-result-partner="partnerResult.id">
          <img
            class="shogi-game__partner-face"
            :class="`shogi-game__partner-face--${partnerResult.faceKind}`"
            :src="partnerResult.face"
            alt=""
            draggable="false"
          ><span><b>{{ partnerResult.short }}</b>「{{ partnerResult.text }}」<small v-if="partnerResult.gained">絆 Lv{{ partnerResult.level }}<template v-if="partnerResult.levelUp">に深まった！</template><template v-else-if="partnerResult.rest">（次のLvまであと{{ partnerResult.rest }}）</template><template v-else>（いちばん深い絆）</template></small></span>
        </p>
        <!-- 寄せの速度計の大事な瞬間(docs/design/phase-guide-design.mdの10章)。押すと、その局面から検討する。 -->
        <div v-if="gaugeMomentRows.length" class="shogi-game__result-gauge" data-result-gauge>
          <b>{{ PHASE_GUIDE_TEXT.momentsTitle }}</b>
          <button
            v-for="moment in gaugeMomentRows"
            :key="`${moment.key}:${moment.ply}`"
            type="button"
            :class="{ 'shogi-game__result-gauge--good': moment.good === true, 'shogi-game__result-gauge--miss': moment.good === false }"
            data-gauge-moment
            :aria-label="`${moment.move}手目 ${moment.text}、${moment.outcome}。この局面から検討する`"
            @click="openGaugeMoment(moment.ply)"
          >{{ moment.move }}手目 {{ moment.text }}<em>{{ moment.outcome }}</em></button>
        </div>
        <!-- タイトル戦で勝った局の勝負メシは「勝ちメシ」。次に同じ対局場で選ぶとき★が付く(docs/design/title-match-day-design.mdの8-4)。 -->
        <p v-if="resultMeal" class="shogi-game__result-meal" data-result-meal>
          <b>勝ちメシ</b><span aria-hidden="true">★</span>{{ resultMeal.meal }}<small>{{ resultMeal.venue }}</small>
        </p>
        <!-- この1局で決まったことの1行。団体戦はチームの試合の結果(docs/design/team-battle-design.mdの3章)、棋士の1年は予選突破・敗退・タイトル獲得など(docs/design/pro-year-design.md)。 -->
        <p v-if="!ryuoGame.replay && tournamentLine" class="shogi-game__tournament-title" data-result-line>{{ tournamentLine }}</p>
        <!-- 今日の対局の順位戦の最終局は一斉に終わるので、最後の表をここで見せる(docs/design/today-match-design.mdの11-4)。 -->
        <JunniTable v-if="!ryuoGame.replay && tournamentResult.table" :rows="tournamentResult.table" class="shogi-game__result-junni" />
        <!-- 相手が師匠の1年で育てた弟子なら、恩返しか師匠の壁(docs/design/disciple-mode-design.mdの31章)。 -->
        <p v-if="!ryuoGame.replay && ongaeshiText" class="shogi-game__tournament-title" data-result-ongaeshi>{{ ongaeshiText }}</p>
        <p v-if="ryuoGame.replay" class="shogi-game__tournament-title">千日手になりました。{{ goninGame ? "同じ局面から" : "先後を入れ替えて" }}、指し直します。</p>
        <p v-else-if="tournamentResult.done" class="shogi-game__tournament-title">{{ tournamentResult.doneText }}</p>
        <p v-else-if="tournamentResult.next" class="shogi-game__tournament-title">次の対局: {{ tournamentResult.next }}</p>
        <div class="shogi-game__result-actions">
          <button v-if="ryuoGame.replay" type="button" class="shogi-game__rematch" @click="replayRyuoGame">指し直す</button>
          <!-- 1局だけのペア将棋は、同じ相棒ともう一度がいちばん大きなボタン。 -->
          <button v-else-if="pairGame && !pairMatch.cup.value" type="button" class="shogi-game__rematch" data-pair-replay @click="replayPair">もう一度{{ pairMatch.mateName.value }}と指す</button>
          <button v-else-if="weeklyGame && weeklyFestival.canReplay.value" type="button" class="shogi-game__rematch" data-weekly-replay @click="replayWeekly">もう一局</button>
          <button v-else-if="friendlyGame && friendly.canReplay.value" type="button" class="shogi-game__rematch" data-friendly-replay @click="replayFriendlyGame">もう一局</button>
          <!-- 五人抜きで負けたら、すぐ1人目からやり直せる。 -->
          <button v-else-if="goninGame && ryuoGame.outcome === 'loss'" type="button" class="shogi-game__rematch" data-gonin-replay @click="replayGonin">もう一度、1人目から</button>
          <button v-else type="button" class="shogi-game__rematch" @click="leaveToTournamentScreen">
            {{ tournamentResult.done && !todayGame && !pairGame && !weeklyGame && !friendlyGame ? "結果を見る" : tournamentResult.back }}
          </button>
          <button v-if="pairGame && !pairMatch.cup.value && !ryuoGame.replay" type="button" class="shogi-game__analysis-button" data-pair-back @click="leaveToTournamentScreen">相棒を替える</button>
          <button v-if="weeklyGame && weeklyFestival.canReplay.value && !ryuoGame.replay" type="button" class="shogi-game__analysis-button" data-weekly-back @click="leaveToTournamentScreen">相手を替える</button>
          <button v-if="friendlyGame && friendly.canReplay.value && !ryuoGame.replay" type="button" class="shogi-game__analysis-button" data-friendly-back @click="leaveToTournamentScreen">{{ tournamentResult.back }}</button>
          <button v-if="lesson.available.value" type="button" class="shogi-game__analysis-button" data-lesson-open @click="lesson.show">感想戦</button>
          <button v-if="resultKansenki" type="button" class="shogi-game__analysis-button" data-kansenki-open @click="kansenkiShown = resultKansenki">観戦記を読む</button>
          <!-- 自分の対局を、解説とコメントつきの中継で振り返る(docs/design/mate-finish-design.md)。 -->
          <button v-if="lastMyRelayKey && !ryuoGame.replay" type="button" class="shogi-game__analysis-button" data-my-relay @click="watchOwnRelay">中継で振り返る</button>
          <button type="button" class="shogi-game__analysis-button" @click="startKifuAnalysis">棋譜解析</button>
          <button v-if="!todayGame" type="button" class="shogi-game__analysis-button" @click="leaveFinishedMatch({ toHome: true })">{{ showHome ? "ホームへ" : "対局準備" }}</button>
        </div>
      </div>
    </div>
    <!-- タイトル戦の1日目のまとめと観戦記(docs/design/title-match-day-design.md)。結果の窓の上にも重ねて開く。 -->
    <TitleDaySheet
      v-if="daySummaryOpen && daySummaryView"
      mode="summary"
      :summary="daySummaryView"
      :asset-base-url="assetBaseUrl"
      @close="daySummaryOpen = false"
    />
    <LessonSheet v-if="lesson.view.value" :view="lesson.view.value" :face="opponentFace" :asset-base-url="assetBaseUrl" @close="lesson.open.value = false" @play="lesson.start" />
    <TitleDaySheet v-if="kansenkiShown" mode="kansenki" :article="kansenkiShown" @close="kansenkiShown = null" />
    <!-- 1局を画像にする(docs/design/highlight-card-design.mdの8章)。 -->
    <ShareCardSheet v-if="shareCard && resultDialogOpen" :card="shareCard" :player-name="playerName" :asset-base-url="assetBaseUrl" @close="shareCard = null" />

    <!--
      棋力の測定中(終局から結果が出るまで)。結果は少し遅れて出るので、測定中だと分かる大きな札を盤の上に出す。
      待ち時間には、何を測っているかをやこび姫が話す(UI_Nintendo.mdの3-6)。「盤を見ながら待つ」で札を閉じても、上の帯の細い棒は残る。
    -->
    <div
      v-if="measureAnalyzing && !measureWaitHidden"
      class="shogi-game__result shogi-game__result--measure"
      role="dialog"
      aria-modal="true"
      aria-labelledby="measure-wait-title"
      data-measure-wait
    >
      <div class="shogi-game__result-panel shogi-game__measure-wait">
        <h2 id="measure-wait-title">棋力を測定中</h2>
        <p>あなたの指した手を、1手ずつ調べています。結果はこのあと、この画面に出ます。</p>
        <div
          class="shogi-game__measure-bar"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="analysisStage ? measureProgressPercent : undefined"
          aria-label="棋力の測定の進み具合"
        >
          <div class="shogi-game__think-track">
            <div
              class="shogi-game__think-fill"
              :class="{ 'shogi-game__think-fill--busy': !analysisStage }"
              :style="analysisStage ? { width: `${measureProgressPercent}%` } : undefined"
            />
          </div>
          <div class="shogi-game__measure-steps">
            <span>{{ measureStepText }}</span>
            <strong v-if="analysisStage">{{ measureProgressPercent }}%</strong>
          </div>
        </div>
        <p class="shogi-game__measure-tip" aria-live="polite">
          <img :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`" alt="" draggable="false">
          <span>{{ MEASURE_WAIT_TIPS[measureTipIndex] }}</span>
        </p>
        <div class="shogi-game__result-actions">
          <button type="button" class="shogi-game__analysis-button" data-measure-wait-hide @click="measureWaitHidden = true">盤を見ながら待つ</button>
        </div>
      </div>
    </div>

    <div
      v-if="measureReportOpen && skillDiagnosis"
      class="shogi-game__result shogi-game__result--measure"
      role="dialog"
      aria-modal="true"
      aria-labelledby="measure-result-title"
      data-measure-report
    >
      <div class="shogi-game__result-panel">
        <h2 id="measure-result-title">棋力測定の結果</h2>
        <!--
          測れる手が足りないときは、相手の強さを近づけて、もう1局(手は持ち越して合わせて診断する)。
          最初の1局を含めて3局まで。docs/design/skill-measure-design.md
        -->
        <template v-if="skillDiagnosis.insufficient && measureNext">
          <p class="shogi-game__measure-rating" data-measure-short>
            <strong>まだ測りきれていません</strong>
            <span>（測れた手 {{ skillDiagnosis.count }}手／{{ MIN_MEASURED_MOVES }}手）</span>
          </p>
          <p>
            {{ (result?.moveCount ?? 0) < 40 ? "対局が短く、測れる手が少なめでした。" : "力の差が大きく、早めに形勢が決まりました。" }}相手の強さを{{ measureNext.level > measureNext.from ? "上げて" : measureNext.level < measureNext.from ? "下げて" : "そのままで" }}もう1局指すと、この対局の手と合わせて診断します。
          </p>
          <button type="button" class="shogi-game__rematch shogi-game__rematch--primary" data-measure-continue @click="continueMeasure">もう1局指す（Lv.{{ measureNext.level }}）</button>
        </template>
        <template v-else-if="skillDiagnosis.insufficient">
          <p>測れる手が足りませんでした（{{ skillDiagnosis.count }}手）。もう少し長く指した対局で、もう一度測ってみてください。</p>
        </template>
        <template v-else>
          <p class="shogi-game__measure-rating">
            <strong>R{{ skillDiagnosis.rating }}</strong>
            <span>（{{ skillDiagnosis.label }}）</span>
          </p>
          <p class="shogi-game__measure-range">
            R{{ skillDiagnosis.ratingLow }}〜R{{ skillDiagnosis.ratingHigh }}の範囲の目安{{ skillDiagnosis.reliability === "reference" ? "（幅の広い参考値）" : "" }}{{ measurePriorGames ? `。これまでの対局${measurePriorGames}局の勝ち負けも合わせたよ` : "" }}。レーティングに設定したよ
          </p>
        </template>
        <!--
          棋力測定は、竜王戦・名人戦のちょうどいい難易度を決めるためのもの(docs/design/skill-measure-design.mdの10章)。
          測れたら(測りきれなくても、続けて測らないなら)、竜王戦へ進む道を主ボタンにして、結果の札のいちばん上に置く。
          ホーム画面がない表示では、大会の画面がないので出さない。
        -->
        <template v-if="showHome && !(skillDiagnosis.insufficient && measureNext)">
          <p class="shogi-game__measure-welcome" data-measure-welcome>{{ measureTournamentLine }}</p>
          <button
            type="button"
            class="shogi-game__rematch shogi-game__rematch--primary"
            data-measure-tournament
            @click="enterTournamentFromMeasure"
          >竜王戦に出る（難易度{{ ryuoDefaultDifficulty }}）</button>
        </template>
        <!-- 測りきれていないときは、測らずに竜王戦へ進む道も小さく残す(難易度は今の記録から)。 -->
        <div v-else-if="showHome" class="shogi-game__result-actions">
          <button type="button" class="shogi-game__analysis-button" data-measure-tournament @click="enterTournamentFromMeasure">測らずに竜王戦へ（難易度{{ ryuoDefaultDifficulty }}）</button>
        </div>
        <template v-if="!skillDiagnosis.insufficient">
          <!--
            推定の幅が広いときは、推定したLvの相手ともう1局指して確かめられる(上げ下げ式。docs/design/skill-measure-design.mdの8・11章)。
            竜王戦への道を先にし、確かめは選べる形で添える(10章)。
          -->
          <div v-if="measureNext?.kind === 'confirm'" class="shogi-game__measure-confirm" data-measure-confirm>
            <p v-if="measureGuided">今の対局は、いい勝負になるよう加減して指したよ。本気の{{ measureNextLabel }}（Lv.{{ measureNext.level }}）と1局指すと、勝ち負けでも確かめられるよ。</p>
            <p v-else>{{ (measureCarry?.games ?? 0) + 1 }}局だと、まだ幅のある目安だよ。もっと正確にしたいなら、{{ measureNextLabel }}（Lv.{{ measureNext.level }}）ともう1局。勝てば相手が上がり、負ければ下がって、絞り込むよ。</p>
            <button type="button" class="shogi-game__analysis-button" data-measure-continue @click="continueMeasure">{{ measureGuided ? "確かめの1局" : "もう1局で確かめる" }}（Lv.{{ measureNext.level }}）</button>
          </div>
          <dl v-if="measureStats" class="shogi-game__result-details">
            <div>
              <dt>対局</dt>
              <dd>{{ resultPresentation?.title }}・{{ result?.moveCount }}手（{{ resultPresentation?.opponent }}）</dd>
            </div>
            <div>
              <dt>この局の場面</dt>
              <dd>{{ measureContentLine }}</dd>
            </div>
            <div v-for="phase in measureStats.phases" :key="phase.key">
              <dt>{{ phase.label }}</dt>
              <dd>{{ phase.averageLoss === null ? "測れる手なし" : `平均損失${phase.averageLoss}（${phase.count}手）` }}</dd>
            </div>
            <div>
              <dt>悪手</dt>
              <dd>
                大悪手{{ measureStats.kinds.blunder }}・悪手{{ measureStats.kinds.mistake }}・疑問手{{ measureStats.kinds.dubious }}
              </dd>
            </div>
            <div>
              <dt>好手</dt>
              <dd>好手{{ measureStats.kinds.good }}・神の一手{{ measureStats.kinds.brilliant }}</dd>
            </div>
            <div v-if="measureStats.worst">
              <dt>一番の悪手</dt>
              <dd>{{ measureStats.worst.label }}（損失{{ measureStats.worst.loss }}）</dd>
            </div>
          </dl>
        </template>
        <!-- 竜王戦へ進む主ボタンのほかは、脇役の色で1列にまとめる。 -->
        <div class="shogi-game__result-actions">
          <button type="button" class="shogi-game__analysis-button" @click="measureReportDismissed = true">棋譜を見る</button>
          <button type="button" class="shogi-game__analysis-button" data-measure-home @click="leaveFinishedMatch()">{{ showHome ? "ホームへ" : "対局準備" }}</button>
        </div>
        <p class="shogi-game__measure-note">CPUと五分に指せる強さの目安です。勝ち負けを中心に、31手目からの指し手の損で絞り込みました。このあとの対局の勝ち負けで、早めに合わせ直します。</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch, type Ref } from "vue";
import { Color, Move, PieceType, Position, Record, Square, promotedPieceType, reverseColor } from "tsshogi";
import { currentKifuFile, KIFU_EXPORT_TEXT } from "../../core/rules/kifu-export.mjs";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import GameNameLine from "./GameNameLine.vue";
import ClimaxBand from "./ClimaxBand.vue";
import WazaCutin, { type WazaCutinView } from "./WazaCutin.vue";
import { createWazaAudio } from "../../audio/waza-audio";
import { createSfxAudio } from "../../audio/sfx-audio";
import { preloadSfxSamples } from "../../audio/sfx-samples";
import { celebrationPlan, finishStampTier } from "../../core/effects/celebration-sound.mjs";
import type ShogiReferenceDexComponent from "../dex/ShogiReferenceDex.vue";
import type ShogiTutorialComponent from "../school/ShogiTutorial.vue";
import type ShogiProblemSetComponent from "../problems/ShogiProblemSet.vue";
import type ShogiBrainTrainingComponent from "../brain/ShogiBrainTraining.vue";
import PregamePicker, { type PickerSection, type PickerValue } from "../parts/PregamePicker.vue";
import OpeningPlanSheet, { type OpeningPlanEntry } from "./OpeningPlanSheet.vue";
import TitleDaySheet, { type DayReviewView, type DaySummaryView, type KansenkiView } from "./TitleDaySheet.vue";
import SealBreak from "./SealBreak.vue";
import { proYearRival, proYearSealSceneId, sceneryText, sealSeriesText } from "../../core/pro-year/pro-year-story.mjs";
import FormationThumb from "../parts/FormationThumb.vue";
import HananePortrait from "./HananePortrait.vue";
import { ALL_OPENING_PLANS, CUSTOM_OPENING_PLANS, openingPlanById, openingPlanFor } from "../../core/opening/opening-catalog.mjs";
import { communityOpenings, loadMyOpenings, myOpeningLine, registerMyOpenings, saveMyOpenings, type MyOpening } from "../../core/opening/my-openings.mjs";
import {
  loadSeenPlans,
  loadShowAllPlans,
  newlyUnlockedPlans,
  openingUnlocks,
  planCompletedCount,
  recommendPlan,
  saveSeenPlans,
  saveShowAllPlans,
} from "../../core/opening/opening-unlocks.mjs";
import { AUTO_CASTLE, castleAdviceLine, castleSwitch, recommendCastle } from "../../core/opening/castle-advice.mjs";
import { openingFormationGhosts, openingFormationProgress } from "../../core/opening/opening-formation.mjs";
import { loadFortunePlans } from "../../core/opening/opening-fortune.mjs";
import { mistakeReason, mistakeTarget, threatAdvice, withMistakeReason } from "../../core/coach/coach-reason.mjs";
import { dangerSensor, dangerSensorAuto } from "../../core/coach/danger-sensor.mjs";
import { discipleMatchAdvice, opponentStyleAdvice } from "../../core/coach/coach-opponent.mjs";
import { gradeLines, practiceBanners, storyBanners, tournamentBanners, withTodayBanner } from "../../core/home/home-lobby.mjs";
import { loadMainProgress, newMainEpisode } from "../../core/story/story-main.mjs";
import {
  announceHomeUnlocks, chooseHomeBackground, chooseHomeLayout, chooseHomeSkin, homeSkinCards, loadHomeSkin, otherHomeLayout, saveHomeSkin, seeHomeUnlocks, tournamentTally, unlockNotice,
} from "../../core/home/home-skin.mjs";
import { HANANE, HANANE_SPRITE, storyMemberId } from "../../core/events/ryuo/ryuo-story.mjs";
import { writeGameKansenki } from "../../core/relay/game-kansenki.mjs";
import { loadMyGames, myGameRecord, myRelayKey, myRelaySpec, saveMyGame } from "../../core/relay/my-games.mjs";
import { keyMovePiece, lossFlow, winFlow } from "../../core/match/loss-flow.mjs";
import { canPartnerSpeak, climaxOpponentLine, climaxSpeaker, siegeAdvice } from "../../core/match/climax-voice.mjs";
import { addMateRecord, finishingMate, loadMateRecords, mateFinishText, mateLabel, mateTier, saveMateRecords } from "../../core/match/mate-finish.mjs";
import { addRareFeats, detectRareFeats, loadRareFeats, rareFeatCount, rareFeatLines, saveRareFeats } from "../../core/effects/rare-feats.mjs";
import {
  activePartner, bondLevel, choosePartner, DEFAULT_PARTNER, enteredSchoolTeam, loadPartner, meetPartners, partnerCards, partnerEntry, partnerUnlocked, recordPartnerGame,
  rememberLastGame, savePartner, TOURNAMENT_LINE_LEVEL,
} from "../../core/progress/partner.mjs";
import {
  dayNumber, daysAway, HOME_TALK_REPLY_MS, homeGreetingTalk, homeTalkFace, homeTapTalk, nextTopic, recentTopic, type HomeTalk,
} from "../../core/home/home-partner.mjs";
import { PARTNER_HELP_TEXT, PARTNER_PRAISE_EVENTS, partnerLine, partnerResultEvent } from "../../data/partner-lines.mjs";
import { blipPlan } from "../../core/story/novel-sound.mjs";
import { createNovelAudio, type NovelAudio } from "../../audio/novel-audio";
import {
  announceUnlocks, finishEffect as finishEffectEntry, FINISH_EFFECT_MS, finishEffectSound, finishEffectTier, loadFinishEffects,
  recordMateWin, saveFinishEffects, selectedEffect,
} from "../../core/effects/finish-effects.mjs";
import {
  formatWinRate,
  midgameMoment,
  newsDue,
  opponentLine,
  opponentMood,
  opponentVoice,
  finishStamp,
  playerWinRate,
  roomComment,
  roundNews,
  traitCard,
} from "../../core/match/match-presence.mjs";
import { byoyomiSeconds } from "../../core/match/byoyomi.mjs";
import { clockEffect, tournamentTimeControl } from "../../core/match/time-control.mjs";
import {
  closeShoreikaiRun,
  createShoreikaiRun,
  describeShoreikai,
  loadShoreikai,
  mentorCandidates,
  recommendedExamRank,
  retryExam,
  saveShoreikai,
} from "../../core/events/shoreikai.mjs";
import {
  classLabel as kenshukaiClassLabel,
  closeKenshukaiRun,
  createKenshukaiRun,
  describeKenshukai,
  loadKenshukai,
  recommendedEntryClass,
  saveKenshukai,
} from "../../core/events/kenshukai.mjs";
import {
  LUNCH_PLY,
  daySummary,
  emptyDay,
  loadMealBook,
  lunchAutoDue,
  lunchCard,
  lunchCoachLine,
  lunchMenu,
  lunchOpponentLine,
  lunchRushDue,
  lunchRushLine,
  dayHighlights,
  mealPowerDue,
  mealPowerLine,
  normalizeDay,
  noteDayRate,
  noteDayThink,
  noteMealBook,
  opponentMeal,
  ratePoints,
  roomMembers,
  roomVoices,
  saveKansenki,
  saveMealBook,
  thinkText,
  trimDay,
  unsealCard,
  winningMeals,
  writeKansenki,
  resumeSealBreakStep,
  sealAdvice,
} from "../../core/match/title-day.mjs";
import {
  PLAN_CONFIRM_SEARCH,
  confirmPlanAdvice,
  loadCoachPlans,
  planAdvice,
  planSwingPraise,
  recordCoachPlan,
} from "../../core/coach/coach-plan-advice.mjs";
import { tutorialMatchOutcome } from "../../core/school/tutorial-runner.mjs";
import EvaluationGraph from "../parts/EvaluationGraph.vue";
import { useResponsiveLayout } from "../../composables/useResponsiveLayout";
import { useAssistTools } from "../../composables/useAssistTools";
import DexIcon from "./DexIcon.vue";
import HomeBackdrop from "../home/HomeBackdrop.vue";
import HomeIcon from "../home/HomeIcon.vue";
import HomeClassic from "../home/HomeClassic.vue";
import HomeLobby from "../home/HomeLobby.vue";
import PowerScouter from "../parts/PowerScouter.vue";
import ProRoad from "../pro-year/ProRoad.vue";
import PlayNearby from "../home/PlayNearby.vue";
import { homeGoal, nextTarget } from "../../core/home/home-near.mjs";
import { firstWorldLevel, isFirstTournament, isFirstTournamentGame, isFirstWinInvite, isQuietResult, schoolExit } from "../../core/home/first-steps.mjs";
import { useNearPlays } from "../../composables/match/useNearPlays";
import PlayNote from "../parts/PlayNote.vue";
import { PLAY_TRAITS } from "../../core/events/play-traits.mjs";
import { kenshukaiCardNote, meijinCardNote, pairCardNote, ryuoCardNote, shoreikaiCardNote, teamCardNote } from "../../core/events/tournament-cards.mjs";
import { champCardNote, champTitle, loadChampRecord, longMateWins } from "../../core/problems/tsume-champ-record.mjs";
import { peekDisciple, proRoad } from "../../core/pro-year/pro-road.mjs";
import { emptyRivalry, loadRivalry, markRivalrySeen, noteJunniRivalry, noteRyuoRivalry, saveRivalry } from "../../core/events/hanane-rivalry.mjs";
import { dexLines, learnCards } from "../../core/home/home-tab-cards.mjs";
import PairTurns from "../events/PairTurns.vue";
import { usePairMatch, type PairGame } from "../../composables/match/usePairMatch";
import { useWeeklyFestival } from "../../composables/match/useWeeklyFestival";
import { isRival } from "../../core/events/rival.mjs";
import { useFriendly } from "../../composables/match/useFriendly";
import { useGonin } from "../../composables/match/useGonin";
import { bendMove } from "../../core/events/gonin/gonin-quirks.mjs";
import type { WeeklySlot } from "../../core/events/weekly/weekly-rules.mjs";
import { WEEKLY_TITLE } from "../../data/weekly-lines.mjs";
import { useGameClimax } from "../../composables/match/useGameClimax";
import { useHighlightCards } from "../../composables/match/useHighlightCards";
import { highlightGame } from "../../core/progress/highlight-cards.mjs";
import { shareFromMatch, type ShareCard } from "../../core/progress/share-card.mjs";
import { useReadOut } from "../../composables/match/useReadOut";
import { usePartnerHelp } from "../../composables/match/usePartnerHelp";
import PartnerAsk from "./PartnerAsk.vue";
import { useAimView } from "../../composables/match/useAimView";
import { READ_OUT_TEXT } from "../../data/read-out-lines.mjs";
import ReadOutFinish from "./ReadOutFinish.vue";
import ReadOutResult from "./ReadOutResult.vue";
import GreetingTalk from "./GreetingTalk.vue";
import GreetingResult from "./GreetingResult.vue";
import { useGreeting } from "../../composables/match/useGreeting";
import { lastRivalMove } from "../../core/match/greeting.mjs";
import { restoreTally, tallySnapshot } from "../../core/match/match-tally.mjs";
import { GREETING_TEXT } from "../../data/greeting-lines.mjs";
import { UI_SOUNDS } from "../../core/effects/ui-sound.mjs";
import { HIGHLIGHT_TEXT } from "../../data/highlight-text.mjs";
import { useTodayMatch } from "../../composables/match/useTodayMatch";
import { useBackNavigation } from "../../composables/useBackNavigation";
import { createScreenStack } from "../../core/app/screen-stack.mjs";
import { WELCOME_SEEN_KEY } from "../../core/app/welcome.mjs";
import { VOLUME_2_LAST_LESSON, homeRoadmap, roadmapCard, roadmapTile, welcomeChoiceFrom } from "../../core/home/home-roadmap.mjs";
import { loadProblemProgress } from "../../core/problems/problem-progress.mjs";
import {
  type AnalysisPoint,
  type EngineFactory,
  analysisEngineCount,
  createExtraEngines,
  engineLane,
  movesPosition,
  releaseEngines,
} from "../../composables/match/analysisEngines";
import { useCpuSearchGauge } from "../../composables/match/useCpuSearchGauge";
import { useDexAnalysisEngine } from "../../composables/match/useDexAnalysisEngine";
import { useGuidedReview } from "../../composables/match/useGuidedReview";
import { useHomeBanner } from "../../composables/match/useHomeBanner";
import { useHomePartnerFace } from "../../composables/match/useHomePartnerFace";
import { useHomeShape } from "../../composables/match/useHomeShape";
import { useByoyomi } from "../../composables/match/useByoyomi";
import { useMatchClock } from "../../composables/match/useMatchClock";
import {
  type PregameRow,
  assistLimitOptions,
  COACH_LEVEL_OPTIONS,
  CPU_BISHOP_OPTIONS,
  CPU_FIRST_MOVE_OPTIONS,
  CPU_ROOK_OPTIONS,
  CPU_STRATEGY_OPTIONS,
  CPU_TEMPO_OPTIONS,
  handicapOptions,
  LEARNING_START_OPTIONS,
  openingLabel,
  openingPickerGroups,
  optionLabel,
  strengthOptions,
} from "../../composables/match/pregameOptions";
import { useRyuoStatsAnalysis } from "../../composables/match/useRyuoStatsAnalysis";
import { usePlayInsightAnalysis } from "../../composables/match/usePlayInsightAnalysis";
import {
  appendUsiMove,
  createGameRecord,
  enumerateLegalMoves,
  GameMode,
  MatchResult,
  resignationResult,
  resultAfterMove,
  STANDARD_SFEN,
} from "../../board/game-state";
import { ShogiEngine } from "../../core/ai/engine.js";
import { capGodMoves, judgeGodMove, moveContext } from "../../core/coach/god-move.mjs";
import { uglyMove } from "../../core/coach/ugly-move.mjs";
import { GUIDE_FROM_PLY, GUIDE_SEARCH, chooseGuidedMove } from "../../core/skill/guided-play.mjs";
import {
  MAX_DIAGNOSED_LEVEL,
  MAX_MEASURE_GAMES,
  MEASURE_PICKER_ACTION,
  MIN_MEASURED_MOVES,
  estimateSkill,
  measurableMoves,
  measureFollowUp,
  measurePrior,
  measureStartChoices,
  measureStatistics,
  restoredMeasureState,
} from "../../core/skill/skill-estimate.mjs";
import { USER_ID, asAvatarSeason, createRng, createSeason, describeSeason, playSpectatorGame, recommendedDifficulty, replayUserRound, restOpen, scaleById, settleRest, withRosterAbilities } from "../../core/events/ryuo/ryuo.mjs";
import { loadWatchStore, noteWatchProgress, saveWatchStore } from "../../core/events/ryuo/ryuo-watch-store.mjs";
import { myAbilityProfile, myRepertoire, myStyleAttack, worldRatingFor } from "../../core/progress/my-abilities.mjs";
import { worldRating } from "../../core/events/ryuo/ryuo-strength.mjs";
import { defaultWorldDifficulty, loadTournamentWorld, rankTag, resolveWorld, saveTournamentWorld, worldReview } from "../../core/world/tournament-world.mjs";
import { PLAYER_GENDERS, PLAYER_NAME_MAX, loadPlayerProfile, momokaCallName, normalizePlayerProfile, playerCallName, playerDisplayName, savePlayerProfile } from "../../core/progress/player-name.mjs";
import { USER_HOLDER, applySeasonToRoster, createRoster, loadRoster, saveRoster, withStoryMembers } from "../../core/events/ryuo/ryuo-roster.mjs";
import { debutDisciples, noteMasterGame, ongaeshiLine } from "../../core/disciple/disciple-pro.mjs";
import { loadIchimon, saveIchimon } from "../../core/disciple/disciple-ichimon.mjs";
import { applyCharacter, characterSituation, summarizeTraitMoments } from "../../core/world/player-character.mjs";
import { abilityRank, abilityValues } from "../../core/world/player-abilities.mjs";
import { comparableScore } from "../../core/ai/move-selection.mjs";
import {
  applySeason,
  loadCareer,
  loadSeason,
  nextEntry,
  saveCareer,
  saveSeason,
} from "../../core/events/ryuo/ryuo-career.mjs";
import { addAward, loadAwards, meijinAward, proYearAward, ryuoAward, teamStageAward, tsumeAward } from "../../core/events/season-award.mjs";
import {
  USER_TEAM as TEAM_USER_TEAM, addTeamTrophy, chooseTeamPlayer, createTeamRun, currentTeamMatch, draftCandidates, finishTeamRun, hananeNextPlayer,
  loadTeamBattle, markTeamCelebrated, markTeamCeremonySeen, markTeamFinaleSeen, markTeamScene, saveTeamBattle, teamRunView,
} from "../../core/events/team/team-battle.mjs";
import { teamCeremonyView } from "../../core/events/team/team-ceremony.mjs";
import { championNewspaper, championTitle, teamStreak, teamTrophy } from "../../core/events/team/team-celebration.mjs";
import { peekBoards, peekThought, peekVoice } from "../../core/events/team/team-peek.mjs";
import {
  advanceToNextGame as advanceProYearToNextGame, advanceWeek as advanceProYearWeek, autoWeeks as autoProYearWeeks, answerInterview as answerProYearInterview, finishWork as finishProYearWork,
  startWorkShidou as startProYearWorkShidou, chooseWeekAction as chooseProYearWeekAction, pushWeekAction as pushProYearWeekAction, clearWeekActions as clearProYearWeekActions, setYearGoals as setProYearGoals, buyGear as buyProYearGear, cancelShidou as cancelProYearShidou, createProYear, finishFestival as finishProYearFestival,
  fiscalYearOf, joinFestival as joinProYearFestival, joinStudy as joinProYearStudy, leaveStudy as leaveProYearStudy, loadProYear, proYearView,
  recordFestivalEvent as recordProYearFestivalEvent, recordProGame, saveProYear,
  startNextYear as startNextProYear, startShidou as startProYearShidou, closeYearEarly as closeProYearEarly, seeBondScene as seeProYearBondScene, markWriteBack as markProYearWriteBack,
  clearProYearResults,
} from "../../core/pro-year/pro-year.mjs";
import { applyWriteBack, writeBackPlan } from "../../core/pro-year/pro-writeback.mjs";
import { EVENT_PARTS, TOURNAMENT_EVENTS, activeDifficulty, suspendedMovesOf } from "../../core/events/parts/index.mjs";
import { STAGE_CARD_MS, describeMatchStage, skyPhase, stageDayLabel, stageSealPly } from "../../core/match/match-stage.mjs";
import { currentAffiliation, grantTitle, loadProfile, saveProfile, setFeaturedTitle } from "../../core/progress/player-profile.mjs";
import { featuredChoices, featuredTitle, noteTitleBadges, proYearProfileTitles } from "../../core/pro-year/pro-year-note.mjs";
import { bestTitles, deleteSlot, loadSlotIndex, otherSlotTitles, slotCards, switchSlot } from "../../core/pro-year/pro-year-slots.mjs";
import { originDebut, shoreikaiOrigin } from "../../core/pro-year/pro-year-origin.mjs";
import { applyPlacement, hasKikiGlasses, learnedTips, loadTutorialProgress, recordProverb, saveTutorialProgress, tipsTouched, withTutorialCourse } from "../../core/school/tutorial-progress.mjs";
import { loadTipUses, mateTipMoments, noteTipUse, startTipMoments, tipCalloutDue, tipMoments } from "../../core/school/tip-moments.mjs";
import { blunderDestinations, kingEscapeMap, unsafeDestinations } from "../../core/coach/board-insight.mjs";
import { clearExhibitRecords } from "../../core/save/exhibit-reset.mjs";
import { RESET_GROUPS, TOURNAMENT_PARTS, resetData, resetGroup } from "../../core/save/data-reset.mjs";
import { canUseSaveCloud } from "../../core/save/save-cloud.mjs";
import { CLOUD_SYNC_TEXT } from "../../core/save/cloud-sync.mjs";
import { useCloudSync } from "../../composables/useCloudSync";
import { findTurningPoints, turningPointText } from "../../core/analysis/turning-points.mjs";
import {
  ANALYSIS_STAGE_LABELS,
  analysisPointsFromResults,
  analyzeKifuStaged,
} from "../../core/analysis/kifu-analysis-pipeline.mjs";
import {
  KIFU_ANALYSIS_LEVELS,
  formatNodeCount,
  formatPrincipalVariation,
  kifuAnalysisPlan,
  loadAnalysisLevel,
  positionAnalysisBudget,
  saveAnalysisLevel,
} from "../../core/analysis/reference-kifu-analysis.mjs";
import { loadEngineFactories } from "../../core/ai/engine-loader.mjs";
import {
  createFormationState,
  detectFormationSnapshot,
  formationNamesFromSnapshot,
  formationNamesFromState,
  formedNamesFromState,
  formationMove,
  collectionFormationNames,
  statFormationNames,
  updateFormationState,
} from "../../core/opening/formation-tracker.mjs";
import {
  getCandidateRiskAdvice,
  getCoachAdvice,
  getMoveFeedback,
  isSideToMoveInCheck,
  scoreForPlayer,
} from "../../core/coach/coach-advice.mjs";
import {
  shouldDisplayCoachAdvice,
  createCoachAdviceScheduler,
} from "../../core/coach/coach-advice-scheduler.mjs";
import {
  coachAdviceForPosition,
  normalizeCoachAdviceHistory,
  pruneCoachAdviceAfterPly,
  recordCoachAdvice,
} from "../../core/coach/coach-advice-history.mjs";
import {
  COACH_EXPRESSION_ASSET_VERSION,
  COACH_EXPRESSION_FILES,
  coachExpressionFilename,
  coachExpressionForText,
  coachPortraitSizes,
  coachPortraitSrcset,
  coachTextSegments,
} from "../../core/coach/coach-expression.mjs";
import {
  advanceTurningPoints,
  classifyMoveQuality,
  createTurningPointState,
  getMovePraise,
  materialGain,
  movePraiseNeedsMateThreatCheck,
  rewindTurningPointState,
} from "../../core/coach/move-praise.mjs";
import { getIdleCoachAdvice, IDLE_COACH_DELAY_MS } from "../../core/coach/idle-coach-advice.mjs";
import {
  formatHintMove,
  formatHintPrincipalVariation,
  formatSpokenMove,
  getHintMoves,
  getHintSearchSettings,
  getIdleCoachSearchSettings,
  getMateCheckSearchSettings,
  getMoveJudgeSearchSettings,
  getRareMoveSearchSettings,
  getOpeningFollowupSearchSettings,
  getOpeningGuideSafetySearchSettings,
  getPraiseBaselineSearchSettings,
  hintMoveAssessment,
  judgedMoveScores,
  hintMoveText,
  hintScoreForArrow,
  settleMultiPvCandidates,
} from "../../core/coach/match-assists.mjs";
import {
  flipSideToMove,
  mateCheckResultFromCandidate,
  mateLineByChecks,
  parseMateScore,
} from "../../core/ai/engine-mate-check.mjs";
import { canBlunder, chooseCpuMove, chooseNaturalMove, isBlunderChoice } from "../../core/ai/cpu-move-choice.mjs";
import { humanBlunderAllowance, normalizeHumanBlunders, noteHumanBlunder } from "../../core/ai/human-model.mjs";
import { chooseAwareMove } from "../../core/ai/aware-move-choice.mjs";
import { normalizeCpuNotes, type CpuOversight } from "../../core/analysis/guided-review.mjs";
import { tryHumanMove } from "../../core/ai/human-move-choice.mjs";
import { PERSONA_BANDS, grownStrength } from "../../core/ai/human-policy-levels.mjs";
import { humanPolicyClient } from "../../composables/match/useHumanPolicy";
import { useRareMoves } from "../../composables/match/useRareMoves";
import { magicReveal } from "../../core/coach/rare-move-watch.mjs";
import { foundPraise, foundQuality, peerPolicyRating } from "../../core/coach/found-move.mjs";
import { winRate as scoreWinRate } from "../../core/coach/god-move.mjs";
import { chooseLogicMove } from "../../core/ai/logic-ai.mjs";
import { logicLevelOf } from "../../core/ai/strength-settings.mjs";
import { strengthValueOfLevel, thinkPairMove } from "../../core/events/pair/pair-think.mjs";
import { PAIR_SEARCH } from "../../core/events/pair/pair-choice.mjs";
import { pairRecord } from "../../core/events/pair/pair-cup.mjs";
import { DEFAULT_REASON_LEVEL, REASON_OPPONENT_TEXT, normalizeReasonLevel, reasonLevels, reasonStrengthOptions } from "../../core/ai/reason-opponent.mjs";
import { createAssistSearchControl } from "../../core/coach/assist-search-control.mjs";
import { findMateInOne } from "../../core/rules/mate-threat";
import {
  classifyAnalyzedMove,
  formatAnalysisScore,
  scoreForBlack,
  scoreToGraphValue,
} from "../../core/analysis/kifu-analysis.mjs";
import {
  CPU_STRENGTH_PRESETS,
  getStrengthSearchSettings,
  DEFAULT_STRENGTH_VALUE,
  normalizeStrengthValue,
  strengthPresetFor,
  usesNaturalMoveOnly,
} from "../../core/ai/strength-settings.mjs";
import {
  appendReviewMove,
  createReviewNavigation,
  isOnReviewMainLine,
  moveReviewCursor,
  previewReviewLine,
  reviewBranchStart,
  rewindReviewMoves,
  returnReviewToMainLine,
  visibleReviewMoves,
} from "../../core/analysis/review-navigation.mjs";
import { explainResignation, resignationSearchSettings } from "../../core/analysis/resignation-explanation.mjs";
import {
  availableOpeningDefinitions,
  chooseAdaptiveOpeningMove,
  chooseSafeOpeningMove,
  filterOpeningCompatibleCandidates,
  inferOpeningRookStyle,
  mirrorUsiMove,
  bishopExchangeState,
  openingPlanSteps,
  isOpeningGuideExpired,
  isOpeningPlanComplete,
  isStandaloneOpening,
  nearestOpeningCastles,
  nearestOpeningStrategies,
  nextOpeningPlanMove,
  openingCanonicalFollowupCandidates as getOpeningCanonicalFollowupCandidates,
  openingCastleDistance,
  openingNearCompletion,
  openingCastleReselection,
  openingAvailabilityForColor,
  openingDefinitionRookStyle,
  openingDetourArrowCandidates,
  openingFollowupCount,
  openingGuideScoreLossLimit,
  openingPlanBranchMessage,
  openingPlanInterruption,
  openingPlanParallelCandidates,
  openingStrategyCompletionChoices,
  rangingRookStrategyChoices,
  openingUrgentResponse,
  selectBestOpeningPlan,
  shouldAbandonOpeningGuide,
  shouldShowOpeningFollowup,
  OPENING_CASTLE_GROUPS,
  OPENING_CASTLES,
  OPENING_GUIDE_MAX_DETOURS,
  OPENING_GUIDE_MAX_UNSAFE_TURNS,
  OPENING_STRATEGIES,
} from "../../core/opening/opening-guide.mjs";
import {
  CPU_OPENING_STRATEGY_IDS,
  adaptCpuOpeningPlan,
  createAdaptiveCpuPlan,
  configuredCpuBishopMove,
  configuredCpuFirstMove,
  cpuMoveMatchesBishopPreference,
  randomOpeningCombinationRate,
  selectCpuOpeningRepertoire,
  selectRandomOpeningCombination,
  shouldForceConfiguredCpuOpening,
  shouldUseCpuOpening,
} from "../../core/ai/cpu-opening-repertoire.mjs";
import { createPositionAnalysisCache } from "../../core/analysis/position-analysis-cache.mjs";
import { openingExplanation } from "../../core/opening/opening-explanations.mjs";
import {
  LEARNING_ASSIST_LIMITS,
  LEARNING_HANDICAPS,
  assistAllowance,
  attackMap,
  buildFormationStart,
  formatAssistCount,
  learningStartPosition,
  normalizeAssistLimit,
} from "../../core/match/learning-setup.mjs";
import { AI_PIECE_POINTS, CAPTURE_POP_MS, materialBalance, materialLabel, materialPops } from "../../core/rules/piece-points.mjs";
import { PHASE_GUIDE_TEXT, endgameGauge, gaugeMoments, guidePhase, loadPhaseIntroSeen, markPhaseIntroSeen, middleBoard, noteGauge } from "../../core/opening/phase-guide.mjs";
import { FURIGOMA_LAND_AT, createMoveSoundPlayer, loadSoundEnabled, saveSoundEnabled, selectMoveSound } from "../../core/effects/move-sound";
import { IMPACT_STAGE, finishImpact, impactStopMs, moveImpact, praiseImpactStage } from "../../core/effects/move-impact.mjs";
import {
  clearMatchSnapshot,
  loadMatchSnapshot,
  matchSnapshotKey,
  persistedResult,
  recordAndFormationsFromMoves,
  savedMatchNumber,
  saveMatchSnapshot,
} from "../../core/match/match-persistence.mjs";
import {
  applyDeclaredGrade,
  applyRatedGame,
  dismissLadderNotice,
  isRatedLevel,
  gradeName,
  levelRatingText,
  loadRatingState,
  nextRatingGoal,
  recommendedLevel,
  ratingLevel,
  retrySuggestion,
  saveRatingState,
} from "../../core/skill/player-rating.mjs";
import { contentFromInsight, estimateProfile, loadSkillProfile, recordSkillTest, saveSkillProfile, setProfileBand } from "../../core/skill/skill-profile.mjs";
import { ABILITIES, type testResult } from "../../core/skill/skill-test.mjs";
import { contentEstimate, contentEvents } from "../../core/skill/play-content.mjs";
import {
  canSendSkillData, gamePayload, loadSkillDataConsent, saveSkillDataConsent, sendSkillData, skillDataAnonId, testPayload,
} from "../../core/skill/skill-data.mjs";
import { canSendPlayStats, loadPlayStatsOptOut, recordPlayStat, savePlayStatsOptOut } from "../../core/save/play-stats.mjs";
import { FEEDBACK_TEXT, canSendFeedback } from "../../core/save/feedback.mjs";
import { type PracticeDrill, type PracticeStep, recommendPlay, resultNextStep as resultNextStepFor, tournamentInvite } from "../../core/home/play-coach.mjs";
import { useRivals } from "../../composables/match/useRivals";
import { useOpponentMemory } from "../../composables/match/useOpponentMemory";
import { useLessonPoint } from "../../composables/match/useLessonPoint";
import { gameLabel } from "../../core/events/opponent-memory.mjs";
import { counterKey, counterStyle, loadCounterKey, ryuoNextPlan, ryuoNextSeasonPlan, saveCounterKey } from "../../core/events/ryuo/ryuo-next.mjs";
import { meijinNextPlan, meijinNextSeasonPlan, pickEventPlan } from "../../core/events/meijin-next.mjs";
import {
  CLASS_LABELS, advanceLeague, applyMeijinSeason, asAvatarMeijinSeason, createMeijinSeason, meijinRestOpen, settleMeijinRest, describeMeijinSeason, loadMeijinCareer, loadMeijinSeason, meijinDan,
  playMeijinSpectatorGame, recordMeijinGame, replayMeijinUserRound, resumeMeijinSeason, saveMeijinCareer, saveMeijinSeason, userClass,
} from "../../core/events/meijin.mjs";
import { fillMeijinPlayers, unrecordedMeijinOutcome } from "../../core/events/meijin-repair.mjs";
import { applyMeijinSeasonToRoster, autoJunniYear, ensureJunniWorld, joinJunni } from "../../core/world/junni-world.mjs";
import { crossGoals, ensureGoalMarks, nextGoalLine, saveGoalMarks, tournamentGoals } from "../../core/events/tournament-goals.mjs";
import { loadWorldNews, markNewsSeen, meijinWorldNews, ryuoWorldNews, saveWorldNews, withNews } from "../../core/world/world-news.mjs";
import { detectWeaknesses, enqueuePlayInsight, loadPlayInsight, recordPractice, savePlayInsight } from "../../core/skill/play-insight.mjs";
import {
  INSIGHT_INTERVAL_PLIES,
  SLIP_MAX_PER_GAME,
  addRecentTalk,
  adviceReason,
  endgamePolicyAdvice,
  insightPraise,
  isEndgame,
  loadWeaknessReminders,
  meaningAdvice,
  missedChanceAdvice,
  moveMeaning,
  opponentSlipAdvice,
  proverbAdvice,
  saveWeaknessReminders,
  selfMatePraise,
  storyAdvice,
  weaknessOvercomeLine,
  weaknessReminder,
} from "../../core/coach/coach-insight.mjs";
import { loadReviewProblems } from "../../core/problems/review-problems.mjs";
import { dueReviewId, loadReviewQueue } from "../../core/problems/review-queue.mjs";
import { furigomaMessage, throwFurigoma } from "../../core/rules/furigoma.mjs";
import {
  collectionCatalog,
  loadCollection,
  newlyUnlockedThemes,
  nextThemeUnlock,
  recordMatchCollection,
  saveCollection,
} from "../../core/progress/collection.mjs";
import { themeName } from "../../core/app/themes.mjs";
import { loadOshi, oshiSeasonResultLine, saveOshi } from "../../core/events/ryuo/ryuo-oshi.mjs";
import { resetRoster, worldResetBlocker } from "../../core/world/world-reset.mjs";
import { withdrawOptions } from "../../core/events/tournament-withdraw.mjs";
import { detectTesuji } from "../../core/coach/move-tesuji.mjs";
import {
  WAZA_EFFECT_KEY, WAZA_HOLD_MS, WAZA_MS, WAZA_TESUJI_HINTS, WAZA_TESUJI_NAMES, detectWazaTesuji, formationWaza, pickWaza, wazaChime, wazaSample, wazaPresentation, wazaRepeatKey,
} from "../../core/effects/move-waza.mjs";
import { addRecentGame, loadRecentGames, saveRecentGames } from "../../core/match/recent-games.mjs";
import { CHUNK_FAIL_TEXT, claimChunkReload, isChunkLoadError } from "../../core/app/chunk-reload.mjs";
import { currentStreak, loadPlayStreak, localDay, recordPlay, savePlayStreak, streakGreeting } from "../../core/progress/play-streak.mjs";
import { discoveryPlan, loadSeenFeatures, markFeatureSeen, todayPlan } from "../../core/home/home-extras.mjs";
import hiraganaFormationMaster from "../../data/hiragana_suisho_formations.json";
import { evolvedFrom, formationCatalog, formationGlowSquares, formationShapes } from "../../core/opening/formation-catalog.mjs";
import { parseSfenBoard } from "../../core/rules/sfen-board.mjs";

// 対局のほかの画面は、開いたときに読み込む。最初に読むJSを小さくして、起動を速くするため。
// 読み込みは import() の呼び出しごとに1回だけで、prefetchScreens() で先に読んでおける。
const loadOpeningDex = () => import("../dex/ShogiOpeningDex.vue");
const loadReferenceDex = () => import("../dex/ShogiReferenceDex.vue");
const loadTutorial = () => import("../school/ShogiTutorial.vue");
const loadProblemSet = () => import("../problems/ShogiProblemSet.vue");
const loadBrainTraining = () => import("../brain/ShogiBrainTraining.vue");
const loadYakobiNote = () => import("../note/YakobiNote.vue");
const loadTournament = () => import("../events/ShogiTournament.vue");
const loadSkillTest = () => import("../skill/ShogiSkillTest.vue");
// 読み込めなかったら(公開し直して古い部分のファイルが無いなど)、黙らずに読み込み直すか一言で知らせる(docs/design/chunk-reload-design.md)。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lazyScreen = (loader: () => Promise<any>) => defineAsyncComponent({
  loader,
  onError(error, _retry, fail) {
    onLazyLoadError(error);
    fail();
  },
});
const PairSheet = lazyScreen(() => import("../events/PairSheet.vue"));
const WeeklySheet = lazyScreen(() => import("../events/WeeklySheet.vue"));
const GoninSheet = lazyScreen(() => import("../events/GoninSheet.vue"));
const TodayMatchSheet = lazyScreen(() => import("../events/TodayMatchSheet.vue"));
const JunniTable = lazyScreen(() => import("../events/JunniTable.vue"));
const TeamPeekSheet = lazyScreen(() => import("./TeamPeekSheet.vue"));
const ShareCardSheet = lazyScreen(() => import("../parts/ShareCardSheet.vue"));
const LessonSheet = lazyScreen(() => import("../events/LessonSheet.vue"));
const OpeningMaker = lazyScreen(() => import("./OpeningMaker.vue"));
const ShogiOpeningDex = lazyScreen(loadOpeningDex);
const ShogiReferenceDex = lazyScreen(loadReferenceDex);
const ShogiTutorial = lazyScreen(loadTutorial);
const ShogiProblemSet = lazyScreen(loadProblemSet);
/** 詰将棋解答選手権(docs/design/jantama-reference-design.mdの21章)。大会の画面の中に出すが、問題のデータを読むので遅れて読む。 */
const TsumeChampionship = lazyScreen(() => import("../problems/TsumeChampionship.vue"));
const ShogiBrainTraining = lazyScreen(loadBrainTraining);
const ShogiStory = lazyScreen(() => import("../story/ShogiStory.vue"));
const ShogiDisciple = lazyScreen(() => import("../disciple/ShogiDisciple.vue"));
const ProRoadMap = lazyScreen(() => import("../pro-year/ProRoadMap.vue"));
const ShogiResearch = lazyScreen(() => import("../research/ShogiResearch.vue"));
const SaveTransferSheet = lazyScreen(() => import("../home/SaveTransferSheet.vue"));
const FeedbackSheet = lazyScreen(() => import("../home/FeedbackSheet.vue"));
const YakobiNote = lazyScreen(loadYakobiNote);
const ShogiTournament = lazyScreen(loadTournament);
const ShogiSkillTest = lazyScreen(loadSkillTest);
const SCREEN_LOADERS = [loadTutorial, loadProblemSet, loadBrainTraining, loadOpeningDex, loadReferenceDex, loadYakobiNote, loadTournament];

/** ホームを出したあと、手が空いたときに他の画面を先に読み込み、開くときに待たせないようにする。 */
function prefetchScreens() {
  const run = () => {
    for (const load of SCREEN_LOADERS) load().catch(() => {});
  };
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(run, { timeout: 5000 });
  else setTimeout(run, 2000);
}

const INITIAL_GUIDE_TEXT = "さあ、一緒に頑張ろう！";
const UNDO_GUIDE_TEXT = "もう一回、落ち着いて考えよう！";

let cancelDeferredCoachPortraitPreload: (() => void) | undefined;

const props = defineProps({
  mode: { type: String as () => GameMode, default: "cpu" },
  playerColor: { type: String, default: "black" },
  initialSfen: { type: String, default: STANDARD_SFEN },
  assetBaseUrl: { type: String, default: "." },
  blackPlayerName: { type: String, default: "先手" },
  whitePlayerName: { type: String, default: "後手" },
  cpuPlayerName: { type: String, default: "CPU" },
  cpuDelayMs: { type: Number, default: 350 },
  engineBaseUrl: { type: String, default: "." },
  /** CPUの強さの初期値。渡さなければ30000(Lv19)。ホームのある表示では、おすすめの強さで対局準備を開く。 */
  engineNodes: { type: Number, default: undefined },
  handicapName: { type: String, default: "" },
  hintCount: { type: Number, default: 3 },
  undoCount: { type: Number, default: 3 },
  mobile: { type: Boolean, default: false },
  enableDragAndDrop: { type: Boolean, default: true },
  showHome: { type: Boolean, default: false },
  /** ホームにデータリセットを出す。確認後、記録を消して読み直す。公開game.htmlでは既定で有効。 */
  exhibit: { type: Boolean, default: false },
});
// Googleアカウントでの同期(docs/design/cloud-sync-design.md)。各画面が保存を書く前の記録で「この端末が変わったか」を決めるため、準備の最初に呼ぶ。
const cloudSync = useCloudSync({ enabled: props.showHome, onChoose: () => openCloudChoice(), canApply: () => canApplyCloudSave() });
const { status: cloudSyncStatus, statusText: cloudSyncStatusText, toast: cloudSyncToast, signedIn: cloudSyncSignedIn } = cloudSync;

const emit = defineEmits(["match-ready", "match-move", "match-end", "match-error"]);

// 学習対局では駒落ちや戦型完成局面から始めるため、実際の開始局面を別に持つ。
type MatchKind = "normal" | "learning" | "tournament";
type LearningStartType = "standard" | "handicap" | "formation";
const matchKind = ref<MatchKind>("normal");
const freeOpponent = ref<GameMode>(props.mode === "local" ? "local" : "cpu");
// 自由対局のCPUの考え方。engineはやねうら王の強さの表、reasonは将棋AI(論理)(docs/design/disciple-mode-design.mdの41章)。
const cpuBrain = ref<"engine" | "reason">("engine");
/** 将棋AI(論理)の強さ(4つの能力値をそろえたLv)。 */
const reasonLevel = ref(DEFAULT_REASON_LEVEL);
/** 自由対局で将棋AI(論理)と指しているか。 */
const usesReasonAi = computed(() => matchKind.value === "normal" && freeOpponent.value === "cpu" && cpuBrain.value === "reason");
const matchInitialSfen = ref(props.initialSfen);
const learningStartType = ref<LearningStartType>("standard");
const learningHandicapId = ref("bishop");
const learningHandicapGiver = ref<"cpu" | "player">("cpu");
const learningPlayerStrategy = ref("");
const learningPlayerCastle = ref("");
const learningOpponentStrategy = ref("");
const learningOpponentCastle = ref("");
const learningHintLimit = ref(3);
const learningUndoLimit = ref(3);
const learningStartLabel = ref("");
const attackGuideEnabled = ref(false);
/**
 * 駒の損得の表示(docs/design/material-guide-design.md)。付けると、状態表示に自分から見た駒の損得を出し、駒を取ったマスに数字を浮かべる。
 * 付け外しは端末に覚える(補助は本人が選ぶ。U:4-1)。
 */
const MATERIAL_GUIDE_KEY = "yacobihime:shogi-match:material-guide:v1";
const materialGuideEnabled = ref((() => {
  try {
    return browserStorage()?.getItem(MATERIAL_GUIDE_KEY) === "1";
  } catch {
    return false;
  }
})());
/**
 * 危機感知センサー(docs/design/coach-advice-expansion-design.mdの12章)。相手が指した直後、取られて損をする自分の駒に赤い輪を出し、
 * やこび姫が「銀が角に狙われてるよ！」と言う。付け外しは端末に覚え、決めていなければ初心者向けに自動(学習対局と13級までの相手)。
 */
const DANGER_SENSOR_KEY = "yacobihime:shogi-match:danger-sensor:v1";
const dangerSensorChoice = ref<"on" | "off" | "">((() => {
  try {
    const saved = browserStorage()?.getItem(DANGER_SENSOR_KEY);
    return saved === "on" || saved === "off" ? saved : "";
  } catch {
    return "";
  }
})());
const dangerSensorEnabled = computed(() => (dangerSensorChoice.value
  ? dangerSensorChoice.value === "on"
  : dangerSensorAuto({ learning: matchKind.value === "learning", cpuLevel: cpuStrengthPreset.value.level })));
/** センサーが知らせている駒の升(赤い輪)。次にプレイヤーが指すまで出す。 */
const dangerSquares = ref<string[]>([]);
function toggleDangerSensor() {
  dangerSensorChoice.value = dangerSensorEnabled.value ? "off" : "on";
  if (!dangerSensorEnabled.value) dangerSquares.value = [];
  try {
    browserStorage()?.setItem(DANGER_SENSOR_KEY, dangerSensorChoice.value);
  } catch {
    // 覚えられなくても、この場では使う。
  }
}
function toggleMaterialGuide() {
  materialGuideEnabled.value = !materialGuideEnabled.value;
  try {
    if (materialGuideEnabled.value) browserStorage()?.setItem(MATERIAL_GUIDE_KEY, "1");
    else browserStorage()?.removeItem(MATERIAL_GUIDE_KEY);
  } catch {
    // 覚えられなくても、この場では使う。
  }
}
/**
 * 状態表示の駒の損得の札。取った駒の差と成りの分の差(piece-points.mjsのmaterialBalance)を、自分と相手で比べる。
 * 盤に浮かべる数字を足したものと同じ(歩を1枚取ると＋90、角が成ると＋90)。駒落ちの差は開始局面から数える。
 * 二人で指すときは先手から見る。振り返りでは、見ている局面の損得。
 */
const materialChip = computed(() => {
  if (!materialGuideEnabled.value || !matchStarted.value || pregameOpen.value) return null;
  const local = normalizedMode.value === "local";
  const side = local || humanColor.value !== Color.WHITE ? "black" : "white";
  const totals = materialBalance(currentSfen.value, matchInitialSfen.value);
  const diff = totals[side] - totals[side === "black" ? "white" : "black"];
  const label = materialLabel(diff);
  // 狭いスマホ縦では、前置き(「駒の」)をしまって、番と手数の字が切れないようにする(stable-board-layout-design.mdの12章)。
  const lead = diff === 0 ? "駒の" : "";
  const text = diff === 0 ? "損得 ±0" : `${local ? "先手 " : ""}${label.text}`;
  return { lead, text, tone: label.tone, aria: `${local ? "先手から見た" : "あなたから見た"}${lead}${text}` };
});
// 学習対局で、選んだ駒の動ける方向を矢印で見せるか。駒を選んだときだけ出るので、学習対局では最初からオンにする。
const movementArrowsEnabled = ref(true);

/** 棋譜の手番号が先手の手か。駒落ちでは上手（後手）から指し始める。 */
function isBlackMoveIndex(index: number) {
  const blackFirst = matchInitialSfen.value.trim().split(/\s+/)[1] !== "w";
  return (index % 2 === 0) === blackFirst;
}

function matchHintAllowance() {
  // 研究の対局は、感想戦と同じく閃きを何回でも使える(docs/design/research-mode-design.mdの3-6)。
  if (researchMatch.value) return Number.POSITIVE_INFINITY;
  // 棋力測定では、閃き(最善手を教える)を使えない。使うと、その手の損が測れなくなる。
  if (measureMode.value) return 0;
  const goninHelp = goninGame.value ? tournamentSeasonOf(ryuoGame.value)?.pending?.help : null;
  if (goninHelp) return goninHelp.hints;
  // 棋士の1年の公式戦は、調子と対策の当たりで閃きが増減する(docs/design/pro-year-design.mdの13-3の3)。
  const proYearBonus = matchKind.value === "tournament" && ryuoGame.value?.event === "pro-year" ? Number(proYearState.value?.pending?.hintBonus ?? 0) : 0;
  if (proYearBonus) {
    const base = assistAllowance(Number(tournamentSeasonOf(ryuoGame.value)?.settings?.hintLimit ?? 3));
    return Number.isFinite(base) ? Math.max(0, base + proYearBonus) : base;
  }
  if (matchKind.value === "tournament") return assistAllowance(Number(tournamentSeasonOf(ryuoGame.value)?.settings?.hintLimit ?? 3));
  return matchKind.value === "learning"
    ? assistAllowance(learningHintLimit.value)
    : Math.max(0, Math.trunc(props.hintCount));
}

function matchUndoAllowance() {
  if (researchMatch.value) return Number.POSITIVE_INFINITY;
  // 棋力測定では、待ったを使えない(指し直した手の損は、本当の読みの損ではない)。
  if (measureMode.value) return 0;
  const goninHelp = goninGame.value ? tournamentSeasonOf(ryuoGame.value)?.pending?.help : null;
  if (goninHelp) return goninHelp.undos;
  if (matchKind.value === "tournament") return assistAllowance(Number(tournamentSeasonOf(ryuoGame.value)?.settings?.undoLimit ?? 3));
  return matchKind.value === "learning"
    ? assistAllowance(learningUndoLimit.value)
    : Math.max(0, Math.trunc(props.undoCount));
}

const errorMessage = ref("");
// 深い反応性はそのままに、型だけtsshogiのRecordとして扱う（ref<Record>だとクラスの型が外れ、Recordを受け取る関数へ渡せない）。
const record = ref(createRecord()) as Ref<Record>;
const currentSfen = ref(record.value.position.sfen);
const lastMove = ref("");
const active = ref(false);
/** 人間の指し手の予測(docs/design/cpu-human-model-design.mdの17章)。約15MBあるので、CPUとの対局が始まってから読み込む。 */
const humanPolicy = humanPolicyClient(props.engineBaseUrl);
const matchStarted = ref(false);
const pregameOpen = ref(true);
const homeOpen = ref(props.showHome);
// はじめて遊ぶ人への案内。ホームのある表示で、遊んだ記録が何もない端末だけで出す。
const dexOpen = ref(false);
const yakobiNoteOpen = ref(false);
/** 大会の結果の画面から開いたノート。「大会へ戻る」で、閉じると大会の画面へ戻る(タイトルまで戻さない)。 */
const noteFromTournament = ref(false);
function openYakobiNote() {
  noteFromTournament.value = false;
  yakobiNoteOpen.value = true;
}
/** ノートを開いたときの項目。大会から来たら「大会」で開く(開いたあと、ほかの画面から戻ったときは最後の項目)。 */
const noteInitialTab = ref("");
function openNoteFromTournament() {
  tournamentOpen.value = false;
  noteFromTournament.value = true;
  noteInitialTab.value = "tournament";
  yakobiNoteOpen.value = true;
}
// 項目は開いたときに1回だけ読むので、閉じたら忘れる(図鑑・対局準備から戻ったときは、最後に見た項目で開く)。
watch(yakobiNoteOpen, (open) => {
  if (!open) {
    noteInitialTab.value = "";
    noteInitialAlbum.value = "";
    friendly.bookMember.value = "";
  }
});
function closeYakobiNote() {
  yakobiNoteOpen.value = false;
  if (!noteFromTournament.value) return;
  noteFromTournament.value = false;
  // 結果の画面はまだ「見た」にしていないので、"season"で開くと結果の画面に戻る。
  tournamentStartAt.value = "season";
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
}
const tournamentOpen = ref(false);
const openingDexInitialId = ref("");
// 駒図鑑・手筋図鑑・将棋界図鑑のうち、開いているもの。
const referenceDexKind = ref<"" | "piece" | "tesuji" | "world" | "glossary" | "kifu">("");
/*
 * 来た場所へ戻る(UD:3-2 導線のルール。docs/design/return-path-design.md)。ノートから開いた図鑑・対局準備・棋力テストは、閉じるとノートへ戻る。
 * 図鑑の戦法占いから開いた対局準備は、図鑑へ戻る。先へ進んだら(対局を始めた・大会へ進んだ)忘れる。
 */
const dexFromNote = ref(false);
watch(() => dexOpen.value || Boolean(referenceDexKind.value), (open) => {
  if (open || !dexFromNote.value) return;
  dexFromNote.value = false;
  yakobiNoteOpen.value = true;
});
type PregameReturn = { to: "note" } | { to: "dex"; fromNote: boolean } | null;
const pregameReturn = ref<PregameReturn>(null);
/** 対局準備の左上の戻るボタンの言葉(押すと来た場所へ。docs/design/return-path-design.mdの5章)。 */
const pregameBackLabel = computed(() => "戻る");
/** 対局準備の「←」と戻る操作。開いた元(ノート・図鑑)があればそこへ、なければタイトルへ。 */
function leavePregame() {
  const back = pregameReturn.value;
  pregameReturn.value = null;
  planSheetFromNote = false;
  openHome();
  if (back?.to === "note") yakobiNoteOpen.value = true;
  else if (back?.to === "dex") {
    dexFromNote.value = back.fromNote;
    dexOpen.value = true;
  }
}
/** ノートのコレクションから開いた作戦カード。選ばずに閉じたら、対局準備を通さずにノートへ戻る。 */
let planSheetFromNote = false;
/**
 * 棋力テストを始めた場所(docs/design/first-play-design.mdの13章・docs/design/return-path-design.md)。やめたとき・結果を閉じたときにそこへ戻る。
 * 対局準備の強さのシートからなら、見立てたLvを強さにして戻る。大会の難易度のシートからなら、その大会の入口へ戻る。
 */
type MeasureOrigin = "" | "note" | "pregame" | "ryuo" | "meijin" | "shoreikai" | "kenshukai" | "team" | "pro-year";
const MEASURE_TOURNAMENTS = { ryuo: "竜王戦", meijin: "名人戦", shoreikai: "奨励会", kenshukai: "研修会", team: "団体戦", "pro-year": "棋士の1年" } as const;
const skillTestFrom = ref<MeasureOrigin>("");
const skillTestFromTournament = computed(() => (skillTestFrom.value in MEASURE_TOURNAMENTS ? MEASURE_TOURNAMENTS[skillTestFrom.value as keyof typeof MEASURE_TOURNAMENTS] : ""));
/** 結果の窓の戻るボタンの言葉。 */
const skillTestBackLabel = computed(() => {
  if (skillTestFrom.value === "note") return "ノートへ戻る";
  if (skillTestFrom.value === "pregame") return `対局準備へ（Lv.${skillTestReportLevel.value}にする）`;
  if (skillTestFromTournament.value) return `${skillTestFromTournament.value}へ戻る`;
  return props.showHome ? "ホームへ" : "閉じる";
});
function returnToMeasureOrigin(from: MeasureOrigin | "home") {
  if (from === "note") yakobiNoteOpen.value = true;
  else if (from in MEASURE_TOURNAMENTS) {
    tournamentStartAt.value = from as keyof typeof MEASURE_TOURNAMENTS;
    tournamentFromGame.value = false;
    tournamentOpen.value = true;
  }
}
function closeSkillTest() {
  skillTestOpen.value = false;
  const from = skillTestFrom.value;
  skillTestFrom.value = "";
  returnToMeasureOrigin(from);
}
function closeSkillTestReport() {
  const from = skillTestFrom.value;
  // 対局準備から測ったら、見立てたLvを強さにして戻る(強さのシートで迷った人の答え)。
  if (from === "pregame" && skillTestReport.value) searchNodes.value = skillTestReportLevel.value;
  skillTestReport.value = null;
  skillTestFrom.value = "";
  returnToMeasureOrigin(from);
}
// 図鑑を開いたら、見たことを残す(つぎはこれの「まだ見ていない遊び」に使う)。
watch(dexOpen, (open) => { if (open) noteFeatureSeen("opening-dex"); });
watch(referenceDexKind, (kind) => { if (kind) noteFeatureSeen(kind); });
const referenceDexInitialId = ref("");
/*
 * 図鑑の棚。ホームの「しらべる」と対局中の「図鑑」で同じ並び・同じ絵を使う。
 * 対局中に開いた図鑑は対局の上に重ね、閉じると対局へ戻る。対局のエンジンは借りない(代表局のAI解析は出さない)。
 * 定跡図鑑の戦法占いからは対局を始めない(指している対局が消えるため)。
 */
const DEX_SHELF = [
  { kind: "piece", label: "駒図鑑", desc: "駒の動き" },
  { kind: "tesuji", label: "手筋図鑑", desc: "うまい指し方" },
  { kind: "opening", label: "定跡図鑑", desc: "戦法と囲い" },
  { kind: "world", label: "将棋界図鑑", desc: "棋士とタイトル" },
  { kind: "glossary", label: "用語辞典", desc: "ことばの意味" },
  // 棋譜図鑑(docs/design/kifu-dex-design.md)。名手の対局を1手ずつ並べる。
  { kind: "kifu", label: "棋譜図鑑", desc: "名手の対局" },
] as const;
type DexKind = (typeof DEX_SHELF)[number]["kind"];
const dexShelfOpen = ref(false);
const dexFromMatch = ref(false);
const dexOverMatch = computed(() => dexFromMatch.value && (dexOpen.value || Boolean(referenceDexKind.value)));
const dexBackLabel = computed(() => "戻る");
watch(() => dexOpen.value || Boolean(referenceDexKind.value), (open) => { if (!open) dexFromMatch.value = false; });
watch(homeOpen, (open) => { if (open) dexShelfOpen.value = false; });
function openDex(kind: DexKind) {
  openDexFromTutorial({ kind });
}
/** 対局中の「図鑑」。棚のシートから選び、閉じると対局へ戻る。 */
function openDexShelf() {
  closeSettings();
  closeAssistTools();
  dexShelfOpen.value = true;
  void nextTick(() => {
    (gameRoot.value?.querySelector("[data-dex-shelf] button") as HTMLElement | null)?.focus();
  });
}
function openDexFromShelf(kind: DexKind) {
  dexShelfOpen.value = false;
  dexFromMatch.value = true;
  openDex(kind);
}
/** ホームの「しらべる」の図鑑のタイル。棚を挟まずにその図鑑を開き、閉じるとしらべるのタブへ戻る(docs/design/home-roadmap-design.mdの7章)。 */
function openDexFromHome(kind: DexKind) {
  dexFromMatch.value = false;
  openDex(kind);
}
// やこび姫の将棋教室を開いているか。
const tutorialOpen = ref(false);
const tutorialView = ref<InstanceType<typeof ShogiTutorialComponent> | null>(null);
const referenceDexView = ref<InstanceType<typeof ShogiReferenceDexComponent> | null>(null);
// やこび姫の将棋問題集を開いているか。
const problemSetOpen = ref(false);
const problemSetView = ref<InstanceType<typeof ShogiProblemSetComponent> | null>(null);
// 脳トレ道場(docs/design/brain-training-design.md)を開いているか。
const brainTrainingOpen = ref(false);
// ---- 物語(docs/design/story-mode-design.md)。ホームの「物語」から開くストーリー選択。
const storyOpen = ref(false);
const storyView = ref<{ goBack: () => boolean } | null>(null);
/** 開いたときに選んでおく話(お知らせの「物語の新しい話」から)。空なら、前に見たところから。 */
const storyStart = ref("");
function openStory(episodeId = "") {
  storyStart.value = episodeId;
  storyOpen.value = true;
}
// ---- 師匠の1年(docs/design/disciple-mode-design.md)。ホームの「師匠の1年」から開く。
const discipleOpen = ref(false);
const discipleView = ref<{ goBack: () => boolean } | null>(null);
function openDisciple() {
  discipleOpen.value = true;
}
/**
 * 団体戦で見たノベルの場面を、物語のサブの話として開く(docs/design/story-mode-design.mdの3章の7)。
 * 物語の処理は押したときに読み込む(最初に読むJSに入れない)。読めなくても、物語の画面を開いたときに拾い直す。
 */
function unlockStorySceneLater(sceneId: string) {
  import("../../core/story/story-mode.mjs")
    .then(({ loadStoryProgress, saveStoryProgress, unlockStoryScene }) => {
      const storage = browserStorage();
      saveStoryProgress(storage, unlockStoryScene(loadStoryProgress(storage), sceneId));
    })
    .catch(() => {
      // 次に物語の画面を開いたときに、読んだ印と団体戦の記録から拾い直す。
    });
}
const brainTrainingView = ref<InstanceType<typeof ShogiBrainTrainingComponent> | null>(null);
// ---- 研究モード(docs/design/research-mode-design.md)。ホームの「研究」・検討の「研究で開く」・研究の対局から戻ったときに開く。
const researchOpen = ref(false);
// 開くたびに作り直す(開く研究・戻す手順を、開いたときの値で決めるため)。
const researchKey = ref(0);
const researchView = ref<{ goBack: () => boolean } | null>(null);
const researchOpenRequest = ref<{ sfen: string; moves: string[]; ply: number; name?: string } | null>(null);
const researchMatchReturn = ref<{ researchId: string; path: number[]; moves: string[] } | null>(null);
// 研究の対局(3-6)。閃き・待ったは∞、記録には数えない。終わったら指した手を分岐に入れて研究へ戻る。
const researchMatch = ref<{ researchId: string; path: number[]; startSfen: string } | null>(null);
let researchStrengthBefore: number | null = null;
function openResearch(request: { sfen: string; moves: string[]; ply: number; name?: string } | null = null) {
  researchOpenRequest.value = request;
  researchMatchReturn.value = null;
  researchKey.value += 1;
  researchOpen.value = true;
}
function closeResearch() {
  researchOpen.value = false;
  researchOpenRequest.value = null;
  researchMatchReturn.value = null;
}
/** 研究の検討に、対局用のエンジンを貸す(図鑑の解析と同じく、助言の探索が終わるのを待ってから)。 */
async function acquireResearchEngine() {
  await initializeEngine({ force: true });
  if (!engine || !engineReady.value) throw new Error("将棋AIを起動できませんでした。");
  await Promise.all([dedicatedCoachQueue.catch(() => undefined), reviewCoachQueue.catch(() => undefined)]);
  return engine;
}
/** 対局後の検討から、この対局の棋譜を研究で開く(いま見ている手から)。 */
function openResearchFromReview() {
  const moves = [...reviewNavigation.value.line];
  const ply = reviewNavigation.value.cursor;
  const sfen = matchInitialSfen.value;
  stopGuidedReview();
  openPregame();
  if (props.showHome) openHome();
  openResearch({ sfen, moves, ply });
}
/** この局面から対局(3-6)。局面から始める対局にし、閃き・待ったを∞にする。 */
function startResearchMatch(request: { sfen: string; playerColor: "black" | "white"; strength: number; researchId: string; path: number[] }) {
  researchOpen.value = false;
  yakobiNoteOpen.value = false;
  stopGuidedReview();
  openPregame();
  researchStrengthBefore = searchNodes.value;
  researchMatch.value = { researchId: request.researchId, path: [...request.path], startSfen: request.sfen };
  matchKind.value = "normal";
  searchNodes.value = request.strength;
  homeOpen.value = false;
  void initializeEngine();
  startPositionMatch(request.sfen, request.playerColor, "研究の局面");
  guideText.value = coachLevel.value === "off" ? "" : "研究の局面からスタート！ 閃きも待ったも何回でも使えるよ！";
}
/** 研究の対局から研究へ戻る。指した手は、始めた局面からの分岐として研究の棋譜に入る。 */
function returnToResearch() {
  const match = researchMatch.value;
  if (!match) return;
  const moves = [...moveHistory];
  stopGuidedReview();
  openPregame();
  if (props.showHome) openHome();
  researchOpenRequest.value = null;
  researchMatchReturn.value = { researchId: match.researchId, path: match.path, moves };
  researchKey.value += 1;
  researchOpen.value = true;
}
function openBrainTraining() {
  noteFeatureSeen("brain");
  brainTrainingOpen.value = true;
}
// 教室のレッスンから始めた対局。終局後は教室へ戻り、reportで★を付ける。
type TutorialMatchReport = { lessonId: string; outcome: "win" | "lose" | "draw"; reason: string; assistsUsed: number };
const tutorialMatch = ref<{ lessonId: string; playerColor: "black" | "white"; report: TutorialMatchReport | null } | null>(null);
const tutorialReport = ref<TutorialMatchReport | null>(null);
const thinking = ref(false);
const engineReady = ref(false);
const engineUnavailable = ref(false);
const result = ref<MatchResult | null>(null);
const resultDialogOpen = ref(false);
// 通常対局(平手・対CPU)の結果で更新するプレイヤーのレーティング。
const ratingState = ref(loadRatingState(browserStorage()));
/** 段級位の作り直しの知らせ。ホームで、はじめての案内が出ていないときに1回だけ出す。 */
const ladderNoticeOpen = computed(() => props.showHome && homeOpen.value && Boolean(ratingState.value.ladderNotice));
function dismissLadderNoticeDialog() {
  ratingState.value = dismissLadderNotice(ratingState.value);
  saveRatingState(browserStorage(), ratingState.value);
}
/** 自由対局の中身の記録(core/skill/play-insight.mjs)。見立ての内容の強さと、弱点の練習に使う。 */
const playInsight = ref(loadPlayInsight(browserStorage()));
/**
 * 棋力カルテ(core/skill/skill-profile.mjs。docs/design/skill-assessment-design.mdの6章)。棋力テストの結果と札・申告の幅を持ち、
 * CPUとの勝ち負け(レーティングの履歴)・対局の場面採点(playInsightの要約)と合わせて、棋力と幅を見立てる。
 */
const skillProfile = ref(loadSkillProfile(browserStorage()));
const skillProfileEstimate = computed(() => estimateProfile({
  history: ratingState.value.history,
  profile: skillProfile.value,
  content: contentFromInsight(playInsight.value.games),
}));
/**
 * 棋力カルテの見立てで、レーティングと幅を置き換える(材料が十分あるときだけ。始めたばかりの人は今までどおりEloで動く)。
 * mark: 'game'は直前の対局の記録の値をそろえる、'test'は棋力テストの記録を足す、'quiet'は記録を変えない。
 */
function applySkillProfileToRating({ mark = "quiet" }: { mark?: "game" | "test" | "quiet" } = {}) {
  const estimate = skillProfileEstimate.value;
  if (!estimate.enough) return null;
  const state = ratingState.value;
  const deviation = Math.round(estimate.spread * 60);
  let history = state.history;
  if (mark === "game" && history.length) history = [...history.slice(0, -1), { ...history[history.length - 1], rating: estimate.rating }];
  if (mark === "test") history = [...history, { at: Date.now(), rating: estimate.rating, opponentLevel: null, outcome: "measure" }].slice(-30);
  ratingState.value = { ...state, rating: estimate.rating, deviation: deviation > 100 ? deviation : null, history };
  saveRatingState(browserStorage(), ratingState.value);
  return estimate;
}
/** 対局の場面採点が増えたら(裏の解析が終わったら)、カルテの見立てを入れ直す。 */
function onPlayInsightUpdated(insight: ReturnType<typeof loadPlayInsight>) {
  playInsight.value = insight;
  applySkillProfileToRating();
}
/** 復習の期日が来た問題と、「あなたの対局から」の問題のID。「つぎはこれ」の練習に使う。タイトル画面を開くたびに読み直す。 */
const homeReviewDueId = ref<string | null>(null);
const homeReviewProblemIds = ref<Set<string>>(new Set());
// プレイヤーのプロフィール(大会で得た称号と成績)。
const profileState = ref(loadProfile(browserStorage()));
// 大会の設定と、進行中の大会。
// 竜王戦(大会)。キャリア(いま何組か、竜王の期数)と、進行中の期は、1局ごとに端末へ保存する。
/** 大会の対局。eventは大会(竜王戦・名人戦・奨励会・研修会)。省くと竜王戦。 */
type TournamentEvent = "ryuo" | "meijin" | "shoreikai" | "kenshukai" | "team" | "pro-year" | "today" | "pair" | "weekly" | "gonin" | "friendly";

/** 保存や対局から読んだ大会の名前を確かめる(知らない名前は竜王戦)。 */
const tournamentEventOf = (value: unknown): TournamentEvent => (TOURNAMENT_EVENTS.includes(value as TournamentEvent) ? value as TournamentEvent : "ryuo");
type EventMilestone = import("../../core/events/parts/shared.mjs").EventMilestone;
type MatchStage = NonNullable<ReturnType<typeof describeMatchStage>>;
type RyuoGame = {
  opponentId: string;
  label: string;
  outcome?: "win" | "loss";
  replay?: boolean;
  event?: TournamentEvent;
  /** 対局を始めたときの舞台(docs/design/match-stage-design.md)。終局後に期が次の局へ進んでも、この局の札のまま。 */
  stage?: MatchStage | null;
  /** タイトル戦(二日制)の記録。勝率・考えた時間・勝負メシ・封じ手(docs/design/title-match-day-design.md)。 */
  day?: ReturnType<typeof emptyDay>;
  /** 公式戦でない対局(棋士の1年の研究会・将棋まつりの指導対局。docs/design/pro-year-design.mdの10章)。観戦記は書かない。 */
  practice?: boolean;
  /** ペア将棋の組と連携(docs/design/pair-shogi-design.md)。 */
  pair?: PairGame;
};
const ryuoCareer = ref(loadCareer(browserStorage()));
/** 竜王戦に出る架空の棋士の名簿。期をまたいで残り、期が終わるたびに更新する。最初の期に作る。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ryuoRoster = shallowRef<any>(loadRoster(browserStorage()));
/** 羽音との因縁(どちらが先に上の組・クラス・竜王へ。案C)。 */
const hananeRivalry = shallowRef(loadRivalry(browserStorage()));
/** 推しの棋士(やこびノートの棋士名鑑で選ぶ)。大会の画面を開くたびに読み直す。 */
const ryuoOshi = ref<{ id: string; name: string } | null>(null);
watch(tournamentOpen, (open) => {
  if (!open) return;
  debutPendingDisciples();
  const id = loadOshi(browserStorage());
  const name = id ? (ryuoSeason.value?.players?.[id]?.name ?? ryuoRoster.value?.players?.[id]?.name ?? "") : "";
  ryuoOshi.value = id && name ? { id, name } : null;
}, { immediate: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
// 前の版で始めた期の棋士には、名簿の能力の配分と使用率を写す(能力は、その期の対局から効く)。
const ryuoSeason = ref<any>(withRosterAbilities(loadSeason(browserStorage()), ryuoRoster.value));
/** いま指している大会の対局。保存した対局と一緒に、リロードしても復元する。 */
const ryuoGame = ref<RyuoGame | null>(null);
/** いま指しているペア将棋の組(ペア将棋でなければnull)。 */
const pairGame = computed(() => (ryuoGame.value?.event === "pair" ? ryuoGame.value.pair ?? null : null));
/** ペア将棋(docs/design/pair-shogi-design.md)。相棒と1手ずつ交代で指す。渡す関数は、呼ばれたときに初めて下の状態を読む。 */
const pairMatch = usePairMatch({
  storage: browserStorage,
  roster: () => {
    ensureRyuoRoster();
    return ryuoRoster.value;
  },
  difficulty: () => tournamentEntryDifficulty.value,
  world: (difficulty) => commitTournamentWorld(difficulty),
  userLevel: () => ratingLevel(ratingState.value.rating),
  userName: () => playerName.value || "あなた",
  bond: (id) => bondLevel(partnerBond(id)),
  call: () => momokaCallName(playerProfile.value),
  face: pairFace,
  game: () => pairGame.value,
  update: (change) => {
    if (ryuoGame.value?.pair) ryuoGame.value = { ...ryuoGame.value, pair: { ...ryuoGame.value.pair, ...change } };
  },
  live: () => active.value && !reviewMode.value && !result.value,
  ply: () => moveCount.value,
  color: () => playerColorKey.value,
  moveText: (ply) => record.value.moves[ply]?.displayText ?? "",
});
/** 相棒の一言。相談なしの遊びなので、手の理由だけを話す。助言が「なし」なら話さない。 */
function sayPairLine(key: string, text: string) {
  const id = pairGame.value?.partner;
  if (!id || !text || coachLevel.value === "off") return;
  showCoachAdvice({ key, text, speaker: id === DEFAULT_PARTNER ? undefined : id });
}
const greetPair = () => sayPairLine("partner-pair-start", pairMatch.say("start"));
/** 大会の対局での、CPUの手ごとの選び方と、働いていた特徴(対局後に、特徴が出た場面を示すため)。 */
let ryuoCpuMoves: { ply: number; kind: string; traits: string[] }[] = [];
const ryuoView = computed(() => (ryuoSeason.value ? describeSeason(ryuoSeason.value) : null));
const ryuoOpponent = computed(() => (ryuoGame.value ? tournamentSeasonOf(ryuoGame.value)?.players?.[ryuoGame.value.opponentId] ?? null : null));
/*
 * 大会の相手を生きて見せる・ほかの対局の速報(docs/design/tournament-match-presence-design.mdの2章と4章)。
 * 顔の表情は、助言の読みのプレイヤーから見た評価値で決める(助言が「なし」なら、ふつうの顔のまま)。
 */
const PRESENCE_LINE_MS = { speech: 2500, trait: 3500, news: 6000, room: 4000 } as const;
const presenceScore = ref<EngineEvaluation | null>(null);
// 将棋AI(論理)の心の声(43章。下のnoteReasonThought)。resetPresenceより前に置く(対局を戻すときに先に呼ばれるため)。
const REASON_THOUGHT_MIN_BOARD_PX = 660;
const reasonThought = ref<{ id: number; lines: string[]; text: string; ply: number } | null>(null);
let reasonExpects = "";
const presenceLine = ref<{ id: number; kind: "speech" | "trait" | "news" | "room"; tone: string; text: string } | null>(null);
/**
 * 団体戦の仲間の速報の札(docs/design/team-battle-design.mdの19章の2)。盤の上の端に重ねて6秒出す(盤の大きさを変えない)。
 * 押すと、その席の仲間の盤を開く。teamMarksは、知らせた席の○●(「仲間」のボタンに出す)。
 */
type TeamNewsCard = {
  id: number; seat: number; seatName: string; who: string; name: string; won: boolean; tally: string;
  marks: { seat: number; state: string }[]; line: string; face: string; sprite: boolean;
};
const teamNewsCard = ref<TeamNewsCard | null>(null);
const teamMarks = ref<{ seat: number; state: string }[]>([]);
const TEAM_NEWS_MS = 6000;
let teamNewsTimer: ReturnType<typeof setTimeout> | undefined;
/** 中継(勝率バーと控室の一言)を出すか。設定のメニューで切り替え、端末に覚える。 */
const BROADCAST_KEY = "yacobihime:shogi-match:broadcast:v1";
function loadBroadcastEnabled() {
  try {
    return browserStorage()?.getItem(BROADCAST_KEY) !== "off";
  } catch {
    return true;
  }
}
const broadcastEnabled = ref(loadBroadcastEnabled());
function toggleBroadcast() {
  broadcastEnabled.value = !broadcastEnabled.value;
  try {
    browserStorage()?.setItem(BROADCAST_KEY, broadcastEnabled.value ? "on" : "off");
  } catch {
    // 保存できない環境では、この画面のあいだだけ切り替える。
  }
}
/** 名人戦の空の段(手数で暮れる)。 */
const matchSky = computed(() => skyPhase(moveCount.value));
/** 勝って終局したときの判子。期の結果を記録したときの節目から決める。 */
const FINISH_STAMP_MS = 1200;
const FINISH_STAMP_SOUND_AT = 300;
/** この終局で流した決め手の演出の長さ(判子を出す長さを、これより短くしない。docs/design/jantama-reference-design.mdの10章)。 */
let finishFxMs = 0;
const finishStampShown = ref<null | { id: number; seal: string; title: string; size: string; confetti: boolean }>(null);
/**
 * 大会で詰ませて勝ったときの寄せ(docs/design/mate-finish-design.md)。何手詰めか、寄せの最初の手数、重さ、言葉、自己最長か。
 * 判子の下と結果の窓に出し、観戦記と自分の対局の中継にも残す。
 */
type FinishMate = { plies: number; from: number; tier: string; label: string; text: string; best: boolean };
const finishMate = ref<FinishMate | null>(null);
let finishMilestone: EventMilestone | null = null;
let finishCrowned = false;
let roomSaid: string[] = [];
let roomWinRate: number | null = null;
let presenceTimer: ReturnType<typeof setTimeout> | undefined;
let opponentSaid: string[] = [];
let traitCardsShown: string[] = [];
let matchNews: ReturnType<typeof roundNews> = [];
let matchNewsShown = 0;
const tournamentOpponent = computed(() => (matchStage.value && !reviewMode.value ? ryuoOpponent.value : null));
/** 対局中のスカウター(docs/design/power-scouter-design.mdの4章)。対局が終わったら押せない。 */
const matchScouter = ref<{ goBack: () => boolean; openScouter: () => void; isOpen: boolean } | null>(null);
const matchScouterReady = computed(() => !result.value && !pairGame.value && Number.isFinite(tournamentOpponent.value?.level));
const opponentFace = computed(() => {
  const opponent = tournamentOpponent.value;
  if (!opponent?.name) return null;
  const attack = opponent.character?.attack ?? 0;
  const mood = opponentMood(presenceScore.value);
  return {
    name: opponent.name,
    char: opponent.name.slice(0, 1),
    tone: attack >= 0.25 ? "attack" : attack <= -0.25 ? "defense" : "balance",
    sprite: opponent.story === HANANE ? `${props.assetBaseUrl}/characters/${HANANE_SPRITE.file}?v=${HANANE_SPRITE.version}` : "",
    mood,
    moodLabel: mood === "confident" ? "余裕の表情" : mood === "troubled" ? "苦しい表情" : "落ち着いた表情",
  };
});
/** 対局の相手が羽音なら、その名前(開幕の札に立ち絵の胸から上を出す)。 */
const rivalName = computed(() => (tournamentOpponent.value?.story === HANANE ? tournamentOpponent.value.name : ""));
const broadcastShown = computed(() => Boolean(tournamentOpponent.value) && !pairGame.value && coachLevel.value !== "off" && broadcastEnabled.value);
const broadcastRate = computed(() => playerWinRate(presenceScore.value));
/** 先手の勝率(バーの青い部分)。まだ読んでいないときは半分。 */
const broadcastBlackShare = computed(() => {
  const rate = broadcastRate.value;
  if (rate === null) return 0.5;
  return humanColor.value === Color.WHITE ? 1 - rate : rate;
});
function showPresence(kind: "speech" | "trait" | "news" | "room", text: string, tone = "") {
  if (!text || pairGame.value) return;
  // 特殊能力の札は、相手の一言や速報で上書きしない(出ているあいだは待つ)。
  if (presenceLine.value?.kind === "trait" && kind !== "trait") return;
  // 礼やひとことへの返事が出ているあいだは、返事のあとに出す(docs/design/greeting-design.mdの4-1)。
  if (greeting.hold(() => showPresence(kind, text, tone))) return;
  clearTimeout(presenceTimer);
  presenceLine.value = { id: Date.now(), kind, tone, text };
  presenceTimer = setTimeout(() => { presenceLine.value = null; }, PRESENCE_LINE_MS[kind]);
}
function sayOpponent(moment: "start" | "ahead" | "behind" | "win" | "loss") {
  const opponent = tournamentOpponent.value;
  if (!opponent) return;
  showPresence("speech", `${opponent.name}「${opponentLine(moment, opponent)}」`);
}
function resetPresence() {
  reasonThought.value = null;
  reasonExpects = "";
  clearTimeout(presenceTimer);
  presenceLine.value = null;
  clearTimeout(teamNewsTimer);
  teamNewsCard.value = null;
  teamMarks.value = [];
  presenceScore.value = null;
  opponentSaid = [];
  traitCardsShown = [];
  matchNews = [];
  matchNewsShown = 0;
  roomSaid = [];
  roomWinRate = null;
  finishStampShown.value = null;
  finishMate.value = null;
  finishMilestone = null;
  finishCrowned = false;
}
/**
 * 大会の対局の、各手の考えた時間(秒)。両者の手を数える(自分の対局の中継で、考慮時間として見せる。docs/design/mate-finish-design.md)。
 * 待ったで戻したら、戻した手数より後を消す。
 */
let moveSeconds: number[] = [];
let lastMoveAt = 0;
watch(() => record.value.current.ply, (ply, previous) => {
  if (matchKind.value !== "tournament" || reviewMode.value) return;
  const now = Date.now();
  if (ply < moveSeconds.length) moveSeconds = moveSeconds.slice(0, ply);
  if (previous !== undefined && ply === previous + 1 && lastMoveAt) moveSeconds[ply - 1] = Math.round((now - lastMoveAt) / 1000);
  lastMoveAt = now;
});
/** 終局の「中継で振り返る」で開く、いまの対局の中継の鍵。 */
const lastMyRelayKey = ref("");
/** 大会の対局の棋譜を、あとで中継で振り返れるように残す(my-games:v1)。期を記録する前に呼ぶ。鍵を返す。 */
function saveOwnGame(matchResult: MatchResult) {
  const game = ryuoGame.value;
  // 1手も指さずに終わった対局は、見せる手がないので残さない(「中継で振り返る」も出さない)。
  if (!game || matchInitialSfen.value !== STANDARD_SFEN || !matchResult.winner || !moveHistory.length) return "";
  const stage = matchStage.value;
  const season = tournamentSeasonOf(game);
  const userColor = humanColor.value === Color.BLACK ? "black" : "white";
  const moves = [...moveHistory];
  const times = moves.map((_, index) => moveSeconds[index] ?? 0);
  // 詰ませた最後の手は、記録の前に終局したので、ここで数える。
  if (lastMoveAt && !moveSeconds[moves.length - 1]) times[moves.length - 1] = Math.round((Date.now() - lastMoveAt) / 1000);
  const record = myGameRecord({
    at: Date.now(), event: game.event ?? "ryuo", eventText: stage?.eventText ?? "", label: stage?.shortLabel ?? stage?.label ?? game.label ?? "",
    venue: stage?.venue ?? "", weight: stage?.weight ?? "plain", userColor,
    user: { name: playerDisplayName(playerName.value), dan: season?.players?.[USER_ID]?.dan ?? "", rating: ratingState.value.rating },
    opponent: ryuoOpponent.value ? { ...ryuoOpponent.value, id: game.opponentId } : { id: game.opponentId, name: "相手" },
    winner: matchResult.winner === Color.BLACK ? "black" : "white", reason: matchResult.reason === "checkmate" ? "mate" : "resign",
    moves, times, mate: finishMate.value ? { plies: finishMate.value.plies, from: finishMate.value.from } : null,
    rare: highlights.named(),
  });
  saveMyGame(browserStorage(), record);
  lastOwnGame = record;
  return myRelayKey(record);
}
/*
 * ふつうの期の、対局後の回戦の中継ボード(docs/design/tournament-relay-design.mdの35章)。自分の対局を記録する前の期(before)と勝ち負け、
 * 自分の対局の中継の項目、対局中に速報で伝えた対局([勝者, 敗者])を控え、大会の画面に戻ったときにボードで見る。
 * 見終えたら(途中で戻っても)、終わった本局の結果で回戦を決め直す(replayUserRound)。ボードのあいだ、大会の画面には記録する前の期を見せる
 * (次の相手が決まるのは回戦が終わってから)。
 */
type PlayedBoard = { event: "ryuo" | "meijin"; before: any; outcome: "win" | "loss"; user: any | null; settled: string[][] };
let lastOwnGame: ReturnType<typeof myGameRecord> | null = null;
let pendingPlayed: PlayedBoard | null = null;
const playedBoard = shallowRef<PlayedBoard | null>(null);
const playedRyuoView = computed(() => (playedBoard.value?.event === "ryuo" ? describeSeason(playedBoard.value.before) : null));
const playedMeijinView = computed(() => (playedBoard.value?.event === "meijin" ? describeMeijinSeason(playedBoard.value.before) : null));
// 大会の画面を閉じたら、ボードは終わり(見終えずに閉じたときの結果は、大会の画面が渡す)。
watch(tournamentOpen, (open) => {
  if (!open) playedBoard.value = null;
});
function notePlayedRound(event: "ryuo" | "meijin", before: any, outcome: "win" | "loss") {
  const user = lastOwnGame && lastMyRelayKey.value === myRelayKey(lastOwnGame) ? myRelaySpec(lastOwnGame) : null;
  const settled = matchNews.slice(0, matchNewsShown).map((item) => [...item.pair]);
  pendingPlayed = { event, before: JSON.parse(JSON.stringify(before)), outcome, user: user ? { ...user, relayKey: user.key } : null, settled };
}
/** 回戦の中継ボードを見終えた(途中で戻ったときも)。終わった本局の結果で、回戦を決め直して保存する。 */
function applyPlayedRound(results: any[]) {
  const board = playedBoard.value;
  playedBoard.value = null;
  if (!board || !results.length) return;
  if (board.event === "ryuo") {
    const current = rawRyuoSeason();
    const next = replayUserRound(current, board.before, board.outcome, results);
    if (next === current) return;
    ryuoSeason.value = next;
    saveSeason(browserStorage(), next);
    return;
  }
  const current = JSON.parse(JSON.stringify(meijinSeason.value));
  const next = replayMeijinUserRound(current, board.before, board.outcome, results);
  if (next === current) return;
  meijinSeason.value = next;
  saveMeijinSeason(browserStorage(), next);
}
/** 終局の「中継で振り返る」。大会の画面に戻り、この対局の中継を開く。 */
function watchOwnRelay() {
  const key = lastMyRelayKey.value;
  if (!key) return;
  // 自分の対局の中継を見るので、同じ回戦の中継ボードは開かない(回戦は、先に決まった結果のまま)。
  pendingPlayed = null;
  tournamentRelayKey.value = key;
  // 名鑑や今週のお祭りのシートへ戻る対局は、それが中継の手前に重なるので、開かずに中継だけを見せる。
  leaveFinishedMatch({ toHome: friendlyGame.value || weeklyGame.value });
  if (!tournamentOpen.value) {
    tournamentStartAt.value = "select";
    tournamentFromGame.value = false;
    tournamentOpen.value = true;
  }
}
/**
 * 詰ませて勝った大会の対局の、最後の寄せを数えて記録する(寄せの記録 mate-finish:v1)。
 * 期を記録する前(相手と回戦の名前が次の局に変わる前)に呼ぶ。
 */
function noteMateFinish(): FinishMate | null {
  const mate = finishingMate([...moveHistory], { initialSfen: matchInitialSfen.value });
  if (!mate) return null;
  const stage = matchStage.value;
  const store = browserStorage();
  const { records, isBest } = addMateRecord(loadMateRecords(store), {
    plies: mate.plies, at: Date.now(), event: ryuoGame.value?.event ?? "ryuo",
    eventText: stage?.eventText ?? "", label: stage?.shortLabel ?? stage?.label ?? ryuoGame.value?.label ?? "",
    opponent: ryuoOpponent.value?.name ?? "",
  });
  saveMateRecords(store, records);
  return { plies: mate.plies, from: mate.from, tier: mateTier(mate.plies), label: mateLabel(mate.plies), text: mateFinishText(mate.plies), best: isBest };
}
/** 大会の終局。勝ちは判子を押して1.2秒で結果の窓へ、負けは感想戦を勧める(判子は押さない)。 */
function showFinishStamp(win: boolean, { event, weight }: { event: string; weight: string }) {
  const upset = rankTag(cpuStrengthLevel(), ratingLevel(ratingState.value.rating)) === "格上";
  const stamp = finishStamp({ win, milestone: finishMilestone, event, crowned: finishCrowned, weight, upset, mateTier: win ? finishMate.value?.tier ?? null : null });
  if (!stamp) {
    if (coachLevel.value !== "off") showCoachAdvice({ key: "tournament-loss-review", text: "悔しいね…！ 感想戦で分かれ目を一緒に見よう！" });
    return;
  }
  finishStampShown.value = { id: Date.now(), ...stamp };
  clearTimeout(resultRevealTimer);
  resultRevealTimer = setTimeout(revealResult, Math.max(FINISH_STAMP_MS, finishFxMs));
  setTimeout(() => {
    if (!finishStampShown.value) return;
    // 棋士の1年は、判子の音の代わりに重さに合わせたお祝いの音(師匠の1年の昇級の「きらり」と同じ作り。pro-year-designの40章)。
    if (event === "pro-year") celebrationAudio.play(celebrationPlan(finishStampTier(stamp) ?? ""));
    else moveSounds.play("stamp");
  }, FINISH_STAMP_SOUND_AT);
}
/** 大会の1局を始めたとき(リロードで戻ったときは、あいさつしない)。 */
function startPresence({ greet = true }: { greet?: boolean } = {}) {
  resetPresence();
  const game = ryuoGame.value;
  if (!game) return;
  const event = tournamentEventOf(game.event);
  // ペア将棋は、相手の一言・速報の行の代わりに手番の帯を出す。
  if (event === "pair") return;
  matchNews = roundNews({
    event,
    season: tournamentSeasonOf(game),
    oshiId: ryuoOshi.value?.id ?? null,
  });
  if (greet) sayOpponent("start");
  // 大一番とタイトル戦は、控室が「注目の一局」と始める(相手のあいさつのあとに出す)。
  const opening = broadcastShown.value ? roomComment({ ply: 0, winRate: null, weight: matchStage.value?.weight ?? "plain" }) : null;
  if (opening) {
    roomSaid = [opening.key];
    setTimeout(() => {
      if (tournamentOpponent.value) showPresence("room", opening.text);
    }, PRESENCE_LINE_MS.speech);
  }
}
/** 助言の読みの評価値が出たら、勝率の線に残す。大会では相手の表情も変え、形勢が傾いた最初に相手が一言いう。 */
function notePresenceScore(score?: EngineEvaluation | null) {
  climax.read(moveHistory.length, score);
  if (!tournamentOpponent.value) return;
  // 読み切り中は、形勢の表示も相手の一言も止める(答えを見せない)。観戦記の形勢の線だけは残す。
  if (!readOut.quiet.value) presenceScore.value = score ?? null;
  noteTitleDayRate(score ?? null);
  if (readOut.quiet.value) return;
  const moment = midgameMoment(score ?? null, opponentSaid);
  if (moment) {
    opponentSaid = [...opponentSaid, moment];
    sayOpponent(moment);
    return;
  }
  noteRoomComment();
}
/** 控室の一言。前に控室が見たときから勝率が10%動いた・中盤や終盤に入った、などを1回ずつ。 */
function noteRoomComment() {
  if (!broadcastShown.value) return;
  const winRate = broadcastRate.value;
  const comment = roomComment({
    ply: moveHistory.length,
    winRate,
    previousWinRate: roomWinRate,
    inCheck: isSideToMoveInCheck(currentSfen.value),
    lastMoveText: record.value.current.displayText ?? "",
    lastMoverIsPlayer: record.value.position.color !== humanColor.value,
    said: roomSaid,
    weight: matchStage.value?.weight ?? "plain",
  });
  roomWinRate = winRate;
  if (!comment) return;
  roomSaid = [...roomSaid, comment.key];
  showPresence("room", comment.text);
}
/** CPUの1手で特殊能力が出たら、札を出す。苦手が出たときは、やこび姫が添える。 */
function notePresenceCpuMove(move: { ply: number; kind: string; traits: string[] }) {
  const opponent = tournamentOpponent.value;
  if (!opponent) return;
  const card = traitCard(move, { character: opponent.character ?? null, name: opponent.name, shown: traitCardsShown });
  if (!card) return;
  traitCardsShown = [...traitCardsShown, card.id];
  showPresence("trait", card.text, card.tier);
  if (card.coach && coachLevel.value !== "off") showCoachAdvice({ key: `opponent-weakness-${card.id}`, text: card.coach });
}
/** プレイヤーの手番が来たら、20手ごとにほかの対局の速報を1件出す。団体戦の仲間の局は、決めておいた手数で速報の札にする。 */
function tickPresenceNews() {
  if (!tournamentOpponent.value) return;
  const item = newsDue(matchNews, moveHistory.length, matchNewsShown);
  if (!item) return;
  matchNewsShown += 1;
  if (ryuoGame.value?.event === "team" && Number.isFinite((item as { seat?: number }).seat)) {
    showTeamNews(item);
    return;
  }
  showPresence("news", item.text, item.tone);
}
/** 団体戦の仲間の速報の札を出す(顔・席と勝ち負け・3つの席の○●・チームの星・仲間の一言)。音は名札の「カタン」。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function showTeamNews(item: any) {
  const player = teamCareer.value.current?.players?.[item.who];
  const line = peekThought(peekVoice({ ...player, id: item.who }), item.won ? "win" : "loss", { ply: moveHistory.length, playerName: playerDisplayName(playerName.value), momokaCall: momokaCallName(playerProfile.value) });
  const face = item.who === "hanane" ? `${props.assetBaseUrl}/characters/hanane-mini.webp?v=1`
    : item.who === "momoka" ? `${props.assetBaseUrl}/characters/sakurano-momoka-320.webp?v=${COACH_EXPRESSION_ASSET_VERSION}` : "";
  teamNewsCard.value = {
    id: Date.now(), seat: item.seat, seatName: item.seatName, who: item.who, name: item.name, won: item.won, tally: item.tally,
    marks: item.marks, line, face, sprite: item.who === "hanane",
  };
  teamMarks.value = item.marks;
  clearTimeout(teamNewsTimer);
  teamNewsTimer = setTimeout(() => { teamNewsCard.value = null; }, TEAM_NEWS_MS);
  moveSounds.play("nameplate");
}
const TEAM_SEAT_NAMES = ["主将", "副将", "三将"];
/** 「仲間」のボタンの○●(知らせた席だけ、席の順)。 */
const teamPeekMarks = computed(() => teamMarks.value.filter((mark) => mark.state === "win" || mark.state === "loss")
  .map((mark) => (mark.state === "win" ? "○" : "●")).join(""));
const teamPeekLabel = computed(() => {
  const told = teamMarks.value.filter((mark) => mark.state === "win" || mark.state === "loss")
    .map((mark) => `${TEAM_SEAT_NAMES[mark.seat]} ${mark.state === "win" ? "勝ち" : "負け"}`);
  return told.length ? `仲間の盤（${told.join("、")}）` : "仲間の盤";
});
/** 速報の札から、その席の仲間の盤を開く。 */
function openTeamPeekAt(seat: number) {
  teamPeekSeat.value = seat;
  teamNewsCard.value = null;
  void openTeamPeek().then(() => {
    const key = teamPeekBoards.value.find((board) => board.seat === seat)?.spec.key;
    if (key) teamPeekPrefer(key);
  });
}
// 終局したら、相手があいさつする(千日手・持将棋は言わない)。
watch(result, (value) => {
  if (!value || value.winner === null || !tournamentOpponent.value) return;
  sayOpponent(value.winner === humanColor.value ? "loss" : "win");
});
/** いま指している大会の1局の舞台(対局の札・開幕の札・名札の肩書。docs/design/match-stage-design.md)。 */
const matchStage = computed(() => (matchKind.value === "tournament" && matchStarted.value ? ryuoGame.value?.stage ?? null : null));

// ---- 名人戦(順位戦から名人へ。docs/design/meijin-design.md)。竜王戦とは別々の暦で進む。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const meijinCareer = ref<any>(loadMeijinCareer(browserStorage()));
// 順位戦の世界は名簿に1つ(docs/design/player-world-note-design.mdの2章)。前の保存(名人戦のキャリアのleague)は、ここで名簿へ移す。
{
  const migrated = ensureJunniWorld(ryuoRoster.value, meijinCareer.value);
  if (migrated.changed) {
    ryuoRoster.value = migrated.roster;
    meijinCareer.value = migrated.career;
    saveRoster(browserStorage(), ryuoRoster.value);
    saveMeijinCareer(browserStorage(), meijinCareer.value);
  }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const meijinSeason = shallowRef<any>((() => {
  const saved = loadMeijinSeason(browserStorage());
  return saved ? resumeMeijinSeason(fillMeijinPlayers(saved, ryuoRoster.value, ratingLevel(ratingState.value.rating))) : null;
})());
const meijinView = computed(() => describeMeijinSeason(meijinSeason.value));

// ---- 棋界ニュース(案A)と棋士人生の目標(案D)。docs/design/tournament-design.mdの「決めたこと（2026-12-11）」。
// 判子の記録は、はじめて読むときに、いままでに越えた段を判子なしで記録する(まとめて押されないように)。
const goalMarks = ref<string[]>(ensureGoalMarks(browserStorage(), { ryuo: ryuoCareer.value, meijin: meijinCareer.value }));
const tournamentGoalsView = computed(() => tournamentGoals({ ryuo: ryuoCareer.value, meijin: meijinCareer.value, marks: goalMarks.value }));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const worldNews = ref<{ ryuo: any; meijin: any }>(loadWorldNews(browserStorage()));
/** 期を終えたキャリアで新しく越えた段に判子を押し(記録を保存)、紙面の下に出す判子と次の段を返す。 */
function noteGoalsCrossed(trackId: "ryuo" | "meijin") {
  const careers = { ryuo: ryuoCareer.value, meijin: meijinCareer.value };
  const { crossed, marks } = crossGoals({ ...careers, marks: goalMarks.value });
  if (crossed.length) {
    goalMarks.value = marks;
    saveGoalMarks(browserStorage(), marks);
  }
  return { crossed, next: nextGoalLine(tournamentGoals({ ...careers, marks }), trackId) };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function storeWorldNews(news: any) {
  if (!news) return;
  worldNews.value = withNews(worldNews.value, news);
  saveWorldNews(browserStorage(), worldNews.value);
}
/** 棋界ニュースを読んだ(大会の画面の紙面を閉じた)。 */
function markWorldNewsSeen(events: ("ryuo" | "meijin")[]) {
  let next = worldNews.value;
  for (const event of events) next = markNewsSeen(next, event);
  if (next === worldNews.value) return;
  worldNews.value = next;
  saveWorldNews(browserStorage(), next);
}
/** 次の期(か進行中の期)のプレイヤーのクラス。名人ならmeijin。 */
const meijinEntryClass = computed(() => {
  const season = meijinSeason.value;
  if (season && season.phase !== "done") return season.mode === "defense" ? "meijin" : season.cls;
  // 番勝負の残りが確定する前は、名簿はまだ進めていない。期の結果から次の期の世界を出す(23章。名人は確定前と同じ)。
  if (season && meijinRestOpen(season)) {
    const next = advanceLeague(season);
    return next.holder === USER_ID ? "meijin" : userClass(next) ?? "C2";
  }
  const world = ryuoRoster.value?.junni;
  if (!world) return "C2";
  return world.holder === USER_ID ? "meijin" : userClass(world) ?? "C2";
});
/** 羽音のいまの順位戦のクラス(名人戦の入口で「羽音さんも同じクラスだよ」と言うか)。 */
const hananeJunniClass = computed(() => {
  const roster = ryuoRoster.value;
  const id = storyMemberId(roster, HANANE);
  const world = roster?.junni;
  if (!id || !world) return "";
  if (world.holder === id) return "meijin";
  return (Object.entries(world.classes ?? {}) as [string, string[]][]).find(([, ids]) => ids.includes(id))?.[0] ?? "";
});
/** 次の期(か進行中の期)の番号。期の番号は順位戦の世界のもの(名人戦に出る前の自動の期も数える)。 */
const meijinEntryNo = computed(() => {
  const season = meijinSeason.value;
  if (season && season.phase !== "done") return season.no;
  // 番勝負の残りが確定する前は、名簿の期の数はまだ進めていない(23章)。
  if (season && meijinRestOpen(season)) return season.no + 1;
  return (ryuoRoster.value?.junni?.no ?? meijinCareer.value.no) + 1;
});
/** いまの名人の名前(プレイヤーが名人なら空)。 */
const meijinHolderName = computed(() => {
  const season = meijinSeason.value && meijinSeason.value.phase !== "done" ? meijinSeason.value : null;
  const holder = season?.league?.holder ?? ryuoRoster.value?.junni?.holder ?? null;
  if (!holder || holder === USER_ID) return "";
  return meijinSeason.value?.players?.[holder]?.name ?? ryuoRoster.value?.players?.[holder]?.name ?? "";
});
/** 大会の対局の期(竜王戦・名人戦・奨励会の挑戦)。 */
function tournamentSeasonOf(game: RyuoGame | null) {
  if (!game) return ryuoSeason.value;
  const event = tournamentEventOf(game.event);
  return EVENT_PARTS[event].season(tournamentHosts[event].state());
}
/**
 * 竜王戦・名人戦の次の相手の対策(学習対局。docs/design/home-next-adaptive-design.mdの13-5、名人戦はmeijin-design.mdの17-6)。レーティングにも大会にも数えない。
 * 相手の棋風と特殊能力・得意戦法で指し、盤の名札に「（対策）」を添える。
 */
const ryuoCounter = ref<{ event?: "ryuo" | "meijin"; opponentId: string; label: string; key: string } | null>(null);
const ryuoCounterOpponent = computed(() => {
  if (!ryuoCounter.value) return null;
  const season = ryuoCounter.value.event === "meijin" ? meijinSeason.value : ryuoSeason.value;
  return season?.players?.[ryuoCounter.value.opponentId] ?? null;
});
/** 対策をした次の一局の印(期と次の一局の組)。 */
const ryuoCounterDoneKey = ref(loadCounterKey(browserStorage()));
const tournamentStartAt = ref<"select" | "season" | "meijin" | "meijin-season" | "ryuo" | "shoreikai" | "kenshukai" | "team" | "pro-year">("select");
/** いまの竜王(名簿の竜王。プレイヤーが竜王ならnull)。竜王戦の入口の山で、七番勝負に顔を出す。 */
const ryuoHolder = computed(() => {
  const roster = ryuoRoster.value;
  const player = roster && roster.holder !== USER_HOLDER ? roster.players?.[roster.holder] : null;
  return player ? { id: roster.holder, name: player.name, attack: player.character?.attack ?? 0, story: player.story ?? null } : null;
});
/** 竜王戦の対局から戻ったところ。竜王への道で、前の段から登る動きを見せる。 */
const tournamentFromGame = ref(false);
/** 大会の画面を開いたら、すぐ見る自分の対局の中継の鍵(終局の「中継で振り返る」。docs/design/mate-finish-design.md)。 */
const tournamentRelayKey = ref("");
/**
 * 世界の物差し(core/world/tournament-world.mjs。docs/design/tournament-strength-spread-design.md)。大会の棋士を何Lvで指させるかの基準を、
 * 竜王戦・名人戦・奨励会・研修会で共有し、期をまたいで使い続ける。入口では「いつもの世界」の番号を選んでおく。
 */
const tournamentWorld = ref(loadTournamentWorld(browserStorage()));
/** 大会の世界を決めるときの棋力。初めて決めるときだけ、数局の粗い見立てで初戦が強くなりすぎないようにする(docs/design/first-play-design.mdの14章)。 */
const tournamentPlayerLevel = computed(() => {
  const level = ratingLevel(ratingState.value.rating);
  if (tournamentWorld.value) return level;
  const measured = skillProfile.value.tests.length > 0 || Boolean(skillProfile.value.band || ratingState.value.declared);
  return firstWorldLevel({ level, history: ratingState.value.history, measured });
});
/** 大会の難易度のおすすめ。1局あたり勝率7割を目安にする難易度。 */
const ryuoDefaultDifficulty = computed(() => recommendedDifficulty(tournamentPlayerLevel.value));
const tournamentEntryDifficulty = computed(() => defaultWorldDifficulty(tournamentWorld.value, tournamentPlayerLevel.value));
/** 入口で知らせる、世界と棋力のずれ(強くなった・弱くなった・2期続けて降級した)。 */
const tournamentWorldReview = computed(() => worldReview({
  stored: tournamentWorld.value, playerLevel: ratingLevel(ratingState.value.rating), history: ryuoCareer.value.history ?? [],
}));
/**
 * 入口で選んだ番号から世界を決めて保存し、期の設定に入れる値(基準の棋士を指させるLv)を返す。
 * 分身を出場させる期(keep: false)は、その期の世界を決めるだけで「いつもの世界」は変えない。いつもの世界は、
 * やこびノートの能力値の物差しでもあるので、分身の期の難易度で自分の能力値が動かないようにする(docs/design/tournament-relay-design.mdの40章)。
 */
function commitTournamentWorld(difficulty: number, { keep = true }: { keep?: boolean } = {}) {
  // 番号がない(研修会からの編入など)ときは、いつもの世界のまま(なければ前の換算)。
  if (!Number.isInteger(difficulty)) return tournamentWorld.value?.level;
  const world = resolveWorld({ stored: tournamentWorld.value, playerLevel: tournamentPlayerLevel.value, difficulty });
  if (keep && world !== tournamentWorld.value) {
    tournamentWorld.value = world;
    saveTournamentWorld(browserStorage(), world);
  }
  return world.level;
}
const tournamentView = ref<{ goBack: () => void } | null>(null);
const noteView = ref<{ goBack: () => boolean } | null>(null);
/** 直近の対局で変動したレーティング。リロードで復元した終局画面では出さない。 */
const ratingChange = ref<{ before: number; after: number; delta: number } | null>(null);
/** 棋力測定の対局か。終局後に自動で棋譜解析を始め、棋力を診断する。 */
const measureMode = ref(false);
/** 棋力測定の結果の表示中(測定対局の終局から、対局準備・ホームへ戻るまで)。 */
const measureSession = ref(false);
/** 棋力測定の解析中。完了ボタンを隠し、「測定中」を表示する。 */
const measureAnalyzing = ref(false);
/** 棋力測定の解析の深さ(KIFU_ANALYSIS_LEVELSの「速い」)。 */
const MEASURE_ANALYSIS_LEVEL = 0;
/** 最後の棋譜解析を、スマホ・タブレット縦の軽い読み(compact)で読んだか。棋力診断の表を選ぶ。 */
const analysisCompact = ref(false);
/**
 * 棋力の測定の進み具合(0〜100)。解析の3段階(全体を確認→怪しい手を読み直し→大事な局面を深読み)を、
 * 時間のかかり方に合わせた幅で1本の棒にまとめる。段階が変わっても棒が戻らない。
 */
const MEASURE_STAGE_SPANS: { [stage: string]: [number, number] } = { scan: [0, 60], review: [60, 85], focus: [85, 100] };
const measureProgressPercent = computed(() => {
  const [from, to] = MEASURE_STAGE_SPANS[analysisStage.value] ?? [0, 0];
  const ratio = analysisTotal.value ? Math.min(1, analysisProgress.value / analysisTotal.value) : 0;
  return Math.round(from + (to - from) * ratio);
});
/** 測定中の札の、いまの段階(例: 全体を確認 1/3)。 */
const measureStepText = computed(() => {
  const keys = Object.keys(MEASURE_STAGE_SPANS);
  const index = keys.indexOf(analysisStage.value);
  if (index < 0) return "準備中…";
  return `${ANALYSIS_STAGE_LABELS[analysisStage.value as keyof typeof ANALYSIS_STAGE_LABELS]}（${index + 1}/${keys.length}）`;
});
/** 測定中の札を閉じたか(「盤を見ながら待つ」)。測定対局が終わるたびに戻す。 */
const measureWaitHidden = ref(false);
/** 測定中に、やこび姫が話すこと(何を測っているか)。順番に替える。 */
const MEASURE_WAIT_TIPS = Object.freeze([
  "1手ごとに一番いい手と比べて、評価値をどれだけ損したか調べてるよ！",
  "損が少ない手が多いほど強い目安になるんだ！ 勝ち負けも少し合わせて見るよ！",
  "大差がついたあとの手は数えないよ！ 勝負が決まった後は比べにくいからね。",
  "結果は目安だよ！ 何局か測るほど本当の棋力に近づいていくよ！",
]);
const MEASURE_TIP_MS = 6000;
const measureTipIndex = ref(0);
let measureTipTimer: ReturnType<typeof setInterval> | undefined;
watch(measureAnalyzing, (analyzing) => {
  if (measureTipTimer) clearInterval(measureTipTimer);
  measureTipTimer = undefined;
  if (!analyzing) return;
  measureTipIndex.value = 0;
  measureTipTimer = setInterval(() => {
    measureTipIndex.value = (measureTipIndex.value + 1) % MEASURE_WAIT_TIPS.length;
  }, MEASURE_TIP_MS);
});
onBeforeUnmount(() => { if (measureTipTimer) clearInterval(measureTipTimer); });
const measureReportDismissed = ref(false);
/**
 * はじめての案内から始めた棋力測定の答え(少し指せる・よく指している)。測れたら、結果をそのままレーティングにし、
 * 結果の画面に竜王戦への道を出す(docs/design/first-play-design.mdの5-2)。対局準備・ホームへ戻ると捨てる。
 */
const measureWelcome = ref<"" | "some" | "player">("");
/**
 * 測る前の目安(最初に選んだ札の幅と、測定を始める前の最近のCPUとの対局の勝ち負け。skill-estimate.mjsのmeasurePrior)。
 * 測定を始めるときに作り、続けて測る間は持ち越す。棋力は「CPUと五分に指せるLv」なので、実績を診断に入れる
 * (docs/design/skill-measure-design.mdの11章)。
 */
type MeasurePrior = { band: number[] | null; results: { opponent: number; score: number }[] };
const measurePriorState = ref<MeasurePrior | null>(null);
/**
 * 測れる手が足りなかった測定対局から持ち越した手と、その対局の数。次の測定対局の手と合わせて診断する。
 * 測定の対局を続けている間だけ持ち、対局準備・ホームへ戻ると捨てる(docs/design/skill-measure-design.md)。
 */
/** 測定対局の勝ち負け(相手のLvと、勝ち1・引き分け0.5・負け0)。棋力診断で、手の損と合わせて使う。 */
type MeasureResult = { opponent: number; score: number };
const measureCarry = ref<{ moves: { loss: number; standing: number }[]; games: number; results: MeasureResult[] } | null>(null);
/**
 * 棋力測定の対局中の札(docs/design/skill-measure-design.mdの6章)。対局中だけ出す(終局後は測定中・結果の札が出る)。
 * 続けて測る2局目からは、前の対局の勝ち負けと合わせて測ることを添える。
 */
const measureBand = computed(() => {
  if (!measureMode.value || reviewMode.value || !matchStarted.value) return null;
  const game = (measureCarry.value?.games ?? 0) + 1;
  return {
    title: game === 1 ? "指導対局：ふだんどおり指してね" : `${game}局目：確かめの1局`,
    detail: game === 1 ? "いい勝負になるよう加減して指すよ！ 指し手から棋力を測るね！" : "今度は本気で指すよ！ 勝ち負けも合わせて測るね！",
    note: "閃き・待った・作戦の案内はお休み",
  };
});
/**
 * 測定の1局目は指導対局(docs/design/skill-measure-design.mdの13章)。相手は強めに読んで、形勢を「あなたが少しリード」の帯へ
 * 少しずつ寄せ、あなたの駒に当てる手(守れるかの問い)を選ぶ。勝ち負けは相手が加減したのでレーティングに数えず、
 * 指し手の中身(場面採点)で測る。続けて指す「確かめの1局」(持ち越しがある局)は本気で指す。
 */
const measureGuided = computed(() => (measureMode.value || measureSession.value) && !measureCarry.value);
/** 棋力測定以外の解析で、棋力診断を表示するか。「その他」メニューから切り替える。 */
const skillDiagnosisVisible = ref(false);
/** レーティングに近いLvの段級位の表示名。 */
const nearestRatingLabel = computed(() => recommendedStrengthPreset.value.label);
/** レーティングに近いLv(段級位の目安・棋力測定・竜王戦の難易度の初期値に使う)。 */
const recommendedStrengthPreset = computed(() => {
  const level = recommendedLevel(ratingState.value.rating);
  return CPU_STRENGTH_PRESETS.find((preset) => preset.level === level)!;
});
/**
 * 次の対局の見立て(core/home/play-coach.mjs。docs/design/home-next-adaptive-design.md)。勝ち越せそうな相手のLvと、勧める理由。
 * 「つぎはこれ」の対局・対局準備のおすすめ・終盤戦の相手に使う。
 */
const playPlan = computed(() => recommendPlay(ratingState.value, {
  insight: playInsight.value,
  reviewDueId: homeReviewDueId.value,
  problemIds: homeReviewProblemIds.value,
  reward: homeReward.value,
  tutorialLessons: homeTutorialProgress.value.lessons,
}));
const playPreset = computed(() => CPU_STRENGTH_PRESETS.find((preset) => preset.level === playPlan.value.level)!);
const reviewMode = ref(false);
const reviewNavigation = ref(createReviewNavigation());
const analysisOpen = ref(false);
const analysisRunning = ref(false);
const analysisProgress = ref(0);
const analysisTotal = ref(0);
// 棋譜解析の段階。全局面を軽く読む(scan)、怪しい手を読み直す(review)、大事な局面を深く読む(focus)。
const analysisStage = ref("");
// 解析を始める前に選ぶ解析レベル(5段階)。前回選んだレベルを覚えておく(図鑑と共通)。
const analysisLevelChoice = ref(loadAnalysisLevel());
watch(analysisLevelChoice, (level) => saveAnalysisLevel(level));
// 最後まで解析し終えたレベル。まだなら-1。同じ棋譜を深いレベルで読み直すときは、前の読みを残して書き足す。
const analyzedLevel = ref(-1);
let gameAnalysisResults: { key: string; results: unknown[] } | null = null;
const analysisPoints = ref<AnalysisPoint[]>([]);
const analysisVisible = computed(() => reviewMode.value && analysisOpen.value);
const boardFlipOverride = ref(false);
const reviewCpuEnabled = ref(false);
const reviewCpuStartedAtPly = ref(0);
const hintsRemaining = ref(Math.max(0, Math.trunc(props.hintCount)));
const undosRemaining = ref(Math.max(0, Math.trunc(props.undoCount)));
const hintCandidates = ref<{ usi: string; score?: number }[]>([]);
/** ふつうのCPU対局か(測定・研究・教室・ペア将棋・2人対局・検討でない)。読み切りと相棒のここぞは、ここだけで使える。 */
const plainCpuMatch = () => normalizedMode.value === "cpu" && !reviewMode.value && !measureMode.value && !measureSession.value
  && !researchMatch.value && !tutorialMatch.value && !pairGame.value;
/** 読み切り(docs/design/read-out-design.md)。詰みを読み切ったと合図し、そこからは閃き・待った・助言なしで詰ませる。 */
const readOut = useReadOut({
  storage: browserStorage,
  allowed: plainCpuMatch,
  mates: () => loadFinishEffects(browserStorage()).mates,
  canMove: () => canMove.value,
  position: () => ({ sfen: currentSfen.value, plies: moveHistory.length, initialSfen: matchInitialSfen.value }),
  sound: () => celebrationAudio.play(UI_SOUNDS.readOut),
  changed: () => persistMatchState(),
});
/** 相手の狙いの点線の矢印(N2)。相手の狙いを言ったときに出し、プレイヤーが指したら消す。 */
const threatArrow = ref<{ usi: string; color: "black" | "white" } | null>(null);
/** 悪手の理由で「取られちゃう」と言った駒の升(N2)。次の手を指すまで赤い輪を出す。 */
const mistakeRingSquare = ref("");
/** 相棒のここぞ(docs/design/partner-help-design.md)。閃きの1回を相棒に渡すと、羽音は詰みの有無を、百花は相手の狙いを教える。 */
const partnerHelp = usePartnerHelp({
  partner: () => matchPartnerId.value,
  allowed: plainCpuMatch,
  canUse: () => canUseHint.value,
  hints: () => (readOut.spent.value ? 0 : hintsRemaining.value),
  checked: () => isSideToMoveInCheck(currentSfen.value),
  position: () => ({ sfen: currentSfen.value, ply: moveCount.value }),
  think: thinkForPartner,
  read: searchOpponentAim,
  readAim: (lines) => aimView.ask(lines),
  hint: () => { void showHint(); },
  spend: () => { hintsRemaining.value -= 1; },
  say: (id, text) => {
    speakPartner(id, text);
    recentTalk.value = addRecentTalk(recentTalk.value, { ply: moveCount.value, text: `${partnerEntry(id).short}「${text}」` });
  },
  changed: () => persistMatchState(),
});
/** 狙いが見える対局(次の1局の用意がpending.sight)で毎手読む、相手の狙い(docs/design/weekly-festival-design.mdの10章)。百花のここぞでも同じ矢印を使う。 */
const aimView = useAimView({
  lines: () => (readOut.quiet.value ? 0 : Math.max(partnerHelp.aimLines.value, matchKind.value === "tournament" && tournamentSeasonOf(ryuoGame.value)?.pending?.sight === true ? 1 : 0)),
  ready: () => normalizedMode.value === "cpu" && engineReady.value && active.value && !reviewMode.value && !result.value && matchStarted.value
    && record.value.position.color === humanColor.value && !pairMatch.mateTurn.value,
  sfen: () => currentSfen.value,
  player: () => (humanColor.value === Color.WHITE ? "white" : "black"),
  mobile: () => props.mobile || boardLayout.value === "portrait",
  enqueue: (task) => { dedicatedCoachQueue = dedicatedCoachQueue.catch(() => undefined).then(task).catch(() => undefined); },
  search: searchOpponentAim,
});
const boardThreatArrows = computed(() => (hintCandidates.value.length ? [] : aimView.arrows.value.length ? aimView.arrows.value : threatArrow.value ? [threatArrow.value] : []));
const boardRiskSquares = computed(() => [...new Set([...(mistakeRingSquare.value ? [mistakeRingSquare.value] : []), ...dangerSquares.value])]);
/** 閃きの矢印と、盤で指し示した印(相手の狙い・取られる駒・センサー)を消す。CPUが指した手では、取られる駒の輪を残す。 */
function clearHintMarks({ keepMistakeRing = false }: { keepMistakeRing?: boolean } = {}) {
  hintCandidates.value = [];
  threatArrow.value = null;
  talkOpen.value = false;
  dangerSquares.value = [];
  if (!keepMistakeRing) mistakeRingSquare.value = "";
}
/**
 * 危機感知センサー: CPUが指した直後に、新しく取られて損をする形になった駒を知らせる。取り合いの計算だけで決めるので、
 * エンジンの読みを待たず、指された局面ですぐ出る(遅れない)。棋力測定・教室の対局・二人で指すときは出さない。
 */
function senseDanger(previousSfen: string) {
  if (!dangerSensorEnabled.value || reviewMode.value || measureMode.value || tutorialMatch.value || normalizedMode.value === "local" || readOut.quiet.value) return;
  const sensed = dangerSensor({ sfen: currentSfen.value, previousSfen, color: humanColor.value === Color.WHITE ? "white" : "black" });
  if (!sensed) return;
  dangerSquares.value = sensed.squares;
  if (coachLevel.value !== "off") showCoachAdvice({ key: sensed.key, text: sensed.text });
}
const openingFollowupCandidates = ref<{ usi: string; score?: number }[]>([]);
const openingFollowupRemaining = ref(0);
const openingFollowupStarted = ref(false);
type OpeningGuideDecision = {
  usi: string;
  source: "plan" | "urgent" | "ai";
  phase?: "strategy" | "castle";
  reason?: string;
};
const openingGuideDecision = ref<OpeningGuideDecision | null>(null);
const openingGuideDetourCandidates = ref<{
  usi: string;
  score?: number;
  guideKind: "unsafe-plan" | "ai";
}[]>([]);
const openingGuideSafetyLoading = ref(false);
const openingGuideStartedAtPly = ref(0);
const openingGuideDetourCount = ref(0);
const openingGuideAbandoned = ref(false);
// 一度完成した計画は、攻撃や駒組みの進展で完成形が崩れても再開しない。
const openingPlanCompletionLocked = ref(false);
const strategyCompletionLocked = ref(false);
const castleCompletionLocked = ref(false);
// 囲いの距離を縮める安全な手が見つからなかった手番の連続数。同じ手番を二重に数えない。
const openingGuideUnsafeTurns = ref(0);
let openingGuideUnsafeCountedPly = -1;
const castleSuggestions = ref<{ id: string; label: string; distance: number }[]>([]);
const strategySuggestions = ref<{ id: string; label: string; distance: number }[]>([]);
// 「ほぼ完成形」で続行・終了を選んだ囲いと形。同じ形では再度聞かない。
const castleNearCompletionHandled = ref("");
const strategyNearCompletionHandled = ref("");
const openingGuideBranchNotice = ref("");
const openingGuideBranchNoticePly = ref(-1);
const hintText = ref("");
const guideText = ref(INITIAL_GUIDE_TEXT);
/*
 * もう一言(N11)。いま出している助言の鍵(理由の1行を決める)、理由を開いたか、この対局のさっきの話(直近3つ)。
 * 助言以外の文(定跡の案内など)に替わったら、鍵を消す(理由のボタンを出さない)。
 */
const currentAdviceKey = ref("");
/** いまの助言の「なぜ？」で言う、その手の中身(最善手の手筋の名前など。docs/design/coach-advice-expansion-design.mdの11-4)。なければ鍵で決まる一般の理由。 */
const currentAdviceReason = ref("");
/**
 * いまの助言の「なぜ？」が手筋の名前のとき、その手筋の図鑑の項目(docs/design/coach-advice-expansion-design.mdの13章)。
 * 理由の隣の「？」で、対局の上に図鑑を開く。
 */
type ReasonDex = { kind: "tesuji" | "glossary"; id: string; name: string };
const currentAdviceDex = ref<ReasonDex | null>(null);
/** 「？」を出すのは、理由が手筋の中身(currentAdviceReason)のときだけ(鍵で決まる一般の理由には出さない)。 */
const adviceReasonDex = computed(() => (currentAdviceReason.value ? currentAdviceDex.value : null));
/** 「なぜ？」の手筋を、対局の上に図鑑で開く(閉じると対局へ戻る)。 */
function openAdviceDex() {
  const entry = adviceReasonDex.value;
  if (!entry) return;
  dexFromMatch.value = true;
  referenceDexInitialId.value = entry.id;
  referenceDexKind.value = entry.kind;
}
const reasonShown = ref(false);
const recentTalk = ref<{ ply: number; text: string }[]>([]);
const talkOpen = ref(false);
const adviceReasonText = computed(() => currentAdviceReason.value || adviceReason(currentAdviceKey.value));
let settingStructuredAdvice = false;
watch(guideText, () => {
  if (!settingStructuredAdvice) {
    currentAdviceKey.value = "";
    currentAdviceReason.value = "";
    currentAdviceDex.value = null;
    adviceSpeaker.value = null;
  }
  reasonShown.value = false;
}, { flush: "sync" });
const activeCoachText = computed(() => hintText.value || partnerHelp.reply.value?.text || guideText.value);
const coachExpression = computed(() => coachExpressionForText(activeCoachText.value));
const dialogueSegments = computed(() => coachTextSegments(activeCoachText.value));
const coachPortraitUrl = computed(() => (
  `${props.assetBaseUrl}/characters/${coachExpressionFilename(activeCoachText.value)}?v=${COACH_EXPRESSION_ASSET_VERSION}`
));
/*
 * 立ち絵は、表示幅に合う大きさの版を読む(スマホ・タブレットの縦向きでは小さい版。core/coach/coach-expression.mjs)。
 * 表示幅を測ってsizesに渡し、画面の倍率と合わせてブラウザに選ばせる。先読みも同じsizesで行う。
 */
const portraitImage = ref<HTMLImageElement | null>(null);
const portraitWidth = ref(0);
const coachPortraitSrcsetValue = computed(() => coachPortraitSrcset(props.assetBaseUrl, coachExpressionFilename(activeCoachText.value)));
const coachPortraitSizesValue = computed(() => coachPortraitSizes(portraitWidth.value));
let portraitObserver: ResizeObserver | undefined;
const selectedStrategy = ref("");
const selectedCastle = ref("");
/** 囲いを「おすすめ」(相手の飛車で決める)に任せているか(14-3)。囲いを外したら任せない。 */
const castleAuto = ref(false);
/** 組み替えを聞いた節目(相手が振った'ranging'・角換わり'exchanged')。1つの節目で1回だけ聞く(14-4)。 */
const castleAdviceAsked = ref<string[]>([]);
watch(selectedCastle, (value) => { if (!value) castleAuto.value = false; });
const formationState = ref(createFormationState());
const searchNodes = ref(normalizeNodes(props.engineNodes ?? DEFAULT_STRENGTH_VALUE));
/** 対局準備で、強さを自分で選んだか。選ぶまでは、対局準備を開くたびにおすすめの強さにする(first-play-design.mdの14章)。 */
let strengthPicked = false;
const cpuStrategy = ref("random");
const cpuDetailedStrategy = ref("ibisha");
const cpuDetailedCastle = ref("funagakoi");
const cpuFirstMove = ref("random");
const cpuBishopPreference = ref("");
const cpuRookPreference = ref("");
const cpuTempoPreference = ref("");
const cpuStrategyDetailsOpen = ref(false);
const coachLevel = ref<"off" | "encourage" | "detailed">("detailed");
const settingsOpen = ref(false);
const activePlayerColor = ref<"black" | "white">(normalizePlayerColor(props.playerColor));
const selectedPlayerColor = ref<"black" | "white">(activePlayerColor.value);
const kifuList = ref<HTMLElement | null>(null);
const {
  boardLayout,
  boardShell,
  gameRoot,
  menuCollapsed,
  uiLayout,
  uiLayoutStyle,
  uiFontPx,
  uiNarrow,
  uiShort,
  uiBoardSize,
} = useResponsiveLayout({ analysisVisible });
const assistActions = ref<HTMLElement | null>(null);
const primaryAssistCount = computed(() => {
  let count = 1; // 閃き
  if (reviewMode.value && !guidedReview.value) count += 1; // 感想戦
  if (!reviewMode.value || reviewCpuEnabled.value) count += 1; // 待った
  if (readOut.shown.value) count += 1; // 読み切り
  if (reviewMode.value && !analysisOpen.value) {
    count += 1; // 棋譜解析
    if (!reviewCpuEnabled.value) count += 1; // 対局を振り返る
  }
  return count;
});
const {
  tools: assistTools,
  collapsed: assistToolsCollapsed,
  open: assistToolsOpen,
  close: closeAssistTools,
  sync: syncAssistTools,
} = useAssistTools(assistActions, uiFontPx, primaryAssistCount);
const activeDisplayToolCount = computed(() => Number(boardFlipOverride.value) + Number(attackGuideEnabled.value) + Number(materialGuideEnabled.value)
  + Number(dangerSensorEnabled.value) + Number(wazaEffectEnabled.value) + Number(blunderGuardEnabled.value));
watch([homeOpen, pregameOpen, reviewMode], () => closeAssistTools());

const resignConfirmOpen = ref(false);
// 中断した対局(保存済み)。ホームの「対局を再開」から続ける。リロードしても残る。
// 竜王戦の対局なら、相手(ryuoOpponentId)も持つ。竜王戦の画面の次の一局の枠からも再開できる。
const suspendedMatch = ref<{ moves: number; ryuoOpponentId: string | null; event?: TournamentEvent } | null>(null);
const suspendConfirmOpen = ref(false);
/** 中断した対局を消して新しく始める前の確認。承諾したら、保留した開始処理を行う。 */
const discardSuspendedPending = ref<(() => void) | null>(null);
/**
 * プレイヤー名(core/progress/player-name.mjs)。入れていなければ空。
 * 入れ方は「そのまま」と「名字と名前に分ける」(docs/design/player-name-design.md の2章)。分けたときは、呼びかけ(「○○さん」)に名字を使う。
 */
const playerProfile = ref(loadPlayerProfile(browserStorage()));
const playerName = computed(() => playerProfile.value.name);
const nameDialogOpen = ref(false);
const familyDraft = ref("");
const givenDraft = ref("");
const genderDraft = ref<"" | "male" | "female">("");
const nicknameDraft = ref("");
const nicknameOpen = ref(false);
const familyInput = ref<HTMLInputElement | null>(null);
const nameDraftProfile = () => ({ mode: "split", family: familyDraft.value, given: givenDraft.value, gender: genderDraft.value, nickname: nicknameDraft.value });
const namePreview = computed(() => normalizePlayerProfile(nameDraftProfile()));
function openNameDialog() {
  const profile = playerProfile.value;
  familyDraft.value = profile.family;
  givenDraft.value = profile.given;
  genderDraft.value = profile.gender;
  nicknameDraft.value = profile.nickname;
  nicknameOpen.value = false;
  nameDialogOpen.value = true;
  void nextTick(() => familyInput.value?.focus());
}
/** 「この名前にする」。保存し、進めている竜王戦の期の表の名前も替える。 */
function acceptPlayerName() {
  playerProfile.value = savePlayerProfile(browserStorage(), nameDraftProfile());
  nameDialogOpen.value = false;
  const season = ryuoSeason.value;
  const user = season?.players?.[USER_ID];
  if (season && user) {
    const renamed = { ...season, players: { ...season.players, [USER_ID]: { ...user, name: playerDisplayName(playerName.value), nickname: playerProfile.value.nickname } } };
    ryuoSeason.value = renamed;
    saveSeason(browserStorage(), renamed);
  }
}
/** 賞状帳(core/events/season-award.mjs、docs/design/season-award-design.md)。竜王戦・名人戦の期が終わったら、賞状を1枚足す。 */
const seasonAwards = ref(loadAwards(browserStorage()));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function awardRyuoSeason(season: any) {
  seasonAwards.value = addAward(browserStorage(), ryuoAward(season, { playerName: playerDisplayName(playerName.value) }));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function awardMeijinSeason(season: any) {
  const nextClass = meijinCareer.value.history?.find((entry: { no: number }) => entry.no === season.no)?.next ?? null;
  seasonAwards.value = addAward(browserStorage(), meijinAward(season, { playerName: playerDisplayName(playerName.value), classLabels: CLASS_LABELS, nextClass }));
}
// 賞状帳を作る前に終えて、まだ結果を見ていない期にも、表彰式で賞状を渡す。
if (ryuoSeason.value?.phase === "done" && ryuoSeason.value.result) awardRyuoSeason(ryuoSeason.value);
if (meijinSeason.value?.phase === "done" && meijinSeason.value.result) awardMeijinSeason(meijinSeason.value);
const analysisMenuOpen = ref(false);
// 対局準備で開いている選択シート。空なら閉じている。
const pregamePicker = ref("");
const advisedCoachTopics = new Set<string>();
const coachAdviceLastShownAt = new Map<string, number>();
let playerTurnScore: { type: "cp" | "mate"; value: number } | undefined;
let playerTurnScoreHistoryLength = -1;
type EngineEvaluation = { type: "cp" | "mate"; value: number };
type RecordedCoachAdvice = {
  ply: number;
  sfen: string;
  key: string;
  text: string;
  topic?: string;
};
let latestHintAnalysis: {
  historyLength: number;
  candidates: { rank: number; move: string; score?: EngineEvaluation }[];
} | undefined;
let playerMoveHintAssessment: {
  historyLength: number;
  beforeScore: EngineEvaluation;
  afterScore: EngineEvaluation;
} | undefined;
let playerMoveFlair: {
  historyLength: number;
  usi: string;
  wasPromotion: boolean;
  wasEnemyCampDrop: boolean;
  fromHint: boolean;
  trivial: boolean;
  sacrifice: boolean;
  obvious: boolean;
  /** 人の目に悪く見える手の種類(ugly-move.mjs)。 */
  ugly: string[];
  materialGain: number;
  /** 指した手が当たる手筋(move-tesuji.mjs)。手筋の名前でほめるのに使う。 */
  tesuji: string[];
  /** 指す前の局面。見逃し(N4)で、指す前にあった手を言葉にするのに使う。 */
  sfenBefore: string;
} | undefined;
type PraiseCandidate = { rank: number; move: string; score?: EngineEvaluation };
// 好手・詰めろ受けの判定用に、プレイヤー手番開始時の解析を1局面分だけ保持する。
let playerMoveBaseline: {
  historyLength: number;
  shallow: PraiseCandidate[];
  deep: PraiseCandidate[];
  mateThreat: boolean;
} | undefined;
let playerMoveBaselineGeneration = 0;
let turningPointState = createTurningPointState();
let lastCpuCapture: { historyLength: number; pieceType: string } | undefined;
let cpuTimer: ReturnType<typeof setTimeout> | undefined;
let matchGeneration = 0;
let cpuSearchRunning = false;
let cpuSearchGeneration = -1;
let enginePromise: Promise<void> | null = null;
let idleCoachTimer: ReturnType<typeof setTimeout> | undefined;
let idleCoachGeneration = 0;
let engine: ShogiEngine | null = null;
// 棋譜解析で追加のエンジンを作るためのファクトリ。
let engineFactory: EngineFactory | null = null;
/** エンジンの生成関数を読み込む。対局・棋譜解析・図鑑・竜王戦の統計で共通。 */
async function ensureEngineFactory(): Promise<EngineFactory> {
  if (!engineFactory) engineFactory = (await loadEngineFactories(null, { engineBaseUrl: props.engineBaseUrl })).factory;
  return engineFactory!;
}
let moveHistory: string[] = [];
let coachAdviceHistory: RecordedCoachAdvice[] = [];
let displayingStructuredCoachAdvice = false;
let reviewCoachGeneration = 0;
let analysisGeneration = 0;
let reviewCpuGeneration = 0;
let reviewCoachQueue: Promise<void> = Promise.resolve();
let dedicatedCoachQueue: Promise<void> = Promise.resolve();
let openingFollowupGeneration = 0;
let openingFollowupLoading = false;
let openingGuideSafetyGeneration = 0;
type CpuOpeningPlan = {
  strategyId: string;
  castleId: string;
  label: string;
  adaptCastle?: boolean;
  adaptStrategy?: boolean;
  castleStance?: string;
  exchangeHandled?: boolean;
  switchedFrom?: string;
};
let cpuOpeningPlan: CpuOpeningPlan | null = null;
/** CPUが大きな悪手を指した手数。1局の回数と間隔の制限に使い、待ったで戻した分は数えない。 */
let cpuBlunderPlies: number[] = [];
/** 人間らしいCPUの台無しの手(A級・B級を分けて1局の上限まで数える。docs/design/cpu-human-model-design.mdの14章)。 */
let cpuHumanBlunders: { ply: number, kind: "A" | "B" }[] = [];
/** CPUの手(指したあとの手数)ごとに、人間らしいCPUが気づかなかったこと。振り返りで間違えた理由を言う(docs/design/cpu-human-model-design.mdの13-4)。 */
let cpuNotes: { [ply: number]: CpuOversight[] } = {};
const positionAnalysisCache = createPositionAnalysisCache();
const assistSearchControl = createAssistSearchControl();
let restoringSavedMatch = false;

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const matchStorage = browserStorage();
const matchStorageKey = typeof window === "undefined"
  ? ""
  : matchSnapshotKey({
      pathname: window.location.pathname,
      matchId: new URLSearchParams(window.location.search).get("match_id") ?? "",
    });

// 助言は対局AIより軽く保つ。局面評価は数万ノードで十分であり、
// 人間最高峰プリセット（54万ノード）相当の探索を毎手行わない。
const COACH_SEARCH_BUDGET = {
  standard: { nodes: 60000, maxTimeMs: 1500 },
  compact: { nodes: 30000, maxTimeMs: 900 },
} as const;

function coachSearchBudget() {
  return COACH_SEARCH_BUDGET[
    props.mobile || boardLayout.value === "portrait" ? "compact" : "standard"
  ];
}

const kifuEntries = computed(() => {
  if (uiLayout.value !== "wide") return [];
  try {
    if (reviewMode.value) {
      const lineRecord = createGameRecord(matchInitialSfen.value);
      for (const move of reviewNavigation.value.line) {
        if (!appendUsiMove(lineRecord, move)) break;
      }
      return lineRecord.moves.slice(1).map((entry) => ({ ply: entry.ply, text: entry.displayText }));
    }
    // recordは差し替えで更新されるが、同一インスタンスへの追加にも追従させる。
    void currentSfen.value;
    return toRaw(record.value).moves.slice(1).map((entry) => ({ ply: entry.ply, text: entry.displayText }));
  } catch {
    return [];
  }
});
const currentKifuPly = computed(() => (reviewMode.value ? reviewNavigation.value.cursor : moveCount.value));

function goToReviewLinePly(ply: number) {
  navigateAnalysis(ply - reviewNavigation.value.cursor);
}

const pregameTendencySummary = computed(() => {
  const labels = [
    cpuBishopPreference.value && "角道",
    cpuRookPreference.value && "飛車",
    cpuTempoPreference.value && "指し方",
  ].filter(Boolean);
  return labels.length ? `${labels.join("・")}を指定中` : "指定なし";
});

function requestResign() {
  if (!active.value || reviewMode.value) return;
  resignConfirmOpen.value = true;
}

function confirmResign() {
  resignConfirmOpen.value = false;
  resign();
}

const normalizedMode = computed<GameMode>(() => matchKind.value === "normal"
  ? freeOpponent.value : props.mode === "local" ? "local" : "cpu");
// 予測で指すLvのCPUとの対局と、神の一手をほめる対局(詳しい助言)が始まったら読み込む。最初の数手は、読み込みを待たずに今までの選び方で指す。
watch(() => active.value && !reviewMode.value && normalizedMode.value === "cpu"
  && Boolean(getStrengthSearchSettings(searchNodes.value).policy || coachLevel.value === "detailed"), (needed) => { if (needed) humanPolicy.prepare(); });
const humanColor = computed(() => activePlayerColor.value === "white" ? Color.WHITE : Color.BLACK);
const moveCount = computed(() => record.value.current.ply);
const flipBoard = computed(() => (
  normalizedMode.value === "cpu" && humanColor.value === Color.WHITE
) !== boardFlipOverride.value);
// 分岐の局面には本筋の解析結果を使わない(読みは、その場で読み直す)。
const analysisCurrentPoint = computed(() => (
  isOnReviewMainLine(reviewNavigation.value)
    ? analysisPoints.value.find(({ ply }) => ply === reviewNavigation.value.cursor)
    : undefined
));
const reviewBranchFrom = computed(() => reviewBranchStart(reviewNavigation.value));
/** 読みで、解析済みでない局面(分岐など)をその場で読めるか。 */
const canAnalyzeReviewPosition = computed(() => (
  reviewMode.value && engineReady.value && !thinking.value && !analysisRunning.value && !reviewCpuEnabled.value
));
// CPU対局ではCPU側の名前にレベルを添え、棋力の説明を2行目に出す。
const cpuColor = computed(() => (normalizedMode.value === "cpu" ? reverseColor(humanColor.value) : null));
const cpuStrengthPreset = computed(() => strengthPresetFor(searchNodes.value));
/** ロジックAIで指すLv(24級〜16級)なら、ロジックAIのLv(小数)。ほかはnull(docs/design/level-ladder-design.mdの12章)。 */
const cpuLogicLevel = computed(() => logicLevelOf(searchNodes.value));
const cpuDisplayName = computed(() => {
  // ペア将棋は、相手の2人の名前を並べる(手番の帯でだれの番かを示す)。
  if (pairGame.value && pairMatch.rivalNames.value) return pairMatch.rivalNames.value;
  // 大会では、対戦相手の棋士の名前と段位を出す。
  if (matchKind.value === "tournament" && ryuoOpponent.value) {
    // タイトル戦では、タイトルを持っている相手に段位の代わりに肩書を付ける(「○○ 竜王」)。
    const role = matchStage.value?.opponentRole;
    const rank = role && role !== "挑戦者" ? role : ryuoOpponent.value.dan;
    // 対局が終わると、棋士の1年の相手のLv(pending.level)は消える。そのときは対局で使った強さのLvを出す(「Lv.undefined」にしない)。
    const level = ryuoOpponent.value.level ?? cpuStrengthLevel();
    return level === undefined || level === null ? `${ryuoOpponent.value.name} ${rank}` : `${ryuoOpponent.value.name} ${rank} Lv.${level}`;
  }
  if (lesson.practice.value) return `${lesson.practice.value.name}（感想戦） Lv.${lesson.practice.value.level ?? ""}`;
  if (ryuoCounterOpponent.value) {
    return `${ryuoCounterOpponent.value.name} ${ryuoCounterOpponent.value.dan}（対策） Lv.${ryuoCounterOpponent.value.level}`;
  }
  // 自由対局の将棋AI(論理)は、CPUの強さの表ではなく将棋AI(論理)の名前を出す(強さは名札の下の能力Lv)。
  if (usesReasonAi.value) return REASON_OPPONENT_TEXT.name;
  const name = props.cpuPlayerName.trim() || "CPU";
  return cpuStrengthPreset.value ? `${name} Lv.${cpuStrengthPreset.value.level}` : name;
});
const cpuStrengthLabel = computed(() => (
  (matchKind.value === "tournament" && ryuoOpponent.value) || ryuoCounterOpponent.value ? ""
    : usesReasonAi.value ? `能力Lv.${reasonLevel.value}` : cpuStrengthPreset.value?.label ?? ""
));
// CPUとの対局では、プレイヤーの側の名札に、タイトル画面で入れたプレイヤー名を出す(入れていなければ先手・後手の表示名)。
// タイトル戦の防衛戦では、プレイヤーの名札にも肩書を付ける(「やこび 竜王」)。
const stageUserName = computed(() => {
  if (pairGame.value) return `${playerName.value || "あなた"}・${pairMatch.mateName.value}`;
  const role = matchStage.value?.userRole;
  return role && role !== "挑戦者" ? `${playerName.value || "あなた"} ${role}` : playerName.value;
});
const effectiveBlackPlayerName = computed(() =>
  cpuColor.value === Color.BLACK
    ? cpuDisplayName.value
    : cpuColor.value === Color.WHITE && stageUserName.value ? stageUserName.value : props.blackPlayerName,
);
const effectiveWhitePlayerName = computed(() =>
  cpuColor.value === Color.WHITE
    ? cpuDisplayName.value
    : cpuColor.value === Color.BLACK && stageUserName.value ? stageUserName.value : props.whitePlayerName,
);
/** 振り返りの詰みの問題で、相手の応手を指すまでの間。盤を触らせない。 */
const guidedMateReplyPending = ref(false);
const canMove = computed(() =>
  active.value &&
  !thinking.value &&
  !sealPending.value &&
  !sealConfirm.value &&
  !guidedMateReplyPending.value &&
  (reviewMode.value
    ? (!reviewCpuEnabled.value || record.value.position.color === humanColor.value)
    // ペア将棋の相棒の手番は、盤の手番の色がプレイヤーと同じ。
    : normalizedMode.value === "local" || (record.value.position.color === humanColor.value && !pairMatch.mateTurn.value))
);
const canUseHint = computed(() =>
  canMove.value
  && engineReady.value
  && (reviewMode.value || (hintsRemaining.value > 0 && !readOut.spent.value))
  && (!reviewMode.value || enumerateLegalMoves(record.value.position).length > 0)
);
const canUndo = computed(() =>
  active.value
  && !thinking.value
  // 封じ手を記入したら、封じ手より前に戻す手段はない(docs/design/seal-break-design.mdの2-2)。
  && !sealPending.value
  && (reviewMode.value || (undosRemaining.value > 0 && !readOut.spent.value))
  && (reviewMode.value
    ? reviewCpuEnabled.value && moveHistory.length - reviewCpuStartedAtPly.value >= 2
    : normalizedMode.value === "local" ? moveHistory.length > 0 : pairGame.value ? pairMatch.undoPlies.value > 0 : moveHistory.length >= 2)
  && (reviewMode.value || normalizedMode.value === "local" || record.value.position.color === humanColor.value)
);
/*
 * CPUの思考の進み具合。探索中だけ、読んだ局面数(nodes)と予定の局面数(target)を持つ。
 * エンジンの途中経過は読みが1段深くなるたびにしか届かないため、合間は最後の探索速度から進み具合を見積もり、
 * ゲージを滑らかに進める。見積もりは予定の99%で止め、探索が終わったら100%にする。
 */
const { cpuSearchGauge, cpuGaugePercent, startCpuGauge, updateCpuGauge, finishCpuGauge } = useCpuSearchGauge(thinking);
/** 「CPUが考えています」を出す場面か。探索しないレベルでも、流れるゲージで考え中を表す。 */
const cpuThinkingShown = computed(() => {
  if (!matchStarted.value || !thinking.value) return false;
  if (reviewMode.value) return reviewCpuEnabled.value;
  if (result.value) return false;
  return !(normalizedMode.value === "cpu" && !engineReady.value);
});
/** 狭いスマホ縦では「CPU考え中」と短く出す(途中で切れていた。stable-board-layout-design.mdの12章)。 */
const THINKING_WORDS = "が考えています…";
const statusText = computed(() => {
  if (!matchStarted.value) return "対局条件を選んでください";
  if (reviewMode.value && reviewCpuEnabled.value) {
    return thinking.value ? `${props.cpuPlayerName}${THINKING_WORDS}` : "感想戦中です";
  }
  if (reviewMode.value && measureAnalyzing.value) return "棋力を測定中です…";
  if (reviewMode.value) return "棋譜解析中です";
  if (result.value) {
    if (!result.value.winner) return "引き分け";
    return result.value.winner === Color.BLACK ? "先手の勝ち" : "後手の勝ち";
  }
  if (normalizedMode.value === "cpu" && !engineReady.value) return "やねうら王を起動中…";
  // ペア将棋は名前が長いので、短い言い方にする(スマホの欄で手数と重ならないように)。
  if (thinking.value) return pairMatch.seatName.value ? `${pairMatch.seatName.value}の番…` : `${props.cpuPlayerName}${THINKING_WORDS}`;
  // CPU対局では先手・後手ではなく「あなた」「相手」で手番を示す。
  if (cpuColor.value !== null) {
    if (record.value.position.color !== humanColor.value) return `${cpuDisplayName.value}の番です`;
    return sideToMoveInCheck.value ? "王手！ 玉を守ろう" : "あなたの番です";
  }
  const side = record.value.position.color === Color.BLACK ? "先手番です" : "後手番です";
  return sideToMoveInCheck.value ? `王手！ ${side}` : side;
});
/** 手番の側の玉に王手がかかっているか。 */
const sideToMoveInCheck = computed(() => matchStarted.value && !result.value && isSideToMoveInCheck(currentSfen.value));
/**
 * 王手がかかった瞬間に盤の上へ短く出す知らせ。駒音（強い音）と同時に、見た目でも伝える。
 * 意味の説明は最初の数回だけ添え、慣れたら「王手！」だけにする。
 */
const CHECK_EXPLAIN_LIMIT = 3;
const CHECK_EXPLAIN_KEY = "shogi-match-check-explained";
const checkCallout = ref<{ id: number; checkedIsHuman: boolean; explain: string } | null>(null);
let checkCalloutTimer: ReturnType<typeof setTimeout> | undefined;
watch(sideToMoveInCheck, (inCheck) => {
  if (!inCheck || !active.value || reviewMode.value) return;
  // 読み切りが始まった王手は、「読み切り」の帯が知らせる(2つ重ねない)。
  if (wazaCutin.value?.readOut) return;
  const checkedIsHuman = cpuColor.value === null || record.value.position.color === humanColor.value;
  let explained = 0;
  try {
    explained = Number(matchStorage?.getItem(CHECK_EXPLAIN_KEY)) || 0;
    if (explained < CHECK_EXPLAIN_LIMIT) matchStorage?.setItem(CHECK_EXPLAIN_KEY, String(explained + 1));
  } catch {
    explained = CHECK_EXPLAIN_LIMIT;
  }
  const explain = explained >= CHECK_EXPLAIN_LIMIT
    ? ""
    : checkedIsHuman
      ? "玉が狙われてるよ！ 逃げるか守ろう！"
      : "相手の玉を狙ったよ！";
  checkCallout.value = { id: Date.now(), checkedIsHuman, explain };
  if (!checkedIsHuman && cpuColor.value !== null) partnerOnCheck();
  clearTimeout(checkCalloutTimer);
  checkCalloutTimer = setTimeout(() => { checkCallout.value = null; }, explain ? 2000 : 1300);
});
onBeforeUnmount(() => clearTimeout(checkCalloutTimer));
/**
 * 振り駒の知らせ。ホームからすぐ始める対局で、盤の上に歩5枚と先後を短く出す(docs/design/game-improvement-plan.mdの1-2)。
 * 音が鳴るときは、歩を振る音(約1.9秒)のあいだ駒を揺らし、駒台に撒く音(FURIGOMA_LAND_AT)で表と裏を見せる。
 * 知らせを押すか、どちらかが指すと、振る音を止めて撒く音だけを鳴らし、すぐ結果を見せる(演出は飛ばせる)。
 * 音を消しているときは、振らずにすぐ結果を見せる(待たせない)。盤の操作は妨げない(先手ならすぐ指せる)。
 */
const FURIGOMA_SHOW_MS = 1800;
const furigomaCallout = ref<{ id: number; faces: ("fu" | "to")[]; text: string; phase: "shake" | "land" } | null>(null);
let furigomaTimer: ReturnType<typeof setTimeout> | undefined;
let furigomaShakeAudio: HTMLAudioElement | null = null;
/** 振り始めたときの手数(対局を始めて盤が初期局面に戻る変化は、指した手に数えない)。 */
let furigomaStartPly = 0;
function stopFurigomaShake() {
  furigomaShakeAudio?.pause();
  furigomaShakeAudio = null;
}
function showFurigoma(toss: ReturnType<typeof throwFurigoma>) {
  clearTimeout(furigomaTimer);
  stopFurigomaShake();
  furigomaStartPly = moveCount.value;
  furigomaShakeAudio = moveSounds.play("furigoma");
  const shaking = furigomaShakeAudio !== null;
  furigomaCallout.value = { id: Date.now(), faces: toss.faces, text: furigomaMessage(toss), phase: shaking ? "shake" : "land" };
  furigomaTimer = shaking
    ? setTimeout(() => landFurigoma(), FURIGOMA_LAND_AT)
    : setTimeout(() => { furigomaCallout.value = null; }, FURIGOMA_SHOW_MS);
}
/** 駒を撒いて、表と裏を見せる。skippedなら、振る音を止めて撒く音だけを鳴らす。 */
function landFurigoma({ skipped = false } = {}) {
  const callout = furigomaCallout.value;
  if (!callout || callout.phase !== "shake") return;
  clearTimeout(furigomaTimer);
  if (skipped) {
    stopFurigomaShake();
    moveSounds.play("furigoma-land");
  }
  // 飛ばさなかったときは、振る音がそのまま撒く音まで鳴る。
  furigomaShakeAudio = null;
  furigomaCallout.value = { ...callout, phase: "land" };
  furigomaTimer = setTimeout(() => { furigomaCallout.value = null; }, FURIGOMA_SHOW_MS);
}
// 振っているあいだに指したら(先手のプレイヤー・後手のCPU)、すぐ結果を見せる。
watch(moveCount, (ply) => {
  if (ply > furigomaStartPly) landFurigoma({ skipped: true });
});
/**
 * 大会の舞台の札(docs/design/match-stage-design.md)。大一番とタイトル戦の開幕に、どの局で何を賭けているかを盤の上に出す。
 * タイトル戦(二日制)は、1日目の終わりの手数を越えて最初にプレイヤーが指した手を封じ手にし、2日目へ進める。
 * どちらも盤の操作は妨げない(盤を触ると消える)。
 */
type StageCardKind = "opening" | "seal" | "morning" | "unseal" | "measure" | "lunch";
const stageCard = ref<{ id: number; kind: StageCardKind } | null>(null);
let stageCardTimer: ReturnType<typeof setTimeout> | undefined;
function showStageCard(kind: StageCardKind) {
  clearTimeout(stageCardTimer);
  stageCard.value = { id: Date.now(), kind };
  stageCardTimer = setTimeout(hideStageCard, STAGE_CARD_MS);
}
function hideStageCard() {
  clearTimeout(stageCardTimer);
  const kind = stageCard.value?.kind;
  stageCard.value = null;
  // 2日目の朝(docs/design/seal-break-design.mdの2-6): 「2日目の朝」の札 → 封じ手の開封の札 → 封じ手の手を盤に指す(盤を触って閉じたときも)。
  if (kind === "morning" && active.value && unsealView.value) showStageCard("unseal");
  else if ((kind === "morning" || kind === "unseal") && sealMorning.value) playSealedMove();
}
/** 対局の札の日付。封じ手の3手前から「あと○手で封じ手」、封じ手の番は「次の手が封じ手」(docs/design/seal-break-design.mdの2-1)。 */
const stageDayText = computed(() => (titleDay.value?.seal
  ? stageDayLabel(matchStage.value, Math.max(moveCount.value, stageSealPly(activePlayerColor.value)), activePlayerColor.value)
  : stageDayLabel(matchStage.value, moveCount.value, activePlayerColor.value)));
watch(moveCount, (ply, previous) => {
  const stage = matchStage.value;
  if (!stage?.twoDay || reviewMode.value || !active.value) return;
  // 待ったで戻したら、戻した手数より後の記録(封じ手も)を消す。
  if (previous !== undefined && ply < previous) updateTitleDay((day) => trimDay(day, ply));
  if (previous === ply - 1) {
    // 指したのがプレイヤーなら(指したあとは相手の手番)、考えた時間を残す。
    // 封じ手の手は、記入したときに考えた時間を残している(2日目の朝に盤に出すときは数えない)。
    if (thinkStartedAt && record.value.position.color !== humanColor.value && titleDay.value?.seal?.ply !== ply) {
      const elapsed = thinkElapsed();
      updateTitleDay((day) => noteDayThink(day, ply, elapsed));
    }
    // 休憩の札は、次に自分が指すまで(指したあとは相手の手番)。
    if (record.value.position.color !== humanColor.value) dayBreak.value = null;
    // 封じ手は、盤に出す前に記入する(confirmSeal)。前の版の流れの保存(封じ手のない局)だけ、指したあとで封じ手にする。
    if (ply === stageSealPly(activePlayerColor.value) && !titleDay.value?.seal) legacySealTitleDay(ply);
    // 勝負メシ(docs/design/title-match-day-design.mdの8章)。選ばずに指し続けたら「おまかせ」を運び、選んだ少しあとに控室が湧く。
    else if (lunchAutoDue(titleDay.value, ply)) chooseLunch(lunchMenu(stage.venue ?? "")[0], { auto: true });
    else if (lunchRushDue(titleDay.value, ply)) {
      const meal = titleDay.value?.meal ?? "";
      updateTitleDay((day) => ({ ...day, rush: true }));
      if (broadcastShown.value) showPresence("room", lunchRushLine(meal));
    }
  }
  if (record.value.position.color === humanColor.value) startThink();
  else thinkStartedAt = 0;
});

// ---- タイトル戦の二日制(docs/design/title-match-day-design.md): 1日目のまとめ・封じ手の開封・勝負メシ・観戦記
/** いまの局の記録。タイトル戦(二日制)だけ。 */
const titleDay = computed(() => (matchStage.value?.twoDay ? ryuoGame.value?.day ?? null : null));
const daySummaryOpen = ref(false);
const kansenkiShown = ref<KansenkiView | null>(null);
/** 終えた局の観戦記(結果の窓の「観戦記を読む」)。 */
const resultKansenki = ref<KansenkiView | null>(null);
/** 「お昼の休憩」の札の中身(docs/design/title-match-day-design.mdの8-1)。 */
const lunchShown = ref<ReturnType<typeof lunchCard> | null>(null);
/** 勝負メシ帳(対局場ごとの食べた回数と勝った回数)。勝った局の勝負メシは勝ちメシ(8-4)。 */
const mealBook = ref(loadMealBook(browserStorage()));
/** 終えたタイトル戦の勝ちメシ(結果の窓に出す)。 */
const resultMeal = ref<{ meal: string; venue: string } | null>(null);
/** 控室の第1候補(助言の読みの最善手)。封じ手の前の局面のものを、封じ手予想にする。 */
let roomPick: { ply: number; move: string } | null = null;
/**
 * 助言の強化・段階1(docs/design/coach-advice-expansion-design.md)の、対局ごとの記録。
 * lastInsightPly: 最善手の種類(N1)を最後に言った手数。opponentSlips・lastChancePly: 相手のミス(N5)を言った回数と手数。
 * aiStreak: AIの最善手と同じ手の連続(N10)。lastThreatAdvice: 相手の狙いを言った手数と、その狙いの手(N10)。
 * matchWeaknessKinds: 対局の始めにあった弱点(N8)。mateRun: 勝ちの詰みを最初に言った手数と手数(自分で詰ませたときのほめ言葉)。
 */
let lastInsightPly = Number.NEGATIVE_INFINITY;
/** 終盤の方針(N3)の攻め合い・守りの一言を最後に言った手数(教える助言の間隔。詰めろの一言は毎回)。 */
let lastPolicyPly = Number.NEGATIVE_INFINITY;
/** この対局で言った格言(N6)と大会の物語(N9)の種類。1局に1回ずつ。 */
let saidProverbs: string[] = [];
let saidStories: string[] = [];
/** 大会の物語(N9)で、逆転を見るための前の手番の形勢。 */
let storyPreviousScore: { type: "cp" | "mate"; value: number } | null = null;
let opponentSlips = 0;
let lastChancePly = -1;
let aiStreak = 0;
let lastThreatAdvice: { ply: number; move: string } | null = null;
let matchWeaknessKinds: string[] = [];
let mateRun: { ply: number; plies: number } | null = null;
/** 30手目を過ぎて最初に読んだ形勢(プレイヤーから見た評価値)。序盤の弱点を乗り越えたかに使う(N8)。 */
let standing30: number | null = null;
/** 終局の画面に添える、弱点を乗り越えた・自分で詰ませたの一言。 */
let finishInsightLine = "";
function resetInsightState() {
  lastInsightPly = Number.NEGATIVE_INFINITY;
  lastPolicyPly = Number.NEGATIVE_INFINITY;
  saidProverbs = [];
  saidStories = [];
  storyPreviousScore = null;
  recentTalk.value = [];
  opponentSlips = 0;
  lastChancePly = -1;
  aiStreak = 0;
  lastThreatAdvice = null;
  matchWeaknessKinds = [];
  mateRun = null;
  standing30 = null;
  finishInsightLine = "";
}

/**
 * 対局の始めに、前の対局の弱点を一言(N8)。ふつうの対局と大会で、助言がなしでも棋力測定でもないとき。
 * 同じ弱点は、WEAKNESS_REMIND_GAMES局のあいだ繰り返さない(しつこくしない)。
 */
function announceWeakness() {
  const weaknesses = normalizedMode.value === "cpu" && (matchKind.value === "normal" || matchKind.value === "tournament")
    ? detectWeaknesses(playInsight.value.games)
    : [];
  matchWeaknessKinds = weaknesses.map(({ kind }) => kind);
  if (!weaknesses.length || coachLevel.value === "off" || measureMode.value || reviewMode.value) return;
  const gameCount = playInsight.value.games.length;
  const reminders = loadWeaknessReminders(browserStorage());
  const line = weaknessReminder(weaknesses, reminders, gameCount);
  if (!line) return;
  saveWeaknessReminders(browserStorage(), { ...reminders, [line.kind]: gameCount });
  showCoachAdvice({ key: line.key, text: line.text });
}
function updateTitleDay(change: (day: ReturnType<typeof emptyDay>) => ReturnType<typeof emptyDay>) {
  const game = ryuoGame.value;
  if (!game?.day) return;
  ryuoGame.value = { ...game, day: change(game.day) };
}
function resetTitleDay() {
  roomPick = null;
  moveSeconds = [];
  lastMoveAt = Date.now();
  lastMyRelayKey.value = "";
  daySummaryOpen.value = false;
  kansenkiShown.value = null;
  resultKansenki.value = null;
  lunchShown.value = null;
  resultMeal.value = null;
  dayBreak.value = null;
  startThink();
}
// 考えた時間(手番が来てから指すまで)。画面を隠しているあいだは数えない。
let thinkStartedAt = 0;
let thinkHiddenAt = 0;
let thinkHiddenMs = 0;
function startThink() {
  thinkStartedAt = Date.now();
  thinkHiddenMs = 0;
  thinkHiddenAt = typeof document !== "undefined" && document.hidden ? thinkStartedAt : 0;
}
function thinkElapsed() {
  const now = Date.now();
  return Math.max(0, now - thinkStartedAt - thinkHiddenMs - (thinkHiddenAt ? now - thinkHiddenAt : 0));
}
function onThinkVisibility() {
  if (!thinkStartedAt) return;
  if (document.hidden) thinkHiddenAt = Date.now();
  else if (thinkHiddenAt) {
    thinkHiddenMs += Date.now() - thinkHiddenAt;
    thinkHiddenAt = 0;
  }
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", onThinkVisibility);
onBeforeUnmount(() => {
  if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onThinkVisibility);
});
/** タイトル戦の1日目のまとめに、手番ごとの勝率(中継と同じ式)を残す。 */
function noteTitleDayRate(score: EngineEvaluation | null) {
  const rate = playerWinRate(score);
  if (rate === null || !titleDay.value) return;
  updateTitleDay((day) => noteDayRate(day, moveHistory.length, rate * 100));
}
/** ply手目の手の言葉(▲4五歩)。usiは、その手数で指した手(か、指さなかった予想の手)。 */
function dayMoveText(ply: number, usi: string) {
  if (!usi || ply < 1) return "";
  try {
    const texts = formatHintPrincipalVariation([...moveHistory.slice(0, ply - 1), usi], matchInitialSfen.value, ply).split(" → ");
    return texts.length === ply ? `${ply % 2 === 1 ? "▲" : "△"}${texts[ply - 1]}` : "";
  } catch {
    return "";
  }
}
const dayFormation = (color: Color) => {
  const text = formationTextForColor(color);
  return text === UNDETERMINED_FORMATION ? "" : text;
};
/**
 * 封じ手を記入する(docs/design/seal-break-design.mdの2-2)。手は盤に出さず(moveHistoryに入れず)、pendingで控える。
 * 予想・駒の損得・戦型は記入の直前の局面で残し、勝負メシを選んでいなければ1品目にする。考えた時間もここで残す。
 */
function sealTitleDay(ply: number, move: string) {
  const predicted = roomPick && roomPick.ply === ply - 1 ? roomPick.move : "";
  const venue = matchStage.value?.venue ?? "";
  const elapsed = thinkStartedAt ? thinkElapsed() : 0;
  updateTitleDay((day) => noteDayThink({
    ...day,
    meal: day.meal || lunchMenu(venue)[0],
    seal: { ply, move, predicted, material: playerMaterialBalance(), black: dayFormation(Color.BLACK), white: dayFormation(Color.WHITE), pending: true },
    sealBreak: "card",
  }, ply, elapsed));
}
/** 前の版の流れで、封じ手の手がもう盤に出ている局(封じ手を記入せずに越えたとき)。休憩はせず、記録だけ残す。 */
function legacySealTitleDay(ply: number) {
  const move = moveHistory[ply - 1] ?? "";
  const predicted = roomPick && roomPick.ply === ply - 1 ? roomPick.move : "";
  const venue = matchStage.value?.venue ?? "";
  updateTitleDay((day) => ({
    ...day,
    meal: day.meal || lunchMenu(venue)[0],
    seal: { ply, move, predicted, material: playerMaterialBalance(), black: dayFormation(Color.BLACK), white: dayFormation(Color.WHITE), pending: false },
  }));
}
/** 封じ手の番(二日制で、プレイヤーの手番で、次の手が封じ手。docs/design/seal-break-design.mdの2-1)。 */
const sealTurn = computed(() => Boolean(
  matchStage.value?.twoDay && titleDay.value && !titleDay.value.seal && active.value && !result.value && !reviewMode.value
  && normalizedMode.value === "cpu" && record.value.position.color === humanColor.value
  && moveCount.value + 1 === stageSealPly(activePlayerColor.value),
));
/** 封じ手の記入の確認(指した手を盤に出す前)。 */
const sealConfirm = ref<{ usi: string; text: string } | null>(null);
/** 封じ手を記入して、まだ盤に出していない(休憩・2日目の朝のあいだ)。盤は動かさない。 */
const sealPending = computed(() => Boolean(titleDay.value?.seal?.pending) && active.value && !result.value && !reviewMode.value);
/** 休憩の画面の段(保存の値。なければ封じ手の札から)。 */
const sealBreakStep = computed<"card" | "summary" | "novel" | "ready">(() => {
  const step = titleDay.value?.sealBreak;
  return step === "summary" || step === "novel" || step === "ready" ? step : "card";
});
/** 休憩の画面(戻る操作で段を進める)。 */
const sealBreakView = ref<{ goBack: () => boolean } | null>(null);
/** 2日目の朝の札を出しているあいだ(休憩の画面を閉じて、封じ手を盤に出すまで)。 */
const sealMorning = ref(false);
/** 休憩の画面を出すとき(封じ手のあと、2日目を始めるまで)。 */
const sealBreakShown = computed(() => sealPending.value && !sealMorning.value);
const SEAL_TURN_LINE = "この手は封筒にしまうよ！ 相手は一晩考えるから、じっくり選んでね！";
// 封じ手の番になったら、やこび姫が一言(助言が「なし」でも、進行の知らせなので出す)。
watch(sealTurn, (now) => {
  if (!now) return;
  if (coachLevel.value === "off") guideText.value = SEAL_TURN_LINE;
  else showCoachAdvice({ key: "seal-turn", text: SEAL_TURN_LINE });
});
/** 封じ手の番に盤で指した手は、盤に出す前に確認する。合法でなければ何もしない。 */
function askSeal(usi: string) {
  const position = record.value.position.clone();
  const move = position.createMoveByUSI(usi);
  if (!move || !position.isValidMove(move)) return;
  sealConfirm.value = { usi, text: dayMoveText(moveCount.value + 1, usi) || usi };
}
/** 封じる。手は盤に出さず、CPU・助言の読み・時計を止めて、休憩の画面へ。 */
function confirmSeal() {
  const pending = sealConfirm.value;
  sealConfirm.value = null;
  if (!pending || !sealTurn.value) return;
  sealTitleDay(moveCount.value + 1, pending.usi);
  matchGeneration += 1;
  if (cpuTimer) clearTimeout(cpuTimer);
  cpuTimer = undefined;
  if (assistSearchControl.interrupt() || cpuSearchRunning) engine?.stop();
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  thinking.value = false;
  dayBreak.value = null;
  hideStageCard();
  persistMatchState();
}
/** 休憩の画面の段が進んだ(保存して、リロードしてもそこから)。 */
function setSealBreakStep(step: "card" | "summary" | "novel" | "ready") {
  if (!titleDay.value?.seal?.pending) return;
  updateTitleDay((day) => ({ ...day, sealBreak: step }));
  persistMatchState();
}
/** 2日目を始める: 「2日目の朝」の札 → 開封の札 → 封じ手を盤に指す(docs/design/seal-break-design.mdの2-6)。 */
function startSecondDay() {
  if (!sealPending.value) return;
  setSealBreakStep("ready");
  sealMorning.value = true;
  showStageCard("morning");
}
/** 封じ手の手を盤に指し、CPUの手番から続ける。 */
function playSealedMove() {
  const seal = titleDay.value?.seal;
  sealMorning.value = false;
  if (!seal?.pending) return;
  updateTitleDay((day) => ({ ...day, seal: day.seal ? { ...day.seal, pending: false } : day.seal, sealBreak: "" }));
  onPlayerMove(seal.move);
}
/** 休憩の画面から中断する(休憩の画面ごと保存してホームへ。再開すると④に戻る)。 */
function suspendAtSealBreak() {
  setSealBreakStep("ready");
  suspendMatch();
}
/** 休憩の画面のやこび姫の助言(1日目の総評・2日目の方針・励まし)。 */
const sealBreakAdvice = computed(() => {
  const day = titleDay.value;
  const seal = day?.seal;
  if (!day || !seal?.pending) return [];
  const rates = day.rates.filter(([ply]) => ply <= seal.ply);
  const start = rates.find(([ply]) => ply >= 20) ?? rates[0];
  return sealAdvice({ rate: rates.at(-1)?.[1] ?? null, startRate: start?.[1] ?? null, material: seal.material });
});
/**
 * 棋士の1年の台本(最初に読むJSに入れない。docs/structure-review.mdの7-1)。二日制の対局が始まったら先に読んでおき、
 * 封じ手の夜に待たせない。読めなかったら、休憩の画面を開いたときにもう一度読む。
 */
const proYearScenes = shallowRef<typeof import("../../core/pro-year/pro-year-scenes.mjs") | null>(null);
const proYearTwoDay = computed(() => Boolean(matchStage.value?.twoDay) && tournamentEventOf(ryuoGame.value?.event) === "pro-year");
watch([proYearTwoDay, sealBreakShown], async ([needed]) => {
  if (!needed || proYearScenes.value) return;
  try {
    proYearScenes.value = await import("../../core/pro-year/pro-year-scenes.mjs");
  } catch (error) {
    onLazyLoadError(error);
  }
}, { immediate: true });
/**
 * 休憩の画面にはさむノベルの場面(docs/design/seal-break-design.mdの2-5)。いまは棋士の1年の二日制の番勝負だけ(星でリード・タイ・カド番)。
 * 相手が羽音・善彦なら相手ごとの夜(docs/design/pro-year-design.mdの22-3の3。羽音は応援の電話をかけてこない)。
 * 竜王戦・名人戦の大会は、まだ出さない(同じ口で、あとで足せる)。
 */
const sealBreakScene = computed(() => {
  const stage = matchStage.value;
  if (!sealBreakShown.value || !stage?.twoDay || !proYearTwoDay.value || !proYearScenes.value) return null;
  const marks = stage.marks ?? [];
  const series = {
    winsUser: marks.filter((mark: string) => mark === "win").length,
    winsOpponent: marks.filter((mark: string) => mark === "loss").length,
    need: stage.need ?? 0,
  };
  const pending = proYearState.value?.pending ?? null;
  const proYearSeed = `${stage.eventText ?? ""}:${proYearState.value?.fy ?? ""}`;
  const sceneId = proYearSealSceneId({
    ...series,
    // 保持者として指す防衛戦は、受けて立つ側の夜(docs/design/pro-year-design.mdの20-3の3)。
    defense: Boolean(stage.sides?.some((side: { you: boolean; role: string }) => side.you && side.role !== "挑戦者")),
    rival: proYearRival(ryuoOpponent.value),
    // 同じ場合が続く夜は、局ごとに次の台本へ(docs/design/pro-year-design.mdの31-3)。種は棋戦と年度。
    seed: proYearSeed,
    // 番勝負の中の流れ(2連敗・2連勝して迎えた夜。32-3)。
    recent: marks.map((mark: string) => mark === "win"),
  });
  const role = stage.sides?.find((side: { you: boolean; role: string }) => !side.you && side.role !== "挑戦者")?.role
    ?? stage.sides?.find((side: { you: boolean; role: string }) => side.you)?.role ?? "";
  const title = role === "挑戦者" ? "" : role;
  return proYearScenes.value.proYearScene(sceneId, {
    playerName: playerName.value,
    momokaCall: momokaCallName(playerProfile.value),
    vars: { title, series: sealSeriesText({ ...series, title }), scenery: sceneryText(pending?.date ?? "", `${proYearSeed}:${series.winsUser + series.winsOpponent}`) },
  });
});
/** 休憩の画面の封じ手の札(封筒・控室の予想)。 */
const sealBreakCard = computed(() => (sealBreakShown.value
  ? { predicted: unsealView.value?.predicted ?? "", event: `${matchStage.value?.eventText ?? ""} ${matchStage.value?.shortLabel ?? matchStage.value?.label ?? ""}`.trim() }
  : null));
/** 控室の顔ぶれ(立会人・解説・観戦記者)。名簿の架空の棋士から選ぶ。 */
const dayMembers = computed(() => roomMembers({
  roster: ryuoRoster.value,
  opponentId: ryuoGame.value?.opponentId ?? "",
  oshiId: ryuoOshi.value?.id ?? null,
  seed: `${matchStage.value?.eventText ?? ""}:${matchStage.value?.label ?? ""}`,
}));
const unsealView = computed(() => {
  const seal = titleDay.value?.seal;
  if (!seal) return null;
  const witness = dayMembers.value.witness;
  const predicted = seal.predicted ? dayMoveText(seal.ply, seal.predicted) : "";
  return {
    ...unsealCard({ witness: witness ? `${witness.name}${witness.dan}` : "", moveText: dayMoveText(seal.ply, seal.move), predictedText: predicted }),
    predicted,
  };
});
/**
 * 勝負メシの札。20手を越えたら出し、選ぶか、選ばずに6手たって「おまかせ」になるまで出す。
 * 前にこの対局場で勝った品(勝ちメシ)には★を付ける(ゲン担ぎ。docs/design/title-match-day-design.mdの8-4)。
 */
const lunchOffer = computed(() => {
  const day = titleDay.value;
  if (!day || day.meal || day.seal || !active.value || result.value || moveCount.value <= LUNCH_PLY) return null;
  const venue = matchStage.value?.venue ?? "";
  const wins = winningMeals(mealBook.value, venue);
  return lunchMenu(venue).map((meal) => ({ meal, win: wins.includes(meal) }));
});
/**
 * 勝負メシを選んだとき(8-1)。盤の上に「お昼の休憩」の札、やこび姫の料理の一言、中継の1行に相手の一言。強さには効かない。
 * autoは、選ばずに指し続けて「おまかせ」(1品目)を運ぶとき。
 */
function chooseLunch(meal: string, { auto = false }: { auto?: boolean } = {}) {
  const venue = matchStage.value?.venue ?? "";
  const opponent = ryuoOpponent.value;
  const theirMeal = opponent ? opponentMeal(venue, opponent.id) : "";
  updateTitleDay((day) => ({ ...day, meal, mealAt: moveHistory.length }));
  lunchShown.value = lunchCard({
    meal, auto, opponentMeal: theirMeal, opponentName: opponent ? `${opponent.name}${opponent.dan ?? ""}` : "",
  });
  showStageCard("lunch");
  dayBreak.value = "lunch";
  if (coachLevel.value !== "off") showCoachAdvice({ key: "lunch-meal", text: lunchCoachLine(meal, { auto }) });
  if (opponent && theirMeal) showPresence("speech", `${opponent.name}「${lunchOpponentLine(theirMeal, opponentVoice(opponent))}」`);
  persistMatchState();
}
/** 午後(勝負メシを選んでから封じ手まで)の最初の好手のほめ言葉に「○○パワーだね！」を添える(8-3)。 */
function withMealPower<T extends { key: string; text: string } | null>(praise: T): T {
  const day = titleDay.value;
  if (!praise || !praise.key.startsWith("praise-") || !day || !mealPowerDue(day)) return praise;
  updateTitleDay((current) => ({ ...current, power: true }));
  return { ...praise, text: `${praise.text} ${mealPowerLine(day.meal)}` };
}
/** タイトル戦の1局の勝負メシを勝負メシ帳に残す。勝った局は勝ちメシとして結果の窓に出す(8-4)。 */
function recordTitleMeal(win: boolean) {
  const stage = matchStage.value;
  const meal = titleDay.value?.meal ?? "";
  resultMeal.value = null;
  if (!stage?.twoDay || !meal) return;
  mealBook.value = saveMealBook(browserStorage(), noteMealBook(mealBook.value, { venue: stage.venue, meal, win }));
  if (win) resultMeal.value = { meal, venue: stage.venue };
}
/**
 * 休憩のふりかえり(docs/design/title-match-day-design.mdの9章)。昼休み(勝負メシのあと)は「午前のふりかえり」(いまの局面まで)、
 * 封じ手のあとは「1日目のまとめ」(封じ手まで)。どちらも、盤で1手ずつ戻して見られる(局面・指し手・形勢が動いたところ)。
 */
const daySummaryView = computed<DaySummaryView | null>(() => {
  const day = titleDay.value;
  const stage = matchStage.value;
  const seal = day?.seal;
  if (!day || !stage || (!seal && !day.meal)) return null;
  void moveCount.value;
  const lunch = !seal;
  const untilPly = seal ? seal.ply : moveHistory.length;
  const summary = daySummary({ day, untilPly });
  const you = playerDisplayName(playerName.value);
  const opponentName = ryuoOpponent.value?.name ?? "相手";
  const theirMeal = opponentMeal(stage.venue, ryuoGame.value?.opponentId ?? "");
  const longest = summary.longest;
  const longestText = longest ? `${longest.ply}手目 ${dayMoveText(longest.ply, moveHistory[longest.ply - 1] ?? "")}` : "";
  const black = seal ? seal.black : dayFormation(Color.BLACK);
  const white = seal ? seal.white : dayFormation(Color.WHITE);
  const material = seal ? seal.material : playerMaterialBalance();
  return {
    title: lunch ? "午前のふりかえり" : "1日目のまとめ",
    heading: `${stage.eventText} ${stage.shortLabel ?? stage.label}・${lunch ? `昼休み（${untilPly}手まで）` : `封じ手まで${untilPly}手`}`,
    venue: stage.venue,
    rate: summary.rate,
    points: ratePoints(summary.rates, untilPly),
    formationText: black && white ? `先手 ${black} 対 後手 ${white}` : lunch ? "まだ定まっていない（力戦か駒組みの途中）" : "定跡を離れた力戦",
    materialText: `あなたから見て ${materialLabel(material).text}`,
    thinkText: `合計 ${thinkText(summary.thinkTotal)}${longest && longest.ms >= 30000 ? `・いちばん長いのは${longestText}（${thinkText(longest.ms)}）` : ""}`,
    mealText: day.meal ? `あなた ${day.meal}・${opponentName}さん ${theirMeal}` : "",
    voices: roomVoices({
      summary, members: dayMembers.value, userColor: activePlayerColor.value, formations: { black, white },
      material, userName: you, opponentName, meal: day.meal, opponentMeal: theirMeal, longestText, moment: lunch ? "lunch" : "seal",
    }),
    sealText: seal ? dayMoveText(seal.ply, seal.move) : "",
    predictedText: seal ? unsealView.value?.predicted ?? "" : "",
    review: dayReview(untilPly, day.rates),
  };
});
/** ふりかえりの盤: 0手目からuntilPly手目までの局面と指し手、形勢が動いたところ(見どころ)。 */
function dayReview(untilPly: number, rates: Array<[number, number]>): DayReviewView {
  const line = createGameRecord(matchInitialSfen.value);
  const sfens = [line.position.sfen];
  const moves: DayReviewView["moves"] = [];
  for (const usi of moveHistory.slice(0, untilPly)) {
    if (!appendUsiMove(line, usi)) break;
    sfens.push(line.position.sfen);
    const entry = line.moves.at(-1);
    moves.push({ usi, text: entry?.displayText ?? "" });
  }
  const highlights = dayHighlights(rates, untilPly).filter(({ to }) => to <= moves.length).map(({ from, to, delta }) => ({
    ply: to,
    label: `${from === to ? `${to}手目` : `${from}〜${to}手目`} ${moves[to - 1]?.text ?? ""}`,
    delta: Math.round(delta),
  }));
  const flip = activePlayerColor.value === "white";
  return {
    sfens, moves, highlights, flip,
    blackName: flip ? ryuoOpponent.value?.name ?? "先手" : playerDisplayName(playerName.value),
    whiteName: flip ? playerDisplayName(playerName.value) : ryuoOpponent.value?.name ?? "後手",
  };
}
/**
 * 休憩の札(昼休み・2日目の朝)。休憩のあいだ(次に自分が指すまで)だけ、補助の欄で「ふりかえる」を勧める。
 * 押さずに指してもよい(札は消える)。いつでも対局の札の日付のボタンから開ける。
 */
const dayBreak = ref<null | "lunch" | "seal">(null);
const dayBreakOffer = computed(() => (
  dayBreak.value && titleDay.value && active.value && !result.value && !reviewMode.value && !lunchOffer.value ? dayBreak.value : null
));
/** 舞台の札がない局の観戦記に書く大会の名前。 */
const TOURNAMENT_EVENT_TEXT: { [event in TournamentEvent]: string } = { ryuo: "竜王戦", meijin: "名人戦", shoreikai: "奨励会", kenshukai: "研修会", team: "団体戦", "pro-year": "棋士の1年", today: "竜王戦", pair: "ペア将棋", weekly: "今週のお祭り", gonin: "五人抜き", friendly: "非公式戦" };
/**
 * 大会の対局の観戦記を書く(やこびノートの「大会」で読み返せる)。タイトル戦(二日制)は1日目のまとめと封じ手つきの観戦記、ほかの対局は短い観戦記
 * (docs/design/mate-finish-design.md)。詰ませて勝ったら、最後の寄せを書く。
 */
function writeTournamentKansenki(win: boolean, plies: number, reason = "") {
  const game = ryuoGame.value;
  if (!game || game.practice) return;
  // 舞台の札がない局(前の版で始めた局・期の途中から戻した局)でも、大会の名前と回戦で必ず書く。
  const stage = matchStage.value ?? game.stage ?? null;
  const eventText = stage?.eventText || TOURNAMENT_EVENT_TEXT[tournamentEventOf(game.event)];
  const venue = stage?.venue ?? "";
  const day = stage?.twoDay ? titleDay.value : null;
  const marks = [...(stage?.marks ?? []), win ? "win" : "loss"];
  const wins = marks.filter((mark) => mark === "win").length;
  // 名人戦の節目(meijin-milestone.mjs)は、竜王戦と同じ種類の名前を使うので、大会で言い分ける。
  const todayMeijin = todayGame.value && todayMatch.state.value?.last?.event === "meijin";
  const meijin = todayMeijin || tournamentEventOf(game.event) === "meijin";
  const decided = (!meijin || todayMeijin) && finishMilestone?.kind === "crown" ? `${meijin ? "名人" : "竜王"}${finishMilestone.seal === "防衛" ? "防衛" : "獲得"}`
    : finishCrowned ? (stage?.userRole === "名人" ? "名人防衛" : "名人獲得") : "";
  const label = stage?.shortLabel ?? stage?.label ?? game.label;
  const mate = win && finishMate.value ? { plies: finishMate.value.plies, from: finishMate.value.from } : null;
  const readOutFrom = win ? readOut.win.value?.from ?? 0 : 0;
  const moveText = (ply: number) => dayMoveText(ply, moveHistory[ply - 1] ?? "");
  const formations = { black: dayFormation(Color.BLACK), white: dayFormation(Color.WHITE) };
  // 新聞の記事の材料(docs/design/mate-finish-design.mdの6章): 棋譜・終わり方・相手(CPU)が気づかなかったことのある手数・相手の段と得意戦法。
  const opponent = ryuoOpponent.value as { dan?: string; style?: { label?: string } | null } | null;
  const story = {
    moves: [...moveHistory], initialSfen: matchInitialSfen.value, reason, seed: `${game.opponentId}:${Date.now()}`,
    oversights: Object.entries(cpuNotes).filter(([, notes]) => notes?.length).map(([ply]) => Number(ply)),
    opponentDan: opponent?.dan ?? "", opponentStyle: opponent?.style?.label ?? "",
    rates: climax.rates(), reversal: climax.reversal(), name: climax.name.value,
    studyText: [opponentMemory, rivals].map(({ article }) => article(win, { user: playerDisplayName(playerName.value), opponent: ryuoOpponent.value?.name ?? "相手" })).join(""),
  };
  if (!stage?.twoDay || !day) {
    // 番勝負(三番勝負など)のときだけ星を書く。ふつうの1局は、節目の言葉(「6組優勝」など)を書く。
    const milestoneText = ["group", "promote"].includes(finishMilestone?.kind ?? "") ? finishMilestone!.title.replace(/！$/, "")
      : finishMilestone?.kind === "challenger" ? (meijin ? "名人挑戦" : "竜王挑戦") : "";
    const text = writeGameKansenki({
      eventText, label, venue, userName: playerDisplayName(playerName.value),
      opponentName: ryuoOpponent.value?.name ?? "相手", userColor: activePlayerColor.value, formations,
      win, plies, decided: decided || (win ? milestoneText : ""), score: stage?.marks?.length ? `${wins}勝${marks.length - wins}敗` : "",
      moveText, mate, readOutFrom, ...story,
    });
    const entry = { id: `${eventText}:${label}:${Date.now()}`, at: Date.now(), eventText, label, venue, win, ...text };
    saveKansenki(browserStorage(), entry);
    resultKansenki.value = entry;
    return;
  }
  const text = writeKansenki({
    eventText, label, venue, userName: playerDisplayName(playerName.value),
    opponentName: ryuoOpponent.value?.name ?? "相手", userColor: activePlayerColor.value,
    formations, day,
    opponentMeal: opponentMeal(stage.venue, game.opponentId),
    sealText: day.seal ? dayMoveText(day.seal.ply, day.seal.move) : "",
    predictedText: unsealView.value?.predicted ?? "",
    win, plies, decided, score: `${wins}勝${marks.length - wins}敗`,
    moveText, mate, readOutFrom, ...story,
  });
  const entry = { id: `${eventText}:${label}:${Date.now()}`, at: Date.now(), eventText, label, venue, win, ...text };
  saveKansenki(browserStorage(), entry);
  resultKansenki.value = entry;
}
onBeforeUnmount(() => clearTimeout(stageCardTimer));
/*
 * 大会の秒読みの演出(エントリー設定の「秒読みの演出」。docs/design/tournament-match-presence-design.mdの7章)。
 * プレイヤーの手番だけ、自分の名札に残り秒の輪を出す。閃き・図鑑・開幕の札のあいだは止め、0秒でも負けにはしない。
 */
/*
 * 大会の対局の持ち時間(docs/design/tournament-match-presence-design.mdの15章)。名札の横の時計。
 * プレイヤーの時計は実際の時間で減り、相手の時計は考えているあいだ早送りで減る。相手は残り時間で手が荒くなる。
 */
const matchClock = useMatchClock({
  running: () => active.value && !result.value && !reviewMode.value && normalizedMode.value === "cpu" && matchKind.value === "tournament",
  humanSide: () => (humanColor.value === Color.BLACK ? "black" : "white"),
  sideToMove: () => (record.value.position.color === Color.BLACK ? "black" : "white"),
  moveCount: () => moveCount.value,
  paused: () => guidedMateReplyPending.value || dexFromMatch.value || dexShelfOpen.value || Boolean(stageCard.value) || daySummaryOpen.value
    || sealPending.value || Boolean(sealConfirm.value),
  character: () => (ryuoGame.value ? ryuoOpponent.value?.character ?? null : null),
});
const matchClocks = computed(() => (matchKind.value === "tournament" ? matchClock.clocks.value : null));
/** 相手が秒読みに入ったことを、1局に1回だけ言う。 */
let cpuByoyomiAnnounced = false;
const CPU_BYOYOMI_LINE = "相手が秒読みに入ったよ！ ここからは手が荒れやすいチャンス！";
/** 棋風のない相手に、持ち時間の重圧だけを効かせるための空の棋風。 */
const NO_CHARACTER = { attack: 0, traits: [] };
const { byoyomiState } = useByoyomi({
  // 持ち時間を使い切ったら、その大会の秒読みの秒数で輪を出す。持ち時間のあいだは、エントリー設定の「秒読みの演出」。
  seconds: () => (matchKind.value !== "tournament" ? 0
    : matchClock.playerByoyomi.value && matchClock.rule.value ? matchClock.rule.value.byoyomi
      : byoyomiSeconds(tournamentSeasonOf(ryuoGame.value)?.settings)),
  shown: () => active.value && !result.value && !reviewMode.value && normalizedMode.value === "cpu"
    && record.value.position.color === humanColor.value,
  paused: () => thinking.value || guidedMateReplyPending.value || dexFromMatch.value || dexShelfOpen.value || Boolean(stageCard.value)
    || daySummaryOpen.value || sealPending.value || Boolean(sealConfirm.value),
  turnKey: () => moveCount.value,
  play: (kind) => moveSounds.play(kind),
});
const playerCountdown = computed(() => (
  byoyomiState.value ? { color: humanColor.value === Color.BLACK ? "black" as const : "white" as const, ...byoyomiState.value } : null
));
function furigomaPieceUrl(face: "fu" | "to") {
  const name = face === "fu" ? "black_pawn" : "black_prom_pawn";
  return `${props.assetBaseUrl.replace(/\/$/, "")}/piece/${pregamePieceThemeId.value}/${name}.webp`;
}
onBeforeUnmount(() => {
  clearTimeout(furigomaTimer);
  stopFurigomaShake();
});
/**
 * 終局の画面に添える一言(N8・N10)。勝ったとき、前の対局の弱点を乗り越えたか、閃きを使わずに自分で詰ませたか。
 * 助言が「なし」のときと、二人で指したときは添えない。
 */
function finishInsightFor(matchResult: MatchResult) {
  if (normalizedMode.value !== "cpu" || coachLevel.value === "off" || matchResult.winner !== humanColor.value) return "";
  const checkmate = matchResult.reason === "checkmate";
  const overcome = weaknessOvercomeLine(matchWeaknessKinds, { won: true, checkmate, standing30 });
  if (overcome) return overcome;
  const lastMoveByPlayer = playerMoveFlair?.historyLength === moveHistory.length;
  if (!checkmate || !lastMoveByPlayer || playerMoveFlair?.fromHint) return "";
  const readThrough = mateRun && moveHistory.length - mateRun.ply === mateRun.plies ? mateRun.plies : 0;
  return selfMatePraise(readThrough);
}

const resultPresentation = computed(() => {
  if (!result.value) return null;
  const loser = result.value.winner === Color.BLACK ? "後手" : "先手";
  const finalMove = formatFinalMove(result.value);
  const prefix = finalMove
    ? `${finalMove}まで${result.value.moveCount}手で`
    : `${result.value.moveCount}手で`;
  const detail = ({
    checkmate: `${prefix}${loser}の詰み`,
    resignation: `${prefix}${loser}投了`,
    repetition: `${prefix}千日手成立`,
    "perpetual-check": `${prefix}${loser}の反則負け（連続王手の千日手）`,
  } as const)[result.value.reason];
  const handicap = props.handicapName.trim()
    || learningStartLabel.value
    || (matchInitialSfen.value === STANDARD_SFEN ? "平手" : "その他");
  const common = {
    detail,
    handicap,
    opponent: [cpuDisplayName.value, cpuStrengthLabel.value].filter(Boolean).join(" "),
    blackFormations: formationNamesFromState(formationState.value, "black").join("・") || "未判定",
    whiteFormations: formationNamesFromState(formationState.value, "white").join("・") || "未判定",
  };
  if (!result.value.winner) {
    return {
      tone: "draw",
      title: "引き分け",
      cheer: "",
      ...common,
    };
  }
  if (normalizedMode.value === "local") {
    return {
      tone: "victory",
      title: result.value.winner === Color.BLACK ? "先手勝利" : "後手勝利",
      cheer: "",
      ...common,
    };
  }
  const playerWon = result.value.winner === humanColor.value;
  // 負けたときは責めずに次にすることを、指し直して勝ったときは何を越えたかを一言添える。
  const retried = [RETRY_START_LABEL, LESSON_START_LABEL].includes(learningStartLabel.value);
  return playerWon
    ? { tone: "victory", title: "勝利", cheer: retried ? "さっきの分かれ道、みごと乗り越えたね！" : finishInsightLine, ...common }
    : { tone: "defeat", title: "敗北", cheer: climax.name.value && !quietResult.value ? "" : "どこが分かれ目だったか、一緒に振り返ろう！", ...common };
});

/** 終局画面の「次の目標」。レーティングが動いた対局(平手の自由対局と竜王戦)だけ出す。 */
const resultNextGoal = computed(() => (ratingChange.value ? nextRatingGoal(ratingState.value.rating) : null));
/** この対局で級・段の目安が上がったら、その名前。 */
const resultGradeUp = computed(() => {
  const change = ratingChange.value;
  if (!change || change.after <= change.before) return "";
  const labelOf = (rating: number) => CPU_STRENGTH_PRESETS.find(({ level }) => level === recommendedLevel(rating))?.label ?? "";
  const after = labelOf(change.after);
  return after !== labelOf(change.before) ? gradeName(after) : "";
});
/**
 * 勝ったときの次の一歩(core/home/play-coach.mjsのresultNextStep)。平手の通常対局で勝ったら1つ上、香落ちで勝ったら平手。
 * 終盤戦・敗着の前から(学習対局の局面から)は今のまま「もう一局」。
 */
const resultNextStep = computed(() => {
  if (!result.value?.winner || result.value.winner !== humanColor.value || ryuoGame.value) return null;
  const level = cpuStrengthLevel();
  // 立て直しの駒落ち(香落ち・飛車落ち)で勝ったら、次は平手で。
  const retryHandicap = matchKind.value === "learning" && learningStartType.value === "handicap" && learningHandicapGiver.value === "cpu"
    ? ({ lance: "香落ち", rook: "飛車落ち" } as { [id: string]: string })[learningHandicapId.value] ?? ""
    : "";
  const rated = Boolean(ratingChange.value);
  // Lv0(練習相手)は、平手の通常対局のときだけ、勝ったら24級(Lv1)へ(学習対局のLv0は今のまま)。
  if (level === 0 && !retryHandicap && matchKind.value !== "normal") return null;
  return resultNextStepFor({
    won: true, rated, level, handicapLabel: retryHandicap, firstWin: rated && level !== undefined && (ratingState.value.levels?.[level]?.wins ?? 0) === 1,
  });
});
/** 初めて勝った自由対局のあとは、1つ上の相手より先に竜王戦を勧める(core/home/first-steps.mjs)。 */
const resultTournamentInvite = computed(() => props.showHome && !ryuoGame.value && isFirstWinInvite({
  won: Boolean(result.value?.winner) && result.value?.winner === humanColor.value, rated: Boolean(ratingChange.value),
  wins: ratingState.value.wins, invite: homeInvite.value?.id ?? "",
}));
function goToTournamentFromResult() {
  leaveFinishedMatch({ toHome: true });
  openTournamentAt("ryuo");
}
/** 同じLvに続けて負けたときの、選べる提案(強さを2つ下げる・香落ち)。自動では変えない。 */
const resultRetrySuggestion = computed(() => {
  if (!ratingChange.value || !result.value?.winner || result.value.winner === humanColor.value) return null;
  const level = cpuStrengthLevel();
  return level === undefined ? null : retrySuggestion(ratingState.value, level);
});
const blackFormationText = computed(() => formationTextForColor(Color.BLACK));
const whiteFormationText = computed(() => formationTextForColor(Color.WHITE));
/** 対戦相手の欄の戦型の行(決まっていない側は空。画面が「―」を出す)。 */
const summaryFormations = computed(() => [
  { label: "先手", text: blackFormationText.value === UNDETERMINED_FORMATION ? "" : blackFormationText.value },
  { label: "後手", text: whiteFormationText.value === UNDETERMINED_FORMATION ? "" : whiteFormationText.value },
]);
/**
 * 大会の札の戦型(▲居飛車 △四間飛車)。どちらも決まっていなければ出さない(行は取ってある)。
 * 五人抜きでは出さない。途中の局面から始まり、この行は相手のくせを最後まで見せるために使う(docs/design/gonin-nuki-design.mdの11章)。
 */
const stageFormationText = computed(() => {
  if (goninGame.value) return "";
  const [black, white] = summaryFormations.value;
  return black.text || white.text ? `▲${black.text || "―"} △${white.text || "―"}` : "";
});
const FORMATION_SNAPSHOT_CACHE_LIMIT = 4;
const formationSnapshotCache = new Map<string, ReturnType<typeof detectFormationSnapshot>>();
function formationSnapshotForSfen(sfen: string) {
  const cached = formationSnapshotCache.get(sfen);
  if (cached) {
    formationSnapshotCache.delete(sfen);
    formationSnapshotCache.set(sfen, cached);
    return cached;
  }
  const snapshot = detectFormationSnapshot(sfen, hiraganaFormationMaster);
  formationSnapshotCache.set(sfen, snapshot);
  while (formationSnapshotCache.size > FORMATION_SNAPSHOT_CACHE_LIMIT) {
    formationSnapshotCache.delete(formationSnapshotCache.keys().next().value!);
  }
  return snapshot;
}
function openingGuideLegalMoves(): string[] {
  const fields = currentSfen.value.split(" ");
  if (fields.length < 2) return [];
  fields[1] = humanColor.value === Color.BLACK ? "b" : "w";
  try {
    return enumerateLegalMoves(createGameRecord(fields.join(" ")).position).map(({ usi }) => usi);
  } catch {
    return [];
  }
}
const openingAvailabilityContext = computed(() => {
  const sfen = currentSfen.value;
  const playerIsBlack = humanColor.value === Color.BLACK;
  const playerMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
  return {
    sfen,
    playerIsBlack,
    playerMoves,
    legalMoves: openingGuideLegalMoves(),
    currentFormations: formationNamesFromSnapshot(
      formationSnapshotForSfen(sfen),
      playerIsBlack ? "black" : "white",
    ),
    committedRookStyle: inferOpeningRookStyle({
      color: playerIsBlack ? "black" : "white",
      playedMoves: playerMoves,
      currentSfen: sfen,
    }),
  };
});
function availableOpeningOptions(kind: "strategy" | "castle") {
  const {
    committedRookStyle,
    currentFormations,
    legalMoves,
    playerIsBlack,
    playerMoves,
    sfen,
  } = openingAvailabilityContext.value;
  const selectedCounterpartStyle = kind === "strategy"
    ? openingDefinitionRookStyle(selectedCastle.value, "castle")
    : openingDefinitionRookStyle(selectedStrategy.value, "strategy");
  return availableOpeningDefinitions({
    definitions: kind === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES,
    kind,
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    moveHistory,
    legalMoves,
    // 過去に一度成立した形ではなく、現在の盤面だけで利用可否を決める。
    detectedFormations: currentFormations,
    currentSfen: sfen,
    // 実際の着手による確定を優先し、未確定なら選択中の相方へ合わせる。
    rookStyle: committedRookStyle ?? selectedCounterpartStyle,
  });
}
const availableOpeningStrategies = computed(() => availableOpeningOptions("strategy"));
const rangingRookChoiceRequired = computed(() => (
  openingDefinitionRookStyle(selectedCastle.value, "castle") === "ranging"
  && openingDefinitionRookStyle(selectedStrategy.value, "strategy") !== "ranging"
));
const rangingRookChoices = computed(() => rangingRookStrategyChoices(
  selectedCastle.value,
  availableOpeningStrategies.value.map(({ id }) => id),
));
const strategyPhaseComplete = computed(() => {
  const sfen = currentSfen.value;
  if (!selectedStrategy.value || reviewMode.value || !active.value) return false;
  if (strategyCompletionLocked.value) return true;
  const playerIsBlack = humanColor.value === Color.BLACK;
  const playerMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack);
  const opponentColor = playerIsBlack ? Color.WHITE : Color.BLACK;
  return isOpeningPlanComplete({
    strategyId: selectedStrategy.value,
    castleId: "",
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    opponentMoves,
    detectedFormations: formationNamesForColor(sfen, humanColor.value),
    opponentFormations: formationNamesForColor(sfen, opponentColor),
    currentSfen: sfen,
    // 一体型の戦法でも、戦法段階の完成は内蔵の囲いと分けて判定する。
    completedPhases: { castle: true },
  });
});
const castlePhaseComplete = computed(() => {
  const sfen = currentSfen.value;
  if (reviewMode.value || !active.value) return false;
  const integratedCastle = OPENING_STRATEGIES.find(({ id }) => id === selectedStrategy.value)
    ?.integratedCastle;
  if (!selectedCastle.value && !integratedCastle) return false;
  if (castleCompletionLocked.value) return true;
  const playerIsBlack = humanColor.value === Color.BLACK;
  const opponentColor = playerIsBlack ? Color.WHITE : Color.BLACK;
  return isOpeningPlanComplete({
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    completedPhases: { strategy: true },
    color: playerIsBlack ? "black" : "white",
    playedMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack),
    opponentMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack),
    detectedFormations: formationNamesForColor(sfen, humanColor.value),
    opponentFormations: formationNamesForColor(sfen, opponentColor),
    currentSfen: sfen,
  });
});
watch(strategyPhaseComplete, (complete) => {
  if (complete) strategyCompletionLocked.value = true;
}, { flush: "sync" });
watch(castlePhaseComplete, (complete) => {
  if (complete) castleCompletionLocked.value = true;
}, { flush: "sync" });
const strategyCompletionChoices = computed(() => openingStrategyCompletionChoices(
  selectedStrategy.value,
  availableOpeningStrategies.value.map(({ id }) => id),
));
const strategyCompletionChoiceRequired = computed(() => (
  strategyPhaseComplete.value
  && Boolean(selectedStrategyDefinition.value?.completionChoices?.strategyIds?.length)
));
const strategyCompletionPrompt = computed(() => (
  selectedStrategyDefinition.value?.completionChoices?.prompt
  ?? "次に目指す戦法を選んでね"
));
const OPENING_STRATEGY_GROUPS = [
  { id: "ibisha", label: "居飛車/基本戦法" },
  { id: "aigakari", label: "対居飛車／相掛かり" },
  { id: "yokofudori", label: "対居飛車／横歩取り" },
  { id: "yagura", label: "対居飛車／矢倉" },
  { id: "kakugawari", label: "対居飛車／角換わり" },
  { id: "gangi", label: "対居飛車／雁木" },
  { id: "anti-ranging", label: "対振り飛車／居飛車側" },
  { id: "shiken", label: "四間飛車" },
  { id: "sangen", label: "三間飛車" },
  { id: "nakabisha", label: "中飛車" },
  { id: "mukai", label: "向かい飛車" },
  { id: "special", label: "奇襲・特殊戦法" },
];
function groupOpeningStrategies<T extends (typeof OPENING_STRATEGIES)[number]>(options: T[]) {
  return OPENING_STRATEGY_GROUPS.map((group) => ({
    ...group,
    options: options.filter(({ family }) => family === group.id),
  })).filter(({ options: groupOptions }) => groupOptions.length);
}
const cpuDetailedStrategyGroups = computed(() => {
  const cpuColor = selectedPlayerColor.value === "black" ? "white" : "black";
  const supported = new Set(CPU_OPENING_STRATEGY_IDS);
  return groupOpeningStrategies(OPENING_STRATEGIES.filter(({ id, availability }) => (
    supported.has(id)
    && (!availability?.colors || availability.colors.includes(cpuColor))
  )));
});
function groupOpeningCastles<T extends (typeof OPENING_CASTLES)[number]>(options: T[]) {
  return OPENING_CASTLE_GROUPS.map((group) => ({
    ...group,
    options: options.filter(({ menuGroup }) => menuGroup === group.id),
  })).filter(({ options: groupOptions }) => groupOptions.length);
}
const cpuDetailedCastleGroups = computed(() => {
  const strategyStyle = openingDefinitionRookStyle(cpuDetailedStrategy.value, "strategy");
  return groupOpeningCastles(OPENING_CASTLES.filter(({ id }) => {
    const castleStyle = openingDefinitionRookStyle(id, "castle") ?? "both";
    return !strategyStyle || castleStyle === strategyStyle || castleStyle === "both";
  }));
});
// アヒル囲い・右玉のように戦法と囲いが一体の定義を選んだら、相方は選べなくする。
const strategySelectLocked = computed(() => isStandaloneOpening(selectedCastle.value, "castle"));
const castleSelectLocked = computed(() => isStandaloneOpening(selectedStrategy.value, "strategy"));
// 復元や自動切り替えで組み合わせられない対が揃った場合も、後から設定した側を優先する。
function exclusiveOpeningWatch(
  own: typeof selectedStrategy,
  counterpart: typeof selectedStrategy,
  ownKind: "strategy" | "castle",
) {
  const counterpartKind = ownKind === "strategy" ? "castle" : "strategy";
  watch(own, (id) => {
    if (!id || !counterpart.value) return;
    if (isStandaloneOpening(id, ownKind) || isStandaloneOpening(counterpart.value, counterpartKind)) {
      counterpart.value = "";
    }
  }, { flush: "sync" });
}
exclusiveOpeningWatch(selectedStrategy, selectedCastle, "strategy");
exclusiveOpeningWatch(selectedCastle, selectedStrategy, "castle");
exclusiveOpeningWatch(cpuDetailedStrategy, cpuDetailedCastle, "strategy");
exclusiveOpeningWatch(cpuDetailedCastle, cpuDetailedStrategy, "castle");
const selectedStrategyDefinition = computed(() => (
  OPENING_STRATEGIES.find(({ id }) => id === selectedStrategy.value) ?? null
));
const OPENING_GUIDE_MAX_PLIES = 40;
const openingPlanExpired = computed(() => {
  // currentSfenを購読し、非refのmoveHistoryが進むたび再評価する。
  currentSfen.value;
  return Boolean(selectedStrategy.value || selectedCastle.value)
    && isOpeningGuideExpired(
      moveHistory.length,
      openingGuideStartedAtPly.value,
      OPENING_GUIDE_MAX_PLIES,
    );
});
const playerColorKey = computed(() => (humanColor.value === Color.BLACK ? "black" : "white"));
// 囲いが未完成で、戦法と並行して組んでいる段階か。
const castleGuideInProgress = computed(() => (
  Boolean(selectedCastle.value) && !castlePhaseComplete.value
));
// 戦法が済んで(または未選択で)、囲いだけを組んでいる段階か。
// 戦法と並行している間は戦法手で囲いが近づかないのが自然なので、寄り道として数えない。
const castleGuidePhaseActive = computed(() => (
  castleGuideInProgress.value
  && (!selectedStrategy.value || strategyPhaseComplete.value)
));
// 戦法・囲いの「ほぼ完成形」に達したとき、完全形まで続けるか選ばせる。戦法の段階を先に聞く。
const nearCompletionPrompt = computed(() => {
  const sfen = currentSfen.value;
  // 振り飛車用の囲いでは、先に飛車の振り先を選ばせてから聞く。
  if (
    openingGuideAbandoned.value || openingPlanExpired.value || rangingRookChoiceRequired.value
  ) return null;
  const candidates = [
    selectedStrategy.value && !strategyPhaseComplete.value
      ? { kind: "strategy" as const, id: selectedStrategy.value, handled: strategyNearCompletionHandled.value }
      : null,
    castleGuideInProgress.value
      ? { kind: "castle" as const, id: selectedCastle.value, handled: castleNearCompletionHandled.value }
      : null,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const near = openingNearCompletion({
      kind: candidate.kind,
      id: candidate.id,
      color: playerColorKey.value,
      currentSfen: sfen,
    });
    const key = near ? `${candidate.id}:${near.id}` : "";
    if (near && candidate.handled !== key) return { ...near, kind: candidate.kind, key };
  }
  return null;
});
const nearCompletionChoiceRequired = computed(() => Boolean(nearCompletionPrompt.value));
watch(nearCompletionChoiceRequired, (required) => {
  const near = nearCompletionPrompt.value;
  if (!required || !near || coachLevel.value === "off") return;
  guideText.value = `${near.label}まで組めたよ！ ${near.definitionLabel}まで続ける？ ここで終える？`;
});
const openingPlanCandidates = computed(() => {
  // currentSfen is intentionally read here so the non-ref move history is reconsidered after every move.
  const sfen = currentSfen.value;
  if (
    reviewMode.value
    || !active.value
    || !canMove.value
    || openingGuideAbandoned.value
    || openingPlanCompletionLocked.value
    || openingPlanExpired.value
    || rangingRookChoiceRequired.value
    || strategyCompletionChoiceRequired.value
    || nearCompletionChoiceRequired.value
    || (!selectedStrategy.value && !selectedCastle.value)
  ) return [];
  const playerIsBlack = humanColor.value === Color.BLACK;
  const playerMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack);
  const opponentColor = humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK;
  // 戦法と囲いの次の一手を並べ、安全確認のエンジン評価で良い方を案内する。
  return openingPlanParallelCandidates({
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    opponentMoves,
    moveHistory,
    legalMoves: enumerateLegalMoves(record.value.position).map(({ usi }) => usi),
    detectedFormations: formationNamesForColor(sfen, humanColor.value),
    opponentFormations: formationNamesForColor(sfen, opponentColor),
    currentSfen: sfen,
    completedPhases: {
      strategy: strategyCompletionLocked.value,
      castle: castleCompletionLocked.value,
    },
  });
});
const openingPlanCandidate = computed(() => openingPlanCandidates.value[0] ?? null);
const openingPlanCurrentlyComplete = computed(() => {
  const sfen = currentSfen.value;
  if (reviewMode.value || !active.value || (!selectedStrategy.value && !selectedCastle.value)) {
    return false;
  }
  const playerIsBlack = humanColor.value === Color.BLACK;
  const playerMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack);
  const opponentColor = humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK;
  return isOpeningPlanComplete({
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    opponentMoves,
    detectedFormations: formationNamesForColor(sfen, humanColor.value),
    opponentFormations: formationNamesForColor(sfen, opponentColor),
    currentSfen: sfen,
    completedPhases: {
      strategy: strategyCompletionLocked.value,
      castle: castleCompletionLocked.value,
    },
  });
});
watch(openingPlanCurrentlyComplete, (complete) => {
  if (complete) openingPlanCompletionLocked.value = true;
}, { flush: "sync" });
const openingPlanComplete = computed(() => (
  openingPlanCompletionLocked.value || openingPlanCurrentlyComplete.value
));
const openingPlanSettled = computed(() => openingPlanComplete.value || openingPlanExpired.value);
const openingFollowupEligible = computed(() => shouldShowOpeningFollowup({
  strategyId: selectedStrategy.value,
  castleId: selectedCastle.value,
  planComplete: openingPlanComplete.value,
  planExpired: openingPlanExpired.value,
}));
const openingCanonicalFollowupCandidates = computed(() => {
  const sfen = currentSfen.value;
  if (!canMove.value || !openingFollowupEligible.value) return [];
  return getOpeningCanonicalFollowupCandidates({
    strategyId: selectedStrategy.value,
    color: humanColor.value === Color.BLACK ? "black" : "white",
    currentSfen: sfen,
    legalMoves: enumerateLegalMoves(record.value.position).map(({ usi }) => usi),
  });
});
const openingCombinedFollowupCandidates = computed(() => {
  const seen = new Set<string>();
  return [
    ...openingCanonicalFollowupCandidates.value,
    ...openingFollowupCandidates.value,
  ].filter(({ usi }) => {
    if (seen.has(usi)) return false;
    seen.add(usi);
    return true;
  });
});
const boardCandidates = computed(() => {
  if (hintCandidates.value.length) return hintCandidates.value;
  if (openingGuideDetourCandidates.value.length) return openingGuideDetourCandidates.value;
  if (openingGuideDecision.value) {
    return [{
      usi: openingGuideDecision.value.usi,
      guideKind: openingGuideDecision.value.source,
    }];
  }
  return openingCombinedFollowupCandidates.value;
});
const openingGuideStatus = computed(() => {
  if (!selectedStrategy.value && !selectedCastle.value) return "";
  if (rangingRookChoiceRequired.value) {
    return rangingRookChoices.value.length
      ? "四間飛車が王道だよ！ 三間・中・向かい飛車も今の局面から選べるよ！"
      : "この局面から選べる振り先がないみたい！ 別の囲いを選び直そう！";
  }
  if (strategyCompletionChoiceRequired.value) {
    return strategyCompletionChoices.value.length
      ? strategyCompletionPrompt.value
      : "この局面から続けられる派生戦法がないみたい！ 別の戦法を選び直そう！";
  }
  if (nearCompletionPrompt.value) {
    return `${nearCompletionPrompt.value.label}まで組めたよ！ ${nearCompletionPrompt.value.definitionLabel}まで続けるか選んでね！`;
  }
  if (reviewMode.value) return "定跡ガイドは対局中に表示するよ！";
  if (!canMove.value) return "あなたの手番になったら、次の手を矢印で教えるよ！";
  if (openingGuideAbandoned.value) {
    return "この形へ戻るのは難しそう！ 別の戦法や囲いを選び直そう！";
  }
  if (openingGuideSafetyLoading.value) return "予定手が安全かチェックしてるよ…";
  if (openingGuideDecision.value?.source === "urgent") {
    return `先に受けよう：${formatHintMove(openingGuideDecision.value.usi, currentSfen.value)}`;
  }
  if (openingGuideDecision.value?.source === "ai") {
    return openingGuideDetourCandidates.value.length >= 4
      ? "黄色は危ない定跡手、赤色が安全優先のAI候補3手だよ！"
      : `安全な寄り道：${formatHintMove(openingGuideDecision.value.usi, currentSfen.value)}`;
  }
  if (openingCanonicalFollowupCandidates.value.length) {
    return openingCanonicalFollowupCandidates.value[0]?.kind === "silver-advance"
      ? "棒銀完成だよ！ AI候補に加えて1五銀・3五銀から歩交換まで案内するね！"
      : "AI候補に加えて、定跡で飛車先の歩交換まで案内するよ！";
  }
  if (openingFollowupCandidates.value.length) {
    return openingFollowupRemaining.value > 0
      ? `完成後の候補手を3手表示中（あと${openingFollowupRemaining.value}回）`
      : "完成後の候補手を3手表示中（今回で最後）";
  }
  if (openingPlanExpired.value) return "形作りはここまでだよ！ ここからは局面を見て自由に指そう！";
  if (openingFollowupEligible.value && openingFollowupLoading) {
    return "戦法が完成したよ！ 次の3手を考えてるね…";
  }
  if (openingFollowupEligible.value && openingFollowupStarted.value) return "戦法が完成したよ！";
  if (openingPlanComplete.value && (selectedCastle.value || castleSelectLocked.value)) {
    return selectedStrategy.value || strategySelectLocked.value
      ? "戦法と囲いが両方完成したよ！"
      : "囲いが完成したよ！";
  }
  if (!openingGuideDecision.value) return "形が完成したか、今の局面では予定手が指せないみたいだよ！";
  const phase = openingGuideDecision.value.phase === "strategy" ? "戦法" : "囲い";
  return `${phase}の次の一手：${formatHintMove(openingGuideDecision.value.usi, currentSfen.value)}`;
});

/** 作戦カードの名前。カードに名前がなければ戦法の名前(囲いだけのカードは囲いの名前)。 */
function openingPlanTitle(plan: { name?: string; strategyId: string; castles: readonly string[] }) {
  return plan.name
    ?? OPENING_STRATEGIES.find(({ id }) => id === plan.strategyId)?.label
    ?? OPENING_CASTLES.find(({ id }) => id === plan.castles[0])?.label
    ?? "";
}

function selectedOpeningLabel() {
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === selectedStrategy.value)?.label;
  const castle = OPENING_CASTLES.find(({ id }) => id === selectedCastle.value)?.label;
  return [strategy, castle].filter(Boolean).join("＋");
}

function announceOpeningGuide() {
  openingPlanCompletionLocked.value = false;
  strategyCompletionLocked.value = false;
  castleCompletionLocked.value = false;
  resetOpeningFollowup();
  resetOpeningGuideSafety();
  // 選び直したら、形作りの期限と寄り道の数え直しを始める。
  openingGuideStartedAtPly.value = moveHistory.length;
  openingGuideDetourCount.value = 0;
  openingGuideUnsafeTurns.value = 0;
  openingGuideUnsafeCountedPly = -1;
  castleSuggestions.value = [];
  strategySuggestions.value = [];
  castleNearCompletionHandled.value = "";
  strategyNearCompletionHandled.value = "";
  openingGuideAbandoned.value = false;
  openingGuideBranchNotice.value = "";
  openingGuideBranchNoticePly.value = -1;
  // 既に完成形の局面で戦法・囲いを選んだ場合も、その完成状態を保持する。
  if (openingPlanCurrentlyComplete.value) openingPlanCompletionLocked.value = true;
  const label = selectedOpeningLabel();
  if (label && coachLevel.value !== "off") {
    guideText.value = `${label}を目指そう！ 盤の矢印を頼りにしてね！`;
  }
  scheduleOpeningGuideSafety();
  scheduleOpeningFollowupCandidates();
}

function chooseRangingRookStrategy(strategyId: string) {
  const choice = rangingRookChoices.value.find(({ id }) => id === strategyId);
  if (!choice) return;
  selectedStrategy.value = strategyId;
  announceOpeningGuide();
  if (coachLevel.value !== "off") {
    const castle = OPENING_CASTLES.find(({ id }) => id === selectedCastle.value)?.label;
    guideText.value = `${choice.label}へ振ってから${castle ?? "囲い"}を組もう！`;
  }
}

function markNearCompletionHandled(near: { kind: "strategy" | "castle"; key: string }) {
  if (near.kind === "strategy") strategyNearCompletionHandled.value = near.key;
  else castleNearCompletionHandled.value = near.key;
}

function continueToFullForm() {
  const near = nearCompletionPrompt.value;
  if (!near) return;
  markNearCompletionHandled(near);
  if (coachLevel.value !== "off") {
    guideText.value = near.remaining
      ? `よし、${near.definitionLabel}まであと${near.remaining}手だよ！`
      : `${near.definitionLabel}までいこう！`;
  }
  scheduleOpeningGuideSafety();
  persistMatchState();
}

function finishAtNearForm() {
  const near = nearCompletionPrompt.value;
  if (!near) return;
  markNearCompletionHandled(near);
  if (near.kind === "strategy") strategyCompletionLocked.value = true;
  else castleCompletionLocked.value = true;
  if (coachLevel.value !== "off") {
    guideText.value = near.kind === "strategy"
      ? `${near.label}で戦法完成にしよう！`
      : `${near.label}で囲い完成だよ！ ここからは自由に指そう！`;
  }
  scheduleOpeningGuideSafety();
  scheduleOpeningFollowupCandidates();
  persistMatchState();
}

/** 距離の縮まない手番が続いたときに囲いの補助を外し、近い囲いを提案する。 */
function abandonCastleGuide(prefix: string) {
  const playerIsBlack = humanColor.value === Color.BLACK;
  const { castleSuggestions: suggestions, message } = openingCastleReselection({
    castleId: selectedCastle.value,
    strategyId: selectedStrategy.value,
    color: playerColorKey.value,
    playedMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack),
    currentSfen: currentSfen.value,
  });
  selectedCastle.value = "";
  castleCompletionLocked.value = false;
  openingGuideDetourCount.value = 0;
  openingGuideUnsafeTurns.value = 0;
  castleSuggestions.value = suggestions;
  openingGuideDecision.value = null;
  openingGuideDetourCandidates.value = [];
  if (coachLevel.value !== "off") guideText.value = `${prefix}${message}`;
}

function chooseStrategyCompletion(strategyId: string) {
  const choice = strategyCompletionChoices.value.find(({ id }) => id === strategyId);
  if (!choice) return;
  const previous = selectedStrategyDefinition.value?.label;
  selectedStrategy.value = strategyId;
  announceOpeningGuide();
  if (coachLevel.value !== "off") {
    guideText.value = `${previous ?? "基本の形"}が完成だよ！ 次は${choice.label}を目指そう！`;
  }
}

function formationNamesForColor(sfen: string, color: Color): string[] {
  const key = color === Color.BLACK ? "black" : "white";
  if (!reviewMode.value) return formationNamesFromState(formationState.value, key);
  return formationNamesFromSnapshot(
    formationSnapshotForSfen(sfen),
    key,
  );
}

const UNDETERMINED_FORMATION = "まだ未判定";
function formationTextForColor(color: Color): string {
  const key = color === Color.BLACK ? "black" : "white";
  const names = formationNamesFromState(formationState.value, key, 3);
  return names.length ? names.join("・") : UNDETERMINED_FORMATION;
}

function observeFormations(sfen: string) {
  // 手数はSFENの手数の欄では進まないので、棋譜の今の手数を使う(戦法は60手まで・自分の手のあとだけ。7-2・7-3)。
  formationState.value = updateFormationState(
    formationState.value,
    formationSnapshotForSfen(sfen),
    formationMove(sfen, record.value.current.ply),
  );
  // 1局で組んだ囲い・戦法(崩されても残る。docs/design/formation-detect-design.mdの7-5)をコレクション用に控える。
  if (active.value && !reviewMode.value && normalizedMode.value === "cpu") {
    for (const name of formedNamesFromState(formationState.value, playerColorKey.value)) matchFormationNames.add(name);
  }
}

/*
 * コレクション(core/progress/collection.mjs)。対局で組んだ戦法・囲い、初めて勝ったLv、神の一手を印として残す。
 * 対CPUの対局すべてが対象で、Lvの壁だけはレーティングの対象の対局で数える。
 */
// 作戦カードの目録に、作戦カードのない戦型(銀冠穴熊・ビッグ4など)を足した目録(docs/design/formation-detect-design.mdの4章)。
const PLAN_COLLECTION_CATALOG = collectionCatalog({ strategies: OPENING_STRATEGIES, castles: OPENING_CASTLES });
const COLLECTION_CATALOG = formationCatalog(PLAN_COLLECTION_CATALOG);
const CASTLE_LABELS = new Set(COLLECTION_CATALOG.filter(({ kind }) => kind === "castle").map(({ label }) => label));
const matchFormationNames = new Set<string>();
const matchTesuji = new Set<string>();
let matchGodMoves = 0;
const collectionResult = ref<{
  gained: { kind: "strategy" | "castle" | "tesuji" | "level"; label: string; detail: string }[];
  repeated: string[];
  themes: string[];
  next: { need: number; remaining: number } | null;
  // この対局で新しく使えるようになった作戦カード(やこび姫補助)の名前。
  plans: string[];
} | null>(null);
/*
 * 決め手の演出(docs/design/jantama-reference-design.mdの10章)。プレイヤーがCPUに詰ませて勝った一手に、選んだ演出を盤の上で流す。
 * finishFxは盤に渡す演出、effectUnlocksはこの対局で使えるようになった演出の名前(結果の窓で1回だけ知らせる)。
 */
const finishFx = ref<{ id: number; kind: string; tier: string; square: string; ms: number; lite?: boolean } | null>(null);
const effectUnlocks = ref<string[]>([]);
let finishFxTimer: ReturnType<typeof setTimeout> | undefined;
/** 解放に使う、この記録の外の数(珍しい出来事の種類の数と、大会の目標の判子)。 */
function finishEffectCtx() {
  return { feats: rareFeatCount(loadRareFeats(browserStorage())), goalMarks: goalMarks.value, tsumeWins: longMateWins(loadChampRecord(browserStorage())), weekly: weeklyFestival.stamps.value.count, gonin: gonin.state.value.clears };
}
/**
 * 終局したら、詰ませて勝った数を数え、新しく使えるようになった演出を控える。詰ませて勝った一手なら演出を流し、長さを返す(流さなければ0)。
 * 技の演出を「なし」にしている人には流さない。「かんたん」なら粒を減らした短い形にする。
 */
function playFinishEffect(matchResult: MatchResult, outcome: string): number {
  finishFx.value = null;
  effectUnlocks.value = [];
  if (normalizedMode.value !== "cpu" || researchMatch.value || tutorialMatch.value) return 0;
  const store = browserStorage();
  let state = loadFinishEffects(store);
  const mateWin = outcome === "win" && matchResult.reason === "checkmate";
  const plies = mateWin ? finishingMate([...moveHistory], { initialSfen: matchInitialSfen.value })?.plies ?? 1 : 0;
  if (mateWin) state = recordMateWin(state, plies);
  const ctx = finishEffectCtx();
  const announced = announceUnlocks(state, ctx);
  // 静かな結果の窓では知らせず、次の窓まで取っておく。
  if (!quietResult.value) state = announced.state;
  saveFinishEffects(store, state);
  if (!quietResult.value) effectUnlocks.value = announced.fresh.map((id) => finishEffectEntry(id)?.label ?? "").filter(Boolean);
  if (!mateWin || wazaEffectChoice.value === "off") return 0;
  const kind = selectedEffect(state, ctx);
  if (kind === "plain") return 0;
  const lite = wazaEffectChoice.value === "simple";
  const upset = rankTag(cpuStrengthLevel(), ratingLevel(ratingState.value.rating)) === "格上";
  const fullTier = finishEffectTier({
    plies, godMove: matchGodMoves > 0 || Boolean(rareMoves.magic.value), upset,
    bigStage: matchKind.value === "tournament" && (matchStage.value?.weight ?? "plain") !== "plain",
  });
  const tier = lite ? "normal" : fullTier;
  const ms = FINISH_EFFECT_MS[tier];
  finishFx.value = { id: Date.now(), kind, tier, square: (moveHistory.at(-1) ?? "").slice(2, 4), ms, lite };
  clearTimeout(finishFxTimer);
  finishFxTimer = setTimeout(() => { finishFx.value = null; }, ms);
  celebrationAudio.play(finishEffectSound(kind, tier));
  return ms;
}
/**
 * この対局の珍しい出来事(docs/design/jantama-reference-design.mdの9章)。結果の窓に1行ずつ出す。初めての札は「はじめて」。
 */
const matchFeats = ref<ReturnType<typeof rareFeatLines>>([]);
/**
 * 終局した対局の珍しい出来事を見つけて記録する。CPUとの対局だけ(研究・教室・二人で指す対局は数えない)。
 * 完封と電光石火は、はじめの局面(平手)から指した対局だけ。見つけた札のidを返す(決め手の演出の解放に使う)。
 */
function recordRareFeats(matchResult: MatchResult): string[] {
  matchFeats.value = [];
  if (normalizedMode.value !== "cpu" || researchMatch.value || tutorialMatch.value) return [];
  const playerColor = humanColor.value === Color.WHITE ? "white" : "black";
  const winner = !matchResult.winner ? null : matchResult.winner === humanColor.value ? "player" : "opponent";
  const ids = detectRareFeats({
    moves: [...moveHistory],
    initialSfen: matchInitialSfen.value,
    playerColor,
    winner,
    reason: matchResult.reason,
    fromStart: matchInitialSfen.value === STANDARD_SFEN,
  });
  if (!ids.length) return [];
  const store = browserStorage();
  const { state, fresh } = addRareFeats(loadRareFeats(store), ids);
  saveRareFeats(store, state);
  matchFeats.value = rareFeatLines(ids, fresh);
  return ids;
}
/*
 * 相棒(docs/design/jantama-reference-design.mdの11章)。選んだ相棒が、対局の勝負どころと結果の窓で一言かける。助けの中身だけが変わり、回数は変わらない。
 * matchPartnerIdは、この対局で話す相棒(やこび姫のとき・相手がその相棒のとき・CPUとの対局でないときはnull)。
 */
const partnerState = ref(loadPartner(browserStorage()));
const matchPartnerId = ref<string | null>(null);
/** 名場面の札(docs/design/highlight-card-design.md)。対局中の控え・終局の記録・ホームの相棒が話す表紙。 */
const highlights = useHighlightCards({ storage: browserStorage, homeShown: () => homeOpen.value && !yakobiNoteOpen.value });
/*
 * 礼とひとこと(docs/design/greeting-design.md)。相手に話しかけると、相手の口調で返る。教室・棋力測定・研究と、
 * 途中の局面から指す練習では出さない(2-4)。ペア将棋は、始めと終わりの礼に相手の2人が並んで返す。
 */
const greeting = useGreeting({
  enabled: () => normalizedMode.value === "cpu" && matchStarted.value && !tutorialMatch.value && !researchMatch.value && !measureMode.value && !measureSession.value
    && !practiceStart(),
  live: () => active.value && !reviewMode.value && !result.value,
  ply: () => moveCount.value,
  rivalMove: () => lastRivalMove(record.value.current, reverseColor(humanColor.value)),
  rival: (whole) => {
    const pair = pairGame.value ? pairMatch.rivals.value : [];
    if (pair.length) {
      // 最後に指した相手。先に指す相手(rival1)か、あとに指す相手か。
      const last = pairMatch.lastRival();
      return { name: whole ? pairMatch.rivalNames.value : (last ?? pair[0]).name, who: whole ? pair[0] : last ?? pair[0] };
    }
    const opponent = matchKind.value === "tournament" ? ryuoOpponent.value : null;
    return opponent ? { name: opponent.name, who: opponent } : { name: GREETING_TEXT.cpu, who: null };
  },
  mate: () => (pairGame.value
    ? { id: pairGame.value.partner, name: pairMatch.mateName.value, call: momokaCallName(playerProfile.value), moved: pairMatch.mateMoved() } : null),
  ending: () => (result.value && !ryuoGame.value?.replay ? {
    outcome: !result.value.winner ? "draw" : result.value.winner === humanColor.value ? "won" : "lost",
    resigned: result.value.reason === "resignation" && result.value.winner !== humanColor.value,
  } : null),
  takeLine: () => {
    const shown = presenceLine.value;
    clearTimeout(presenceTimer);
    presenceLine.value = null;
    // 相手の一言は、話しかけたことで読み終えている。速報・特殊能力の札・控室の一言は、返事のあとに出し直す。
    return shown && shown.kind !== "speech" ? () => showPresence(shown.kind, shown.text, shown.tone) : null;
  },
  sound: () => celebrationAudio.play(UI_SOUNDS.select),
  changed: persistMatchState,
});
/** 自分の1局として、名前を付けて札に残す対局か(測る・習う・調べる対局と、途中の局面から指した対局は残さない)。 */
const ownMatch = () => normalizedMode.value === "cpu" && !researchMatch.value && !tutorialMatch.value && !measureMode.value && !practiceStart()
  && (matchKind.value !== "normal" || matchInitialSfen.value === STANDARD_SFEN);
/** 終局した対局の名場面を札に残す。大会の節目が決まったあとに呼ぶ(相手と回戦は、対局を始めたときの舞台から取る)。 */
function recordHighlights(matchResult: MatchResult, won: boolean) {
  highlights.finish({
    ...finishedGame(), own: ownMatch(), siege: climax.siege(),
    won, checkmate: matchResult.reason === "checkmate", readOut: readOut.win.value,
    // 今週のお祭りの判子は大会の節目ではないので、名場面の理由にしない。
    feats: matchFeats.value, milestone: weeklyGame.value ? null : finishMilestone, crowned: finishCrowned,
  });
}
/** 終わった1局の、相手・大会・棋譜・名前(名場面の札と、人に見せる画像で同じもの)。 */
function finishedGame() {
  const stage = matchStage.value;
  return {
    name: climax.name.value?.id ?? "",
    opponent: stage?.sides.find(({ you }) => !you)?.name || ryuoCounterOpponent.value?.name || cpuDisplayName.value,
    event: matchKind.value === "tournament" ? ryuoGame.value?.event ?? "ryuo" : "", eventText: [stage?.eventText, stage?.shortLabel].filter(Boolean).join(" "),
    level: cpuStrengthLevel() ?? null, color: playerColorKey.value as "black" | "white", sfen: matchInitialSfen.value, moves: [...moveHistory], partner: pairGame.value?.partner ?? "",
  };
}
/** 人に見せる画像。押したときに中身を決め、窓を開く。 */
const shareCard = shallowRef<ShareCard | null>(null);
function openShareCard() {
  const name = climax.name.value;
  if (!name || !result.value) return;
  shareCard.value = shareFromMatch({
    game: highlightGame({ ...finishedGame(), at: Date.now() }), name, win: result.value.winner ? result.value.winner === humanColor.value : null,
    highlights: highlights.state.value, rates: climax.rates(), reason: result.value.reason, reversal: climax.reversal(),
  });
}
/** 吹き出しで話している相棒(やこび姫の助言のときはnull)。 */
const adviceSpeaker = ref<string | null>(null);
const partnerResult = ref<{
  id: string; short: string; face: string; faceKind: string; text: string;
  gained: number; level: number; levelUp: boolean; rest: number;
} | null>(null);
let partnerCheckSaid = false;
let partnerAudio: NovelAudio | null = null;
let partnerVoiceTimers: ReturnType<typeof setTimeout>[] = [];
/** 声は、文の頭の数文字だけ鳴らす(ノベルの文字の音。話す人ごとの高さ。効果音のオン/オフに従う)。 */
const PARTNER_VOICE_CHARS = 6;
const PARTNER_VOICE_GAP_MS = 80;
/** 相棒の顔。羽音はドット絵、百花はミニドット絵が届くまで立ち絵の顔の切り抜き(docs/design/team-battle-design.mdの0章)。 */
const PARTNER_FACES: { [id: string]: { file: string; kind: "sprite" | "portrait" } } = {
  hanane: { file: "hanane-mini.webp", kind: "sprite" },
  momoka: { file: "sakurano-momoka-320.webp", kind: "portrait" },
};
function partnerFace(id: string) {
  const face = PARTNER_FACES[id];
  return face ? { face: `${props.assetBaseUrl}/characters/${face.file}`, faceKind: face.kind } : null;
}
/** ペア将棋の相棒の顔(手番の帯・シート・結果の窓)。やこび姫も、ほかの2人と同じように並べる。 */
function pairFace(id: string) {
  if (id === DEFAULT_PARTNER) return { src: `${props.assetBaseUrl}/characters/yakobihime-mini.webp?v=4`, kind: "sprite" };
  const face = partnerFace(id);
  return face ? { src: face.face, kind: face.faceKind } : null;
}
const partnerSpeaking = computed(() => {
  const id = hintText.value ? null : partnerHelp.reply.value?.id ?? adviceSpeaker.value;
  const face = id ? partnerFace(id) : null;
  return id && face ? { id, short: partnerEntry(id).short, ...face } : null;
});
function partnerBond(id: string) {
  return partnerState.value.bonds?.[id] ?? 0;
}
function partnerSay(id: string, event: string, { seed = 0, evalText = "" }: { seed?: number; evalText?: string } = {}) {
  return partnerLine(id, event, {
    level: bondLevel(partnerBond(id)), seed: seed + partnerBond(id), call: momokaCallName(playerProfile.value), evalText,
  });
}
/** 対局を始めるときに、この対局の相棒を決める(ノートで替えた相棒と、団体戦で出会った相棒を読み直す)。 */
function preparePartner() {
  partnerCheckSaid = false;
  partnerResult.value = null;
  adviceSpeaker.value = null;
  const store = browserStorage();
  const met = meetPartners(loadPartner(store), { teamSchool: enteredSchoolTeam(teamCareer.value) });
  if (met.fresh.length) savePartner(store, met.state);
  partnerState.value = met.state;
  // ペア将棋は、いつもの相棒でなく、一緒に指す人が話す(やこび姫は、いつもの助言の声のまま)。
  if (pairGame.value) {
    matchPartnerId.value = pairGame.value.partner === DEFAULT_PARTNER ? null : pairGame.value.partner;
    return;
  }
  const cpuMatch = normalizedMode.value === "cpu" && !tutorialMatch.value && !researchMatch.value && !measureMode.value;
  matchPartnerId.value = cpuMatch ? activePartner(met.state, { opponentStory: ryuoOpponent.value?.story ?? "" }) : null;
}
/** リロードや中断のあとの対局で、相棒と、この対局で数えていた物(囲い・手筋・神の一手・コツ)を戻す。始めの一言はもう言わない。 */
function restoreMatchTally(saved: unknown, plies: number) {
  preparePartner();
  const tally = restoreTally(saved, plies);
  matchFormationNames.clear();
  matchTesuji.clear();
  // 控えのない前の版の保存でも、いま盤に残っている囲いと戦法は数える。
  if (normalizedMode.value === "cpu") for (const name of [...tally.formations, ...formedNamesFromState(formationState.value, playerColorKey.value)]) matchFormationNames.add(name);
  for (const id of tally.tesuji) matchTesuji.add(id);
  matchGodMoves = tally.godMoves;
  partnerCheckSaid = tally.partnerCheck;
  ryuoCpuMoves = tally.cpuMoves;
  readOut.restore(tally.readOut, plies);
  climax.restore(tally.climax, plies);
  rareMoves.restore(tally.rare, plies);
  partnerHelp.restore(tally.partnerHelp);
  opponentMemory.restore(tally.study, plies);
  matchTipsUsed.value = tally.tips;
  for (const { id } of tally.tips) tipMomentsFired.add(id);
}
/** 対局の始めの一言。大会の1局は、絆Lv4から大会向けの一言にする。助言が「なし」なら対局中は話さない。 */
function greetPartner(tournament: boolean) {
  const id = matchPartnerId.value;
  if (!id || coachLevel.value === "off") return;
  const event = tournament && bondLevel(partnerBond(id)) >= TOURNAMENT_LINE_LEVEL ? "tournament" : "start";
  const text = partnerSay(id, event);
  if (text) showCoachAdvice({ key: "partner-start", text, speaker: id });
}
/** やこび姫のほめ言葉(神の一手・逆転・受け切り)を、相棒の言葉に替える。鍵と優先度はそのまま。何が良かったか(評価値)は残す。 */
function withPartnerVoice<T extends { key: string; text: string; speaker?: string; lead?: string; evalText?: string }>(advice: T): T {
  const id = matchPartnerId.value;
  const event = id && !reviewMode.value ? PARTNER_PRAISE_EVENTS[advice.key] : undefined;
  if (!id || !event) return advice;
  const text = partnerSay(id, event, { seed: moveCount.value, evalText: advice.evalText ?? "" });
  return text ? { ...advice, text: `${advice.lead ?? ""}${text}`, speaker: id } : advice;
}
/** 自分が最初に王手をかけたときの一言(1局に1回)。 */
function partnerOnCheck() {
  const id = matchPartnerId.value;
  if (!id || partnerCheckSaid || coachLevel.value === "off" || reviewMode.value) return;
  partnerCheckSaid = true;
  const text = partnerSay(id, "check", { seed: moveCount.value });
  if (text) showCoachAdvice({ key: "praise-partner-check", text, speaker: id });
}
function speakPartner(id: string, text: string) {
  partnerVoiceTimers.forEach(clearTimeout);
  partnerVoiceTimers = [];
  const chars = Array.from(text.replace(/[｜]|《[^》]*》/g, "")).slice(0, PARTNER_VOICE_CHARS * 2);
  let index = 0;
  for (const char of chars) {
    const plan = blipPlan({ char, who: id, style: "signal", sinceLastMs: 1000 });
    if (!plan) continue;
    if (index >= PARTNER_VOICE_CHARS) break;
    partnerVoiceTimers.push(setTimeout(() => {
      partnerAudio ??= createNovelAudio();
      partnerAudio.blip(plan);
    }, index * PARTNER_VOICE_GAP_MS));
    index += 1;
  }
}
onBeforeUnmount(() => {
  partnerVoiceTimers.forEach(clearTimeout);
  partnerAudio?.close();
});
/**
 * 終局したら、相棒の結果の一言と絆を結果の窓に出す。相手が羽音の対局なら、羽音に出会った印を付ける。
 * 助言が「なし」でも、結果の窓のひとことは出す(11章)。
 */
function recordPartnerOutcome(matchResult: MatchResult, outcome: string) {
  partnerResult.value = null;
  // 感想戦の指し直しは、大会の1局の続きなので、絆に数えない(docs/design/opponent-memory-design.mdの10章)。
  if (normalizedMode.value !== "cpu" || researchMatch.value || tutorialMatch.value || lesson.practice.value) return;
  const store = browserStorage();
  let state = loadPartner(store);
  if (ryuoOpponent.value?.story === HANANE) state = meetPartners(state, { playedHanane: true }).state;
  const id = matchPartnerId.value;
  const recorded = recordPartnerGame(state, {
    partner: id, plies: moveHistory.length, won: outcome === "win", tournament: matchKind.value === "tournament" && Boolean(ryuoGame.value), pair: Boolean(pairGame.value),
  });
  // ホームの相棒が「最近の対局」で話題にする(docs/design/jantama-reference-design.mdの22-4)。
  const checkmateWin = outcome === "win" && matchResult.reason === "checkmate";
  state = rememberLastGame(recorded.state, {
    at: Date.now(),
    outcome: outcome === "win" || outcome === "loss" ? outcome : "draw",
    plies: moveHistory.length,
    mate: checkmateWin ? finishingMate([...moveHistory], { initialSfen: matchInitialSfen.value })?.plies ?? 0 : 0,
    god: outcome === "win" ? matchGodMoves : 0,
    feat: outcome === "win" ? matchFeats.value[0]?.label ?? "" : "",
  });
  savePartner(store, state);
  partnerState.value = state;
  // ペア将棋は、一緒に指した相棒が、その対局の話をする。やこび姫には絆の段がない。
  if (pairGame.value) {
    const mate = pairGame.value.partner;
    const mateFace = pairFace(mate);
    const line = outcome === "draw" ? "" : pairMatch.say(outcome === "win" ? "win" : "loss", moveHistory.length);
    const bond = recorded.after ?? { level: bondLevel(partnerBond(mate)), rest: 0 };
    if (mateFace && line) {
      partnerResult.value = {
        id: mate, short: partnerEntry(mate).short, face: mateFace.src, faceKind: mateFace.kind, text: line,
        gained: recorded.gained, level: bond.level, levelUp: recorded.levelUp, rest: bond.rest,
      };
    }
    return;
  }
  const face = id ? partnerFace(id) : null;
  if (!id || !face) return;
  const event = partnerResultEvent({ won: outcome === "win", lost: outcome === "loss", checkmate: matchResult.reason === "checkmate" });
  const text = partnerSay(id, event, { seed: moveHistory.length });
  const bond = recorded.after ?? { level: bondLevel(partnerBond(id)), rest: 0 };
  partnerResult.value = {
    id, short: partnerEntry(id).short, ...face, text,
    gained: recorded.gained, level: bond.level, levelUp: recorded.levelUp, rest: bond.rest,
  };
}
function recordCollection(won: boolean) {
  collectionResult.value = null;
  if (normalizedMode.value !== "cpu") return;
  for (const name of formedNamesFromState(formationState.value, playerColorKey.value)) matchFormationNames.add(name);
  const level = cpuStrengthLevel();
  const before = loadCollection(browserStorage());
  const recorded = recordMatchCollection(before, {
    // 目録にない呼び方(「棒銀」「矢倉」など)も、目録の名前へ寄せて数える(docs/design/player-world-note-design.mdの9章)。
    formations: collectionFormationNames(matchFormationNames, FORMATION_LABELS),
    tesuji: [...matchTesuji],
    tesujiNames: WAZA_TESUJI_NAMES,
    wonLevel: won && ratingChange.value && level !== undefined ? level : null,
    godMoves: matchGodMoves,
    catalog: COLLECTION_CATALOG,
  });
  saveCollection(browserStorage(), recorded.state);
  type PlanFormations = { [label: string]: { count: number } };
  const newPlans = newlyUnlockedPlans(
    planUnlocksFor(before.formations as PlanFormations),
    planUnlocksFor(recorded.state.formations as PlanFormations),
  )
    .filter(({ group }) => group !== "castle");
  planCollectionVersion.value += 1;
  collectionResult.value = {
    plans: newPlans.map(openingPlanTitle),
    // 初めて手に入った形には、どんな形かを一言添える(何が良かったかを伝える称賛にする)。
    gained: recorded.gained.map((gain) => ({ ...gain, detail: collectionGainDetail(gain) })),
    repeated: recorded.repeated,
    themes: newlyUnlockedThemes(before, recorded.state).map(({ kind, id }) => `${kind === "board" ? "盤" : "駒"}「${themeName(kind, id)}」`),
    next: recorded.gained.length ? nextThemeUnlock(recorded.state) : null,
  };
}
/** 増えた作戦の名前。多いときは3つまで並べて、残りは数で言う。 */
function newPlansText(names: string[]) {
  const shown = names.slice(0, 3).join("・");
  return names.length > 3 ? `${shown}ほか${names.length - 3}つの作戦` : shown;
}
/** 初めて手に入った形の一言。戦法・囲いは定跡図鑑の解説、手筋は手筋の一言から。 */
function collectionGainDetail(gain: { kind: string; label: string }) {
  if (gain.kind === "tesuji") {
    const id = Object.entries(WAZA_TESUJI_NAMES).find(([, name]) => name === gain.label)?.[0];
    return id ? WAZA_TESUJI_HINTS[id] ?? "" : "";
  }
  if (gain.kind === "strategy" || gain.kind === "castle") {
    const entry = COLLECTION_CATALOG.find(({ label }) => label === gain.label);
    return entry ? openingExplanation(entry.id)?.overview ?? "" : "";
  }
  return "";
}
/** 終局画面の「この対局で手に入った印」。初めてのものだけ一言にし、前にも組んだものは名前を並べる。 */
function collectionGainText(gain: { kind: string; label: string }) {
  if (gain.kind === "level") return `${gain.label}にはじめて勝った！`;
  return gain.kind === "tesuji" ? `${gain.label}をはじめて指した！` : `${gain.label}をはじめて組んだ！`;
}

function formatFinalMove(matchResult: MatchResult): string {
  const lastMove = matchResult.moves.at(-1);
  if (!lastMove) return "";
  try {
    const beforeLast = createGameRecord(matchInitialSfen.value);
    for (const move of matchResult.moves.slice(0, -1)) appendUsiMove(beforeLast, move);
    return formatHintMove(lastMove, beforeLast.position.sfen)
      .replace(/^[1-9]/, (file) => "０１２３４５６７８９"[Number(file)]);
  } catch {
    return lastMove;
  }
}

// 旧版の識別値も、同じ段級位の表示名を持つレベルへ対応付ける。
function normalizeNodes(value: number): number {
  return normalizeStrengthValue(value);
}

function normalizePlayerColor(value: string): "black" | "white" {
  return value === "white" ? "white" : "black";
}

const kifuExportNotice = ref("");

function toggleSettings() {
  kifuExportNotice.value = "";
  settingsOpen.value = !settingsOpen.value;
}

function closeSettings() {
  settingsOpen.value = false;
}

/** メニューを押した瞬間の確定済みの棋譜を保存する。対局や検討のカーソルは動かさない。 */
function exportCurrentKifu() {
  let url = "";
  let link: HTMLAnchorElement | null = null;
  try {
    const file = currentKifuFile(record.value, {
      blackName: effectiveBlackPlayerName.value,
      whiteName: effectiveWhitePlayerName.value,
    });
    url = URL.createObjectURL(new Blob([file.text], { type: "text/plain;charset=utf-8" }));
    link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    kifuExportNotice.value = KIFU_EXPORT_TEXT.exported(file.ply);
  } catch {
    kifuExportNotice.value = KIFU_EXPORT_TEXT.failed;
  } finally {
    link?.remove();
    if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

const learningFormationResult = computed(() => {
  if (matchKind.value !== "learning" || learningStartType.value !== "formation") return null;
  const playerColor = selectedPlayerColor.value === "white" ? "white" : "black";
  const opponentColor = playerColor === "black" ? "white" : "black";
  return buildFormationStart({
    [playerColor]: { strategyId: learningPlayerStrategy.value, castleId: learningPlayerCastle.value },
    [opponentColor]: { strategyId: learningOpponentStrategy.value, castleId: learningOpponentCastle.value },
  });
});
/*
 * 教室の見える化を対局でも同じ見た目で出す(docs/design/nyumon-mode-design.mdの14章)。対局の種類(学習・通常・竜王戦)は問わない。
 * - 利きメガネ(教室で手に入れる道具)を持っていて、「駒の利き」を付けているとき、駒を選ぶと取られるマスに赤い輪を出す。
 * - 「駒の利き」を付けているとき、自分の玉が王手されたら、玉の逃げ道(緑)と相手の利き(×)を出す。
 * - 詰んだ局面を見ているとき(終局後・検討中)は、詰んだ玉のまわりに印を出す(詰みの理由)。
 */
const ownsKikiGlasses = ref(hasKikiGlasses(loadTutorialProgress(browserStorage())));
const attackGuideVisible = computed(() => (
  attackGuideEnabled.value && matchStarted.value && !pregameOpen.value
));
/*
 * 悪手のマス(docs/design/coach-advice-expansion-design.mdの14章)。表示補助の「危ないマス」を付けると、駒を選んだり持ったりしたときに、
 * 動かすと駒損になる行き先(タダで取られる・守りが外れてほかの駒が取られる)に赤い輪を出す。実力によっては邪魔なので、はじめは消えている。
 */
const BLUNDER_GUARD_KEY = "yacobihime:shogi-match:blunder-guard:v1";
const blunderGuardEnabled = ref((() => {
  try {
    return browserStorage()?.getItem(BLUNDER_GUARD_KEY) === "on";
  } catch {
    return false;
  }
})());
function toggleBlunderGuard() {
  blunderGuardEnabled.value = !blunderGuardEnabled.value;
  try {
    browserStorage()?.setItem(BLUNDER_GUARD_KEY, blunderGuardEnabled.value ? "on" : "off");
  } catch {
    // 保存できなくても、この画面のあいだは切り替える。
  }
}
const boardRiskDestinations = computed(() => {
  const sfen = currentSfen.value;
  if (blunderGuardEnabled.value && matchStarted.value && !pregameOpen.value && !reviewMode.value && !measureMode.value) {
    return (source: string) => blunderDestinations(sfen, source);
  }
  if (!attackGuideVisible.value || !ownsKikiGlasses.value || reviewMode.value) return null;
  return (source: string) => unsafeDestinations(sfen, source);
});
const boardEscapeMarks = computed(() => {
  if (!matchStarted.value || pregameOpen.value) return [];
  const position = createGameRecord(currentSfen.value).position;
  if (!position.checked) return [];
  const turn = position.color === Color.BLACK ? "black" : "white";
  const mated = enumerateLegalMoves(position).length === 0;
  const ownKingInCheck = attackGuideVisible.value && !reviewMode.value && position.color === humanColor.value;
  if (!mated && !ownKingInCheck) return [];
  return (kingEscapeMap(currentSfen.value, turn)?.squares ?? []).flatMap(({ square, state }) => {
    const tone = state === "open" ? "key" : state === "covered" ? (turn === "white" ? "covered" : "danger") : "";
    return tone ? [{ file: Number(square[0]), rank: square.charCodeAt(1) - 96, tone: tone as "key" | "covered" | "danger" }] : [];
  });
});

/*
 * 囲い完成の知らせ。対CPUの対局で、プレイヤーが定跡図鑑の囲いを完成させた瞬間に出す。1局で同じ囲いは1回だけ。
 * 初めての囲いなら、終局後にコレクションの印がつくことを添える。
 */
const CASTLE_CALLOUT_MS = 1600;
/** コツの札は文が長いぶん、囲いの札より長く出す(21-14-2)。 */
const TIP_CALLOUT_MS = 2200;
const castleCallout = ref<{ id: number; label: string; first: boolean; tip?: { title: string; line: string; head?: string } } | null>(null);
let castleCalloutTimer: ReturnType<typeof setTimeout> | undefined;
function showCastleCallout(label: string) {
  const first = !loadCollection(browserStorage()).formations?.[label];
  clearTimeout(castleCalloutTimer);
  castleCallout.value = { id: Date.now(), label, first };
  castleCalloutTimer = setTimeout(() => { castleCallout.value = null; }, CASTLE_CALLOUT_MS);
}

/*
 * 技の演出(docs/design/move-waza-design.md)。手筋・囲い・戦法を使った手に、名前の帯と盤の光を出す。
 * 自分の技は大きく(1局で同じ技の2回目からと相手の技は小さく)。詰ませた手・終局の手では出さない(終局の判子が出る)。
 * 表示補助の「技の演出」で消せる(はじめは付いている)。
 */
const STRATEGY_LABELS = new Set(COLLECTION_CATALOG.filter(({ kind }) => kind === "strategy").map(({ label }) => label));
const FORMATION_LABELS = new Set(COLLECTION_CATALOG.map(({ label }) => label));
/** 1局で組んだ囲いのうち、いちばん後のもの(終局で崩されていても統計に数える)。 */
function lastFormedCastle(side: { formed?: string[] }) {
  return [...(side.formed ?? [])].reverse().find((name) => CASTLE_LABELS.has(name)) ?? "";
}
// 全部・かんたん(どの★も小さな帯だけ)・なし(docs/design/formation-detect-design.mdの6-7。棋桜の簡易表示にならう)。
const WAZA_EFFECT_ORDER = ["on", "simple", "off"] as const;
const wazaEffectChoice = ref<"on" | "simple" | "off">((() => {
  try {
    const saved = browserStorage()?.getItem(WAZA_EFFECT_KEY);
    return saved === "off" || saved === "simple" ? saved : "on";
  } catch {
    return "on";
  }
})());
const wazaEffectEnabled = computed(() => wazaEffectChoice.value !== "off");
const WAZA_EFFECT_TEXT = { on: "全部", simple: "かんたん", off: "なし" } as const;
/** 押すたびに 全部 → かんたん → なし → 全部。 */
function toggleWazaEffect() {
  const at = WAZA_EFFECT_ORDER.indexOf(wazaEffectChoice.value);
  wazaEffectChoice.value = WAZA_EFFECT_ORDER[(at + 1) % WAZA_EFFECT_ORDER.length];
  if (!wazaEffectEnabled.value) clearWaza();
  try {
    browserStorage()?.setItem(WAZA_EFFECT_KEY, wazaEffectChoice.value);
  } catch {
    // 保存できなくても、この画面のあいだは切り替える。
  }
}
const wazaCutin = ref<WazaCutinView | null>(null);
const wazaGlow = ref<{ id: number; square: string; tier: string; mine: boolean; targets: string[]; pieces?: string[]; edge?: boolean; look?: string } | null>(null);
// 形を作る駒を光らせるための、名前ごとの形(規則と定跡補助の完成形。docs/design/formation-detect-design.mdの6-2)。
const FORMATION_SHAPES = formationShapes(hiraganaFormationMaster, [...OPENING_CASTLES, ...OPENING_STRATEGIES]);
let wazaSeq = 0;
let wazaTimer: ReturnType<typeof setTimeout> | undefined;
let wazaGlowTimer: ReturnType<typeof setTimeout> | undefined;
/** この対局で出した技(側と技ごと。2回目からは小さく)。 */
let wazaShown = new Set<string>();
const wazaAudio = createWazaAudio();
/** 光の輪と赤い輪は、帯より少し長く残す(どの駒の手だったか見返せる)。 */
const WAZA_GLOW_MIN_MS = 1200;
function clearWaza() {
  clearTimeout(wazaTimer);
  clearTimeout(wazaGlowTimer);
  wazaCutin.value = null;
  wazaGlow.value = null;
}
function wazaActive() {
  return wazaEffectEnabled.value && active.value && matchStarted.value && !reviewMode.value && !tutorialMatch.value && normalizedMode.value === "cpu";
}
/**
 * 指した手の技を1つ選んで出す。出したら真。
 * @param previous 指す前の局面
 * @param before その手の前の、自分と相手の囲い・戦法の名前
 * @param tip 同じ手で教室のコツの形ができたか(帯に「コツどおり！」を添える)
 */
function noteWaza(previous: string, usi: string, before: { player: Set<string>; opponent: string[] }, tip: boolean) {
  if (!wazaActive() || resultAfterMove(record.value)) return false;
  const mover = previous.split(" ")[1] === "w" ? "white" : "black";
  const mine = mover === playerColorKey.value;
  const formations = formationWaza({
    before: collectionFormationNames(mine ? before.player : before.opponent, FORMATION_LABELS),
    after: collectionFormationNames(mine ? matchFormationNames : formedNamesFromState(formationState.value, mover), FORMATION_LABELS),
    castles: CASTLE_LABELS,
    strategies: STRATEGY_LABELS,
  });
  const waza = pickWaza([...detectWazaTesuji({ sfenBefore: previous, usi }), ...formations]);
  if (!waza) return false;
  // ペア将棋で相棒が指した手筋は、相棒の名前で出す(図鑑の印はあなたの手だけなので「はじめて！」も付けない)。
  const mate = waza.kind === "tesuji" && mine && pairMatch.byMate() ? pairMatch.mateName.value : "";
  const key = wazaRepeatKey(mate ? "mate" : mine ? "player" : "cpu", waza);
  const repeat = wazaShown.has(key);
  wazaShown.add(key);
  const collection = loadCollection(browserStorage());
  const first = mine && !mate && !repeat && (waza.kind === "tesuji" ? !collection.tesuji?.[waza.id] : !collection.formations?.[waza.name]);
  // 進化のもと(1局で組んだ形のうち、進化のもとをたどって見つかるもの。「高美濃 → 銀冠」)。
  const evolved = waza.kind === "tesuji" ? "" : evolvedFrom(waza.name, collectionFormationNames(mine ? before.player : before.opponent, FORMATION_LABELS));
  const simple = wazaEffectChoice.value === "simple";
  const view = wazaPresentation(waza, { mine, repeat, first, tip, evolved, simple, mate });
  // ★3から、形を作る駒を玉に近い順(戦法は動いた駒に近い順)に光らせる。
  const pieces = view.glow && waza.kind !== "tesuji"
    ? formationGlowSquares(FORMATION_SHAPES.get(waza.name) ?? [], parseSfenBoard(currentSfen.value), mover, { kind: waza.kind, moved: usi.slice(2, 4) })
    : [];
  wazaSeq += 1;
  clearTimeout(wazaTimer);
  clearTimeout(wazaGlowTimer);
  wazaCutin.value = { id: wazaSeq, ...view };
  wazaGlow.value = { id: wazaSeq, square: usi.slice(2, 4), tier: waza.tier, mine, targets: waza.targets, pieces, edge: view.edge, look: view.look };
  wazaTimer = setTimeout(() => { wazaCutin.value = null; }, view.ms);
  wazaGlowTimer = setTimeout(() => { wazaGlow.value = null; }, Math.max(view.ms, WAZA_GLOW_MIN_MS));
  // 自分の大きな帯のあいだは、CPUの応手を少し待たせる(盤を触れば打ち切る。4-2の7)。
  if (view.holdMs) impactHoldUntil = Math.max(impactHoldUntil, performance.now() + view.holdMs);
  // 駒音のあとに鳴らす(駒音を消さない。4-4)。2回目からの自分の技は★の音にする。
  const chimeTier = view.size === "big" ? waza.tier : "normal";
  wazaAudio.play(wazaChime(chimeTier, { mine }), 90, wazaSample(chimeTier, { mine }));
  return true;
}

/** 読み切りが始まった(構えのまま王手をかけた)。技の帯で「読み切り」を1回出し、やこび姫が1行だけ言って、あとは黙る。 */
function startReadOut() {
  if (wazaEffectEnabled.value) {
    clearWaza();
    const simple = wazaEffectChoice.value === "simple";
    const ms = simple ? WAZA_MS.small : WAZA_MS.rare;
    wazaSeq += 1;
    wazaCutin.value = { id: wazaSeq, size: simple ? "small" : "big", mine: true, kindLabel: READ_OUT_TEXT.bandKind, name: READ_OUT_TEXT.name, suffix: "", tier: "rare", stars: 0, badge: "", ms, readOut: true };
    wazaTimer = setTimeout(() => { wazaCutin.value = null; }, ms);
    if (!simple) impactHoldUntil = Math.max(impactHoldUntil, performance.now() + WAZA_HOLD_MS.rare);
  }
  coachAdviceScheduler.reset();
  if (coachLevel.value !== "off") showCoachAdvice({ key: READ_OUT_START_KEY, text: READ_OUT_TEXT.start });
}
const READ_OUT_START_KEY = "read-out-start";

/**
 * 1局の山場と名前(docs/design/game-climax-design.md)。手番ごとの勝率の線もここに残し、観戦記・感想戦・1局の名前が同じ線を使う。
 */
const climax = useGameClimax({
  live: () => plainCpuMatch() && active.value && matchStarted.value,
  effect: () => wazaEffectChoice.value,
  tellsRate: () => coachLevel.value !== "off",
  quiet: () => readOut.quiet.value,
  busy: () => Boolean(checkCallout.value || furigomaCallout.value || stageCard.value || wazaCutin.value),
  game: () => ({ moves: [...moveHistory], initialSfen: matchInitialSfen.value, color: playerColorKey.value, flip: flipBoard.value }),
  noteReversal: (ply) => highlights.note("reversal", ply),
  hold: (ms) => { impactHoldUntil = Math.max(impactHoldUntil, performance.now() + ms); },
  glow: () => showBoardImpact(IMPACT_STAGE.FINISH),
  // いまある技の鈴を使う(音は足さない)。
  chime: (kind) => {
    const tier = kind === "reversal" ? "rare" : "normal";
    wazaAudio.play(wazaChime(tier, { mine: true }), 0, wazaSample(tier, { mine: true }));
  },
  // 帯のあとの一言(8章)。逆転と羽生マジックは相手、しのいだは相棒(やこび姫・羽音・百花)。
  voice(kind) {
    const ply = moveHistory.length;
    const opponent = tournamentOpponent.value;
    const speaker = climaxSpeaker(kind, { opponent: Boolean(opponent), coach: coachLevel.value !== "off" });
    const answer = () => { if (opponent) showPresence("speech", `${opponent.name}「${climaxOpponentLine(kind, opponent, ply)}」`); };
    if (speaker === "partner") {
      return () => {
        // 詰みや危険の知らせが出ているか、盤が進んでいたら相棒は譲り、大会なら相手が言う。
        if (canPartnerSpeak(coachAdviceScheduler.displayed(), { sfen: currentSfen.value, ply: moveCount.value }, ply)) showCoachAdvice(siegeAdvice(ply));
        else answer();
      };
    }
    if (speaker !== "opponent") return null;
    // 逆転の一言は「苦しい」の一言を兼ねる(すぐあとに同じ気持ちを二度言わない)。
    if (kind === "reversal" && !opponentSaid.includes("behind")) opponentSaid = [...opponentSaid, "behind"];
    return answer;
  },
});

/** ply手目の手を、先後の印を付けて「☗4五桂」と書く。 */
const markedMove = (ply: number) => `${isBlackMoveIndex(ply - 1) ? "☗" : "☖"}${formatHintMove(moveHistory[ply - 1], sfenAtPly(ply - 1))}`;
/** 対局中の神の一手と羽生マジック(docs/design/magic-move-design.mdの11章)。値は悪手判定の読みを使う。 */
const rareMoves = useRareMoves({
  // 再開やリロードの直後は、読み込みが終わるのを待つ(CPUの応手は待たせない。間に合わない手は神の一手と言わないだけ)。
  predict: humanPolicy.predictWhenReady,
  enabled: () => normalizedMode.value === "cpu" && active.value && !reviewMode.value && coachLevel.value === "detailed",
  magic: () => !pairGame.value,
  game: () => ({ moves: moveHistory, initialSfen: matchInitialSfen.value }),
  readMoves: readMovesSideBySide,
  peerRating: () => peerPolicyRating(ratingState.value, cpuStrengthLevel()),
  reveal(magic) {
    const label = markedMove(magic.ply);
    highlights.note("magic", magic.ply, null, magic.revealPly);
    // 読み切り中は、ほめ言葉と同じく光と音も控える(札には残す)。
    if (!readOut.quiet.value) {
      moveSounds.play("god");
      showBoardImpact(IMPACT_STAGE.GOD);
      holdForImpact(IMPACT_STAGE.GOD);
    }
    climax.showMagic(label);
    showCoachAdvice(magicReveal(label));
    persistMatchState();
  },
});
/** 明かした手番のあいだ、羽生マジックで動いた駒の升を緑で示す(どの手のことかが盤で分かるように)。 */
const magicMarks = computed(() => {
  const { magic } = rareMoves;
  if (!magic.value || magic.value.revealPly !== moveCount.value || reviewMode.value || !active.value) return [];
  const square = moveHistory[magic.value.ply - 1]?.slice(2, 4) ?? "";
  const mark = { file: Number(square[0]), rank: square.charCodeAt(1) - 96, tone: "key" as const };
  return record.value.position.board.at(new Square(mark.file, mark.rank))?.color === humanColor.value ? [mark] : [];
});

/*
 * 対局でコツの形ができた瞬間(docs/design/nyumon-mode-design.mdの21-14-2と22章)。教室の「すぐ使えるコツ」でクリアしたコツが
 * プレイヤーの手でできたら数え、囲いの札と同じ場所に「コツどおり！」を出す。同じコツは1局に1回。
 * 札は、そのコツを使ったのが3回目までのあいだだけ(慣れたら数えるだけ)。詰ませた手のコツは結果の窓の行にだけ出す。
 * 対局の始め(と復元した局面)ですでにできている形は、その対局では出さない。
 */
let tipMomentsFired = new Set<string>();
let tipMomentsLearned: string[] = [];
/** この対局で使えたコツ。結果の窓の「教室のコツ」の行に並べる(22-3)。 */
const matchTipsUsed = ref<{ id: string; short: string }[]>([]);
/** 札を出した手(指したあとのmoveHistoryの長さ)。その手では、同じ形の手筋のほめ言葉を出さない(22-1)。 */
let tipCalloutHistoryLength = -1;
function resetTipMoments() {
  wazaShown = new Set();
  clearWaza();
  tipMomentsLearned = learnedTips(loadTutorialProgress(browserStorage()));
  tipMomentsFired = new Set(startTipMoments(currentSfen.value, playerColorKey.value));
  matchTipsUsed.value = [];
  tipCalloutHistoryLength = -1;
}
/** コツを使えたことを数え、札に出す1つ(まだ3回目までのもの)を返す。 */
function useTips(moments: { id: string; short: string; title: string; line: string }[]) {
  const store = browserStorage();
  let callout: (typeof moments)[number] | null = null;
  for (const moment of moments) {
    const usesBefore = loadTipUses(store)[moment.id] ?? 0;
    tipMomentsFired.add(moment.id);
    noteTipUse(store, moment.id);
    matchTipsUsed.value = [...matchTipsUsed.value, { id: moment.id, short: moment.short }];
    if (!callout && tipCalloutDue(usesBefore)) callout = moment;
  }
  return callout;
}
function tipsCounted() {
  // 研究の対局は記録に数えない(docs/design/research-mode-design.mdの3-6)。
  // ペア将棋は、半分が相棒の手なので数えない(docs/design/pair-shogi-design.mdの2章の6)。
  return !reviewMode.value && !measureMode.value && !tutorialMatch.value && !researchMatch.value && !pairGame.value && normalizedMode.value === "cpu";
}
function notePlayerTipMoment(previous: string, usi: string) {
  if (!active.value || !tipsCounted()) return null;
  const color = playerColorKey.value;
  if ((previous.split(" ")[1] === "w" ? "white" : "black") !== color) return null;
  // syncPositionはmoveHistoryに足す前に呼ばれるので、moveHistoryはこの手を指す前までの手。
  const moments = tipMoments({ before: previous, usi, after: currentSfen.value, color, learned: tipMomentsLearned, fired: tipMomentsFired, history: moveHistory });
  if (!moments.length) return null;
  const callout = useTips(moments);
  if (callout) tipCalloutHistoryLength = moveHistory.length + 1;
  return callout;
}
/** 詰ませて勝ったときの、詰ませた手のコツ(頭金・下段に落とす・駒を捨てて詰ます)。結果の窓の行にだけ出す。 */
function noteMateTips() {
  if (!tipsCounted()) return;
  useTips(mateTipMoments({ moves: [...moveHistory], initialSfen: matchInitialSfen.value, color: playerColorKey.value, learned: tipMomentsLearned, fired: tipMomentsFired }));
}
function showTipCallout(moment: { title: string; line: string }) {
  clearTimeout(castleCalloutTimer);
  castleCallout.value = { id: Date.now(), label: moment.title, first: false, tip: { title: moment.title, line: moment.line } };
  castleCalloutTimer = setTimeout(() => { castleCallout.value = null; }, TIP_CALLOUT_MS);
}

/** ペア将棋の連携の札。囲い・戦法の完成の札が出たばかりなら、そちらを残す(1手に札は1枚。docs/design/pair-shogi-design.mdの4章)。 */
function showPairLink({ label, line }: { label: string; line: string }) {
  if (castleCallout.value && Date.now() - castleCallout.value.id < 300) return;
  clearTimeout(castleCalloutTimer);
  castleCallout.value = { id: Date.now(), label, first: false, tip: { head: "連携", title: label, line } };
  castleCalloutTimer = setTimeout(() => { castleCallout.value = null; }, CASTLE_CALLOUT_MS);
}

const boardAttackMarks = computed(() => (
  attackGuideVisible.value ? attackMap(currentSfen.value) : []
));
const learningStartBlocked = computed(() => (
  learningFormationResult.value !== null && !learningFormationResult.value.ok
));
// 平手以外の開始局面では、平手用の定跡（やこび姫補助・CPUの定跡）を当てはめない。
// 棋力測定の対局では、作戦の案内(定跡の手順・AIの候補)を出さない。案内どおりに指した手は、本人の力として測れない。
const openingGuideAvailable = computed(() => matchInitialSfen.value === STANDARD_SFEN && !measureMode.value);
/** 作戦を選んでいないあいだは、補助の欄を「戦法・囲いを選ぶ」の1行のボタンにたたむ(選べるときだけ)。 */
const openingGuideCollapsed = computed(() =>
  planChoiceOpen.value &&
  !selectedStrategy.value &&
  !selectedCastle.value
);
const pregameUsesCustomStart = computed(() => (
  matchKind.value === "learning" && learningStartType.value !== "standard"
));

// ===== 作戦カード(docs/design/opening-guide-ux-design.md) =====
/** 開いている作戦カードのシート。対局準備から開くか、対局中の補助の欄から開くか。 */
const planSheet = ref<"" | "pregame" | "game" | "cpu">("");
const showAllPlans = ref(loadShowAllPlans(browserStorage()));
/** もう見た作戦(NEWを外す)。まだ一度もシートを開いていなければnull。 */
const seenPlanIds = ref<Set<string> | null>(loadSeenPlans(browserStorage()));
/** 対局で形を完成させたら読み直す(コレクションの印から解放を計算するため)。 */
const planCollectionVersion = ref(0);
/** 戦法占いで出た作戦。まだ使えない段でも使える(占いのごほうび)。 */
const fortunePlanIds = ref<string[]>(loadFortunePlans(browserStorage()));
/** 作戦の助言で「にする」を押した作戦。占いと同じく、まだ使えない段でも使える。 */
const coachPlanIds = ref<string[]>(loadCoachPlans(browserStorage()));
function onFortuneResult() {
  fortunePlanIds.value = loadFortunePlans(browserStorage());
}
/** 初段相当以上の人は、最初から全部の作戦を使える(安全網)。 */
const PLAN_ALL_LEVEL = CPU_STRENGTH_PRESETS.find(({ label }) => label.includes("初段"))?.level ?? 32;
const planFormations = computed(() => {
  void planCollectionVersion.value;
  void pregameOpen.value;
  return loadCollection(browserStorage()).formations as { [label: string]: { count: number } };
});
function planUnlocksFor(formations: { [label: string]: { count: number } }) {
  const ryuoTally = (ratingState.value.events as { [event: string]: { wins: number; losses: number; draws: number } } | undefined)?.ryuo;
  const ryuoGames = ryuoTally ? ryuoTally.wins + ryuoTally.losses + ryuoTally.draws : 0;
  return openingUnlocks({
    formations,
    tutorialProgress: homeTutorialProgress.value,
    ryuoPlayed: ryuoGames > 0 || ryuoCareer.value.seasons > 0,
    welcomeChoice: homeWelcomeChoice.value,
    strong: ratingState.value.games > 0 && recommendedLevel(ratingState.value.rating) >= PLAN_ALL_LEVEL,
    showAll: showAllPlans.value,
    extraIds: [...fortunePlanIds.value, ...coachPlanIds.value],
  });
}
const planUnlocks = computed(() => planUnlocksFor(planFormations.value));

/**
 * 今の局面から組める戦法・囲い。対局準備では、手番の色で使えない戦法(先手だけの戦法など)だけを外す。
 * 対局中は今の補助の欄と同じ判定を、選んでいる相方の作戦に縛られずに行う(カードは戦法と囲いを組で替えるため)。
 */
function planAvailability(context: "pregame" | "game") {
  if (context === "pregame") {
    const color = pregamePlayerColor.value;
    const usable = (definition: (typeof OPENING_STRATEGIES)[number] | (typeof OPENING_CASTLES)[number]) => {
      const colors = openingAvailabilityForColor(definition, color)?.colors;
      return !colors || colors.includes(color);
    };
    return {
      strategies: new Set(OPENING_STRATEGIES.filter(usable).map(({ id }) => id)),
      castles: new Set(OPENING_CASTLES.filter(usable).map(({ id }) => id)),
    };
  }
  const { committedRookStyle, currentFormations, legalMoves, playerIsBlack, playerMoves, sfen } = openingAvailabilityContext.value;
  const available = (kind: "strategy" | "castle"): Set<string> => new Set(availableOpeningDefinitions({
    definitions: kind === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES,
    kind,
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    moveHistory,
    legalMoves,
    detectedFormations: currentFormations,
    currentSfen: sfen,
    rookStyle: committedRookStyle,
  }).map(({ id }) => String(id)));
  // 手順の途中を広く認める判定だけだと、中盤でも棒銀などが並ぶ。完成形まで今の局面から届くものだけを残す。
  const buildable = planBuildable.value;
  const strategies = new Set([...available("strategy")].filter((id) => buildable.strategies.has(id)));
  const castles = new Set([...available("castle")].filter((id) => buildable.castles.has(id)));
  // 選んでいる作戦は、相手を待つ一時的な局面でもカードから消さない。
  if (selectedStrategy.value) strategies.add(selectedStrategy.value);
  if (selectedCastle.value) castles.add(selectedCastle.value);
  return { strategies, castles };
}
/**
 * 今の局面から完成形まで、あと何手(自分の手)で組めるか。届く戦法・囲いだけが入る(13章)。
 * 完成形までの距離が、平手の初形からの距離(短い作戦は最低OPENING_GUIDE_MAX_DISTANCE)を越えたら、もう組めないとみなす。
 */
const planBuildable = computed(() => {
  const { committedRookStyle, playerIsBlack, sfen } = openingAvailabilityContext.value;
  const color = playerIsBlack ? "black" : "white";
  const limit = OPENING_STRATEGIES.length + OPENING_CASTLES.length;
  const rookStyle = committedRookStyle ?? undefined;
  return {
    strategies: new Map(nearestOpeningStrategies({ color, currentSfen: sfen, moveHistory, rookStyle, limit })
      .map(({ id, distance }) => [id, distance] as const)),
    castles: new Map(nearestOpeningCastles({ color, currentSfen: sfen, rookStyle, limit })
      .map(({ id, distance }) => [id, distance] as const)),
  };
});
/** 作戦を選び直せる手数。助言(coach-advice.mjs)・棋力測定の「序盤」と同じく30手目まで。 */
const PLAN_CHOICE_MAX_PLY = 30;
/** 作戦カードから作戦を選べるか。序盤のうちで、今の局面から組める作戦が1枚でもあるときだけ。 */
const planChoiceOpen = computed(() => {
  void currentSfen.value;
  if (!openingGuideAvailable.value || reviewMode.value || moveHistory.length > PLAN_CHOICE_MAX_PLY) return false;
  return planEntries("game").some(({ plan, locked }) => !locked && plan.id !== selectedPlanId.value);
});
/** 選んだ作戦の札を出すか。完成したあとや形作りの期限のあとは、序盤のうちと、完成後の候補手を出しているあいだだけ。 */
const planCardShown = computed(() => {
  if (!openingGuideAvailable.value || (!selectedStrategy.value && !selectedCastle.value)) return false;
  if (!openingPlanSettled.value) return true;
  return moveHistory.length <= PLAN_CHOICE_MAX_PLY || openingCombinedFollowupCandidates.value.length > 0;
});
/** 定跡の案内が出すものがあるか(駒落ちの学習対局の「お休み」の1行は数えない)。 */
const openingGuideContent = computed(() => (
  openingGuideCollapsed.value
  || planCardShown.value
  || Boolean(planInterruption.value || coachPlanOffer.value || castleSwitchOffer.value || castleEvolveOffer.value || lunchOffer.value || dayBreakOffer.value)
  || rangingRookChoiceRequired.value
  || strategyCompletionChoiceRequired.value
  || Boolean(nearCompletionPrompt.value)
));
/** 補助の欄を出すか。出すものが何もなくなったら(中盤で作戦なし・組める作戦もない)、欄ごと消す。 */
const openingGuideShown = computed(() => (
  openingGuideContent.value
  || (matchKind.value === "learning" && !openingGuideAvailable.value && !phaseGuide.value)
));

// ---- 序盤のあとの補助(docs/design/phase-guide-design.md)。定跡の案内が終わった欄を、中盤は作戦ボード、終盤は寄せの速度計にする。

/**
 * やこび姫の助言が読んだ局面と、その読み(評価値はプレイヤーから見た値)。欄は今の局面の読みだけを使い、新しく探索しない(6章)。
 */
const phaseReading = shallowRef<{
  sfen: string;
  score: EngineEvaluation | null;
  mateThreat: boolean | null;
  bestMove: string;
  bestGivesCheck: boolean;
  bestGivesMateThreat: boolean | null;
} | null>(null);
/** 作戦ボード・寄せの速度計を出せる対局か(3章)。CPUとの対局で、助言が「なし」でないとき。測定・振り返りでは出さない。 */
const phaseGuideAllowed = computed(() => (
  active.value && matchStarted.value && !reviewMode.value && !measureMode.value
  && normalizedMode.value === "cpu" && coachLevel.value !== "off"
));
/** この対局で終盤に入った手数(3章。いちど入ったら終盤のまま。待ったでそれより前へ戻ったら消す)。 */
const phaseEndgameFrom = ref<number | null>(null);
watch([currentSfen, moveCount], ([sfen, ply]) => {
  if (phaseEndgameFrom.value !== null && ply < phaseEndgameFrom.value) {
    phaseEndgameFrom.value = null;
    gaugeLog.value = [];
  }
  if (phaseEndgameFrom.value === null && isEndgame(sfen, ply)) phaseEndgameFrom.value = ply;
});
/** 読み切り中は、始まる前の欄のまま止める(詰みがあるかを教えない。docs/design/read-out-design.mdの3章)。 */
let heldPhaseGuide: ReturnType<typeof middleBoard> | ReturnType<typeof endgameGauge> | null = null;
const phaseGuide = computed(() => {
  if (!readOut.quiet.value || !heldPhaseGuide || !phaseGuideAllowed.value) heldPhaseGuide = livePhaseGuide();
  return heldPhaseGuide;
});
function livePhaseGuide(): ReturnType<typeof middleBoard> | ReturnType<typeof endgameGauge> | null {
  if (!phaseGuideAllowed.value) return null;
  const sfen = currentSfen.value;
  const ply = moveHistory.length;
  const reachedEndgame = phaseEndgameFrom.value !== null && ply >= phaseEndgameFrom.value;
  const phase = guidePhase({ sfen, ply, openingShown: openingGuideContent.value, reachedEndgame });
  if (phase === "opening") return null;
  const color = humanColor.value === Color.WHITE ? "white" : "black";
  const saved = phaseReading.value;
  const reading = saved && saved.sfen === sfen ? saved : null;
  if (phase === "endgame") {
    return endgameGauge({ sfen, color, reading, ...(readOut.quiet.value ? { myTurn: true, mateNow: false, threatNow: false } : boardMates(sfen, color)) });
  }
  const totals = materialBalance(sfen, matchInitialSfen.value);
  const materialDiff = totals[color] - totals[color === "black" ? "white" : "black"];
  return middleBoard({ sfen, color, materialDiff, reading });
}
/**
 * 盤から数える1手詰め(docs/design/phase-guide-design.mdの10章)。助言の設定によらず使う。同じ局面は1回だけ数える。
 * プレイヤーの手番: mateNow=1手詰めがある、threatNow=手番を渡すと相手に1手詰め(自玉が詰めろ)。
 * 相手の手番(指したあと): threatNow=相手に1手詰め(詰めろが残った)、mateNow=手番を渡すとプレイヤーに1手詰め(詰めろをかけた)。
 */
let boardMatesMemo: { sfen: string; value: { myTurn: boolean; mateNow: boolean; threatNow: boolean } } | null = null;
function boardMates(sfen: string, color: "black" | "white") {
  if (boardMatesMemo?.sfen === sfen) return boardMatesMemo.value;
  const myTurn = (sfen.trim().split(/\s+/)[1] === "w" ? "white" : "black") === color;
  const mateIn = (target: string | null) => {
    if (!target) return false;
    try {
      return Boolean(findMateInOne(target));
    } catch {
      return false;
    }
  };
  const here = mateIn(sfen);
  const passed = mateIn(flipSideToMove(sfen));
  const value = myTurn ? { myTurn, mateNow: here, threatNow: passed } : { myTurn, mateNow: passed, threatNow: here };
  boardMatesMemo = { sfen, value };
  return value;
}
/** 寄せの速度計の段の記録(10章)。終局後の「寄せのふり返り」に使う。新しい対局・終盤より前への待ったで消す。 */
const gaugeLog = shallowRef<Array<{ ply: number; myTurn: boolean; attack: number; risk: number }>>([]);
const phaseMiddle = computed(() => (phaseGuide.value?.phase === "middle" ? phaseGuide.value as ReturnType<typeof middleBoard> : null));
const phaseEnd = computed(() => (phaseGuide.value?.phase === "endgame" ? phaseGuide.value as ReturnType<typeof endgameGauge> : null));
/** はじめての1行(3章)。段階が替わったはじめての1回だけ、その手から3手(自分の手番で数えて)ほど出す。 */
const PHASE_INTRO_PLIES = 6;
const phaseIntroSeen = ref(loadPhaseIntroSeen());
const phaseIntro = ref<{ phase: "middle" | "endgame"; ply: number } | null>(null);
const phaseIntroText = computed(() => {
  const guide = phaseGuide.value;
  const intro = phaseIntro.value;
  if (!guide || !intro || intro.phase !== guide.phase || moveHistory.length - intro.ply >= PHASE_INTRO_PLIES) return "";
  return guide.phase === "middle" ? PHASE_GUIDE_TEXT.middleIntro : PHASE_GUIDE_TEXT.endgameIntro;
});
watch(() => phaseGuide.value?.phase ?? null, (phase) => {
  if (!phase || phaseIntroSeen.value[phase]) return;
  phaseIntro.value = { phase, ply: moveHistory.length };
  phaseIntroSeen.value = markPhaseIntroSeen(phase);
});
watch(() => (phaseEnd.value ? [phaseEnd.value.myTurn, phaseEnd.value.attack.level, phaseEnd.value.risk.level] : null), (levels) => {
  if (!levels || !phaseGuideAllowed.value) return;
  // ペア将棋の相棒の手番は、あなたの「見逃した」「受けなかった」に数えない。
  if (pairMatch.mateTurn.value) return;
  const [myTurn, attack, risk] = levels as [boolean, number, number];
  gaugeLog.value = noteGauge(gaugeLog.value, { ply: moveCount.value, myTurn, attack, risk });
});
/** 終局の窓の「寄せのふり返り」(10章)。押すと、その局面から検討する。 */
const gaugeMomentRows = computed(() => {
  const finished = result.value;
  if (!finished || !gaugeLog.value.length) return [];
  const player = humanColor.value;
  const mated = finished.reason === "checkmate";
  return gaugeMoments(gaugeLog.value, {
    wonByMateAt: mated && finished.winner === player ? finished.moveCount : null,
    mateFrom: mated && finished.winner === player ? finishingMate(moveHistory, { initialSfen: matchInitialSfen.value })?.from ?? null : null,
    lostByMateAt: mated && finished.winner !== null && finished.winner !== player ? finished.moveCount : null,
  });
});
function openGaugeMoment(ply: number) {
  enterAnalysisMode("ここが寄せの分かれ道だよ！ この局面から考えてみよう！");
  goToReviewLinePly(ply);
}
/** 寄せの速度計で、相手玉の段が上がったときだけ目盛りを光らせる(5章)。 */
const phaseAttackFlash = ref(false);
let phaseAttackFlashTimer: ReturnType<typeof setTimeout> | null = null;
watch(() => phaseEnd.value?.attack.level ?? 0, (level, previous) => {
  if (!level || !previous || level <= previous) return;
  phaseAttackFlash.value = true;
  if (phaseAttackFlashTimer) clearTimeout(phaseAttackFlashTimer);
  phaseAttackFlashTimer = setTimeout(() => { phaseAttackFlash.value = false; }, 600);
});
/*
 * 自作の定跡(docs/design/custom-opening-design.md)。保存を読んで定跡補助と作戦カードに入れる。
 * 分かれのある自作の定跡は、相手の手が分かれと合ったら、その分かれの手順に入れ直す(11章。syncMyOpeningLine)。
 */
const myOpenings = ref<MyOpening[]>(loadMyOpenings(browserStorage()));
const myOpeningsVersion = ref(0);
let myOpeningLines: { [id: string]: string[] } = {};
registerMyOpenings(myOpenings.value);
/** 師匠の1年で弟子に教えられる定跡(自作とみんなの定跡。docs/design/custom-opening-design.mdの12章)。 */
const masterOpeningChoices = computed(() => [...myOpenings.value, ...communityOpenings()].map((entry) => ({
  id: entry.id, label: entry.label, kind: entry.kind, moves: entry.blackMoves.length, author: entry.id.startsWith("cm-") ? entry.author : "",
})));
const openingMakerOpen = ref(false);
const openingMakerBase = ref<{ kind: "strategy" | "castle"; id: string } | null>(null);
const openingMakerView = ref<{ goBack: () => boolean } | null>(null);
let openingMakerFrom: "" | "pregame" | "game" = "";
function changeMyOpenings(list: MyOpening[]) {
  myOpenings.value = list;
  saveMyOpenings(browserStorage(), list);
  myOpeningLines = {};
  registerMyOpenings(list);
  myOpeningsVersion.value += 1;
  // 選んでいた自作の定跡を消したら、作戦なしにする。
  const ids = new Set(list.map(({ id }) => id));
  if (selectedStrategy.value.startsWith("my-") && !ids.has(selectedStrategy.value)) selectedStrategy.value = "";
  if (selectedCastle.value.startsWith("my-") && !ids.has(selectedCastle.value)) selectedCastle.value = "";
}
/** 作る画面を開く(作戦カードのシート・定跡図鑑から)。 */
function openOpeningMaker(base: { kind: "strategy" | "castle"; id: string } | null = null) {
  openingMakerFrom = planSheet.value === "game" ? "game" : planSheet.value === "pregame" ? "pregame" : "";
  if (planSheet.value) closePlanSheet();
  openingMakerBase.value = base;
  openingMakerOpen.value = true;
}
function closeOpeningMaker() {
  openingMakerOpen.value = false;
  openingMakerBase.value = null;
  // 作戦カードのシートから開いたら、シートへ戻る。
  if (openingMakerFrom) openPlanSheet(openingMakerFrom);
  openingMakerFrom = "";
}
/** 作る画面の「この定跡で指す」。対局中はその作戦にし、ほかは対局準備で選んだ状態にする。 */
function playMyOpening(id: string) {
  const plan = openingPlanById(`my:${id}`);
  openingMakerOpen.value = false;
  openingMakerBase.value = null;
  const from = openingMakerFrom;
  openingMakerFrom = "";
  if (!plan) return;
  if (from === "game") {
    applyPlan(plan.id, plan.castles[0] ?? "", "game");
    return;
  }
  dexOpen.value = false;
  if (from === "pregame" && pregameOpen.value) {
    applyPlan(plan.id, plan.castles[0] ?? "", "pregame");
    return;
  }
  confirmDiscardSuspended(() => {
    matchKind.value = "normal";
    closeHome();
    applyPlan(plan.id, plan.castles[0] ?? "", "pregame");
  });
}
/** 分かれのある自作の定跡で、相手の手に合う手順へ入れ直す(11章)。 */
function syncMyOpeningLine() {
  const ids = [selectedStrategy.value, selectedCastle.value].filter((id) => id.startsWith("my-"));
  if (!ids.length) return;
  const playerIsBlack = humanColor.value === Color.BLACK;
  const canonical = (usi: string) => (playerIsBlack ? usi : mirrorUsiMove(usi));
  const ownMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack).map(canonical);
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack).map(canonical);
  const lines: { [id: string]: string[] } = {};
  for (const id of ids) {
    const opening = myOpenings.value.find((entry) => entry.id === id);
    if (!opening?.branches.length) continue;
    const line = myOpeningLine(opening, { ownMoves, opponentMoves, playerFirst: isBlackMoveIndex(0) === playerIsBlack });
    if (line.branch >= 0) lines[id] = line.moves;
  }
  if (JSON.stringify(lines) === JSON.stringify(myOpeningLines)) return;
  myOpeningLines = lines;
  registerMyOpenings(myOpenings.value, lines);
}
function planEntries(context: "pregame" | "game"): OpeningPlanEntry[] {
  const unlocks = planUnlocks.value;
  const formations = planFormations.value;
  const { strategies, castles: castleIds } = planAvailability(context);
  const seen = seenPlanIds.value;
  // 自作の定跡のカード(docs/design/custom-opening-design.md)。保存を直したら並べ直す。
  void myOpeningsVersion.value;
  return [...ALL_OPENING_PLANS, ...CUSTOM_OPENING_PLANS].flatMap((plan) => {
    if (plan.strategyId && !strategies.has(plan.strategyId)) return [];
    const castles = plan.castles.filter((id) => castleIds.has(id));
    // 囲いだけのカードと矢倉のカードは、囲いが組めなければ外す。
    if ((!plan.strategyId || plan.name) && !castles.length) return [];
    const locked = !plan.custom && !unlocks.unlocked.has(plan.id);
    return [{
      plan,
      castles,
      locked,
      condition: unlocks.condition(plan.id),
      isNew: !locked && seen !== null && !seen.has(plan.id),
      count: planCompletedCount(plan, formations),
      distance: context === "game" ? planDistance(plan, castles) : undefined,
    }];
  });
}
/** カードの「完成まであと◯手」。戦法のカードは戦法の、囲いだけのカードはいちばん近い囲いの残り手数。 */
function planDistance(plan: { strategyId: string }, castles: string[]) {
  const { strategies, castles: castleDistances } = planBuildable.value;
  if (plan.strategyId) return strategies.get(plan.strategyId);
  const near = castles.map((id) => castleDistances.get(id)).filter((distance): distance is number => distance !== undefined);
  return near.length ? Math.min(...near) : undefined;
}
/**
 * CPUの作戦カード。CPUが指せる戦法(cpu-opening-repertoire.mjs)と、CPUの手番の色で使える作戦だけを並べる。
 * 相手の作戦なので、解放の段とは関係なく全部選べる。
 */
const cpuPlanEntries = computed<OpeningPlanEntry[]>(() => {
  const cpuColor = selectedPlayerColor.value === "black" ? "white" : "black";
  const supported = new Set<string>(CPU_OPENING_STRATEGY_IDS);
  const usable = (definition: (typeof OPENING_STRATEGIES)[number] | (typeof OPENING_CASTLES)[number]) => {
    const colors = openingAvailabilityForColor(definition, cpuColor)?.colors;
    return !colors || colors.includes(cpuColor);
  };
  const strategies = new Set(OPENING_STRATEGIES.filter((definition) => supported.has(definition.id) && usable(definition)).map(({ id }) => id));
  const castleIds = new Set(OPENING_CASTLES.filter(usable).map(({ id }) => id));
  return ALL_OPENING_PLANS.flatMap((plan) => {
    if (plan.strategyId && !strategies.has(plan.strategyId)) return [];
    const castles = plan.castles.filter((id) => castleIds.has(id));
    if ((!plan.strategyId || plan.name) && !castles.length) return [];
    return [{ plan, castles, locked: false, condition: "", isNew: false, count: 0 }];
  });
});
const planSheetEntries = computed(() => {
  if (planSheet.value === "cpu") return cpuPlanEntries.value;
  return planSheet.value ? planEntries(planSheet.value) : [];
});
const selectedPlanId = computed(() => openingPlanFor(selectedStrategy.value, selectedCastle.value)?.id ?? "");
const cpuPlanId = computed(() => (
  cpuStrategyDetailsOpen.value ? openingPlanFor(cpuDetailedStrategy.value, cpuDetailedCastle.value)?.id ?? "" : ""
));
/** 作戦の名前。カードの名前があればそれを(「矢倉」)、なければ戦法＋囲い。 */
function openingPairLabel(strategyId: string, castleId: string) {
  const plan = openingPlanFor(strategyId, castleId);
  if (plan?.name && castleId === plan.castles[0]) return plan.name;
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === strategyId)?.label;
  const castle = OPENING_CASTLES.find(({ id }) => id === castleId)?.label;
  return [strategy, castle].filter(Boolean).join("＋");
}
/** 補助の欄・対局準備の行に出す、あなたの作戦の名前。 */
const selectedPlanLabel = computed(() => openingPairLabel(selectedStrategy.value, selectedCastle.value));
/** 補助の欄に「戦法」「囲い」を1行ずつ書く(前の2つの選択の分かりやすさを残す。13章)。 */
const selectedStrategyLabel = computed(() => OPENING_STRATEGIES.find(({ id }) => id === selectedStrategy.value)?.label ?? "");
const selectedCastleLabel = computed(() => OPENING_CASTLES.find(({ id }) => id === selectedCastle.value)?.label ?? "");

function markPlansSeen() {
  const ids = new Set([...(seenPlanIds.value ?? []), ...planUnlocks.value.unlocked]);
  seenPlanIds.value = ids;
  saveSeenPlans(browserStorage(), ids);
}
function openPlanSheet(context: "pregame" | "game" | "cpu") {
  // 初めて開いたときは、いま使える作戦を全部見たことにする(最初からNEWだらけにしない)。
  if (seenPlanIds.value === null) markPlansSeen();
  // 図鑑の戦法占いで出た作戦も、使えるようにしておく。
  onFortuneResult();
  planSheet.value = context;
}
/** コレクションのカードから開くときの、最初に開く作戦のくわしい画面(手順の再生と「この作戦にする」)。 */
const planSheetDetailId = ref("");
/**
 * やこびノートのコレクションのカードから、その作戦のくわしい画面を開く。対局準備の作戦カードとして開くので、
 * 「この作戦にする」で選んで、そのまま対局を始められる。
 */
function openPlanFromNote(planId: string) {
  confirmDiscardSuspended(() => {
    yakobiNoteOpen.value = false;
    closeHome();
    pregameReturn.value = { to: "note" };
    planSheetFromNote = true;
    planSheetDetailId.value = planId;
    openPlanSheet("pregame");
  });
}
/** やこびノートのコレクションから、定跡図鑑・手筋図鑑を開く(ノートは閉じる。戻る操作で図鑑から先に閉じられるように)。 */
function openDexFromNote(target: { kind: string; id: string }) {
  yakobiNoteOpen.value = false;
  dexFromNote.value = true;
  openDexFromTutorial(target);
}
function closePlanSheet() {
  planSheetDetailId.value = "";
  if (!planSheet.value) return;
  const context = planSheet.value;
  planSheet.value = "";
  // CPUの作戦カードは解放と関係なく全部並べるので、見たことにはしない。
  if (context !== "cpu") markPlansSeen();
  // ノートから開いて選ばずに閉じたら、対局準備を通さずにノートへ戻る。
  if (planSheetFromNote) leavePregame();
}
function togglePlanSwitch(on: boolean) {
  showAllPlans.value = on;
  saveShowAllPlans(browserStorage(), on);
}
/** 囲いのおすすめに使う、相手の飛車と角換わり(docs/design/opening-guide-ux-design.mdの14-3)。対局準備ではCPUの作戦の指定から。 */
function castleAdviceContext(context: "pregame" | "game") {
  if (context === "pregame") return { opponentRook: opponentRangingFor("pregame") ? "ranging" : "", bishopExchanged: false };
  const playerIsBlack = humanColor.value === Color.BLACK;
  const color = playerIsBlack ? "black" : "white";
  const opponentRook = inferOpeningRookStyle({
    color: playerIsBlack ? "white" : "black",
    playedMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack),
    currentSfen: currentSfen.value,
  }) ?? "";
  return { opponentRook, bishopExchanged: bishopExchangeState(currentSfen.value, color) === "exchanged" };
}
function applyPlan(planId: string, castleId: string, context: "pregame" | "game" | "cpu") {
  const plan = openingPlanById(planId);
  if (!plan) return;
  // 「おすすめ」は、いまの相手の様子で囲いを決め、対局中は相手が振った・角換わりの節目で替える(14-3・14-4)。
  if (castleId === AUTO_CASTLE && context !== "cpu") {
    const entry = planEntries(context).find((item) => item.plan.id === planId);
    castleId = recommendCastle({ castles: entry?.castles ?? plan.castles, ...castleAdviceContext(context) });
    selectedStrategy.value = plan.strategyId;
    selectedCastle.value = castleId;
    castleAuto.value = Boolean(castleId);
    castleAdviceAsked.value = [];
    if (context === "game") announceOpeningGuide();
    return;
  }
  castleAuto.value = false;
  if (context === "cpu") {
    cpuStrategyDetailsOpen.value = true;
    cpuDetailedStrategy.value = plan.strategyId;
    cpuDetailedCastle.value = plan.strategyId && !plan.name ? castleId : plan.castles[0] ?? "";
    cpuOpeningPlan = null;
    return;
  }
  selectedStrategy.value = plan.strategyId;
  selectedCastle.value = plan.strategyId && !plan.name ? castleId : plan.castles[0] ?? "";
  if (context === "game") announceOpeningGuide();
}
function choosePlan(planId: string, castleId: string) {
  const context = planSheet.value || "game";
  planSheetFromNote = false;
  closePlanSheet();
  applyPlan(planId, castleId, context);
}
function clearPlan() {
  const context = planSheet.value || "game";
  planSheetFromNote = false;
  closePlanSheet();
  selectedStrategy.value = "";
  selectedCastle.value = "";
  if (context === "game") {
    announceOpeningGuide();
    if (coachLevel.value !== "off") guideText.value = "作戦なしで自由に指そう！ 迷ったらいつでも選べるよ！";
  }
}
/** CPUの作戦を、大まかな方針(おまかせ・居飛車・振り飛車・奇襲戦法)にする。細かい戦法はCPUが局面を見て選ぶ。 */
function chooseCpuBroadPlan(value: string) {
  closePlanSheet();
  cpuStrategyDetailsOpen.value = false;
  cpuStrategy.value = value;
  cpuOpeningPlan = null;
}
/** 相手が振り飛車と分かっているか。対局中は相手の指し手から、対局準備ではCPUの作戦の指定から。 */
function opponentRangingFor(context: "pregame" | "game") {
  if (context === "pregame") {
    return cpuStrategyDetailsOpen.value
      ? openingDefinitionRookStyle(cpuDetailedStrategy.value, "strategy") === "ranging"
      : cpuStrategy.value === "ranging";
  }
  const playerIsBlack = humanColor.value === Color.BLACK;
  return inferOpeningRookStyle({
    color: playerIsBlack ? "white" : "black",
    playedMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack),
    currentSfen: currentSfen.value,
  }) === "ranging";
}
/**
 * やこび姫のおすすめ(docs/design/opening-guide-ux-design.mdの13章)。使える作戦(対局中は今の局面から組める作戦)から、
 * まだ完成させていない・やさしい・目録の順で1枚に決める。押すたびに変わらないよう、くじ引きにはしない。
 */
const recommendedPlanId = computed(() => {
  const context = planSheet.value === "game" ? "game" : "pregame";
  const entries = planEntries(context).filter(({ locked }) => !locked);
  return recommendPlan({
    plans: entries.map(({ plan }) => plan),
    formations: planFormations.value,
    opponentRanging: opponentRangingFor(context),
  })?.id ?? "";
});
/** 対局準備の［おすすめ］。おすすめの作戦のくわしい画面を開き、「この作戦にする」で決めてもらう(勝手に入れない)。 */
function openRecommendedPlan(context: "pregame" | "game") {
  openPlanSheet(context);
  planSheetDetailId.value = recommendedPlanId.value;
}

/** 完成形の駒を盤に薄く出すか。保存した選択がなければ、強くなる道の5段目より前の人と学習対局で出す。 */
const PLAN_GHOSTS_KEY = "yacobihime:shogi-match:plan-ghosts:v1";
function loadPlanGhostsPreference() {
  try {
    const value = browserStorage()?.getItem(PLAN_GHOSTS_KEY);
    return value === "on" || value === "off" ? value : "";
  } catch {
    return "";
  }
}
const planGhostsPreference = ref(loadPlanGhostsPreference());
const planGhostsOn = computed(() => (
  planGhostsPreference.value
    ? planGhostsPreference.value === "on"
    : matchKind.value === "learning" || homeRoadmapState.value.current < 5
));
function togglePlanGhosts() {
  planGhostsPreference.value = planGhostsOn.value ? "off" : "on";
  try {
    browserStorage()?.setItem(PLAN_GHOSTS_KEY, planGhostsPreference.value);
  } catch {
    // 保存できない環境では、この画面のあいだだけ切り替える。
  }
}
/** 作戦の進み具合(完成形のうち、もう駒が着いたマス)。完成したら0にする。 */
const planProgress = computed(() => {
  if (!selectedStrategy.value && !selectedCastle.value) return null;
  if (!openingGuideAvailable.value || openingPlanComplete.value) return null;
  return openingFormationProgress({
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    color: playerColorKey.value,
    sfen: currentSfen.value,
  });
});
const planFilledSquares = computed(() => planProgress.value?.filledSquares ?? null);
const planGhosts = computed(() => {
  if (!planGhostsOn.value || !planProgress.value || reviewMode.value || !active.value) return [];
  return openingFormationGhosts({
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    color: playerColorKey.value,
    sfen: currentSfen.value,
  });
});
/** 中断したときの「作戦を変えよう」の札。今の局面から近い作戦を、残り手数つきで並べる。 */
const planInterruption = computed(() => {
  // 中盤に入ったり、組める作戦がもうなかったりしたら、選び直しは勧めない(欄ごと消える)。
  if (!planChoiceOpen.value) return null;
  const suggestions = [
    ...strategySuggestions.value.map((entry) => ({ ...entry, kind: "strategy" as const })),
    ...castleSuggestions.value.map((entry) => ({ ...entry, kind: "castle" as const })),
  ].slice(0, 3);
  if (!suggestions.length && !openingGuideAbandoned.value) return null;
  const reason = openingGuideAbandoned.value
    ? "この形へ戻るのは難しそうだよ！"
    : strategySuggestions.value.length
      ? "この戦法は続けられなくなったよ！"
      : "この囲いは組めなくなったよ！";
  return { reason, suggestions };
});
/**
 * 定跡図鑑の戦法占いの結果から対局へ。「この作戦で指す」は通常対局の「あなたの作戦」に入れ、
 * 「完成形から指してみる」は学習対局の完成形から始める。どちらも対局準備で強さなどを決めてから始める。
 */
function playPlanFromDex(planId: string, practice: boolean) {
  const plan = openingPlanById(planId);
  if (!plan) return;
  onFortuneResult();
  // 対局準備の「←」で図鑑へ戻る(図鑑をノートから開いていたら、図鑑の次はノートへ)。
  const back: PregameReturn = { to: "dex", fromNote: dexFromNote.value };
  dexFromNote.value = false;
  // 中断した対局を消す確認はホームの上に出すので、先に図鑑と教室を閉じる。
  dexOpen.value = false;
  openingDexInitialId.value = "";
  tutorialOpen.value = false;
  confirmDiscardSuspended(() => {
    matchKind.value = practice ? "learning" : "normal";
    closeHome();
    pregameReturn.value = back;
    if (practice) {
      learningStartType.value = "formation";
      learningPlayerStrategy.value = plan.strategyId;
      learningPlayerCastle.value = plan.castles[0] ?? "";
    } else {
      applyPlan(plan.id, plan.castles[0] ?? "", "pregame");
    }
  });
}
function chooseSuggestedPlan(kind: "strategy" | "castle", id: string) {
  if (kind === "strategy") selectedStrategy.value = id;
  else selectedCastle.value = id;
  announceOpeningGuide();
}

type LearningPlanGroup = { id: string; label: string; options: { id: string; optionLabel: string }[] };

function learningPlanOptions(color: "black" | "white"): {
  strategies: LearningPlanGroup[];
  castles: LearningPlanGroup[];
} {
  const strategies = OPENING_STRATEGIES.filter(({ guideSelectable, availability }) => (
    guideSelectable !== false && (!availability?.colors || availability.colors.includes(color))
  ));
  return {
    strategies: groupOpeningStrategies(strategies.map((strategy) => ({
      ...strategy,
      optionLabel: strategy.integrated ? `${strategy.label}（囲い込み）` : strategy.label,
      disabled: false,
    }))),
    castles: groupOpeningCastles(OPENING_CASTLES.map((castle) => ({
      ...castle,
      optionLabel: castle.integrated ? `${castle.label}（戦法込み）` : castle.label,
      disabled: false,
    }))),
  };
}
const learningPlayerPlanOptions = computed(() => learningPlanOptions(
  selectedPlayerColor.value === "white" ? "white" : "black",
));
const learningOpponentPlanOptions = computed(() => learningPlanOptions(
  selectedPlayerColor.value === "white" ? "black" : "white",
));

const MATCH_KIND_OPTIONS = [
  { value: "normal" as const, label: "通常対局", description: "平手でいつもどおり対局" },
  { value: "learning" as const, label: "学習対局", description: "開始局面や補助を自由に設定" },
];
const LEARNING_PLAN_SIDES = [
  { id: "player" as const, label: "自分" },
  { id: "opponent" as const, label: "相手" },
];
const learningFormationMessage = computed(() => {
  const formation = learningFormationResult.value;
  if (!formation) return "";
  return formation.ok
    ? `両者の形が完成した局面（準備に${formation.moves.length}手）から始めるよ。`
    : formation.message;
});

/** 一体型を選んだら、相方の欄を空にする。 */
function setLearningPlan(side: "player" | "opponent", kind: "strategy" | "castle", value: string) {
  const strategy = side === "player" ? learningPlayerStrategy : learningOpponentStrategy;
  const castle = side === "player" ? learningPlayerCastle : learningOpponentCastle;
  if (kind === "strategy") {
    strategy.value = value;
    if (isStandaloneOpening(value, "strategy")) castle.value = "";
  } else {
    castle.value = value;
    if (isStandaloneOpening(value, "castle")) strategy.value = "";
  }
}

// ===== 対局準備の表示 =====
/** 強さの選択シート用。各Lvにレーティングと、これまでの対戦成績を添える。 */
/*
 * 強さの選択肢。おすすめより強い相手のうち、まだ勝っていないLvには「初めて勝つと★」を添える(悪魔の釜)。
 * ★はコレクションのLvの壁で、レーティングの計算は変えない。
 */
const beatenLevels = computed(() => {
  void pregameOpen.value;
  return new Set(Object.keys(loadCollection(browserStorage()).levels).map(Number));
});
const strengthPickerOptions = computed(() => CPU_STRENGTH_PRESETS.map((preset, index) => {
  const record = levelRatingText(ratingState.value, preset.level);
  const challenge = preset.level > playPreset.value.level && !beatenLevels.value.has(preset.level);
  return {
    ...strengthOptions[index],
    description: challenge ? `${record}・初めて勝つと★` : record,
  };
}));

const pregameUsesHandicap = computed(() => matchKind.value === "learning" && learningStartType.value === "handicap");
// 駒落ちでは、駒を落とす側（上手）が後手になる。
const pregamePlayerColor = computed<"black" | "white">(() => (
  pregameUsesHandicap.value
    ? (learningHandicapGiver.value === "player" ? "white" : "black")
    : selectedPlayerColor.value
));

function swapPregameColors() {
  if (pregameUsesHandicap.value) {
    learningHandicapGiver.value = learningHandicapGiver.value === "player" ? "cpu" : "player";
  } else {
    selectedPlayerColor.value = selectedPlayerColor.value === "black" ? "white" : "black";
  }
}

function learningPlanRows(side: "player" | "opponent"): PregameRow[] {
  if (!(matchKind.value === "learning" && learningStartType.value === "formation")) return [];
  const options = side === "player" ? learningPlayerPlanOptions.value : learningOpponentPlanOptions.value;
  const strategy = side === "player" ? learningPlayerStrategy.value : learningOpponentStrategy.value;
  const castle = side === "player" ? learningPlayerCastle.value : learningOpponentCastle.value;
  const castleLocked = isStandaloneOpening(strategy, "strategy");
  return [
    { kind: "pick", id: `plan:${side}:strategy`, label: "戦法", value: openingLabel(options.strategies, strategy, "選択しない") },
    {
      kind: "pick", id: `plan:${side}:castle`, label: "囲い",
      value: castleLocked ? "戦法に含む" : openingLabel(options.castles, castle, "選択しない"),
      disabled: castleLocked,
    },
  ];
}

/** あなたの作戦。平手から始める対局で、作戦カードのシートで選ぶ(既定は「なし」)。 */
function playerPlanRows(): PregameRow[] {
  if (pregameUsesCustomStart.value) return [];
  return [{ kind: "plan", id: "playerPlan", label: "あなたの作戦", value: selectedPlanLabel.value || "なし" }];
}

function cpuPlanRows(): PregameRow[] {
  if (pregameUsesCustomStart.value) return [];
  // CPUの作戦は、大まかな方針(おまかせ・居飛車・振り飛車・奇襲戦法)か、作戦カードの1枚を、作戦カードのシートで選ぶ。
  const rows: PregameRow[] = [{
    kind: "pick",
    id: "cpuPlan",
    label: "作戦",
    value: cpuStrategyDetailsOpen.value
      ? openingPairLabel(cpuDetailedStrategy.value, cpuDetailedCastle.value) || optionLabel(CPU_STRATEGY_OPTIONS, cpuStrategy.value)
      : optionLabel(CPU_STRATEGY_OPTIONS, cpuStrategy.value),
  }];
  rows.push({ kind: "pick", id: "tendency", label: "序盤傾向", value: pregameTendencySummary.value });
  if (selectedPlayerColor.value === "white") {
    rows.push({ kind: "pick", id: "cpuFirstMove", label: "初手", value: optionLabel(CPU_FIRST_MOVE_OPTIONS, cpuFirstMove.value) });
  }
  return rows;
}

// 盤で選んだ駒の書体で、先手は玉、後手は王の駒を正位置の画像で表す。
function pregamePieceTheme() {
  try {
    return localStorage.getItem("shogi-match-piece-theme") || "hitomoji_wood";
  } catch {
    return "hitomoji_wood";
  }
}
const pregamePieceThemeId = ref(pregamePieceTheme());
watch(pregameOpen, (open) => { if (open) pregamePieceThemeId.value = pregamePieceTheme(); });
function pregameKingImageUrl(color: "black" | "white") {
  const name = color === "black" ? "black_king2" : "black_king";
  return `${props.assetBaseUrl.replace(/\/$/, "")}/piece/${pregamePieceThemeId.value}/${name}.webp`;
}

const pregameSides = computed(() => (["black", "white"] as const).map((color) => {
  const local = normalizedMode.value === "local";
  const isCpu = !local && color !== pregamePlayerColor.value;
  const rows: PregameRow[] = isCpu
    ? [
      usesReasonAi.value
        ? { kind: "pick", id: "reasonStrength", label: "強さ", value: `能力Lv.${reasonLevel.value}` }
        : { kind: "pick", id: "strength", label: "強さ", value: optionLabel(strengthOptions, searchNodes.value) },
      ...cpuPlanRows(),
      ...learningPlanRows("opponent"),
    ]
    : local ? [] : [...playerPlanRows(), ...learningPlanRows("player")];
  return {
    color,
    label: color === "black" ? "先手" : "後手",
    role: pregameUsesHandicap.value ? (color === "white" ? "上手" : "下手") : "",
    isCpu,
    name: local
      ? (color === "black" ? props.blackPlayerName : props.whitePlayerName)
      : isCpu ? (usesReasonAi.value ? REASON_OPPONENT_TEXT.name : props.cpuPlayerName.trim() || "CPU") : playerDisplayName(playerName.value),
    // CPUの強さは下の「強さ」の行に出す。駒落ちでは上手・下手の別を添える。
    detail: pregameUsesHandicap.value ? (color === "white" ? "駒を落とす側" : "駒を落とされる側") : "",
    rows,
  };
}));

/** レーティングの対象になる設定(平手の通常対局で、対CPU)のときだけ、おすすめの強さを案内する。 */
const ratingRecommendation = computed(() => (
  matchKind.value === "normal" && normalizedMode.value === "cpu" && !tutorialMatch.value && !usesReasonAi.value
));

const pregameCommonRows = computed(() => {
  const rows: { id: string; label: string; value: string }[] = [];

  if (matchKind.value === "learning") {
    if (pregameUsesHandicap.value) {
      rows.push({ id: "handicap", label: "手合割", value: optionLabel(handicapOptions, learningHandicapId.value) });
    }
    rows.push(
      { id: "hintLimit", label: "閃き", value: optionLabel(assistLimitOptions, learningHintLimit.value) },
      { id: "undoLimit", label: "待った", value: optionLabel(assistLimitOptions, learningUndoLimit.value) },
    );
  }
  rows.push({ id: "coach", label: "やこび姫の助言", value: optionLabel(COACH_LEVEL_OPTIONS, coachLevel.value) });
  return rows;
});

/*
 * 設定を変えて新しく現れた行を、しばらく矢印と点滅で強調する。
 * 開始局面を選ぶと離れた先手・後手の欄に行が増えるため、見える位置までスクロールもする。
 */
const PREGAME_FRESH_MS = 3000;
const pregameFreshRows = ref(new Set<string>());
let pregameFreshTimer: ReturnType<typeof setTimeout> | undefined;
const pregameRowIds = computed(() => [
  ...pregameSides.value.flatMap(({ rows }) => rows.map(({ id }) => id)),
  ...pregameCommonRows.value.map(({ id }) => id),
]);
watch(pregameRowIds, (ids, previous) => {
  if (!pregameOpen.value || !previous) return;
  const added = ids.filter((id) => !previous.includes(id));
  if (!added.length) return;
  pregameFreshRows.value = new Set(added);
  if (pregameFreshTimer) clearTimeout(pregameFreshTimer);
  pregameFreshTimer = setTimeout(() => { pregameFreshRows.value = new Set(); }, PREGAME_FRESH_MS);
  void nextTick(() => {
    gameRoot.value?.querySelector(`[data-pregame-row="${added[0]}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
});
onBeforeUnmount(() => { if (pregameFreshTimer) clearTimeout(pregameFreshTimer); });

const LEARNING_PLAN_PICKER = /^plan:(player|opponent):(strategy|castle)$/;

/** 開いている選択シートの見出しと項目。 */
const pregamePickerConfig = computed<{ title: string; sections: PickerSection[]; note: string } | null>(() => {
  const id = pregamePicker.value;
  const single = (title: string, value: PickerValue, groups: PickerSection["groups"], note = "") => ({
    title, note, sections: [{ key: id, value, groups }],
  });
  if (id === "opponent") return single("対局相手", freeOpponent.value === "cpu" && cpuBrain.value === "reason" ? "reason" : freeOpponent.value, [{ options: [
    { value: "cpu", label: "CPUと対局" },
    { value: "reason", label: REASON_OPPONENT_TEXT.pick, description: REASON_OPPONENT_TEXT.pickNote },
    { value: "local", label: "プレイヤー同士", description: "同じ端末で交互に指す" },
  ] }]);
  if (id === "reasonStrength") return single(REASON_OPPONENT_TEXT.strength, reasonLevel.value, [{ options: reasonStrengthOptions() }]);
  if (id === "strength") {
    // 50個を、どんな人のように指すかで分けて並べる(docs/design/cpu-human-model-design.mdの17章)。同じ名前の段は、Rと成績で見分ける。
    const band = (from: number, to: number) => strengthPickerOptions.value.filter((_, level) => level >= from && level <= to);
    return single("CPUの強さ", searchNodes.value, PERSONA_BANDS.map(({ label, from, to }) => (
      { label: `${label}（Lv.${from}〜${to}）`, options: band(from, to) }
    )));
  }
  if (id === "cpuFirstMove") return single("CPUの初手", cpuFirstMove.value, [{ options: CPU_FIRST_MOVE_OPTIONS }]);
  if (id === "tendency") {
    return {
      title: "CPUの序盤傾向",
      note: "初手を最優先し、その後は角道の具体的な指定を定跡より優先します。",
      sections: [
        { key: "bishop", label: "角道", value: cpuBishopPreference.value, groups: [{ options: CPU_BISHOP_OPTIONS }] },
        { key: "rook", label: "飛車", value: cpuRookPreference.value, groups: [{ options: CPU_ROOK_OPTIONS }] },
        { key: "tempo", label: "指し方", value: cpuTempoPreference.value, groups: [{ options: CPU_TEMPO_OPTIONS }] },
      ],
    };
  }
  if (id === "handicap") return single("手合割", learningHandicapId.value, [{ options: handicapOptions }]);
  if (id === "hintLimit") return single("閃きの回数", learningHintLimit.value, [{ options: assistLimitOptions }]);
  if (id === "undoLimit") return single("待ったの回数", learningUndoLimit.value, [{ options: assistLimitOptions }]);
  if (id === "coach") return single("やこび姫の助言", coachLevel.value, [{ options: COACH_LEVEL_OPTIONS }]);
  const plan = LEARNING_PLAN_PICKER.exec(id);
  if (plan) {
    const side = plan[1] as "player" | "opponent";
    const kind = plan[2] as "strategy" | "castle";
    const options = side === "player" ? learningPlayerPlanOptions.value : learningOpponentPlanOptions.value;
    const value = kind === "strategy"
      ? (side === "player" ? learningPlayerStrategy.value : learningOpponentStrategy.value)
      : (side === "player" ? learningPlayerCastle.value : learningOpponentCastle.value);
    return single(
      `${side === "player" ? "自分" : "相手"}の完成させる${kind === "strategy" ? "戦法" : "囲い"}`,
      value,
      openingPickerGroups(kind === "strategy" ? options.strategies : options.castles, "選択しない"),
    );
  }
  return null;
});

/** 対局準備の行の［変更］。作戦の行は作戦カードのシート、ほかは選択シートを開く。 */
function openPregameRow(id: string) {
  if (id === "cpuPlan") openPlanSheet("cpu");
  else pregamePicker.value = id;
}

function onPregamePick(key: string, value: PickerValue) {
  const text = String(value);
  if (key === "opponent") {
    freeOpponent.value = value === "local" ? "local" : "cpu";
    cpuBrain.value = value === "reason" ? "reason" : "engine";
    if (freeOpponent.value === "cpu") void initializeEngine();
  }
  else if (key === "reasonStrength") reasonLevel.value = normalizeReasonLevel(value);
  else if (key === "strength") {
    strengthPicked = true;
    searchNodes.value = Number(value);
  }
  else if (key === "cpuFirstMove") cpuFirstMove.value = text;
  else if (key === "bishop") cpuBishopPreference.value = text;
  else if (key === "rook") cpuRookPreference.value = text;
  else if (key === "tempo") cpuTempoPreference.value = text;
  else if (key === "handicap") learningHandicapId.value = text;
  else if (key === "hintLimit") learningHintLimit.value = Number(value);
  else if (key === "undoLimit") learningUndoLimit.value = Number(value);
  else if (key === "coach") coachLevel.value = text as typeof coachLevel.value;
  else {
    const plan = LEARNING_PLAN_PICKER.exec(key);
    if (plan) setLearningPlan(plan[1] as "player" | "opponent", plan[2] as "strategy" | "castle", text);
  }
  // 1項目だけのシートは、選んだら閉じる。
  if ((pregamePickerConfig.value?.sections.length ?? 0) <= 1) pregamePicker.value = "";
}

/** 大会の画面で「大会に参加する」を押したとき。新しい期を始める(進行中の期は破棄する)。 */
function enterRyuoSeason(settings: {
  difficulty: number; scale: number; revival: boolean; coachLevel: string; hintLimit: number; undoLimit: number; byoyomi: number; watch?: boolean;
}) {
  // 前の期の残りの対局(と名人戦の番勝負)が確定していなければ、確定して名簿を進めてから始める(20-10・23章)。
  settleRyuoSeason();
  settleMeijinSeason();
  const career = ryuoCareer.value;
  const entry = nextEntry(career);
  const seed = Date.now();
  if (!ryuoRoster.value) {
    ryuoRoster.value = createRoster({ seed, userGroup: entry.group, userIsChampion: entry.mode === "defense" });
    saveRoster(browserStorage(), ryuoRoster.value);
  } else {
    // 物語の人物(羽音・善彦)がいない、前の版の名簿には、次の期の始めに加える。
    const withStory = withStoryMembers(ryuoRoster.value, { userGroup: entry.group, userIsChampion: entry.mode === "defense" });
    if (withStory !== ryuoRoster.value) {
      ryuoRoster.value = withStory;
      saveRoster(browserStorage(), withStory);
    }
  }
  // 四段になった師匠の1年の弟子は、期の始めに名簿に入る(docs/design/disciple-mode-design.mdの31章)。
  debutPendingDisciples();
  // 分身の期の難易度は、その期だけのもの(いつもの世界と能力値の物差しは変えない。40章)。
  const world = commitTournamentWorld(settings.difficulty, { keep: !settings.watch });
  const season = createSeason({
    ...entry,
    settings: { ...settings, recommended: settings.difficulty === ryuoDefaultDifficulty.value, world },
    userLevel: ratingLevel(ratingState.value.rating),
    career,
    roster: ryuoRoster.value,
    seed,
    userName: playerDisplayName(playerName.value),
  });
  // 「分身を出場させる」なら、自分の席を分身にする。期の進み方と記録はふつうの期と同じ(docs/design/tournament-relay-design.mdの17・18章)。
  if (settings.watch) asAvatarSeason(season, avatarMember(settings.difficulty, world));
  ryuoSeason.value = season;
  saveSeason(browserStorage(), season);
  // 分身を出場させたか(watch)は、その期だけのもの。次の期の設定には残さない。
  const { difficulty: _difficulty, watch: _watch, ...saved } = settings;
  void _difficulty;
  void _watch;
  ryuoCareer.value = { ...career, settings: saved };
  saveCareer(browserStorage(), ryuoCareer.value);
  finalizeRyuoSeason();
}

// ---- 分身で観戦参加と、回戦ごとの観戦(docs/design/tournament-relay-design.mdの13章)
const ryuoWatch = ref(loadWatchStore(browserStorage()));
/**
 * 竜王戦の難易度(ノートの能力と同じ物差し)。分身を出場させた期の難易度は使わない(分身の期で自分の能力値を動かさない。40章)。
 */
const ryuoAbilityDifficulty = computed(() => {
  const season = ryuoSeason.value;
  const own = season && !season.spectator ? season.settings?.difficulty : undefined;
  return own ?? (ryuoCareer.value.seasons ? ryuoCareer.value.settings?.difficulty ?? null : null);
});
/** 分身の能力(やこびノートの「能力」と同じ計算)。 */
/**
 * 分身の得意戦法(組んだ戦法・囲いの回数から。docs/design/tournament-relay-design.mdの28章)。対局が終わってコレクションが増えたら作り直す。
 */
const avatarRepertoire = computed(() => {
  void planCollectionVersion.value;
  return myRepertoire({ formations: loadCollection(browserStorage()).formations, catalog: PLAN_COLLECTION_CATALOG });
});
const avatarProfile = computed(() => myAbilityProfile({
  games: playInsight.value.games,
  playerLevel: ratingLevel(ratingState.value.rating),
  difficulty: ryuoAbilityDifficulty.value,
  world: tournamentWorld.value?.level ?? null,
  repertoire: avatarRepertoire.value,
}));
/**
 * エントリーの「対局: 観戦」で始めた期の「観戦する」(17章)。分身の次の一局を、ほかの棋士と同じ自動対局で決めて記録する
 * (中継は大会の画面が開く)。レーティングと対局の記録には数えない(自分で指していないため)。期の記録はふつうの期と同じ。
 */
/**
 * 分身の次の一局を記録する。realは、エンジンが本当に指した本局の結果(20章)。なければ自動対局で決める。
 * roundは、同じ回戦のほかの本局の結果(20-9)。その試合の勝者を差し替えてから進める。
 */
function playRyuoWatchGame(real: any = null, round: any[] = []) {
  const season = ryuoSeason.value;
  if (!season?.pending || !season.spectator) return;
  // 画面の状態(リアクティブ)のままでは複製できないので、保存と同じ形の写しから進める。
  const next = playSpectatorGame(rawRyuoSeason(), { real, round });
  ryuoSeason.value = next;
  saveSeason(browserStorage(), next);
  finalizeRyuoSeason();
}
/**
 * 分身の棋士の強さ・能力・得意戦法・棋風。対局が少なく能力が出ないときは、世界の物差しでいまの棋力のレーティングと、平均の能力
 * (得意戦法と、それから決まる棋風は、能力とは別に持たせる)。
 */
function avatarMember(difficulty: number, world: number | null | undefined) {
  const level = ratingLevel(ratingState.value.rating);
  const repertoire = avatarRepertoire.value;
  const seasonWorld = Number.isFinite(world) ? world as number : null;
  // 強さは、分身を出場させる期の世界の物差しで決める(いつもの世界とは別のことがある)。
  const profile = myAbilityProfile({ games: playInsight.value.games, playerLevel: level, difficulty, world: seasonWorld, repertoire });
  if (profile.ready) return { ...profile.member, nickname: playerProfile.value.nickname };
  return {
    nickname: playerProfile.value.nickname,
    rating: seasonWorld !== null ? worldRating(level, seasonWorld) : worldRatingFor(level, difficulty),
    character: { abilities: {}, traits: [], attack: myStyleAttack(null, repertoire) },
    ...(repertoire ? { repertoire } : {}),
  };
}
/** 回戦の結果をめくった。 */
function noteRyuoWatch(seasonId: string, revealed: number) {
  ryuoWatch.value = noteWatchProgress(ryuoWatch.value, seasonId, revealed);
  saveWatchStore(browserStorage(), ryuoWatch.value);
}

/**
 * 終わった期を、キャリア(組・竜王の期数)と、プロフィール(称号)に反映する。1期につき1回だけ。
 * 敗退した期は、残りの対局(敗退後の観戦で本局にする。docs/design/tournament-relay-design.mdの20-10)が確定してから名簿を進める(settleRyuoSeason)。
 */
function finalizeRyuoSeason() {
  const season = ryuoSeason.value;
  if (!season || season.phase !== "done" || season.applied) return;
  const { career, titles } = applySeason(ryuoCareer.value, season);
  ryuoCareer.value = career;
  saveCareer(browserStorage(), career);
  awardRyuoSeason(season);
  let profile = profileState.value;
  for (const title of titles) profile = grantTitle(profile, title);
  profileState.value = profile;
  saveProfile(browserStorage(), profile);
  const oshiLine = restOpen(season) ? "" : applyRyuoWorld(season, career.group);
  ryuoSeason.value = { ...season, applied: true, result: { ...season.result, titles, oshiLine } };
  saveSeason(browserStorage(), ryuoSeason.value);
}
/**
 * 敗退した期の残りの対局を確定し、名簿(棋士の組・竜王)と棋界の1年を進める(20-10)。結果の画面を見終えたとき、
 * 敗退後の観戦で竜王の発表まで見たとき、次の期や名人戦を始めるとき。見ていない回戦は、自動対局の結果のまま。
 */
function settleRyuoSeason() {
  const season = ryuoSeason.value;
  if (!season || !season.applied || !restOpen(season)) return;
  const settled = settleRest(season);
  const oshiLine = applyRyuoWorld(settled, ryuoCareer.value.group);
  ryuoSeason.value = { ...settled, result: { ...settled.result, oshiLine } };
  saveSeason(browserStorage(), ryuoSeason.value);
}
// 結果の画面を見終えたまま残りの対局が確定していない期(前の版の画面で閉じたときなど)は、開いたときに確定する。
onMounted(() => {
  if (ryuoSeason.value?.resultSeen) settleRyuoSeason();
  repairMeijinSeason();
  if (meijinSeason.value?.resultSeen) settleMeijinSeason();
});
/**
 * 指し終えたのに期に記録されていない順位戦の対局があれば、残してある自分の対局から記録し直す(docs/design/meijin-design.mdの18章)。
 * その対局をいま指しているところなら、終わったときに記録されるので何もしない。
 */
function repairMeijinSeason() {
  const season = meijinSeason.value;
  if (matchKind.value === "tournament" && ryuoGame.value?.event === "meijin" && matchStarted.value && !suspendedMatch.value) return;
  const outcome = unrecordedMeijinOutcome(season, loadMyGames(browserStorage()));
  if (!outcome) return;
  // 指し直しの途中で中断していた対局は、もう結果が決まっているので消す。
  if (suspendedMatch.value?.event === "meijin") {
    suspendedMatch.value = null;
    discardPersistedMatch();
  }
  const next = recordMeijinGame(season, outcome);
  meijinSeason.value = next;
  saveMeijinSeason(browserStorage(), next);
  finalizeMeijinSeason(next);
}
/** 敗退後の観戦で回戦を見終えた。本局の結果で残りを指し直した期(大会の画面が作る)に替える。 */
function applyRyuoWatchRound(next: any) {
  const season = ryuoSeason.value;
  if (!season || !next || next.id !== season.id || !restOpen(season)) return;
  ryuoSeason.value = next;
  saveSeason(browserStorage(), next);
}
/** 羽音との因縁の記録を書き換えて保存する(案C)。 */
function noteHananeRivalry(update: (rivalry: ReturnType<typeof loadRivalry>) => ReturnType<typeof loadRivalry>) {
  const store = browserStorage();
  hananeRivalry.value = update(loadRivalry(store));
  saveRivalry(store, hananeRivalry.value);
}
/** 節目の場面を見た(大会の画面から)。 */
function seeRivalryScene(id: string) {
  const store = browserStorage();
  hananeRivalry.value = markRivalrySeen(loadRivalry(store), id);
  saveRivalry(store, hananeRivalry.value);
}
/** 期の結果で、名簿(棋士の組・竜王)と棋界の1年を進める。推しの棋士の、この期の一言を返す。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyRyuoWorld(season: any, userGroup: number) {
  // 推しの棋士の、この期の組の順位(ほかの組でも、期の終わりには順位が決まっている)。名簿を進める前に控える。
  const oshiId = loadOshi(browserStorage());
  const oshiBefore = oshiId ? ryuoRoster.value?.players?.[oshiId] ?? null : null;
  const oshiStandings: string[] | undefined = oshiBefore
    ? (oshiBefore.group === season.startGroup && season.mode === "challenge" ? season.standings : season.groupStandings?.[oshiBefore.group])
    : undefined;
  const oshiRank = oshiStandings ? oshiStandings.indexOf(oshiId) : -1;
  const before = ryuoRoster.value;
  if (before) {
    ryuoRoster.value = applySeasonToRoster(before, season, { userGroup, promote: scaleById(season.settings.scale).promote });
    // 名人戦に出る前は、棋界の1年で順位戦と名人戦も1期進む(出たあとは、名人戦を指したときだけ進む)。
    ryuoRoster.value = autoJunniYear(ryuoRoster.value, createRng((Number(season.id) ^ 0x5bd1e995) >>> 0)).roster;
    saveRoster(browserStorage(), ryuoRoster.value);
    // 進める前と後の名簿を比べて、棋界ニュースを作る(案A)。名簿が進まなかった(前に進めた期)ときは作らない。
    if (ryuoRoster.value !== before) {
      storeWorldNews(ryuoWorldNews({
        before, after: rivals.withRecords(ryuoRoster.value), rivals: rivals.settle(before, ryuoRoster.value), season, userGroup, userChampion: Boolean(ryuoCareer.value.champion), oshiId, goals: noteGoalsCrossed("ryuo"),
      }));
      // 羽音との因縁(案C): どちらが先に上の組・竜王になったかを書きとめる。
      noteHananeRivalry((rivalry) => noteRyuoRivalry(rivalry, { roster: ryuoRoster.value, no: Number(season.no) || 0, userGroup, userChampion: Boolean(ryuoCareer.value.champion) }));
    }
  }
  const oshiAfter = oshiBefore ? ryuoRoster.value?.players?.[oshiId] ?? null : null;
  return oshiBefore
    ? oshiSeasonResultLine({
      name: oshiBefore.name,
      beforeGroup: oshiBefore.group,
      afterGroup: oshiAfter ? oshiAfter.group : null,
      rank: oshiRank >= 0 ? oshiRank : null,
      champion: season.champion === oshiId,
    })
    : "";
}

const rawRyuoSeason = () => JSON.parse(JSON.stringify(ryuoSeason.value));

/** 保留中の大会の対局を始める。相手の棋力・得意戦法・囲いと、手番(振り駒)は、シーズンが決めている。 */
function startRyuoMatch() {
  ongaeshiText.value = "";
  const season = tournamentSeasonOf(ryuoGame.value);
  const pending = season?.pending;
  const opponent = pending ? season.players[pending.opponentId] : null;
  if (!pending || !opponent) return;
  // 研修会の指導対局は駒落ち(上手のCPUが後手の側から先に指す。docs/design/kenshukai-design.mdの4章)。レーティングには数えない(平手でないため)。
  // 棋士の1年の将棋まつりの指導対局は、あなたが上手(handicapGiver: "player"。後手で先に指す。docs/design/pro-year-design.mdの10-2の6)。
  const handicapStart = pending.handicap
    ? learningStartPosition({ startType: "handicap", handicapId: pending.handicap, handicapGiver: pending.handicapGiver === "player" ? "player" : "cpu", standardSfen: props.initialSfen })
    : null;
  // 棋士の1年の「勝負どころから指す」は、作っておいた局面から(docs/design/pro-year-design.mdの13-3の6)。平手の初期局面でないので、レーティングには数えない。
  // 今週のお祭りの、局面から始める週(pending.start)も同じ(docs/design/weekly-festival-design.md)。
  const cutStart = handicapStart ? null : tournamentEventOf(ryuoGame.value?.event) === "pro-year" ? proYearCutStart : pending.start ?? null;
  proYearCutStart = null;
  matchInitialSfen.value = handicapStart?.sfen ?? cutStart?.sfen ?? props.initialSfen;
  selectedPlayerColor.value = handicapStart ? (handicapStart.playerColor === "white" ? "white" : "black") : pending.color;
  activePlayerColor.value = selectedPlayerColor.value;
  learningStartLabel.value = cutStart ? pending.start?.label ?? PRO_YEAR_CUT_LABEL : "";
  selectedStrategy.value = "";
  selectedCastle.value = "";
  searchNodes.value = CPU_STRENGTH_PRESETS.find(({ level }) => level === opponent.level)?.value ?? DEFAULT_STRENGTH_VALUE;
  cpuStrategy.value = "random";
  cpuFirstMove.value = "random";
  cpuBishopPreference.value = "";
  cpuRookPreference.value = "";
  cpuTempoPreference.value = "";
  // 得意戦法と囲いは、詳細の指定として渡す(囲いと一体の戦法は、囲いが空)。
  // この1局の戦法は、シーズンが得意戦法の中から選んでいる(古い期は、いちばんの得意戦法)。
  const gameStyle = handicapStart || cutStart ? null : pending.style ?? opponent.style;
  cpuStrategyDetailsOpen.value = Boolean(gameStyle);
  if (gameStyle) {
    cpuDetailedStrategy.value = gameStyle.strategy;
    cpuDetailedCastle.value = gameStyle.castle;
  }
  const game: RyuoGame = ryuoGame.value ?? { opponentId: opponent.id, label: "" };
  const event = tournamentEventOf(game.event);
  const stage = describeMatchStage({
    event,
    season,
    label: game.label,
    userName: playerName.value,
    stakes: tournamentHosts[event].view()?.pending?.stakes ?? null,
  });
  ryuoGame.value = {
    ...game, outcome: undefined, replay: false, stage, day: stage?.twoDay ? emptyDay() : undefined, pair: event === "pair" ? pairMatch.newGame(pending) : undefined,
  };
  resetTitleDay();
  ryuoCpuMoves = [];
  opponentMemory.begin();
  rivals.begin();
  matchStarted.value = true;
  pregameOpen.value = false;
  scheduleDeferredCoachPortraitPreload();
  restart();
  // 持ち時間は、実際の大会の決まり(研究会の練習対局・指導対局はなし)。勝負どころから指すときは、そこまでの分を使ったことにする。
  matchClock.start(tournamentTimeControl({ event, season }), { usedPlies: cutStart ? PRO_YEAR_CUT_USED_PLIES : 0 });
  startPresence();
  // 大一番とタイトル戦は、開幕の札とやこび姫の一言で始める。ふだんの1局は、相手の棋風と特殊能力から戦い方を一言。
  // 相手が育てた弟子なら、棋風より先に弟子だと言う(docs/design/disciple-mode-design.mdの32章)。
  const opponentLine = discipleMatchAdvice(opponent) ?? opponentMemory.opening(opponentStyleAdvice(opponent.character, opponent.name));
  if (event === "pair") greetPair();
  // 今週のお祭りは週の決まりのコツ、五人抜きはくせの利用の仕方。局面を付けずに順番待ちへ渡し、相手が先に指しても6秒は見せる。
  else if ((event === "weekly" || event === "gonin") && stage?.coachLine && coachLevel.value !== "off") coachAdviceScheduler.present({ key: `${event}-start`, text: stage.coachLine });
  else if (cutStart && coachLevel.value !== "off") guideText.value = PRO_YEAR_CUT_LINE;
  else if (stage?.coachLine && coachLevel.value !== "off") guideText.value = stage.coachLine;
  // 最初の形勢の一言に上書きされないよう、助言の順番待ちを通して6秒は見せる。
  // 研究の一言は局面の話ではないので、局面を付けない(後手番で、相手の初手のすぐあとに消えないように)。
  else if (opponentLine && coachLevel.value !== "off" && opponentLine.key.startsWith("strategy-research")) coachAdviceScheduler.present(opponentLine);
  else if (opponentLine && coachLevel.value !== "off") showCoachAdvice(opponentLine);
  // 相棒の一言は、相手の棋風の一言のあとに出す(開幕の札の一言・勝負どころから指す一言は押しのけない)。
  if (event !== "pair" && !cutStart && !stage?.coachLine) greetPartner(true);
  // 羽音と育てた弟子との一局は、ふだんの重さでも開幕の札を出す(特別な一局だと分かるように)。
  if (stage && (stage.weight !== "plain" || opponent.story === HANANE || opponent.disciple || opponent.rivalDisciple)) showStageCard("opening");
  // 対局準備で選んだ作戦は、始めた瞬間にやこび姫が目指す形を伝える。
  if (openingGuideAvailable.value && (selectedStrategy.value || selectedCastle.value)) announceOpeningGuide();
}

/**
 * 竜王戦・名人戦の次の相手の対策(docs/design/home-next-adaptive-design.mdの13-5)。相手のLv・棋風・特殊能力と、相手の手番でいちばん多い戦法で、
 * 本番と同じ手番の学習対局を始める。レーティングにも大会にも数えない。対策をしたことは、次の一局の印で覚える。
 */
function startEventCounter(event: "ryuo" | "meijin") {
  const season = event === "meijin" ? meijinSeason.value : ryuoSeason.value;
  const pending = (event === "meijin" ? meijinView.value : ryuoView.value)?.pending;
  const opponent = pending ? season?.players?.[pending.opponentId] : null;
  if (!season || !pending || !opponent) return;
  confirmDiscardSuspended(() => {
    yakobiNoteOpen.value = false;
    tournamentOpen.value = false;
    openPregame();
    settingsBeforePractice = captureMatchSettings();
    homeOpen.value = false;
    void initializeEngine();
    matchKind.value = "learning";
    learningStartType.value = "standard";
    coachLevel.value = ["off", "encourage", "detailed"].includes(season.settings.coachLevel) ? season.settings.coachLevel : "detailed";
    const color = pending.color === "white" ? "white" : "black";
    // 本番と同じく、自分の作戦の指定はしない(作戦カードは対局中に開ける)。
    selectedStrategy.value = "";
    selectedCastle.value = "";
    const key = counterKey(String(season.id ?? ""), pending);
    ryuoCounter.value = { event, opponentId: opponent.id, label: pending.label ?? "", key };
    ryuoCounterDoneKey.value = key;
    saveCounterKey(browserStorage(), key);
    selectedPlayerColor.value = color;
    searchNodes.value = CPU_STRENGTH_PRESETS.find(({ level }) => level === opponent.level)?.value ?? DEFAULT_STRENGTH_VALUE;
    cpuStrategy.value = "random";
    cpuFirstMove.value = "random";
    cpuBishopPreference.value = "";
    cpuRookPreference.value = "";
    cpuTempoPreference.value = "";
    const style = counterStyle(pending.opponent ?? opponent, color, pending)?.style ?? null;
    cpuStrategyDetailsOpen.value = Boolean(style);
    if (style) {
      cpuDetailedStrategy.value = style.strategy;
      cpuDetailedCastle.value = style.castle;
    }
    beginMatch();
  });
}
/** 竜王戦の期の画面を開く(つぎはこれの「続きを指す」、対策の終局の「本番へ」)。 */
function openRyuoSeasonScreen() {
  tournamentStartAt.value = ryuoSeason.value?.pending ? "season" : "select";
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
  if (ryuoSeason.value?.analysisQueue?.length) void ryuoStats.processQueue();
}
/** 名人戦の期の画面を開く(つぎはこれの「続きを指す」、対策の終局の「本番へ」)。期の途中でなければ、入口の五重塔。 */
function openMeijinSeasonScreen() {
  openTournamentAt(meijinSeason.value?.pending ? "meijin-season" : "meijin");
}
function openEventSeasonScreen(event: "ryuo" | "meijin") {
  if (event === "meijin") openMeijinSeasonScreen();
  else openRyuoSeasonScreen();
}
/** 対策の対局を終えて、本番(その大会の期の画面)へ。 */
function goToRyuoFromCounter() {
  const event = ryuoCounter.value?.event ?? "ryuo";
  leaveFinishedMatch();
  openEventSeasonScreen(event);
}

// ---- 大会の統計のための、対局の裏での解析。対局用のエンジンとは別の、軽いエンジンで読む。
const ryuoStats = useRyuoStatsAnalysis({
  season: ryuoSeason,
  saveSeason: (season) => saveSeason(browserStorage(), season),
  engineFactory: ensureEngineFactory,
  compact: () => props.mobile || boardLayout.value === "portrait",
  storage: browserStorage,
  onInsight: onPlayInsightUpdated,
});

// ---- 自由対局の中身の記録のための、裏の解析(docs/design/home-next-adaptive-design.mdの5章)。対局中は止める。
const playInsightAnalysis = usePlayInsightAnalysis({
  storage: browserStorage,
  engineFactory: ensureEngineFactory,
  compact: () => props.mobile || boardLayout.value === "portrait",
  paused: () => active.value,
  onUpdated: onPlayInsightUpdated,
});

/** 結果の画面を見終えた。次に竜王戦を選ぶと、次の期のエントリーになる。 */
function markRyuoResultSeen() {
  const season = ryuoSeason.value;
  if (!season || season.resultSeen) return;
  ryuoSeason.value = { ...season, resultSeen: true };
  saveSeason(browserStorage(), ryuoSeason.value);
  settleRyuoSeason();
}

/** 大会の対局から離れて、トーナメント表(大会の画面)へ戻る。 */
function leaveToTournamentScreen() {
  leaveFinishedMatch();
}

/** 千日手の指し直し。先後を入れ替えて、同じ相手と指す。 */
function replayRyuoGame() {
  startRyuoMatch();
}

// ---- 名人戦の期と対局
/** 名人戦の期を始める(大会の画面の「出場する」)。名簿がなければ作る(竜王戦と同じ名簿を使う)。 */
function enterMeijinSeason(settings: { difficulty: number; scale: string; coachLevel: string; hintLimit: number; undoLimit: number; byoyomi: number; watch?: boolean }) {
  // 竜王戦の残りの対局・前の名人戦の番勝負が確定していなければ、名簿(順位戦の世界も)を進めてから始める(20-10・23章)。
  settleRyuoSeason();
  settleMeijinSeason();
  const seed = Date.now();
  if (!ryuoRoster.value) {
    ryuoRoster.value = createRoster({ seed, userGroup: ryuoCareer.value.group });
    saveRoster(browserStorage(), ryuoRoster.value);
    debutPendingDisciples();
  }
  // 順位戦の世界にプレイヤーを入れる(初めてならC級2組の最後)。期は世界の写しで指し、終わったら名簿へ書き戻す。
  const migrated = ensureJunniWorld(ryuoRoster.value, meijinCareer.value);
  ryuoRoster.value = joinJunni(migrated.roster);
  saveRoster(browserStorage(), ryuoRoster.value);
  const career = migrated.career;
  const world = ryuoRoster.value.junni;
  // 分身の期の難易度は、その期だけのもの(いつもの世界と能力値の物差しは変えない。40章)。
  const strengthWorld = commitTournamentWorld(settings.difficulty, { keep: !settings.watch });
  meijinSeason.value = createMeijinSeason({
    no: (world.no ?? 0) + 1, league: world, roster: ryuoRoster.value, settings: { ...settings, recommended: settings.difficulty === ryuoDefaultDifficulty.value, world: strengthWorld },
    userLevel: ratingLevel(ratingState.value.rating), userName: playerDisplayName(playerName.value), userDan: meijinDan(career), seed,
  });
  // 「分身を出場させる」なら、自分の席を分身にする。期の進み方と記録はふつうの期と同じ(docs/design/tournament-relay-design.mdの21章)。
  if (settings.watch) meijinSeason.value = asAvatarMeijinSeason(meijinSeason.value, avatarMember(settings.difficulty, strengthWorld));
  saveMeijinSeason(browserStorage(), meijinSeason.value);
  // 分身を出場させたか(watch)は、その期だけのもの。次の期の設定には残さない。
  const { watch: _watch, ...saved } = settings;
  void _watch;
  meijinCareer.value = { ...career, settings: { ...saved, recommended: settings.difficulty === ryuoDefaultDifficulty.value } };
  saveMeijinCareer(browserStorage(), meijinCareer.value);
}
/** 名人戦の期の結果を見終えた。次に名人戦を選ぶと、次の期の入口になる。 */
function markMeijinResultSeen() {
  const season = meijinSeason.value;
  if (!season || season.resultSeen) return;
  meijinSeason.value = { ...season, resultSeen: true };
  saveMeijinSeason(browserStorage(), meijinSeason.value);
  settleMeijinSeason();
}
/**
 * 終わった名人戦の期を、キャリア・賞状・名簿(順位戦の世界)に反映する。
 * 自分の出ない番勝負(A級プレーオフ・名人戦七番勝負)が残っている期は、観戦で本局にできるので、名簿は確定してから進める(23章)。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function finalizeMeijinSeason(next: any) {
  if (next.phase !== "done") return;
  meijinCareer.value = applyMeijinSeason(meijinCareer.value, next);
  saveMeijinCareer(browserStorage(), meijinCareer.value);
  awardMeijinSeason(next);
  if (!meijinRestOpen(next)) applyMeijinWorld(next);
}
/** 順位戦の世界を1期進めて名簿へ書き戻す(名人・クラス・対戦成績。名鑑と竜王戦の紹介も同じ世界を読む)。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyMeijinWorld(season: any) {
  const before = ryuoRoster.value;
  if (!before) return;
  ryuoRoster.value = applyMeijinSeasonToRoster(before, season);
  saveRoster(browserStorage(), ryuoRoster.value);
  // 棋界ニュース(案A)。来期のあなたのクラスは、進めた順位戦の世界から読む。
  if (ryuoRoster.value !== before) {
    storeWorldNews(meijinWorldNews({
      before, after: rivals.withRecords(ryuoRoster.value), rivals: rivals.settle(before, ryuoRoster.value), season, userClass: meijinEntryClass.value, oshiId: loadOshi(browserStorage()), goals: noteGoalsCrossed("meijin"),
    }));
    noteHananeRivalry((rivalry) => noteJunniRivalry(rivalry, { roster: ryuoRoster.value, no: Number(season.no) || 0, userClass: meijinEntryClass.value }));
  }
}
/**
 * 名人戦の期の残りの番勝負を確定し、名簿を進める(23章)。名人の発表まで観戦したとき、結果の画面を見終えたとき、
 * 次の名人戦・竜王戦を始めるとき。見ていない局は、自動対局の結果のまま。
 */
function settleMeijinSeason() {
  const season = meijinSeason.value;
  if (!season || season.phase !== "done" || !meijinRestOpen(season)) return;
  const settled = settleMeijinRest(season);
  meijinSeason.value = settled;
  saveMeijinSeason(browserStorage(), settled);
  applyMeijinWorld(settled);
}
/** 名人戦の番勝負の観戦で1局を見終えた。本局の結果で残りを指し直した期(大会の画面が作る)に替える。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyMeijinWatchRound(next: any) {
  const season = meijinSeason.value;
  if (!season || !next || next.id !== season.id || !meijinRestOpen(season)) return;
  meijinSeason.value = next;
  saveMeijinSeason(browserStorage(), next);
}
/**
 * 名人戦の分身の次の一局を記録する(21章)。realは、エンジンが本当に指した本局の結果。なければ自動対局で決める。
 * レーティングと対局の記録には数えない(自分で指していないため)。期の記録はふつうの期と同じ。
 */
function playMeijinWatchGame(real: any = null, round: any[] = []) {
  const season = meijinSeason.value;
  if (!season?.pending || !season.spectator) return;
  // roundは、同じ回戦のほかの本局の結果(22章)。その対局の勝者を差し替えてから記録する。
  const next = playMeijinSpectatorGame(JSON.parse(JSON.stringify(season)), { real, round });
  meijinSeason.value = next;
  saveMeijinSeason(browserStorage(), next);
  finalizeMeijinSeason(next);
}
// ---- 奨励会(docs/design/shoreikai-design.md)。入会試験から四段まで。挑戦(run)は1つずつ、端末に保存する(竜王戦・名人戦とは別の暦)。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const shoreikaiCareer = shallowRef<any>(loadShoreikai(browserStorage()));
const shoreikaiView = computed(() => describeShoreikai(shoreikaiCareer.value.run));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setShoreikaiCareer(career: any) {
  shoreikaiCareer.value = career;
  saveShoreikai(browserStorage(), career);
}
/** 推薦してくれる師匠の候補(竜王戦の名簿の年長の棋士から3人。挑戦のたびに変わる)。 */
const shoreikaiMentors = computed(() => mentorCandidates(ryuoRoster.value, (shoreikaiCareer.value.history?.length ?? 0) + 1));
/** おすすめの受験級(いまの棋力から)。 */
const shoreikaiRecommendedRank = computed(() => recommendedExamRank(ratingLevel(ratingState.value.rating)));
/** 入口の「受験する」。師匠の候補を出すため、名簿がなければ作る(竜王戦・名人戦と同じ名簿)。 */
function enterShoreikai({ settings, examRank, mentorId, transfer = false }: { settings: { [key: string]: unknown }; examRank: number; mentorId: string; transfer?: boolean }) {
  if (!ryuoRoster.value) {
    ryuoRoster.value = createRoster({ seed: Date.now(), userGroup: ryuoCareer.value.group });
    saveRoster(browserStorage(), ryuoRoster.value);
    debutPendingDisciples();
  }
  const mentor = shoreikaiMentors.value.find((item) => item.id === mentorId) ?? shoreikaiMentors.value[0] ?? null;
  const run = createShoreikaiRun({
    seed: Date.now(),
    settings: { ...settings, recommended: settings.difficulty === ryuoDefaultDifficulty.value, world: commitTournamentWorld(Number(settings.difficulty)) },
    examRank,
    mentor,
    userName: playerDisplayName(playerName.value),
    userLevel: ratingLevel(ratingState.value.rating),
    // 研修会でA2以上に上がって得た資格で、入会試験なしで6級に編入する(使ったら資格は消える)。
    transfer: transfer ? shoreikaiCareer.value.transfer ?? null : null,
  });
  setShoreikaiCareer({ ...shoreikaiCareer.value, settings: { ...settings }, run, transfer: transfer ? null : shoreikaiCareer.value.transfer ?? null });
}
/** 入会試験に落ちたあと、受け直す(受験級を選び直せる)。 */
function retryShoreikai(rank: number) {
  const run = shoreikaiCareer.value.run;
  if (!run || run.phase !== "failed") return;
  setShoreikaiCareer({ ...shoreikaiCareer.value, run: retryExam(run, rank, { userLevel: ratingLevel(ratingState.value.rating) }) });
}
/** 四段・退会の挑戦を終えて、経歴に残す(次は入口から)。 */
function closeShoreikai() {
  const run = shoreikaiCareer.value.run;
  if (!run || (run.phase !== "pro" && run.phase !== "retired")) return;
  setShoreikaiCareer(closeShoreikaiRun(shoreikaiCareer.value));
}
// ---- 研修会(docs/design/kenshukai-design.md)。入会試験からクラスを上げ、A2で奨励会6級へ編入できる。挑戦(run)は1つずつ、端末に保存する。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const kenshukaiCareer = shallowRef<any>(loadKenshukai(browserStorage()));
// ---- 団体戦(docs/design/team-battle-design.md)。羽音と組んで出る高校の団体戦と、プロの早指し団体戦。
const teamCareer = shallowRef<any>(loadTeamBattle(browserStorage()));
const teamView = computed(() => teamRunView(teamCareer.value.current));
/** プロの試合で、仲間が指した直前の局の結果(大会の画面の速報の札)。 */
const teamNews = ref("");
// ---- 仲間の盤のチラ見(docs/design/team-battle-design.mdの14章)。高校の団体戦の自分の対局のあいだだけ。
const teamPeekBoards = computed(() => (matchKind.value === "tournament" && ryuoGame.value?.event === "team" && !reviewMode.value
  ? peekBoards(teamCareer.value?.current) : []));
const teamPeekOpen = ref(false);
/** 開く席(速報の札から開いたとき)。 */
const teamPeekSeat = ref<number | null>(null);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const teamPeekGames = shallowRef<{ [key: string]: any }>({});
// 仲間の局の棋譜は、はじめて開いたときに作り始める(押さなければエンジンを動かさない。棋譜を作る処理は開いたときに読み込む)。
let teamPeek: { games: { [key: string]: unknown }; start: (specs: unknown[], first?: string) => void; stop: () => void } | null = null;
async function openTeamPeek() {
  teamPeekOpen.value = true;
  const specs = teamPeekBoards.value.map((board) => board.spec);
  if (!teamPeek) {
    const { useTeamPeek } = await import("../../composables/match/useTeamPeek");
    teamPeek = useTeamPeek({ engineFactory: ensureEngineFactory, storage: browserStorage });
    teamPeekGames.value = teamPeek.games;
  }
  teamPeek.start(specs);
}
/** 見ている席の局を先に作る。 */
function teamPeekPrefer(key: string) {
  teamPeek?.start(teamPeekBoards.value.map((board) => board.spec), key);
}
// 自分の対局が終わったら(仲間の盤の組が変わったら)、作るのを止めて閉じる。
watch(() => teamPeekBoards.value.map((board) => board.spec.key).join(","), (now, before) => {
  if (now === before) return;
  teamPeek?.stop();
  teamPeekOpen.value = false;
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setTeamCareer(career: any) {
  teamCareer.value = career;
  saveTeamBattle(browserStorage(), career);
}
/** ドラフトの候補(名簿の棋士)。名簿がなければ空(入口でプロを選ぶと、名簿を作ってから)。 */
const teamDraftMembers = computed(() => (ryuoRoster.value ? draftCandidates(ryuoRoster.value) : []));
/** 羽音に任せるドラフトの理由に使う、プレイヤーの能力(対局が少なければnull)。 */
const teamMyAbilities = computed(() => {
  const profile = avatarProfile.value;
  return profile.ready ? Object.fromEntries(profile.view.abilities.map(({ key, value }: { key: string; value: number }) => [key, value])) : null;
});
/** 名簿(棋士の世界)がなければ作る(研修会・団体戦の入口から)。 */
/** 詰将棋解答選手権の3位までの賞状を賞状帳に足す(表彰式は大会の画面が開く)。 */
function addTsumeAward(input: Parameters<typeof tsumeAward>[0]) {
  seasonAwards.value = addAward(browserStorage(), tsumeAward(input, { playerName: playerDisplayName(playerName.value) }));
  // 優勝したら部門の称号(docs/design/jantama-reference-design.mdの21-7)。通算の回数は選手権の画面が先に保存した記録から。
  const title = input.prize === "優勝" ? champTitle(input.division, loadChampRecord(browserStorage()).divisions[input.division]?.wins ?? 0) : null;
  if (title) {
    profileState.value = grantTitle(profileState.value, title);
    saveProfile(browserStorage(), profileState.value);
  }
}
function ensureRyuoRoster() {
  if (ryuoRoster.value) return;
  ryuoRoster.value = createRoster({ seed: Date.now(), userGroup: ryuoCareer.value.group });
  saveRoster(browserStorage(), ryuoRoster.value);
  debutPendingDisciples();
}
// ---- 師匠の1年の弟子のデビューと恩返し(docs/design/disciple-mode-design.mdの31章)
/** 四段になった一門の弟子を、名簿に新四段として入れる(名簿があるときだけ。まだの人だけ)。 */
function debutPendingDisciples() {
  if (!ryuoRoster.value) return;
  const storage = browserStorage();
  const result = debutDisciples(ryuoRoster.value, loadIchimon(storage));
  if (!result.debuts.length) return;
  ryuoRoster.value = result.roster;
  saveRoster(storage, result.roster);
  saveIchimon(storage, result.ichimon);
}
/** 大会の1局の相手が弟子だったときの一言(恩返し・師匠の壁)。 */
const ongaeshiText = ref("");
/** 終局したら、相手が弟子かを見て、一言と一門の対戦成績を残す。 */
function noteOngaeshi(opponentId: string, masterWon: boolean) {
  const member = opponentId ? ryuoRoster.value?.players?.[opponentId] : null;
  if (!member?.disciple) return;
  ongaeshiText.value = ongaeshiLine(member, masterWon);
  const storage = browserStorage();
  saveIchimon(storage, noteMasterGame(loadIchimon(storage), member.disciple.ichimonId, masterWon));
}
/** 入口の「出場する」。プロの団体戦は名簿の棋士と組むので、名簿がなければ作る。 */
function enterTeam({ format, settings, userSeat, draftPick, draftReason }: { format: "school" | "pro"; settings: { [key: string]: unknown }; userSeat: number; draftPick: string | null; draftReason: string }) {
  ensureRyuoRoster();
  const run = createTeamRun({
    format,
    seed: Date.now(),
    settings: { ...settings, recommended: settings.difficulty === ryuoDefaultDifficulty.value, world: commitTournamentWorld(Number(settings.difficulty)) },
    roster: ryuoRoster.value,
    userName: playerDisplayName(playerName.value),
    userLevel: ratingLevel(ratingState.value.rating),
    userSeat,
    draftPick: draftPick ?? draftCandidates(ryuoRoster.value)[0]?.id ?? null,
    draftReason,
  });
  teamNews.value = "";
  setTeamCareer({ ...teamCareer.value, settings: { ...settings }, current: run });
}
/** プロの試合の次の局に出す棋士(空なら羽音に任せる)。仲間なら結果だけ決め、大会の画面に速報を出す。 */
function chooseTeam(memberId: string) {
  const run = teamCareer.value.current;
  if (!run) return;
  const id = memberId || hananeNextPlayer(run);
  if (!id) return;
  const result = chooseTeamPlayer(run, id);
  if (!result) return;
  const { game } = result;
  const next = result.run;
  if (!game.user) {
    const match = next.matches[currentTeamMatch(run)?.id ?? ""];
    const side = match?.a === TEAM_USER_TEAM ? "a" : "b";
    const name = next.players[side === "a" ? game.a : game.b]?.name ?? "";
    const won = game.winner === side;
    teamNews.value = `第${game.no}局 ${name} ${won ? "勝ち" : "負け"}（${match?.score?.[side] ?? 0}-${match?.score?.[side === "a" ? "b" : "a"] ?? 0}）`;
  } else {
    teamNews.value = "";
  }
  setTeamCareer({ ...teamCareer.value, current: next });
  issueTeamCeremonyAwards(next);
}
function teamInvited(format: "school" | "pro") {
  setTeamCareer({ ...teamCareer.value, invited: { ...teamCareer.value.invited, [format]: true } });
  unlockStorySceneLater(format === "school" ? "invite-school" : "invite-pro");
}
function teamSceneSeen(id: string) {
  unlockStorySceneLater(id);
  if (!teamCareer.value.current) return;
  setTeamCareer({ ...teamCareer.value, current: markTeamScene(teamCareer.value.current, id) });
}
/**
 * 団体戦の自分の局が終わった手数(19章の4)。速報で伝えた仲間の局は自分より先に、まだ伝えていない局はあとに終わったことにする
 * (速報はプレイヤーの手番に出すので、終局の手数とは1手ずれることがある)。
 */
function teamNewsPly() {
  let ply = moveHistory.length;
  const lastShown = matchNews[matchNewsShown - 1]?.at;
  const nextAt = matchNews[matchNewsShown]?.at;
  if (Number.isFinite(lastShown) && ply <= (lastShown as number)) ply = (lastShown as number) + 1;
  if (Number.isFinite(nextAt) && ply > (nextAt as number)) ply = nextAt as number;
  return ply;
}
/** 試合の結果発表を見た(docs/design/team-battle-design.mdの19章)。 */
function teamFinaleSeen() {
  const run = teamCareer.value.current;
  if (!run?.finale || run.finale.seen) return;
  setTeamCareer({ ...teamCareer.value, current: markTeamFinaleSeen(run) });
}
/** 表彰式を見た(docs/design/team-battle-design.mdの20章)。 */
function teamCeremonySeen() {
  const run = teamCareer.value.current;
  if (!run?.ceremony || run.ceremony.seen) return;
  setTeamCareer({ ...teamCareer.value, current: markTeamCeremonySeen(run) });
}
/**
 * 優勝インタビューを終えた(21章の3の2〜5)。答えを残し、号外ごとトロフィー棚に飾り、大会の優勝なら称号を渡す。
 * 号外の中身は、団体戦の画面が見せたものと同じ形(championNewspaper)で作り直す。
 */
function teamCelebrated({ stage, answers }: { stage: string; answers: string[] }) {
  const run = teamCareer.value.current;
  if (!run?.celebrations?.[stage] || run.celebrations[stage].seen) return;
  const at = Date.now();
  const paper = championNewspaper(run, stage, {
    playerName: playerDisplayName(playerName.value), answers, streak: teamStreak(teamCareer.value, run.format), at,
  });
  let career = { ...teamCareer.value, current: markTeamCelebrated(run, stage, answers) };
  career = addTeamTrophy(career, teamTrophy(run, stage, paper, at));
  setTeamCareer(career);
  if (stage === "national" || stage === "pro") {
    const count = (career.trophies ?? []).filter((trophy: { stage: string }) => trophy.stage === stage).length;
    profileState.value = grantTitle(profileState.value, championTitle(run.format, count));
    saveProfile(browserStorage(), profileState.value);
  }
}
/**
 * 表彰式が決まったら、入賞と個人賞の賞状を賞状帳に入れる(表彰式の中で渡す。20章の3の2)。同じ賞状は重ねない。
 * @param {any} run 記録したあとの大会
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function issueTeamCeremonyAwards(run: any) {
  const view = teamCeremonyView(run, { playerName: playerDisplayName(playerName.value) });
  // 全国優勝(grand)の賞状は、今までどおり下のteamAwardで作る。
  for (const entry of view?.awards ?? []) {
    if (entry.kind === "grand") continue;
    seasonAwards.value = addAward(browserStorage(), teamStageAward({ ...entry, kind: entry.kind }, { playerName: playerDisplayName(playerName.value) }));
  }
}
/** 大会を終える(経歴に残して、次は入口から)。 */
function closeTeam() {
  if (!teamCareer.value.current) return;
  teamNews.value = "";
  setTeamCareer(finishTeamRun(teamCareer.value, teamCareer.value.current));
}
// ---- 棋士の1年(docs/design/pro-year-design.md)。新四段として4月1日から、カレンダーの対局日に12の棋戦を指す。名簿は読むだけ。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const proYearState = shallowRef<any>(loadProYear(browserStorage(), ryuoRoster.value));
/** やめたあとの入口の初期値(前の1年の設定)。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const proYearLastSettings = ref<any>(null);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setProYear(state: any) {
  if (proYearState.value?.settings) proYearLastSettings.value = proYearState.value.settings;
  proYearState.value = state;
  saveProYear(browserStorage(), state);
  proYearSlotsTick.value += 1;
}
// ---- 記録の枠(docs/design/pro-year-design.mdの37章)。遊んでいる枠はpro-year:v1、ほかはpro-year-slots:v1にしまう。
const proYearSlotsTick = ref(0);
/** 遊んでいる枠に中断した対局があるか(あればほかの枠は開けない。中断した対局は今の枠の相手と結びついている)。 */
const proYearSuspended = computed(() => suspendedMatch.value?.event === "pro-year" && Boolean(suspendedMatch.value?.ryuoOpponentId));
const proYearSlotCards = computed(() => {
  void proYearSlotsTick.value;
  return slotCards(browserStorage(), { suspended: proYearSuspended.value });
});
function proYearSlot({ kind, index }: { kind: "open" | "delete"; index: number }) {
  const storage = browserStorage();
  const active = loadSlotIndex(storage).active;
  if (kind === "delete") {
    // 遊んでいる枠を消すのは「やめる」と同じ(中断した対局も消す)。
    if (index === active) withdrawTournament("pro-year");
    else deleteSlot(storage, index);
    proYearSlotsTick.value += 1;
    return;
  }
  if (index === active || proYearSuspended.value) return;
  cancelProYearCut();
  if (!switchSlot(storage, index)) return;
  if (proYearState.value?.settings) proYearLastSettings.value = proYearState.value.settings;
  proYearState.value = loadProYear(storage, ryuoRoster.value);
  tournamentLine.value = "";
  proYearSlotsTick.value += 1;
}
/**
 * 棋士の1年のタイトル・冠・棋戦優勝を、やこびノートの「所属と称号」に入れる(docs/design/pro-year-design.mdの17章)。
 * 状態が変わるたびに(読み込んだときも)照らし合わせ、新しいか中身(通算期数)が変わった称号だけ書く。
 */
function syncProYearTitles(state: any) {
  let profile = profileState.value;
  let changed = false;
  // どの記録の枠で取った称号も残す(同じ称号は、いちばん上の記録のもの。37-3)。
  for (const title of bestTitles([...proYearProfileTitles(state), ...otherSlotTitles(browserStorage())])) {
    const current = profile.titles.find((entry: { id: string }) => entry.id === title.id);
    if (current && current.label === title.label && current.detail === title.detail && current.rank === title.rank) continue;
    profile = grantTitle(profile, title);
    changed = true;
  }
  if (!changed) return;
  profileState.value = profile;
  saveProfile(browserStorage(), profile);
}
watch(proYearState, (state) => syncProYearTitles(state), { immediate: true });
/*
 * やこびノートとホームに出す称号は、棋士の1年で得たものだけ(docs/design/pro-year-design.mdの39章)。
 * どの記録の枠の称号も合わせ、永世称号の資格を得たタイトルは永世称号だけにする。代表の称号はノートで選ぶ(プロフィールのfeatured)。
 */
const noteTitles = computed(() => noteTitleBadges(bestTitles([...proYearProfileTitles(proYearState.value), ...otherSlotTitles(browserStorage())])));
const noteTitleChoices = computed(() => featuredChoices(noteTitles.value, proYearState.value));
const featuredProTitle = computed(() => featuredTitle(noteTitleChoices.value, profileState.value.featured ?? ""));
function chooseFeaturedTitle(id: string) {
  profileState.value = setFeaturedTitle(profileState.value, id);
  saveProfile(browserStorage(), profileState.value);
}
/**
 * 入口の「デビューする」。今日の年度の4月1日から(名簿がなければ作る)。
 * 「奨励会から」を選んだら、奨励会の四段の記録でデビューの日を決める(後期の三段リーグは4月1日、前期は前の年度の10月1日。
 * docs/design/pro-year-design.mdの18章。core/pro-year/pro-year-origin.mjs)。
 */
function enterProYear({ settings }: { settings: { [key: string]: unknown } }) {
  ensureRyuoRoster();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const origin = settings.origin === "shoreikai" ? shoreikaiOrigin(shoreikaiCareer.value?.pro) : null;
  const debut = origin ? originDebut(origin, fiscalYearOf(today)) : null;
  setProYear(createProYear({
    seed: Date.now(),
    fiscalYear: debut?.fiscalYear ?? fiscalYearOf(today),
    debut: debut?.debut ?? null,
    rivalDebut: debut?.rivalDebut ?? null,
    origin,
    roster: ryuoRoster.value,
    settings: { ...settings, recommended: settings.difficulty === ryuoDefaultDifficulty.value, world: commitTournamentWorld(Number(settings.difficulty)) },
    userLevel: ratingLevel(ratingState.value.rating),
    userName: playerDisplayName(playerName.value),
    userGroup: ryuoCareer.value.group,
    // 奨励会で選んだ師匠(棋士の1年の師匠。docs/design/pro-year-design.mdの15-3の1)。
    mentorName: typeof shoreikaiCareer.value?.pro?.mentor === "string" ? shoreikaiCareer.value.pro.mentor : "",
  }));
}
/** 「次の対局日へ」。次の自分の対局日まで進める(あいだの対局は決まる)。 */
function advanceProYear() {
  if (!proYearState.value) return;
  setProYear(advanceProYearToNextGame(proYearState.value));
}
// ---- 勝負どころから指す(docs/design/pro-year-design.mdの13-3の6)
const PRO_YEAR_CUT_LABEL = "勝負どころから";
/** 勝負どころから指すとき、持ち時間をそこまで使ったとみなす手数(勝負どころは36〜44手目。pro-cut.mjs)。 */
const PRO_YEAR_CUT_USED_PLIES = 40;
const PRO_YEAR_CUT_LINE = "分身が指した勝負どころからスタートだよ！ ここからが本番！";
/** 局面を作るのを待つ上限(作れなかったら最初から指す)。 */
const PRO_YEAR_CUT_TIMEOUT_MS = 30000;
/** 控室で局面を作っているあいだ(大会の画面に「控室で準備しています」)。 */
const proYearCutBusy = ref(false);
let proYearCutStart: { sfen: string } | null = null;
let proYearCutGenerator: { play: (spec: any, onMove: (entry: any, index: number) => void) => Promise<unknown>; cancel: () => void } | null = null;
let proYearCutTicket = 0;
function startProYearCut() {
  confirmDiscardSuspended(() => void prepareProYearCut());
}
/** 分身と相手で40手前後まで指した局面を作り、そこから対局を始める。作れなければ最初から指す。 */
async function prepareProYearCut() {
  const state = proYearState.value;
  if (!state?.pending?.gameId || proYearCutBusy.value) return;
  const ticket = ++proYearCutTicket;
  proYearCutBusy.value = true;
  let sfen: string | null = null;
  try {
    const [{ useRelayGenerator }, cut] = await Promise.all([import("../../composables/match/useRelayGenerator"), import("../../core/pro-year/pro-cut.mjs")]);
    const made = cut.cutSpec(state, { userName: playerDisplayName(playerName.value) });
    if (made && ticket === proYearCutTicket) {
      proYearCutGenerator ??= useRelayGenerator({ engineFactory: ensureEngineFactory, compact: () => true, storage: () => null });
      const generator = proYearCutGenerator;
      const entries: { move: string; eval: number }[] = [];
      const timer = setTimeout(() => generator.cancel(), PRO_YEAR_CUT_TIMEOUT_MS);
      try {
        await generator.play(made.spec, (entry) => {
          entries.push(entry);
          if (entries.length >= made.plies) generator.cancel();
        });
      } finally {
        clearTimeout(timer);
      }
      const ply = cut.pickCutPly(entries, made);
      sfen = ply ? cut.sfenAfter(entries.slice(0, ply).map((entry) => entry.move)) : null;
    }
  } catch (error) {
    // 読み込みに失敗したとき(公開し直した後など)は知らせる。エンジンが使えないときは、最初から指す。
    if (error instanceof TypeError && /import|fetch|module/i.test(String(error.message))) onLazyLoadError(error);
  } finally {
    if (ticket === proYearCutTicket) proYearCutBusy.value = false;
  }
  // やめた・ほかの操作で状態が変わったら始めない。
  if (ticket !== proYearCutTicket || proYearState.value !== state || !state.pending) return;
  proYearCutStart = sfen ? { sfen } : null;
  startTournamentGameNow("pro-year");
  if (!sfen && coachLevel.value !== "off") guideText.value = "勝負どころが作れなかったから、最初から指そうね！";
}
/** 「控室で準備しています」の「やめる」。 */
function cancelProYearCut() {
  proYearCutTicket += 1;
  proYearCutBusy.value = false;
  proYearCutGenerator?.cancel();
}
/** 「分身に任せる」(確認は大会の画面で済ませた)。世界の物差しの分身の強さの勝率で決める。レーティングには数えない。 */
function autoProYearGame() {
  const state = proYearState.value;
  if (!state?.pending) return;
  // 中断しているこの対局は、もう指さないので消す。
  const suspended = suspendedMatch.value;
  if (suspended?.event === "pro-year" && suspended.ryuoOpponentId === state.pending.opponentId) {
    suspendedMatch.value = null;
    discardPersistedMatch();
  }
  const result = recordProGame(state, "auto");
  setProYear(result.state);
  awardProYear(result.champions ?? []);
}
/** 棋士の暮らしの操作(docs/design/pro-year-design.mdの10章)。研究の道具を買う・研究会に参加する・帰る。 */
function proYearLife(action: { kind: string; [key: string]: unknown }) {
  const state = proYearState.value;
  if (!state) return;
  if (action.kind === "buy-gear") {
    const { state: next, bought } = buyProYearGear(state);
    if (bought) setProYear(next);
  } else if (action.kind === "join-study" && typeof action.date === "string") {
    setProYear(joinProYearStudy(state, action.date));
  } else if (action.kind === "leave-study" || action.kind === "cancel-shidou") {
    // 中断している練習対局・指導対局は、もう指さないので消す。
    const suspended = suspendedMatch.value;
    if (suspended?.event === "pro-year" && suspended.ryuoOpponentId === state.pending?.opponentId) {
      suspendedMatch.value = null;
      discardPersistedMatch();
    }
    setProYear(action.kind === "leave-study" ? leaveProYearStudy(state) : cancelProYearShidou(state));
  } else if (action.kind === "join-festival" && typeof action.date === "string") {
    setProYear(joinProYearFestival(state, action.date));
  } else if (action.kind === "festival-shidou") {
    // 将棋まつりの駒落ち指導対局(あなたが上手)。すぐ対局画面で指す。
    setProYear(startProYearShidou(state));
    if (proYearState.value?.pending?.kind === "shidou") startTournamentGame("pro-year");
  } else if (action.kind === "festival-event" && typeof action.id === "string") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setProYear(recordProYearFestivalEvent(state, action.id as "simul" | "talk" | "kigou", (action.result ?? {}) as any).state);
  } else if (action.kind === "festival-finish") {
    setProYear(finishProYearFestival(state).state);
  } else if (action.kind === "scene" && typeof action.key === "string") {
    // 物語の場面を見た(棋士の1年の12章)。見た印を残し、物語のサブに開く。
    const seen: string[] = Array.isArray(state.scenes) ? state.scenes : [];
    if (!seen.includes(action.key)) setProYear({ ...state, scenes: [...seen, action.key] });
    unlockStorySceneLater(action.key.split(":")[0]);
  } else if (action.kind === "week-action" && typeof action.slot === "number") {
    // 今週の行動を選ぶ・週を進める・おまかせ・今年の目標(docs/design/pro-year-design.mdの13章)。
    setProYear(chooseProYearWeekAction(state, action.slot, typeof action.action === "string" ? action.action : null));
  } else if (action.kind === "week-push" && typeof action.action === "string") {
    // 行動の札を押す(16-3の2。いちばん新しい枠に入り、いっぱいなら古い方が押し出される)。
    setProYear(pushProYearWeekAction(state, action.action));
  } else if (action.kind === "week-clear") {
    setProYear(clearProYearWeekActions(state));
  } else if (action.kind === "results-seen") {
    // 結果の札を見終えた(docs/design/pro-year-design.mdの19-3の7)。
    setProYear(clearProYearResults(state));
  } else if (action.kind === "week-advance") {
    setProYear(advanceProYearWeek(state));
  } else if (action.kind === "auto-weeks") {
    setProYear(autoProYearWeeks(state));
  } else if (action.kind === "set-goals" && Array.isArray(action.ids)) {
    setProYear(setProYearGoals(state, action.ids.map(String)));
  } else if (action.kind === "interview") {
    // 取材に答える(docs/design/pro-year-design.mdの14-3の5)。答えずに閉じるときはnull。
    setProYear(answerProYearInterview(state, typeof action.answer === "string" ? action.answer : null));
  } else if (action.kind === "work-quick" || action.kind === "work-done") {
    // 仕事を終える(さっと済ませる・遊んだ出来。14-3の1)。
    if (!state.work) return;
    setProYear(finishProYearWork(state, action.kind === "work-quick" ? { quick: true } : { score: Number(action.score) || 0 }).state);
  } else if (action.kind === "work-play" && state.work?.id === "shidou") {
    // 指導の仕事: 将棋サロンのお客と駒落ちの指導対局(あなたが上手)。
    setProYear(startProYearWorkShidou(state));
    if (proYearState.value?.pending?.kind === "shidou") startTournamentGame("pro-year");
  } else if (action.kind === "work-play" && state.work?.id === "tsume") {
    // 詰将棋の仕事: 問題集の練習の出し方で3問。閉じたら解けた数で仕事を終え、棋士の1年へ戻る。
    proYearTsumeJob = true;
    tournamentOpen.value = false;
    problemSetDrill.value = { section: "tsume", kind: "tsume", plies: 5, count: 3, title: "詰将棋の監修", doneLabel: "棋士の1年へ戻る" } as PracticeDrill;
    problemSetOpen.value = true;
  } else if (action.kind === "close-year") {
    // 公式戦が残っていない年度を締める(docs/design/pro-year-design.mdの15-3の6)。
    setProYear(closeProYearEarly(state));
  } else if (action.kind === "bond-scene" && typeof action.id === "string") {
    // 絆の場面を見た(15-3の4)。見た印を残し、物語のサブに開く。
    setProYear(seeProYearBondScene(state, action.id, Number(action.level) || 0));
    if (typeof action.scene === "string") unlockStorySceneLater(action.scene);
  } else if (action.kind === "writeback") {
    // 年度の結果を棋士の世界(名簿)に残す・残さない(15-3の8)。
    writeBackProYear(state, Boolean(action.keep), Boolean(action.always));
  }
}
/** 期の途中の棋戦(その部分は書き戻さない)。 */
const proYearWriteBackBusy = () => ({
  ryuoBusy: Boolean(ryuoSeason.value && ryuoSeason.value.phase !== "done"),
  meijinBusy: Boolean(meijinSeason.value && meijinSeason.value.phase !== "done"),
});
/** 年度のまとめの「棋士の世界に残す」の札の中身(書く前に見せる)。 */
const proYearWriteBackItems = computed(() => {
  const state = proYearState.value;
  if (!state?.yearDone || !state.summary || state.summary.writeBack || !ryuoRoster.value) return null;
  return writeBackPlan(state, { roster: ryuoRoster.value, ...proYearWriteBackBusy() }).items;
});
function writeBackProYear(state: any, keep: boolean, always: boolean) {
  if (!state?.yearDone || !state.summary || state.summary.writeBack) return;
  const { items, plan } = writeBackPlan(state, { roster: ryuoRoster.value, ...proYearWriteBackBusy() });
  if (keep && ryuoRoster.value) {
    const result = applyWriteBack(ryuoRoster.value, ryuoCareer.value, plan);
    ryuoRoster.value = result.roster;
    saveRoster(browserStorage(), ryuoRoster.value);
    if (result.career) {
      ryuoCareer.value = result.career;
      saveCareer(browserStorage(), ryuoCareer.value);
    }
  }
  setProYear(markProYearWriteBack(state, { keep, always, items }));
}
/** 詰将棋の仕事で問題集を開いているか(閉じたら解けた数で仕事を終える)。 */
let proYearTsumeJob = false;
function onProblemDrillResult(solved: number) {
  if (!proYearTsumeJob) return;
  proYearTsumeJob = false;
  const state = proYearState.value;
  if (state?.work?.id === "tsume") setProYear(finishProYearWork(state, { score: solved }).state);
  openTournamentAt("pro-year");
}
/** 年度のまとめから「次の年度へ」。 */
function nextProYear() {
  if (!proYearState.value?.yearDone) return;
  setProYear(startNextProYear(proYearState.value));
}
/** タイトル獲得・棋戦優勝の賞状を賞状帳に足す。 */
function awardProYear(champions: { cycle: string; name: string; short: string; title: boolean; fy: number; wins: number; losses: number }[]) {
  for (const win of champions) {
    seasonAwards.value = addAward(browserStorage(), proYearAward(win, { playerName: playerDisplayName(playerName.value) }));
  }
}
/**
 * 棋士の世界を最初に戻す(docs/design/player-world-note-design.mdの7章)。名簿があれば出し、期・挑戦の途中は戻せない。
 * 戻すと、名簿を作り直し(プレイヤーの竜王・順位戦のクラスはそのまま)、推しを外す。キャリアと賞状帳は変えない。
 */
const worldResetState = computed(() => ({
  available: Boolean(ryuoRoster.value),
  blocked: worldResetBlocker({
    ryuoSeason: ryuoSeason.value, meijinSeason: meijinSeason.value,
    shoreikaiRun: shoreikaiCareer.value?.run ?? null, kenshukaiRun: kenshukaiCareer.value?.run ?? null,
  }),
}));
function resetTournamentWorld() {
  if (!ryuoRoster.value || worldResetState.value.blocked) return;
  // 敗退後の残りの対局が確定していなければ、前の世界で確定させてから作り直す(期の記録と賞状は残る)。
  settleRyuoSeason();
  settleMeijinSeason();
  ryuoRoster.value = resetRoster(ryuoRoster.value, { seed: Date.now(), userGroup: ryuoCareer.value.group });
  saveRoster(browserStorage(), ryuoRoster.value);
  saveOshi(browserStorage(), null);
  ryuoOshi.value = null;
  opponentMemory.forget();
  rivals.forget();
  friendly.forget();
  // 羽音との因縁(案C)も、作り直した世界の対戦成績と一緒に最初から。
  hananeRivalry.value = emptyRivalry();
  saveRivalry(browserStorage(), hananeRivalry.value);
}
/**
 * 大会を途中でやめる(docs/design/tournament-withdraw-design.md)。竜王戦・名人戦は棄権(残りは不戦敗で、期はほかの棋士どうしで最後まで決まる。
 * 結果・昇級降級・賞状・名簿は、ふつうに期が終わったときと同じ)。奨励会は退会、研修会はやめる。不戦敗はレーティングに数えない。
 */
const tournamentWithdraw = computed(() => withdrawOptions({
  ryuoSeason: ryuoSeason.value, meijinSeason: meijinSeason.value,
  shoreikaiRun: shoreikaiCareer.value?.run ?? null, kenshukaiRun: kenshukaiCareer.value?.run ?? null,
  teamRun: teamCareer.value?.current ?? null,
  proYear: proYearState.value,
  pairRun: pairMatch.state.value.run,
}));
const kenshukaiView = computed(() => describeKenshukai(kenshukaiCareer.value.run));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setKenshukaiCareer(career: any) {
  kenshukaiCareer.value = career;
  saveKenshukai(browserStorage(), career);
}
/** おすすめの受験クラス(いまの棋力から)。 */
const kenshukaiRecommendedClass = computed(() => recommendedEntryClass(ratingLevel(ratingState.value.rating)));
/** 入口の「受験する」。指導対局の先生は竜王戦の名簿の棋士なので、名簿がなければ作る。 */
function enterKenshukai({ settings, entryClass }: { settings: { [key: string]: unknown }; entryClass: number }) {
  if (!ryuoRoster.value) {
    ryuoRoster.value = createRoster({ seed: Date.now(), userGroup: ryuoCareer.value.group });
    saveRoster(browserStorage(), ryuoRoster.value);
    debutPendingDisciples();
  }
  const run = createKenshukaiRun({
    seed: Date.now(),
    settings: { ...settings, recommended: settings.difficulty === ryuoDefaultDifficulty.value, world: commitTournamentWorld(Number(settings.difficulty)) },
    entryClass,
    userGender: playerProfile.value.gender,
    userName: playerDisplayName(playerName.value),
    userLevel: ratingLevel(ratingState.value.rating),
    roster: ryuoRoster.value,
  });
  setKenshukaiCareer({ ...kenshukaiCareer.value, settings: { ...settings }, run });
}
/** 研修会を終える(経歴に残して、次は入口から)。 */
function closeKenshukai() {
  if (!kenshukaiCareer.value.run) return;
  setKenshukaiCareer(closeKenshukaiRun(kenshukaiCareer.value));
}
/**
 * A2以上から奨励会6級へ編入する。研修会の挑戦を閉じ、奨励会のキャリアに編入の資格を書く(奨励会の入口が編入の形になる)。
 * 入会試験に落ちたままの奨励会の挑戦は、ここで片づける。
 */
function transferKenshukai() {
  const run = kenshukaiCareer.value.run;
  if (!run?.qualified) return;
  const shoreikaiRun = shoreikaiCareer.value.run;
  if (shoreikaiRun && shoreikaiRun.phase !== "failed" && shoreikaiRun.phase !== "pro" && shoreikaiRun.phase !== "retired") return;
  const label = `研修会${kenshukaiClassLabel(run.best)}`;
  setKenshukaiCareer(closeKenshukaiRun(kenshukaiCareer.value, { transfer: true }));
  const base = shoreikaiRun?.phase === "pro" || shoreikaiRun?.phase === "retired" ? closeShoreikaiRun(shoreikaiCareer.value) : shoreikaiCareer.value;
  setShoreikaiCareer({ ...base, run: null, transfer: { from: "kenshukai", label } });
}
// ---- 大会の進め方(docs/design/tournament-parts-design.md)。どの大会も同じ流れで始め・記録し・やめる。大会ごとの決まりは部品(src/core/events/parts/)、
// ここに書くのは、保存する場所と、その大会だけの後始末(名簿の更新・統計の解析・速報など)。
/** 終局の窓に添える、この1局で決まったことの1行(「チームは2勝1敗で勝ち」「棋聖戦 一次予選を突破」)。 */
const tournamentLine = ref("");
type TournamentPlayed = { before: any; next: any; outcome: "win" | "loss" | "draw" };
type TournamentHost = {
  /** 保存の中身(部品のstate)。 */
  state: () => any;
  save: (state: any) => void;
  /** その大会の画面が読む形。 */
  view: () => any;
  /** 対局のかわりに別の画面を開いたら真(観戦の期)。 */
  instead?: () => boolean;
  /** 対局を始めた・記録した・やめたあとの、この大会だけの後始末。prepareは保存する前に、記録へ足すもの。 */
  prepare?: (played: TournamentPlayed & { game: RyuoGame }) => void;
  recorded?: (played: TournamentPlayed) => void;
  withdrawn?: () => void;
  /** 分身の期の難易度を変えたとき、分身の強さも決め直す。 */
  avatar?: (season: any, member: any) => any;
};
// ---- 今日の対局(docs/design/today-match-design.md)。現実の日付で週に1局ずつ進む竜王戦と名人戦。画面はホームの上のシート。
const todayMatch = useTodayMatch({
  storage: browserStorage,
  roster() {
    ensureRyuoRoster();
    return ryuoRoster.value;
  },
  world: () => ({ difficulty: tournamentEntryDifficulty.value, world: commitTournamentWorld(tournamentEntryDifficulty.value) }),
  userLevel: () => ratingLevel(ratingState.value.rating),
  userName: () => playerDisplayName(playerName.value),
  avatar: avatarMember,
  suspended: () => suspendedMatch.value?.event === "today" && Boolean(suspendedMatch.value.ryuoOpponentId),
  // 札で誘うのは、1局以上指した人から(はじめての人には、教室と対局を先に勧める)。
  invite: () => ratingState.value.games > 0,
});
const todaySheetView = ref<{ goBack: () => boolean } | null>(null);
const pairSheetView = ref<{ goBack: () => boolean } | null>(null);
// ---- 今週のお祭り(docs/design/weekly-festival-design.md)。週替わりの決まりで1局。画面はホームの上のシート。
const weeklyFestival = useWeeklyFestival({
  storage: browserStorage,
  roster() {
    ensureRyuoRoster();
    return ryuoRoster.value;
  },
  // 直前に指した相手で上下しない、見立ての強さ(勝てていないLvより上にはしない)。
  level: () => Math.min(playPlan.value.base, playPlan.value.cap),
  invite: () => ratingState.value.games > 0,
});
const weeklySheetView = ref<{ goBack: () => boolean } | null>(null);
const weeklyGame = computed(() => ryuoGame.value?.event === "weekly");
/** 1局を用意する。終盤戦の週の棋譜が読めなければ、知らせて始めない。 */
async function prepareWeekly(slot: WeeklySlot) {
  try {
    return await weeklyFestival.prepare(slot);
  } catch (error) {
    onLazyLoadError(error);
    return false;
  }
}
/** 相手を選んで始める。中断した対局があれば、先に確かめる。 */
function startWeekly(slot: WeeklySlot) {
  confirmDiscardSuspended(async () => {
    if (await prepareWeekly(slot)) startTournamentGameNow("weekly");
  });
}
/** 結果の窓の「もう一局」。同じ決まりの、同じ相手と。用意してから対局を離れ、ホームを一瞬も映さない(盤の大きさを測り違えない)。 */
async function replayWeekly() {
  if (!await prepareWeekly(weeklyFestival.state.value.run.slot)) return;
  leaveFinishedMatch({ toHome: true });
  startTournamentGameNow("weekly");
}
function openWeeklyFromSelect() {
  tournamentOpen.value = false;
  weeklyFestival.open();
}
/** 大会の結果で開いた決め手の演出を、結果の窓で知らせる。 */
function noteEffectUnlocks() {
  const { state, fresh } = announceUnlocks(loadFinishEffects(browserStorage()), finishEffectCtx());
  if (fresh.length) {
    saveFinishEffects(browserStorage(), state);
    effectUnlocks.value = [...effectUnlocks.value, ...fresh.map((id) => finishEffectEntry(id)?.label ?? "").filter(Boolean)];
  }
}
/** 判子の種類で開いた決め手の演出を知らせ、9種類そろったら称号を渡す。 */
function noteWeeklyStamps() {
  noteEffectUnlocks();
  const { count, gold, all } = weeklyFestival.stamps.value;
  if (count < all) return;
  profileState.value = grantTitle(profileState.value, { id: "weekly-festival", label: WEEKLY_TITLE, detail: `今週のお祭りの判子を${all}種類集めた${gold ? `（金${gold}つ）` : ""}`, rank: 2 });
  saveProfile(browserStorage(), profileState.value);
}
// ---- 五人抜き(docs/design/gonin-nuki-design.md)。終盤だけの5連戦。画面はホームの上のシート。
const gonin = useGonin({ storage: browserStorage, level: () => Math.min(playPlan.value.base, playPlan.value.cap) });
const goninSheetView = ref<{ goBack: () => boolean } | null>(null);
const goninGame = computed(() => matchKind.value === "tournament" && ryuoGame.value?.event === "gonin");
/** 1人目から始める。やり直しはシートで確かめてあるので、中断した五人抜きの対局は聞かずに消す。 */
function startGonin() {
  if (suspendedMatch.value?.event === "gonin") {
    suspendedMatch.value = null;
    discardPersistedMatch();
  }
  confirmDiscardSuspended(() => {
    gonin.begin();
    startTournamentGameNow("gonin");
  });
}
function replayGonin() {
  leaveFinishedMatch({ toHome: true });
  startGonin();
}
/** 1局を記録したあと。助言の詳しさを次の相手へ引き継ぎ、大将を破ったら称号と決め手の演出を渡す。 */
function noteGonin() {
  const { run, clears } = gonin.state.value;
  gonin.save({ ...gonin.state.value, run: { ...run, settings: { ...run.settings, coachLevel: coachLevel.value } } });
  if (!run.result?.cleared) return;
  noteEffectUnlocks();
  profileState.value = grantTitle(profileState.value, { id: "gonin", label: "五人抜き", detail: `終盤の5連戦で、大将まで${clears}回破った`, rank: 2 });
  saveProfile(browserStorage(), profileState.value);
}
/** いまの対局が今日の対局か(終わったら、大会の画面ではなくホームへ戻る)。 */
const todayGame = computed(() => tournamentEventOf(ryuoGame.value?.event) === "today" && Boolean(ryuoGame.value));
/** 大会の選択の「今日の対局」。 */
function openTodayFromSelect() {
  tournamentOpen.value = false;
  todayMatch.open();
}

const tournamentHosts: { [event in TournamentEvent]: TournamentHost } = {
  ryuo: {
    state: () => ryuoSeason.value,
    view: () => ryuoView.value,
    save(season) {
      ryuoSeason.value = season;
      saveSeason(browserStorage(), season);
    },
    instead() {
      // 観戦の期は自分では指さない(分身の対局は、大会の画面の「観戦する」で見る)。
      if (!ryuoSeason.value?.spectator) return false;
      openRyuoSeasonScreen();
      return true;
    },
    prepare({ next, game, outcome }) {
      // 相手の特徴が手の選び方に表れた場面を、この対局の記録に残す(大会の画面で、やこび姫が話す)。
      const last = next.userGames[next.userGames.length - 1];
      if (last) last.traitMoments = summarizeTraitMoments(ryuoCpuMoves);
      ryuoCpuMoves = [];
      // この対局を、統計のために、あとで別のエンジンで解析する(保存しておき、リロードしても続ける)。
      next.analysisQueue = [...(next.analysisQueue ?? []), {
        seasonId: next.id,
        index: next.userGames.length - 1,
        moves: [...moveHistory],
        color: humanColor.value === Color.WHITE ? "white" : "black",
        win: outcome === "win",
        opponentId: game.opponentId,
      }];
    },
    recorded({ before, next, outcome }) {
      // 期が続くなら、大会の画面に戻ったときに、同じ回戦のほかの対局を中継ボードで見る(35章)。
      if (!before.spectator && before.pending.kind === "game" && !next.result && !isFirstTournamentGame(ryuoFirstSteps.value)) notePlayedRound("ryuo", before, outcome === "win" ? "win" : "loss");
      finalizeRyuoSeason();
      void ryuoStats.processQueue();
    },
    withdrawn() {
      finalizeRyuoSeason();
      // 棄権した期は、このあとの対局の観戦を待たずに確定する。
      settleRyuoSeason();
    },
    avatar: (season, member) => asAvatarSeason(season, member, { live: Boolean(season.live) }),
  },
  meijin: {
    state: () => meijinSeason.value,
    view: () => meijinView.value,
    save(season) {
      meijinSeason.value = season;
      saveMeijinSeason(browserStorage(), season);
    },
    recorded({ before, next, outcome }) {
      // 順位戦が続くなら(最終回戦ではないなら)、同じ回戦のほかの対局を中継ボードで見る(35章)。
      if (!before.spectator && before.pending.kind === "league" && next.phase === "league" && next.pending?.kind === "league") {
        notePlayedRound("meijin", before, outcome === "win" ? "win" : "loss");
      }
      finalizeMeijinSeason(next);
    },
    withdrawn() {
      finalizeMeijinSeason(meijinSeason.value);
      settleMeijinSeason();
    },
    avatar: asAvatarMeijinSeason,
  },
  shoreikai: { state: () => shoreikaiCareer.value, view: () => shoreikaiView.value, save: setShoreikaiCareer },
  kenshukai: { state: () => kenshukaiCareer.value, view: () => kenshukaiView.value, save: setKenshukaiCareer },
  team: {
    state: () => teamCareer.value,
    view: () => teamView.value,
    save: setTeamCareer,
    recorded({ next }) {
      teamNews.value = "";
      issueTeamCeremonyAwards(next.current);
    },
  },
  "pro-year": { state: () => proYearState.value, view: () => proYearView(proYearState.value), save: setProYear },
  today: { state: () => todayMatch.state.value, view: () => todayMatch.described.value, save: todayMatch.save },
  pair: { state: () => pairMatch.state.value, view: () => pairMatch.described.value, save: pairMatch.save },
  weekly: { state: () => weeklyFestival.state.value, view: () => weeklyFestival.state.value.run, save: weeklyFestival.save, recorded: noteWeeklyStamps },
  gonin: { state: () => gonin.state.value, view: () => gonin.state.value.run, save: gonin.save, recorded: noteGonin },
  friendly: { state: () => friendly.state.value, view: () => friendly.state.value.run, save: (state) => friendly.save(state) },
};

/** 相手を覚える3つの大会(竜王戦・名人戦・今日の対局)の、いまの公式戦。 */
function memoryGameNow() {
  const event = ryuoGame.value && !ryuoGame.value.practice ? tournamentEventOf(ryuoGame.value.event) : null;
  return ryuoGame.value && (event === "ryuo" || event === "meijin" || event === "today") ? { event, opponentId: ryuoGame.value.opponentId, outcome: ryuoGame.value.outcome } : null;
}
/** 覚えている棋士(docs/design/opponent-memory-design.md)。竜王戦・名人戦・今日の対局の相手が、前の対局の形を研究してくる。 */
const opponentMemory = useOpponentMemory({
  storage: browserStorage,
  seasons: {
    ryuo: { season: () => ryuoSeason.value, save: (pending) => tournamentHosts.ryuo.save({ ...ryuoSeason.value, pending }) },
    meijin: { season: () => meijinSeason.value, save: (pending) => tournamentHosts.meijin.save({ ...meijinSeason.value, pending }) },
    today: { season: () => todayMatch.state.value?.run, save: (pending) => todayMatch.save({ ...todayMatch.state.value, run: { ...todayMatch.state.value.run, pending } }) },
  },
  game: memoryGameNow,
  friendly: () => (friendlyGame.value ? { pending: friendly.state.value.run?.pending, outcome: ryuoGame.value?.outcome } : null),
  color: () => playerColorKey.value,
  sfen: () => currentSfen.value,
  plies: () => moveHistory.length,
  formation: () => formationState.value,
  standard: () => matchInitialSfen.value === STANDARD_SFEN,
  rosterName: (id) => ryuoRoster.value?.players?.[id]?.name,
  // 局面を付けずに順番待ちへ渡す(相手が続けて指しても、読めるだけ残る)。
  say: (advice) => { if (coachLevel.value !== "off") coachAdviceScheduler.present(advice); },
});

/** 好敵手(docs/design/rival-design.md)。同じ3つの大会で何度も当たった棋士。通算成績も、ここから出す。 */
const rivals = useRivals({
  storage: browserStorage,
  roster: () => ryuoRoster.value,
  season: (event) => (event === "ryuo" ? ryuoSeason.value : event === "meijin" ? meijinSeason.value : todayMatch.state.value?.run),
  game: memoryGameNow,
  plies: () => moveHistory.length,
  rates: () => climax.rates(),
  memory: () => opponentMemory.memory.value,
});
/** 好敵手に申し込む1局(docs/design/rival-design.mdの9章)。非公式戦。入口と戻り先は、名鑑のその人のくわしい情報。 */
const friendly = useFriendly({
  storage: browserStorage,
  roster: () => ryuoRoster.value,
  official: rivals.record,
  isRival: (id) => isRival(rivals.state.value, id),
  settings: () => ({
    difficulty: tournamentEntryDifficulty.value, world: commitTournamentWorld(tournamentEntryDifficulty.value),
    hintLimit: learningHintLimit.value, undoLimit: learningUndoLimit.value,
    coachLevel: ryuoSeason.value?.settings?.coachLevel ?? meijinSeason.value?.settings?.coachLevel ?? "detailed",
  }),
  userLevel: () => ratingLevel(ratingState.value.rating),
  memory: () => opponentMemory.memory.value,
});
const friendlyGame = computed(() => matchKind.value === "tournament" && ryuoGame.value?.event === "friendly");
/** 名鑑の「対局を再開」。申し込んだ1局を中断しているとき。 */
const friendlySuspended = computed(() => (suspendedMoves.value.friendly === null ? null : { id: String(suspendedMatch.value?.ryuoOpponentId ?? ""), moves: suspendedMoves.value.friendly }));
function startFriendly({ id, form }: { id: string; form: string }) {
  confirmDiscardSuspended(() => {
    if (!friendly.prepare(id, form)) return;
    yakobiNoteOpen.value = false;
    startTournamentGameNow("friendly");
  });
}
/** 結果の窓の「もう一局」。同じ人と、同じ頼み方で(手番は入れ替わる)。 */
function replayFriendlyGame() {
  const { opponentId, form } = friendly.state.value.run;
  if (!friendly.prepare(opponentId, form)) return;
  leaveFinishedMatch({ toHome: true });
  startTournamentGameNow("friendly");
}
/** 名鑑を、その棋士のくわしい情報で開く。 */
function openRosterBook(id: string) {
  friendly.bookMember.value = id;
  openYakobiNoteAt("book");
}
/** 結果の窓の好敵手の行から、名鑑のその人へ(いま好敵手の相手だけ。指し直しのあいだは行かない)。 */
const rivalBookId = computed(() => {
  const id = ryuoGame.value && !ryuoGame.value.replay ? ryuoGame.value.opponentId : "";
  return props.showHome && isRival(rivals.state.value, id) ? id : "";
});
function openRivalBook() {
  const id = rivalBookId.value;
  leaveFinishedMatch({ toHome: true });
  openRosterBook(id);
}
/** 結果の窓の、相手とのあいだの行。小さい画面で結果のボタンを押し下げないよう、2行まで(好敵手を先に)。 */
const memoryResultLines = computed(() => [...rivals.resultLines.value, ...opponentMemory.resultLines.value].slice(0, 2));

/** 負けた相手に教わる感想戦(docs/design/opponent-memory-design.mdの7〜11章)。覚えている棋士と同じ3つの大会で、負けた1局だけ。 */
const lesson = useLessonPoint({
  resultOpen: () => resultDialogOpen.value,
  game() {
    const game = ryuoGame.value;
    const lost = game && !game.practice && Boolean(result.value?.winner) && result.value?.winner !== humanColor.value;
    const event = lost ? tournamentEventOf(game.event) : null;
    if (!game || (event !== "ryuo" && event !== "meijin" && event !== "today")) return null;
    return { event, opponentId: game.opponentId, label: gameLabel({ event, label: game.label }), opponent: ryuoOpponent.value, color: playerColorKey.value, moves: [...moveHistory], rates: climax.rates() };
  },
  compact: () => props.mobile || uiLayout.value !== "wide",
  sfenAt: (ply) => recordAndFormationsFromMoves(matchInitialSfen.value, moveHistory.slice(0, ply), hiraganaFormationMaster).nextRecord.position.sfen,
  async read(ply, played, { nodes, maxTimeMs }) {
    await initializeEngine();
    if (!engine || !engineReady.value) return null;
    const position = enginePositionAt(ply);
    engine.setPosition(played ? `${position}${position.includes(" moves ") ? "" : " moves"} ${played}` : position);
    engine.applyStrengthOptions({ multiPv: 1 });
    const { value: search, interrupted } = await assistSearchControl.run(() => engine!.go({ nodes, maxTimeMs }));
    const best = interrupted ? null : search.candidates.find(({ rank }) => rank === 1);
    return best ? { score: best.score as EngineEvaluation | undefined, pv: best.pv ?? [] } : null;
  },
  enqueue: (task) => { dedicatedCoachQueue = dedicatedCoachQueue.catch(() => undefined).then(task); },
  stop: () => { if (assistSearchControl.interrupt()) engine?.stop(); },
  learned(id, taught) {
    if (ryuoOpponent.value?.name === ryuoRoster.value?.players?.[id]?.name) opponentMemory.teach(id, taught);
  },
  board: () => pendingPlayed,
  play(practice) {
    openPregame();
    settingsBeforePractice = captureMatchSettings();
    void initializeEngine();
    matchKind.value = "learning";
    learningStartType.value = "standard";
    searchNodes.value = CPU_STRENGTH_PRESETS.find(({ level }) => level === practice.level)?.value ?? DEFAULT_STRENGTH_VALUE;
    lesson.practice.value = practice;
    startPositionMatch(practice.sfen, practice.color, LESSON_START_LABEL);
  },
});
const lessonBackLabel = computed(() => (lesson.practice.value?.event === "today" ? "ホームへ戻る" : lesson.practice.value?.event === "meijin" ? "名人戦へ戻る" : "竜王戦へ戻る"));

/** ペア将棋を始める(シートの「1局指す」「ペア杯に出る」)。中断した対局があれば、先に確かめる。 */
function startPair(kind: "single" | "cup", partner: string) {
  confirmDiscardSuspended(() => {
    pairMatch.begin(kind, partner);
    startTournamentGameNow("pair");
  });
}
/** 相棒の一覧(シートの札)。名鑑と同じ、出会った人だけが選べる。 */
const pairPartnerCards = computed(() => partnerCards(partnerState.value));
/** 相手の強さを選ぶ。ペア杯の途中なら、残りの相手の強さも変える(ほかの大会と同じ)。 */
function setPairDifficulty(difficulty: number) {
  pairMatch.setSettings({ difficulty });
  if (pairMatch.cup.value && !pairMatch.cup.value.done) changeTournamentWorld({ event: "pair", difficulty });
}
/** この対局の連携が、その相棒とのいちばん多い数を超えたか(記録に入れる前の数と比べる)。 */
const pairBestLinks = ref(false);
/** 結果の窓の「もう一度ペアで指す」。同じ相棒と、別の相手に。 */
function replayPair() {
  const partner = pairGame.value?.partner ?? DEFAULT_PARTNER;
  leaveFinishedMatch({ toHome: true });
  startPair("single", partner);
}
/** 大会の選択の「ペア将棋」。 */
function openPairFromSelect() {
  tournamentOpen.value = false;
  pairMatch.open();
}

/**
 * 中断した大会の対局が、いまの次の一局と同じ相手なら、その手数(大会の画面の次の一局の枠で「対局を再開」にする)。
 * ほかの対局を中断しているときはnull(「対局する」で、確認のうえ新しく始める)。
 */
const suspendedMoves = computed(() => Object.fromEntries(TOURNAMENT_EVENTS.map((event) => (
  [event, suspendedMovesOf(suspendedMatch.value, event, tournamentHosts[event].state())]))) as { [event in TournamentEvent]: number | null });
/** 大会の画面で「対局を再開」を押したとき。大会の画面を閉じて、中断した対局を続ける(VS画面は出さない)。 */
function resumeTournamentGame() {
  tournamentOpen.value = false;
  resumeSuspendedMatch();
}
/** 大会の画面で「対局開始」を押したとき。対局設定を通さずに、次の1局を始める。 */
function startTournamentGame(event: TournamentEvent) {
  confirmDiscardSuspended(() => startTournamentGameNow(event));
}
function startTournamentGameNow(event: TournamentEvent) {
  if (event === "today") todayMatch.close();
  if (event === "pair") pairMatch.close();
  if (event === "weekly") weeklyFestival.close();
  if (event === "gonin") gonin.close();
  const host = tournamentHosts[event];
  const part = EVENT_PARTS[event];
  const season = part.season(host.state());
  const pending = season?.pending;
  if (!pending || host.instead?.()) return;
  const label = pending.label ?? host.view()?.pending?.label ?? "";
  tournamentOpen.value = false;
  openPregame();
  matchKind.value = "tournament";
  homeOpen.value = false;
  void initializeEngine();
  coachLevel.value = ["off", "encourage", "detailed"].includes(season.settings.coachLevel) ? season.settings.coachLevel : "detailed";
  ryuoGame.value = { opponentId: pending.opponentId, label, event, practice: part.practice?.(pending) ?? false };
  tournamentLine.value = "";
  startRyuoMatch();
}

/** 終局を大会に記録する。千日手は、同じ相手と指し直す(公式戦でない対局は引き分けのまま)。 */
function recordTournamentOutcome(matchResult: MatchResult) {
  const game = ryuoGame.value;
  if (!game) return;
  const event = tournamentEventOf(game.event);
  const host = tournamentHosts[event];
  const part = EVENT_PARTS[event];
  const before = host.state();
  if (!part.season(before)?.pending) return;
  const outcome = !matchResult.winner ? "draw" : matchResult.winner === humanColor.value ? "win" : "loss";
  const result = part.record(before, outcome, {
    playerName: playerDisplayName(playerName.value),
    userLevel: ratingLevel(ratingState.value.rating),
    ply: teamNewsPly(),
    way: learningStartLabel.value === PRO_YEAR_CUT_LABEL ? "cut" : "full",
    // 1局の流れと、心に残る自分の手(棋士の1年の、番勝負のあとの夜と再び挑む前夜)。途中から指した局は、前の半分を指していないので渡さない。
    ...(learningStartLabel.value || outcome === "draw" ? {} : {
      flow: outcome === "loss" ? lossFlow(climax.rates()) : winFlow(climax.rates()),
      keyPiece: keyMovePiece(climax.facts(), highlights.snapshot()),
    }),
    today: localDay(),
    pair: pairMatch.tally.value,
  });
  if (result.replay) {
    host.save(result.state);
    ryuoGame.value = { ...game, replay: true };
    return;
  }
  const played = { before, next: result.state, outcome } as const;
  const pairBest = event === "pair" ? pairRecord(before, before.run.partner).bestLinks : 0;
  pairBestLinks.value = pairBest > 0 && pairMatch.tally.value.links > pairBest;
  finishMilestone = result.milestone ?? null;
  finishCrowned = Boolean(result.crowned);
  tournamentLine.value = result.line ?? "";
  host.prepare?.({ ...played, game });
  host.save(result.state);
  ryuoGame.value = { ...game, outcome: outcome === "draw" ? undefined : outcome, replay: false };
  host.recorded?.(played);
  for (const award of result.awards ?? []) seasonAwards.value = addAward(browserStorage(), award);
}
/** 大会の対局の終局画面の文。 */
const tournamentResult = computed(() => {
  const event = tournamentEventOf(ryuoGame.value?.event);
  const host = tournamentHosts[event];
  const part = EVENT_PARTS[event];
  return { back: part.back, ...part.ending(host.view(), host.state()) };
});

/**
 * 大会ごとの、期・挑戦の途中のいまの難易度の番号(途中で変える札に出す。docs/design/tournament-strength-spread-design.mdの11章)。
 * 終わった期・挑戦のない大会はnull(札を出さない)。
 */
const tournamentWorldDifficulty = computed<{ [event: string]: number | null }>(() => Object.fromEntries(
  TOURNAMENT_EVENTS.map((event) => [event, activeDifficulty(event, tournamentHosts[event].state())])));
/**
 * 期・挑戦の途中で難易度を変える(11章)。世界を決め直し(分身の期は「いつもの世界」を変えない)、
 * 次の対局から新しい強さで指す。ここまでの勝ち負けはそのまま。
 */
function changeTournamentWorld({ event: name, difficulty }: { event: string; difficulty: number }) {
  const event = tournamentEventOf(name);
  const host = tournamentHosts[event];
  const part = EVENT_PARTS[event];
  if (!part.holder(host.state())) return;
  const avatar = Boolean(host.avatar && part.season(host.state())?.spectator);
  const world = commitTournamentWorld(difficulty, { keep: !avatar });
  const next = part.retune(host.state(), { difficulty, world, userLevel: ratingLevel(ratingState.value.rating) });
  host.save(avatar && host.avatar ? host.avatar(next, avatarMember(difficulty, world)) : next);
}
function withdrawTournament(event: TournamentEvent) {
  if (!tournamentWithdraw.value.some((item) => item.id === event)) return;
  // 中断しているこの大会の対局は、続けられなくなるので消す。
  const suspended = suspendedMatch.value;
  if (suspended?.ryuoOpponentId && tournamentEventOf(suspended.event) === event) {
    suspendedMatch.value = null;
    discardPersistedMatch();
  }
  const host = tournamentHosts[event];
  host.save(EVENT_PARTS[event].withdraw(host.state()));
  host.withdrawn?.();
}


function beginMatch() {
  ownsKikiGlasses.value = hasKikiGlasses(loadTutorialProgress(browserStorage()));
  if (matchKind.value === "learning") {
    const start = learningStartPosition({
      startType: learningStartType.value,
      handicapId: learningHandicapId.value,
      handicapGiver: learningHandicapGiver.value,
      playerColor: selectedPlayerColor.value,
      formationSfen: learningFormationResult.value?.ok ? learningFormationResult.value.sfen : "",
      standardSfen: props.initialSfen,
    });
    matchInitialSfen.value = start.sfen;
    activePlayerColor.value = start.playerColor === "white" ? "white" : "black";
    learningStartLabel.value = start.label;
    if (start.sfen !== STANDARD_SFEN) {
      selectedStrategy.value = "";
      selectedCastle.value = "";
    }
  } else {
    matchInitialSfen.value = props.initialSfen;
    activePlayerColor.value = selectedPlayerColor.value;
    learningStartLabel.value = "";
  }
  matchStarted.value = true;
  pregameOpen.value = false;
  scheduleDeferredCoachPortraitPreload();
  restart();
  greetPartner(false);
  if (!ryuoGame.value) notePlay(matchKind.value === "learning" ? "learning" : "free");
}

// ホーム画面の装飾(星)の配置。left/topはパーセント、色は夜空の配色に合わせる。
const HOME_STARS = [
  { id: "s1", style: "left:9%;top:16%;width:12px;height:12px;color:#fffcf4;" },
  { id: "s2", style: "left:16%;top:38%;width:8px;height:8px;color:#f1a54c;" },
  { id: "s3", style: "left:24%;top:10%;width:6px;height:6px;color:#d7d1fd;" },
  { id: "s4", style: "left:38%;top:16%;width:8px;height:8px;color:#fffcf4;" },
  { id: "s5", style: "left:52%;top:12%;width:6px;height:6px;color:#f1a54c;" },
  { id: "s6", style: "left:63%;top:22%;width:12px;height:12px;color:#fffcf4;" },
  { id: "s7", style: "left:72%;top:8%;width:8px;height:8px;color:#d7d1fd;" },
  { id: "s8", style: "left:84%;top:30%;width:8px;height:8px;color:#f1a54c;" },
  { id: "s9", style: "left:90%;top:14%;width:14px;height:14px;color:#fffcf4;" },
  { id: "s10", style: "left:12%;top:70%;width:8px;height:8px;color:#f1a54c;" },
  { id: "s11", style: "left:70%;top:74%;width:10px;height:10px;color:#fffcf4;" },
  { id: "s12", style: "left:88%;top:66%;width:8px;height:8px;color:#d7d1fd;" },
];

function closeHome() {
  // 対局は常に対局準備から始める。openPregameが中断保存を破棄する。
  openPregame();
  homeOpen.value = false;
  void initializeEngine();
}

/**
 * やこびノートで自己申告した段級位を、レーティングに設定する。棋力カルテには、申告の前後3Lvを幅として入れる
 * (勝ち負けやテストがあれば、それと合わせて見立てる)。
 */
function declareGrade(grade: { label: string; level: number }) {
  ratingState.value = applyDeclaredGrade(ratingState.value, grade);
  saveRatingState(browserStorage(), ratingState.value);
  skillProfile.value = setProfileBand(skillProfile.value, [Math.max(1, grade.level - 3), grade.level + 3]);
  saveSkillProfile(browserStorage(), skillProfile.value);
  applySkillProfileToRating();
}

/** 棋力測定の前の対局設定。測定の対局を離れたら戻す。 */
let settingsBeforeMeasure: { [key: string]: unknown } | null = null;
/**
 * 練習(竜王戦の対策・苦手な戦型)で、CPUの戦法を一時的に変える前の対局設定。練習の対局を離れたら戻す
 * (あとの「対局する」が、練習の相手の戦法のまま始まらないように)。
 */
let settingsBeforePractice: { [key: string]: unknown } | null = null;

/** やこびノートの「対局する」。ノートを閉じて、通常対局の対局準備を開く。 */
function startMatchFromNote() {
  confirmDiscardSuspended(() => {
    yakobiNoteOpen.value = false;
    matchKind.value = "normal";
    closeHome();
    pregameReturn.value = { to: "note" };
  });
}
/**
 * やこびノート(とホームの紹介)から、棋力測定を始める。先に「どのくらい指せる？」の札で最初の相手を選んでもらい、
 * 選んだら対局準備を通さずに始める(平手・先手・作戦おまかせ・助言なし)。docs/design/skill-measure-design.mdの9章。
 */
function startMeasureMatch() {
  confirmDiscardSuspended(() => openMeasureStart(yakobiNoteOpen.value ? "note" : "home"));
}
/** 「どのくらい指せる？」の札を開く。fromは開いた元(やめたら、そこへ戻す)。 */
function openMeasureStart(from: MeasureOrigin | "home") {
  noteFeatureSeen("measure");
  measureStartFrom.value = from || "home";
}
/** 大会の難易度のシートの「棋力を測る」。大会の画面を閉じて札を出し、測ったら(やめたら)その大会の入口へ戻る。 */
function openMeasureFromTournament(from: "ryuo" | "meijin" | "shoreikai" | "kenshukai" | "team" | "pro-year") {
  tournamentOpen.value = false;
  openMeasureStart(from);
}
function cancelMeasureStart() {
  const from = measureStartFrom.value;
  measureStartFrom.value = "";
  returnToMeasureOrigin(from);
}
/**
 * 棋力測定の最初の相手を選ぶ札を開いているか。値は開いた元(やこびノート、はじめての案内の答え)。
 * 前は、はじめての案内からLv24(1級)、ノートからはレーティングに近いLvで、いきなり始めていた。
 */
const measureStartFrom = ref<"" | "home" | MeasureOrigin>("");
const measureStartOptions = computed(() => measureStartChoices({
  ratedLevel: ratingState.value.games > 0 ? recommendedLevel(ratingState.value.rating) : null,
}));
/**
 * 札を選んだら、棋力テストを始める(docs/design/skill-assessment-design.mdの4章)。札の目安の幅は棋力カルテにも残す
 * (自己申告として、勝ち負けやテストと合わせて見立てる)。「いつもの強さから」は幅を持たず、今の見立てから始める。
 */
function chooseMeasureStart(choice: { level: number; band: readonly number[] | null }) {
  const from = measureStartFrom.value;
  measureStartFrom.value = "";
  if (choice.band) {
    skillProfile.value = setProfileBand(skillProfile.value, [choice.band[0], choice.band[1]]);
    saveSkillProfile(browserStorage(), skillProfile.value);
  }
  openSkillTest(choice.band, from === "home" ? "" : from);
}

/** 棋力テストを開いているか、最初の目安(札の幅か今の見立て)と、札の幅(送る答えに添える)。 */
const skillTestOpen = ref(false);
const skillTestPrior = ref<{ band?: number[] | null; level?: number; spread?: number } | null>(null);
const skillTestBand = ref<number[] | null>(null);
type SkillTestFinish = {
  result: ReturnType<typeof testResult>;
  answers: { id: string; type: string; correct: boolean; skipped: boolean; ms: number }[];
  tesuji?: { name: string; correct: boolean }[];
};
/** 棋力テストの結果の札(テストの結果と、それを合わせた棋力カルテの見立てと、出てきた手筋)。 */
const skillTestReport = ref<{ result: SkillTestFinish["result"]; estimate: ReturnType<typeof estimateProfile>; tesuji: { name: string; correct: boolean }[] } | null>(null);
/** 答えを名前なしで送るかの同意と、送ってよい場所か(公式の公開先で、展示用でない。docs/design/skill-assessment-design.mdの7章)。 */
const skillDataConsent = ref(loadSkillDataConsent(browserStorage()));
const skillDataAllowed = computed(() => canSendSkillData({ hostname: typeof location === "undefined" ? "" : location.hostname, exhibit: props.exhibit }));
function decideSkillDataConsent(value: "yes" | "no") {
  skillDataConsent.value = value;
  saveSkillDataConsent(browserStorage(), value);
}
/**
 * 遊んでいる人の数(docs/design/play-stats-design.md)。1台の端末が1日に、開いたことと遊んだモードを1回ずつ名前なしで送る。
 * 公式の公開先だけで送り、やこびノートの設定で止められる。
 */
const playStatsOptOut = ref(loadPlayStatsOptOut(browserStorage()));
const playStatsAllowed = computed(() => canSendPlayStats({
  hostname: typeof location === "undefined" ? "" : location.hostname,
  webdriver: typeof navigator !== "undefined" && navigator.webdriver === true,
}));
function decidePlayStatsOptOut(optOut: boolean) {
  playStatsOptOut.value = optOut;
  savePlayStatsOptOut(browserStorage(), optOut);
}
function notePlay(kind: string) {
  if (!playStatsAllowed.value || playStatsOptOut.value || typeof window === "undefined") return;
  void recordPlayStat({ kind, storage: browserStorage(), width: window.innerWidth, height: window.innerHeight });
}
const PLAY_SCREENS: [string, () => boolean][] = [
  ["tutorial", () => tutorialOpen.value], ["problems", () => problemSetOpen.value], ["dex", () => dexOpen.value || referenceDexKind.value !== ""],
  ["note", () => yakobiNoteOpen.value], ["story", () => storyOpen.value], ["disciple", () => discipleOpen.value],
  ["research", () => researchOpen.value], ["brain", () => brainTrainingOpen.value],
];
for (const [kind, open] of PLAY_SCREENS) watch(open, (value) => { if (value) notePlay(kind); });
// 大会の対局は、相手が決まって盤が出たときに大会の種類で数える。
watch(() => (ryuoGame.value ? `${ryuoGame.value.event ?? "ryuo"}:${ryuoGame.value.opponentId}` : ""), (key) => {
  // 好敵手に申し込んだ1局は、大会ではないので自由対局に数える(種類は増やさない)。
  if (key) notePlay(key.startsWith("friendly:") ? "free" : key.split(":")[0]);
});
/** 同意があり、送ってよい場所なら、1件を送る(失敗しても遊びは止めない)。 */
function sendSkillPayload(build: (anon: string) => object) {
  if (!skillDataAllowed.value || skillDataConsent.value !== "yes") return;
  const anon = skillDataAnonId(browserStorage());
  if (anon) void sendSkillData({ payload: build(anon) });
}
function openSkillTest(band: readonly number[] | null, from: MeasureOrigin = yakobiNoteOpen.value ? "note" : "") {
  noteFeatureSeen("measure");
  skillTestBand.value = band ? [band[0], band[1]] : null;
  const estimate = skillProfileEstimate.value;
  skillTestPrior.value = band ? { band: [band[0], band[1]] } : estimate.enough ? { level: estimate.level, spread: estimate.spread } : null;
  skillTestFrom.value = from;
  yakobiNoteOpen.value = false;
  skillTestReport.value = null;
  skillTestOpen.value = true;
}
function finishSkillTest({ result, answers, tesuji = [] }: SkillTestFinish) {
  skillTestOpen.value = false;
  skillProfile.value = recordSkillTest(skillProfile.value, { level: result.level, spread: result.spread, abilities: result.abilities });
  saveSkillProfile(browserStorage(), skillProfile.value);
  const estimate = applySkillProfileToRating({ mark: "test" }) ?? skillProfileEstimate.value;
  sendSkillPayload((anon) => testPayload({ anon, app: "web", answers, result, band: skillTestBand.value }));
  skillTestReport.value = { result, estimate, tesuji };
}
const presetGrade = (level: number) => gradeName(CPU_STRENGTH_PRESETS.find((preset) => preset.level === Math.min(50, Math.max(1, Math.round(level))))?.label ?? "");
const skillTestReportGrade = computed(() => (skillTestReport.value ? presetGrade(skillTestReport.value.estimate.level) : ""));
const skillTestReportLevel = computed(() => (skillTestReport.value ? Math.min(47, Math.max(1, Math.round(skillTestReport.value.estimate.level))) : 1));
/** 見立ての材料の1行(テストの回数・勝ち負けの局数・対局の中身の局数)。 */
const skillTestReportSources = computed(() => {
  const sources = skillTestReport.value?.estimate.sources;
  if (!sources) return "";
  const parts = [`テスト${sources.tests}回`];
  if (sources.results) parts.push(`対局${sources.results}局の勝ち負け`);
  if (sources.content) parts.push(`${sources.content}局の中身`);
  return `${parts.join("・")}から見立てたよ`;
});
const skillTestReportAbilities = computed(() => ABILITIES.map(({ id, label }) => {
  const report = skillTestReport.value;
  const ability = report?.result.abilities[id];
  // 力ごとの強さはテストの総合との差なので、札に出す総合(棋力カルテの見立て)に合わせて並べる。
  const level = report && ability?.level != null ? Math.min(50, Math.max(0, ability.level - report.result.level + report.estimate.level)) : null;
  return { id, label, grade: level === null ? "—" : `${presetGrade(level)}くらい`, percent: level === null ? 0 : Math.round(Math.min(100, Math.max(4, (level / 47) * 100))) };
}));
/** いちばん良かった力をほめ、伸びしろの力を1つだけ添える。 */
const skillTestReportPraise = computed(() => {
  const result = skillTestReport.value?.result;
  if (!result?.best) return "";
  const label = (id: string | null) => ABILITIES.find((ability) => ability.id === id)?.label ?? "";
  return `${label(result.best)}がいちばん強いね！${result.weakest ? `${label(result.weakest)}を伸ばすと、もっと勝てるよ。` : ""}`;
});
function enterTournamentFromSkillTest() {
  skillTestReport.value = null;
  skillTestFrom.value = "";
  tournamentStartAt.value = "ryuo";
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
}
/** 1局指して確かめる。見立てたLvの相手と、今までの測定の対局で指す(結果は棋力カルテに入る)。 */
function confirmSkillByGame() {
  const level = skillTestReportLevel.value;
  skillTestReport.value = null;
  skillTestFrom.value = "";
  confirmDiscardSuspended(() => startMeasureMatchNow({ level }));
}
/**
 * 測定の対局を始める。続けて測るとき(continueMeasure)は、相手のLvと、前の対局から持ち越した手を渡す。
 * @param options.level 相手のLv(省くとレーティングに近いLv)
 * @param options.carry 持ち越した手と対局の数
 */
function startMeasureMatchNow(options: {
  level?: number;
  carry?: { moves: { loss: number; standing: number }[]; games: number; results: MeasureResult[] };
  /** はじめての案内の答え(少し指せる・よく指している)。続けて測るときは、前の対局のものを引き継ぐ。 */
  welcome?: "some" | "player";
  /** 測る前の目安。続けて測るときは、前の対局のものを引き継ぐ。省くと、ここまでの対局の勝ち負けだけ。 */
  prior?: MeasurePrior;
} = {}) {
  yakobiNoteOpen.value = false;
  openPregame();
  measureWelcome.value = options.welcome ?? (options.carry ? measureWelcome.value : "");
  measureCarry.value = options.carry ?? null;
  measurePriorState.value = options.prior
    ?? (options.carry ? measurePriorState.value : null)
    ?? measurePrior({ history: ratingState.value.history });
  settingsBeforeMeasure = captureMatchSettings();
  matchKind.value = "normal";
  searchNodes.value = (options.level === undefined
    ? recommendedStrengthPreset.value
    : CPU_STRENGTH_PRESETS.find((preset) => preset.level === options.level) ?? recommendedStrengthPreset.value).value;
  selectedPlayerColor.value = "black";
  selectedStrategy.value = "";
  selectedCastle.value = "";
  cpuStrategy.value = "random";
  cpuStrategyDetailsOpen.value = false;
  cpuFirstMove.value = "random";
  cpuBishopPreference.value = "";
  cpuRookPreference.value = "";
  cpuTempoPreference.value = "";
  coachLevel.value = "off";
  measureMode.value = true;
  homeOpen.value = false;
  void initializeEngine();
  beginMatch();
  showStageCard("measure");
}

/**
 * ホームの「つぎはこれ：対局する」。対局準備を開かず、おすすめの強さ・平手で、先後は振り駒で決めてすぐ始める。
 * ほかの設定(助言・作戦など)は、前に対局準備で選んだものを使う。設定を選びたいときは「自由対局」のタイルから。
 */
function startQuickMatch(options: { level?: number; handicapId?: string; attackGuide?: boolean } = {}) {
  confirmDiscardSuspended(() => {
    yakobiNoteOpen.value = false;
    openPregame();
    const level = options.level ?? playPlan.value.level;
    searchNodes.value = (CPU_STRENGTH_PRESETS.find((preset) => preset.level === level) ?? playPreset.value).value;
    homeOpen.value = false;
    void initializeEngine();
    if (options.handicapId) {
      // 香落ち(CPUが上手)の学習対局。上手が先に指すので、振り駒はしない。
      matchKind.value = "learning";
      learningStartType.value = "handicap";
      learningHandicapId.value = options.handicapId;
      learningHandicapGiver.value = "cpu";
      beginMatch();
      return;
    }
    // 弱点の練習「駒の利きを見ながら対局」は、平手の学習対局で、駒の利きを付けて始める。
    matchKind.value = options.attackGuide ? "learning" : "normal";
    if (options.attackGuide) {
      learningStartType.value = "standard";
      attackGuideEnabled.value = true;
    }
    const toss = throwFurigoma();
    selectedPlayerColor.value = toss.playerColor;
    beginMatch();
    showFurigoma(toss);
  });
}

/** 「敗着の前から指し直す」で始めた対局の開始局面の名前。終局画面の「もう一局」で同じ局面から始め直す目印にもする。 */
const RETRY_START_LABEL = "敗着の前から";
/** 終盤戦の開始局面の名前。終局画面の「もう一局」で、別の名局の終盤を選ぶ目印にもする。 */
const ENDGAME_START_LABEL = "終盤戦";
/** 名場面の札から指した対局の開始局面の名前。「もう一局」で同じ場面から始め直す目印にもする(docs/design/highlight-card-design.mdの4-3)。 */
const HIGHLIGHT_START_LABEL = "名場面から";
/** 感想戦で相手に教わった局面からの対局の、開始局面の名前(docs/design/opponent-memory-design.mdの10章)。 */
const LESSON_START_LABEL = "感想戦から";
/** 途中の局面から何度でも指せる練習か。大会の1局は、札が同じ「終盤戦」でも(今週のお祭りの終盤戦の週)練習にしない。 */
const practiceStart = () => matchKind.value !== "tournament" && [RETRY_START_LABEL, ENDGAME_START_LABEL, HIGHLIGHT_START_LABEL, LESSON_START_LABEL].includes(learningStartLabel.value);

/**
 * タイトル画面の「終盤戦」。名局の終盤の局面から、おすすめの強さのCPUとすぐ1局指す(core/match/endgame-start.mjs)。
 * 代表局の棋譜は重いので、押したときに読み込む。平手の初期局面ではないので、レーティングの対象にはならない。
 */
function startEndgameMatch() {
  noteFeatureSeen("endgame");
  confirmDiscardSuspended(() => { void startEndgameNow(); });
}
async function startEndgameNow({ excludeSfen = "", ownOnly = false } = {}) {
  // 読み込みや局面選びで失敗しても、黙って何もしないことはしない(押しても始まらない不具合。docs/design/chunk-reload-design.md)。
  let start;
  let endgameIntro: (start: { title: string; playerColor: "black" | "white"; winner: "black" | "white" }) => string;
  try {
    const endgame = await import("../../core/match/endgame-start.mjs");
    endgameIntro = endgame.endgameIntro;
    // 名局に、最近の自分の対局(終局まで指したもの)も加えて選ぶ。弱点の練習(ownOnly)では、自分の対局から選ぶ(選べなければ名局も)。
    // 自分の対局は1局ずつ読み、読めない対局があっても飛ばす。
    const ownSources = loadRecentGames(browserStorage()).flatMap((game) => {
      try {
        const source = endgame.sourceFromRecentGame(game);
        return source ? [source] : [];
      } catch {
        return [];
      }
    });
    start = (ownOnly ? endgame.pickEndgameStart(ownSources, { excludeSfen }) : null)
      ?? endgame.pickEndgameStart([...endgame.endgameSources(), ...ownSources], { excludeSfen })
      ?? endgame.pickEndgameStart(endgame.endgameSources());
  } catch (error) {
    onLazyLoadError(error);
    return;
  }
  if (!start) {
    showLoadNotice(ENDGAME_NONE_TEXT);
    return;
  }
  yakobiNoteOpen.value = false;
  stopGuidedReview();
  openPregame();
  matchKind.value = "normal";
  searchNodes.value = playPreset.value.value;
  homeOpen.value = false;
  void initializeEngine();
  startPositionMatch(start.sfen, start.playerColor, ENDGAME_START_LABEL);
  // 持つ側と実戦の勝ち負けは、助言の設定によらず伝える(どちらを持ったか分からないと遊べないため)。
  guideText.value = endgameIntro(start);
}

/** 名場面の札の場面から、その対局と同じ強さの相手と指す(終盤戦と同じ流れ。レーティングには数えない)。 */
function startHighlightMatch(scene: { sfen: string; color: "black" | "white"; level: number | null; title: string }) {
  confirmDiscardSuspended(() => {
    yakobiNoteOpen.value = false;
    stopGuidedReview();
    openPregame();
    matchKind.value = "normal";
    searchNodes.value = CPU_STRENGTH_PRESETS.find(({ level }) => level === scene.level)?.value ?? playPreset.value.value;
    homeOpen.value = false;
    void initializeEngine();
    startPositionMatch(scene.sfen, scene.color, HIGHLIGHT_START_LABEL);
    guideText.value = coachLevel.value === "off" ? "" : `「${scene.title}」の場面だよ！ 同じ手でも別の手でも自由に試そう！`;
  });
}

/**
 * 局面から始める対局。対局の種類と設定は変えず、開始局面だけを差し替える。
 * 平手の初期局面ではないので、レーティングの対象にはならない(recordRatedGame)。
 */
function startPositionMatch(sfen: string, playerColor: "black" | "white", label: string) {
  matchInitialSfen.value = sfen;
  activePlayerColor.value = playerColor;
  learningStartLabel.value = label;
  selectedStrategy.value = "";
  selectedCastle.value = "";
  matchStarted.value = true;
  pregameOpen.value = false;
  scheduleDeferredCoachPortraitPreload();
  restart();
}

/**
 * 終局画面の「もう一局」。対局準備を通さず、直前と同じ設定ですぐ次の対局を始める。
 * - 平手の通常対局では先後を入れ替える。
 * - levelを渡すとCPUの強さを、handicapIdを渡すと学習対局の駒落ち(CPUが上手)に変えて始める。
 * - 「敗着の前から」と名場面の札からの対局は、同じ局面から始め直す。
 */
function rematch(options: { level?: number; handicapId?: string; even?: boolean } = {}) {
  if (learningStartLabel.value === ENDGAME_START_LABEL && !options.handicapId) {
    void startEndgameNow({ excludeSfen: matchInitialSfen.value });
    return;
  }
  const retryLabel = learningStartLabel.value;
  const retrySfen = [RETRY_START_LABEL, HIGHLIGHT_START_LABEL].includes(retryLabel) ? matchInitialSfen.value : "";
  const previousColor = activePlayerColor.value;
  const alternate = matchKind.value === "normal" && !retrySfen && !options.handicapId;
  stopGuidedReview();
  openPregame();
  if (options.level !== undefined) {
    const preset = CPU_STRENGTH_PRESETS.find(({ level }) => level === options.level);
    if (preset) searchNodes.value = preset.value;
  }
  if (options.handicapId) {
    matchKind.value = "learning";
    learningStartType.value = "handicap";
    learningHandicapId.value = options.handicapId;
    learningHandicapGiver.value = "cpu";
  } else if (options.even) {
    // 香落ちで勝ったあとの「平手で挑む」。通常対局に戻し、先後は振り駒。
    matchKind.value = "normal";
    const toss = throwFurigoma();
    selectedPlayerColor.value = toss.playerColor;
    void initializeEngine();
    beginMatch();
    showFurigoma(toss);
    return;
  } else if (alternate) {
    selectedPlayerColor.value = previousColor === "black" ? "white" : "black";
  }
  void initializeEngine();
  if (retrySfen) startPositionMatch(retrySfen, previousColor, retryLabel);
  else beginMatch();
}

/** 振り返りの「敗着の前から指し直す」。本筋のply手目までの局面から、同じ相手・同じ手番で指し直す。 */
function retryFromPly(ply: number) {
  const moves = reviewNavigation.value.mainLine.slice(0, Math.max(0, ply));
  const { nextRecord } = recordAndFormationsFromMoves(matchInitialSfen.value, moves, hiraganaFormationMaster);
  const sfen = nextRecord.position.sfen;
  const playerColor = activePlayerColor.value;
  stopGuidedReview();
  openPregame();
  void initializeEngine();
  startPositionMatch(sfen, playerColor, RETRY_START_LABEL);
}

function openMatchSetup(kind: MatchKind) {
  confirmDiscardSuspended(() => {
    matchKind.value = kind;
    if (props.engineNodes === undefined && !strengthPicked) searchNodes.value = playPreset.value.value;
    closeHome();
  });
}

/** タイトル画面の「大会」。大会の画面を開く。 */
/** 大会の画面を、竜王戦か名人戦の入口で開く(期の途中なら、その期の画面)。 */
function openTournamentAt(startAt: "ryuo" | "meijin" | "meijin-season" | "shoreikai" | "kenshukai" | "team" | "pro-year") {
  tournamentStartAt.value = startAt;
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
  if (ryuoSeason.value?.analysisQueue?.length) void ryuoStats.processQueue();
}
function openTournamentScreen() {
  // スマホの縦向きでは、大会の選択はホームのあそぶのタブ(docs/design/home-roadmap-design.mdの9-7)。
  if (homeStage.value) {
    homeTab.value = "play";
    if (ryuoSeason.value?.analysisQueue?.length) void ryuoStats.processQueue();
    return;
  }
  tournamentStartAt.value = "select";
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
  // 前に終えた対局の解析が残っていれば、続きを解析する。
  if (ryuoSeason.value?.analysisQueue?.length) void ryuoStats.processQueue();
}

/** 教室のレッスンから、関連する図鑑の項目を開く。 */
/** 将棋教室の巻を終えたときの称号。称号の保存は対局画面が持つので、教室からは知らせだけ受け取る(同じ称号は上書き)。 */
function grantTutorialTitle(title: { id: string; label: string; detail?: string; rank?: number }) {
  profileState.value = grantTitle(profileState.value, title);
  saveProfile(browserStorage(), profileState.value);
}

function openDexFromTutorial({ kind, id }: { kind: string; id?: string }) {
  if (kind === "opening") {
    openingDexInitialId.value = id ?? "";
    dexOpen.value = true;
    return;
  }
  if (kind === "piece" || kind === "tesuji" || kind === "world" || kind === "glossary" || kind === "kifu") {
    referenceDexInitialId.value = id ?? "";
    referenceDexKind.value = kind;
  }
}

/** 教室の固定条件で上書きする対局設定。 */
function tutorialOverriddenSettings(): { [key: string]: Ref<any> } {
  return {
    matchKind, searchNodes, coachLevel, selectedPlayerColor, selectedStrategy, selectedCastle,
    learningStartType, learningHandicapId, learningHandicapGiver,
    learningPlayerStrategy, learningPlayerCastle, learningOpponentStrategy, learningOpponentCastle,
    learningHintLimit, learningUndoLimit, attackGuideEnabled,
    cpuStrategy, cpuDetailedStrategy, cpuDetailedCastle, cpuFirstMove,
    cpuBishopPreference, cpuRookPreference, cpuTempoPreference, cpuStrategyDetailsOpen,
  };
}

/** 上書き前の設定を控える。リロードしても戻せるよう、中断保存にも入れる。 */
let settingsBeforeTutorial: { [key: string]: unknown } | null = null;
function captureMatchSettings() {
  return Object.fromEntries(Object.entries(tutorialOverriddenSettings()).map(([key, entry]) => [key, entry.value]));
}
function restoreMatchSettings(saved: { [key: string]: unknown }) {
  for (const [key, entry] of Object.entries(tutorialOverriddenSettings())) {
    // 保存値は型が同じときだけ戻す。
    if (key in saved && typeof saved[key] === typeof entry.value) entry.value = saved[key];
  }
}

/** 教室の「対局をはじめる」から、レッスンで決めた条件のまま対局準備を通さずに始める。 */
function startMatchFromTutorial(request: Parameters<typeof startMatchFromTutorialNow>[0]) {
  confirmDiscardSuspended(() => startMatchFromTutorialNow(request));
}

function startMatchFromTutorialNow({ lessonId, preset }: {
  lessonId: string;
  preset: {
    startType: LearningStartType;
    handicapId?: string;
    playerStrategy?: string;
    playerCastle?: string;
    opponentStrategy?: string;
    opponentCastle?: string;
    playerColor: "black" | "white";
    cpuLevel: number;
    hintLimit: number;
    undoLimit: number;
    attackGuide: boolean;
    coachLevel: "off" | "encourage" | "detailed";
  };
}) {
  // 前の対局を片付けてから、教室の条件で上書きする。
  openPregame();
  settingsBeforeTutorial = captureMatchSettings();
  matchKind.value = "learning";
  learningStartType.value = preset.startType;
  if (preset.handicapId) learningHandicapId.value = preset.handicapId;
  learningHandicapGiver.value = "cpu";
  learningPlayerStrategy.value = preset.playerStrategy ?? "";
  learningPlayerCastle.value = preset.playerCastle ?? "";
  learningOpponentStrategy.value = preset.opponentStrategy ?? "";
  learningOpponentCastle.value = preset.opponentCastle ?? "";
  learningHintLimit.value = normalizeAssistLimit(preset.hintLimit);
  learningUndoLimit.value = normalizeAssistLimit(preset.undoLimit);
  attackGuideEnabled.value = preset.attackGuide;
  coachLevel.value = preset.coachLevel;
  searchNodes.value = CPU_STRENGTH_PRESETS.find(({ level }) => level === preset.cpuLevel)?.value
    ?? CPU_STRENGTH_PRESETS[0].value;
  selectedPlayerColor.value = preset.playerColor;
  selectedStrategy.value = "";
  selectedCastle.value = "";
  cpuStrategy.value = "random";
  cpuStrategyDetailsOpen.value = false;
  cpuFirstMove.value = "random";
  cpuBishopPreference.value = "";
  cpuRookPreference.value = "";
  cpuTempoPreference.value = "";
  tutorialMatch.value = { lessonId, playerColor: preset.playerColor, report: null };
  tutorialReport.value = null;
  tutorialOpen.value = false;
  homeOpen.value = false;
  void initializeEngine();
  beginMatch();
}

/** 教室の対局を終え、やこび姫の一言と★の結果画面へ戻る。 */
function returnToTutorial() {
  const report = tutorialMatch.value?.report ?? null;
  openPregame();
  tutorialReport.value = report;
  homeOpen.value = true;
  tutorialOpen.value = true;
}

function tutorialMatchReport(matchResult: MatchResult, lessonId: string, playerColor: "black" | "white"): TutorialMatchReport {
  const used = (allowance: number, remaining: number) => (Number.isFinite(allowance) ? Math.max(0, allowance - remaining) : 0);
  return {
    lessonId,
    outcome: tutorialMatchOutcome(matchResult, playerColor),
    reason: matchResult.reason,
    assistsUsed: used(matchHintAllowance(), hintsRemaining.value) + used(matchUndoAllowance(), undosRemaining.value),
  };
}

/** 対局を保存してホームへ戻る。盤の状態は消し、再開は保存した対局から復元する。 */
function suspendMatch() {
  suspendConfirmOpen.value = false;
  if (!props.showHome || !active.value || reviewMode.value || !matchStarted.value) return;
  matchGeneration += 1;
  if (cpuTimer) clearTimeout(cpuTimer);
  cpuTimer = undefined;
  if (cpuSearchRunning) engine?.stop();
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  suspendedMatch.value = { moves: moveHistory.length, ryuoOpponentId: ryuoGame.value?.opponentId ?? null, event: ryuoGame.value?.event ?? "ryuo" };
  persistMatchState();
  active.value = false;
  thinking.value = false;
  matchStarted.value = false;
  settingsOpen.value = false;
  resignConfirmOpen.value = false;
  openHome();
}

/** 中断した対局を、保存した状態から続ける。 */
function resumeSuspendedMatch() {
  if (!suspendedMatch.value) return;
  suspendedMatch.value = null;
  if (!restorePersistedMatch({ resume: true })) {
    errorMessage.value = "中断した対局を読み込めませんでした。";
    return;
  }
  // 保存した状態から、中断の印を外す。
  persistMatchState();
  void initializeEngine();
  // エンジンが準備済みなら、初期化を待たずにCPUの手番などを再開する。
  if (engineReady.value) {
    scheduleCpuMove();
    scheduleOpeningGuideSafety();
    schedulePlayerIdleAdvice();
  }
}

/** 中断した対局があるときは、新しく始める前に確認する。 */
function confirmDiscardSuspended(proceed: () => void) {
  if (!suspendedMatch.value) {
    proceed();
    return;
  }
  discardSuspendedPending.value = proceed;
}
function acceptDiscardSuspended() {
  const proceed = discardSuspendedPending.value;
  discardSuspendedPending.value = null;
  suspendedMatch.value = null;
  proceed?.();
}

function openHome() {
  measureMode.value = false;
  homeOpen.value = true;
  todayMatch.sync();
  weeklyFestival.sync();
}

// ===== 開発者に意見を送る(docs/design/feedback-design.md) =====
const feedbackAllowed = computed(() => canSendFeedback({ hostname: typeof location === "undefined" ? "" : location.hostname }));
const feedbackOpen = ref(false);
const feedbackView = ref<{ goBack: () => boolean } | null>(null);
const feedbackPlace = ref<"note" | "match">("note");
const feedbackSfen = ref("");
const feedbackPly = ref(0);
function openFeedback(place: "note" | "match") {
  feedbackPlace.value = place;
  const inMatch = place === "match" && matchStarted.value;
  feedbackSfen.value = inMatch ? currentSfen.value : "";
  feedbackPly.value = inMatch ? record.value.current.ply : 0;
  if (place === "match") closeSettings();
  feedbackOpen.value = true;
}
function closeFeedback() {
  feedbackOpen.value = false;
}

// ===== 引き継ぎ(別の端末へ記録を運ぶ。docs/design/save-transfer-design.md) =====
const saveTransferOpen = ref(false);
const saveTransferView = ref<{ goBack: () => boolean } | null>(null);
/** 引き継ぎコードを使えるか(公式の公開先だけ)。ほかではファイルで運ぶ。 */
const saveCloudUsable = typeof window !== "undefined" && canUseSaveCloud({
  hostname: window.location.hostname,
  // 暗号はWeb Crypto(httpsのページだけ)で作る。使えない環境ではファイルで運ぶ。
  secure: window.isSecureContext && Boolean(globalThis.crypto?.subtle),
});
/** シートを開く段(ふつうはメニュー。同期でどちらを使うか聞くときは cloud-choice)。 */
const saveTransferStep = ref<"menu" | "cloud-choice">("menu");
function openSaveTransfer() {
  saveTransferStep.value = cloudSync.status.value === "choose" && cloudSync.choice.value ? "cloud-choice" : "menu";
  saveTransferOpen.value = true;
}
function closeSaveTransfer() {
  saveTransferOpen.value = false;
}
/** どちらの記録を使うか聞く(docs/design/cloud-sync-design.mdの6章)。ホームならすぐ開き、対局中などはホームへ戻ったときに開く。 */
let cloudChoicePending = false;
function canApplyCloudSave() {
  return homeOpen.value && !nameDialogOpen.value && !tournamentOpen.value && !tutorialOpen.value
    && !problemSetOpen.value && !brainTrainingOpen.value && !storyOpen.value && !discipleOpen.value
    && !yakobiNoteOpen.value && !dexOpen.value && !referenceDexKind.value && !exhibitResetOpen.value;
}
function openCloudChoice() {
  if (canApplyCloudSave() && !saveTransferOpen.value) openSaveTransfer();
  else cloudChoicePending = true;
}

// ===== データリセット(展示モードの「最初から」と、種類を選んで消す。docs/design/data-reset-design.md) =====
const exhibitResetOpen = ref(false);
const exhibitResetCancel = ref<HTMLButtonElement | null>(null);
const resetConfirmCancel = ref<HTMLButtonElement | null>(null);
watch(canApplyCloudSave, (open) => {
  if (open && cloudChoicePending && cloudSync.status.value === "choose") {
    cloudChoicePending = false;
    openSaveTransfer();
  }
});
/** 選んだ消す種類(確認の窓を出しているあいだ)。空なら種類を選ぶ札。 */
const resetChoice = ref("");
/** 「大会の進み具合」を押したときの、大会ごとの選ぶ札(6章)。 */
const resetTournamentList = ref(false);
const resetTournamentBack = ref<HTMLButtonElement | null>(null);
const resetChoiceGroup = computed(() => (resetChoice.value ? resetGroup(resetChoice.value) : null));
/** 引き継ぎのシートから開いたデータリセット。やめたらシートへ戻る(来た場所へ戻る。docs/design/return-path-design.md)。 */
let resetFromTransfer = false;
function openResetFromTransfer() {
  saveTransferOpen.value = false;
  resetFromTransfer = true;
  openExhibitReset();
}
function closeExhibitReset() {
  exhibitResetOpen.value = false;
  if (resetFromTransfer) {
    resetFromTransfer = false;
    if (homeOpen.value) openSaveTransfer();
  }
}
function openExhibitReset() {
  resetChoice.value = "";
  resetTournamentList.value = false;
  exhibitResetOpen.value = true;
  void nextTick(() => exhibitResetCancel.value?.focus());
}
function chooseDataReset(id: string, confirmNow = false) {
  // 大会の進み具合は、まず大会ごとの札を出す(大会すべては札の中から選ぶ)。
  if (id === "tournament" && !confirmNow) {
    resetTournamentList.value = true;
    void nextTick(() => resetTournamentBack.value?.focus());
    return;
  }
  resetChoice.value = id;
  // 取り消せない操作なので、確認の窓の最初のフォーカスは「戻る」(UI_Nintendo_Implementation.mdの3-1)。
  void nextTick(() => resetConfirmCancel.value?.focus());
}
/**
 * 記録を消して、ページを読み直す(画面の状態も、来場者が来る前に戻す)。
 * 確認は閉じないまま読み直す。閉じると、戻る操作の見張りを外すhistory.back()が走り、読み直しが取り消される。
 */
function acceptExhibitReset() {
  const id = resetChoice.value || "all";
  resetData(browserStorage(), id);
  if (id === "all") {
    try {
      clearExhibitRecords(typeof sessionStorage === "undefined" ? null : sessionStorage);
    } catch {
      // セッションの保存が使えなくても、読み直す。
    }
  }
  window.location.reload();
}

/** 教室で終えた(クリアかスキップした)レッスンの数。タイトル画面を開くたび、教室を閉じるたびに読み直す。 */
const homeLessonsDone = ref(0);
/** 強くなる道(core/home/home-roadmap.mjs)を決める記録。タイトル画面を開くたびに読み直す。 */
const homeTutorialProgress = ref(loadTutorialProgress(browserStorage()));
const homeProblemsSolved = ref(Object.keys(loadProblemProgress(browserStorage()).solved).length);
/** あと少しのご褒美(docs/design/home-next-adaptive-design.mdの15章): 勝ったことのあるLvと、次の着せ替えまでの印の残り。 */
const homeReward = ref<{ wonLevels: number[]; themeRemaining: number | null }>({ wonLevels: [], themeRemaining: null });
/** 開いたことのある遊び(まだ見ていない遊びの紹介に使う)。 */
const seenFeatures = ref<string[]>(loadSeenFeatures(browserStorage()));
function noteFeatureSeen(id: string) {
  if (markFeatureSeen(browserStorage(), id)) seenFeatures.value = loadSeenFeatures(browserStorage());
}
const homeWelcomeChoice = ref("");
/** 続けて遊んだ日(core/progress/play-streak.mjs)。タイトル画面の記録の帯とやこび姫の一言に使う。 */
const homeStreak = ref(currentStreak(loadPlayStreak(browserStorage())));
function refreshHomeProgress() {
  homeTutorialProgress.value = loadTutorialProgress(browserStorage());
  homeLessonsDone.value = Object.keys(homeTutorialProgress.value.lessons).length;
  // 教室でコツのタブを開いたか、コツを遊んだら、まだ見ていない遊びの「すぐ使えるコツ」は見たことにする(21-14-4)。
  if (tipsTouched(homeTutorialProgress.value)) noteFeatureSeen("tips");
  homeProblemsSolved.value = Object.keys(loadProblemProgress(browserStorage()).solved).length;
  homeWelcomeChoice.value = welcomeChoiceFrom(browserStorage(), WELCOME_SEEN_KEY);
  homeStreak.value = currentStreak(loadPlayStreak(browserStorage()));
  const collection = loadCollection(browserStorage());
  homeReward.value = {
    wonLevels: Object.keys(collection.levels ?? {}).map(Number).filter(Number.isFinite),
    themeRemaining: nextThemeUnlock(collection)?.remaining ?? null,
  };
  refreshPlayInsight();
  // 終えた対局の中身の解析が残っていれば、ホームにいるあいだに続ける。
  if (playInsight.value.queue.length) void playInsightAnalysis.processQueue();
}
function refreshPlayInsight() {
  const store = browserStorage();
  playInsight.value = loadPlayInsight(store);
  homeReviewProblemIds.value = new Set(loadReviewProblems(store).map((problem: { id: string }) => problem.id));
  homeReviewDueId.value = dueReviewId(loadReviewQueue(store));
}
watch([homeOpen, tutorialOpen, problemSetOpen], ([home, tutorial, problems]) => {
  if (home && !tutorial && !problems) refreshHomeProgress();
}, { immediate: true });

/**
 * 強くなる道。5つの段のどこにいるかを、保存してある記録だけで決める(docs/design/home-roadmap-design.md)。
 * つぎはこれ・入口のおすすめ・薄くする入口・やこび姫の一言は、いまの段から決める。
 */
/** 竜王戦で指したことがあるか(竜王戦のレーティングの対局か、終えた期がある)。 */
const ryuoFirstSteps = computed(() => {
  const ryuoTally = (ratingState.value.events as { [event: string]: { wins: number; losses: number; draws: number } } | undefined)?.ryuo;
  const ryuoGames = ryuoTally ? ryuoTally.wins + ryuoTally.losses + ryuoTally.draws : 0;
  return { games: ratingState.value.games, ryuoGames, seasons: ryuoCareer.value.seasons ?? 0 };
});
const homeRyuoPlayed = computed(() => ryuoFirstSteps.value.ryuoGames > 0 || ryuoFirstSteps.value.seasons > 0);
/** はじめの2局の結果の窓は、勝ち負け・レーティング・次にすることだけにする(docs/design/first-play-design.mdの14章)。 */
const quietResult = computed(() => props.showHome && isQuietResult({ rated: Boolean(ratingChange.value), games: ratingState.value.games }));
const homeRoadmapState = computed(() => {
  return homeRoadmap({
    tutorialProgress: homeTutorialProgress.value,
    ratedGames: ratingState.value.games,
    problemsSolved: homeProblemsSolved.value,
    ryuoPlayed: homeRyuoPlayed.value,
    welcomeChoice: homeWelcomeChoice.value,
    measured: Boolean(ratingState.value.measured),
  });
});
const homeRoadmapStep = computed(() => homeRoadmapState.value.steps[homeRoadmapState.value.current - 1]);
function homeTile(id: string) {
  // 「おすすめ」は、つぎはこれと同じ行き先だけに付ける(勧める先をいつも1つにする。10章)。
  const target = homeNextTarget.value;
  const recommended = id === "tournament" ? ["ryuo", "meijin", "today"].includes(target) : id === target;
  return { ...roadmapTile(id, homeRoadmapState.value.current), recommended };
}
/** ホームのタブ(docs/design/home-roadmap-design.mdの6章、案B)。ノートはやこびノートを開くだけで、タブは切り替えない。 */
type HomeTabId = "play" | "home" | "learn" | "dex" | "note";
const HOME_TABS: readonly { id: HomeTabId; label: string }[] = [
  { id: "home", label: "ホーム" },
  { id: "learn", label: "まなぶ" },
  { id: "dex", label: "しらべる" },
  { id: "note", label: "ノート" },
];
/** スマホの縦向きのタブ(docs/design/home-roadmap-design.mdの9-3)。あそぶを足して5つにし、ホームを中央に置く。 */
const HOME_STAGE_TABS: readonly { id: HomeTabId; label: string }[] = [
  { id: "play", label: "あそぶ" },
  { id: "learn", label: "まなぶ" },
  { id: "home", label: "ホーム" },
  { id: "dex", label: "しらべる" },
  { id: "note", label: "ノート" },
];
type HomeTab = Exclude<HomeTabId, "note">;
const homeTab = ref<HomeTab>("home");
/*
 * 相棒が立つホーム(docs/design/home-roadmap-design.mdの9章・9-19・9-22の1)。縦向きの画面と、横向きの画面(PC・タブレットの横・スマホの横)。
 * スマホの横(homeLow)は背が低いので、お知らせと組の名前を出さない配置にする。もっと小さい横向きは、前からのタイトル画面のまま。
 */
const homeShape = useHomeShape();
const homeWide = computed(() => homeShape.value === "wide" || homeShape.value === "low");
const homeLow = computed(() => homeShape.value === "low");
/** きせかえの色と背景(9-19)・ホームの形(9-20)と、そのシート。 */
const homeSkin = ref<HomeSkinState>(loadHomeSkin(browserStorage()));
/** 今までの形のホーム(9-20)。縦向きはHomeClassic.vue、横向きは前からのタイトル画面。 */
const homeClassic = computed(() => homeSkin.value.layout === "classic");
const homeStage = computed(() => props.showHome && (homeShape.value === "tall" || (homeWide.value && !homeClassic.value)));
const homeBackdropId = computed(() => (homeClassic.value ? "clock" : homeSkin.value.bg));
const homeTabs = computed(() => (homeStage.value ? HOME_STAGE_TABS : HOME_TABS));
/** 眺める(9-4)。札とボタンをしまい、相棒だけを大きく出す。戻る操作か「もどす」で戻す。 */
const homeViewing = ref(false);
/** 右上の≡のメニュー(9-8)。 */
const homeMenuOpen = ref(false);
const homeDressOpen = ref(false);
watch(homeStage, (stage) => {
  // 前からのタイトル画面(小さな横向きと、今までの形の横向き)には、あそぶのタブ・眺める・きせかえがないので、ホームのタブへ。
  if (!stage) {
    if (homeTab.value === "play") homeTab.value = "home";
    homeViewing.value = false;
    homeMenuOpen.value = false;
    homeDressOpen.value = false;
  }
});
watch([homeOpen, homeTab], ([open, tab]) => {
  if (!open || tab !== "home") {
    homeViewing.value = false;
    homeDressOpen.value = false;
  }
  if (!open) homeMenuOpen.value = false;
});
/** 大きな相棒の絵(百花・羽音は立ち絵、やこび姫はドット絵。9-4)。 */
const HOME_STAGE_ART: { [id: string]: { file: string; kind: "sprite" | "portrait" } } = {
  yakobihime: { file: "yakobihime-mini.webp?v=4", kind: "sprite" },
  hanane: { file: "hanane-smile.webp", kind: "portrait" },
  momoka: { file: "sakurano-momoka.webp", kind: "portrait" },
};
/** あそぶのタブの大会の札の一言(大会の選択と同じ。core/events/tournament-cards.mjs)。 */
const playTsumeRecord = shallowRef(loadChampRecord(browserStorage()));
const playCardNotes = computed(() => ({
  ryuo: ryuoCardNote(ryuoCareer.value, Boolean(ryuoView.value && !ryuoView.value.result)),
  meijin: meijinCardNote({ entryClass: meijinEntryClass.value, view: meijinView.value, careerNo: meijinCareer.value.no }),
  shoreikai: shoreikaiCardNote(shoreikaiView.value, shoreikaiCareer.value),
  kenshukai: kenshukaiCardNote(kenshukaiView.value, kenshukaiCareer.value),
  team: teamCardNote(teamView.value, teamCareer.value),
  tsume: champCardNote(playTsumeRecord.value),
  pair: pairCardNote(pairMatch.state.value, (id) => partnerEntry(id).short),
}));
const playRyuoGoing = computed(() => Boolean(ryuoView.value && !ryuoView.value.result));
const playMeijinGoing = computed(() => Boolean(meijinView.value && !meijinView.value.result));
/** あそぶのタブで、やめた・戻したときの一言(大会の画面から受け取る)。 */
const playTabNotice = ref("");
watch(homeTab, (tab) => {
  if (tab === "play") playTsumeRecord.value = loadChampRecord(browserStorage());
  else playTabNotice.value = "";
});
/*
 * 棋士の道(docs/design/pro-road-design.md)。4つの駅の状態は今ある保存から作る。弟子と一門は別の画面が書くので、ホームや画面の開け閉めのたびに読み直す。
 * 地図の画面(横向きのホームの下の帯・緑の札から)を開いているあいだに駅を開いて閉じると、地図へ戻る。
 */
const proRoadOpen = ref(false);
const roadDisciple = computed(() => {
  void [homeOpen.value, discipleOpen.value, tournamentOpen.value];
  const storage = browserStorage();
  return { run: peekDisciple(storage), ichimon: loadIchimon(storage) };
});
const proRoadView = computed(() => proRoad({
  kenshukai: { view: kenshukaiView.value, career: kenshukaiCareer.value },
  shoreikai: { view: shoreikaiView.value, career: shoreikaiCareer.value },
  proYear: proYearSlotCards.value.find((card: { active: boolean }) => card.active)?.summary ?? null,
  disciple: roadDisciple.value.run,
  ichimon: roadDisciple.value.ichimon,
}));
function openRoadStation(id: string) {
  if (id === "disciple") openDisciple();
  else if (id === "pro-year") openTournamentAt("pro-year");
  else if (id === "kenshukai" || id === "shoreikai") openTournamentFromPlay(id);
}
/** 大会の選択の「棋士の道」から師匠の1年へ。閉じたら大会の選択へ戻す(docs/design/return-path-design.md)。 */
let discipleFromSelect = false;
function openDiscipleFromSelect() {
  tournamentOpen.value = false;
  discipleFromSelect = true;
  openDisciple();
}
watch(discipleOpen, (open) => {
  if (open || !discipleFromSelect) return;
  discipleFromSelect = false;
  if (homeOpen.value) openTournamentScreen();
});
// 対局や対局準備へ進んだら(ホームがなくなったら)、地図も閉じる。
watch(homeOpen, (open) => { if (!open) proRoadOpen.value = false; });
/** 大会の画面を、あそぶのタブの札から開く(大会の選択でその札を押したのと同じ)。 */
function openTournamentFromPlay(id: "ryuo" | "meijin" | "shoreikai" | "kenshukai" | "team" | "tsume") {
  openTournamentSheet(`choose:${id}`);
}
/** 大会の画面のシート(賞状帳・棋界ニュース・目標・やめる・世界を戻す)だけを開く。閉じると来たタブへ戻る。 */
const tournamentStartSheet = ref("");
function openTournamentSheet(sheet: string) {
  tournamentStartAt.value = "select";
  tournamentStartSheet.value = sheet;
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
  if (ryuoSeason.value?.analysisQueue?.length) void ryuoStats.processQueue();
}
watch(tournamentOpen, (open) => {
  if (!open) tournamentStartSheet.value = "";
});
/** 大会の画面が大会の選択へ戻った(スマホの縦向き)。閉じて、来たタブ(多くはあそぶ)を見せる。 */
function onTournamentToSelect(notice: string) {
  tournamentOpen.value = false;
  if (notice) {
    proRoadOpen.value = false;
    playTabNotice.value = notice;
    homeTab.value = "play";
  }
}
/** 左の列の丸いボタン(9-6)。ニュースは読んでいない号があれば点を付ける。 */
const homeNewsFresh = computed(() => [worldNews.value?.ryuo, worldNews.value?.meijin].some((news) => news && !news.seen));
const homeNewsAny = computed(() => Boolean(worldNews.value?.ryuo || worldNews.value?.meijin));
/** やこびノートを、決めた項目で開く(自分の札はまとめ、相棒のボタンはコレクションの相棒、メニューの設定は設定)。 */
const noteInitialAlbum = ref("");
function openYakobiNoteAt(tab: string, album = "") {
  homeMenuOpen.value = false;
  noteInitialTab.value = tab;
  noteInitialAlbum.value = album;
  openYakobiNote();
}
/** 左の列の≡のメニュー(9-23)。ノートを横に開いていたら、閉じてから出す(メニューはホームの上に出る)。 */
function openRailMenu() {
  if (yakobiNoteOpen.value) closeYakobiNote();
  homeMenuOpen.value = true;
}
function openFromHomeMenu(action: () => void) {
  homeMenuOpen.value = false;
  action();
}
function selectHomeTab(id: HomeTabId) {
  if (id === "note") {
    if (!yakobiNoteOpen.value) openYakobiNote();
    return;
  }
  // 左の列を残してノートを開いているときは、ほかのタブを押すとノートを閉じてそのタブへ(7章)。
  if (noteBesideRail.value || noteAboveBar.value) closeYakobiNote();
  homeTab.value = id;
}
/*
 * 広い横向きの画面では、ホームから開いたノートを左のタブの列の右に置き、列を残す(docs/design/home-roadmap-design.mdの7章。UD:3-2 階層を浅く)。
 * 列の幅は実際の列から測る(文字の大きさが画面の高さで変わるため)。縦向き(下の帯)と狭い横向き(スマホの横)ではいつものように画面いっぱい。
 */
const NOTE_RAIL_MIN_WIDTH = 900;
const homeTabsEl = ref<HTMLElement | null>(null);
const homeRailWidth = ref(0);
/** 縦向きで、ホームから開いたノートの下に残す、下のタブの帯の高さ(docs/design/home-roadmap-design.mdの8章)。 */
const homeBarHeight = ref(0);
function measureHomeRail() {
  const el = homeTabsEl.value;
  if (!el || typeof window === "undefined") {
    homeRailWidth.value = 0;
    homeBarHeight.value = 0;
    return;
  }
  const rect = el.getBoundingClientRect();
  const bar = rect.width >= rect.height;
  // 下の帯(横に長い)のときは列ではない。狭い横向き(スマホの横)の左の列は、ノートを画面いっぱいにして戻るで戻る。
  homeRailWidth.value = !bar && window.innerWidth >= NOTE_RAIL_MIN_WIDTH ? Math.round(rect.width) : 0;
  homeBarHeight.value = bar && rect.height > 0 ? Math.round(rect.height) : 0;
}
let homeRailObserver: ResizeObserver | undefined;
watch(homeTabsEl, (el) => {
  homeRailObserver?.disconnect();
  if (el && typeof ResizeObserver !== "undefined") {
    homeRailObserver = new ResizeObserver(measureHomeRail);
    homeRailObserver.observe(el);
  }
  measureHomeRail();
});
if (typeof window !== "undefined") window.addEventListener("resize", measureHomeRail);
onBeforeUnmount(() => {
  homeRailObserver?.disconnect();
  if (typeof window !== "undefined") window.removeEventListener("resize", measureHomeRail);
});
const noteBesideRail = computed(() => homeOpen.value && yakobiNoteOpen.value && !noteFromTournament.value && homeRailWidth.value > 0);
/** 縦向きで、ホームから開いたノートの下に、下のタブの帯を残すか(8章)。 */
const noteAboveBar = computed(() => homeOpen.value && yakobiNoteOpen.value && !noteFromTournament.value && !noteBesideRail.value && homeBarHeight.value > 0);
/**
 * ノートの「戻る」を出すか。ホームのタブ(左の列・下の帯)が見えていれば、タブでほかへ移れるので出さない(8章。UD:3-2 階層を浅く)。
 * 大会から開いたとき・狭い横向きで画面いっぱいに開いたときは、戻るで来た場所へ戻る。
 */
const noteShowsBack = computed(() => !noteBesideRail.value && !noteAboveBar.value);
const noteFrameStyle = computed(() => noteBesideRail.value
  ? { "--note-rail": `${homeRailWidth.value}px` }
  : noteAboveBar.value ? { "--note-bar": `${homeBarHeight.value}px` } : undefined);
/** タブを光らせるか。左の列を残してノートを開いているあいだは、ノートのタブを光らせる。 */
function homeTabOn(id: HomeTabId) {
  return noteBesideRail.value || noteAboveBar.value ? id === "note" : homeTab.value === id;
}
/*
 * まなぶ・しらべるの札の「いまどこまでか」(docs/design/home-roadmap-design.mdの8章、案A 進み具合の札)。
 * 教室・問題集・用語辞典の大きなデータを読むので、数える処理はホームが見えているときに遅れて読む(最初のJSに入れない)。
 * 数がまだないあいだは、何ができるかの1行を出す。教室・問題集・脳トレ・研究・ノートから戻るたびに数え直す。
 */
const homeTabStatsValue = shallowRef<any>(null);
const learnCardView = computed(() => learnCards(homeTabStatsValue.value));
const dexCardLines = computed(() => dexLines(homeTabStatsValue.value));
let homeTabStatsLoading = false;
let homeTabStatsTimer: ReturnType<typeof setTimeout> | undefined;
async function refreshHomeTabStats() {
  if (homeTabStatsLoading) return;
  homeTabStatsLoading = true;
  try {
    const { homeTabStats } = await import("../../core/home/home-tab-stats.mjs");
    homeTabStatsValue.value = homeTabStats(browserStorage());
  } catch (error) {
    onLazyLoadError(error);
  } finally {
    homeTabStatsLoading = false;
  }
}
watch(
  () => [homeTab.value, homeOpen.value, tutorialOpen.value, problemSetOpen.value, brainTrainingOpen.value, researchOpen.value, yakobiNoteOpen.value] as const,
  ([tab, home, ...covering]) => {
    clearTimeout(homeTabStatsTimer);
    if (!home || covering.some(Boolean)) return;
    // ホームのタブにいるあいだは、少し待ってから先に数えておく(まなぶ・しらべるを開いたとき、すぐ出るように)。
    if (tab === "home") homeTabStatsTimer = setTimeout(() => void refreshHomeTabStats(), 1500);
    else void refreshHomeTabStats();
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(homeTabStatsTimer));
/** まなぶのタイルに、強くなる道のおすすめがあるか(タブに点を付ける)。 */
const homeLearnRecommended = computed(() => homeTile("tutorial").recommended || homeTile("problems").recommended);
function homeTileClass(id: string) {
  const tile = homeTile(id);
  return { "shogi-title__tile--recommended": tile.recommended };
}

type HomeSkinState = ReturnType<typeof loadHomeSkin>;

type HomeNext = {
  id: "resume" | "today" | "tutorial" | "match" | "tournament" | "ryuo-entry" | "meijin-entry" | "ryuo-season" | "ryuo-counter" | "meijin-season" | "meijin-counter" | "problems" | "practice" | "discover";
  label: string; description: string;
  /** 立て直しのときの「香落ちで挑む」のLv。 */
  handicapLevel?: number | null;
  /** 立て直しの駒落ち(いちばん下の24級は飛車落ち、ほかは香落ち)。 */
  handicapId?: { id: string; label: string } | null;
  /** 主役でない方の小さな入口。竜王戦の期の途中の対策か続き、またはすぐ使えるコツ(21-14-4)。 */
  sub?: { id: "ryuo-season" | "ryuo-counter" | "meijin-season" | "meijin-counter" | "tips" | "today-detail" | "side"; label: string } | null;
};
/** 竜王戦の期の途中の「つぎはこれ」(対策か続き。docs/design/home-next-adaptive-design.mdの13-3)。 */
const homeRyuoPlan = computed(() => {
  const season = ryuoSeason.value;
  const pending = ryuoView.value?.pending;
  if (!season || !pending || season.phase === "done") return null;
  const last = season.userGames?.at(-1) ?? null;
  return ryuoNextPlan({
    pending,
    seasonId: String(season.id ?? ""),
    gamesPlayed: season.userGames?.length ?? 0,
    lastGame: last ? { win: Boolean(last.win), opponentId: last.opponentId } : null,
    counterDone: ryuoCounterDoneKey.value !== "" && ryuoCounterDoneKey.value === counterKey(String(season.id ?? ""), pending),
  });
});
/** 名人戦の期の途中の「つぎはこれ」(docs/design/meijin-design.mdの17-6)。 */
const homeMeijinPlan = computed(() => {
  const season = meijinSeason.value;
  const pending = meijinView.value?.pending;
  if (!season || !pending || season.phase === "done") return null;
  const last = season.userGames?.at(-1) ?? null;
  return meijinNextPlan({
    view: meijinView.value,
    seasonId: String(season.id ?? ""),
    lastGame: last ? { win: Boolean(last.win), opponentId: last.opponentId } : null,
    counterDone: ryuoCounterDoneKey.value !== "" && ryuoCounterDoneKey.value === counterKey(String(season.id ?? ""), pending),
  });
});
/** 直前のレーティングの対局の大会(大会でなければ空)。 */
const lastRatedEvent = computed(() => ratingState.value.history?.filter((entry: { opponentLevel?: number }) => Number.isFinite(entry?.opponentLevel)).at(-1)?.event ?? "");
/** 「つぎはこれ」に出す、途中の大会の続き(竜王戦か名人戦)。両方が途中なら、直前に指した大会。 */
const homeEventPlan = computed(() => {
  const picked = pickEventPlan({ ryuo: homeRyuoPlan.value, meijin: homeMeijinPlan.value, lastRatedEvent: lastRatedEvent.value });
  if (!picked) return null;
  const meijin = picked.event === "meijin";
  return {
    ...picked,
    opponent: (meijin ? meijinView.value : ryuoView.value)?.pending?.opponent ?? null,
    spectator: Boolean((meijin ? meijinSeason.value : ryuoSeason.value)?.spectator),
  };
});
/**
 * すぐ使えるコツの小さな入口(docs/design/nyumon-mode-design.mdの21-14-4)。強くなる道の1段目(教室で駒の動き)を終え、
 * コツにまだ触れていない人に、「つぎはこれ」の下へ出す。ほかの小さな入口が出ているときは出さない(1つまで)。
 */
/** つぎはこれの札の中の2つ目の入口(香落ちで挑む)。docs/design/home-roadmap-design.mdの5章。 */
const homeNextHandicap = computed(() => homeNext.value.handicapLevel !== undefined && homeNext.value.handicapLevel !== null);
const homeNextHasSub = computed(() => homeNextHandicap.value || Boolean(homeNext.value.sub));
/** 引き継ぎのボタンの右上の印(同期の状態)。ログアウト中は出さない。 */
const homeSyncMark = computed(() => {
  const status = cloudSyncStatus.value;
  if (status === "choose") return "choose";
  if (status === "idle" || status === "syncing") return status === "syncing" ? "busy" : "ok";
  if (status === "paused" || status === "offline") return "off";
  return "";
});
const homeTipsInvite = computed(() => Boolean(homeRoadmapState.value.steps[0]?.done) && !tipsTouched(homeTutorialProgress.value));
const homeNext = computed<HomeNext>(() => {
  const main = homeNextMain.value;
  if (main.id === "resume" || main.sub || (main.handicapLevel !== undefined && main.handicapLevel !== null)) return main;
  // 新しく見えた遊び → すぐ使えるコツ → 近くの、まだ遊んでいない遊び(寄り道。docs/design/home-roadmap-design.mdの10-4の5)。
  const side = nearPlay.side.value;
  if (homeTipsInvite.value && !side?.fresh) return { ...main, sub: { id: "tips", label: "すぐ使えるコツ（1枚1分）" } };
  return side ? { ...main, sub: { id: "side", label: side.label } } : main;
});
/**
 * タイトル画面の「つぎはこれ」。中断した対局があれば再開を最優先にし、それ以外は強くなる道のいまの段の行き先にする。
 */
const homeNextMain = computed<HomeNext>(() => {
  if (suspendedMatch.value) {
    const what = suspendedMatch.value.ryuoOpponentId
      ? ({ meijin: "名人戦の対局", shoreikai: "奨励会の対局", kenshukai: "研修会の対局", team: "団体戦の対局", "pro-year": "棋士の1年の対局", today: "今日の対局", pair: "ペア将棋の対局", weekly: "今週のお祭りの対局", gonin: "五人抜きの対局", friendly: "好敵手との対局" } as { [key: string]: string })[suspendedMatch.value.event ?? ""] ?? "竜王戦の対局"
      : "対局";
    return { id: "resume", label: "対局を再開", description: `中断した${what}（${suspendedMatch.value.moves}手目まで）` };
  }
  // 今日の対局: 対局の日と「今日まで」の日だけ(docs/design/today-match-design.mdの5章)。
  const today = todayMatch.next.value;
  if (today) return { id: "today", label: today.title, description: today.text, sub: { id: "today-detail", label: "くわしく" } };
  // 竜王戦・名人戦の期の途中: 次の相手の対策か、続きを指すか。主役でない方を小さな入口にする。
  const going = homeEventPlan.value;
  if (going) {
    const { event, plan, spectator } = going;
    // 観戦の期(エントリーの「対局: 観戦」)は、対策の練習を出さず、期の画面へ(「観戦する」で見る)。
    if (spectator) return { id: `${event}-season`, label: plan.continue.title, description: plan.continue.reason, sub: null };
    return plan.main === "counter"
      ? { id: `${event}-counter`, label: plan.counter.title, description: plan.counter.reason, sub: { id: `${event}-season`, label: plan.continue.sub } }
      : { id: `${event}-season`, label: plan.continue.title, description: plan.continue.reason, sub: { id: `${event}-counter`, label: plan.counter.sub } };
  }
  // 大会への誘い(竜王戦に出よう・名人戦に出よう)。大会は主役なので、強くなる道の段を待たずに勧める。
  const invite = homeInvite.value;
  if (invite) return { id: invite.id === "meijin" ? "meijin-entry" : "ryuo-entry", label: invite.title, description: invite.reason };
  const step = roadStepNext(homeRoadmapState.value.current);
  if (step) return step;
  // 5段目: 実力と実績の見立て(初勝利の次・立て直し・連勝の挑戦・復習の1問・弱点の練習・昇級をかけた一局・ふだんの対局)。
  // 理由を1行で添える。
  // 竜王戦・名人戦の期を終えたばかりなら、次の期へ。
  const plan = playPlan.value;
  if (homeNextSeason.value) return { id: homeNextSeason.value.id, label: homeNextSeason.value.title, description: homeNextSeason.value.reason };
  if (plan.practice) return { id: "practice", label: plan.title, description: plan.reason };
  // ふだんの対局の場面だけ: まだ見ていない遊び(今日1局以上指したあと、3局ごと)と、その日初めての「今日の1局」。
  if (plan.kind === "normal") {
    const discover = homeDiscovery.value;
    if (discover) return { id: "discover", label: discover.title, description: discover.reason };
    const today = todayPlan({
      playedToday: homeStreak.value.playedToday,
      streak: homeStreak.value.current,
      level: plan.level,
      everPlayed: ratingState.value.games > 0,
    });
    if (today) return { id: "match", label: today.title, description: today.reason, handicapLevel: plan.handicapLevel, handicapId: plan.handicapId ?? null };
  }
  return { id: "match", label: plan.title, description: plan.reason, handicapLevel: plan.handicapLevel, handicapId: plan.handicapId ?? null };
});
/** 強くなる道の段(1〜4段目)の行き先。つぎはこれと、まなぶのタブの「強くなる道」の札が使う。5段目は見立てで決めるのでnull。 */
function roadStepNext(step: number): HomeNext | null {
  const preset = playPreset.value;
  switch (step) {
    case 1:
      return homeLessonsDone.value
        ? { id: "tutorial", label: "将棋教室のつづき", description: `${homeLessonsDone.value}レッスン終わったよ。駒の動きを覚えて、第1巻を終えよう` }
        : { id: "tutorial", label: "将棋教室ではじめる", description: "駒の動かし方から、やこび姫といっしょに覚えよう" };
    case 2:
      return { id: "match", label: "はじめての対局", description: `Lv.${preset.level} ${preset.label}の相手と、振り駒ですぐ始める。困ったら、やこび姫が助言するよ` };
    case 3: {
      const volume2Done = ["cleared", "skipped"].includes(homeTutorialProgress.value.lessons?.[VOLUME_2_LAST_LESSON]?.status ?? "");
      return volume2Done
        ? { id: "problems", label: "問題集で詰ませよう", description: `詰将棋を解いて、玉のつかまえ方を身につけよう（${homeProblemsSolved.value}問解いたよ）` }
        : { id: "tutorial", label: "教室で詰みを覚えよう", description: "将棋教室の第2巻で、三手の読みと玉のつかまえ方を覚えよう" };
    }
    case 4:
      return { id: "tournament", label: "竜王戦に出よう", description: "6組から、トーナメントを勝ち上がって竜王をめざそう" };
    default:
      return null;
  }
}
/** まなぶのタブの「強くなる道」の札(9-22の4)。相棒が立つホームだけ(横向きの前のホームは、つぎはこれの見出しに段の印がある)。 */
const homeRoadCard = computed(() => (homeStage.value ? roadmapCard(homeRoadmapState.value) : null));
function startRoadStep() {
  const id = roadStepNext(homeRoadmapState.value.current)?.id;
  if (id === "tutorial") openTutorialLesson();
  else if (id === "problems") problemSetOpen.value = true;
  else if (id === "tournament") openTournamentAt("ryuo");
  else if (id === "match") startQuickMatch();
}
/**
 * 「つぎはこれ」の将棋教室と、はじめての案内の「はじめて」。本棚を通さずに、次のレッスンをすぐ始める。
 * タイトル画面の「将棋教室」のタイルからは、今までどおり本棚を開く。
 */
const tutorialAutoStart = ref(false);
/** はじめての案内の答え。教室の最初の問いの「おすすめ」に使う。教室を開く直前に読み直す(案内で選んだ直後でも反映する)。 */
const tutorialWelcomeChoice = ref("");
watch(tutorialOpen, (open) => {
  if (open) tutorialWelcomeChoice.value = welcomeChoiceFrom(browserStorage(), WELCOME_SEEN_KEY);
}, { immediate: true });
/** 教室の巻を終えたときに勧める行き先(core/home/first-steps.mjs)。終えたその場から、対局か竜王戦へ進める。 */
const tutorialExit = computed(() => (props.showHome ? schoolExit({ games: ratingState.value.games, invite: homeInvite.value?.id ?? "" }) : ""));
function leaveTutorialTo(target: "match" | "ryuo") {
  tutorialOpen.value = false;
  tutorialAutoStart.value = false;
  tutorialStartChapter.value = null;
  if (target === "ryuo") openTournamentAt("ryuo");
  else startQuickMatch();
}
function openTutorialLesson() {
  tutorialAutoStart.value = true;
  tutorialOpen.value = true;
}
/** 「つぎはこれ」の弱点の練習で開く教室の章(docs/design/first-play-design.mdの6-1)。教室を閉じたら捨てる。 */
const tutorialStartChapter = ref<{ chapterId: string; fromLessonId?: string } | null>(null);
/** まだ見ていない遊びの紹介(15章)。 */
const homeDiscovery = computed(() => discoveryPlan({
  seen: seenFeatures.value,
  games: ratingState.value.games,
  playedToday: homeStreak.value.playedToday,
  measured: Boolean(ratingState.value.measured),
}));
/** まだ見ていない遊びを開く。 */
function openDiscovery(id: string) {
  if (id === "endgame") startEndgameMatch();
  else if (id === "opening-dex") dexOpen.value = true;
  else if (id === "brain") openBrainTraining();
  else if (id === "tips") openTutorialTips();
  else if (id === "measure") startMeasureMatch();
  else if (id === "piece" || id === "tesuji" || id === "world" || id === "glossary" || id === "kifu") referenceDexKind.value = id;
}
/** 「つぎはこれ」の絵。弱点の練習は、行き先(教室・問題集)の絵にする。 */
const homeNextIcon = computed(() => {
  const { id } = homeNext.value;
  if (["tournament", "today", "ryuo-entry", "meijin-entry", "ryuo-season", "ryuo-counter", "meijin-season", "meijin-counter"].includes(id)) return "tournament";
  const via = id === "practice" ? playPlan.value.practice?.via : "";
  if (id === "problems" || via === "problems") return "problems";
  if (id === "tutorial" || via === "tutorial") return "tutorial";
  return id;
});
/** 「つぎはこれ」の行き先の札(10章)。 */
const homeNextTarget = computed(() => nextTarget({ id: homeNextMain.value.id, via: playPlan.value.practice?.via, discover: homeDiscovery.value?.id }));
/** めざす先(10章)。竜王戦まであと何歩か、出たあとはいまの組。 */
const homeGoalView = computed(() => homeGoal({
  current: homeRoadmapState.value.current,
  ready: homeNextTarget.value === "ryuo",
  ryuoPlayed: homeRyuoPlayed.value,
  group: ryuoCareer.value.group ?? 6,
  champion: ryuoCareer.value.champion === true,
}));
/** 近くに見せる遊び(育つ景色。10章)。 */
const nearPlay = useNearPlays({
  storage: browserStorage,
  records: () => ({
    games: ratingState.value.games,
    ryuoPlayed: homeRyuoPlayed.value,
    seasonDone: (ryuoCareer.value.seasons ?? 0) > 0 || (meijinCareer.value?.history?.length ?? 0) > 0,
    problemsSolved: homeProblemsSolved.value,
    touched: [
      // つぎはこれの行き先も、いつも近くに出す。
      homeNextTarget.value,
      ...(playCardNotes.value.pair ? ["pair"] : []),
      ...(weeklyFestival.stamps.value.count ? ["weekly"] : []),
      ...(gonin.state.value.run || gonin.state.value.runs ? ["gonin"] : []),
      ...(todayMatch.state.value ? ["today"] : []),
      ...(teamView.value || Object.keys(teamCareer.value.best ?? {}).length ? ["team"] : []),
      ...((meijinCareer.value?.no ?? 0) > 0 || meijinSeason.value ? ["meijin"] : []),
      ...(playTsumeRecord.value.runs ? ["tsume"] : []),
      ...(proRoadView.value.stations.some(({ state, note }) => note || state === "going" || state === "done") ? ["road"] : []),
    ],
  }),
  notes: () => ({
    ryuo: playCardNotes.value.ryuo, meijin: playCardNotes.value.meijin, pair: playCardNotes.value.pair,
    today: todayMatch.note.value, weekly: weeklyFestival.note.value, gonin: gonin.note.value,
    team: playCardNotes.value.team, tsume: playCardNotes.value.tsume,
  }),
  target: () => homeNextTarget.value,
  going: () => ({ ryuo: playRyuoGoing.value, meijin: playMeijinGoing.value }),
  shown: () => (homeStage.value ? homeOpen.value && homeTab.value === "play" : tournamentOpen.value),
  result: () => props.showHome && resultDialogOpen.value && !quietResult.value && Boolean(result.value) && !tutorialMatch.value && !measureSession.value && !researchMatch.value,
});
/** 横向きの今までの形の「終盤戦」。1局指したか、開いたことがあれば出す。 */
const homeEndgameNear = computed(() => nearPlay.has("road") || ratingState.value.games > 0 || seenFeatures.value.includes("endgame"));
/** 近くの遊びの札(全部の一覧の同じ札を押したのと同じ)。 */
function openNearPlay(id: string) {
  if (id === "match") openMatchSetup("normal");
  else if (id === "story") openStory();
  else if (id === "today") todayMatch.open();
  else if (id === "weekly") weeklyFestival.open();
  else if (id === "gonin") gonin.open();
  else if (id === "pair") pairMatch.open();
  else if (id === "road") proRoadOpen.value = true;
  else if (id === "ryuo" || id === "meijin" || id === "team" || id === "tsume") openTournamentFromPlay(id);
}
/** 大会への誘い(docs/design/first-play-design.mdの6-2)。 */
const homeInvite = computed(() => tournamentInvite({
  ryuoEntered: homeRyuoPlayed.value || Boolean(ryuoSeason.value),
  ryuoSeasons: ryuoCareer.value.seasons ?? 0,
  meijinEntered: (meijinCareer.value?.no ?? 0) > 0 || Boolean(meijinSeason.value),
  measured: Boolean(ratingState.value.measured),
  ratedGames: ratingState.value.games,
  ratedWins: ratingState.value.wins,
  lastPractice: playInsight.value.practice,
  grade: recommendedStrengthPreset.value.label,
  difficulty: ryuoDefaultDifficulty.value,
}));
/** 竜王戦・名人戦の期を終えたあとの「次の期へ」(直前のレーティングの対局がその大会のとき)。 */
const homeNextSeason = computed<{ id: "tournament" | "meijin-entry"; title: string; reason: string } | null>(() => {
  const meijin = meijinNextSeasonPlan({
    inSeason: playMeijinGoing.value, lastRatedEvent: lastRatedEvent.value,
    seasons: meijinCareer.value.no ?? 0, no: meijinEntryNo.value, cls: meijinEntryClass.value,
  });
  if (meijin) return { id: "meijin-entry", ...meijin };
  const season = ryuoSeason.value;
  const ryuo = ryuoNextSeasonPlan({
    inSeason: Boolean(season?.pending) && season?.phase !== "done",
    lastRatedEvent: lastRatedEvent.value,
    seasons: ryuoCareer.value.seasons ?? 0,
    group: ryuoCareer.value.group ?? 6,
    ryuo: ryuoCareer.value.champion === true,
  });
  return ryuo ? { id: "tournament", ...ryuo } : null;
});
/** 途中の大会の「続きを指す」「○○対策」。ほかの行き先なら偽。 */
function startEventNext(id: string) {
  const match = /^(ryuo|meijin)-(season|counter)$/.exec(id);
  if (!match) return false;
  const event = match[1] as "ryuo" | "meijin";
  if (match[2] === "counter") startEventCounter(event);
  else openEventSeasonScreen(event);
  return true;
}
function startHomeNextSub() {
  const sub = homeNext.value.sub;
  if (sub?.id === "tips") openTutorialTips();
  else if (sub?.id === "today-detail") todayMatch.openDetail();
  else if (sub?.id === "side" && nearPlay.side.value) {
    const { id } = nearPlay.side.value;
    // 「もう指せる人は、対局へ」は、対局準備を通さず、おすすめの強さですぐ始める(first-play-design.mdの14章)。
    if (id === "match") startQuickMatch();
    else openNearPlay(id);
    nearPlay.see(id);
  }
  else if (sub) startEventNext(sub.id);
}
/**
 * 将棋教室を「すぐ使えるコツ」の地図で開く(21-14-4)。開いたコースは教室の記録に残る。
 * 教室を初めて開く人(案内で駒の段を終えた人)には、はじめての問いの「すぐ使えるコツだけ見る」と同じ記録を付け、問いを出さずに地図を開く。
 */
function openTutorialTips() {
  const store = browserStorage();
  const progress = loadTutorialProgress(store);
  const placed = progress.placement || Object.keys(progress.lessons).length ? progress : applyPlacement([], progress, "tips");
  saveTutorialProgress(store, withTutorialCourse(placed, "tips"));
  noteFeatureSeen("tips");
  tutorialAutoStart.value = false;
  tutorialOpen.value = true;
}
function startHomeNext() {
  if (homeNext.value.id === "resume") resumeSuspendedMatch();
  else if (homeNext.value.id === "today") todayMatch.open();
  else if (startEventNext(homeNext.value.id)) return;
  else if (homeNext.value.id === "discover" && homeDiscovery.value) openDiscovery(homeDiscovery.value.id);
  else if (homeNext.value.id === "tutorial") openTutorialLesson();
  else if (homeNext.value.id === "tournament") openTournamentScreen();
  else if (homeNext.value.id === "ryuo-entry") openTournamentAt("ryuo");
  else if (homeNext.value.id === "meijin-entry") openTournamentAt("meijin");
  else if (homeNext.value.id === "problems") problemSetOpen.value = true;
  else if (homeNext.value.id === "practice" && playPlan.value.practice) startPractice(playPlan.value.practice);
  else startQuickMatch();
}
/** 問題集を開いたときに、すぐ出す問題(「つぎはこれ」の復習の1問・詰みの解き直し)。 */
const problemSetStart = ref<{ id: string; review: boolean } | null>(null);
/** 問題集を開いたときの5問の練習(「つぎはこれ」の弱点の練習。docs/design/first-play-design.mdの6-1)。 */
const problemSetDrill = ref<PracticeDrill | null>(null);
watch(problemSetOpen, (open) => {
  if (!open) {
    problemSetStart.value = null;
    problemSetDrill.value = null;
  }
});
/**
 * 「つぎはこれ」の練習(docs/design/home-next-adaptive-design.mdの4章(ウ)(エ))。始めたことを記録し、次の2局は対局を勧める。
 * 弱点の練習は、行き先(docs/design/first-play-design.mdの6-1)が教室の章ならその章、問題集なら5問の練習。今までの練習は次のとおり。
 * - review・mate: 問題集のその1問
 * - ending: 自分の最近の対局の終盤から指す
 * - free: 「駒の利き」を付けた学習対局(同じLv。レーティングの対象外)
 * - opening: 学習対局の対局準備で、作戦カードを選ぶ
 */
function startPractice(practice: PracticeStep) {
  const insight = recordPractice(loadPlayInsight(browserStorage()), { kind: practice.kind, games: ratingState.value.games, via: practice.via });
  savePlayInsight(browserStorage(), insight);
  playInsight.value = insight;
  if (practice.via === "tutorial" && practice.chapterId) {
    // 教室の章: その章のまだクリアしていないレッスンをすぐ始める。
    tutorialStartChapter.value = { chapterId: practice.chapterId, fromLessonId: practice.fromLessonId };
    tutorialOpen.value = true;
  } else if (practice.via === "problems" && practice.drill) {
    // 問題集の5問。
    problemSetDrill.value = practice.drill;
    problemSetOpen.value = true;
  } else if (practice.kind === "review" || practice.kind === "mate") {
    problemSetStart.value = practice.problemId ? { id: practice.problemId, review: practice.kind === "review" } : null;
    problemSetOpen.value = true;
  } else if (practice.kind === "ending") {
    confirmDiscardSuspended(() => { void startEndgameNow({ ownOnly: true }); });
  } else if (practice.kind === "free") {
    startQuickMatch({ attackGuide: true });
  } else if (practice.kind === "matchup") {
    // 苦手な戦型: その戦法を指すCPUと、おすすめの強さで学習対局(振り駒)。
    confirmDiscardSuspended(() => startMatchupPractice(practice.rook === "static" ? "static" : "ranging"));
  } else {
    confirmDiscardSuspended(() => {
      matchKind.value = "learning";
      learningStartType.value = "standard";
      closeHome();
      openPlanSheet("pregame");
    });
  }
}
/**
 * 苦手な戦型の練習(docs/design/home-next-adaptive-design.mdの14章)。CPUの戦法の傾向を「居飛車」か「振り飛車」にした、
 * おすすめの強さの学習対局(振り駒)。レーティングには数えない。CPUの設定は、練習の対局を離れたら戻す。
 */
function startMatchupPractice(rook: "static" | "ranging") {
  yakobiNoteOpen.value = false;
  openPregame();
  settingsBeforePractice = captureMatchSettings();
  searchNodes.value = playPreset.value.value;
  homeOpen.value = false;
  void initializeEngine();
  matchKind.value = "learning";
  learningStartType.value = "standard";
  cpuStrategy.value = "random";
  cpuStrategyDetailsOpen.value = false;
  cpuRookPreference.value = rook;
  const toss = throwFurigoma();
  selectedPlayerColor.value = toss.playerColor;
  beginMatch();
  showFurigoma(toss);
}
/** 読み込めなかったときなどに、ホームのやこび姫が言う一言(押しても無反応にしない。D:3-1)。 */
const loadNotice = ref("");
let loadNoticeTimer: ReturnType<typeof setTimeout> | null = null;
const LOAD_NOTICE_MS = 6000;
const ENDGAME_NONE_TEXT = "終盤の局面が見つからなかったよ。もう一度押してみてね";
function showLoadNotice(text: string) {
  loadNotice.value = text;
  if (loadNoticeTimer) clearTimeout(loadNoticeTimer);
  loadNoticeTimer = setTimeout(() => { loadNotice.value = ""; loadNoticeTimer = null; }, LOAD_NOTICE_MS);
}
function browserSession(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}
/**
 * 遅れて読み込む部分が読めなかったとき。公開し直して古いファイルが無いときは、1回だけ読み込み直して新しい版にする。
 * 続けて失敗したら、読み込み直しを繰り返さず一言で知らせる(docs/design/chunk-reload-design.md)。
 */
function onLazyLoadError(error: unknown) {
  console.error(error);
  if (isChunkLoadError(error) && claimChunkReload(browserSession()) && typeof window !== "undefined") {
    window.location.reload();
    return;
  }
  showLoadNotice(CHUNK_FAIL_TEXT);
}
/** やこび姫の吹き出し。「つぎはこれ」に合わせて一言かける。 */
const homeGreeting = computed(() => {
  if (loadNotice.value) return loadNotice.value;
  if (homeNext.value.id === "resume") return "さっきの続きを指そう！";
  if (homeNext.value.id === "today") return `今日は${todayMatch.described.value?.pending?.opponent?.name ?? "棋士"}さんとの対局日だよ！`;
  const nextName = homeEventPlan.value?.opponent?.name ?? "";
  if (homeNext.value.id.endsWith("-counter")) return `${nextName}さんの対策をしよう！`;
  if (homeNext.value.id.endsWith("-season")) return `次は${nextName}さんと勝負だよ！`;
  if (homeNext.value.id === "practice") return "一緒に練習しよう！";
  if (homeNext.value.id === "discover") return "ほかにも遊びがあるよ！";
  if (homeNext.value.id === "ryuo-entry") return "腕試しに竜王戦へ挑もう！";
  if (homeNext.value.id === "meijin-entry") return "次は名人戦！ 順位戦を勝ち抜こう！";
  if (homeNext.value.label === "今日の1局") return homeStreak.value.current >= 1 ? "今日も1局指そうよ！" : "おかえり！ 待ってたよ！";
  switch (homeRoadmapState.value.current) {
    case 1: return homeLessonsDone.value ? "今日も教室で練習しよう！" : "はじめまして！ 一緒に覚えよう！";
    case 2: return "駒の動きバッチリ！ CPUと指そう！";
    case 3: return "次は玉のつかまえ方を覚えよう！";
    case 4: return "腕試しに竜王戦へ挑もう！";
    default: return streakGreeting(homeStreak.value) || "今日はなにを指す？";
  }
});
/*
 * おしらせのバナー(9-6・9-22)。つぎはこれ以外に勧めたいことを3枚まで、6秒ごとにめくる(useHomeBanner.ts)。
 * 出すものがなければ出さない。
 */
/** 物語のメインの新しい話(9-22の3)。物語の画面で読んだら替わる。 */
const homeStoryNew = shallowRef(newMainEpisode(loadMainProgress(browserStorage())));
watch(() => homeOpen.value && !storyOpen.value, (shown) => {
  if (shown) homeStoryNew.value = newMainEpisode(loadMainProgress(browserStorage()));
});
/** 今日の対局の札。近くに見えてから誘う(10章)。日程が始まっていれば、いつも出す。 */
const homeTodayBanner = computed(() => (nearPlay.has("today") ? todayMatch.banner.value : null));
const homeBanners = computed(() => {
  // 物語の新しい話は、ほかのお知らせより先に出す(9-22の3)。
  const story = storyBanners(homeStoryNew.value);
  // 竜王戦に出られるようになるまでは、つぎはこれと別の先を勧めない(10章)。
  const early = homeRoadmapState.value.current < 4 && homeNextTarget.value !== "ryuo";
  const practice = early ? [] : practiceBanners({
    brainPick: homeTabStatsValue.value?.brain?.pick ?? null,
    reviewDue: Boolean(homeReviewDueId.value) && homeNext.value.id !== "practice",
  });
  // 今週のお祭りは、空きがあるときだけ最後に出す(docs/design/weekly-festival-design.mdの7章)。
  if (weeklyFestival.banner.value && nearPlay.has("weekly")) practice.push(weeklyFestival.banner.value);
  // 緑のホームの大きな文字には、途中の大会も出す(9-19)。
  if (homeSkin.value.skin !== "green") return withTodayBanner(homeTodayBanner.value, [...story, ...practice], todayMatch.news.value).slice(0, 3);
  const pending = homeRyuoPlan.value ? ryuoView.value?.pending?.opponent : null;
  return withTodayBanner(homeTodayBanner.value, [
    ...story,
    ...tournamentBanners({
      ryuo: homeRyuoPlan.value ? { title: homeRyuoPlan.value.continue.title, opponent: pending ? `${pending.name} ${pending.dan}` : "" } : null,
      meijin: playMeijinGoing.value ? { note: playCardNotes.value.meijin } : null,
    }),
    ...practice,
  ], todayMatch.news.value).slice(0, 3);
});
const homeBannerTurn = useHomeBanner({
  list: () => homeBanners.value,
  shown: () => homeStage.value && homeOpen.value && homeTab.value === "home",
});
/** 今日の対局の大きな札が出ているか(背景の、札の下の星を描かない)。スマホの横は札を出さない。 */
const homeTodayShown = computed(() => Boolean(homeBannerTurn.current.value?.today) && !homeLow.value && !homeClassic.value);
function openHomeBanner(id: string) {
  if (id === "today") todayMatch.open();
  else if (id === "today-news") todayMatch.openNews();
  else if (id === "weekly") weeklyFestival.open();
  else if (id === "story") openStory(homeStoryNew.value?.id);
  else if (id === "brain") openBrainTraining();
  else if (id === "ryuo") openRyuoSeasonScreen();
  else if (id === "meijin") openTournamentAt("meijin");
  else if (id === "review" && homeReviewDueId.value) {
    problemSetStart.value = { id: homeReviewDueId.value, review: true };
    problemSetOpen.value = true;
  }
}
/*
 * ホームの相棒(docs/design/jantama-reference-design.mdの22章)。ノートで選んだ相棒がホームに立ち、押すと一言話す。
 * 押した回数は保存しない(ホームを開き直すと1つ目の話題から)。押しても強さと絆は変わらない。
 */
/** ホームの絵。百花はミニドット絵が届くまで全身の立ち絵(docs/design/team-battle-design.mdの0章)。 */
const HOME_PARTNER_ART: { [id: string]: { file: string; kind: "sprite" | "portrait" } } = {
  yakobihime: { file: "yakobihime-mini.webp?v=4", kind: "sprite" },
  hanane: { file: `${HANANE_SPRITE.file}?v=${HANANE_SPRITE.version}`, kind: "sprite" },
  momoka: { file: "sakurano-momoka-320.webp", kind: "portrait" },
};
/** ホームを開いた時刻(時刻・季節・最近の対局を決める。開き直すたび、押すたびに読み直す)。 */
const homeNow = ref(Date.now());
/** 背景の時刻の色(9-21)。相棒の話と同じ時刻。 */
const homeHour = computed(() => new Date(homeNow.value).getHours());
/** 押して出した一言。linesは1行か、やりとりの2行。shownはいま見せている行。 */
const homeTalk = ref<(HomeTalk & { shown: number }) | null>(null);
let homeTapCount = 0;
let homeTalkTimer: ReturnType<typeof setTimeout> | null = null;
/** 押したときに絵が跳ねる(D:3-1)。押すたびに動きを始め直すため、いったん外してから付ける。 */
const homeHop = ref(false);
let homeHopTimer: ReturnType<typeof setTimeout> | null = null;
const homePartnerId = computed(() => {
  const state = partnerState.value;
  return HOME_PARTNER_ART[state.selected] && partnerUnlocked(state, state.selected) ? state.selected : DEFAULT_PARTNER;
});
const homePartnerArt = computed(() => {
  const art = HOME_PARTNER_ART[homePartnerId.value];
  return { src: `${props.assetBaseUrl}/characters/${art.file}`, kind: art.kind, name: partnerEntry(homePartnerId.value).short };
});
/** ホームで話すための材料(core/home/home-partner.mjs)。 */
const homeTalkContext = computed(() => {
  const now = homeNow.value;
  const date = new Date(now);
  const state = partnerState.value;
  const pending = homeNext.value.id === "today" ? todayMatch.described.value?.pending?.opponent : homeEventPlan.value?.opponent;
  // 続けて遊んだ日の記録は、ホームの記録の帯と同じとき(refreshHomeProgress)に読み直す。
  void homeStreak.value;
  return {
    partner: homePartnerId.value,
    bond: state.bonds?.[homePartnerId.value] ?? 0,
    met: state.met ?? {},
    hour: date.getHours(),
    month: date.getMonth() + 1,
    date: date.getDate(),
    away: homeStreak.value.playedToday ? 0 : daysAway(loadPlayStreak(browserStorage()).days, localDay(now)),
    next: nextTopic({ nextId: homeNext.value.id, opponent: pending?.name ?? "", opponentStory: pending?.story ?? "" }),
    recent: recentTopic(state.last ?? null, now),
    cover: highlights.coverTopic.value,
    call: momokaCallName(playerProfile.value),
    day: dayNumber(now),
  };
});
/** ホームを開いたときの羽音・百花の一言(やこび姫は今の吹き出しのまま。22-2)。 */
const homeGreetingByPartner = computed(() => homeGreetingTalk(homeTalkContext.value));
/** 大きな相棒の表情(9-22の5)。押すと話題に合う顔になり、少しするといつもの顔に戻る。開いたときは、久しぶりの人にだけ優しい顔を見せる。 */
const homeExpression = useHomePartnerFace({
  assetBaseUrl: () => props.assetBaseUrl,
  partner: () => homePartnerId.value,
  shown: () => homeOpen.value && homeStage.value && !homeClassic.value,
  greeting: () => (homeGreetingByPartner.value?.topic === "away" ? homeTalkFace(homeTalkContext.value, homeGreetingByPartner.value) : ""),
});
/** 吹き出しに出す行。読み込みの知らせがいちばん先。 */
const homeBubble = computed<{ speaker: string; text: string }>(() => {
  if (loadNotice.value) return { speaker: homePartnerId.value, text: loadNotice.value };
  const talk = homeTalk.value;
  if (talk) return talk.lines[talk.shown] ?? talk.lines[0];
  return homeGreetingByPartner.value?.lines[0] ?? { speaker: homePartnerId.value, text: homeGreeting.value };
});
/** 吹き出しで話しているのが立っている相棒でないとき(やりとりの2行目)、その顔と名前。 */
const homeBubbleOther = computed(() => {
  const speaker = homeBubble.value.speaker;
  if (speaker === homePartnerId.value) return null;
  const face = partnerFace(speaker);
  return face ? { id: speaker, name: partnerEntry(speaker).short, ...face } : null;
});
function clearHomeTalkTimer() {
  if (homeTalkTimer) clearTimeout(homeTalkTimer);
  homeTalkTimer = null;
}
/** 行を見せて、声を鳴らす(文の頭の数字だけ。効果音のオン/オフに従う)。 */
function showHomeLine(shown: number) {
  const talk = homeTalk.value;
  if (!talk) return;
  homeTalk.value = { ...talk, shown };
  const line = talk.lines[shown];
  if (line) speakPartner(line.speaker, line.text);
  clearHomeTalkTimer();
  // やりとりは、押さなくても少しして2行目に替わる(押せばすぐ。U:6)。
  if (shown + 1 < talk.lines.length) homeTalkTimer = setTimeout(() => showHomeLine(shown + 1), HOME_TALK_REPLY_MS);
}
/** ホームの相棒を押す。やりとりの1行目なら2行目へ、それ以外は次の話題の一言へ。 */
function tapHomePartner() {
  if (homeHopTimer) clearTimeout(homeHopTimer);
  homeHop.value = false;
  requestAnimationFrame(() => { homeHop.value = true; });
  homeHopTimer = setTimeout(() => { homeHop.value = false; }, 420);
  const talk = homeTalk.value;
  if (talk && talk.shown + 1 < talk.lines.length) {
    homeExpression.show(homeTalkFace(homeTalkContext.value, talk));
    showHomeLine(talk.shown + 1);
    return;
  }
  homeNow.value = Date.now();
  homeTapCount += 1;
  homeTalk.value = { ...homeTapTalk(homeTalkContext.value, homeTapCount, homeBubble.value.text), shown: 0 };
  homeExpression.show(homeTalkFace(homeTalkContext.value, homeTalk.value));
  showHomeLine(0);
}
/** ホームを開き直したとき・ノートを閉じたときに、相棒を読み直して1つ目の話題に戻す(ノートで替えた相棒を立たせる)。 */
watch(() => homeOpen.value && !yakobiNoteOpen.value, (shown) => {
  clearHomeTalkTimer();
  homeExpression.reset();
  homeTalk.value = null;
  homeTapCount = 0;
  if (!shown) return;
  homeNow.value = Date.now();
  partnerState.value = loadPartner(browserStorage());
});
onBeforeUnmount(() => {
  clearHomeTalkTimer();
  if (homeHopTimer) clearTimeout(homeHopTimer);
});
/** ホームの記録の帯の称号。ノートの代表の称号と同じ(棋士の1年の称号がなければ、前の大会の称号)。 */
const homeAffiliation = computed(() => featuredProTitle.value?.label ?? currentAffiliation(profileState.value)?.label ?? "");

/*
 * きせかえ(docs/design/home-roadmap-design.mdの9-19)。色と背景は遊ぶと少しずつ開く(core/home/home-skin.mjs)。
 * ホームに戻るたびに条件を見て、開いたらホームで1回だけ小さく知らせる(結果の窓では出さない。G:3)。
 */
/** 条件に使う記録。1局指し終えたかは、レーティング・印・相棒の「最後の対局」のどれかで分かる。 */
function homeUnlockFacts() {
  const store = browserStorage();
  const tally = tournamentTally(ratingState.value.events);
  const finished = ratingState.value.games || Object.keys(loadCollection(store).levels ?? {}).length || (loadPartner(store).last ? 1 : 0);
  const lessons: { status?: string }[] = Object.values(loadTutorialProgress(store).lessons ?? {});
  return {
    games: Math.max(finished, tally.games),
    lessons: lessons.filter(({ status }) => status === "cleared").length,
    days: loadPlayStreak(store).days.length,
    tournamentGames: Math.max(tally.games, homeRyuoPlayed.value ? 1 : 0),
    tournamentWins: tally.wins,
  };
}
const homeFacts = shallowRef(homeUnlockFacts());
/** 開いた知らせ。ホームが見えているあいだに数秒だけ出す。 */
const homeUnlockNote = ref("");
/** シートを開いたときに新しかったもの(札の「新」の印。入口の印は開いた時点で消す)。 */
const homeDressFresh = ref<string[]>([]);
const HOME_UNLOCK_NOTE_MS = 8000;
let homeUnlockTimer: ReturnType<typeof setTimeout> | undefined;
function setHomeSkin(state: HomeSkinState) {
  if (state === homeSkin.value) return;
  homeSkin.value = state;
  saveHomeSkin(browserStorage(), state);
}
watch(() => homeOpen.value && !tutorialOpen.value && !tournamentOpen.value && !yakobiNoteOpen.value && !discipleOpen.value, (shown) => {
  if (!shown) return;
  homeFacts.value = homeUnlockFacts();
  const { state, fresh } = announceHomeUnlocks(homeSkin.value, homeFacts.value);
  setHomeSkin(state);
  if (fresh.length) homeUnlockNote.value = unlockNotice(fresh);
}, { immediate: true });
watch(() => Boolean(homeUnlockNote.value) && homeStage.value && !homeClassic.value && homeOpen.value && homeTab.value === "home" && !homeViewing.value && !ladderNoticeOpen.value, (shown) => {
  clearTimeout(homeUnlockTimer);
  if (shown) homeUnlockTimer = setTimeout(() => { homeUnlockNote.value = ""; }, HOME_UNLOCK_NOTE_MS);
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(homeUnlockTimer));
/** ホームの形を替える。メニューから替えたら、替わったホームがすぐ見えるようにメニューを閉じる。 */
function setHomeLayout(id: string) {
  homeMenuOpen.value = false;
  homeDressOpen.value = false;
  homeViewing.value = false;
  setHomeSkin(chooseHomeLayout(homeSkin.value, id));
}
function openHomeDress() {
  homeTab.value = "home";
  homeViewing.value = false;
  homeUnlockNote.value = "";
  homeDressFresh.value = homeSkin.value.fresh;
  setHomeSkin(seeHomeUnlocks(homeSkin.value));
  homeDressOpen.value = true;
}
function setHomeDress(open: boolean) {
  if (open === homeDressOpen.value) return;
  if (open) openHomeDress();
  else homeDressOpen.value = false;
}
/** 閉じたら、開いたボタンへフォーカスを戻す(メニューから開いたときも、同じシートの入口へ)。 */
watch(homeDressOpen, (open) => {
  if (!open && homeOpen.value && homeTab.value === "home") void nextTick(() => gameRoot.value?.querySelector<HTMLElement>("[data-home-dress-open]")?.focus({ preventScroll: true }));
});
/** 相棒を替える。ホームの話は、新しい相棒の1つ目の話題から。 */
function setHomePartner(id: string) {
  const state = choosePartner(loadPartner(browserStorage()), id);
  savePartner(browserStorage(), state);
  partnerState.value = state;
  clearHomeTalkTimer();
  homeExpression.reset();
  homeTalk.value = null;
  homeTapCount = 0;
}
function pickHomeDress(kind: string, id: string) {
  if (kind === "partner") setHomePartner(id);
  else if (kind === "skin") setHomeSkin(chooseHomeSkin(homeSkin.value, id));
  else setHomeSkin(chooseHomeBackground(homeSkin.value, id));
}
/** 緑のホームの左右の矢印。出会った相棒だけを順に替える。 */
const homePartnerChoices = computed(() => partnerCards(partnerState.value).filter((card) => card.unlocked).map((card) => card.id));
function cycleHomePartner(step: number) {
  const ids: string[] = homePartnerChoices.value;
  setHomePartner(ids[(ids.indexOf(homePartnerId.value) + step + ids.length) % ids.length]);
}
/** ホームの札と下の帯の入口。大会と図鑑は、そのタブの画面を開く(つづき・棄権・図鑑の種類がある)。 */
function openHomeMode(id: string) {
  if (id === "tournament") homeTab.value = "play";
  else if (id === "dex") homeTab.value = "dex";
  else if (id === "story") openStory();
  else if (id === "match") openMatchSetup("normal");
  else if (id === "endgame") startEndgameMatch();
  else if (id === "road") proRoadOpen.value = true;
  else if (id === "tutorial") tutorialOpen.value = true;
  else if (id === "problems") problemSetOpen.value = true;
  else if (id === "brain") openBrainTraining();
  else if (id === "research") openResearch();
  else if (id === "note") openYakobiNote();
}
function startHomeLobbySub() {
  if (homeNextHandicap.value) void startQuickMatch({ level: homeNext.value.handicapLevel, handicapId: homeNext.value.handicapId?.id ?? "lance" });
  else startHomeNextSub();
}
/** 相棒の顔(きせかえの札と、緑のきせかえのボタン)。 */
function homeFace(id: string) {
  const face = PARTNER_FACES[id];
  return face ? { src: `${props.assetBaseUrl}/characters/${face.file}`, sprite: face.kind === "sprite" } : { src: `${props.assetBaseUrl}/characters/${HOME_STAGE_ART.yakobihime.file}`, sprite: true };
}
/** 相棒が立つホーム(HomeLobby.vue)に渡す値。どれも今ある記録から作り、元の値がないものは渡さない。 */
const homeLobbyView = computed(() => {
  const id = homePartnerId.value;
  const art = HOME_STAGE_ART[id] ?? HOME_STAGE_ART.yakobihime;
  const rating = ratingState.value.rating;
  const goal = nextRatingGoal(rating);
  const grade = recommendedStrengthPreset.value.label;
  const next = homeNext.value;
  const streak = homeStreak.value.current;
  const { current, steps } = homeRoadmapState.value;
  const days = homeTabStatsValue.value?.brain?.days;
  return {
    skin: homeSkin.value.skin,
    wide: homeWide.value,
    low: homeLow.value,
    viewing: homeViewing.value,
    dressing: homeDressOpen.value,
    hop: homeHop.value,
    partner: {
      id, name: homePartnerArt.value.name, kind: art.kind, face: homeFace(id).src,
      // 表情が替わるのは大きな相棒のホームだけ(今までの形は、いつもの絵のまま)。
      src: (!homeClassic.value && homeExpression.art.value?.src) || `${props.assetBaseUrl}/characters/${homeClassic.value && id === "hanane" ? "hanane.webp" : art.file}`,
      artStyle: homeClassic.value ? undefined : homeExpression.art.value?.style,
    },
    canCycle: homePartnerChoices.value.length > 1,
    me: {
      name: playerName.value,
      grade: gradeLines(grade),
      rating,
      badge: homeAffiliation.value,
      goal: goal ? { label: gradeName(goal.label), remaining: goal.remaining, percent: goal.percent } : null,
      aria: [playerName.value, homeAffiliation.value, `${gradeName(grade)} R${rating}`, goal ? `${gradeName(goal.label)}まで あと${goal.remaining}` : "", streak >= 2 ? `続けて${streak}日` : ""].filter(Boolean).join("。"),
    },
    streak,
    awards: seasonAwards.value.length,
    week: Number.isFinite(days) ? days : null,
    banner: homeBannerTurn.current.value,
    bannerCount: homeBannerTurn.count.value,
    bannerIndex: homeBannerTurn.index.value,
    bannerFrom: homeBannerTurn.direction.value,
    goal: homeGoalView.value,
    calm: ratingState.value.games === 0,
    awardsAny: seasonAwards.value.length > 0,
    newsAny: homeNewsAny.value,
    newsFresh: homeNewsFresh.value,
    syncChoose: homeSyncMark.value === "choose",
    toast: cloudSyncToast.value,
    unlockNote: homeUnlockNote.value,
    dressNew: homeSkin.value.fresh.length > 0,
    bubble: { speaker: homeBubble.value.speaker, name: homeBubbleOther.value?.name ?? homePartnerArt.value.name, text: homeBubble.value.text },
    road: steps[current - 1]?.done === false && next.id !== "resume" && next.id !== "today" ? `強くなる道 ${current}/${steps.length}` : "",
    next: {
      id: next.id,
      label: next.label,
      description: next.description,
      icon: next.id === "resume" ? "resume" : homeNextIcon.value,
      sub: homeNextHandicap.value ? `${next.handicapId?.label ?? "香落ち"}でLv.${next.handicapLevel}に挑む` : next.sub?.label ?? "",
      subAttrs: (homeNextHandicap.value ? { "data-next-handicap": "" } : { "data-next-sub": next.sub?.id ?? "" }) as { [key: string]: string },
    },
    tags: {
      ...(playRyuoGoing.value || playMeijinGoing.value ? { tournament: "つづき" } : {}),
      ...(homeTile("tutorial").recommended ? { tutorial: "おすすめ" } : {}),
      ...(homeTile("problems").recommended ? { problems: "おすすめ" } : {}),
    } as { [key: string]: string },
    dress: {
      partners: partnerCards(partnerState.value).map((card) => {
        const face = homeFace(card.id);
        return {
          id: card.id, label: card.short, unlocked: card.unlocked, selected: card.id === id, face: face.src, sprite: face.sprite,
          short: "これから出会う", hint: `${card.short}は、${card.meet}`,
        };
      }),
      skins: homeSkinCards(homeSkin.value, "skin", homeFacts.value, homeDressFresh.value),
      backgrounds: homeSkinCards(homeSkin.value, "bg", homeFacts.value, homeDressFresh.value),
    },
  };
});

/*
 * 重ねて開く画面の一覧(手前に出る順。docs/design/tournament-parts-design.mdの4章)。ブラウザの戻る・画面の戻るは、この並びの手前から1段ずつ閉じる。
 * 新しい画面を足したら、ここに1行足す(ホームの上なら戻れるかの判定も、この一覧から決まる)。
 * 対局中と振り返り中は、保存を消さないよう対局画面から離れない。ホームでは元のページへ戻る。
 */
const screens = createScreenStack([
  // 封じ手の確認は「考え直す」と同じ。
  { id: "seal-confirm", on: "match", open: () => Boolean(sealConfirm.value), back: () => { sealConfirm.value = null; } },
  // 休憩の画面は、段を進める(対局から離れない。docs/design/seal-break-design.mdの2-3)。
  { id: "seal-break", on: "match", open: () => sealBreakShown.value, back: () => { sealBreakView.value?.goBack(); } },
  { id: "lesson", on: "match", open: () => lesson.open.value, back: () => { lesson.open.value = false; } },
  { id: "share-card", on: "match", open: () => Boolean(shareCard.value) && resultDialogOpen.value, back: () => { shareCard.value = null; } },
  { id: "kansenki", on: "match", open: () => Boolean(kansenkiShown.value), back: () => { kansenkiShown.value = null; } },
  { id: "talk", on: "match", open: () => talkOpen.value, back: () => { talkOpen.value = false; } },
  { id: "day-summary", on: "match", open: () => daySummaryOpen.value, back: () => { daySummaryOpen.value = false; } },
  { id: "match-scouter", on: "match", open: () => Boolean(matchScouter.value?.isOpen), back: () => { matchScouter.value?.goBack(); } },
  { id: "assist-tools", on: "match", open: () => assistToolsCollapsed.value && assistToolsOpen.value, back: () => { closeAssistTools(true); } },
  { id: "ladder-notice", open: () => ladderNoticeOpen.value, back: () => { dismissLadderNoticeDialog(); } },
  { id: "feedback", open: () => feedbackOpen.value, back: () => { if (!feedbackView.value?.goBack()) closeFeedback(); } },
  { id: "save-transfer", open: () => saveTransferOpen.value, back: () => { if (!saveTransferView.value?.goBack()) saveTransferOpen.value = false; } },
  { id: "data-reset", open: () => exhibitResetOpen.value, back: () => {
    if (resetChoice.value) resetChoice.value = "";
    else if (resetTournamentList.value) resetTournamentList.value = false;
    else closeExhibitReset();
  } },
  { id: "discard-suspended", open: () => Boolean(discardSuspendedPending.value), back: () => { discardSuspendedPending.value = null; } },
  { id: "player-name", open: () => nameDialogOpen.value, back: () => { nameDialogOpen.value = false; } },
  { id: "skill-report", open: () => Boolean(skillTestReport.value), back: () => { closeSkillTestReport(); } },
  { id: "skill-test", open: () => skillTestOpen.value, back: () => { closeSkillTest(); } },
  { id: "measure-start", open: () => Boolean(measureStartFrom.value), back: () => { cancelMeasureStart(); } },
  { id: "opening-maker", open: () => openingMakerOpen.value, back: () => { if (!openingMakerView.value?.goBack()) closeOpeningMaker(); } },
  // 大会の画面は、中の画面(説明・トーナメント表)から、大会の選択へ、そして閉じる、の順に戻る。
  { id: "tournament", open: () => tournamentOpen.value, back: () => {
    if (tournamentView.value) tournamentView.value.goBack();
    else tournamentOpen.value = false;
  } },
  // やこびノートは、重ねて開いたもの(賞状・棋士名鑑のくわしい情報・名場面の札)から閉じる。名場面を研究で開いているときは、研究が手前。
  { id: "note", open: () => yakobiNoteOpen.value && !researchOpen.value, back: () => { if (!noteView.value?.goBack()) closeYakobiNote(); } },
  // 駒の説明へ飛んできたときは、先に元の表へ戻す。
  { id: "reference-dex", open: () => Boolean(referenceDexKind.value), back: () => {
    if (referenceDexView.value) referenceDexView.value.goBack();
    else referenceDexKind.value = "";
  } },
  { id: "opening-dex", open: () => dexOpen.value, back: () => {
    dexOpen.value = false;
    openingDexInitialId.value = "";
  } },
  { id: "tutorial", open: () => tutorialOpen.value, back: () => {
    if (tutorialView.value) tutorialView.value.goBack();
    else tutorialOpen.value = false;
  } },
  { id: "problem-set", open: () => problemSetOpen.value, back: () => {
    if (problemSetView.value) problemSetView.value.goBack();
    else problemSetOpen.value = false;
  } },
  { id: "brain-training", open: () => brainTrainingOpen.value, back: () => {
    if (brainTrainingView.value) brainTrainingView.value.goBack();
    else brainTrainingOpen.value = false;
  } },
  // 師匠の1年は、稽古の札を開いていれば閉じ、なければホームへ。研究を重ねて開いているときは、研究が手前。
  { id: "disciple", open: () => discipleOpen.value && !researchOpen.value, back: () => { if (!discipleView.value?.goBack()) discipleOpen.value = false; } },
  // 話を読んでいるときは話(のログ・設定)を閉じ、一覧ならホームへ。
  { id: "story", open: () => storyOpen.value, back: () => { if (!storyView.value?.goBack()) storyOpen.value = false; } },
  // 研究は、重ねて開いたもの(シート・読み筋・局面編集)から閉じ、最後に研究を閉じる。
  { id: "research", open: () => researchOpen.value, back: () => {
    if (researchView.value) researchView.value.goBack();
    else closeResearch();
  } },
  // 今日の対局は、重ねた中継・場面・選択シート → 日程から準備 → ホーム、の順に戻る。
  { id: "today", on: "home", open: () => Boolean(todayMatch.view.value), back: () => { if (!todaySheetView.value?.goBack()) todayMatch.goBack(); } },
  { id: "pair", on: "home", open: () => pairMatch.opened.value, back: () => { if (!pairSheetView.value?.goBack()) pairMatch.close(); } },
  { id: "weekly", on: "home", open: () => weeklyFestival.opened.value, back: () => { if (!weeklySheetView.value?.goBack()) weeklyFestival.close(); } },
  { id: "gonin", on: "home", open: () => gonin.opened.value, back: () => { if (!goninSheetView.value?.goBack()) gonin.close(); } },
  { id: "pro-road", on: "home", open: () => proRoadOpen.value, back: () => { proRoadOpen.value = false; } },
  { id: "home-menu", on: "home", open: () => homeMenuOpen.value, back: () => { homeMenuOpen.value = false; } },
  { id: "home-dress", on: "home", open: () => homeDressOpen.value, back: () => { homeDressOpen.value = false; } },
  // 眺めるをやめて、札とボタンを戻す(9-4)。
  { id: "home-viewing", on: "home", open: () => homeViewing.value, back: () => { homeViewing.value = false; } },
  // まなぶ・しらべるのタブからは、ホームのタブへ戻る(6章)。
  { id: "home-tab", on: "home", open: () => homeTab.value !== "home", back: () => { homeTab.value = "home"; } },
  { id: "dex-shelf", on: "match", open: () => dexShelfOpen.value, back: () => { dexShelfOpen.value = false; } },
  { id: "team-peek", on: "match", open: () => teamPeekOpen.value, back: () => { teamPeekOpen.value = false; } },
  { id: "suspend-confirm", on: "match", open: () => suspendConfirmOpen.value, back: () => { suspendConfirmOpen.value = false; } },
  { id: "resign-confirm", on: "match", open: () => resignConfirmOpen.value, back: () => { resignConfirmOpen.value = false; } },
  { id: "plan-sheet", on: "match", open: () => Boolean(planSheet.value), back: () => { closePlanSheet(); } },
  { id: "analysis-menu", on: "match", open: () => analysisMenuOpen.value, back: () => { analysisMenuOpen.value = false; } },
  { id: "settings", on: "match", open: () => settingsOpen.value, back: () => { closeSettings(); } },
  { id: "greeting", on: "match", open: () => greeting.opened.value, back: () => { greeting.close(); } },
  { id: "pregame-picker", on: "match", open: () => Boolean(pregamePicker.value), back: () => { pregamePicker.value = ""; } },
  // 対局準備はホームへ戻る。
  { id: "pregame", on: "match", open: () => pregameOpen.value, back: () => { leavePregame(); } },
  { id: "guided-review", on: "match", open: () => Boolean(guidedReview.value), back: () => { stopGuidedReview(); } },
  { id: "analysis", on: "match", open: () => reviewMode.value && analysisOpen.value, back: () => { analysisOpen.value = false; } },
], { home: () => homeOpen.value });

// ホームを出す単体表示のときだけ、ブラウザの戻るをアプリ内の戻るにする。埋め込み先の履歴には触れない。
useBackNavigation({ enabled: props.showHome, canGoBack: screens.canGoBack, goBack: screens.back });


function openPregame() {
  freeOpponent.value = props.mode === "local" ? "local" : "cpu";
  matchGeneration += 1;
  cancelResultReveal();
  if (cpuTimer) clearTimeout(cpuTimer);
  cpuTimer = undefined;
  if (cpuSearchRunning) engine?.stop();
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  analysisGeneration += 1;
  reviewCoachGeneration += 1;
  reviewCpuGeneration += 1;
  if (analysisRunning.value) engine?.stop();
  active.value = false;
  thinking.value = false;
  matchStarted.value = false;
  pregameOpen.value = true;
  // 対局準備を開き直したら、前に来た元は忘れる(ノート・図鑑から来たときは、開いたあとで入れ直す)。
  pregameReturn.value = null;
  planSheetFromNote = false;
  settingsOpen.value = false;
  resignConfirmOpen.value = false;
  analysisMenuOpen.value = false;
  resultDialogOpen.value = false;
  reviewMode.value = false;
  analysisOpen.value = false;
  discardPersistedMatch();
  ryuoGame.value = null;
  ryuoCounter.value = null;
  opponentMemory.clear();
  lesson.clear();
  // 大会の対局準備はないので、対局準備を開くときは通常対局へ戻す。
  if (matchKind.value === "tournament") matchKind.value = "normal";
  suspendedMatch.value = null;
  suspendConfirmOpen.value = false;
  // 研究の対局から離れたら、研究の前の強さに戻す(docs/design/research-mode-design.mdの3-6)。
  if (researchMatch.value && researchStrengthBefore !== null) searchNodes.value = researchStrengthBefore;
  researchMatch.value = null;
  researchStrengthBefore = null;
  measureMode.value = false;
  measureSession.value = false;
  measureWelcome.value = "";
  measureAnalyzing.value = false;
  measureCarry.value = null;
  measurePriorState.value = null;
  if (settingsBeforeMeasure) restoreMatchSettings(settingsBeforeMeasure);
  settingsBeforeMeasure = null;
  if (settingsBeforePractice) restoreMatchSettings(settingsBeforePractice);
  settingsBeforePractice = null;
  // 教室の対局から離れたら、教室の固定条件を元の設定へ戻す。
  if (tutorialMatch.value) {
    if (settingsBeforeTutorial) restoreMatchSettings(settingsBeforeTutorial);
    settingsBeforeTutorial = null;
    tutorialMatch.value = null;
  }
}

/** 選択中の強さのLv。戦法の出現比率と囲い選びの傾向に使う。 */
function cpuStrengthLevel() {
  return CPU_STRENGTH_PRESETS.find((preset) => preset.value === searchNodes.value)?.level;
}

function configuredCpuOpeningStrategy(): string {
  return cpuStrategyDetailsOpen.value
    ? (cpuDetailedStrategy.value || cpuStrategy.value)
    : cpuStrategy.value;
}

/** 対局準備で、CPUの作戦や序盤の傾向を自分で選んだか(おまかせではないか)。 */
function cpuOpeningChosen(): boolean {
  return cpuStrategyDetailsOpen.value || cpuStrategy.value !== "random" || cpuFirstMove.value !== "random"
    || Boolean(cpuBishopPreference.value || cpuRookPreference.value || cpuTempoPreference.value);
}

function currentCpuOpeningTurn() {
  const cpuIsBlack = humanColor.value === Color.WHITE;
  const cpuMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === cpuIsBlack);
  return {
    cpuIsBlack,
    cpuMoves,
    cpuColor: cpuIsBlack ? "black" as const : "white" as const,
  };
}

function strategyMove(): { usi: string; phase: "strategy" | "castle" } | undefined {
  // 駒落ちや途中局面では平手用定跡を当てはめない。
  if (matchInitialSfen.value !== STANDARD_SFEN) return undefined;
  const { cpuIsBlack, cpuMoves, cpuColor: configuredCpuColor } = currentCpuOpeningTurn();
  const legalMoveDetails = enumerateLegalMoves(record.value.position);
  const legalMoves = legalMoveDetails.map(({ usi }) => usi);
  const requestedFirstMove = configuredCpuFirstMove({
    configuredFirstMove: cpuFirstMove.value,
    cpuColor: configuredCpuColor,
    cpuMoveCount: cpuMoves.length,
    legalMoves,
  });
  if (requestedFirstMove) return { usi: requestedFirstMove, phase: "strategy" };
  const requestedBishopMove = configuredCpuBishopMove({
    bishopPreference: cpuBishopPreference.value,
    cpuColor: configuredCpuColor,
    cpuMoves,
    legalMoves,
    legalMoveDetails,
  });
  if (requestedBishopMove) return { usi: requestedBishopMove, phase: "strategy" };
  if (!shouldUseCpuOpening({
    ply: moveHistory.length,
    cpuMoveCount: cpuMoves.length,
    inCheck: isSideToMoveInCheck(currentSfen.value),
    // 開始局面や投了などの特殊な手は、駒を取った手ではない。
    lastMoveWasCapture: record.value.current.move instanceof Move && Boolean(record.value.current.move.capturedPieceType),
  })) return undefined;
  if (!cpuOpeningPlan) cpuOpeningPlan = randomCpuOpeningCombination(cpuMoves, configuredCpuColor, legalMoves);
  if (!cpuOpeningPlan) {
    const selectedPlan = selectCpuOpeningRepertoire({
      configuredStrategy: configuredCpuOpeningStrategy(),
      cpuColor: configuredCpuColor,
      moves: moveHistory,
      bishopPreference: cpuBishopPreference.value,
      rookPreference: cpuRookPreference.value,
      tempoPreference: cpuTempoPreference.value,
      level: cpuStrengthLevel(),
    });
    // 戦法と囲いが一体の定義は、もう片方と組み合わせない。
    const castleSpecified = cpuStrategyDetailsOpen.value && Boolean(cpuDetailedCastle.value);
    const castleOnly = isStandaloneOpening(cpuDetailedCastle.value, "castle");
    cpuOpeningPlan = castleSpecified && !isStandaloneOpening(selectedPlan.strategyId, "strategy")
      ? {
          ...selectedPlan,
          strategyId: castleOnly ? "" : selectedPlan.strategyId,
          castleId: cpuDetailedCastle.value,
          label: [
            castleOnly ? undefined : OPENING_STRATEGIES.find(({ id }) => id === selectedPlan.strategyId)?.label,
            OPENING_CASTLES.find(({ id }) => id === cpuDetailedCastle.value)?.label,
          ].filter(Boolean).join("＋"),
        }
      // 詳しく指定しなかった囲い・戦法は、相手の指し手を見て組み替える。
      : createAdaptiveCpuPlan(selectedPlan, {
          adaptCastle: !castleSpecified,
          adaptStrategy: !(cpuStrategyDetailsOpen.value && cpuDetailedStrategy.value),
        });
  }
  cpuOpeningPlan = adaptCpuOpeningPlan({
    plan: cpuOpeningPlan,
    cpuColor: configuredCpuColor,
    cpuMoves,
    opponentMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) !== cpuIsBlack),
    currentSfen: currentSfen.value,
    level: cpuStrengthLevel(),
  }) ?? cpuOpeningPlan;
  const cpuColor = cpuIsBlack ? Color.BLACK : Color.WHITE;
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== cpuIsBlack);
  const opponentColor = cpuColor === Color.BLACK ? Color.WHITE : Color.BLACK;
  // 定跡の予定手より、飛車先を破られないための3二金／7八金を優先する。
  const urgent = openingUrgentResponse({
    strategyId: cpuOpeningPlan.strategyId,
    color: cpuIsBlack ? "black" : "white",
    moveHistory,
    legalMoves,
  });
  if (urgent) return { usi: urgent.usi, phase: "strategy" as const };
  const planMove = nextOpeningPlanMove({
    strategyId: cpuOpeningPlan.strategyId,
    castleId: cpuOpeningPlan.castleId,
    color: cpuIsBlack ? "black" : "white",
    playedMoves: cpuMoves,
    opponentMoves,
    moveHistory,
    legalMoves,
    detectedFormations: formationNamesForColor(currentSfen.value, cpuColor),
    opponentFormations: formationNamesForColor(currentSfen.value, opponentColor),
    currentSfen: currentSfen.value,
  });
  return planMove ? { usi: planMove.usi, phase: planMove.phase === "castle" ? "castle" as const : "strategy" as const } : undefined;
}

/**
 * 「おまかせ」で細かい指定がない場合、登録済みの戦法・囲いから現在の局面で成立するものを組み合わせる。
 * 低レベルほど高い確率で選び、選ばなかった場合は従来の主要な作戦から選ぶ。
 */
function randomCpuOpeningCombination(cpuMoves: string[], color: "black" | "white", legalMoves: string[]) {
  if (
    cpuStrategyDetailsOpen.value || cpuStrategy.value !== "random"
    || cpuBishopPreference.value || cpuTempoPreference.value
    || (cpuRookPreference.value && cpuRookPreference.value !== "adaptive")
  ) return null;
  if (Math.random() >= randomOpeningCombinationRate(strengthPresetFor(searchNodes.value).skill)) return null;
  const cpuColor = color === "black" ? Color.BLACK : Color.WHITE;
  const opponentColor = color === "black" ? "white" : "black";
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== (color === "black"));
  const context = {
    color,
    playedMoves: cpuMoves,
    moveHistory,
    legalMoves,
    detectedFormations: formationNamesForColor(currentSfen.value, cpuColor),
    currentSfen: currentSfen.value,
    rookStyle: inferOpeningRookStyle({ color, playedMoves: cpuMoves, currentSfen: currentSfen.value }),
  };
  return selectRandomOpeningCombination({
    strategies: availableOpeningDefinitions({ ...context, definitions: OPENING_STRATEGIES, kind: "strategy" }),
    castles: availableOpeningDefinitions({ ...context, definitions: OPENING_CASTLES, kind: "castle" }),
    opponentRookStyle: inferOpeningRookStyle({
      color: opponentColor,
      playedMoves: opponentMoves,
      currentSfen: currentSfen.value,
    }),
  });
}

function cpuMovesAllowedByBishopSetting() {
  const { cpuColor } = currentCpuOpeningTurn();
  const legal = enumerateLegalMoves(record.value.position);
  const allowed = legal.filter((move) => cpuMoveMatchesBishopPreference({
    bishopPreference: cpuBishopPreference.value,
    cpuColor,
    usi: move.usi,
    pieceType: move.pieceType,
    capturedPieceType: move.capturedPieceType ?? "",
  }));
  // 王手回避などで指定を守る合法手が一つもない場合だけ、対局続行を優先する。
  return allowed.length ? allowed : legal;
}

function createRecord(): Record {
  try {
    errorMessage.value = "";
    return createGameRecord(matchInitialSfen.value);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errorMessage.value = message;
    emit("match-error", { message });
    return createGameRecord();
  }
}

function syncPosition(usi = "") {
  const previous = currentSfen.value;
  syncMyOpeningLine();
  const formationsBefore = new Set(matchFormationNames);
  // 相手の囲い・戦法(技の演出で、その手で新しく付いた名前を見る)。
  const opponentFormationsBefore = usi ? formedNamesFromState(formationState.value, playerColorKey.value === "black" ? "white" : "black") : [];
  currentSfen.value = record.value.position.sfen;
  lastMove.value = usi;
  observeFormations(currentSfen.value);
  if (usi) {
    showCapturePop(previous, usi);
    // この手で初めて組めた囲いを知らせる(開始局面ですでに組んである囲いや、復元では出さない)。
    const castle = [...matchFormationNames].find((name) => !formationsBefore.has(name) && CASTLE_LABELS.has(name));
    // 同じ手で教室のコツの形もできたら、コツの札にまとめる(1つの手に札は1つ。囲いはコレクションの印で残る)。
    const tip = notePlayerTipMoment(previous, usi);
    // 技の演出(docs/design/move-waza-design.md)。出したら、コツと囲いの札はまとめて出さない(1つの手に札は1つ。4-2の5)。
    if (noteWaza(previous, usi, { player: formationsBefore, opponent: opponentFormationsBefore }, Boolean(tip))) return;
    if (tip) showTipCallout(tip);
    else if (castle) showCastleCallout(castle);
  }
}

/*
 * 対局の駒得の数字。AI用の値で、取ったマスに緑の「＋540」、取られたら赤の「−495」などを浮かべる。
 * 成った駒は、持ち駒になる元の駒の値段で数える(piece-points.mjs)。直前の局面から指した手のときだけ出す(復元・待ったでは出さない)。
 */
const captureFloatLabels = ref<{ id: number; file: number; rank: number; text: string; tone: "good" | "bad"; big: boolean; sub?: boolean; offset?: boolean }[]>([]);
let captureFloatSeq = 0;
function showCapturePop(previous: string, usi: string) {
  // 学習対局ではいつも、ほかの対局では「駒の損得」を付けているときに出す。
  if ((matchKind.value !== "learning" && !materialGuideEnabled.value) || !matchStarted.value || reviewMode.value || !previous) return;
  // 直前の局面からこの手を指した結果が、いまの局面と同じときだけ出す。
  const check = createGameRecord(previous);
  if (!appendUsiMove(check, usi) || check.position.sfen.split(" ")[0] !== record.value.position.sfen.split(" ")[0]) return;
  const side = humanColor.value === Color.WHITE ? "white" : "black";
  captureFloatSeq += 1;
  // 取った駒の元の値段と、成りの分(成った・成駒を取った/取られた)を分けて浮かべる。
  const pops = materialPops(previous, usi, side, captureFloatSeq, AI_PIECE_POINTS, AI_PIECE_POINTS.B);
  if (!pops.length) return;
  const labels = pops.map(({ id, file, rank, text, tone, big, sub, offset }) => ({ id, file, rank, text, tone, big, sub, offset }));
  const ids = new Set(labels.map(({ id }) => id));
  captureFloatLabels.value = [...captureFloatLabels.value, ...labels];
  setTimeout(() => {
    captureFloatLabels.value = captureFloatLabels.value.filter(({ id }) => !ids.has(id));
  }, CAPTURE_POP_MS);
}

function persistMatchState() {
  if (
    restoringSavedMatch || !matchStorage || !matchStorageKey
    || !matchStarted.value || pregameOpen.value || reviewMode.value
  ) return;
  saveMatchSnapshot(matchStorage, matchStorageKey, {
    initialSfen: props.initialSfen,
    mode: normalizedMode.value,
    matchKind: matchKind.value,
    startSfen: matchInitialSfen.value,
    learning: {
      startType: learningStartType.value,
      handicapId: learningHandicapId.value,
      handicapGiver: learningHandicapGiver.value,
      playerStrategy: learningPlayerStrategy.value,
      playerCastle: learningPlayerCastle.value,
      opponentStrategy: learningOpponentStrategy.value,
      opponentCastle: learningOpponentCastle.value,
      hintLimit: learningHintLimit.value,
      undoLimit: learningUndoLimit.value,
      startLabel: learningStartLabel.value,
      attackGuide: attackGuideEnabled.value,
      movementArrows: movementArrowsEnabled.value,
    },
    suspended: suspendedMatch.value !== null,
    ryuoGame: ryuoGame.value,
    ryuoCounter: ryuoCounter.value,
    lesson: lesson.snapshot(),
    tutorial: tutorialMatch.value,
    settingsBeforeTutorial: tutorialMatch.value ? settingsBeforeTutorial : null,
    // 棋力測定の対局は、中断・リロードのあとも測定のまま続ける(持ち越した手と、測定の前の設定も残す)。
    measure: measureMode.value
      ? { carry: measureCarry.value, welcome: measureWelcome.value, settingsBefore: settingsBeforeMeasure, prior: measurePriorState.value }
      : null,
    moves: [...moveHistory],
    // 研究の対局は、リロードしても研究の対局のまま(閃き・待ったは∞、記録に数えない、研究へ戻れる)。
    research: researchMatch.value,
    active: active.value,
    result: result.value,
    activePlayerColor: activePlayerColor.value,
    boardFlipOverride: boardFlipOverride.value,
    selectedPlayerColor: selectedPlayerColor.value,
    searchNodes: searchNodes.value,
    // 自由対局の将棋AI(論理)(41章)。中断・リロードのあとも同じ相手で続ける。
    cpuBrain: cpuBrain.value,
    reasonLevel: reasonLevel.value,
    cpuStrategy: cpuStrategy.value,
    cpuDetailedStrategy: cpuDetailedStrategy.value,
    cpuDetailedCastle: cpuDetailedCastle.value,
    cpuFirstMove: cpuFirstMove.value,
    cpuBishopPreference: cpuBishopPreference.value,
    cpuRookPreference: cpuRookPreference.value,
    cpuTempoPreference: cpuTempoPreference.value,
    cpuStrategyDetailsOpen: cpuStrategyDetailsOpen.value,
    // おまかせで組んだ作戦をリロード後も引き継ぐ。
    cpuOpeningPlan,
    cpuBlunderPlies: cpuBlunderPlies.filter((ply) => ply < moveHistory.length),
    cpuHumanBlunders: normalizeHumanBlunders(cpuHumanBlunders, moveHistory.length),
    cpuNotes: normalizeCpuNotes(cpuNotes, moveHistory.length),
    // 大会の対局の持ち時間(手数ごとの残り。docs/design/tournament-match-presence-design.mdの15章)。
    matchClock: matchKind.value === "tournament" ? matchClock.snapshot() : null,
    coachLevel: coachLevel.value,
    selectedStrategy: selectedStrategy.value,
    selectedCastle: selectedCastle.value,
    castleAuto: castleAuto.value,
    castleAdviceAsked: [...castleAdviceAsked.value],
    hintsRemaining: hintsRemaining.value,
    undosRemaining: undosRemaining.value,
    openingGuideStartedAtPly: openingGuideStartedAtPly.value,
    openingGuideDetourCount: openingGuideDetourCount.value,
    openingGuideAbandoned: openingGuideAbandoned.value,
    openingPlanCompletionLocked: openingPlanCompletionLocked.value,
    strategyCompletionLocked: strategyCompletionLocked.value,
    castleCompletionLocked: castleCompletionLocked.value,
    castleNearCompletionHandled: castleNearCompletionHandled.value,
    strategyNearCompletionHandled: strategyNearCompletionHandled.value,
    coachAdviceHistory,
    highlights: highlights.snapshot(),
    greeting: greeting.snapshot(),
    tally: tallySnapshot({ formations: matchFormationNames, tesuji: matchTesuji, godMoves: matchGodMoves, tips: matchTipsUsed.value, partnerCheck: partnerCheckSaid, cpuMoves: ryuoCpuMoves, readOut: readOut.snapshot(), partnerHelp: partnerHelp.snapshot(), study: opponentMemory.snapshot(), climax: climax.snapshot(), rare: rareMoves.snapshot() }),
  });
}

function restoreLearningSettings(snapshot: { [key: string]: any }) {
  const savedRyuo = snapshot.ryuoGame;
  const savedEvent = tournamentEventOf(savedRyuo?.event);
  const restoredRyuo: RyuoGame | null = snapshot.matchKind === "tournament" && savedRyuo
    && typeof savedRyuo.opponentId === "string" && tournamentSeasonOf({ opponentId: "", label: "", event: savedEvent })?.players?.[savedRyuo.opponentId]
    ? {
      opponentId: savedRyuo.opponentId,
      label: typeof savedRyuo.label === "string" ? savedRyuo.label : "",
      outcome: savedRyuo.outcome === "win" || savedRyuo.outcome === "loss" ? savedRyuo.outcome : undefined,
      replay: savedRyuo.replay === true,
      event: savedEvent,
      stage: savedRyuo.stage && typeof savedRyuo.stage === "object" && ["plain", "big", "title"].includes(savedRyuo.stage.weight)
        ? savedRyuo.stage
        : null,
      day: savedRyuo.stage?.twoDay ? normalizeDay(savedRyuo.day) : undefined,
      practice: savedRyuo.practice === true,
      pair: savedEvent === "pair" ? pairMatch.restoreGame(savedRyuo.pair) : undefined,
    }
    : null;
  matchKind.value = snapshot.matchKind === "learning" ? "learning" : restoredRyuo ? "tournament" : "normal";
  ryuoGame.value = restoredRyuo;
  const savedCounter = snapshot.ryuoCounter;
  ryuoCounter.value = matchKind.value === "learning" && savedCounter && typeof savedCounter.opponentId === "string"
    && (savedCounter.event === "meijin" ? meijinSeason.value : ryuoSeason.value)?.players?.[savedCounter.opponentId]
    ? { event: savedCounter.event === "meijin" ? "meijin" : "ryuo", opponentId: savedCounter.opponentId, label: String(savedCounter.label ?? ""), key: String(savedCounter.key ?? "") }
    : null;
  lesson.restore(matchKind.value === "learning" ? snapshot.lesson : null);
  // 保存時の開始局面で棋譜を再生する。不正なSFENは復元全体を取り消す。
  const startSfen = typeof snapshot.startSfen === "string" ? snapshot.startSfen : props.initialSfen;
  createGameRecord(startSfen);
  matchInitialSfen.value = startSfen;
  const learning = snapshot.learning && typeof snapshot.learning === "object" ? snapshot.learning : {};
  const text = (value: unknown) => typeof value === "string" ? value : "";
  learningStartType.value = ["standard", "handicap", "formation"].includes(learning.startType)
    ? learning.startType
    : "standard";
  learningHandicapId.value = LEARNING_HANDICAPS.some(({ id }) => id === learning.handicapId)
    ? learning.handicapId
    : "bishop";
  learningHandicapGiver.value = learning.handicapGiver === "player" ? "player" : "cpu";
  learningPlayerStrategy.value = text(learning.playerStrategy);
  learningPlayerCastle.value = text(learning.playerCastle);
  learningOpponentStrategy.value = text(learning.opponentStrategy);
  learningOpponentCastle.value = text(learning.opponentCastle);
  learningHintLimit.value = normalizeAssistLimit(learning.hintLimit);
  learningUndoLimit.value = normalizeAssistLimit(learning.undoLimit);
  learningStartLabel.value = text(learning.startLabel);
  attackGuideEnabled.value = learning.attackGuide === true;
  // 保存のない以前の対局でも、学習対局の既定どおりオンにする。
  movementArrowsEnabled.value = learning.movementArrows !== false;
  tutorialMatch.value = matchKind.value === "learning" ? restoredTutorialMatch(snapshot.tutorial) : null;
  settingsBeforeTutorial = tutorialMatch.value && snapshot.settingsBeforeTutorial && typeof snapshot.settingsBeforeTutorial === "object"
    ? snapshot.settingsBeforeTutorial
    : null;
  const measure = matchKind.value === "normal" && normalizedMode.value === "cpu" ? restoredMeasureState(snapshot.measure) : null;
  measureMode.value = Boolean(measure);
  measureCarry.value = measure?.carry ?? null;
  measureWelcome.value = measure?.welcome ?? "";
  measurePriorState.value = measure?.prior ?? null;
  settingsBeforeMeasure = measure?.settingsBefore ?? null;
  researchMatch.value = matchKind.value === "normal" ? restoredResearchMatch(snapshot.research) : null;
}

function restoredResearchMatch(value: unknown): typeof researchMatch.value {
  if (!value || typeof value !== "object") return null;
  const { researchId, path, startSfen } = value as { [key: string]: unknown };
  if (typeof researchId !== "string" || typeof startSfen !== "string" || !Array.isArray(path) || !path.every(Number.isInteger)) return null;
  return { researchId, path: path as number[], startSfen };
}

function restoredTutorialMatch(value: unknown): typeof tutorialMatch.value {
  if (!value || typeof value !== "object") return null;
  const { lessonId, playerColor, report } = value as { [key: string]: any };
  // レッスンがあるかは教室の画面が確かめる。ここで教室のデータを読むと、最初に読むJSが重くなる。
  if (typeof lessonId !== "string" || !/^[\w-]{1,40}$/.test(lessonId)) return null;
  const color = playerColor === "white" ? "white" : "black";
  const validReport = report && typeof report === "object" && ["win", "lose", "draw"].includes(report.outcome)
    ? {
      lessonId,
      outcome: report.outcome as TutorialMatchReport["outcome"],
      reason: typeof report.reason === "string" ? report.reason.slice(0, 40) : "",
      assistsUsed: Number.isFinite(report.assistsUsed) ? Math.max(0, Math.trunc(report.assistsUsed)) : 0,
    }
    : null;
  return { lessonId, playerColor: color, report: validReport };
}

function restoredCpuOpeningPlan(value: unknown): typeof cpuOpeningPlan {
  if (!value || typeof value !== "object") return null;
  const { strategyId, castleId, label, adaptCastle, adaptStrategy, castleStance, exchangeHandled, switchedFrom } = value as { [key: string]: unknown };
  if (typeof strategyId !== "string" || typeof castleId !== "string" || typeof label !== "string") return null;
  if (strategyId && !OPENING_STRATEGIES.some(({ id }) => id === strategyId)) return null;
  if (castleId && !OPENING_CASTLES.some(({ id }) => id === castleId)) return null;
  if (!strategyId && !castleId) return null;
  // 相手に合わせた囲いの組み替えや角換わりへの切り替えの状態も、作戦と一緒に戻す。
  return {
    strategyId,
    castleId,
    label: label.slice(0, 80),
    adaptCastle: adaptCastle === true,
    adaptStrategy: adaptStrategy === true,
    castleStance: castleStance === "static" || castleStance === "ranging" ? castleStance : undefined,
    exchangeHandled: exchangeHandled === true,
    switchedFrom: typeof switchedFrom === "string" ? switchedFrom.slice(0, 40) : undefined,
  };
}

function discardPersistedMatch() {
  clearMatchSnapshot(matchStorage, matchStorageKey);
}

/**
 * 保存した対局を復元する。中断した対局は、ホームの「対局を再開」が押されるまで復元せず、再開の案内だけを出す。
 */
function restorePersistedMatch({ resume = false } = {}): boolean {
  const snapshot = loadMatchSnapshot(matchStorage, matchStorageKey, {
    initialSfen: props.initialSfen,
    mode: normalizedMode.value,
    allowLocal: props.showHome,
  });
  if (!snapshot) return false;
  if (snapshot.suspended === true && props.showHome && !resume) {
    const savedRyuo = snapshot.matchKind === "tournament" ? snapshot.ryuoGame : null;
    suspendedMatch.value = {
      moves: Array.isArray(snapshot.moves) ? snapshot.moves.length : 0,
      ryuoOpponentId: typeof savedRyuo?.opponentId === "string" ? savedRyuo.opponentId : null,
      event: tournamentEventOf(savedRyuo?.event),
    };
    return false;
  }
  restoringSavedMatch = true;
  try {
    if (
      !Array.isArray(snapshot.moves)
      || snapshot.moves.length > 1000
      || snapshot.moves.some((move: unknown) => typeof move !== "string" || move.length > 8)
    ) throw new Error("保存棋譜が不正です。");
    const moves = snapshot.moves as string[];
    freeOpponent.value = snapshot.mode === "local" ? "local" : "cpu";
    restoreLearningSettings(snapshot);
    const { nextRecord, nextFormationState } = recordAndFormationsFromMoves(
      matchInitialSfen.value,
      moves,
      hiraganaFormationMaster,
    );
    const restoredResult = persistedResult(snapshot.result, moves, nextRecord.position.sfen);
    if (snapshot.active !== true && !restoredResult) throw new Error("保存された対局状態が不正です。");

    record.value = nextRecord;
    moveHistory = [...moves];
    formationState.value = nextFormationState;
    currentSfen.value = nextRecord.position.sfen;
    lastMove.value = moves.at(-1) ?? "";
    activePlayerColor.value = snapshot.activePlayerColor === "white" ? "white" : "black";
    boardFlipOverride.value = snapshot.boardFlipOverride === true;
    selectedPlayerColor.value = snapshot.selectedPlayerColor === "white"
      ? "white"
      : activePlayerColor.value;
    searchNodes.value = normalizeNodes(snapshot.searchNodes);
    cpuBrain.value = snapshot.cpuBrain === "reason" ? "reason" : "engine";
    reasonLevel.value = normalizeReasonLevel(snapshot.reasonLevel);
    cpuStrategy.value = typeof snapshot.cpuStrategy === "string" ? snapshot.cpuStrategy : "random";
    cpuDetailedStrategy.value = typeof snapshot.cpuDetailedStrategy === "string"
      ? snapshot.cpuDetailedStrategy
      : "ibisha";
    cpuDetailedCastle.value = typeof snapshot.cpuDetailedCastle === "string"
      ? snapshot.cpuDetailedCastle
      : "funagakoi";
    cpuFirstMove.value = typeof snapshot.cpuFirstMove === "string" ? snapshot.cpuFirstMove : "random";
    cpuBishopPreference.value = [
      "", "open", "open-close", "exchange", "invite-exchange", "closed",
    ].includes(snapshot.cpuBishopPreference)
      ? snapshot.cpuBishopPreference
      : "";
    cpuRookPreference.value = ["", "rook-pawn", "static", "ranging", "adaptive"].includes(snapshot.cpuRookPreference)
      ? snapshot.cpuRookPreference
      : "";
    cpuTempoPreference.value = ["", "balanced", "aggressive", "patient", "castle-first", "attack-first"].includes(snapshot.cpuTempoPreference)
      ? snapshot.cpuTempoPreference
      : "";
    cpuStrategyDetailsOpen.value = snapshot.cpuStrategyDetailsOpen === true;
    cpuOpeningPlan = restoredCpuOpeningPlan(snapshot.cpuOpeningPlan);
    cpuBlunderPlies = Array.isArray(snapshot.cpuBlunderPlies)
      ? snapshot.cpuBlunderPlies.filter((ply: unknown) => Number.isInteger(ply) && (ply as number) >= 0 && (ply as number) < moves.length)
      : [];
    cpuHumanBlunders = normalizeHumanBlunders(snapshot.cpuHumanBlunders, moves.length);
    cpuNotes = normalizeCpuNotes(snapshot.cpuNotes, moves.length);
    coachLevel.value = ["off", "encourage", "detailed"].includes(snapshot.coachLevel)
      ? snapshot.coachLevel
      : "detailed";
    selectedStrategy.value = typeof snapshot.selectedStrategy === "string"
      ? snapshot.selectedStrategy
      : "";
    selectedCastle.value = typeof snapshot.selectedCastle === "string" ? snapshot.selectedCastle : "";
    castleAuto.value = snapshot.castleAuto === true && Boolean(selectedCastle.value);
    castleAdviceAsked.value = Array.isArray(snapshot.castleAdviceAsked) ? snapshot.castleAdviceAsked.filter((item: unknown) => typeof item === "string") : [];
    hintsRemaining.value = savedMatchNumber(snapshot.hintsRemaining, matchHintAllowance(), 0, matchHintAllowance());
    undosRemaining.value = savedMatchNumber(snapshot.undosRemaining, matchUndoAllowance(), 0, matchUndoAllowance());
    openingGuideStartedAtPly.value = savedMatchNumber(snapshot.openingGuideStartedAtPly, 0, 0, moves.length);
    openingGuideDetourCount.value = savedMatchNumber(snapshot.openingGuideDetourCount, 0, 0, 3);
    openingGuideAbandoned.value = snapshot.openingGuideAbandoned === true;
    openingPlanCompletionLocked.value = snapshot.openingPlanCompletionLocked === true;
    strategyCompletionLocked.value = snapshot.strategyCompletionLocked === true;
    castleCompletionLocked.value = snapshot.castleCompletionLocked === true;
    castleNearCompletionHandled.value = typeof snapshot.castleNearCompletionHandled === "string"
      ? snapshot.castleNearCompletionHandled
      : "";
    strategyNearCompletionHandled.value = typeof snapshot.strategyNearCompletionHandled === "string"
      ? snapshot.strategyNearCompletionHandled
      : "";
    coachAdviceHistory = normalizeCoachAdviceHistory(snapshot.coachAdviceHistory, moves.length);
    highlights.restore(snapshot.highlights, moves.length);
    greeting.restore(snapshot.greeting, moves.length);
    result.value = restoredResult;
    resultDialogOpen.value = Boolean(restoredResult);
    matchStarted.value = true;
    pregameOpen.value = false;
    homeOpen.value = false;
    active.value = snapshot.active === true && !restoredResult;
    thinking.value = false;
    guideText.value = coachLevel.value === "off" ? "" : "さっきの局面から再開したよ！";
    if (matchKind.value === "tournament" && ryuoGame.value) {
      // 封じ手の休憩の途中なら、まとめから(④まで進んでいたら④から)出す(docs/design/seal-break-design.mdの3章)。
      sealMorning.value = false;
      if (ryuoGame.value.day?.seal?.pending) {
        const step = resumeSealBreakStep(ryuoGame.value.day.sealBreak);
        ryuoGame.value = { ...ryuoGame.value, day: { ...ryuoGame.value.day, sealBreak: step } };
      }
      matchClock.restore(snapshot.matchClock, tournamentTimeControl({ event: tournamentEventOf(ryuoGame.value.event), season: tournamentSeasonOf(ryuoGame.value) }));
      startPresence({ greet: false });
    } else matchClock.clear();
    resetTipMoments();
    restoreMatchTally(snapshot.tally, moves.length);
    return true;
  } catch {
    discardPersistedMatch();
    return false;
  } finally {
    restoringSavedMatch = false;
  }
}

function displayCoachAdvice(advice: {
  key: string;
  text: string;
  reason?: string;
  reasonDex?: ReasonDex;
  topic?: string;
  sfen?: string;
  ply?: number;
  speaker?: string;
}): boolean {
  if (!shouldDisplayCoachAdvice({
    advice,
    review: reviewMode.value,
    currentSfen: currentSfen.value,
    moveCount: moveCount.value,
    lastShownAt: coachAdviceLastShownAt.get(advice.key),
    // いま出ている助言が過ぎた局面の話なら、繰り返しでも新しい局面の助言に替える(11-5)。
    displayed: coachAdviceScheduler.displayed(),
  })) return false;
  coachAdviceLastShownAt.set(advice.key, moveCount.value);
  if (advice.topic) advisedCoachTopics.add(advice.topic);
  displayingStructuredCoachAdvice = true;
  settingStructuredAdvice = true;
  try {
    // 話す人(相棒なら名前と顔を出す。やこび姫ならnull)。
    adviceSpeaker.value = advice.speaker ?? null;
    currentAdviceKey.value = advice.key;
    currentAdviceReason.value = advice.reason ?? "";
    currentAdviceDex.value = advice.reasonDex ?? null;
    guideText.value = advice.text;
  } finally {
    displayingStructuredCoachAdvice = false;
    settingStructuredAdvice = false;
  }
  // 相棒の一言は、名前を添えて「さっきの話」に残し、文の頭だけ声を鳴らす(docs/design/jantama-reference-design.mdの11章)。
  if (advice.speaker) speakPartner(advice.speaker, advice.text);
  const talk = advice.speaker ? `${partnerEntry(advice.speaker).short}「${advice.text}」` : advice.text;
  if (!reviewMode.value) recentTalk.value = addRecentTalk(recentTalk.value, { ply: moveCount.value, text: talk });
  if (
    !reviewMode.value && typeof advice.sfen === "string"
    && typeof advice.ply === "number" && Number.isInteger(advice.ply) && advice.ply >= 0
  ) {
    coachAdviceHistory = recordCoachAdvice(coachAdviceHistory, advice as RecordedCoachAdvice);
    persistMatchState();
  }
  return true;
}

const coachAdviceScheduler = createCoachAdviceScheduler({ display: displayCoachAdvice });

/**
 * 助言を順番待ちに出す。atは、その助言を読んだ局面(裏の読みの結果を出すとき)。省くと今の局面。
 * 読み終える前に盤が進んだ助言は、読んだ局面の印のまま渡すので、順番待ちと表示の前の確かめで捨てられる
 * (前は出すときの局面の印を付けていたので、1つ前の局面の助言が、新しい局面の話として出ていた。11-5)。
 */
function showCoachAdvice(
  advice?: {
    key: string; text: string; reason?: string; reasonDex?: ReasonDex; topic?: string;
    speaker?: string; lead?: string; evalText?: string;
  } | null,
  at?: { sfen: string; ply: number },
) {
  // 封じ手のあと(休憩・2日目の朝)は、封じ手の前の局面の助言を出さない(docs/design/seal-break-design.mdの2-2)。
  if (advice && sealPending.value) return;
  // 読み切り中は、始めの1行のほかは黙る(docs/design/read-out-design.mdの3章)。
  if (advice && readOut.quiet.value && advice.key !== READ_OUT_START_KEY) return;
  coachAdviceScheduler.present(advice ? {
    ...withPartnerVoice(advice),
    sfen: at?.sfen ?? currentSfen.value,
    ply: at?.ply ?? moveCount.value,
  } : advice);
}

/**
 * CPUが指した直後に、CPUの読みの評価値から形勢の一言を出す。出したらtrue。
 * 詳しい助言では、詰みの評価からは出さない(falseを返す)。CPUの読みは強さに合わせて浅く、指した手が読みの最善とも
 * 限らないので、手数がずれる(1手詰めがあるのに「3手詰め」など)。詰みは、プレイヤーの手番に読み直した助言で言う。
 */
function updateCoachAdvice(
  cpuScore?: { type: "cp" | "mate"; value: number },
  moveFeedback?: { key: string; text: string } | null,
): boolean {
  const cpuColor = humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK;
  const score = scoreForPlayer(cpuScore, cpuColor, humanColor.value, 1);
  playerTurnScore = score;
  playerTurnScoreHistoryLength = score ? moveHistory.length : -1;
  // 詳しい助言では、このあと助言の読みでもう一度評価するので、浅いCPUの評価値は表情と中継に使わない(バーが跳ねないように)。
  if (coachLevel.value === "encourage") notePresenceScore(score);
  if (coachLevel.value === "off") {
    guideText.value = "";
    return true;
  }
  if (moveFeedback) {
    showCoachAdvice(moveFeedback);
    return true;
  }
  if (coachLevel.value === "detailed" && score?.type === "mate") return false;
  const opponentColor = humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK;
  const playerFormations = formationNamesForColor(currentSfen.value, humanColor.value);
  const advice = getCoachAdvice({
    level: coachLevel.value,
    score,
    moveCount: moveCount.value,
    inCheck: isSideToMoveInCheck(currentSfen.value),
    opponentFormations: formationNamesForColor(currentSfen.value, opponentColor),
    playerFormations,
    advisedTopics: advisedCoachTopics,
    materialBalance: playerMaterialBalance(),
  });
  showCoachAdvice(advice);
  return true;
}

/** プレイヤーから見た駒の損得(図鑑のAI用の駒の値段。「駒の損得」の札と同じ数え方)。形勢の一言の方針と封じ手の札に使う。 */
function playerMaterialBalance() {
  const totals = materialBalance(currentSfen.value, matchInitialSfen.value);
  return humanColor.value === Color.WHITE ? totals.white - totals.black : totals.black - totals.white;
}

function currentEnginePosition() {
  const base = matchInitialSfen.value === STANDARD_SFEN ? "startpos" : matchInitialSfen.value;
  return `${base}${moveHistory.length ? ` moves ${moveHistory.join(" ")}` : ""}`;
}

/** CPUの「見落とし」判定用に、通常探索の直後へ直列で行う追加探索。 */
function cpuOversightVerifier(enginePosition: string, isCurrent: () => boolean) {
  return async (searchMoves: string[], nodes: number) => {
    if (!engine || !isCurrent()) return undefined;
    engine.applyStrengthOptions({ multiPv: searchMoves.length });
    engine.setPosition(enginePosition);
    return engine.go({ nodes, maxTimeMs: 3000, searchMoves });
  };
}

/** CPUの危険の見積もり用に、候補手の先の局面を読む追加探索。通常探索の直後へ直列で行う。 */
function cpuRiskProbe(enginePosition: string, isCurrent: () => boolean) {
  return async (moves: string[], { nodes, multiPv }: { nodes: number, multiPv: number }) => {
    if (!engine || !isCurrent()) return undefined;
    engine.applyStrengthOptions({ multiPv });
    engine.setPosition(`${enginePosition}${enginePosition.includes(" moves ") ? "" : " moves"} ${moves.join(" ")}`);
    return engine.go({ nodes, maxTimeMs: 1500 });
  };
}

async function analyzeCoachPosition(nodes: number, maxTimeMs: number, multiPv = 1) {
  if (!engine) return [];
  const positionKey = currentEnginePosition();
  const cached = positionAnalysisCache.get(positionKey, { nodes, multiPv });
  if (cached) return cached;
  engine.setPosition(positionKey);
  engine.applyStrengthOptions({ multiPv });
  const { value: analysis, interrupted } = await assistSearchControl.run(
    () => engine!.go({ nodes, maxTimeMs }),
  );
  if (interrupted) return [];
  // 止めた探索の浅い候補が混じると、最善手より評価の高い候補が出る。同じ物差しの候補にそろえる。
  const candidates = multiPv > 1
    ? settleMultiPvCandidates(analysis.candidates, analysis.completedCandidates ?? [])
    : analysis.candidates;
  positionAnalysisCache.set(positionKey, candidates, { nodes, multiPv });
  return candidates;
}

/**
 * 悪手判定の読み。着手の前後の局面を、同じ深さ(getMoveJudgeSearchSettings)で読む。
 * 着手前の局面は、プレイヤーの手番の間に読んでおく(moveJudgeBefore)。間に合わなかったときは、
 * 着手後の局面と一緒に、相手の思考時間として読む。
 */
let moveJudgeBefore: { positionKey: string; score?: EngineEvaluation; pv?: string[] } | undefined;
function enginePositionAt(ply: number) {
  const base = matchInitialSfen.value === STANDARD_SFEN ? "startpos" : matchInitialSfen.value;
  const moves = moveHistory.slice(0, ply);
  return `${base}${moves.length ? ` moves ${moves.join(" ")}` : ""}`;
}
async function judgeSearch(positionKey: string): Promise<{ score?: EngineEvaluation; pv: string[] }> {
  if (!engine) return { pv: [] };
  const settings = getMoveJudgeSearchSettings(props.mobile || boardLayout.value === "portrait");
  engine.setPosition(positionKey);
  engine.applyStrengthOptions({ multiPv: 1 });
  const search = await engine.go({ nodes: settings.nodes, maxTimeMs: settings.maxTimeMs });
  const best = search.candidates.find((candidate) => candidate.rank === 1);
  return { score: best?.score as EngineEvaluation | undefined, pv: best?.pv ?? [] };
}
/** プレイヤーの手番の間に、着手前の局面を悪手判定の深さで読んでおく。詳しい助言のときだけ。 */
function scheduleMoveJudgeBaseline() {
  if (
    !engine || !engineReady.value || !active.value || reviewMode.value
    || normalizedMode.value !== "cpu" || coachLevel.value !== "detailed"
    || record.value.position.color !== humanColor.value || pairMatch.mateTurn.value
  ) return;
  const historyLength = moveHistory.length;
  const positionKey = currentEnginePosition();
  if (moveJudgeBefore?.positionKey === positionKey) return;
  const stale = () => (
    !active.value || reviewMode.value || moveHistory.length !== historyLength
    || record.value.position.color !== humanColor.value
  );
  dedicatedCoachQueue = dedicatedCoachQueue
    .catch(() => undefined)
    .then(async () => {
      if (stale()) return;
      const { value: search, interrupted } = await assistSearchControl.run(() => judgeSearch(positionKey));
      if (interrupted || stale()) return;
      moveJudgeBefore = { positionKey, score: scoreForPlayer(search.score, humanColor.value, humanColor.value), pv: search.pv };
      void rareMoves.read(historyLength, moveJudgeBefore.score);
    })
    .catch(() => undefined);
}
/**
 * 直前のプレイヤーの着手を、悪手判定の深さで読んで評価する(CPUの手番の、CPUの探索の直前に呼ぶ)。
 * 返す評価値は、どちらもプレイヤー視点。読めなかったときはnull。
 */
async function judgePlayerMove(isCurrent: () => boolean) {
  if (!engine || !engineReady.value || coachLevel.value !== "detailed" || moveHistory.length < 1) return null;
  const beforeKey = enginePositionAt(moveHistory.length - 1);
  const afterKey = currentEnginePosition();
  const sideAfter = record.value.position.color;
  let before = moveJudgeBefore?.positionKey === beforeKey ? moveJudgeBefore.score : undefined;
  // 指す前の読み筋(最善手から)。見逃し(N4)で、指す前にあった手を言うのに使う。
  let beforePv = moveJudgeBefore?.positionKey === beforeKey ? moveJudgeBefore.pv ?? [] : [];
  if (!before) {
    const beforeSearch = await judgeSearch(beforeKey);
    before = scoreForPlayer(beforeSearch.score, reverseColor(sideAfter), humanColor.value);
    beforePv = beforeSearch.pv;
    if (!isCurrent()) return null;
  }
  // 着手後の読み筋の1手目は、相手のいちばんの応手。悪手の理由を言うのに使う(coach-reason.mjs)。
  const afterSearch = await judgeSearch(afterKey);
  const after = scoreForPlayer(afterSearch.score, sideAfter, humanColor.value);
  if (!isCurrent() || !before || !after) return null;
  return { before, after, afterPv: afterSearch.pv, beforePv };
}

/** この対局の、ply手目まで指した局面。 */
function sfenAtPly(ply: number) {
  const replay = createGameRecord(matchInitialSfen.value);
  for (const usi of moveHistory.slice(0, ply)) appendUsiMove(replay, usi);
  return replay.position.sfen;
}

/** ply手目まで指した局面で、いくつかの手を並べて読む(神の一手の判定)。相手の思考時間として、めったにない手でだけ読む。 */
async function readMovesSideBySide(ply: number, moves: string[]) {
  if (!engine || !engineReady.value) return [];
  engine.setPosition(enginePositionAt(ply));
  engine.applyStrengthOptions({ multiPv: moves.length });
  const search = await engine.go({ ...getRareMoveSearchSettings(props.mobile || boardLayout.value === "portrait"), searchMoves: moves });
  return settleMultiPvCandidates(search.candidates, search.completedCandidates ?? []).map(({ move, score }) => ({ move, score: score as EngineEvaluation }));
}

async function analyzeOpeningFollowupPosition() {
  const settings = getOpeningFollowupSearchSettings(
    props.mobile || boardLayout.value === "portrait",
  );
  return analyzeCoachPosition(settings.nodes, settings.maxTimeMs, settings.multiPv);
}

function resetOpeningGuideSafety() {
  openingGuideSafetyGeneration += 1;
  openingGuideSafetyLoading.value = false;
  openingGuideDecision.value = null;
  openingGuideDetourCandidates.value = [];
}

function scheduleOpeningGuideSafety() {
  const generation = ++openingGuideSafetyGeneration;
  openingGuideSafetyLoading.value = false;
  openingGuideDecision.value = null;
  openingGuideDetourCandidates.value = [];
  if (
    !active.value || reviewMode.value || normalizedMode.value !== "cpu"
    || record.value.position.color !== humanColor.value || pairMatch.mateTurn.value
    || openingGuideAbandoned.value
    || rangingRookChoiceRequired.value
    || nearCompletionChoiceRequired.value
    || (!selectedStrategy.value && !selectedCastle.value)
  ) return;

  // 完成後は候補手表示へ完全に移行し、序盤計画・寄り道判定へ戻さない。
  if (openingPlanComplete.value) return;

  const playerIsBlack = humanColor.value === Color.BLACK;
  const playerMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
  const opponentMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack);
  const legalMoves = enumerateLegalMoves(record.value.position).map(({ usi }) => usi);
  const interruption = openingPlanInterruption({
    completedPhases: {
      strategy: strategyCompletionLocked.value,
      castle: castleCompletionLocked.value,
    },
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    opponentMoves,
    moveHistory,
    detectedFormations: formationNamesForColor(currentSfen.value, humanColor.value),
    opponentFormations: formationNamesForColor(
      currentSfen.value,
      humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK,
    ),
    currentSfen: currentSfen.value,
    legalMoves,
  });
  if (interruption) {
    if (interruption.requiresReselection) {
      if (interruption.clearStrategy) selectedStrategy.value = "";
      if (interruption.clearCastle) selectedCastle.value = "";
    } else {
      const fallback = OPENING_STRATEGIES.find(({ id }) => id === interruption.fallbackStrategyId);
      selectedStrategy.value = fallback?.guideSelectable === false ? "" : interruption.fallbackStrategyId;
    }
    openingPlanCompletionLocked.value = false;
    if (interruption.clearStrategy) strategyCompletionLocked.value = false;
    if (interruption.clearCastle) castleCompletionLocked.value = false;
    openingGuideStartedAtPly.value = moveHistory.length;
    openingGuideDetourCount.value = 0;
    openingGuideUnsafeTurns.value = 0;
    openingGuideAbandoned.value = false;
    castleSuggestions.value = "castleSuggestions" in interruption
      ? interruption.castleSuggestions
      : [];
    strategySuggestions.value = "strategySuggestions" in interruption
      ? interruption.strategySuggestions
      : [];
    guideText.value = coachLevel.value === "off" ? "" : interruption.message;
    if (selectedStrategy.value || selectedCastle.value) scheduleOpeningGuideSafety();
    return;
  }

  const branchMessage = openingPlanBranchMessage({
    strategyId: selectedStrategy.value,
    color: playerIsBlack ? "black" : "white",
    playedMoves: playerMoves,
    opponentMoves,
  });
  if (
    branchMessage
    && branchMessage !== openingGuideBranchNotice.value
    && coachLevel.value !== "off"
  ) {
    openingGuideBranchNotice.value = branchMessage;
    openingGuideBranchNoticePly.value = moveHistory.length;
    guideText.value = branchMessage;
  }

  const urgent = openingUrgentResponse({
    strategyId: selectedStrategy.value,
    color: humanColor.value === Color.BLACK ? "black" : "white",
    moveHistory,
    legalMoves,
  });
  if (urgent) {
    openingGuideDecision.value = { ...urgent, source: "urgent" };
    if (coachLevel.value !== "off") guideText.value = urgent.reason;
    return;
  }

  const plannedOptions = openingPlanCandidates.value;
  const planned = plannedOptions[0] ?? null;
  const planBlocked = plannedOptions.length === 0 && !openingPlanSettled.value;
  if (!planned && !planBlocked) return;
  if (!engineReady.value || !engine) {
    if (planned) openingGuideDecision.value = { ...planned, source: "plan" };
    return;
  }

  const historyLength = moveHistory.length;
  openingGuideSafetyLoading.value = true;
  dedicatedCoachQueue = dedicatedCoachQueue
    .catch(() => undefined)
    .then(async () => {
      if (
        generation !== openingGuideSafetyGeneration || !active.value || reviewMode.value
        || moveHistory.length !== historyLength
        || record.value.position.color !== humanColor.value
      ) return;
      const settings = getOpeningGuideSafetySearchSettings(
        props.mobile || boardLayout.value === "portrait",
      );
      let candidates = await analyzeCoachPosition(
        settings.nodes,
        settings.maxTimeMs,
        settings.multiPv,
      );
      if (
        generation !== openingGuideSafetyGeneration || !active.value || reviewMode.value
        || moveHistory.length !== historyLength
        || record.value.position.color !== humanColor.value
      ) return;
      // 戦法と囲いを評価値で比べるため、上位候補に入らなかった各フェーズの先頭の予定手も評価する。
      const unscoredPlans = ["strategy", "castle"]
        .filter((phase) => !plannedOptions.some((option) => (
          option.phase === phase && candidates.some(({ move }) => move === option.usi)
        )))
        .map((phase) => plannedOptions.find((option) => option.phase === phase)?.usi)
        .filter((usi): usi is string => Boolean(usi));
      if (unscoredPlans.length) {
        engine!.setPosition(currentEnginePosition());
        engine!.applyStrengthOptions({ multiPv: unscoredPlans.length });
        const { value: forced, interrupted } = await assistSearchControl.run(
          () => engine!.go({
            nodes: settings.forcedNodes,
            maxTimeMs: settings.forcedMaxTimeMs,
            searchMoves: unscoredPlans,
          }),
        );
        if (interrupted) return;
        const forcedCandidates = forced.candidates
          .filter(({ move }) => unscoredPlans.includes(move) && !candidates.some((entry) => entry.move === move))
          .sort((left, right) => left.rank - right.rank);
        candidates = [
          ...candidates,
          ...forcedCandidates.map((candidate, index) => ({
            ...candidate,
            rank: settings.multiPv + index + 1,
          })),
        ];
      }
      if (
        generation !== openingGuideSafetyGeneration || !active.value || reviewMode.value
        || moveHistory.length !== historyLength
        || record.value.position.color !== humanColor.value
      ) return;
      const playerMoves = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
      const compatibleCandidates = filterOpeningCompatibleCandidates({
        strategyId: selectedStrategy.value,
        color: playerIsBlack ? "black" : "white",
        playedMoves: playerMoves,
        plannedMoves: plannedOptions,
        candidates,
      });
      const phaseOfPlan = (usi: string | null) => (
        plannedOptions.find((option) => option.usi === usi)?.phase ?? planned?.phase
      );
      const bestPlanUsi = selectBestOpeningPlan(plannedOptions, compatibleCandidates);
      const choice: { usi: string; source: "plan" | "ai"; scoreLoss?: number } | null | undefined = plannedOptions.length
        ? chooseAdaptiveOpeningMove(
            plannedOptions,
            compatibleCandidates,
            (usi: string | null) => openingGuideScoreLossLimit(selectedStrategy.value, phaseOfPlan(usi)),
          )
        : compatibleCandidates
            .filter(({ rank, move }) => Number.isInteger(rank) && typeof move === "string")
            .sort((left, right) => left.rank - right.rank)
            .map(({ move }) => ({ usi: move, source: "ai" as const }))[0];
      if (!choice) return;
      if (
        castleGuidePhaseActive.value
        && (planned?.phase === "castle" || planBlocked)
        && openingGuideUnsafeCountedPly !== historyLength
      ) {
        openingGuideUnsafeCountedPly = historyLength;
        openingGuideUnsafeTurns.value = choice.source === "ai" ? openingGuideUnsafeTurns.value + 1 : 0;
        if (openingGuideUnsafeTurns.value >= OPENING_GUIDE_MAX_UNSAFE_TURNS) {
          abandonCastleGuide("安全に囲いを進める手が続けて見つからなかったよ！");
          return;
        }
      }
      openingGuideDecision.value = {
        usi: choice.usi,
        source: choice.source,
        phase: plannedOptions.find(({ usi }) => usi === choice.usi)?.phase ?? planned?.phase,
      };
      // 危険な定跡手として示すのは、戦法・囲いのうち評価を比べて選んだ予定手。
      const unsafePlanUsi = bestPlanUsi ?? planned?.usi;
      if (choice.source === "ai" && unsafePlanUsi) {
        openingGuideDetourCandidates.value = openingDetourArrowCandidates(
          unsafePlanUsi,
          compatibleCandidates,
          3,
        ).map(({ usi, source, score }) => ({
          usi,
          guideKind: source === "unsafe-plan" ? "unsafe-plan" : "ai",
          score: hintScoreForArrow(score),
        }));
      }
      if (
        choice.source === "ai"
        && coachLevel.value !== "off"
        && openingGuideBranchNoticePly.value !== historyLength
      ) {
        if (planBlocked || !unsafePlanUsi) {
          guideText.value = `すぐには予定の形へ進めないね！ まずは${formatHintMove(choice.usi, currentSfen.value)}で整えよう！`;
        } else {
          const plannedText = formatHintMove(unsafePlanUsi, currentSfen.value);
          const scoreLoss = typeof choice.scoreLoss === "number" && Number.isFinite(choice.scoreLoss)
            ? choice.scoreLoss
            : undefined;
          const riskText = scoreLoss !== undefined
            ? `AI最善手より評価が約${(scoreLoss / 100).toFixed(1)}点下がり`
            : "AIの上位候補にも入らず";
          guideText.value = `黄色の${plannedText}が定跡手だけど、今は${riskText}、駒損や攻め込みを許しちゃう危険があるよ！ 赤いAI候補3手から安全に寄り道しよう！`;
        }
      }
    })
    .catch(() => {
      if (planned && generation === openingGuideSafetyGeneration) {
        openingGuideDecision.value = { ...planned, source: "plan" };
      }
    })
    .finally(() => {
      if (generation === openingGuideSafetyGeneration) openingGuideSafetyLoading.value = false;
    });
}

function resetOpeningFollowup() {
  openingFollowupGeneration += 1;
  openingFollowupLoading = false;
  openingFollowupCandidates.value = [];
  openingFollowupRemaining.value = 0;
  openingFollowupStarted.value = false;
}

function scheduleOpeningFollowupCandidates() {
  if (
    !engineReady.value || !engine || !active.value || reviewMode.value
    || normalizedMode.value !== "cpu" || record.value.position.color !== humanColor.value || pairMatch.mateTurn.value
    || openingGuideAbandoned.value
    || !openingFollowupEligible.value || openingFollowupLoading
    || openingGuideSafetyLoading.value || openingGuideDecision.value
    || openingFollowupCandidates.value.length > 0
  ) return;
  if (!openingFollowupStarted.value) {
    openingFollowupStarted.value = true;
    openingFollowupRemaining.value = openingFollowupCount();
  }
  if (openingFollowupRemaining.value <= 0) return;

  const generation = openingFollowupGeneration;
  const historyLength = moveHistory.length;
  openingFollowupLoading = true;
  dedicatedCoachQueue = dedicatedCoachQueue
    .catch(() => undefined)
    .then(async () => {
      if (
        generation !== openingFollowupGeneration || !active.value || reviewMode.value
        || moveHistory.length !== historyLength
        || record.value.position.color !== humanColor.value
      ) return;
      // 自動表示は閃きと同じ3候補。閃き未満の負荷で、通常助言より深く読む。
      const candidates = await analyzeOpeningFollowupPosition();
      if (
        generation !== openingFollowupGeneration || !active.value || reviewMode.value
        || moveHistory.length !== historyLength
        || record.value.position.color !== humanColor.value
      ) return;
      const moves = getHintMoves({
        move: candidates.find(({ rank }) => rank === 1)?.move ?? "",
        candidates,
      }, 3);
      openingFollowupCandidates.value = moves.map(({ move, score }) => ({
        usi: move,
        score: hintScoreForArrow(score),
      }));
      openingFollowupRemaining.value -= 1;
      if (coachLevel.value !== "off") {
        guideText.value = "戦法完成だよ！ この先はAI候補3手を見せるね！";
      }
    })
    .catch(() => undefined)
    .finally(() => {
      if (generation === openingFollowupGeneration) openingFollowupLoading = false;
    });
}

function updateCoachAdviceFromPlayerScore(
  score?: { type: "cp" | "mate"; value: number },
  moveFeedback?: { key: string; text: string } | null,
  storeMoveBaseline = true,
  mateByChecks: boolean | null = null,
  at?: { sfen: string; ply: number },
) {
  if (storeMoveBaseline) {
    playerTurnScore = score;
    playerTurnScoreHistoryLength = score ? moveHistory.length : -1;
  }
  if (coachLevel.value !== "off" && !reviewMode.value) notePresenceScore(score);
  // 勝ちの詰みを最初に見つけた手数と手数(自分で詰ませたときのほめ言葉に使う)。詰みが消えたら忘れる。
  if (score?.type === "mate" && score.value > 0) mateRun ??= { ply: moveHistory.length, plies: score.value };
  else if (score) mateRun = null;
  if (coachLevel.value === "off") {
    guideText.value = "";
    return;
  }
  if (moveFeedback) {
    showCoachAdvice(moveFeedback, at);
    return;
  }
  const opponentColor = humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK;
  const playerFormations = formationNamesForColor(currentSfen.value, humanColor.value);
  const advice = getCoachAdvice({
    level: coachLevel.value,
    score,
    moveCount: moveCount.value,
    inCheck: isSideToMoveInCheck(currentSfen.value),
    opponentFormations: formationNamesForColor(currentSfen.value, opponentColor),
    playerFormations,
    advisedTopics: advisedCoachTopics,
    materialBalance: playerMaterialBalance(),
    mateByChecks,
  });
  showCoachAdvice(advice, at);
}

/**
 * エンジン所有権を持つ呼び出し元専用。待ち行列へは積まず、通常探索で連続王手詰みを調べる。
 */
async function engineMateCheck(
  sfen: string,
  options: { nodes: number; maxTimeMs: number; maxPly?: number },
): Promise<({ status: "mate"; plies: number } | { status: "no-mate" | "unknown" }) & {
  /** 読んだ局面のいちばんの手(手番側から見た評価)。相手の狙いを言うのに使う。 */
  best?: { move: string; score?: EngineEvaluation; pv: string[] };
}> {
  if (!engine || !engineReady.value) return { status: "unknown" };
  const maxPly = options.maxPly ?? 7;
  try {
    engine.setPosition(sfen);
    engine.applyStrengthOptions({ multiPv: 1 });
    const { value: search, interrupted } = await assistSearchControl.run(
      () => engine!.go({ nodes: options.nodes, maxTimeMs: options.maxTimeMs }),
    );
    if (interrupted) return { status: "unknown" };
    const best = search.candidates.find((candidate) => candidate.rank === 1);
    return {
      ...mateCheckResultFromCandidate(sfen, best, maxPly),
      best: best?.move ? { move: best.move, score: best.score as EngineEvaluation | undefined, pv: best.pv ?? [] } : undefined,
    };
  } catch {
    return { status: "unknown" };
  }
}

/** 局面を読み、手番の側の指したい手を並べる(相手の狙いと、相棒のここぞ)。 */
async function searchOpponentAim(sfen: string, { nodes, maxTimeMs, multiPv }: { nodes: number; maxTimeMs: number; multiPv: number }) {
  if (!engine) return { candidates: [], interrupted: false };
  engine.setPosition(sfen);
  engine.applyStrengthOptions({ multiPv });
  const { value, interrupted } = await assistSearchControl.run(() => engine!.go({ nodes, maxTimeMs }));
  return { candidates: value.candidates, interrupted };
}

/**
 * プレイヤーの手番に、局面を読み直して助言する。詳しい助言では、詰み筋・評価の崖・飛車の危機などの注意を出す。
 * riskOnly: CPU着手の直後に、すでに形勢の助言を出したとき。注意すべきことがあるときだけ出す。
 * ここで読んだ評価値は、悪手判定の基準(playerTurnScore)にはしない。悪手判定は、着手の前後をCPU本体の
 * 同じ深さの探索で比べるため、深さの違う評価値を混ぜると、悪手でない手を悪手と言ってしまう。
 */
async function updateDedicatedCoachAdvice(
  moveFeedback?: { key: string; text: string } | null,
  { riskOnly = false }: { riskOnly?: boolean } = {},
) {
  if (!engine || !active.value || reviewMode.value || coachLevel.value === "off") return;
  if (record.value.position.color !== humanColor.value || pairMatch.mateTurn.value) return;
  const analyzedHistoryLength = moveHistory.length;
  const analyzedSideToMove = record.value.position.color;
  // 読んだ局面。出すときに、この局面の印を付ける(読み終える前に盤が進んだら、出さずに捨てられる。11-5)。
  const analyzedAt = { sfen: currentSfen.value, ply: moveCount.value };
  const stillAnalyzedPosition = () => active.value && moveHistory.length === analyzedHistoryLength && currentSfen.value === analyzedAt.sfen;
  const budget = coachSearchBudget();
  const candidates = await analyzeCoachPosition(
    budget.nodes,
    budget.maxTimeMs,
    coachLevel.value === "detailed" ? 5 : 1,
  );
  if (!active.value || moveHistory.length !== analyzedHistoryLength) return;
  const normalizedCandidates = candidates.map((candidate) => ({
    ...candidate,
    score: scoreForPlayer(
      candidate.score,
      analyzedSideToMove,
      humanColor.value,
    ),
  }));
  let score = normalizedCandidates.find((candidate) => candidate.rank === 1)?.score;
  // 勝ちの詰みの読み筋が王手の連続か(「N手詰め」と言うのはそのときだけ)。
  const bestPv = candidates.find((candidate) => candidate.rank === 1)?.pv;
  let mateByChecks = score?.type === "mate" && score.value > 0
    ? mateLineByChecks(currentSfen.value, bestPv, score.value)
    : null;
  // 通常探索がまだmateを返していない明確な勝勢だけ、短時間の通常探索で再確認する。
  if (coachLevel.value === "detailed" && score?.type === "cp" && score.value >= 2500) {
    const mate = await engineMateCheck(currentSfen.value, {
      ...getMateCheckSearchSettings(props.mobile || boardLayout.value === "portrait"),
      maxPly: 7,
    });
    // 連続王手で詰むことを確かめた詰み。
    if (mate.status === "mate") {
      score = { type: "mate", value: mate.plies };
      mateByChecks = true;
    }
  }
  // 1手詰めは盤面から確かめられる。読みの手数より確かなので、こちらを使う(CPUの手のあとの「1手詰め」の知らせと食い違わないように)。
  if (coachLevel.value === "detailed" && findMateInOne(currentSfen.value)) {
    score = { type: "mate", value: 1 };
    mateByChecks = true;
  }
  if (standing30 === null && analyzedHistoryLength >= 30 && score?.type === "cp") standing30 = score.value;
  if (!active.value || moveHistory.length !== analyzedHistoryLength) return;
  const inCheck = isSideToMoveInCheck(currentSfen.value);
  const threatSfen = coachLevel.value === "detailed" && !inCheck
    ? flipSideToMove(currentSfen.value)
    : null;
  const mateThreatResult = threatSfen
    ? await engineMateCheck(threatSfen, {
        ...getMateCheckSearchSettings(props.mobile || boardLayout.value === "portrait"),
        maxPly: 7,
      })
    : null;
  // 詰めろの確かめのあいだにプレイヤーが指すと、読みは中断される(onPlayerMove)。そのときは、前の局面の助言を出さない。
  if (!stillAnalyzedPosition()) return;
  const mateThreat = mateThreatResult?.status === "mate";
  // 勝ちの詰みがあるときは、詰みの一言を何より先に出す(相手の詰めろや作戦の提案より大事)。
  const winningMate = coachLevel.value === "detailed" && score?.type === "mate" && score.value > 0;
  const bestMove = candidates.find((candidate) => candidate.rank === 1)?.move;
  // タイトル戦の封じ手予想は、この読みの最善手(控室の第1候補)。
  if (bestMove) roomPick = { ply: analyzedHistoryLength, move: bestMove };
  const riskAdvice = coachLevel.value === "detailed"
    ? getCandidateRiskAdvice(normalizedCandidates, {
        inCheck,
        mateThreat,
        mateThreatChecked: mateThreatResult !== null && mateThreatResult.status !== "unknown",
        moveCount: moveCount.value,
        ...(bestMove ? bestMoveTacticalContext(bestMove) : {}),
        // 最善手の種類(N1)。評価の崖では「何かあるよ」の代わりに、崖でなくても間隔が空いていれば言う。
        bestMoveInsight: bestMove ? meaningAdvice(moveMeaning(currentSfen.value, bestMove)) : null,
        insightAllowed: analyzedHistoryLength - lastInsightPly >= INSIGHT_INTERVAL_PLIES,
      })
    : null;
  // 順番: 悪手の指摘 → 詰み・王手・詰めろ・評価の崖 → 相手の狙い → 作戦の助言(とほめる一言) → ほかの危険の知らせ。
  const urgentAdvice = !winningMate && riskAdvice && URGENT_RISK_ADVICE.test(riskAdvice.key) ? riskAdvice : null;
  // 相手の狙い: 手番を入れ替えた局面(詰めろの確かめ)で、相手がいちばん指したい手が大きな駒を取る手なら言う。
  const threatLine = coachLevel.value === "detailed" && !winningMate && !moveFeedback && !urgentAdvice && threatSfen && mateThreatResult?.best
    ? threatAdvice({
        threatSfen,
        threatMove: mateThreatResult.best.move,
        threatPv: mateThreatResult.best.pv,
        threatScore: mateThreatResult.best.score ?? null,
        playerScore: score ?? null,
        playerColor: humanColor.value === Color.WHITE ? "white" : "black",
      })
    : null;
  // N3 終盤の「攻めるか、受けるか」。詰めろの一言(mate-risk-top3)の代わりと、評価の崖より先。
  // 最善手が相手玉に詰めろをかけるかは、終盤で、自玉が詰めろでなく最善手が王手でないときだけ1回読んで確かめる。
  let policyLine: { key: string; text: string } | null = null;
  // 最善手が相手玉に詰めろをかけるか(確かめたときだけ。寄せの速度計でも使う。docs/design/phase-guide-design.mdの6章)。
  let bestGivesMateThreat: boolean | null = null;
  const endgame = coachLevel.value === "detailed" && !winningMate && !moveFeedback && bestMove
    && !inCheck && isEndgame(currentSfen.value, analyzedHistoryLength);
  if (endgame && bestMove && (!riskAdvice || /^(mate-risk-top3|candidate-evaluation-cliff|save-threatened-rook|prefer-defense|not-mate-threat|still-resilient)/.test(riskAdvice.key))) {
    const context = bestMoveTacticalContext(bestMove);
    const bestGivesCheck = Boolean(context.bestMoveGivesCheck);
    const policyAllowed = mateThreat || analyzedHistoryLength - lastPolicyPly >= INSIGHT_INTERVAL_PLIES;
    if (policyAllowed && !mateThreat && !bestGivesCheck) {
      const preview = createGameRecord(currentSfen.value);
      if (appendUsiMove(preview, bestMove)) {
        const check = await engineMateCheck(flipSideToMove(preview.position.sfen), {
          ...getMateCheckSearchSettings(props.mobile || boardLayout.value === "portrait"),
          maxPly: 7,
        });
        if (!active.value || moveHistory.length !== analyzedHistoryLength) return;
        bestGivesMateThreat = check.status === "unknown" ? null : check.status === "mate";
      }
    }
    policyLine = policyAllowed ? endgamePolicyAdvice({
      mateThreat,
      bestGivesCheck,
      bestGivesMateThreat,
      bestIsDefensive: Boolean(context.bestMoveIsDefensive),
      playerScore: score ?? null,
    }) : null;
  }
  // 読み切り中は、読んだ答えを画面のどこにも出さない(観戦記の形勢の線にだけ残す)。
  if (readOut.quiet.value) {
    notePresenceScore(score);
    return;
  }
  // 作戦ボード・寄せの速度計に、この局面の読みを残す(新しく探索しない。docs/design/phase-guide-design.mdの6章)。
  phaseReading.value = {
    sfen: analyzedAt.sfen,
    score: score ?? null,
    mateThreat: mateThreatResult && mateThreatResult.status !== "unknown" ? mateThreat : null,
    bestMove: bestMove ?? "",
    bestGivesCheck: bestMove ? Boolean(bestMoveTacticalContext(bestMove).bestMoveGivesCheck) : false,
    bestGivesMateThreat,
  };
  let planLine: { key: string; text: string; topic?: string } | null = null;
  if (coachLevel.value === "detailed" && !winningMate && !moveFeedback && !urgentAdvice && !threatLine && !policyLine) {
    planLine = coachPlanPraise();
    if (!planLine) {
      const rookUnderThreat = bestMove ? Boolean(bestMoveTacticalContext(bestMove).rookUnderThreat) : false;
      const offered = await offerCoachPlan(normalizedCandidates, { inCheck, mateThreat, rookUnderThreat }, analyzedHistoryLength);
      if (!active.value || moveHistory.length !== analyzedHistoryLength) return;
      planLine = offered;
    }
  }
  // N6 格言(詳しい助言・作戦の案内中でないとき)と N9 大会の物語(応援のみでも)。どちらも優先度は低く、ほかに言うことがないときだけ。
  const quietTurn = !winningMate && !moveFeedback && !urgentAdvice && !threatLine && !policyLine && !planLine;
  const proverbLine = quietTurn && coachLevel.value === "detailed" && !openingGuideDecision.value && normalizedMode.value === "cpu"
    ? proverbAdvice({
        sfen: currentSfen.value,
        ply: analyzedHistoryLength,
        color: humanColor.value === Color.WHITE ? "white" : "black",
        bestMove: bestMove ?? "",
        lastPlayerMove: moveHistory[analyzedHistoryLength - 2] ?? "",
        said: saidProverbs,
      })
    : null;
  const stage = ryuoGame.value?.stage;
  const storyLine = quietTurn && matchKind.value === "tournament" && ryuoOpponent.value
    ? storyAdvice({
        playerScore: score ?? null,
        previousScore: storyPreviousScore,
        endgame: isEndgame(currentSfen.value, analyzedHistoryLength),
        opponent: { id: ryuoGame.value?.opponentId, name: ryuoOpponent.value.name, story: ryuoOpponent.value.story ?? null, character: ryuoOpponent.value.character },
        stakes: stage?.stakes ?? "",
        tone: stage?.tone ?? "",
        said: saidStories,
      })
    : null;
  if (score) storyPreviousScore = score;
  // 王手・詰まされる知らせ(forced-mate-loss・king-in-check・mate-risk-top5)は、終盤の方針より先。
  const urgentFirst = urgentAdvice && !/^(mate-risk-top3|candidate-evaluation-cliff)/.test(urgentAdvice.key) ? urgentAdvice : null;
  let chosen: { key: string; text: string; topic?: string } | null = moveFeedback
    ?? (winningMate ? null : urgentFirst ?? policyLine ?? urgentAdvice ?? threatLine ?? planLine ?? riskAdvice ?? proverbLine ?? storyLine);
  if (chosen && chosen === proverbLine && proverbLine) {
    saidProverbs = [...saidProverbs, proverbLine.proverb];
    // 図鑑にある格言は、教室の格言帳に入れる(G:5-1 集めたものに使い道)。
    if (proverbLine.dex && recordProverb(browserStorage(), proverbLine.dex).isNew) chosen = { key: proverbLine.key, text: `${proverbLine.text}（格言帳に入ったよ）` };
  }
  if (chosen && chosen === storyLine && storyLine) saidStories = [...saidStories, storyLine.key];
  if (chosen?.key.startsWith("candidate-evaluation-cliff-")) lastInsightPly = analyzedHistoryLength;
  if (chosen && chosen === policyLine) lastPolicyPly = analyzedHistoryLength;
  if (chosen && chosen === threatLine && mateThreatResult?.best) {
    lastThreatAdvice = { ply: analyzedHistoryLength, move: mateThreatResult.best.move };
    // 相手の狙いの手を、相手の色の点線の矢印で盤に出す(N2)。プレイヤーが指したら消す。
    threatArrow.value = { usi: mateThreatResult.best.move, color: humanColor.value === Color.WHITE ? "black" : "white" };
  }
  if (!stillAnalyzedPosition()) return;
  // 大会の相手の表情と中継は、この助言の読みの評価値で動かす(riskOnlyでも)。
  notePresenceScore(score);
  if (riskOnly && !winningMate) {
    if (chosen) showCoachAdvice(chosen, analyzedAt);
    return;
  }
  updateCoachAdviceFromPlayerScore(score, chosen, false, mateByChecks, analyzedAt);
}

/** 作戦の助言より先に出す危険の知らせ(詰み・王手・詰めろ・評価の崖)。 */
const URGENT_RISK_ADVICE = /^(forced-mate-loss|king-in-check|mate-risk|candidate-evaluation-cliff)/;
/** 作戦の提案の札。駒を動かしたら閉じる。 */
const coachPlanOffer = ref<null | {
  planId: string;
  label: string;
  historyLength: number;
  selectable: boolean;
  swingText: string;
  swingScore: string;
  otherText: string;
  otherScore: string;
}>(null);
/** 直前に出した提案。次の手番で、その作戦へ飛車を振っていたらほめる。 */
let lastPlanAdvice: { advice: NonNullable<ReturnType<typeof planAdvice>>; sfen: string; historyLength: number } | null = null;
// 駒を動かしたら(待ったで戻しても)札を閉じる。moveHistoryは反応しないので、棋譜の手数で見る。
watch(moveCount, () => {
  if (coachPlanOffer.value && coachPlanOffer.value.historyLength !== moveHistory.length) coachPlanOffer.value = null;
});
watch([reviewMode, active], () => { coachPlanOffer.value = null; });
function formatPlanScore(score?: { type: string; value: number } | null) {
  if (!score) return "—";
  if (score.type === "mate") return score.value > 0 ? `詰み${score.value}手` : `被詰み${Math.abs(score.value)}手`;
  return `${score.value >= 0 ? "+" : ""}${Math.trunc(score.value)}`;
}
/** 提案のあと、プレイヤーがその作戦の筋へ飛車を振っていたら、ほめる一言を返す(1回だけ)。 */
function coachPlanPraise() {
  const last = lastPlanAdvice;
  if (!last || moveHistory.length < last.historyLength + 1) return null;
  lastPlanAdvice = null;
  const praise = planSwingPraise(last.advice, {
    sfen: last.sfen,
    usi: moveHistory[last.historyLength] ?? "",
    color: humanColor.value === Color.WHITE ? "white" : "black",
  });
  return praise;
}
/**
 * 飛車を振る提案。浅い読みで条件を満たしたら、2手に絞って深く読み直して確かめ、札と台詞を用意する。
 * 呼び出し元(助言の順番待ち)の中で読むので、CPUの探索とは重ならない。
 */
async function offerCoachPlan(
  candidates: { rank: number; move: string; score?: { type: "cp" | "mate"; value: number } }[],
  { inCheck, mateThreat, rookUnderThreat }: { inCheck: boolean; mateThreat: boolean; rookUnderThreat: boolean },
  historyLength: number,
) {
  if (!engine || !openingGuideAvailable.value || normalizedMode.value !== "cpu") return null;
  const color = humanColor.value === Color.WHITE ? "white" : "black";
  const opponentColor = humanColor.value === Color.BLACK ? Color.WHITE : Color.BLACK;
  const sfen = currentSfen.value;
  const proposal = planAdvice({
    candidates,
    sfen,
    color,
    moveCount: moveCount.value,
    inCheck,
    mateThreat,
    rookUnderThreat,
    selectedStrategy: selectedStrategy.value,
    opponentFormations: formationNamesForColor(sfen, opponentColor),
    advisedTopics: advisedCoachTopics,
  });
  if (!proposal) return null;
  const budget = PLAN_CONFIRM_SEARCH[props.mobile || boardLayout.value === "portrait" ? "compact" : "standard"];
  const sideToMove = record.value.position.color;
  engine.applyStrengthOptions({ multiPv: 2 });
  engine.setPosition(currentEnginePosition());
  const { value: search, interrupted } = await assistSearchControl.run(
    () => engine!.go({ ...budget, searchMoves: [proposal.swingMove, proposal.otherMove] }),
  );
  if (interrupted || !active.value || moveHistory.length !== historyLength) return null;
  const advice = confirmPlanAdvice(proposal, search.candidates.map((candidate) => ({
    move: candidate.move,
    score: scoreForPlayer(candidate.score, sideToMove, humanColor.value),
  })));
  if (!advice) return null;
  coachPlanOffer.value = {
    planId: advice.swing.planId,
    label: advice.swing.label,
    historyLength,
    selectable: planEntries("game").some(({ plan }) => plan.id === advice.swing.planId),
    swingText: formatHintMove(advice.swingMove, sfen),
    swingScore: formatPlanScore(advice.swingScore),
    otherText: formatHintMove(advice.otherMove, sfen),
    otherScore: formatPlanScore(advice.otherScore),
  };
  lastPlanAdvice = { advice, sfen, historyLength };
  return { key: advice.key, topic: advice.topic, text: advice.text };
}
/** 囲いの組み替えの札(14-4)。駒を動かしたら閉じる(次の節目まで聞かない)。 */
const castleSwitchOffer = ref<null | { to: string; label: string; situation: string; text: string; historyLength: number }>(null);
/** おすすめの囲いの駒(歩のほか)を、もう動かしたか。囲いの手順の手で、歩でない駒の手を指していれば組み始め。 */
function castleStarted(color: "black" | "white", played: string[]) {
  const pawnRank = color === "black" ? "g" : "c";
  const castleMoves = openingPlanSteps(selectedStrategy.value, selectedCastle.value, color)
    .filter(({ phase, usi }) => phase === "castle" && !usi.includes("*") && usi[1] !== pawnRank)
    .map(({ usi }) => usi);
  return played.some((usi) => castleMoves.includes(usi));
}
/** 相手の手のあと、おすすめに任せた囲いを相手に合わせて替えるか聞く(14-4)。 */
function checkCastleAdvice() {
  if (!castleAuto.value || !active.value || reviewMode.value || !selectedCastle.value || !openingGuideAvailable.value) return;
  const plan = openingPlanFor(selectedStrategy.value);
  if (!plan) return;
  const playerIsBlack = humanColor.value === Color.BLACK;
  const color = playerIsBlack ? "black" : "white";
  const played = moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack);
  const decision = castleSwitch({
    auto: true,
    current: selectedCastle.value,
    castles: plan.castles,
    ...castleAdviceContext("game"),
    started: castleStarted(color, played),
    complete: castlePhaseComplete.value,
    asked: castleAdviceAsked.value,
  });
  const label = OPENING_CASTLES.find(({ id }) => id === decision.to)?.label ?? "";
  if (decision.action === "switch") {
    selectedCastle.value = decision.to;
    castleAuto.value = true;
    announceOpeningGuide();
    if (coachLevel.value !== "off") guideText.value = castleAdviceLine("switch", decision.situation, label);
  } else if (decision.action === "ask") {
    castleAdviceAsked.value = [...castleAdviceAsked.value, decision.situation];
    castleSwitchOffer.value = { to: decision.to, label, situation: decision.situation, text: castleAdviceLine("ask", decision.situation, label), historyLength: moveHistory.length };
  }
}
function acceptCastleSwitch() {
  const offer = castleSwitchOffer.value;
  castleSwitchOffer.value = null;
  if (!offer) return;
  selectedCastle.value = offer.to;
  castleAuto.value = true;
  announceOpeningGuide();
  if (coachLevel.value !== "off") guideText.value = `${offer.label}に組み替えよう！ 盤の矢印と薄い駒を目指してね！`;
}
function dismissCastleSwitch() {
  castleSwitchOffer.value = null;
}
watch(moveCount, () => {
  if (castleSwitchOffer.value && castleSwitchOffer.value.historyLength !== moveHistory.length) castleSwitchOffer.value = null;
  // 相手が指して、あなたの手番になったときだけ見る。
  if (record.value.position.color === humanColor.value && !pairMatch.mateTurn.value) checkCastleAdvice();
});
watch([reviewMode, active], () => { castleSwitchOffer.value = null; castleEvolveOffer.value = null; });
/** この先の形の札(14-5)。囲いが完成したとき、使える上の囲い(進化のもとがこの囲い)を、残り手数つきで並べる。 */
const castleEvolveOffer = ref<null | { from: string; options: { id: string; label: string; distance: number }[] }>(null);
watch(castlePhaseComplete, (done, before) => {
  if (!done || before || !active.value || reviewMode.value || !selectedCastle.value || !openingGuideAvailable.value) return;
  const from = OPENING_CASTLES.find(({ id }) => id === selectedCastle.value);
  const color = humanColor.value === Color.WHITE ? "white" : "black";
  const options = OPENING_CASTLES
    .filter((castle) => castle.evolvesFrom === selectedCastle.value && planUnlocks.value.unlocked.has(`castle:${castle.id}`))
    .map((castle) => ({ castle, distance: openingCastleDistance({ castleId: castle.id, color, currentSfen: currentSfen.value }) }))
    .filter(({ distance }) => distance && !distance.unreachable && distance.distance <= distance.limit)
    .map(({ castle, distance }) => ({ id: castle.id, label: castle.label, distance: distance!.distance }))
    .sort((left, right) => left.distance - right.distance)
    .slice(0, 3);
  if (from && options.length) castleEvolveOffer.value = { from: from.label, options };
});
function acceptCastleEvolve(castleId: string) {
  const label = OPENING_CASTLES.find(({ id }) => id === castleId)?.label ?? "";
  castleEvolveOffer.value = null;
  selectedCastle.value = castleId;
  castleAuto.value = false;
  announceOpeningGuide();
  if (coachLevel.value !== "off") guideText.value = `${label}へ進もう！ 盤の矢印と薄い駒を目指してね！`;
}
/** 「◯◯にする」。作戦カードに入れ、まだ使えない段でも使えるようにする。 */
function acceptCoachPlanOffer() {
  const offer = coachPlanOffer.value;
  if (!offer) return;
  coachPlanOffer.value = null;
  coachPlanIds.value = recordCoachPlan(browserStorage(), offer.planId);
  const entry = planEntries("game").find(({ plan }) => plan.id === offer.planId);
  if (!entry) return;
  applyPlan(entry.plan.id, entry.castles[0] ?? "", "game");
  if (coachLevel.value !== "off") guideText.value = `${offer.label}でいこう！ 盤の矢印と薄い駒を目指してね！`;
}
function dismissCoachPlanOffer() {
  coachPlanOffer.value = null;
}

function scheduleDedicatedCoachAdvice(
  moveFeedback?: { key: string; text: string } | null,
  options: { riskOnly?: boolean } = {},
) {
  dedicatedCoachQueue = dedicatedCoachQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await updateDedicatedCoachAdvice(moveFeedback, options);
      } finally {
        engine?.applyStrengthOptions({ multiPv: 1 });
      }
    })
    .catch(() => undefined);
}

/**
 * 好手・神の一手・詰めろ受けを判定するため、プレイヤー手番の開始時に短時間だけ解析する。
 * CPU着手の描画後に、定跡安全確認の後ろへ直列で積む。
 */
function schedulePlayerMoveBaseline() {
  const generation = ++playerMoveBaselineGeneration;
  playerMoveBaseline = undefined;
  if (
    !engine || !engineReady.value || !active.value || reviewMode.value
    || normalizedMode.value !== "cpu" || coachLevel.value !== "detailed"
    || record.value.position.color !== humanColor.value || pairMatch.mateTurn.value
  ) return;
  const historyLength = moveHistory.length;
  const stale = () => (
    generation !== playerMoveBaselineGeneration || !active.value || reviewMode.value
    || moveHistory.length !== historyLength || record.value.position.color !== humanColor.value
  );
  dedicatedCoachQueue = dedicatedCoachQueue
    .catch(() => undefined)
    .then(async () => {
      if (stale()) return;
      const settings = getPraiseBaselineSearchSettings(
        props.mobile || boardLayout.value === "portrait",
      );
      const shallow = await analyzeCoachPosition(
        settings.shallow.nodes,
        settings.shallow.maxTimeMs,
        settings.shallow.multiPv,
      );
      if (stale()) return;
      const deep = await analyzeCoachPosition(
        settings.deep.nodes,
        settings.deep.maxTimeMs,
        settings.deep.multiPv,
      );
      if (stale()) return;
      const threatSfen = moveHistory.length >= 20 ? flipSideToMove(currentSfen.value) : null;
      const mateSettings = getMateCheckSearchSettings(
        props.mobile || boardLayout.value === "portrait",
      );
      const mateThreat = threatSfen
        ? await engineMateCheck(threatSfen, { ...mateSettings, maxPly: 7 })
        : null;
      if (stale()) return;
      const pick = (candidates: typeof shallow) => candidates.map(({ rank, move, score }) => ({
        rank,
        move,
        score: score as EngineEvaluation | undefined,
      }));
      playerMoveBaseline = {
        historyLength,
        shallow: pick(shallow),
        deep: pick(deep),
        mateThreat: mateThreat?.status === "mate",
      };
    })
    .catch(() => undefined)
    .finally(() => {
      engine?.applyStrengthOptions({ multiPv: 1 });
    });
}

/** 直前のプレイヤー着手について、好手・詰めろ・駒得・形勢の転換点を判定する。 */
async function playerMovePraise(options: {
  historyLength: number;
  flair?: NonNullable<typeof playerMoveFlair>;
  beforeScore?: EngineEvaluation;
  afterScore?: EngineEvaluation;
  fallback: { key: string; text: string } | null;
  cpuCandidates: Array<{ rank: number; score?: EngineEvaluation; move?: string }>;
  generation: number;
  rare?: Awaited<ReturnType<typeof rareMoves.judge>>;
  /** 悪手判定の読みの最善手。 */
  judgedBest?: string;
}) {
  const {
    historyLength, flair, beforeScore, afterScore, fallback, cpuCandidates, generation, rare = null, judgedBest = "",
  } = options;
  const turning = advanceTurningPoints(turningPointState, {
    ply: historyLength,
    afterScore,
    beforeScore,
  });
  turningPointState = turning.state;
  climax.after(historyLength, afterScore, turning.advice?.key === "praise-reversal");
  if (coachLevel.value === "off") return null;
  const baseline = playerMoveBaseline?.historyLength === historyLength - 1
    ? playerMoveBaseline
    : undefined;
  playerMoveBaseline = undefined;
  const detailed = coachLevel.value === "detailed";
  const judgedQuality = detailed && flair && (baseline || rare?.god) && !flair.fromHint && !flair.trivial
    ? classifyMoveQuality({
        move: flair.usi,
        human: rare && { ...rare, score: afterScore },
        deepCandidates: baseline?.deep,
        shallowCandidates: baseline?.shallow,
        sacrifice: flair.sacrifice,
        obvious: flair.obvious,
        ugly: flair.ugly,
      })
    : null;
  // 好手のときだけ、同じくらいの棋力の人がなかなか選ばない手かを予測で見る(docs/design/magic-move-design.mdの12章)。
  const quality = judgedQuality?.kind === "good" ? foundQuality(judgedQuality, await rareMoves.peerChance(historyLength)) : judgedQuality;
  const cpuMatePly = parseMateScore(cpuCandidates.find(({ rank }) => rank === 1));
  // 詰めろを受けきったか。CPU本体の探索は強さに合わせて浅く、自分の詰みを見落とすことがあるので、
  // CPU本体が詰みを見ていなくても、着手後の局面(CPUの手番)で連続王手の詰みが残っていないかを確かめてから言う。
  // 王手で詰めろをかわしただけの手(相手は王手を受けるだけで、狙いは残る)は、受けきったとは言わない。
  let defendedMateThreat = Boolean(
    detailed && baseline?.mateThreat && !(cpuMatePly && cpuMatePly <= 7)
    && !isSideToMoveInCheck(currentSfen.value),
  );
  if (defendedMateThreat) {
    if (engine && engineReady.value) {
      const settings = getMateCheckSearchSettings(props.mobile || boardLayout.value === "portrait");
      cpuSearchRunning = true;
      cpuSearchGeneration = generation;
      try {
        const remaining = await engineMateCheck(currentSfen.value, { ...settings, maxPly: 7 });
        defendedMateThreat = remaining.status === "no-mate";
      } finally {
        if (cpuSearchGeneration === generation) cpuSearchRunning = false;
      }
    } else {
      defendedMateThreat = false;
    }
  }
  // N10: AIの最善手(助言の読み)と同じ手の連続・相手の狙いを受けた・チャンスを生かした。
  // 助言の読みが間に合わなかった手は、連続を数えも切りもしない。閃きで指した手と、選びようのない手は数えない。
  const bestBefore = roomPick?.ply === historyLength - 1 ? roomPick.move : "";
  const matchedBest = Boolean(flair && bestBefore && flair.usi === bestBefore);
  if (flair?.fromHint) aiStreak = 0;
  else if (flair && bestBefore && !flair.trivial && historyLength > 10) aiStreak = matchedBest ? aiStreak + 1 : 0;
  const cpuBestMove = cpuCandidates.find(({ rank }) => rank === 1)?.move;
  const insight = detailed && flair && !flair.fromHint ? insightPraise({
    aiStreak: matchedBest ? aiStreak : 0,
    defendedThreat: lastThreatAdvice?.ply === historyLength - 1 && Boolean(cpuBestMove) && cpuBestMove !== lastThreatAdvice.move,
    seizedChance: lastChancePly === historyLength - 1 && (matchedBest || flair.materialGain > 0),
  }) : null;
  const praiseOptions = {
    level: coachLevel.value,
    historyLength,
    beforeScore,
    afterScore,
    quality,
    defendedMateThreat,
    insight,
    playedBest: Boolean(flair && judgedBest && flair.usi === judgedBest),
    found: quality?.kind === "find" ? foundPraise(markedMove(historyLength), rareMoves.foundCount()) : null,
    materialGain: flair?.materialGain ?? 0,
    // コツの札を出した手では、同じ形を手筋の名前でほめない(1つの手に、ほめるのは1つ。22-1)。
    tesuji: flair && flair.historyLength === tipCalloutHistoryLength ? [] : flair?.tesuji ?? [],
    turningAdvice: turning.advice,
    fallback,
  };
  let gaveMateThreat = false;
  if (movePraiseNeedsMateThreatCheck(praiseOptions)) {
    const threatSfen = flipSideToMove(currentSfen.value);
    if (threatSfen && engine && engineReady.value) {
      const settings = getMateCheckSearchSettings(
        props.mobile || boardLayout.value === "portrait",
      );
      cpuSearchRunning = true;
      cpuSearchGeneration = generation;
      try {
        const result = await engineMateCheck(threatSfen, { ...settings, maxPly: 7 });
        gaveMateThreat = result.status === "mate";
      } finally {
        if (cpuSearchGeneration === generation) cpuSearchRunning = false;
      }
    }
  }
  return getMovePraise({
    ...praiseOptions,
    gaveMateThreat,
  });
}

function cancelPlayerIdleAdvice() {
  idleCoachGeneration += 1;
  if (idleCoachTimer) {
    clearTimeout(idleCoachTimer);
    idleCoachTimer = undefined;
  }
}

function candidateGivesCheck(usi: string): boolean {
  try {
    const preview = createGameRecord(matchInitialSfen.value);
    for (const move of moveHistory) appendUsiMove(preview, move);
    return appendUsiMove(preview, usi) && isSideToMoveInCheck(preview.position.sfen);
  } catch {
    return false;
  }
}

/**
 * CPUの着手を描画したあと、プレイヤーの手番に行う補助を、エンジンの待ち行列へ積む。
 * hadScore: CPUの選んだ手の評価値があり、形勢の助言をすでに出したか。
 *   Lv0〜9(読まない手・ロジックAI)や、わざと候補外の手を選んだときは評価値がないため、読み直して形勢の助言を出す。
 */
function schedulePostCpuAssists(hadScore = false) {
  const historyLength = moveHistory.length;
  // WASMエンジンはメインスレッドで動く。CPUの駒を描画した次のフレームまで待ってから、
  // 必要な序盤補助だけを短時間で解析する。
  requestAnimationFrame(() => {
    setTimeout(() => {
      if (
        !active.value || reviewMode.value || moveHistory.length !== historyLength
        || record.value.position.color !== humanColor.value
      ) return;
      if (coachLevel.value === "detailed" && findMateInOne(currentSfen.value)) {
        showCoachAdvice(getCoachAdvice({
          level: coachLevel.value,
          score: { type: "mate", value: 1 },
          mateByChecks: true,
        }));
      }
      scheduleOpeningGuideSafety();
      scheduleOpeningFollowupCandidates();
      if (coachLevel.value === "detailed" || (coachLevel.value !== "off" && !hadScore)) {
        scheduleDedicatedCoachAdvice(null, { riskOnly: hadScore });
      }
      scheduleMoveJudgeBaseline();
      schedulePlayerMoveBaseline();
      schedulePlayerIdleAdvice();
      tickPresenceNews();
    }, 0);
  });
}

function sideToMoveRookCaptureTargets(position: Position): Set<string> {
  return new Set(enumerateLegalMoves(position)
    .filter(({ capturedPieceType }) => capturedPieceType === PieceType.ROOK)
    .map(({ to }) => to.usi));
}

function sideToMoveHasCheckingMove(position: Position): boolean {
  return enumerateLegalMoves(position).some((candidate) => {
    const next = position.clone();
    const move = next.createMoveByUSI(candidate.usi);
    return Boolean(move && next.doMove(move) && next.checked);
  });
}

function bestMoveTacticalContext(usi: string) {
  const position = record.value.position;
  const move = position.createMoveByUSI(usi);
  if (!move) return {};

  // 相手が今すぐ実行できる合法手だけを脅威として扱う。
  const opponentPosition = position.clone();
  opponentPosition.setColor(reverseColor(position.color));
  const threatenedRooks = sideToMoveRookCaptureTargets(opponentPosition);
  const rookUnderThreat = threatenedRooks.size > 0;
  const opponentHasCheckingMove = sideToMoveHasCheckingMove(opponentPosition);

  const preview = position.clone();
  const applied = preview.doMove(preview.createMoveByUSI(usi)!);
  const givesCheck = applied && preview.checked;
  const movedThreatenedRook = move.from instanceof Square && threatenedRooks.has(move.from.usi);
  const rookCaptureTargetsAfterMove = applied
    ? sideToMoveRookCaptureTargets(preview)
    : new Set<string>();
  const bestMoveSavesRook = movedThreatenedRook
    && applied
    && !rookCaptureTargetsAfterMove.has(move.to.usi);
  const ownCamp = move.color === Color.BLACK ? move.to.rank >= 7 : move.to.rank <= 3;
  const enemyCamp = move.color === Color.BLACK ? move.to.rank <= 3 : move.to.rank >= 7;
  const bestMoveIsDefensive = !move.capturedPieceType && (
    move.pieceType === PieceType.KING
    || (ownCamp && (move.pieceType === PieceType.GOLD || move.pieceType === PieceType.SILVER))
  );

  return {
    bestMoveIsKingMove: move.pieceType === PieceType.KING,
    bestMoveGivesCheck: givesCheck,
    bestMoveIsDefensive,
    bestMoveIsAttacking: Boolean(
      givesCheck || move.capturedPieceType || move.promote || enemyCamp,
    ),
    rookUnderThreat,
    bestMoveSavesRook,
    opponentHasCheckingMove,
  };
}

/** 効果音のオン/オフ。教室・問題集も同じ保存(SOUND_ENABLED_KEY)に従う。 */
const soundEnabled = ref(loadSoundEnabled(browserStorage()));
function toggleSound() {
  soundEnabled.value = !soundEnabled.value;
  saveSoundEnabled(browserStorage(), soundEnabled.value);
}
const moveSounds = createMoveSoundPlayer(() => props.assetBaseUrl, { enabled: () => soundEnabled.value });
/** お祝いの音(ファイルを使わず作る。棋士の1年の終局の判子で鳴らす。pro-year-designの40章)。 */
const celebrationAudio = createSfxAudio();

/*
 * 止め(ヒットストップ)と盤の光り(core/effects/move-impact.mjsの段階)。
 * 止めるのは「次に起きること」(CPUの応手を盤に出す、結果画面を出す)の開始だけで、プレイヤーの入力は止めない。
 * 止めの間に盤を触ったら、止めを打ち切る。
 */
let impactHoldUntil = 0;
let impactHoldRelease: (() => void) | null = null;
function holdForImpact(stage: number) {
  const ms = impactStopMs(stage);
  if (ms > 0) impactHoldUntil = Math.max(impactHoldUntil, performance.now() + ms);
}
function waitForImpactHold(): Promise<void> {
  const wait = impactHoldUntil - performance.now();
  if (wait <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, wait);
    function done() {
      clearTimeout(timer);
      impactHoldRelease = null;
      impactHoldUntil = 0;
      resolve();
    }
    impactHoldRelease = done;
  });
}
/** 神の一手と詰みで、盤の縁を光らせる(升の色は変えない)。 */
const BOARD_IMPACT_MS = 900;
const boardImpact = ref<{ id: number; stage: number } | null>(null);
let boardImpactTimer: ReturnType<typeof setTimeout> | undefined;
function showBoardImpact(stage: number) {
  if (stage < IMPACT_STAGE.GOD) return;
  boardImpact.value = { id: Date.now(), stage };
  clearTimeout(boardImpactTimer);
  boardImpactTimer = setTimeout(() => { boardImpact.value = null; }, BOARD_IMPACT_MS);
}
/** 詰みのあと、止めてから結果画面を出す。 */
let resultRevealTimer: ReturnType<typeof setTimeout> | undefined;
let resultRevealSound: "win" | "lose" | null = null;
function revealResult() {
  clearTimeout(resultRevealTimer);
  resultRevealTimer = undefined;
  if (resultRevealSound) moveSounds.play(resultRevealSound);
  resultRevealSound = null;
  resultDialogOpen.value = true;
}
// 判子は結果の窓へ渡すまでの演出。窓が開いたら消す(閉じて棋譜解析や盤へ戻っても、また出さない)。
watch(resultDialogOpen, (open) => {
  if (open) finishStampShown.value = null;
  // 決め手の演出も、結果の窓が開いたら盤から消す(docs/design/jantama-reference-design.mdの10章)。
  if (open) finishFx.value = null;
});
/** 止めと、結果画面を出す予約を取り消す。新しい対局を始めるとき・対局準備へ戻るときに呼ぶ。 */
function cancelResultReveal() {
  clearTimeout(resultRevealTimer);
  resultRevealTimer = undefined;
  resultRevealSound = null;
  impactHoldUntil = 0;
  impactHoldRelease?.();
}
/** 止めの間に盤を触ったら、止めを打ち切る。 */
/**
 * 解析のあいだ、盤を左右にはらうと1手戻る・進む(docs/design/stable-board-layout-design.mdの8-3。指の届く場所で操作できる。U:7-4)。
 * 駒を動かす操作とぶつからないよう、はらい終えたときに局面が変わっていない(駒を指していない)ときだけ進める。
 */
const reviewSwipe = ref<{ x: number; y: number; at: number; sfen: string } | null>(null);
const SWIPE_MIN_PX = 48;
const SWIPE_MAX_MS = 700;
function onBoardShellPointerUp(event: PointerEvent) {
  const start = reviewSwipe.value;
  reviewSwipe.value = null;
  if (!start || !reviewMode.value || !analysisOpen.value || reviewCpuEnabled.value || guidedReview.value) return;
  const dx = event.clientX - start.x;
  const dy = event.clientY - start.y;
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 2 || performance.now() - start.at > SWIPE_MAX_MS) return;
  const step = dx < 0 ? 1 : -1;
  // 盤の上の駒の操作(指した手)が先に終わるのを待ってから、局面が変わっていないことを確かめる。
  window.setTimeout(() => {
    if (record.value.position.sfen !== start.sfen) return;
    navigateAnalysis(step);
  }, 0);
}
function onBoardShellPointerDown(event?: PointerEvent) {
  if (event && reviewMode.value && analysisOpen.value) {
    reviewSwipe.value = { x: event.clientX, y: event.clientY, at: performance.now(), sfen: record.value.position.sfen };
  }
  releaseImpactHold();
  // 盤を触ったら技の帯は消す(光の輪は残す。4-2の6)。
  wazaCutin.value = null;
  hideStageCard();
}
function releaseImpactHold() {
  impactHoldUntil = 0;
  impactHoldRelease?.();
  if (resultRevealTimer) revealResult();
}
onBeforeUnmount(() => {
  clearTimeout(boardImpactTimer);
  clearTimeout(resultRevealTimer);
});

function schedulePlayerIdleAdvice() {
  cancelPlayerIdleAdvice();
  if (
    !active.value || reviewMode.value || normalizedMode.value !== "cpu"
    || coachLevel.value !== "detailed" || !engineReady.value
    || record.value.position.color !== humanColor.value || pairMatch.mateTurn.value
  ) return;
  const generation = idleCoachGeneration;
  const historyLength = moveHistory.length;
  idleCoachTimer = setTimeout(() => {
    idleCoachTimer = undefined;
    dedicatedCoachQueue = dedicatedCoachQueue
      .catch(() => undefined)
      .then(async () => {
        if (
          generation !== idleCoachGeneration || !active.value || reviewMode.value
          || moveHistory.length !== historyLength
          || record.value.position.color !== humanColor.value
        ) return;
        try {
          // 閃きと同じ高精度の解析結果を共有し、異なる手を勧めない。
          const settings = getIdleCoachSearchSettings(
            props.mobile || boardLayout.value === "portrait",
          );
          const candidates = await analyzeCoachPosition(
            settings.nodes,
            settings.maxTimeMs,
            settings.multiPv,
          );
          if (
            generation !== idleCoachGeneration || !active.value || reviewMode.value
            || moveHistory.length !== historyLength
            || record.value.position.color !== humanColor.value
          ) return;
          const best = candidates.find((candidate) => candidate.rank === 1);
          if (!best?.move || best.score?.type === "mate") return;
          const move = record.value.position.createMoveByUSI(best.move);
          if (!move) return;
          showCoachAdvice(getIdleCoachAdvice({
            usi: best.move,
            formattedMove: formatHintMove(best.move, currentSfen.value),
            pieceType: move.pieceType,
            capturedPieceType: move.capturedPieceType ?? "",
            toRank: move.to.rank,
            color: move.color,
            lastMove: lastMove.value,
            givesCheck: candidateGivesCheck(best.move),
            insight: meaningAdvice(moveMeaning(currentSfen.value, best.move)),
          }));
        } finally {
          engine?.applyStrengthOptions({ multiPv: 1 });
        }
      })
      .catch(() => undefined);
  }, IDLE_COACH_DELAY_MS);
}

function scheduleReviewCoachAdvice() {
  if (!reviewMode.value || reviewCpuEnabled.value || analysisRunning.value || coachLevel.value === "off") return;
  if (showRecordedCoachAdvice()) {
    reviewCoachGeneration += 1;
    thinking.value = false;
    return;
  }
  const generation = ++reviewCoachGeneration;
  reviewCoachQueue = reviewCoachQueue.catch(() => undefined).then(async () => {
    if (generation !== reviewCoachGeneration || !reviewMode.value || !engineReady.value) return;
    thinking.value = true;
    try {
      const budget = coachSearchBudget();
      const analyzedSideToMove = record.value.position.color;
      const candidates = await analyzeCoachPosition(
        budget.nodes,
        budget.maxTimeMs,
        coachLevel.value === "detailed" ? 5 : 1,
      );
      if (generation !== reviewCoachGeneration || !reviewMode.value) return;
      const normalizedCandidates = candidates.map((candidate) => ({
        ...candidate,
        score: scoreForPlayer(candidate.score, analyzedSideToMove, humanColor.value),
      }));
      const score = normalizedCandidates.find((candidate) => candidate.rank === 1)?.score;
      const inCheck = isSideToMoveInCheck(currentSfen.value);
      const isPlayerTurn = analyzedSideToMove === humanColor.value;
      const threatSfen = coachLevel.value === "detailed" && isPlayerTurn && !inCheck
        ? flipSideToMove(currentSfen.value)
        : null;
      const mateThreatResult = threatSfen
        ? await engineMateCheck(threatSfen, {
            ...getMateCheckSearchSettings(props.mobile || boardLayout.value === "portrait"),
            maxPly: 7,
          })
        : null;
      if (generation !== reviewCoachGeneration || !reviewMode.value) return;
      const mateThreat = mateThreatResult?.status === "mate";
      const bestMove = candidates.find((candidate) => candidate.rank === 1)?.move;
      const riskAdvice = coachLevel.value === "detailed" && isPlayerTurn
        ? getCandidateRiskAdvice(normalizedCandidates, {
            inCheck,
            mateThreat,
            mateThreatChecked: mateThreatResult !== null && mateThreatResult.status !== "unknown",
            moveCount: moveCount.value,
            ...(bestMove ? bestMoveTacticalContext(bestMove) : {}),
          })
        : null;
      updateCoachAdviceFromPlayerScore(score, riskAdvice);
    } finally {
      if (generation === reviewCoachGeneration) thinking.value = false;
    }
  });
}

/*
 * 解析が終わった本筋で、勝負の決め手と敗着の手に来たら、やこび姫がひとこと言う。
 * 決め手と敗着は、終局の勝者と解析した評価値の推移から決める。
 */
/** 解析を終えた、CPUとの対局での棋力診断。対人と、解析中・未解析では出さない。 */
const skillDiagnosis = computed(() => {
  if (!reviewMode.value || reviewCpuEnabled.value || analysisRunning.value || analyzedLevel.value < 0) return null;
  if (normalizedMode.value !== "cpu" || !analysisPoints.value.length) return null;
  // 棋力測定の対局は、棋力カルテの見立てで出す(この局の勝ち負けは履歴に、中身はこの局の場面採点で入れる。
  // docs/design/skill-assessment-design.mdの6章)。
  if (measureSession.value) {
    const estimate = estimateProfile({
      history: ratingState.value.history,
      profile: skillProfile.value,
      content: [...contentFromInsight(playInsight.value.games), ...(measureContent.value ? [measureContent.value] : [])],
    });
    const counts = measureContent.value?.counts;
    return {
      insufficient: false,
      count: counts ? Object.values(counts).reduce((sum, { n }) => sum + n, 0) : 0,
      averageLoss: null,
      level: estimate.level,
      spread: estimate.spread,
      rating: estimate.rating,
      ratingLow: estimate.ratingLow,
      ratingHigh: estimate.ratingHigh,
      label: CPU_STRENGTH_PRESETS.find((preset) => preset.level === Math.min(50, Math.max(1, Math.round(estimate.level))))?.label ?? "",
      reliability: estimate.spread >= 7 ? "reference" : estimate.spread >= 4 ? "estimate" : "stable",
    };
  }
  // 棋力測定を続けているときは、前の測定対局から持ち越した手も合わせて診断する。
  const carried = measureSession.value ? measureCarry.value?.moves ?? [] : [];
  // 棋力測定では、勝ち負けも合わせて診断する(持ち越した対局の分も)。解析の読みの深さに合った表を使う。
  const current = measureSession.value ? measureGameResult() : null;
  const results = measureSession.value ? [...(measureCarry.value?.results ?? []), ...(current ? [current] : [])] : [];
  return estimateSkill(analysisPoints.value, humanColor.value === Color.WHITE ? "white" : "black", carried, {
    results,
    plan: analysisCompact.value ? "compact" : "desktop",
    prior: measureSession.value ? measurePriorState.value : null,
  });
});
/**
 * 測定の対局の中身(場面採点。core/skill/play-content.mjs)。この局の解析の点から、その場で数える
 * (裏の解析を待たずに、結果の札の見立てに入れる)。
 */
const measureContent = computed(() => {
  if (!measureSession.value || analysisRunning.value || !analysisPoints.value.length) return null;
  const record = createGameRecord(matchInitialSfen.value);
  const sfens = [record.position.sfen];
  for (const usi of moveHistory) {
    if (!appendUsiMove(record, usi)) break;
    sfens.push(record.position.sfen);
  }
  const color = humanColor.value === Color.WHITE ? "white" : "black";
  return contentEstimate(contentEvents({ points: analysisPoints.value, sfens, moves: [...moveHistory], color }));
});
/** 測定の対局の場面採点の1行(場面ごとに、できた数/あった数)。 */
const measureContentLine = computed(() => {
  const counts = measureContent.value?.counts;
  if (!counts) return "場面が少なく、勝ち負けで見立てたよ";
  const names: { [kind: string]: string } = { take: "取れる駒", save: "守る駒", safe: "駒損なし", mate: "詰み" };
  return Object.entries(counts).filter(([, { n }]) => n).map(([kind, { n, hit }]) => `${names[kind] ?? kind} ${hit}/${n}`).join("・");
});
/** この測定対局の勝ち負け(相手のLvと、プレイヤーから見た点)。終局していなければnull。 */
function measureGameResult(): MeasureResult | null {
  const opponent = cpuStrengthLevel();
  if (opponent === undefined || !result.value) return null;
  const winner = result.value.winner;
  return { opponent, score: !winner ? 0.5 : winner === humanColor.value ? 1 : 0 };
}
/**
 * 測れる手が足りなかったときに、続けて指す測定対局の相手(Lv)。勝ったら強く、負けたら弱くする。
 * 最初の1局を含めて MAX_MEASURE_GAMES 局まで。
 */
const measureNext = computed(() => {
  if (!measureSession.value || !skillDiagnosis.value) return null;
  const from = cpuStrengthLevel();
  if (from === undefined) return null;
  // 指導対局のあとは、見立てたLvの相手と本気の「確かめの1局」を勧める(勝ち負けは加減したものなので使わない。13章)。
  if (measureGuided.value) {
    const level = skillDiagnosis.value.level;
    return Number.isFinite(level) ? { from, kind: "confirm" as const, level: Math.min(MAX_DIAGNOSED_LEVEL, Math.max(1, Math.round(level as number))) } : null;
  }
  const winner = result.value?.winner;
  const outcome = !winner ? "draw" : winner === humanColor.value ? "win" : "loss";
  const next = measureFollowUp({ estimate: skillDiagnosis.value, games: (measureCarry.value?.games ?? 0) + 1, opponent: from, outcome });
  return next ? { from, ...next } : null;
});
/** 確かめの1局の相手の段級位の名前。 */
const measureNextLabel = computed(() => (
  measureNext.value ? CPU_STRENGTH_PRESETS.find((preset) => preset.level === measureNext.value?.level)?.label ?? "" : ""
));
/** 「もう1局指す」。この対局の測れた手を持ち越して、相手のLvを変えた測定対局を始める。 */
function continueMeasure() {
  const next = measureNext.value;
  if (!next) return;
  const color = humanColor.value === Color.WHITE ? "white" : "black";
  // 指導対局の勝ち負けは持ち越さない(相手が加減した。13章)。
  const current = measureGuided.value ? null : measureGameResult();
  const carry = {
    moves: [...(measureCarry.value?.moves ?? []), ...measurableMoves(analysisPoints.value, color)],
    games: (measureCarry.value?.games ?? 0) + 1,
    results: [...(measureCarry.value?.results ?? []), ...(current ? [current] : [])],
  };
  startMeasureMatchNow({ level: next.level, carry });
}
/** 診断に合わせた、測る前の対局の数(実績。docs/design/skill-measure-design.mdの11章)。 */
const measurePriorGames = computed(() => (measureSession.value ? measurePriorState.value?.results.length ?? 0 : 0));
const measureStats = computed(() => (
  measureSession.value && skillDiagnosis.value && !skillDiagnosis.value.insufficient
    ? measureStatistics(analysisPoints.value, humanColor.value === Color.WHITE ? "white" : "black")
    : null
));
const measureReportOpen = computed(() => (
  measureSession.value && !measureReportDismissed.value && Boolean(skillDiagnosis.value)
));
// 棋力測定の対局の勝ち負けは、終局したときにレーティングの履歴と棋力カルテへ入っている(recordRatedGame)。
// 中身(場面採点)は、裏の解析が終わったときにカルテへ入る(onPlayInsightUpdated)。
/** 測定の結果の1行。棋力と、竜王戦のちょうどいい難易度。 */
const measureTournamentLine = computed(() => {
  const diagnosis = skillDiagnosis.value;
  const grade = diagnosis && !diagnosis.insufficient ? gradeName(diagnosis.label ?? "") : "";
  const difficulty = ryuoDefaultDifficulty.value;
  return grade
    ? `あなたは${grade}くらいだよ！ 竜王戦は難易度${difficulty}がぴったり！`
    : `測り切れなかったけど、竜王戦は難易度${difficulty}から始められるよ！`;
});
/** 棋力測定の結果から、竜王戦の入口を開く(難易度は、測った棋力に合わせた初期値)。 */
function enterTournamentFromMeasure() {
  leaveFinishedMatch({ toHome: true });
  tournamentStartAt.value = "ryuo";
  tournamentFromGame.value = false;
  tournamentOpen.value = true;
}

const turningPoints = computed(() => {
  const winner = result.value?.winner;
  if (analysisRunning.value || !winner) return { decisive: null, losing: null };
  return findTurningPoints(analysisPoints.value, winner === Color.BLACK ? "black" : "white");
});
function turningPointAdvice(): string {
  if (!isOnReviewMainLine(reviewNavigation.value)) return "";
  const ply = reviewNavigation.value.cursor;
  const kind = ply === turningPoints.value.decisive ? "decisive" : ply === turningPoints.value.losing ? "losing" : "";
  if (!kind) return "";
  const winner = result.value?.winner;
  const playerWon = normalizedMode.value === "cpu" && winner ? winner === humanColor.value : null;
  return turningPointText(kind, { playerWon });
}

function showRecordedCoachAdvice(): boolean {
  if (!reviewMode.value || coachLevel.value === "off") return false;
  const turning = turningPointAdvice();
  if (turning) {
    guideText.value = turning;
    return true;
  }
  const advice = coachAdviceForPosition(coachAdviceHistory, currentSfen.value) as RecordedCoachAdvice | null;
  if (!advice) return false;
  if (advice.topic) advisedCoachTopics.add(advice.topic);
  guideText.value = advice.text;
  return true;
}

function refreshReviewCoachAdvice({ analyze = true } = {}): boolean {
  if (!reviewMode.value || reviewCpuEnabled.value) return false;
  coachAdviceScheduler.reset();
  reviewCoachGeneration += 1;
  if (coachLevel.value === "off") {
    guideText.value = "";
    return false;
  }
  if (showRecordedCoachAdvice()) {
    thinking.value = false;
    return true;
  }
  guideText.value = "この局面を見てみよう。";
  if (analyze && !analysisRunning.value) scheduleReviewCoachAdvice();
  return false;
}

/**
 * 平手の対CPUの棋戦(自由対局と竜王戦)をレーティングとやこびノートに数える。学習対局・駒落ち・教室の対局は数えない。
 * 竜王戦の相手の強さは、棋士のLvで決まる(startRyuoMatch)。
 */
function recordRatedGame(matchResult: MatchResult) {
  ratingChange.value = null;
  const level = cpuStrengthLevel();
  const tournament = matchKind.value === "tournament" && Boolean(ryuoGame.value);
  const rated = (matchKind.value === "normal" || tournament)
    && normalizedMode.value === "cpu"
    && !tutorialMatch.value
    // 好敵手に申し込んだ1局は非公式戦で、何度でも申し込めるので数えない(docs/design/rival-design.mdの9章)。
    && !friendlyGame.value
    // 将棋AI(論理)はCPUの強さの表とは別の物差しなので、レーティングに数えない(41章)。
    && !usesReasonAi.value
    && matchInitialSfen.value === STANDARD_SFEN
    // Lv0(駒の動きを覚えたて)は練習相手で、レーティングに数えない(docs/design/level-ladder-design.md)。
    && isRatedLevel(level);
  // 竜王戦の千日手は、先後を入れ替えて指し直す(recordTournamentOutcome)ので、指し直した対局の結果だけを数える。
  if (!rated || (tournament && !matchResult.winner)) return;
  const outcome = !matchResult.winner ? "draw" : matchResult.winner === humanColor.value ? "win" : "loss";
  // 棋力測定の指導対局は、相手が加減したので勝ち負けをレーティングに数えない。中身(場面採点)だけ裏で解析して、棋力カルテに入れる
  // (docs/design/skill-measure-design.mdの13章。棋戦の印 guided で、ふつうの対局と見分ける)。
  if (measureMode.value && !measureCarry.value) {
    const insight = enqueuePlayInsight(loadPlayInsight(browserStorage()), {
      moves: [...moveHistory], color: humanColor.value === Color.WHITE ? "white" : "black", outcome, level, event: "guided",
    });
    savePlayInsight(browserStorage(), insight);
    playInsight.value = insight;
    void playInsightAnalysis.processQueue();
    return;
  }
  // やこびノートの統計用に、プレイヤーの手番と、終局時点の戦型・戦法・囲いを控える。
  const color = humanColor.value === Color.WHITE ? "white" : "black";
  const own = formationState.value[color];
  const other = formationState.value[color === "white" ? "black" : "white"];
  const applied = applyRatedGame(ratingState.value, {
    opponentLevel: level,
    outcome,
    color,
    profile: {
      battle: formationState.value.battle,
      rook: own.rook,
      // 囲いは終局の形でなく、1局でいちばん後に組んだ囲い(崩されても数える。docs/design/formation-detect-design.mdの17章)。
      castle: own.castle || lastFormedCastle(own),
      opponentRook: other.rook,
      opponentCastle: other.castle || lastFormedCastle(other),
      // 組んだ戦法(居飛車の棒銀・早繰り銀も。目録の名前に寄せ、親の名前と同じ名前は1局で1回。17章)。
      strategy: statFormationNames(matchFormationNames, STRATEGY_LABELS),
      opponentStrategy: statFormationNames(formedNamesFromState(formationState.value, color === "white" ? "black" : "white"), STRATEGY_LABELS),
    },
    event: tournament ? ryuoGame.value?.event ?? "ryuo" : "free",
    opponent: tournament ? ryuoOpponent.value?.name : undefined,
    stage: tournament ? ryuoGame.value?.label : undefined,
    // 大会の世界の難易度(やこびノートの「竜王戦（世界難度5）」。docs/design/tournament-strength-spread-design.mdの10章)。
    difficulty: tournament ? tournamentSeasonOf(ryuoGame.value)?.settings?.difficulty : undefined,
  });
  ratingState.value = applied.state;
  // 棋力カルテに材料があれば、Eloの代わりにカルテの見立てをレーティングにする(docs/design/skill-assessment-design.mdの6-3)。
  const profiled = applySkillProfileToRating({ mark: "game" });
  const after = profiled ? profiled.rating : applied.after;
  ratingChange.value = { before: applied.before, after, delta: after - applied.before };
  saveRatingState(browserStorage(), ratingState.value);
  sendSkillPayload((anon) => gamePayload({
    anon, app: "web", opponent: level as number, outcome, event: tournament ? ryuoGame.value?.event ?? "ryuo" : "free", plies: moveHistory.length,
  }));
  // 自由対局と、竜王戦のほかの大会の対局は、中身を裏で解析して、見立て・弱点の練習・自分の能力に使う(竜王戦は大会の統計で解析する)。
  // 棋譜解析を押さなくても読む。対局を始めたら止め、続きは次の機会に読む(docs/design/home-next-adaptive-design.mdの14章)。
  const ryuoStatsGame = tournament && (ryuoGame.value?.event ?? "ryuo") === "ryuo";
  if (!ryuoStatsGame) {
    const insight = enqueuePlayInsight(loadPlayInsight(browserStorage()), {
      moves: [...moveHistory], color, outcome, level, event: tournament ? ryuoGame.value?.event ?? "" : undefined,
    });
    savePlayInsight(browserStorage(), insight);
    playInsight.value = insight;
    void playInsightAnalysis.processQueue();
  }
}

/**
 * 終局の、勝ち負けの記録のほかの処理を1つ行う。失敗しても、大会の記録(recordTournamentOutcome)までは必ず進める
 * (止まると、同じ対局がくり返される。docs/design/meijin-design.mdの18章)。
 */
function finishStep<T>(step: () => T): T | null {
  try {
    return step();
  } catch (error) {
    console.error("終局の処理の一部に失敗しました。", error);
    return null;
  }
}

function finish(matchResult: MatchResult) {
  matchGeneration += 1;
  if (cpuTimer) clearTimeout(cpuTimer);
  cpuTimer = undefined;
  if (cpuSearchRunning) engine?.stop();
  cancelPlayerIdleAdvice();
  active.value = false;
  thinking.value = false;
  finishInsightLine = finishInsightFor(matchResult);
  result.value = matchResult;
  // 平手・対CPUで終局まで指した対局は、終盤戦の開始局面に使えるよう残す(短い対局は残さない)。
  if (normalizedMode.value === "cpu" && matchInitialSfen.value === STANDARD_SFEN && matchResult.winner && !researchMatch.value) {
    saveRecentGames(browserStorage(), addRecentGame(loadRecentGames(browserStorage()), {
      moves: [...moveHistory],
      winner: matchResult.winner === Color.BLACK ? "black" : "white",
      opponent: matchKind.value === "tournament" ? cpuDisplayName.value : `Lv.${cpuStrengthLevel() ?? ""}`,
    }));
  }
  // 1局指し終えたら、続けて遊んだ日に数える(すぐ投了した対局は数えない)。
  if (matchResult.moveCount >= 2 && !researchMatch.value) savePlayStreak(browserStorage(), recordPlay(loadPlayStreak(browserStorage())));
  // 詰みで決まったときは、止めてから結果画面を出す。勝ちは長く、負けは短く(core/effects/move-impact.mjs)。
  const outcome = !matchResult.winner
    ? "draw"
    : normalizedMode.value === "local" ? "none" : matchResult.winner === humanColor.value ? "win" : "loss";
  const finishing = finishImpact({ reason: matchResult.reason, outcome });
  cancelResultReveal();
  resultRevealSound = finishing.sound;
  if (finishing.stopMs > 0) {
    if (outcome !== "loss") showBoardImpact(IMPACT_STAGE.FINISH);
    resultRevealTimer = setTimeout(revealResult, finishing.stopMs);
  } else {
    revealResult();
  }
  // 研究の対局は、レーティング・コレクション・コツの回数に数えない(docs/design/research-mode-design.mdの3-6)。
  finishFxMs = 0;
  if (researchMatch.value) {
    ratingChange.value = null;
    collectionResult.value = null;
    matchFeats.value = [];
    finishFx.value = null;
    effectUnlocks.value = [];
    partnerResult.value = null;
  } else {
    // ペア将棋は半分が相棒の手なので、レーティング・コレクション・珍しい出来事に数えない(docs/design/pair-shogi-design.mdの2章の6)。
    if (pairGame.value) {
      ratingChange.value = null;
      collectionResult.value = null;
      matchFeats.value = [];
    } else {
      finishStep(() => recordRatedGame(matchResult));
      finishStep(() => recordCollection(outcome === "win"));
      if (outcome === "win" && matchResult.reason === "checkmate") finishStep(() => noteMateTips());
      finishStep(() => recordRareFeats(matchResult));
    }
    finishFxMs = finishStep(() => playFinishEffect(matchResult, outcome)) ?? 0;
    finishStep(() => recordPartnerOutcome(matchResult, outcome));
    // 演出を流すあいだ、結果の窓を開くのを待つ(大会は判子の長さに合わせる。盤を触れば、すぐ開く)。
    if (finishFxMs > finishing.stopMs && resultRevealTimer) {
      clearTimeout(resultRevealTimer);
      resultRevealTimer = setTimeout(revealResult, finishFxMs);
    }
  }
  const stageWeight = matchStage.value?.weight ?? "plain";
  const tournamentEvent = ryuoGame.value?.event ?? "ryuo";
  const tournamentFinish = matchKind.value === "tournament" && Boolean(ryuoGame.value) && Boolean(matchResult.winner);
  finishMilestone = null;
  finishCrowned = false;
  // 相手が師匠の1年の弟子かを見るため、期を記録する前の相手(docs/design/disciple-mode-design.mdの31章)。
  const finishedOpponentId = ryuoGame.value?.opponentId ?? "";
  // 読み切って勝ったら記録し、判子の下の言葉・観戦記・名場面の札に使う(docs/design/read-out-design.md)。相手と回戦が変わる前に。
  finishStep(() => {
    const stage = matchStage.value;
    readOut.finish({
      won: outcome === "win" && matchResult.reason === "checkmate", moves: [...moveHistory], initialSfen: matchInitialSfen.value,
      eventText: stage?.eventText ?? "", label: stage?.shortLabel ?? stage?.label ?? ryuoGame.value?.label ?? "",
      opponent: matchKind.value === "tournament" ? ryuoOpponent.value?.name ?? "" : cpuDisplayName.value,
      quiet: quietResult.value,
    });
    // 大会でない対局でも、「○手詰めを読み切り！」を読めるだけ待ってから結果の窓を開く(盤を触れば、すぐ開く)。
    if (readOut.win.value && !tournamentFinish && resultRevealTimer) {
      clearTimeout(resultRevealTimer);
      resultRevealTimer = setTimeout(revealResult, Math.max(FINISH_STAMP_MS, finishFxMs));
    }
  });
  // 1局の名前を決める。観戦記・名場面の札・結果の窓が、この名前を使う(docs/design/game-climax-design.md)。
  finishStep(() => climax.finish({
    own: ownMatch(), win: outcome === "draw" ? null : outcome === "win", reason: matchResult.reason, readOut: Boolean(readOut.win.value),
  }));
  // 相手が覚える記録も、期を記録する前に(覚えている棋士。docs/design/opponent-memory-design.md)。
  if (tournamentFinish) finishStep(() => opponentMemory.noteFinish(outcome === "win"));
  if (tournamentFinish) finishStep(() => rivals.noteFinish(outcome === "win"));
  // 詰ませて勝ったら、最後の寄せを数える(期を記録すると、相手と回戦が次の局に変わるので、その前に)。
  finishMate.value = tournamentFinish && !pairGame.value && outcome === "win" && matchResult.reason === "checkmate" ? finishStep(() => noteMateFinish()) : null;
  lastMyRelayKey.value = tournamentFinish && !pairGame.value ? finishStep(() => saveOwnGame(matchResult)) ?? "" : "";
  pendingPlayed = null;
  recordTournamentOutcome(matchResult);
  if (tournamentFinish && !pairGame.value) {
    writeTournamentKansenki(outcome === "win", matchResult.moveCount, matchResult.reason);
    recordTitleMeal(outcome === "win");
  }
  if (tournamentFinish) showFinishStamp(outcome === "win", { event: tournamentEvent, weight: stageWeight });
  if (tournamentFinish && !ryuoGame.value?.practice) noteOngaeshi(finishedOpponentId, outcome === "win");
  recordHighlights(matchResult, outcome === "win");
  const measuring = measureMode.value && matchKind.value === "normal" && normalizedMode.value === "cpu" && !tutorialMatch.value;
  measureMode.value = false;
  measureSession.value = measuring;
  measureReportDismissed.value = false;
  if (tutorialMatch.value) {
    const { lessonId, playerColor } = tutorialMatch.value;
    tutorialMatch.value = { lessonId, playerColor, report: tutorialMatchReport(matchResult, lessonId, playerColor) };
  }
  persistMatchState();
  emit("match-end", matchResult);
  if (window.parent !== window) {
    window.parent.postMessage({
      type: "shogi-match:result",
      version: 1,
      matchId: new URLSearchParams(window.location.search).get("match_id") ?? "",
      result: matchResult,
    }, window.location.origin);
  }
  // 棋力測定の対局は、続けて棋譜解析を始め、解析のあとに棋力を診断する。
  if (measuring) {
    measureWaitHidden.value = false;
    measureAnalyzing.value = true;
    void startKifuAnalysis().finally(() => { measureAnalyzing.value = false; });
  }
}

function applyMove(usi: string, actor: "player" | "cpu" | "mate") {
  const detourCandidate = actor === "player"
    ? openingGuideDetourCandidates.value.find(({ usi: candidateUsi }) => candidateUsi === usi)
    : undefined;
  const followedOpeningDecision = actor === "player" && openingGuideDecision.value?.usi === usi
    ? openingGuideDecision.value
    : detourCandidate
      ? {
          usi,
          source: detourCandidate.guideKind === "ai" ? "ai" as const : "plan" as const,
          phase: openingGuideDecision.value?.phase,
        }
      : null;
  const reusedHint = actor === "player" && latestHintAnalysis?.historyLength === moveHistory.length
    ? hintMoveAssessment(latestHintAnalysis.candidates, usi)
    : null;
  // 囲いを組む段階では、完成形までの距離が縮まなかった手だけを寄り道として数える。
  const castleDistanceBefore = actor === "player" && !reviewMode.value
    && castleGuidePhaseActive.value && !openingGuideAbandoned.value
    && !openingPlanExpired.value && !nearCompletionChoiceRequired.value
    ? openingCastleDistance({
        castleId: selectedCastle.value,
        color: playerColorKey.value,
        currentSfen: currentSfen.value,
      })
    : null;
  const movedWhileInCheck = castleDistanceBefore ? isSideToMoveInCheck(currentSfen.value) : false;
  const legalMoveCountBefore = actor === "player" && !reviewMode.value
    ? enumerateLegalMoves(record.value.position.clone()).length
    : 0;
  // 神の一手の判定で、捨て駒を見つけにくさとして加点し、駒を取る・逃げるといった当たり前の手を除く。
  const contextBefore = actor === "player" && !reviewMode.value && coachLevel.value === "detailed"
    ? moveContext(currentSfen.value, usi, moveHistory.at(-1) ?? "")
    : null;
  // 人の目に悪く見える手か(手損・利きの悪い駒打ち・悪形。神の一手の見つけにくさ。docs/design/magic-move-design.mdの4章)。
  const uglyBefore = contextBefore ? uglyMove(currentSfen.value, usi, { history: moveHistory, context: contextBefore }).kinds : [];
  const sfenBeforeMove = currentSfen.value;
  // 持ち時間を使い切ったあとの、この手の残り秒(指すと輪が消えるので、先に取る)。
  const clockLeft = actor === "player" && matchClock.playerByoyomi.value ? byoyomiState.value?.left ?? null : null;
  const move = active.value ? record.value.position.createMoveByUSI(usi) : null;
  if (!move || !record.value.append(move)) return false;
  syncPosition(usi);
  moveHistory.push(usi);
  if (castleDistanceBefore && !castleDistanceBefore.unreachable) {
    const castleDistanceAfter = openingCastleDistance({
      castleId: selectedCastle.value,
      color: playerColorKey.value,
      currentSfen: currentSfen.value,
    });
    if (castleDistanceAfter && !castleDistanceAfter.unreachable
      && castleDistanceAfter.distance < castleDistanceBefore.distance) {
      openingGuideDetourCount.value = 0;
    } else if (!movedWhileInCheck) {
      openingGuideDetourCount.value += 1;
      if (shouldAbandonOpeningGuide(openingGuideDetourCount.value)) {
        const castleLabel = OPENING_CASTLES.find(({ id }) => id === selectedCastle.value)?.label ?? "囲い";
        abandonCastleGuide(`${OPENING_GUIDE_MAX_DETOURS}手続けて${castleLabel}へ近づけなかったね！`);
      }
    }
  }
  if (actor === "cpu") {
    lastCpuCapture = move.capturedPieceType
      ? { historyLength: moveHistory.length, pieceType: move.capturedPieceType }
      : undefined;
  }
  if (actor === "player") {
    const enemyCamp = move.color === Color.BLACK ? move.to.rank <= 3 : move.to.rank >= 7;
    const previousMove = moveHistory.at(-2) ?? "";
    // USIの3・4文字目が移動先（駒打ちも同じ位置）。
    const recapture = Boolean(move.capturedPieceType) && previousMove.slice(2, 4) === move.to.usi;
    const destinationAttacked = Boolean(move.capturedPieceType) && enumerateLegalMoves(record.value.position.clone())
      .some(({ to }) => to.usi === move.to.usi);
    playerMoveFlair = {
      historyLength: moveHistory.length,
      usi,
      wasPromotion: move.promote,
      wasEnemyCampDrop: usi.includes("*") && enemyCamp,
      fromHint: Boolean(reusedHint),
      // 取り返しや合法手がほぼ無い局面の最善手は、褒めるほどの選択ではない。
      trivial: recapture || (legalMoveCountBefore > 0 && legalMoveCountBefore <= 2),
      sacrifice: contextBefore?.sacrifice ?? false,
      obvious: contextBefore?.obvious ?? false,
      ugly: uglyBefore,
      materialGain: move.capturedPieceType
        ? materialGain({
            capturedPieceType: move.capturedPieceType,
            moverPieceType: move.promote ? promotedPieceType(move.pieceType) : move.pieceType,
            destinationAttacked,
            opponentPreviousCapture: lastCpuCapture?.historyLength === moveHistory.length - 1
              ? lastCpuCapture.pieceType
              : undefined,
          })
        : 0,
      tesuji: detectTesuji({ sfenBefore: sfenBeforeMove, usi }),
      sfenBefore: sfenBeforeMove,
    };
    rareMoves.played(moveHistory.length);
    // 囲いの段階は上の距離判定で数え済みなので、ここでは戦法の寄り道だけを数える。
    if (!castleDistanceBefore && followedOpeningDecision?.source === "ai") {
      openingGuideDetourCount.value += 1;
      if (shouldAbandonOpeningGuide(openingGuideDetourCount.value)) {
        selectedStrategy.value = "";
        selectedCastle.value = "";
        openingGuideAbandoned.value = true;
        guideText.value = coachLevel.value === "off"
          ? ""
          : "3手寄り道したから、元の形へ戻すのは難しそう！ ここで切り替えて別の戦法や囲いを選ぼう！";
      }
    } else if (!castleDistanceBefore && followedOpeningDecision?.source === "plan") {
      // 予定手へ復帰できたら、寄り道の連続数を数え直す。
      openingGuideDetourCount.value = 0;
    }
    playerMoveHintAssessment = reusedHint ? {
      historyLength: moveHistory.length,
      beforeScore: reusedHint.beforeScore,
      afterScore: reusedHint.afterScore,
    } : undefined;
    latestHintAnalysis = undefined;
  }
  resetOpeningGuideSafety();
  clearHintMarks({ keepMistakeRing: actor !== "player" });
  if (actor === "cpu" && !pairMatch.mateTurn.value) senseDanger(sfenBeforeMove);
  openingFollowupCandidates.value = [];
  hintText.value = "";
  const terminalResult = resultAfterMove(record.value);
  // 棋譜検討中の分岐や「ここから対CPU」でも、実際に指した手には駒音を鳴らす。
  const givesCheck = isSideToMoveInCheck(currentSfen.value);
  const impact = moveImpact({
    capturedPieceType: move.capturedPieceType ?? null,
    promote: move.promote,
    drop: usi.includes("*"),
    check: givesCheck,
    checkmate: terminalResult?.reason === "checkmate",
  });
  moveSounds.play(selectMoveSound(
    move.capturedPieceType,
    terminalResult?.reason === "checkmate" || givesCheck,
    { promote: move.promote, drop: usi.includes("*") },
  ));
  // プレイヤーの王手・大駒を取る手は、CPUの応手を出す前に一瞬止める(ペア将棋の相棒の手も)。
  if (actor !== "cpu" && !reviewMode.value) holdForImpact(impact.stage);
  if (actor !== "cpu" && !reviewMode.value && pairGame.value) {
    const link = pairMatch.noteMove({
      usi, by: actor === "mate" ? "mate" : "user", sfenBefore: sfenBeforeMove, history: moveHistory, checkmate: terminalResult?.reason === "checkmate",
    });
    if (link) showPairLink(link);
  }
  // コレクションのために、プレイヤーが指した手筋(手筋図鑑の項目)を控える。
  if (actor === "player" && !reviewMode.value && normalizedMode.value === "cpu") {
    // 技の演出と同じ目録(docs/design/move-waza-design.mdの4-3)。垂れ歩・割り打ちの銀なども印になる。
    for (const { id } of detectWazaTesuji({ sfenBefore: sfenBeforeMove, usi, checkmate: terminalResult?.reason === "checkmate" })) {
      matchTesuji.add(id);
    }
  }
  if (!reviewMode.value && !terminalResult) climax.move(moveHistory.length, { mine: actor !== "cpu", check: givesCheck, clockLeft });
  if (actor === "player" && !reviewMode.value && readOut.move(moveHistory.length, givesCheck)) startReadOut();
  if (!reviewMode.value) {
    // 組み込む側には、プレイヤーが指していない手として知らせる。
    emit("match-move", { usi, actor: actor === "mate" ? "cpu" : actor, moveCount: moveCount.value, sfen: currentSfen.value });
    if (terminalResult) finish(terminalResult);
    else persistMatchState();
  }
  return true;
}

/** 相棒が読むあいだ、閃きと同じように盤を止めて、読んでいることを知らせる。 */
async function thinkForPartner(id: string, task: () => Promise<boolean>) {
  if (!engine) return;
  thinking.value = true;
  hintText.value = PARTNER_HELP_TEXT.reading(partnerEntry(id).short);
  try {
    await dedicatedCoachQueue.catch(() => undefined);
    hintText.value = await task() ? "" : PARTNER_HELP_TEXT.failed;
  } catch {
    hintText.value = PARTNER_HELP_TEXT.failed;
  } finally {
    engine?.applyStrengthOptions({ multiPv: 1 });
    thinking.value = false;
  }
}

async function showHint() {
  if (!canUseHint.value || !engine) return;
  thinking.value = true;
  hintText.value = "候補手を考えてるよ…";
  try {
    await dedicatedCoachQueue.catch(() => undefined);
    const hintSearch = getHintSearchSettings(props.mobile || boardLayout.value === "portrait");
    const candidates = await analyzeCoachPosition(
      hintSearch.nodes,
      hintSearch.maxTimeMs,
      hintSearch.multiPv,
    );
    latestHintAnalysis = {
      historyLength: moveHistory.length,
      candidates: candidates
        .filter(({ rank, move, score }) => (
          Number.isInteger(rank) && typeof move === "string"
          && (score?.type === "cp" || score?.type === "mate")
          && Number.isFinite(score.value)
        ))
        .map(({ rank, move, score }) => ({
          rank,
          move,
          score: score as EngineEvaluation,
        })),
    };
    const hintBestScore = latestHintAnalysis.candidates.find(({ rank }) => rank === 1)?.score;
    if (!reviewMode.value && record.value.position.color === humanColor.value && hintBestScore) {
      playerTurnScore = hintBestScore;
      playerTurnScoreHistoryLength = moveHistory.length;
    }
    const search = { move: candidates.find(({ rank }) => rank === 1)?.move ?? "", candidates };
    const moves = getHintMoves(search, 3);
    const arrowMoves = moves.map(({ move, score }) => ({
      usi: move, score: hintScoreForArrow(score),
    }));
    // 最善手が詰みの手なら、何手で詰むかを添える(読み筋が王手の連続のときだけ「N手詰め」と言う)。
    const bestHint = moves[0];
    const bestHintPv = candidates.find(({ move }) => move === bestHint.move)?.pv;
    const bestHintScore = bestHint.score as EngineEvaluation | undefined;
    const byChecks = bestHintScore?.type === "mate" && bestHintScore.value > 0
      ? mateLineByChecks(currentSfen.value, bestHintPv, bestHintScore.value)
      : null;
    const answerText = hintMoveText({
      moveText: formatSpokenMove(bestHint.move, currentSfen.value),
      score: bestHintScore,
      givesCheck: candidateGivesCheck(bestHint.move),
      byChecks,
    });
    if (!reviewMode.value) hintsRemaining.value -= 1;
    hintCandidates.value = arrowMoves;
    hintText.value = answerText;
  } catch (error) {
    hintText.value = `ヒントを出せませんでした: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    engine?.applyStrengthOptions({ multiPv: 1 });
    thinking.value = false;
  }
}

function rebuildRecord(moves: string[]) {
  const { nextRecord, nextFormationState } = recordAndFormationsFromMoves(
    matchInitialSfen.value,
    moves,
    hiraganaFormationMaster,
  );
  record.value = nextRecord;
  formationState.value = nextFormationState;
  moveHistory = [...moves];
  syncPosition(moveHistory.at(-1) ?? "");
}

function undoTurn() {
  if (!canUndo.value) return;
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  if (cpuTimer) clearTimeout(cpuTimer);
  if (reviewMode.value) reviewCpuGeneration += 1;
  openingPlanCompletionLocked.value = false;
  strategyCompletionLocked.value = false;
  castleCompletionLocked.value = false;
  const removeCount = (reviewMode.value && reviewCpuEnabled.value)
    || (!reviewMode.value && normalizedMode.value === "cpu" && moveHistory.length >= 2)
    ? !reviewMode.value && pairGame.value ? pairMatch.undoPlies.value : 2
    : 1;
  if (reviewMode.value) {
    reviewNavigation.value = rewindReviewMoves(
      reviewNavigation.value,
      removeCount,
      reviewCpuStartedAtPly.value,
    );
    rebuildRecord(visibleReviewMoves(reviewNavigation.value));
  } else {
    rebuildRecord(moveHistory.slice(0, -removeCount));
    coachAdviceHistory = pruneCoachAdviceAfterPly(coachAdviceHistory, moveHistory.length);
    pairMatch.trim(moveHistory.length);
    highlights.trim(moveHistory.length);
    greeting.trim(moveHistory.length);
    readOut.undo();
    climax.trim(moveHistory.length);
    rareMoves.trim(moveHistory.length);
    opponentMemory.trim(moveHistory.length);
  }
  if (openingPlanCurrentlyComplete.value) openingPlanCompletionLocked.value = true;
  if (!reviewMode.value) undosRemaining.value -= 1;
  playerTurnScore = undefined;
  playerTurnScoreHistoryLength = -1;
  latestHintAnalysis = undefined;
  playerMoveHintAssessment = undefined;
  playerMoveFlair = undefined;
  playerMoveBaseline = undefined;
  playerMoveBaselineGeneration += 1;
  lastCpuCapture = undefined;
  // 待ったで戻した局面には、連続・狙い・チャンス・詰みの記録は当てはまらない。
  aiStreak = 0;
  lastThreatAdvice = null;
  lastChancePly = -1;
  mateRun = null;
  turningPointState = rewindTurningPointState(turningPointState, moveHistory.length);
  clearHintMarks();
  resetOpeningFollowup();
  resetOpeningGuideSafety();
  openingGuideDetourCount.value = 0;
  openingGuideUnsafeTurns.value = 0;
  openingGuideUnsafeCountedPly = -1;
  openingGuideAbandoned.value = false;
  hintText.value = "";
  guideText.value = coachLevel.value === "off" ? "" : UNDO_GUIDE_TEXT;
  if (reviewMode.value) {
    scheduleReviewCpuMove();
  } else {
    scheduleOpeningGuideSafety();
    schedulePlayerMoveBaseline();
    schedulePlayerIdleAdvice();
    persistMatchState();
  }
}

function onReviewSliderInput(event: Event) {
  if (reviewCpuEnabled.value) return;
  const target = event.target as HTMLInputElement;
  const cursor = Math.max(0, Math.min(
    reviewNavigation.value.line.length,
    Math.trunc(Number(target.value)),
  ));
  reviewNavigation.value = moveReviewCursor(
    reviewNavigation.value,
    cursor - reviewNavigation.value.cursor,
  );
  rebuildRecord(visibleReviewMoves(reviewNavigation.value));
  clearHintMarks();
  hintText.value = "";
  refreshReviewCoachAdvice({ analyze: false });
}

function onAnalysisPositionSelect(event: Event) {
  if (reviewCpuEnabled.value) return;
  goToAnalysisPly(Number((event.target as HTMLSelectElement).value));
}

function analysisPositionOption(ply: number): string {
  // 分岐の局面には、本筋の解析の表記を使わない。
  const from = reviewBranchFrom.value;
  if (from !== null && ply > from) return `${ply}手目（分岐）`;
  const point = analysisPoints.value.find((candidate) => candidate.ply === ply);
  return point?.label ?? (ply === 0 ? "開始局面" : `${ply}手目`);
}

/*
 * 振り返りの今の局面の最善手と読み筋。本筋で解析済みなら棋譜解析の結果を使い、
 * 分岐などの解析していない局面は、その場で読む。読み筋は「読み筋を並べる」で使えるよう覚えておく。
 */
const reviewLine = ref<{ sfen: string; pv: string[] } | null>(null);
/** 振り返りの探索は、助言の探索と同じ順番待ちに並べ、同じエンジンで探索を重ねない。 */
function enqueueReviewSearch<T>(task: () => Promise<T>): Promise<T> {
  const run = Promise.all([
    reviewCoachQueue.catch(() => undefined),
    dedicatedCoachQueue.catch(() => undefined),
  ]).then(task);
  reviewCoachQueue = run.then(() => undefined, () => undefined);
  return run;
}
async function reviewPositionLine(): Promise<{ bestMove: string; pv: string[] } | null> {
  const point = analysisCurrentPoint.value;
  if (point?.bestMove) return { bestMove: point.bestMove, pv: point.pv?.length ? point.pv : [point.bestMove] };
  if (!canAnalyzeReviewPosition.value || !engine) return null;
  const sfen = currentSfen.value;
  thinking.value = true;
  hintText.value = "この局面を読んでるよ…";
  try {
    const budget = positionAnalysisBudget(props.mobile || boardLayout.value === "portrait");
    const candidates = await enqueueReviewSearch(() => (
      currentSfen.value === sfen ? analyzeCoachPosition(budget.nodes, budget.maxTimeMs, 1) : Promise.resolve([])
    ));
    if (currentSfen.value !== sfen) return null;
    const best = candidates.find(({ rank }) => rank === 1);
    if (!best?.move) {
      hintText.value = "この局面はうまく読めなかったよ…";
      return null;
    }
    return { bestMove: best.move, pv: best.pv?.length ? best.pv : [best.move] };
  } catch (error) {
    hintText.value = `この局面を読めませんでした: ${error instanceof Error ? error.message : String(error)}`;
    return null;
  } finally {
    engine?.applyStrengthOptions({ multiPv: 1 });
    thinking.value = false;
  }
}

async function showAnalysisLine() {
  const line = await reviewPositionLine();
  if (!line) return;
  reviewLine.value = { sfen: currentSfen.value, pv: line.pv };
  let labels = line.pv.slice(0, 6).join(" → ");
  try {
    labels = formatPrincipalVariation(line.pv, currentSfen.value, 6);
  } catch { /* 表記できない手はUSIのまま出す */ }
  hintText.value = `読み筋: ${labels}（その他の「読み筋を盤に並べる」で並べられるよ）`;
}

/** 直前に出した読み筋(読み・投了の理由)を、今の局面から分岐として並べる。▶で1手ずつ進められる。 */
function placeReviewLine() {
  const line = reviewLine.value;
  if (reviewCpuEnabled.value || !line || line.sfen !== currentSfen.value || !line.pv.length) return;
  coachAdviceScheduler.reset();
  reviewNavigation.value = previewReviewLine(reviewNavigation.value, line.pv);
  rebuildRecord(visibleReviewMoves(reviewNavigation.value));
  clearHintMarks();
  hintText.value = "読み筋を盤に並べたよ！ ▶で1手ずつ進めてみてね！";
  refreshReviewCoachAdvice();
}
const canPlaceReviewLine = computed(() => (
  !reviewCpuEnabled.value && Boolean(reviewLine.value?.pv.length) && reviewLine.value?.sfen === currentSfen.value
));

/*
 * 投了の理由。投了で終わった対局の最終局面を開いたら、投了図を深く読んで、詰み筋や形勢の差を話す。
 * 1局につき1回だけ読み、読み筋は「読み筋を並べる」で並べられる。
 */
const resignationExplanation = ref<ReturnType<typeof explainResignation> | null>(null);
let resignationRequested = false;
watch(result, () => {
  resignationExplanation.value = null;
  resignationRequested = false;
});
const atResignedPosition = computed(() => (
  reviewMode.value && result.value?.reason === "resignation" && !reviewCpuEnabled.value
  && isOnReviewMainLine(reviewNavigation.value)
  && reviewNavigation.value.cursor === reviewNavigation.value.mainLine.length
));
function showResignationExplanation() {
  const explanation = resignationExplanation.value;
  if (!explanation || !atResignedPosition.value) return;
  reviewLine.value = { sfen: currentSfen.value, pv: explanation.pv };
  hintText.value = explanation.pvLabel
    ? `${explanation.text} 読み筋: ${explanation.pvLabel}`
    : explanation.text;
}
function explainReviewResignation() {
  const finished = result.value;
  if (!atResignedPosition.value || !finished?.winner || !engine || !engineReady.value) return;
  // 棋譜解析は始めるときに探索を止めるので、途中で止められた浅い読みで説明しないよう、解析の後に読む。
  if (analysisRunning.value) return;
  if (resignationExplanation.value) {
    showResignationExplanation();
    return;
  }
  if (resignationRequested) return;
  resignationRequested = true;
  const sfen = currentSfen.value;
  const loser = finished.winner === Color.BLACK ? "white" : "black";
  enqueueReviewSearch(async () => {
    if (!atResignedPosition.value || currentSfen.value !== sfen || analysisRunning.value) {
      resignationRequested = false;
      return;
    }
    const settings = resignationSearchSettings(props.mobile || boardLayout.value === "portrait");
    const candidates = await analyzeCoachPosition(settings.nodes, settings.maxTimeMs, settings.multiPv);
    if (!candidates.length) {
      resignationRequested = false;
      return;
    }
    resignationExplanation.value = explainResignation({ sfen, candidates, loser });
    showResignationExplanation();
  })
  .catch(() => { resignationRequested = false; })
  .finally(() => engine?.applyStrengthOptions({ multiPv: 1 }));
}
watch([atResignedPosition, analysisRunning], ([atResigned, running]) => {
  if (atResigned && !running) explainReviewResignation();
});

function navigateAnalysis(delta: number) {
  if (reviewCpuEnabled.value) return;
  reviewNavigation.value = moveReviewCursor(reviewNavigation.value, delta);
  rebuildRecord(visibleReviewMoves(reviewNavigation.value));
  clearHintMarks();
  hintText.value = "";
  refreshReviewCoachAdvice();
}

function returnToMainLine() {
  // 感想戦中に本筋へ戻るときは、感想戦をやめてから戻る。
  if (reviewCpuEnabled.value) stopReviewCpu();
  coachAdviceScheduler.reset();
  reviewNavigation.value = returnReviewToMainLine(reviewNavigation.value);
  rebuildRecord(visibleReviewMoves(reviewNavigation.value));
  clearHintMarks();
  hintText.value = "";
  guideText.value = coachLevel.value === "off" ? "" : "本筋の局面に戻したよ！";
  refreshReviewCoachAdvice();
}

function onPlayerMove(usi: string) {
  if (!canMove.value) return;
  // 封じ手の番は、盤に出す前に確認する(docs/design/seal-break-design.mdの2-2)。
  if (sealTurn.value) {
    askSeal(usi);
    return;
  }
  if (!applyMove(usi, "player")) return;
  cancelPlayerIdleAdvice();
  // プレイヤーが指したら裏の助言探索を中断し、CPU本体へエンジンを明け渡す。
  const assistSearchInterrupted = !reviewMode.value && assistSearchControl.interrupt();
  if (assistSearchInterrupted) engine?.stop();
  if (reviewMode.value) {
    reviewNavigation.value = appendReviewMove(reviewNavigation.value, usi);
    if (guidedReview.value) {
      // 振り返り中は、問題の答え合わせだけをする。問題以外で指したら一時停止する。
      if (guidedReview.value.phase === "quiz") checkGuidedReviewMove(usi);
      else if (guidedReview.value.phase === "playing") toggleGuidedReviewPause();
      return;
    }
    if (reviewCpuEnabled.value) {
      scheduleReviewCpuMove();
    } else {
      scheduleReviewCoachAdvice();
    }
  } else {
    scheduleCpuMove();
  }
}

/*
 * 感想戦。検討中に盤で指した手に、対局相手のCPUが対局と同じ強さで応える。
 * 押した時点で相手の手番なら、すぐに相手が指す。待ったは感想戦を始めた局面まで何度でも使える。
 */
const canStartKansousen = computed(() => (
  reviewMode.value && engineReady.value && !analysisRunning.value && !guidedReview.value
));
function toggleKansousen() {
  if (reviewCpuEnabled.value) stopReviewCpu();
  else void startReviewCpu();
}

async function startReviewCpu() {
  if (!canStartKansousen.value || reviewCpuEnabled.value) return;
  coachAdviceScheduler.reset();
  // 助言の探索を止め、エンジンが空いてから相手に指させる。
  reviewCoachGeneration += 1;
  engine?.stop();
  await reviewCoachQueue.catch(() => undefined);
  if (!canStartKansousen.value || reviewCpuEnabled.value) return;
  thinking.value = false;
  reviewCpuGeneration += 1;
  reviewCpuStartedAtPly.value = moveHistory.length;
  reviewCpuEnabled.value = true;
  analysisMenuOpen.value = false;
  clearHintMarks();
  hintText.value = "";
  const cpuTurn = record.value.position.color !== humanColor.value;
  guideText.value = coachLevel.value === "off"
    ? ""
    : cpuTurn
      ? `感想戦スタート！ ${props.cpuPlayerName}ならどう指すかな？`
      : `感想戦スタート！ 好きに指してみて、${props.cpuPlayerName}の応手を見せるよ！`;
  scheduleReviewCpuMove();
}

function stopReviewCpu() {
  if (!reviewCpuEnabled.value) return;
  coachAdviceScheduler.reset();
  reviewCpuEnabled.value = false;
  reviewCpuStartedAtPly.value = 0;
  reviewCpuGeneration += 1;
  if (cpuTimer) {
    clearTimeout(cpuTimer);
    cpuTimer = undefined;
  }
  if (thinking.value) engine?.stop();
  thinking.value = false;
  guideText.value = coachLevel.value === "off" ? "" : "感想戦おしまい！";
}

function scheduleReviewCpuMove() {
  if (
    !reviewMode.value || !reviewCpuEnabled.value || !active.value
    || record.value.position.color === humanColor.value || thinking.value
  ) return;
  const generation = reviewCpuGeneration;
  thinking.value = true;
  cpuTimer = setTimeout(async () => {
    try {
      if (
        generation !== reviewCpuGeneration || !reviewCpuEnabled.value
        || record.value.position.color === humanColor.value
      ) return;
      const strength = getStrengthSearchSettings(searchNodes.value);
      const legalMoves = enumerateLegalMoves(record.value.position).map(({ usi: moveUsi }) => moveUsi);
      // ロジックAIのLv(24級〜16級)は、感想戦でもロジックAIで応じる(エンジンは使わない)。
      const logicLevel = cpuLogicLevel.value;
      let search;
      let verify;
      let probe;
      if (logicLevel === null && !usesNaturalMoveOnly(searchNodes.value) && engine && engineReady.value) {
        const enginePosition = currentEnginePosition();
        engine.applyStrengthOptions({ multiPv: strength.multiPv });
        await engine.setSearchThreads(strength.searchThreads);
        engine.setPosition(enginePosition);
        startCpuGauge(strength.nodes);
        search = await engine.go({
          nodes: strength.nodes,
          maxTimeMs: 8000,
          onNodes: updateCpuGauge,
        });
        finishCpuGauge();
        if (generation !== reviewCpuGeneration || !reviewCpuEnabled.value) return;
        verify = cpuOversightVerifier(
          enginePosition,
          () => generation === reviewCpuGeneration && reviewCpuEnabled.value,
        );
        probe = cpuRiskProbe(
          enginePosition,
          () => generation === reviewCpuGeneration && reviewCpuEnabled.value,
        );
      }
      const humanChoice = await tryHumanMove({
        predict: humanPolicy.predict, strength, sfen: record.value.position.sfen, initialSfen: matchInitialSfen.value,
        legalMoves, moveHistory: [...moveHistory], search, verify,
      });
      if (generation !== reviewCpuGeneration || !reviewCpuEnabled.value) return;
      const choice = humanChoice ? humanChoice : logicLevel !== null
        ? chooseLogicMove({ sfen: record.value.position.sfen, legalMoves, level: logicLevel, moveHistory })
        : strength.logicHybrid
        ? (await chooseAwareMove({ strength, sfen: record.value.position.sfen, legalMoves, moveHistory, search, verify, probe }))
          ?? chooseLogicMove({ sfen: record.value.position.sfen, legalMoves, moveHistory, level: 10 })
        : await chooseCpuMove({
          strength,
          sfen: record.value.position.sfen,
          legalMoves,
          moveHistory,
          search,
          verify,
          probe,
        });
      if (generation !== reviewCpuGeneration || !reviewCpuEnabled.value) return;
      const usi = choice?.move ?? "";
      if (!usi) {
        reviewCpuEnabled.value = false;
        guideText.value = coachLevel.value === "off" ? "" : "この局面はもう指せる手がないよ！";
        return;
      }
      if (applyMove(usi, "cpu")) {
        reviewNavigation.value = appendReviewMove(reviewNavigation.value, usi);
        guideText.value = coachLevel.value === "off" ? "" : `${props.cpuPlayerName}の応手はこれだよ！ 次はあなたの番！`;
      }
    } catch (error) {
      if (generation !== reviewCpuGeneration) return;
      const message = error instanceof Error ? error.message : String(error);
      errorMessage.value = `感想戦の思考に失敗しました: ${message}`;
      if (getStrengthSearchSettings(searchNodes.value).logicHybrid) {
        const fallback = chooseLogicMove({ sfen: record.value.position.sfen,
          legalMoves: enumerateLegalMoves(record.value.position).map(({ usi }) => usi), moveHistory, level: 10 });
        if (fallback && applyMove(fallback.move, "cpu")) reviewNavigation.value = appendReviewMove(reviewNavigation.value, fallback.move);
      }
    } finally {
      if (generation === reviewCpuGeneration) thinking.value = false;
    }
  }, Math.max(0, props.cpuDelayMs));
}

// 自由対局の将棋AI(論理)(41章)。考え方はWorkerで動かし(useThinkWorker.ts)、開いたときにだけ読み込む(最初のJSに入れない)。
let reasonThinker: { think: (request: any) => Promise<any>; dispose: () => void } | null = null;
onBeforeUnmount(() => reasonThinker?.dispose());
async function reasonCpuMove(planMove: string | null, legalMoves: string[]) {
  if (!reasonThinker) {
    try {
      const { createThinker } = await import("../../composables/match/useThinkWorker");
      reasonThinker = createThinker();
    } catch (error) {
      // 公開し直して読み込みに失敗したら、1回だけ読み込み直すか一言で知らせ、この手はロジックAIで指す。
      onLazyLoadError(error);
      return chooseLogicMove({ sfen: record.value.position.sfen, legalMoves, moveHistory, level: 10, planMove });
    }
  }
  const sfen = record.value.position.sfen;
  const lastMove = moveHistory.at(-1) ?? null;
  const plyAfter = moveCount.value + 1;
  const thought = await reasonThinker.think({
    sfen,
    levels: reasonLevels(reasonLevel.value),
    planMove,
    seed: (Math.random() * 0x7fffffff) | 0,
    lastMove,
    history: moveHistory.slice(-8),
    era: "reiwa",
    ply: plyAfter,
  });
  const move = typeof thought?.move === "string" && legalMoves.includes(thought.move) ? thought.move : "";
  if (move) void noteReasonThought(sfen, thought, lastMove, plyAfter);
  return move ? { move } : chooseLogicMove({ sfen: record.value.position.sfen, legalMoves, moveHistory, level: 10, planMove });
}

// 将棋AI(論理)の心の声(docs/design/disciple-mode-design.mdの43章)。盤の枠が十分に大きい画面(タブレット・PC)だけ、上側の名札の横に出す。
// 選んだ理由(考えたときの記録)を言葉にするだけで、新しく読まない。言葉の部品は将棋AI(論理)と一緒に遅れて読む。
let reasonVoiceModule: typeof import("../../core/ai/reason-voice.mjs") | null = null;
async function noteReasonThought(sfen: string, thought: any, lastMove: string | null, ply: number) {
  const generation = matchGeneration;
  try {
    reasonVoiceModule ??= await import("../../core/ai/reason-voice.mjs");
  } catch (error) {
    onLazyLoadError(error);
    return;
  }
  if (generation !== matchGeneration) return;
  const voice = reasonVoiceModule.reasonVoice({ sfen, thought, lastMove, expected: reasonExpects || null });
  reasonExpects = voice?.expects ?? "";
  if (!voice) return;
  // plyは指したあとの手数。待ったで戻ったら(手数が減ったら)出さない。
  reasonThought.value = { id: Date.now(), lines: voice.lines, text: voice.text, ply };
}
const opponentThought = computed(() => {
  const thought = reasonThought.value;
  if (!thought || !usesReasonAi.value || reviewMode.value || !active.value) return null;
  if (uiBoardSize.value.width < REASON_THOUGHT_MIN_BOARD_PX || boardLayout.value === "portrait") return null;
  if (moveCount.value < thought.ply) return null;
  return thought;
});

async function scheduleCpuMove() {
  if (
    !active.value ||
    reviewMode.value ||
    normalizedMode.value !== "cpu" ||
    (record.value.position.color === humanColor.value && !pairMatch.mateTurn.value)
  ) return;
  if (!engineReady.value && !engineUnavailable.value) return;
  thinking.value = true;
  // ペア将棋の相棒の手番も、CPUの手番と同じ所から始める(始める・再開・エンジンの準備のあと、どこから呼んでも抜けない)。
  if (pairMatch.mateTurn.value) {
    schedulePairMateMove();
    return;
  }
  // ペア将棋は、相手の2人の強さが違う。
  if (pairMatch.rival.value) searchNodes.value = strengthValueOfLevel(pairMatch.rival.value.level);
  const generation = matchGeneration;
  // 大会の対局では、相手がこの手で使う持ち時間を決め、考えているあいだ時計を早送りで減らす(15章)。
  const cpuClock = matchClock.beginCpuThink();
  cpuTimer = setTimeout(async () => {
    cpuTimer = undefined;
    try {
      // 操作を妨げずに走らせた助言探索と、CPU本体の探索を同じエンジン上で競合させない。
      await dedicatedCoachQueue;
      if (generation !== matchGeneration) return;
      if (!active.value || reviewMode.value || record.value.position.color === humanColor.value) {
        thinking.value = false;
        return;
      }
      let usi = "";
      let selectedCpuScore: { type: "cp" | "mate"; value: number } | undefined;
      // 相手のミス(N5)を言うための、CPUの読みの最善と選んだ手の評価(同じ物差しにそろえた値)。
      let cpuSlip: { best?: EngineEvaluation; selected?: EngineEvaluation; reply: string } | null = null;
      let moveFeedback: { key: string; text: string } | null = null;
      const playerMoveHistoryLength = moveHistory.length;
      const reusedHintAssessment = playerMoveHintAssessment?.historyLength === playerMoveHistoryLength
        ? playerMoveHintAssessment
        : undefined;
      playerMoveHintAssessment = undefined;
      const moveFlair = playerMoveFlair?.historyLength === playerMoveHistoryLength
        ? playerMoveFlair
        : undefined;
      playerMoveFlair = undefined;
      const comparableBeforeScore = reusedHintAssessment?.beforeScore
        ?? (playerTurnScoreHistoryLength === playerMoveHistoryLength - 1
          ? playerTurnScore
          : undefined);
      // 悪手判定は、着手の前後を同じ深さで読んで比べる。この読みは、相手の思考時間として、CPUの探索の前に行う。
      // 悪手・かち込みは、相手が考えている間に伝える。
      // プレイヤーが指した直後だけ読む(CPUが先手の初手や、リロードで再開したCPUの手番では読まない)。
      let judged: { before: EngineEvaluation; after: EngineEvaluation; afterPv: string[]; beforePv: string[] } | null = null;
      let shownFeedbackKey = "";
      // 強い人がまず選ばない最善手か。予測を使えない端末ではnull。
      let rareFind: Awaited<ReturnType<typeof rareMoves.judge>> = null;
      if (moveFlair) {
        cpuSearchRunning = true;
        cpuSearchGeneration = generation;
        try {
          judged = await judgePlayerMove(() => generation === matchGeneration);
          if (judged && generation === matchGeneration) {
            const base = playerMoveBaseline?.historyLength === playerMoveHistoryLength - 1 ? playerMoveBaseline : undefined;
            const second = base?.deep.find(({ rank }) => rank === 2)?.score;
            rareFind = await rareMoves.judge(playerMoveHistoryLength, {
              before: judged.before, after: judged.after, best: judged.beforePv[0], shallow: base?.shallow,
              // 閃きで指した手と、誰でも指す手は、神の一手にしない。どの手でも勝つ局面も読まない。
              decided: moveFlair.fromHint || moveFlair.trivial || Boolean(second && scoreWinRate(second) >= 99),
            }).catch(() => null);
          }
        } catch {
          judged = null;
        } finally {
          if (cpuSearchGeneration === generation) cpuSearchRunning = false;
        }
        if (generation !== matchGeneration) return;
        // 閃きの候補・読みの最善手を指したときは、深さの違う読みを混ぜずに比べる(悪手と言わない)。
        const scored = judgedMoveScores({ judged, hint: reusedHintAssessment, playedUsi: moveFlair.usi });
        // 勝っている局面の神の一手は、評価値だけが大きく下がることがある。悪手とは言わない。
        if (judged && scored && !rareFind?.god) {
          // 悪手のときは、相手のいちばんの応手から「なぜ悪いか」を1つ添える。
          moveFeedback = withMistakeReason(getMoveFeedback({
            level: coachLevel.value,
            beforeScore: scored.before,
            afterScore: scored.after,
            wasPromotion: moveFlair.wasPromotion,
            wasEnemyCampDrop: moveFlair.wasEnemyCampDrop,
          }), mistakeReason({
            sfenAfter: record.value.position.sfen,
            playedUsi: moveHistory[moveHistory.length - 1] ?? "",
            pv: judged.afterPv,
            playerColor: humanColor.value === Color.WHITE ? "white" : "black",
          }));
          // 指す前にあった詰み・タダの駒を逃したら、悪手の指摘より具体的なので、こちらを言う(N4)。
          moveFeedback = missedChanceAdvice({
            sfenBefore: moveFlair.sfenBefore,
            playedUsi: moveFlair.usi,
            before: scored.before,
            after: scored.after,
            beforePv: judged.beforePv,
          }) ?? moveFeedback;
          if (moveFeedback) {
            showCoachAdvice(moveFeedback);
            shownFeedbackKey = moveFeedback.key;
            // 悪手の理由で「取られちゃう」と言った駒に、次の手を指すまで赤い輪を出す(N2)。
            if (!readOut.quiet.value && /^move-(blunder|mistake)/.test(moveFeedback.key)) {
              mistakeRingSquare.value = mistakeTarget({
                sfenAfter: record.value.position.sfen,
                pv: judged.afterPv,
                playerColor: humanColor.value === Color.WHITE ? "white" : "black",
              });
            }
          }
        }
      }
      const openingPlanMove = strategyMove();
      const openingMove = openingPlanMove?.usi;
      const openingMovePhase = openingPlanMove?.phase ?? "strategy";
      const allowedCpuMoves = cpuMovesAllowedByBishopSetting();
      const allowedCpuMoveIds = new Set(allowedCpuMoves.map(({ usi: moveUsi }) => moveUsi));
      const allowedOpeningMove = openingMove && allowedCpuMoveIds.has(openingMove)
        ? openingMove
        : undefined;
      const cpuOpeningTurn = currentCpuOpeningTurn();
      const forceConfiguredOpening = shouldForceConfiguredCpuOpening({
        configuredFirstMove: cpuFirstMove.value,
        bishopPreference: cpuBishopPreference.value,
        openingMove: allowedOpeningMove,
        cpuColor: cpuOpeningTurn.cpuColor,
        cpuMoveCount: cpuOpeningTurn.cpuMoves.length,
        cpuMoves: cpuOpeningTurn.cpuMoves,
      });
      // 竜王戦の相手は、棋風と、この場面で働く特徴を強さ設定に反映する(探索の前は探索量、探索のあとは手の選び方)。
      // 対策の練習対局でも、相手の棋風と特徴で指す。前の対局を研究してきた相手は、当たり外れを序盤の手に反映する。
      opponentMemory.observe();
      const cpuCharacter = opponentMemory.tune(pairMatch.rival.value ? pairMatch.rival.value.character ?? null : ryuoGame.value ? ryuoOpponent.value?.character ?? null : (lesson.practice.value ?? ryuoCounterOpponent.value)?.character ?? null);
      // 大会の棋士は、いちばん下のLvでも「覚えたての子供」の指し方にはしない(docs/design/cpu-human-model-design.mdの17章)。
      const levelStrength = getStrengthSearchSettings(searchNodes.value);
      const baseStrength = cpuCharacter || ryuoGame.value || pairMatch.rival.value ? grownStrength(levelStrength) : levelStrength;
      // 持ち時間の重圧(残りが少ない・秒読み・長考)も、棋風と同じつまみで効かせる。棋風のない相手は、空の棋風で重圧だけ。
      const clockPressure = cpuClock ? { pressure: cpuClock.pressure, short: cpuClock.short } : null;
      const strengthCharacter = cpuCharacter ?? (clockEffect(clockPressure) ? NO_CHARACTER : null);
      const cpuSituation = strengthCharacter
        ? characterSituation({ sfen: record.value.position.sfen, ply: moveHistory.length })
        : null;
      const characterStrength = (advantage?: number) => (strengthCharacter && cpuSituation
        ? applyCharacter(baseStrength, strengthCharacter, { ...cpuSituation, advantage, clock: clockPressure }, { skill: cpuStrengthPreset.value.skill })
        : baseStrength);
      const strength = characterStrength();
      const allowedCpuMoveList = allowedCpuMoves.map(({ usi: moveUsi }) => moveUsi);
      const naturalCpuMove = async () => (await chooseCpuMove({
        strength,
        sfen: record.value.position.sfen,
        legalMoves: allowedCpuMoveList,
        moveHistory,
      }))?.move ?? "";
      // 覚えたての子供(Lv0〜3)は定跡を知らないので、おまかせの作戦では指さない。遊ぶ人が作戦を選んだときは、それに従う。
      const humanPlanMove = strength.policy?.unaware && !cpuOpeningChosen() ? null : allowedOpeningMove ?? null;
      const humanCpuMoveWithoutEngine = () => tryHumanMove({
        predict: humanPolicy.predict, strength, sfen: record.value.position.sfen, initialSfen: matchInitialSfen.value,
        legalMoves: allowedCpuMoveList, moveHistory: [...moveHistory], planMove: humanPlanMove,
      });
      // Lv0でも、対局設定で指定された序盤の作戦手は優先する。
      if (humanPlanMove && usesNaturalMoveOnly(searchNodes.value)) {
        usi = humanPlanMove;
      } else if (usesNaturalMoveOnly(searchNodes.value)) {
        usi = (await humanCpuMoveWithoutEngine())?.move ?? allowedOpeningMove ?? await naturalCpuMove();
      } else if (engine && engineReady.value) {
        // 棋力測定の指導対局は、強めの読み(GUIDE_SEARCH)で候補を多く読み、帯へ寄せる手を選ぶ(docs/design/skill-measure-design.mdの13章)。
        const guideStrength = measureGuided.value ? { nodes: GUIDE_SEARCH.nodes } : null;
        engine.applyStrengthOptions({ multiPv: guideStrength ? GUIDE_SEARCH.multiPv : strength.multiPv });
        cpuSearchRunning = true;
        cpuSearchGeneration = generation;
        // Lv40だけ2スレッドで読む。ほかのレベルは校正どおり1スレッドに戻す。
        await engine.setSearchThreads(strength.searchThreads);
        // setPositionが「position sfen」を付けるため、SFENだけを渡す。
        const enginePosition = currentEnginePosition();
        engine.setPosition(enginePosition);
        startCpuGauge(guideStrength?.nodes ?? strength.nodes);
        const search = await engine.go({
          nodes: guideStrength?.nodes ?? strength.nodes,
          // ペア将棋は、自分の番までに3手待つので、1手を長く待たせない。
          maxTimeMs: pairGame.value ? PAIR_RIVAL_MAX_MS : 60000,
          searchMoves: [...allowedCpuMoveIds],
          onNodes: updateCpuGauge,
        });
        finishCpuGauge();
        if (cpuSearchGeneration === generation) cpuSearchRunning = false;
        if (generation !== matchGeneration) return;
        const bestCpuScore = search.candidates.find((candidate) => candidate.rank === 1)?.score;
        // 形勢で働く特徴(劣勢でも崩れない・優勢で緩む)は、探索の評価値(CPUの手番から見た値)で決める。
        const selectionStrength = characterStrength(comparableScore(bestCpuScore));
        // 閃き候補を指した場合は、深さの違う再探索と混ぜず同じ探索内で比較する。
        const playerAfterScore = reusedHintAssessment?.afterScore ?? scoreForPlayer(
          bestCpuScore,
          record.value.position.color,
          humanColor.value,
        );
        // 悪手判定の読みができなかったときだけ、CPU本体の探索の評価値で比べる。
        if (!judged) {
          moveFeedback = getMoveFeedback({
            level: coachLevel.value,
            beforeScore: comparableBeforeScore,
            afterScore: playerAfterScore,
            wasPromotion: moveFlair?.wasPromotion,
            wasEnemyCampDrop: moveFlair?.wasEnemyCampDrop,
          });
        }
        // 悪手の指摘を最優先し、それ以外では好手や形勢の転換点を褒める。
        const mistake = moveFeedback && /move-(blunder|mistake)/.test(moveFeedback.key);
        const praise = await playerMovePraise({
          historyLength: playerMoveHistoryLength,
          flair: moveFlair,
          beforeScore: judged?.before ?? comparableBeforeScore,
          afterScore: judged?.after ?? playerAfterScore,
          fallback: moveFeedback,
          cpuCandidates: search.candidates,
          generation,
          rare: rareFind,
          judgedBest: judged?.beforePv[0],
        });
        if (!mistake) moveFeedback = withMealPower(praise);
      // この評価は、CPU着手ではなく直前のプレイヤー着手に対するもの。
      // CPUの駒を動かす前に表示を確定し、相手の手への反応に見えないようにする。
        if (moveFeedback && moveFeedback.key !== shownFeedbackKey) {
          showCoachAdvice(moveFeedback);
          // ほめ言葉は、何が良かったかを読めるよう、CPUの応手を出す前に止める。神の一手は盤も光らせる。
          const praiseStage = praiseImpactStage(moveFeedback.key);
          // 読み切り中は、ほめ言葉と同じく光と音も控える(良い手かどうかも答えになる)。
          if (!readOut.quiet.value) {
            holdForImpact(praiseStage);
            showBoardImpact(praiseStage);
          }
          if (praiseStage === IMPACT_STAGE.GOD) {
            if (!readOut.quiet.value) moveSounds.play("god");
            matchGodMoves += 1;
            highlights.note("god", playerMoveHistoryLength, moveFlair);
          }
          if (moveFeedback.key === "praise-find-move") rareMoves.noteFound(playerMoveHistoryLength);
          if (moveFeedback.key === "praise-hard-move") highlights.note("hard", playerMoveHistoryLength, moveFlair);
          await nextTick();
          if (generation !== matchGeneration) return;
        }
        climax.showReversal(playerMoveHistoryLength, moveFeedback?.key === "praise-god-move");
        // MultiPVの候補数は合法手より少ないため、作戦の定跡手が候補に入っていない
        // 局面でも専用探索で評価してから、AI最善手との比較を行う。
        let searchedCandidates = search.candidates;
        // ロジックAIのLv(24級〜16級)は、ロジックAIで指す。上の探索は、直前のプレイヤーの手への助言にだけ使う。
        const logicLevel = cpuLogicLevel.value;
        if (
          logicLevel === null && !selectionStrength.logicHybrid
          && allowedOpeningMove && !forceConfiguredOpening
          && !searchedCandidates.some(({ move }) => move === allowedOpeningMove)
        ) {
          engine.setPosition(enginePosition);
          cpuSearchRunning = true;
          cpuSearchGeneration = generation;
          const forced = await engine.go({
            nodes: strength.nodes,
            maxTimeMs: 60000,
            searchMoves: [allowedOpeningMove],
          });
          if (cpuSearchGeneration === generation) cpuSearchRunning = false;
          if (generation !== matchGeneration) return;
          const forcedCandidate = forced.candidates.find(({ rank }) => rank === 1);
          if (forcedCandidate) {
            searchedCandidates = [
              ...searchedCandidates,
              { ...forcedCandidate, rank: strength.multiPv + 1, move: allowedOpeningMove },
            ];
          }
        }
        // 新しい選び方では、作戦手の専用評価も不足候補の評価と同じ1回にまとめる。
        // 作戦手の評価差許容は、やこび姫補助と同じ戦法・囲いの基準に合わせる。
        // ただし強いCPUほどAI最善を優先するため、探索設定の上限は超えない。
        // 低レベルほど倍率を大きくし、多少評価が下がっても決めた作戦の形を作り続ける。
        const planScoreLimit = Math.min(
          openingGuideScoreLossLimit(cpuOpeningPlan?.strategyId ?? "", openingMovePhase)
            * strength.openingPlanScoreScale,
          strength.maxScoreLoss,
        );
        const safeOpening = allowedOpeningMove && !forceConfiguredOpening && logicLevel === null && !selectionStrength.logicHybrid
          ? chooseSafeOpeningMove(allowedOpeningMove, searchedCandidates, planScoreLimit)
          : null;
        const verifyCpuMoves = async (searchMoves: string[], nodes: number) => {
          cpuSearchRunning = true;
          cpuSearchGeneration = generation;
          try {
            return await cpuOversightVerifier(enginePosition, () => generation === matchGeneration)(searchMoves, nodes);
          } finally {
            if (cpuSearchGeneration === generation) cpuSearchRunning = false;
          }
        };
        // 指導対局(13章): 序盤の作戦の手のあいだは作戦どおり、そのあとは帯へ寄せる手・問いの手。
        const guided = guideStrength && !(allowedOpeningMove && moveHistory.length < GUIDE_FROM_PLY)
          ? chooseGuidedMove({ sfen: record.value.position.sfen, candidates: searchedCandidates, ply: moveHistory.length, legalMoves: allowedCpuMoveList })
          : null;
        // 人間の指し手の予測で指す(docs/design/cpu-human-model-design.mdの17章)。読み込み前と読めない端末では、今までの選び方で指す。
        const humanChoice = (forceConfiguredOpening && allowedOpeningMove) || guided || usesReasonAi.value ? null : await tryHumanMove({
          predict: humanPolicy.predict, strength: selectionStrength, sfen: record.value.position.sfen, initialSfen: matchInitialSfen.value,
          legalMoves: allowedCpuMoveList, moveHistory: [...moveHistory], search, planMove: humanPlanMove, planScoreLossLimit: planScoreLimit,
          verify: verifyCpuMoves,
        });
        if (generation !== matchGeneration) return;
        let selection = forceConfiguredOpening && allowedOpeningMove
          ? { move: allowedOpeningMove }
          : guided
          ? { move: guided.move }
          : usesReasonAi.value
          ? await reasonCpuMove(allowedOpeningMove ?? null, allowedCpuMoveList)
          : humanChoice
          ? humanChoice
          : logicLevel !== null
          ? chooseLogicMove({
            sfen: record.value.position.sfen,
            legalMoves: allowedCpuMoveList,
            level: logicLevel,
            moveHistory,
            planMove: allowedOpeningMove ?? null,
          })
          : safeOpening
          ? {
            move: safeOpening.usi,
            rank: searchedCandidates.find(({ move }) => move === safeOpening.usi)?.rank ?? 1,
            }
          : await (selectionStrength.logicHybrid ? chooseAwareMove : chooseCpuMove)({
            strength: selectionStrength,
            sfen: record.value.position.sfen,
            legalMoves: allowedCpuMoveList,
            moveHistory,
            search: { ...search, candidates: searchedCandidates },
            ...(selectionStrength.logicHybrid ? { planMove: allowedOpeningMove ?? null, planScoreLossLimit: planScoreLimit } : {}),
            blunderAllowed: canBlunder(selectionStrength, cpuBlunderPlies, moveHistory.length),
            ...(selectionStrength.logicHybrid
              ? { blunderAllowance: humanBlunderAllowance(selectionStrength.human?.limit, cpuHumanBlunders, moveHistory.length) } : {}),
            verify: verifyCpuMoves,
            probe: async (moves: string[], options: { nodes: number, multiPv: number }) => {
              cpuSearchRunning = true;
              cpuSearchGeneration = generation;
              try {
                return await cpuRiskProbe(enginePosition, () => generation === matchGeneration)(moves, options);
              } finally {
                if (cpuSearchGeneration === generation) cpuSearchRunning = false;
              }
            },
          });
        if (generation !== matchGeneration) return;
        if (!selection && selectionStrength.logicHybrid) selection = chooseLogicMove({
          sfen: record.value.position.sfen, legalMoves: allowedCpuMoveList, level: 10, moveHistory, planMove: allowedOpeningMove ?? null,
        });
        usi = selection?.move ?? "";
        // 五人抜きの相手のくせ(docs/design/gonin-nuki-design.mdの4章)。ほかの対局では何もしない。
        const quirk = goninGame.value && usi ? tournamentSeasonOf(ryuoGame.value)?.pending?.quirk ?? "" : "";
        if (quirk) {
          const bent = await bendMove({
            quirk, sfen: record.value.position.sfen, moves: allowedCpuMoveList, chosen: usi, candidates: searchedCandidates, history: moveHistory,
            research: async (searchMoves, limits) => {
              if (!engine || generation !== matchGeneration) return undefined;
              cpuSearchRunning = true;
              cpuSearchGeneration = generation;
              try {
                engine.setPosition(enginePosition);
                engine.applyStrengthOptions({ multiPv: limits.multiPv });
                return await engine.go({ nodes: limits.nodes, maxTimeMs: limits.maxTimeMs, searchMoves });
              } finally {
                if (cpuSearchGeneration === generation) cpuSearchRunning = false;
              }
            },
          });
          if (generation !== matchGeneration) return;
          if (bent) {
            usi = bent.move;
            selection = { move: usi };
          }
        }
        if (cpuCharacter && usi) {
          const kind = (selection as { kind?: string } | null)?.kind ?? "opening";
          const cpuMoveRecord = { ply: moveHistory.length, kind, traits: selectionStrength.activeTraits ?? [] };
          ryuoCpuMoves = [...ryuoCpuMoves.filter(({ ply }) => ply < moveHistory.length), cpuMoveRecord];
          notePresenceCpuMove(cpuMoveRecord);
        }
        if (isBlunderChoice(selection)) {
          cpuBlunderPlies = [...cpuBlunderPlies.filter((ply) => ply < moveHistory.length), moveHistory.length];
        }
        cpuHumanBlunders = noteHumanBlunder(cpuHumanBlunders, moveHistory.length, (selection as { blunderKind?: unknown } | null)?.blunderKind);
        // 待ったで戻した手の記録を捨て、この手の気づかなかったことを残す(振り返りの説明)。
        cpuNotes = normalizeCpuNotes({
          ...cpuNotes,
          [moveHistory.length + 1]: (selection as { oversights?: unknown[] } | null)?.oversights ?? [],
        }, moveHistory.length + 1);
        selectedCpuScore = searchedCandidates.find(
          (candidate) => candidate.move === usi,
        )?.score;
        // 相手のミス(N5)。作戦の定跡手(わざと選んだ手)と序盤は数えない。止めた読みの浅い候補が混じらないよう、
        // 候補を同じ物差しにそろえてから、選んだ手と最善の差を見る。
        if (usi && usi !== allowedOpeningMove && moveHistory.length >= 10) {
          const settled = settleMultiPvCandidates(search.candidates, search.completedCandidates ?? []);
          const settledBest = settled.find(({ rank }) => rank === 1);
          const chosen = settled.find(({ move }) => move === usi);
          if (settledBest && chosen && settledBest.move !== usi) {
            cpuSlip = {
              best: settledBest.score as EngineEvaluation | undefined,
              selected: chosen.score as EngineEvaluation | undefined,
              reply: chosen.pv?.[1] ?? "",
            };
          }
        }
      } else {
        // エンジンが利用できない簡易CPUでは評価比較ができないため、合法な定跡手を優先する。
        // 24級〜16級(ロジックAI)とLv10以上(目的のある手)は、エンジンがなくてもロジックAIで指せる。
        usi = forceConfiguredOpening && allowedOpeningMove ? allowedOpeningMove
          : usesReasonAi.value
          ? (await reasonCpuMove(allowedOpeningMove ?? null, allowedCpuMoveList))?.move ?? ""
          : (await humanCpuMoveWithoutEngine())?.move ?? (cpuLogicLevel.value !== null || strength.logicHybrid
          ? chooseLogicMove({
            sfen: record.value.position.sfen,
            legalMoves: allowedCpuMoveList,
            level: cpuLogicLevel.value ?? 10,
            moveHistory,
            planMove: allowedOpeningMove ?? null,
          })?.move ?? ""
          : allowedOpeningMove ?? await naturalCpuMove());
      }
      if (generation !== matchGeneration) return;
      if (!usi) {
        thinking.value = false;
        const terminalResult = resultAfterMove(record.value);
        if (terminalResult) finish(terminalResult);
        return;
      }
      await waitForImpactHold();
      if (generation !== matchGeneration) return;
      // 早送りの時計を回し切ってから指す(短い時間)。
      await matchClock.settleCpuThink();
      if (generation !== matchGeneration) return;
      if (applyMove(usi, "cpu") && active.value) {
        // ペア将棋で次が相棒なら、助言は出さずに相棒の番へ(考え中のまま。助言は、あなたの番が来てから)。
        if (pairMatch.mateTurn.value) {
          void scheduleCpuMove();
          return;
        }
        // 相手のミスは、形勢の一言より先に知らせる(1局にSLIP_MAX_PER_GAME回まで。答えの手は言わない)。
        const slipAdvice = cpuSlip && coachLevel.value !== "off" && opponentSlips < SLIP_MAX_PER_GAME
          ? opponentSlipAdvice({ best: cpuSlip.best, selected: cpuSlip.selected, sfenAfter: currentSfen.value, reply: cpuSlip.reply })
          : null;
        if (slipAdvice) {
          opponentSlips += 1;
          lastChancePly = moveHistory.length;
          showCoachAdvice(slipAdvice);
        }
        const scoreAdviceShown = updateCoachAdvice(selectedCpuScore);
        // 相手が秒読みに入ったら、1局に1回だけ知らせる(ほかの一言が出ていないとき)。
        if (cpuClock?.pressure === "byoyomi" && !cpuByoyomiAnnounced && !slipAdvice && !scoreAdviceShown && coachLevel.value !== "off") {
          cpuByoyomiAnnounced = true;
          showCoachAdvice({ key: "clock-cpu-byoyomi", text: CPU_BYOYOMI_LINE });
        }
        thinking.value = false;
        schedulePostCpuAssists(selectedCpuScore !== undefined && scoreAdviceShown);
      }
      thinking.value = false;
    } catch (error) {
      if (generation !== matchGeneration) return;
      thinking.value = false;
      const message = error instanceof Error ? error.message : String(error);
      errorMessage.value = `やねうら王の思考に失敗しました: ${message}`;
      emit("match-error", { message });
      const fallbackOpeningMove = strategyMove();
      const hybridFallback = getStrengthSearchSettings(searchNodes.value).logicHybrid;
      const fallbackAllowed = cpuMovesAllowedByBishopSetting().map(({ usi }) => usi);
      const fallbackPlan = fallbackOpeningMove && fallbackAllowed.includes(fallbackOpeningMove.usi) ? fallbackOpeningMove.usi : null;
      const fallbackTurn = currentCpuOpeningTurn();
      const forceFallbackOpening = shouldForceConfiguredCpuOpening({
        configuredFirstMove: cpuFirstMove.value, bishopPreference: cpuBishopPreference.value, openingMove: fallbackPlan,
        cpuColor: fallbackTurn.cpuColor, cpuMoveCount: fallbackTurn.cpuMoves.length, cpuMoves: fallbackTurn.cpuMoves,
      });
      const fallbackUsi = hybridFallback
        ? forceFallbackOpening && fallbackPlan ? fallbackPlan : chooseLogicMove({
          sfen: record.value.position.sfen, legalMoves: fallbackAllowed, moveHistory, level: 10, planMove: fallbackPlan,
        })?.move
        : fallbackOpeningMove?.usi ?? chooseNaturalMove({
        sfen: record.value.position.sfen,
        legalMoves: enumerateLegalMoves(record.value.position).map(({ usi: moveUsi }) => moveUsi),
        moveHistory,
      })?.move;
      if (fallbackUsi && applyMove(fallbackUsi, "cpu") && active.value) {
        if (pairMatch.mateTurn.value) {
          void scheduleCpuMove();
          return;
        }
        updateCoachAdvice();
        schedulePostCpuAssists();
      }
    } finally {
      if (cpuSearchGeneration === generation) cpuSearchRunning = false;
    }
  }, Math.max(0, props.cpuDelayMs));
}

// 図鑑の棋譜解析（force）では、対局の形式によらずエンジンを起動する。
/** ペア将棋で、相手の1手に使ってよい時間の上限。 */
const PAIR_RIVAL_MAX_MS = 5000;
/** 相棒が指すまでの、短い間。相手の手と続けて動くと、だれが何を指したかを目で追えない。 */
const PAIR_MATE_MIN_MS = 700;
/**
 * ペア将棋の相棒の1手(docs/design/pair-shogi-design.mdの3章)。考えているあいだはthinkingを真のままにし、
 * あなたの手番だけで動く助言・作戦の案内・見直しの読みを止めておく(同じエンジンは一度に1つしか読めない)。
 */
function schedulePairMateMove() {
  const generation = matchGeneration;
  const alive = () => generation === matchGeneration;
  const startedAt = Date.now();
  cpuTimer = setTimeout(async () => {
    cpuTimer = undefined;
    try {
      await dedicatedCoachQueue.catch(() => undefined);
      const game = pairGame.value;
      if (!alive() || !game || !active.value || !pairMatch.mateTurn.value) return;
      const sfen = record.value.position.sfen;
      const legalMoves = enumerateLegalMoves(record.value.position).map(({ usi }) => usi);
      const enginePosition = currentEnginePosition();
      const usesEngine = Boolean(engine) && engineReady.value;
      if (usesEngine) await engine?.setSearchThreads(1);
      /** 1つずつ順に読む。対局が変わったら読まない。 */
      const run = async (read: () => Promise<any>) => {
        if (!engine || !alive()) return null;
        cpuSearchRunning = true;
        cpuSearchGeneration = generation;
        try {
          return await read();
        } finally {
          if (cpuSearchGeneration === generation) cpuSearchRunning = false;
        }
      };
      let thought: Awaited<ReturnType<typeof thinkPairMove>> | null = null;
      try {
        thought = await thinkPairMove({
          partner: game.partner, level: game.mateLevel, sfen, legalMoves, moveHistory,
          userMove: moveHistory.at(-2) ?? "", planMove: pairPlanMove(), blunders: game.blunders,
          search: usesEngine ? ({ nodes, multiPv, searchMoves }) => run(() => {
            engine!.applyStrengthOptions({ multiPv });
            engine!.setPosition(enginePosition);
            return engine!.go({ nodes, maxTimeMs: PAIR_SEARCH.maxTimeMs, searchMoves: searchMoves ?? legalMoves });
          }) : null,
          predict: humanPolicy.predict, initialSfen: matchInitialSfen.value,
          probe: (moves, options) => run(() => cpuRiskProbe(enginePosition, alive)(moves, options)),
        });
      } catch (error) {
        // 読みに失敗しても、相棒の番で止めない(ロジックAIで指す)。
        if (!alive()) return;
        errorMessage.value = `やねうら王の思考に失敗しました: ${error instanceof Error ? error.message : String(error)}`;
        thought = await thinkPairMove({ partner: game.partner, level: game.mateLevel, sfen, legalMoves, moveHistory, search: null });
      }
      if (!alive()) return;
      await waitForImpactHold();
      await new Promise((resolve) => { setTimeout(resolve, Math.max(0, PAIR_MATE_MIN_MS - (Date.now() - startedAt))); });
      if (!alive()) return;
      if (!thought?.move) {
        thinking.value = false;
        const terminalResult = resultAfterMove(record.value);
        if (terminalResult) finish(terminalResult);
        return;
      }
      // 指してほしい手と悪手の数えは、着手の保存に入るよう、指す前に覚える。
      pairMatch.noteThought(thought);
      if (applyMove(thought.move, "mate") && active.value) {
        sayPairLine(`praise-pair-${thought.reason}`, pairMatch.talk(thought.reason, moveHistory.length));
        void scheduleCpuMove();
      } else thinking.value = false;
    } catch (error) {
      if (!alive()) return;
      thinking.value = false;
      errorMessage.value = `相棒の手を指せませんでした: ${error instanceof Error ? error.message : String(error)}`;
    }
  }, 0);
}
/** 選んだ作戦の、次の手(百花とやこび姫が手伝う)。作戦を選んでいない・組み終えた・中断したときは空。 */
function pairPlanMove() {
  if (
    openingGuideAbandoned.value || openingPlanCompletionLocked.value || openingPlanExpired.value
    || (!selectedStrategy.value && !selectedCastle.value)
  ) return null;
  const playerIsBlack = humanColor.value === Color.BLACK;
  return openingPlanParallelCandidates({
    strategyId: selectedStrategy.value,
    castleId: selectedCastle.value,
    color: playerIsBlack ? "black" : "white",
    playedMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) === playerIsBlack),
    opponentMoves: moveHistory.filter((_, index) => isBlackMoveIndex(index) !== playerIsBlack),
    moveHistory,
    legalMoves: enumerateLegalMoves(record.value.position).map(({ usi }) => usi),
    detectedFormations: formationNamesForColor(currentSfen.value, humanColor.value),
    opponentFormations: formationNamesForColor(currentSfen.value, playerIsBlack ? Color.WHITE : Color.BLACK),
    currentSfen: currentSfen.value,
    completedPhases: { strategy: strategyCompletionLocked.value, castle: castleCompletionLocked.value },
  })[0]?.usi ?? null;
}

async function initializeEngine({ force = false } = {}) {
  if ((!force && normalizedMode.value !== "cpu" && !reviewMode.value) || engineReady.value) return;
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
   try {
    engine = new ShogiEngine({ factory: await ensureEngineFactory() });
    await engine.init();
    await engine.ready();
    engine.newGame();
    engineReady.value = true;
    scheduleCpuMove();
    scheduleOpeningGuideSafety();
    scheduleOpeningFollowupCandidates();
    schedulePlayerIdleAdvice();
  } catch (error) {
    engine?.quit();
    engine = null;
    const message = error instanceof Error ? error.message : String(error);
    const isolationHint = globalThis.crossOriginIsolated === false
      ? " SharedArrayBufferを使うにはCOOP/COEPヘッダーが必要です。" : "";
    errorMessage.value = `やねうら王を起動できないため簡易CPUで続行します: ${message}${isolationHint}`;
    engineUnavailable.value = true;
    emit("match-error", { message });
    scheduleCpuMove();
  }
  })();
  try { await enginePromise; } finally { enginePromise = null; }
}

const dexAnalysisEngine = useDexAnalysisEngine({
  mainEngine: async () => {
    await initializeEngine({ force: true });
    if (!engine || !engineReady.value) throw new Error("将棋AIを起動できませんでした。");
    return engine;
  },
  waitForCoachSearches: () => Promise.all([
    dedicatedCoachQueue.catch(() => undefined),
    reviewCoachQueue.catch(() => undefined),
  ]),
  engineFactory: () => engineFactory,
  compact: () => props.mobile || boardLayout.value === "portrait",
  predictHuman: humanPolicy.predictWhenReady,
});

function resign() {
  if (active.value && !reviewMode.value) finish(resignationResult(record.value));
}

/** 検討を終えるボタンの文字。押すと行く先を書く(completeReview・leaveFinishedMatchと同じ分かれ方)。 */
const reviewCompleteLabel = computed(() => {
  if (tutorialMatch.value?.report) return "完了して教室へ";
  if (props.showHome && lesson.practice.value) return `完了して${lessonBackLabel.value.replace(/戻る$/, "")}`;
  if (props.showHome && ryuoGame.value) return ({ meijin: "完了して名人戦へ", shoreikai: "完了して奨励会へ", kenshukai: "完了して研修会へ", team: "完了して団体戦へ", "pro-year": "完了して棋士の1年へ", today: "完了してホームへ", pair: "完了してペア将棋へ", weekly: "完了してお祭りへ", gonin: "完了して五人抜きへ", friendly: "完了して名鑑へ" } as { [key: string]: string })[ryuoGame.value.event ?? ""] ?? "完了して竜王戦へ";
  return props.showHome ? "完了してホームへ" : "完了して対局準備へ";
});

/** 「完了して○○へ」の行き先(見出しのボタンの2行目。狭い画面でも手数を押し出さない。docs/design/stable-board-layout-design.mdの8-4)。 */
/** 解析の欄を1つの帯に詰めるか(スマホ縦の縦積みと、背の低い横画面)。 */
const analysisBand = computed(() => uiLayout.value === "stack" || (uiLayout.value === "side" && uiShort.value));
const reviewCompleteDest = computed(() => reviewCompleteLabel.value.replace(/^完了して/, ""));

function completeReview() {
  if (!reviewMode.value) return;
  // 教室の対局を振り返ったあとは、教室の結果画面へ戻る。
  if (tutorialMatch.value?.report) {
    returnToTutorial();
    return;
  }
  leaveFinishedMatch();
}

/** 終わった対局から離れる。ホーム画面がある表示ならホームへ、なければ対局準備へ戻る。保存はどちらも消す。 */
function leaveFinishedMatch({ toHome = false }: { toHome?: boolean } = {}) {
  // 竜王戦の対局は、対局や検討を終えたら、ホームではなく竜王戦の画面(トーナメント表)へ戻る。
  // 今日の対局は専用の画面がないので、ホームへ戻る(札に結果と次の対局の日を出す)。
  // ペア将棋と今週のお祭りは、ホームの上のシート(相棒を選ぶ・ペア杯の表・今週の決まり)へ戻る。
  const backToPair = !toHome && props.showHome && ryuoGame.value?.event === "pair";
  const backToWeekly = !toHome && props.showHome && weeklyGame.value;
  const backToGonin = !toHome && props.showHome && goninGame.value;
  // 好敵手に申し込んだ1局は、名鑑のその人へ。
  const backToFriendly = !toHome && props.showHome && friendlyGame.value ? ryuoGame.value?.opponentId ?? "" : "";
  // 感想戦の指し直しも、元の大会の対局と同じ出口へ(中継ボード・節目・賞状を飛ばさない)。
  const taught = lesson.practice.value;
  const today = Boolean(todayGame.value) || taught?.event === "today";
  const backToTournament = !toHome && props.showHome && Boolean(ryuoGame.value || taught) && !today && !backToPair && !backToWeekly && !backToGonin && !backToFriendly;
  const backEvent = taught?.event ?? ryuoGame.value?.event;
  const backBoard = taught ? taught.board as PlayedBoard | null : pendingPlayed;
  // あそぶのタブから始めていても、札の見えるホームのタブへ。
  if (today) homeTab.value = "home";
  stopGuidedReview();
  openPregame();
  if (props.showHome) openHome();
  if (backToPair) pairMatch.open();
  if (backToWeekly) weeklyFestival.open();
  if (backToGonin) gonin.open();
  if (backToFriendly) openRosterBook(backToFriendly);
  // 大会の画面へ戻るときだけ、同じ回戦の中継ボードを開く(ほかへ行くなら、回戦は先に決まった結果のまま)。
  playedBoard.value = backToTournament ? backBoard : null;
  pendingPlayed = null;
  if (backToTournament) {
    tournamentStartAt.value = backEvent === "meijin" || backEvent === "shoreikai" || backEvent === "kenshukai" || backEvent === "team" || backEvent === "pro-year" ? backEvent : "season";
    tournamentFromGame.value = true;
    tournamentOpen.value = true;
  }
}

function enterAnalysisMode(message = "一緒に棋譜を振り返ろう！") {
  if (cpuTimer) clearTimeout(cpuTimer);
  lesson.cancel();
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  reviewCpuGeneration += 1;
  reviewCpuEnabled.value = false;
  reviewCpuStartedAtPly.value = 0;
  resultDialogOpen.value = false;
  reviewMode.value = true;
  reviewNavigation.value = createReviewNavigation(moveHistory);
  active.value = true;
  thinking.value = false;
  clearHintMarks();
  resetOpeningFollowup();
  resetOpeningGuideSafety();
  hintText.value = "";
  guideText.value = coachLevel.value === "off" ? "" : message;
  showRecordedCoachAdvice();
}

async function startKifuAnalysis() {
  enterAnalysisMode("棋譜を最初から調べていくよ！");
  analysisOpen.value = true;
  await initializeEngine();
  await runKifuAnalysis();
}

function openKifuAnalysis() {
  analysisOpen.value = true;
  showRecordedCoachAdvice();
  if (analysisPoints.value.length === 0 && !analysisRunning.value) void runKifuAnalysis();
}

// 棋譜解析の間だけ追加する、局面を並行して読むエンジン。
let analysisEngines: ShogiEngine[] = [];
function releaseAnalysisEngines() {
  releaseEngines(analysisEngines);
  analysisEngines = [];
}

async function runKifuAnalysis() {
  if (!engine || !engineReady.value || analysisRunning.value || reviewCpuEnabled.value) return;
  const generation = ++analysisGeneration;
  analysisRunning.value = true;
  analysisProgress.value = 0;
  analysisStage.value = "";
  analysisTotal.value = reviewNavigation.value.mainLine.length + 1;
  analysisOpen.value = true;
  // 棋力測定は、選んだ解析の深さによらず「速い」で読む。棋力の対応表(skill-estimate.mjs)を、この深さの損で作ったため。
  const level = measureAnalyzing.value ? MEASURE_ANALYSIS_LEVEL : analysisLevelChoice.value;
  const resultsKey = `${matchInitialSfen.value} ${reviewNavigation.value.mainLine.join(" ")}`;
  // 同じ棋譜をもう一度解析するときは、前の読みを引き継ぎ、グラフも出したまま読み直す。
  if (gameAnalysisResults?.key !== resultsKey) {
    gameAnalysisResults = { key: resultsKey, results: [] };
    analysisPoints.value = [];
    analyzedLevel.value = -1;
  }
  const previousResults = gameAnalysisResults.results;
  reviewCoachGeneration += 1;
  engine.stop();
  try {
    // 同じUSIエンジンを使う助言探索を止めてから、棋譜解析へ専有させる。
    await Promise.all([
      dedicatedCoachQueue.catch(() => undefined),
      reviewCoachQueue.catch(() => undefined),
    ]);
    if (generation !== analysisGeneration || !reviewMode.value) return;
    thinking.value = true;
    const moves = [...reviewNavigation.value.mainLine];
    const base = matchInitialSfen.value === STANDARD_SFEN
      ? "startpos"
      : matchInitialSfen.value;
    const replay = createGameRecord(matchInitialSfen.value);
    const steps = [{ sfen: replay.position.sfen, lastMove: "", label: "" }];
    for (const move of moves) {
      const label = (() => {
        try {
          return formatHintMove(move, replay.position.sfen);
        } catch {
          return "";
        }
      })();
      appendUsiMove(replay, move);
      steps.push({ sfen: replay.position.sfen, lastMove: move, label });
    }
    analysisTotal.value = steps.length;
    const compact = props.mobile || boardLayout.value === "portrait";
    analysisCompact.value = compact;
    const cancelled = () => generation !== analysisGeneration || !reviewMode.value;
    // 千日手を正しく判定できるよう、初期局面からの手順で読ませる。
    const laneFor = (laneEngine: ShogiEngine) => engineLane(laneEngine, (_sfen, ply) => movesPosition(base, moves, ply));
    analysisEngines = await createExtraEngines(engineFactory, analysisEngineCount(compact) - 1);
    if (cancelled()) return;
    let completed = false;
    await analyzeKifuStaged({
      steps,
      lanes: [engine, ...analysisEngines].map(laneFor),
      plan: kifuAnalysisPlan(level, compact),
      results: previousResults,
      isCancelled: cancelled,
      // 神の一手と羽生マジックは、強い人がその手を選ぶ確率で決める(docs/design/magic-move-design.mdの10章)。
      predict: humanPolicy.predictWhenReady,
      onProgress: ({ stage, done, total }) => {
        if (cancelled()) return;
        analysisStage.value = stage;
        analysisProgress.value = done;
        analysisTotal.value = total;
        completed = stage === "focus" && done === total;
      },
      onResults: (results, contexts) => {
        if (cancelled()) return;
        // 神の一手は1局で上位3手まで。外れた手は好手として残す。
        analysisPoints.value = analysisPointsFromResults(steps, results, contexts);
      },
    });
    if (generation === analysisGeneration && completed) {
      analyzedLevel.value = Math.max(analyzedLevel.value, level);
      if (!showRecordedCoachAdvice()) {
        guideText.value = coachLevel.value === "off"
          ? ""
          : "棋譜解析が完了したよ！ グラフから気になる局面を選んでね！";
      }
    }
  } catch (error) {
    if (generation === analysisGeneration) {
      const message = error instanceof Error ? error.message : String(error);
      errorMessage.value = `棋譜解析に失敗しました: ${message}`;
    }
  } finally {
    if (generation === analysisGeneration) releaseAnalysisEngines();
    analysisRunning.value = false;
    thinking.value = false;
  }
}

function cancelKifuAnalysis() {
  if (!analysisRunning.value) return;
  coachAdviceScheduler.reset();
  analysisGeneration += 1;
  engine?.stop();
  releaseAnalysisEngines();
  guideText.value = coachLevel.value === "off" ? "" : "棋譜解析を止めたよ！";
}

function goToAnalysisPly(ply: number) {
  if (reviewCpuEnabled.value) return;
  const mainLine = reviewNavigation.value.mainLine;
  const cursor = Math.max(0, Math.min(mainLine.length, Math.trunc(ply)));
  reviewNavigation.value = {
    ...reviewNavigation.value,
    line: [...mainLine],
    cursor,
    branch: false,
  };
  rebuildRecord(mainLine.slice(0, cursor));
  clearHintMarks();
  hintText.value = "";
  refreshReviewCoachAdvice();
}

/*
 * 対局の振り返り。棋譜解析の結果から台本を作り、開始局面から1手ずつ自動で並べる。
 * 敗着や見逃した詰みの前では止まり、盤で手を指して考えさせる。決め手などの手では、説明してから止まる。
 * 解析がまだなら、解析を走らせて終わるのを待ってから始める。
 */
const {
  guidedReview,
  guidedRetryPly,
  guidedReviewSpeedLabel,
  cycleGuidedReviewSpeed,
  clearGuidedReviewTimer,
  startGuidedReview,
  toggleGuidedReviewPause,
  nextGuidedReviewStep,
  revealGuidedReviewAnswer,
  checkGuidedReviewMove,
  stopGuidedReview,
} = useGuidedReview({
  storage: browserStorage,
  reviewMode,
  reviewNavigation,
  analysisPoints,
  analysisOpen,
  analysisMenuOpen,
  analysisRunning,
  analyzedLevel,
  matchInitialSfen,
  currentSfen,
  hintCandidates,
  hintText,
  guideText,
  guidedMateReplyPending,
  playerColor: () => (humanColor.value === Color.WHITE ? "white" : "black"),
  winnerColor: () => {
    const winner = result.value?.winner;
    return winner === Color.BLACK ? "black" : winner === Color.WHITE ? "white" : null;
  },
  enterAnalysisMode,
  initializeEngine: () => initializeEngine(),
  runKifuAnalysis,
  rebuildRecord,
  applyMove,
  invalidateReviewCoach: () => { reviewCoachGeneration += 1; },
  cpuNotes: () => cpuNotes,
  reviewOpponent: () => {
    const member = ryuoOpponent.value;
    if (!member?.character?.abilities) return null;
    const values = abilityValues(member) as { [key: string]: number };
    return { name: member.name, ranks: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, abilityRank(value)])) };
  },
});

function restart() {
  matchGeneration += 1;
  matchClock.clear();
  sealMorning.value = false;
  sealConfirm.value = null;
  cpuByoyomiAnnounced = false;
  hideStageCard();
  cancelResultReveal();
  stopGuidedReview();
  if (cpuTimer) clearTimeout(cpuTimer);
  cpuTimer = undefined;
  if (cpuSearchRunning) engine?.stop();
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  reviewCpuGeneration += 1;
  reviewCpuEnabled.value = false;
  reviewCpuStartedAtPly.value = 0;
  analysisGeneration += 1;
  if (analysisRunning.value) engine?.stop();
  matchStarted.value = true;
  pregameOpen.value = false;
  settingsOpen.value = false;
  resignConfirmOpen.value = false;
  analysisMenuOpen.value = false;
  record.value = createRecord();
  active.value = true;
  thinking.value = false;
  result.value = null;
  resultDialogOpen.value = false;
  reviewMode.value = false;
  analysisOpen.value = false;
  skillDiagnosisVisible.value = false;
  analysisRunning.value = false;
  analysisProgress.value = 0;
  analysisTotal.value = 0;
  analysisPoints.value = [];
  analyzedLevel.value = -1;
  gameAnalysisResults = null;
  boardFlipOverride.value = false;
  reviewCoachGeneration += 1;
  reviewNavigation.value = createReviewNavigation();
  matchFormationNames.clear();
  matchTesuji.clear();
  matchGodMoves = 0;
  highlights.reset();
  greeting.reset();
  readOut.reset();
  climax.reset();
  rareMoves.reset();
  partnerHelp.reset();
  nearPlay.clearNews();
  collectionResult.value = null;
  matchFeats.value = [];
  finishFx.value = null;
  effectUnlocks.value = [];
  preparePartner();
  playerTurnScore = undefined;
  playerTurnScoreHistoryLength = -1;
  latestHintAnalysis = undefined;
  playerMoveHintAssessment = undefined;
  playerMoveFlair = undefined;
  playerMoveBaseline = undefined;
  playerMoveBaselineGeneration += 1;
  lastCpuCapture = undefined;
  turningPointState = createTurningPointState();
  cpuOpeningPlan = null;
  cpuBlunderPlies = [];
  cpuNotes = {};
  cpuHumanBlunders = [];
  positionAnalysisCache.clear();
  moveHistory = [];
  coachAdviceHistory = [];
  resetInsightState();
  openingGuideStartedAtPly.value = 0;
  openingGuideDetourCount.value = 0;
  openingGuideUnsafeTurns.value = 0;
  openingGuideUnsafeCountedPly = -1;
  castleSuggestions.value = [];
  strategySuggestions.value = [];
  castleNearCompletionHandled.value = "";
  strategyNearCompletionHandled.value = "";
  openingGuideAbandoned.value = false;
  openingPlanCompletionLocked.value = false;
  strategyCompletionLocked.value = false;
  castleCompletionLocked.value = false;
  openingGuideBranchNotice.value = "";
  openingGuideBranchNoticePly.value = -1;
  resetOpeningFollowup();
  resetOpeningGuideSafety();
  hintsRemaining.value = matchHintAllowance();
  undosRemaining.value = matchUndoAllowance();
  clearHintMarks();
  hintText.value = "";
  guideText.value = coachLevel.value === "off" ? "" : INITIAL_GUIDE_TEXT;
  advisedCoachTopics.clear();
  coachAdviceLastShownAt.clear();
  resetPresence();
  coachPlanOffer.value = null;
  lastPlanAdvice = null;
  formationState.value = createFormationState();
  syncPosition();
  resetTipMoments();
  emit("match-ready", { mode: normalizedMode.value, sfen: currentSfen.value });
  initializeEngine();
  scheduleCpuMove();
  scheduleOpeningGuideSafety();
  schedulePlayerIdleAdvice();
  announceWeakness();
  persistMatchState();
}

watch(
  () => [props.initialSfen, props.mode],
  () => {
    freeOpponent.value = props.mode === "local" ? "local" : "cpu";
    if (matchStarted.value) {
      selectedStrategy.value = "";
      selectedCastle.value = "";
      matchKind.value = "normal";
      matchInitialSfen.value = props.initialSfen;
      restart();
    }
  },
);
watch(() => props.playerColor, (value) => {
  activePlayerColor.value = normalizePlayerColor(value);
  selectedPlayerColor.value = activePlayerColor.value;
  if (matchStarted.value) {
    selectedStrategy.value = "";
    selectedCastle.value = "";
    restart();
  }
});
watch(() => props.engineNodes, (value) => {
  searchNodes.value = normalizeNodes(value ?? DEFAULT_STRENGTH_VALUE);
});
watch([
  cpuStrategy,
  cpuDetailedStrategy,
  cpuDetailedCastle,
  cpuFirstMove,
  cpuBishopPreference,
  cpuRookPreference,
  cpuTempoPreference,
  cpuStrategyDetailsOpen,
], () => {
  // 復元中は保存済みの作戦を消さない。復元処理の中で判定できるよう同期で実行する。
  if (restoringSavedMatch) return;
  cpuOpeningPlan = null;
}, { flush: "sync" });
watch([
  activePlayerColor,
  boardFlipOverride,
  selectedPlayerColor,
  searchNodes,
  cpuStrategy,
  cpuDetailedStrategy,
  cpuDetailedCastle,
  cpuFirstMove,
  cpuBishopPreference,
  cpuRookPreference,
  cpuTempoPreference,
  cpuStrategyDetailsOpen,
  coachLevel,
  selectedStrategy,
  selectedCastle,
  hintsRemaining,
  undosRemaining,
  openingGuideStartedAtPly,
  openingGuideDetourCount,
  openingGuideAbandoned,
  openingPlanCompletionLocked,
  strategyCompletionLocked,
  castleCompletionLocked,
  attackGuideEnabled,
  movementArrowsEnabled,
  castleNearCompletionHandled,
  strategyNearCompletionHandled,
], persistMatchState);
watch([selectedPlayerColor, cpuDetailedStrategy], () => {
  const detailedOptions = cpuDetailedStrategyGroups.value.flatMap(({ options }) => options);
  if (cpuDetailedStrategy.value && !detailedOptions.some(({ id }) => id === cpuDetailedStrategy.value)) {
    cpuDetailedStrategy.value = detailedOptions[0]?.id ?? "ibisha";
  }
  if (isStandaloneOpening(cpuDetailedStrategy.value, "strategy")) {
    cpuDetailedCastle.value = "";
    return;
  }
  const castleOptions = cpuDetailedCastleGroups.value.flatMap(({ options }) => options);
  if (cpuDetailedCastle.value && !castleOptions.some(({ id }) => id === cpuDetailedCastle.value)) {
    cpuDetailedCastle.value = castleOptions[0]?.id ?? "funagakoi";
  }
});
watch(guideText, (text) => {
  if (
    displayingStructuredCoachAdvice || restoringSavedMatch || reviewMode.value
    || !matchStarted.value || pregameOpen.value || !text || hintText.value
  ) return;
  coachAdviceHistory = recordCoachAdvice(coachAdviceHistory, {
    ply: moveCount.value,
    sfen: currentSfen.value,
    key: "guide-message",
    text,
  });
  persistMatchState();
}, { flush: "sync" });
watch(coachLevel, (level) => {
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  coachAdviceLastShownAt.clear();
  guideText.value = level === "off" ? "" : INITIAL_GUIDE_TEXT;
  if (reviewMode.value && !reviewCpuEnabled.value && !analysisRunning.value && level !== "off") {
    refreshReviewCoachAdvice();
  } else if (
    level !== "off" && engineReady.value && active.value && !thinking.value
    && record.value.position.color === humanColor.value
  ) {
    scheduleDedicatedCoachAdvice();
    if (level === "detailed") schedulePlayerIdleAdvice();
  }
});
function handlePageHide() {
  persistMatchState();
}
function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  if (homeOpen.value && todayMatch.view.value && !discardSuspendedPending.value && !todaySheetView.value?.goBack()) todayMatch.goBack();
  if (homeOpen.value && pairMatch.opened.value && !discardSuspendedPending.value && !pairSheetView.value?.goBack()) pairMatch.close();
  if (homeOpen.value && weeklyFestival.opened.value && !discardSuspendedPending.value && !weeklySheetView.value?.goBack()) weeklyFestival.close();
  if (homeOpen.value && gonin.opened.value && !discardSuspendedPending.value && !goninSheetView.value?.goBack()) gonin.close();
  // 引き継ぎは段を1つ戻し、はじめの段なら閉じる(UI_Nintendo_Implementation.mdの3-1。Escは「戻る」)。
  if (saveTransferOpen.value && !saveTransferView.value?.goBack()) saveTransferOpen.value = false;
  if (feedbackOpen.value) closeFeedback();
  if (homeMenuOpen.value) homeMenuOpen.value = false;
  else if (homeDressOpen.value) homeDressOpen.value = false;
  closeAssistTools();
  if (exhibitResetOpen.value) closeExhibitReset();
  settingsOpen.value = false;
  resignConfirmOpen.value = false;
  analysisMenuOpen.value = false;
}
function preloadCoachPortraits(fileNames: string[]) {
  for (const filename of fileNames) {
    const portrait = new Image();
    // 表示と同じ版を選ばせるため、srcsetとsizesを先に与えてからsrcを入れる。
    portrait.sizes = coachPortraitSizesValue.value;
    portrait.srcset = coachPortraitSrcset(props.assetBaseUrl, filename);
    portrait.src = `${props.assetBaseUrl}/characters/${filename}?v=${COACH_EXPRESSION_ASSET_VERSION}`;
  }
}
function scheduleDeferredCoachPortraitPreload() {
  if (cancelDeferredCoachPortraitPreload || typeof window === "undefined") return;
  const fileNames = Object.entries(COACH_EXPRESSION_FILES)
    .filter(([expression]) => expression !== "neutral")
    .map(([, filename]) => filename);
  const load = () => {
    cancelDeferredCoachPortraitPreload = undefined;
    preloadCoachPortraits(fileNames);
  };
  const requestIdleCallback = window.requestIdleCallback?.bind(window);
  if (requestIdleCallback) {
    const idleId = requestIdleCallback(load, { timeout: 2000 });
    cancelDeferredCoachPortraitPreload = () => window.cancelIdleCallback(idleId);
  } else {
    const timeoutId = window.setTimeout(load, 0);
    cancelDeferredCoachPortraitPreload = () => window.clearTimeout(timeoutId);
  }
}
// 盤以外の欄の構成が変わると盤に使える高さも変わる。
// 棋譜欄は最新手（検討中は表示中の手）が見えるように追従する。
// scrollIntoViewは overflow:hidden の祖先まで動かすため、一覧だけをスクロールする。
watch([currentKifuPly, () => kifuEntries.value.length], () => nextTick(() => {
  const list = kifuList.value;
  const current = list?.querySelector<HTMLElement>(".shogi-game__kifu-current");
  if (!list || !current) return;
  const top = current.offsetTop; // 一覧は position: relative なので一覧基準の位置になる。
  if (top < list.scrollTop) list.scrollTop = top;
  else if (top + current.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = top + current.offsetHeight - list.clientHeight;
  }
}));
onBeforeUnmount(() => {
  matchGeneration += 1;
  clearGuidedReviewTimer();
  cancelPlayerIdleAdvice();
  coachAdviceScheduler.reset();
  analysisGeneration += 1;
  reviewCoachGeneration += 1;
  reviewCpuGeneration += 1;
  if (cpuTimer) clearTimeout(cpuTimer);
  cpuTimer = undefined;
  cancelDeferredCoachPortraitPreload?.();
  cancelDeferredCoachPortraitPreload = undefined;
  portraitObserver?.disconnect();
  engine?.quit();
  ryuoStats.dispose();
  playInsightAnalysis.dispose();
  if (typeof window !== "undefined") {
    window.removeEventListener("pagehide", handlePageHide);
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
});
onMounted(() => {
  if (typeof ResizeObserver !== "undefined" && portraitImage.value) {
    portraitObserver = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      // 隠れている間(幅0)は、前の値か見当のままにする。
      if (width > 0) portraitWidth.value = width;
    });
    portraitObserver.observe(portraitImage.value);
  }
  preloadCoachPortraits([COACH_EXPRESSION_FILES.neutral]);
  if (matchStarted.value) scheduleDeferredCoachPortraitPreload();
  moveSounds.preload();
  preloadSfxSamples(props.assetBaseUrl);
  window.addEventListener("keydown", handleGlobalKeydown);
  window.addEventListener("pagehide", handlePageHide);
  notePlay("open");
  // ホームのない埋め込みでは、ほかの画面を開かないので読まない。
  if (props.showHome) prefetchScreens();
  if (homeOpen.value) todayMatch.sync();
  document.addEventListener("visibilitychange", syncTodayOnReturn);
});
onBeforeUnmount(() => document.removeEventListener("visibilitychange", syncTodayOnReturn));
/** 開いたままのページに戻ってきたとき、日付が変わっていれば今日の対局の札を直す。 */
function syncTodayOnReturn() {
  if (document.visibilityState === "visible" && homeOpen.value) todayMatch.sync();
  weeklyFestival.sync();
}

const restoredPersistedMatch = restorePersistedMatch();
queueMicrotask(() => {
  observeFormations(currentSfen.value);
  if (restoredPersistedMatch) {
    emit("match-ready", { mode: normalizedMode.value, sfen: currentSfen.value, restored: true });
  }
  if (restoredPersistedMatch || !homeOpen.value || reviewMode.value) {
    void initializeEngine();
  }
});
</script>

<!-- 対局画面のスタイルは量が多いので、別のファイルに分けている。 -->
<style src="./ShogiMatchGame.css"></style>
