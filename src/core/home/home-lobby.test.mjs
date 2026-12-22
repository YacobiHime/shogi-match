import { describe, expect, it } from 'vitest';
import { gradeLines, practiceBanners, tournamentBanners } from './home-lobby.mjs';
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
});
