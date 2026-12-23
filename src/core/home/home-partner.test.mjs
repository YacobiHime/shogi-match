import { describe, expect, it } from 'vitest';
import {
  AWAY_DAYS,
  daysAway,
  fillLine,
  HOME_LINE_MAX,
  HOME_TALK_LINE_MAX,
  HOME_TOPICS,
  homeExchange,
  homeFacesOf,
  homeGreetingTalk,
  homeLine,
  homeTalkFace,
  homeTapTalk,
  homeTopics,
  lineLength,
  nextTopic,
  recentTopic,
  seasonOf,
  timeOfDay,
} from './home-partner.mjs';
import { PARTNER_HOME_LINES, PARTNER_HOME_TALKS } from '../../data/partner-lines.mjs';
import { RARE_FEATS } from '../effects/rare-feats.mjs';

const DAY = 24 * 60 * 60 * 1000;
/** 長めの名前で埋めても、一言が字数に収まるかを見る。 */
const LONG_WORDS = { call: 'あなた', opponent: '天鷺羽音', feat: '桂馬で詰み', mate: 15, scene: '逆転の一手' };

/** @param {Partial<import('./home-partner.mjs').HomeTalkContext>} over */
function context(over = {}) {
  return {
    partner: 'hanane', bond: 0, met: { hanane: true }, hour: 20, month: 10, date: 5, away: 0,
    next: { key: 'next-play', opponent: '' }, recent: null, call: 'あなた', day: 100, ...over,
  };
}

describe('ホームの相棒(docs/design/jantama-reference-design.mdの22章)', () => {
  it('時刻と季節を分ける。1月1日〜3日は正月', () => {
    expect([5, 10, 11, 16, 17, 22, 23, 0, 4].map(timeOfDay)).toEqual(['morning', 'morning', 'day', 'day', 'evening', 'evening', 'night', 'night', 'night']);
    expect(seasonOf(1, 2)).toBe('newyear');
    expect(seasonOf(1, 4)).toBe('winter');
    expect([3, 6, 9, 12].map((m) => seasonOf(m, 10))).toEqual(['spring', 'summer', 'autumn', 'winter']);
  });

  it('最後に指した日から何日あいたかを数える。指したことがなければnull', () => {
    expect(daysAway([], '2026-12-12')).toBeNull();
    expect(daysAway(['2026-12-01', '2026-12-12'], '2026-12-12')).toBe(0);
    expect(daysAway(['2026-11-30', '2026-12-08'], '2026-12-12')).toBe(4);
    expect(daysAway(['2025-12-31'], '2026-01-02')).toBe(2);
  });

  it('つぎはこれの場面は、次の相手が羽音・善彦ならそれぞれの場面にする', () => {
    expect(nextTopic({ nextId: 'resume' }).key).toBe('next-resume');
    expect(nextTopic({ nextId: 'ryuo-season', opponent: '天鷺羽音', opponentStory: 'hanane' }).key).toBe('next-rival');
    expect(nextTopic({ nextId: 'ryuo-counter', opponent: '天鷺善彦', opponentStory: 'yoshihiko' }).key).toBe('next-father');
    expect(nextTopic({ nextId: 'ryuo-season', opponent: '竹内誠' })).toEqual({ key: 'next-opponent', opponent: '竹内誠' });
    expect(nextTopic({ nextId: 'meijin-entry' }).key).toBe('next-entry');
    expect(nextTopic({ nextId: 'tutorial' }).key).toBe('next-study');
    expect(nextTopic({ nextId: 'match' }).key).toBe('next-play');
  });

  it('最近の対局は3日以内だけ。神の一手・珍しい出来事・長い詰み・勝ち負けの順', () => {
    const now = 10 * DAY;
    expect(recentTopic(null, now)).toBeNull();
    expect(recentTopic({ at: now - 4 * DAY, outcome: 'win', mate: 0, god: 0, feat: '' }, now)).toBeNull();
    expect(recentTopic({ at: now - DAY, outcome: 'win', mate: 11, god: 1, feat: '都詰め' }, now)?.key).toBe('recent-god');
    expect(recentTopic({ at: now - DAY, outcome: 'win', mate: 11, god: 0, feat: '都詰め' }, now)).toEqual({ key: 'recent-feat', feat: '都詰め' });
    expect(recentTopic({ at: now - DAY, outcome: 'win', mate: 11, god: 0, feat: '' }, now)).toEqual({ key: 'recent-mate', mate: 11 });
    expect(recentTopic({ at: now - DAY, outcome: 'win', mate: 5, god: 0, feat: '' }, now)?.key).toBe('recent-win');
    expect(recentTopic({ at: now - DAY, outcome: 'loss', mate: 0, god: 0, feat: '' }, now)?.key).toBe('recent-loss');
    expect(recentTopic({ at: now, outcome: 'draw', mate: 0, god: 0, feat: '' }, now)?.key).toBe('recent-draw');
  });

  it('一言は16字まで。百花の呼び方で越えるときは「あなた」で呼ぶ', () => {
    for (const [partner, table] of Object.entries(PARTNER_HOME_LINES)) {
      for (const [key, lines] of Object.entries(table)) {
        for (const line of lines) {
          const text = fillLine(line.text, LONG_WORDS);
          expect(text, `${partner} ${key} ${line.text}`).not.toBe('');
          expect(lineLength(text)).toBeLessThanOrEqual(HOME_LINE_MAX);
        }
      }
    }
    expect(fillLine('{call}、おかえり！ 待ってたよ！', { call: 'あまさぎはねさん' })).toBe('あなた、おかえり！ 待ってたよ！');
    expect(fillLine('{call}、おかえり！', { call: 'りんさん' })).toBe('りんさん、おかえり！');
    expect(fillLine('次は{opponent}だね。', {})).toBe('');
  });

  it('やりとりは羽音と百花だけで、2行目は12字まで', () => {
    for (const talk of PARTNER_HOME_TALKS) {
      expect(talk.lines).toHaveLength(2);
      expect(talk.lines.map(([speaker]) => speaker).sort()).toEqual(['hanane', 'momoka']);
      expect(lineLength(fillLine(talk.lines[0][1], LONG_WORDS))).toBeLessThanOrEqual(HOME_LINE_MAX);
      expect(lineLength(fillLine(talk.lines[1][1], LONG_WORDS, HOME_TALK_LINE_MAX))).toBeLessThanOrEqual(HOME_TALK_LINE_MAX);
    }
    for (const partner of ['hanane', 'momoka']) {
      expect(PARTNER_HOME_TALKS.some((talk) => talk.lines[0][0] === partner && talk.from === 1), partner).toBe(true);
    }
  });

  it('羽音は「！」と敬語を使わず、百花は敬語を使わない(docs/guide/hanane-character.md、docs/design/team-battle-design.mdの0章)', () => {
    const hanane = [
      ...Object.values(PARTNER_HOME_LINES.hanane).flat().map((line) => line.text),
      ...PARTNER_HOME_TALKS.flatMap((talk) => talk.lines.filter(([who]) => who === 'hanane').map(([, text]) => text)),
    ];
    for (const text of hanane) {
      expect(text).not.toMatch(/[！!]/);
      expect(text).not.toMatch(/です|ます|ございま|ください/);
    }
    const momoka = [
      ...Object.values(PARTNER_HOME_LINES.momoka).flat().map((line) => line.text),
      ...PARTNER_HOME_TALKS.flatMap((talk) => talk.lines.filter(([who]) => who === 'momoka').map(([, text]) => text)),
    ];
    for (const text of momoka) expect(text).not.toMatch(/です|ます|ございま|ください/);
  });

  it('やこび姫は今の吹き出しのまま(最初の一言を替えない)で、絆の一言がない', () => {
    expect(homeGreetingTalk(context({ partner: 'yakobihime' }))).toBeNull();
    expect(PARTNER_HOME_LINES.yakobihime.bond).toBeUndefined();
    expect(homeTopics(context({ partner: 'yakobihime', met: { hanane: true, momoka: true } }))).not.toContain('talk');
  });

  it('最初の一言は、久しぶり → つぎはこれ → 時刻の順', () => {
    const away = homeGreetingTalk(context({ away: AWAY_DAYS }));
    expect(away?.topic).toBe('away');
    expect(away?.lines[0].speaker).toBe('hanane');
    expect(homeGreetingTalk(context({ away: AWAY_DAYS - 1 }))?.topic).toBe('next');
    expect(homeGreetingTalk(context({ away: null }))?.topic).toBe('next');
    const rival = homeGreetingTalk(context({ next: nextTopic({ nextId: 'ryuo-season', opponent: '天鷺羽音', opponentStory: 'hanane' }) }));
    expect(rival?.lines[0].text).toMatch(/私|君/);
  });

  it('表紙に選んだ名場面を話題にする。表紙がなければ飛ばし、題が長ければ題を言わない一言にする', () => {
    for (const partner of ['yakobihime', 'hanane', 'momoka']) {
      expect(homeTopics(context({ partner }))).not.toContain('cover');
      const ctx = context({ partner, cover: { scene: '11手詰め' } });
      expect(homeTopics(ctx)).toContain('cover');
      const said = Array.from({ length: homeTopics(ctx).length * 2 }, (_, index) => homeTapTalk(ctx, index + 1)).filter(({ topic }) => topic === 'cover').map(({ lines }) => lines[0].text);
      expect(said.some((text) => text.includes('11手詰め')), partner).toBe(true);
      expect(homeLine(partner, 'cover', { words: { scene: '連続王手の千日手で勝つ' } })).not.toContain('千日手');
      expect(homeLine(partner, 'cover', { words: { scene: '連続王手の千日手で勝つ' } })).not.toBe('');
    }
  });

  it('押すたびに話題が進み、同じ一言を続けない', () => {
    const ctx = context({
      partner: 'momoka', bond: 50, met: { hanane: true, momoka: true }, call: 'りんさん',
      recent: recentTopic({ at: 10 * DAY, outcome: 'win', mate: 11, god: 0, feat: '' }, 10 * DAY), cover: { scene: '神の一手' },
    });
    expect(homeTopics(ctx)).toEqual([...HOME_TOPICS]);
    let current = homeGreetingTalk(ctx)?.lines[0].text ?? '';
    const topics = [];
    for (let tap = 1; tap <= HOME_TOPICS.length * 2; tap += 1) {
      const talk = homeTapTalk(ctx, tap, current);
      expect(talk.lines[0].text).not.toBe(current);
      topics.push(talk.topic);
      current = talk.lines.at(-1)?.text ?? '';
    }
    expect(topics.slice(0, HOME_TOPICS.length)).toEqual([...HOME_TOPICS]);
    expect(topics.slice(HOME_TOPICS.length)).toEqual([...HOME_TOPICS]);
  });

  it('話せない話題(最近の対局がない・やりとりの相手に出会っていない・絆Lv1)は飛ばす', () => {
    expect(homeTopics(context())).toEqual(['next', 'time', 'season']);
    expect(homeTapTalk(context(), 2, '').topic).toBe('time');
    expect(homeTopics(context({ bond: 5 }))).toContain('bond');
  });

  it('やりとりは2行で、2行目は相手が話す', () => {
    const lines = homeExchange(context({ met: { hanane: true, momoka: true } }), 0);
    expect(lines).toHaveLength(2);
    expect(lines?.[0].speaker).toBe('hanane');
    expect(lines?.[1].speaker).toBe('momoka');
    expect(homeExchange(context(), 0)).toBeNull();
  });

  it('次の相手の名前・詰みの手数・札の名前を差し込み、長い札の名前は勝ちの一言にする', () => {
    expect(homeLine('hanane', 'next-opponent', { words: { opponent: '竹内誠' } })).toContain('竹内誠');
    expect(homeLine('yakobihime', 'next-rival', { words: { opponent: '天鷺羽音' } })).toContain('天鷺羽音さん');
    const mate = homeTapTalk(context({ recent: { key: 'recent-mate', mate: 13 } }), 2, '');
    expect(mate.lines[0].text).toContain('13手詰め');
    const longest = RARE_FEATS.map((feat) => feat.label).sort((a, b) => lineLength(b) - lineLength(a))[0];
    const feat = homeTapTalk(context({ partner: 'momoka', recent: { key: 'recent-feat', feat: longest } }), 2, '');
    expect(feat.topic).toBe('recent');
    expect(lineLength(feat.lines[0].text)).toBeLessThanOrEqual(HOME_LINE_MAX);
  });
});

describe('話題に合う表情(docs/design/home-roadmap-design.mdの9-22の5)', () => {
  it('負けた話で心配し、羽音は相手の話で真剣、絆の話で優しい顔になる', () => {
    const loss = { recent: { key: 'recent-loss' } };
    expect(homeTalkFace(context(loss), { topic: 'recent' })).toBe('worried');
    expect(homeTalkFace(context({ ...loss, partner: 'momoka' }), { topic: 'recent' })).toBe('worried');
    expect(homeTalkFace(context({ next: { key: 'next-opponent', opponent: '竹内誠' } }), { topic: 'next' })).toBe('neutral');
    expect(homeTalkFace(context({ bond: 5 }), { topic: 'bond' })).toBe('gentle');
    expect(homeTalkFace(context({ partner: 'momoka' }), { topic: 'talk' })).toBe('wry');
  });
  it('勝った話・ほかの話題・まだ押していないときは、いつもの顔。絵が1枚のやこび姫は替えない', () => {
    const win = { recent: { key: 'recent-win' } };
    for (const partner of ['hanane', 'momoka']) expect(homeTalkFace(context({ ...win, partner }), { topic: 'recent' })).toBe('');
    expect(homeTalkFace(context(), { topic: 'season' })).toBe('');
    expect(homeTalkFace(context(), null)).toBe('');
    expect(homeTalkFace(context({ partner: 'yakobihime', recent: { key: 'recent-loss' } }), { topic: 'recent' })).toBe('');
    expect(homeFacesOf('yakobihime')).toEqual([]);
    expect([...homeFacesOf('hanane')].sort()).toEqual(['gentle', 'neutral', 'worried']);
  });
});
