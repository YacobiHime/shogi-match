// 山場での相手と相棒の一言(docs/design/game-climax-design.mdの8章)。
import { describe, expect, it } from 'vitest';
import { CLIMAX_COACH_SIEGE, CLIMAX_OPPONENT_LINES } from '../../data/climax-voice-lines.mjs';
import { PARTNER_LINES, PARTNER_PRAISE_EVENTS, partnerLine } from '../../data/partner-lines.mjs';
import { HANANE, YOSHIHIKO } from '../events/ryuo/ryuo-story.mjs';
import { coachExpressionForText } from '../coach/coach-expression.mjs';
import { canPartnerSpeak, climaxOpponentLine, climaxSpeaker, SIEGE_ADVICE_KEY, siegeAdvice } from './climax-voice.mjs';

describe('山場で話す人', () => {
  it('逆転と羽生マジックは相手、しのいだは相棒。秒読みではだれも話さない', () => {
    const both = { opponent: true, coach: true };
    expect(climaxSpeaker('reversal', both)).toBe('opponent');
    expect(climaxSpeaker('magic', both)).toBe('opponent');
    expect(climaxSpeaker('siege', both)).toBe('partner');
    expect(climaxSpeaker('clock', both)).toBeNull();
  });
  it('大会のほかでは相棒だけ、助言が「なし」なら相手だけが話す', () => {
    expect(climaxSpeaker('reversal', { opponent: false, coach: true })).toBeNull();
    expect(climaxSpeaker('siege', { opponent: false, coach: true })).toBe('partner');
    expect(climaxSpeaker('siege', { opponent: true, coach: false })).toBe('opponent');
    expect(climaxSpeaker('siege', { opponent: false, coach: false })).toBeNull();
  });
  it('相棒は、いまの局面の危険の知らせとほめ言葉には重ねない。過ぎた局面の話とふだんの助言には替わる', () => {
    const now = { sfen: 'now', ply: 40 };
    expect(canPartnerSpeak(null, now, 40)).toBe(true);
    expect(canPartnerSpeak({ key: 'threat-capture', ...now }, now, 40)).toBe(false);
    expect(canPartnerSpeak({ key: 'threat-capture', sfen: 'old', ply: 38 }, now, 40)).toBe(true);
    expect(canPartnerSpeak({ key: 'praise-mate-defense', sfen: 'old', ply: 39 }, now, 40)).toBe(false);
    expect(canPartnerSpeak({ key: 'score-even', ...now }, now, 40)).toBe(true);
    // 指し手のヒント(評価の崖)には譲らない(しのいだ直後は駒得でよく出る。順番待ちのあとに言う)。
    expect(canPartnerSpeak({ key: 'candidate-evaluation-cliff-drop', ...now }, now, 40)).toBe(true);
    // 帯のあとに盤が進んでいたら、すぐ次の助言に消されるので言わない。
    expect(canPartnerSpeak(null, now, 39)).toBe(false);
  });
});

describe('山場の言葉', () => {
  it('口調ごとに言葉があり、相手の一言は19文字まで・句点なし。羽音は敬語と「！」を使わない', () => {
    for (const [voice, kinds] of Object.entries(CLIMAX_OPPONENT_LINES)) {
      for (const kind of ['reversal', 'magic', 'siege']) {
        expect(kinds[kind].length, `${voice} ${kind}`).toBeGreaterThanOrEqual(2);
        for (const text of kinds[kind]) {
          expect([...text].length, text).toBeLessThanOrEqual(19);
          expect(text).not.toMatch(/。$/);
          if (voice === 'hanane') expect(text).not.toMatch(/！|です|ます|ました|ません/);
        }
      }
    }
  });
  it('相手の口調で選び、同じ局面では同じ言葉になる', () => {
    expect(CLIMAX_OPPONENT_LINES.hanane.reversal).toContain(climaxOpponentLine('reversal', { story: HANANE }, 51));
    expect(CLIMAX_OPPONENT_LINES.yoshihiko.magic).toContain(climaxOpponentLine('magic', { story: YOSHIHIKO }, 51));
    expect(CLIMAX_OPPONENT_LINES.disciple.siege).toContain(climaxOpponentLine('siege', { disciple: {} }, 51));
    expect(climaxOpponentLine('reversal', {}, 50)).not.toBe(climaxOpponentLine('reversal', {}, 51));
    expect(climaxOpponentLine('clock', {}, 51)).toBe('');
  });
  it('しのいだ: やこび姫は心配顔にならず、羽音と百花にも絆Lv1から言葉がある', () => {
    for (const text of CLIMAX_COACH_SIEGE) expect(coachExpressionForText(text), text).toBe('neutral');
    expect(siegeAdvice(3)).toEqual({ key: SIEGE_ADVICE_KEY, text: CLIMAX_COACH_SIEGE[1] });
    expect(PARTNER_PRAISE_EVENTS[SIEGE_ADVICE_KEY]).toBe('siege');
    for (const id of ['hanane', 'momoka']) expect(partnerLine(id, 'siege')).not.toBe('');
    for (const { text } of PARTNER_LINES.hanane.siege) expect(text).not.toMatch(/！|です|ます/);
  });
});
