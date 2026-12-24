<template>
  <!-- 大盤解説会で見られる仲間の局(docs/design/board-commentary-event-design.mdの9-3)。結果発表の下と、団体戦の画面で使う。主役のボタンではないので小さく。 -->
  <div v-if="games.length" class="team-hall" role="group" aria-label="大盤解説会" data-team-hall>
    <small v-if="!named">大盤解説会</small>
    <button
      v-for="game in games"
      :key="game.seat"
      type="button"
      :aria-label="`${game.name}の${game.seatName}戦を大盤解説会で見る`"
      :data-team-hall-seat="game.seat"
      @click.stop="open(game, $event)"
    >{{ named ? `${game.name}の` : "" }}{{ game.seatName }}戦を見る</button>
  </div>
</template>

<script setup lang="ts">
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TeamHallGame = { seat: number; seatName: string; name: string; spec: any };
/** namedは、見出しが別にあり、ボタンにだれの局かを書く形(団体戦の画面のシート)。 */
defineProps<{ games: TeamHallGame[]; named?: boolean }>();
const emit = defineEmits<{ watch: [spec: TeamHallGame["spec"]] }>();

let last: HTMLElement | null = null;
function open(game: TeamHallGame, event: MouseEvent) {
  last = event.currentTarget as HTMLElement;
  emit("watch", game.spec);
}
defineExpose({ focusLast: () => last?.focus() });
</script>

<style>
.shogi-game .team-hall { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.35rem 0.5rem; }
.shogi-game .team-hall small { color: #cfd8de; font-size: 0.78rem; font-weight: 800; }
.shogi-game .team-hall button {
  min-height: 44px; padding: 0.2rem 0.9rem; border: 0.1rem solid rgba(255, 252, 244, 0.45); border-radius: 999px; color: #fffcf4; background: transparent;
  font: inherit; font-size: 0.85rem; font-weight: 800; cursor: pointer;
}
</style>
