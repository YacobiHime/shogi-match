import { describe, expect, it } from 'vitest';
import { SWIPE_MIN, gradeLines, practiceBanners, storyBanners, swipeStep, tournamentBanners, withTodayBanner } from './home-lobby.mjs';
import { CPU_STRENGTH_PRESETS } from '../ai/strength-settings.mjs';

describe('相棒が立つホームの言葉(docs/design/home-roadmap-design.mdの9-19)', () => {
  it('段級は小さな札に入るよう、1行4字までの1〜2行にする', () => {
    expect(gradeLines('3級程度')).toEqual(['3級']);
    expect(gradeLines('アマ三段程度')).toEqual(['アマ', '三段']);
    for (const { label } of CPU_STRENGTH_PRESETS.filter(({ level }) => level >= 1)) {
      for (const line of gradeLines(label)) expect(line.length, label).toBeLessThanOrEqual(4);
    }
  });
  it('おしらせは、元の記録があるものだけを出す', () => {
    expect(practiceBanners({})).toEqual([]);
    expect(practiceBanners({ brainPick: 'memory', reviewDue: true }).map(({ id, big }) => [id, big])).toEqual([['brain', '記憶力の部屋'], ['review', '復習の1問']]);
    expect(tournamentBanners({})).toEqual([]);
    expect(tournamentBanners({ ryuo: { title: '竜王戦 2回戦', opponent: '高峰聡 四段' } })[0]).toMatchObject({ lead: '竜王戦', big: '2回戦', note: '次は高峰聡 四段' });
    expect(tournamentBanners({ ryuo: { title: '決勝戦' } })[0]).toMatchObject({ lead: '竜王戦', big: '決勝戦', note: '' });
    expect(tournamentBanners({ meijin: { note: 'C級2組' } })[0]).toMatchObject({ id: 'meijin', big: '名人戦', note: 'C級2組' });
  });
  it('今日の対局の札は、近い日は先頭に大きく、対局の日は1枚だけ、遠い日はほかのあとに小さく(today-match-design.md)', () => {
    const others = [{ id: 'story', icon: 'book', title: '物語', text: '' }, { id: 'practice', icon: 'brain', title: '稽古', text: '' }, { id: 'news', icon: 'news', title: '知らせ', text: '' }];
    const banner = (kind) => ({ kind, top: '竜王戦 第3局まで', big: 'あと2日', foot: '土曜日に対局', lead: '竜王戦 第3局まで', title: '竜王戦 第3局', text: 'あと2日', days: 2, marks: [], win: null, aria: '' });
    const ids = (kind) => withTodayBanner(banner(kind), others).map(({ id }) => id);
    expect(withTodayBanner(null, others)).toBe(others);
    for (const kind of ['soon', 'late', 'done']) expect(ids(kind)).toEqual(['today', 'story', 'practice', 'news']);
    for (const kind of ['day', 'last', 'proxy']) expect(ids(kind)).toEqual(['today']);
    for (const kind of ['start', 'far', 'paused']) expect(ids(kind)).toEqual(['story', 'practice', 'today']);
    // ほかの棋士の結果は、4日以上前と3日前から前日だけ。遠い日は「あと4日」の札と入れ替え、近い日は大きな札の次に出す(10-4)。
    const result = { id: 'today-news', icon: 'news', title: '1組 準決勝', text: '', lead: '', big: '', note: '' };
    const withNews = (kind) => withTodayBanner(banner(kind), others, result).map(({ id }) => id);
    expect(withNews('far')).toEqual(['story', 'today-news', 'practice', 'news']);
    expect(withNews('soon')).toEqual(['today', 'today-news', 'story', 'practice', 'news']);
    for (const kind of ['day', 'last', 'proxy', 'late', 'done', 'start', 'paused']) expect(withNews(kind)).toEqual(ids(kind));
    expect(withTodayBanner(banner('soon'), [])[0]).toMatchObject({ lead: '竜王戦 第3局まで', big: 'あと2日', note: '土曜日に対局', today: { kind: 'soon' } });
    expect(withTodayBanner(banner('far'), [])[0]).not.toHaveProperty('today');
  });

  it('お知らせは、横に30px以上動かしたときだけ送る(9-22の2)', () => {
    expect(swipeStep(-SWIPE_MIN, 0)).toBe(1);
    expect(swipeStep(SWIPE_MIN, 10)).toBe(-1);
    expect(swipeStep(-(SWIPE_MIN - 1), 0)).toBe(0);
    // 縦に送るつもりの動きでは送らない。
    expect(swipeStep(-40, 60)).toBe(0);
    expect(swipeStep(40, -40)).toBe(0);
  });
  it('物語の新しい話は、何話目かと題を出す。新しい話がなければ出さない(9-22の3)', () => {
    expect(storyBanners(null)).toEqual([]);
    expect(storyBanners({ no: 2, title: '見本の題' })[0]).toMatchObject({ id: 'story', title: '物語の新しい話', text: '第二話「見本の題」', big: '第二話', note: '「見本の題」' });
    expect(storyBanners({ no: 1, title: '' })[0]).toMatchObject({ text: '第一話', note: '' });
  });
});
