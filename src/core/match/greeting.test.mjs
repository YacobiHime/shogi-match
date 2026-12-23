import { Color, Position, Record } from 'tsshogi';
import { describe, expect, it } from 'vitest';
import {
  LONG_GAME_PLIES, OPEN_PLIES, SPOKEN_REPLIES, bow, closingLine, greetingMode, greetingVoice, greetingWords, lastRivalMove, newGreeting,
  replyText, restoreGreeting, talk, thankReply, trimGreeting,
} from './greeting.mjs';
import { GREETING_REPLIES, GREETING_WORDS, MATE_REPLIES } from '../../data/greeting-lines.mjs';
import { opponentLine } from './match-presence.mjs';
import { HANANE, YOSHIHIKO } from '../events/ryuo/ryuo-story.mjs';

const plain = (ply) => ({ ply, fact: 'plain' });
const attacker = { character: { attack: 0.6 } };
const play = (usis, sfen) => {
  const record = new Record(sfen ? Position.newBySFEN(sfen) : undefined);
  for (const usi of usis) record.append(record.position.createMoveByUSI(usi));
  return record;
};
/** その口調の言葉を、対局中のもの(札の1行)と終わりのもの(結果の窓)に分けて並べる。 */
const during = (voice) => [...voice.open, ...Object.values(voice.praise), ...voice.hard, ...voice.good];
const after = (voice) => Object.values(voice.thanks).flat();

describe('礼のボタン', () => {
  it('始めは礼、相手が指すごとに1回だけ話せて、話したら次に指すまで休み', () => {
    let state = newGreeting();
    expect(greetingMode(state, { ply: 0, rival: null })).toBe('bow');
    state = bow(state, { who: null, rival: null }).state;
    expect(greetingMode(state, { ply: 1, rival: null })).toBe('rest');
    expect(greetingMode(state, { ply: 2, rival: plain(2) })).toBe('talk');
    state = talk(state, 'praise', { who: null, rival: plain(2) }).state;
    expect(greetingMode(state, { ply: 2, rival: plain(2) })).toBe('rest');
    expect(greetingMode(state, { ply: 3, rival: plain(2) })).toBe('rest');
    expect(greetingMode(state, { ply: 4, rival: plain(4) })).toBe('talk');
  });

  it('始めの礼をしないまま数手進んだら、催促せずに言葉の札へ移る', () => {
    expect(greetingMode(newGreeting(), { ply: OPEN_PLIES - 1, rival: plain(4) })).toBe('bow');
    expect(greetingMode(newGreeting(), { ply: OPEN_PLIES, rival: plain(6) })).toBe('talk');
  });

  it('相手が先に指していても、礼のすぐあとは休み', () => {
    const { state } = bow(newGreeting(), { who: null, rival: plain(1) });
    expect(greetingMode(state, { ply: 1, rival: plain(1) })).toBe('rest');
    expect(greetingMode(state, { ply: 3, rival: plain(3) })).toBe('talk');
  });

  it('札の言葉はいつも同じ。ペア将棋は、相棒が指していれば相棒への言葉を足す', () => {
    expect(greetingWords()).toEqual(['praise', 'hard', 'good']);
    expect(greetingWords({ pair: true, mateMoved: false })).toEqual(['praise', 'hard']);
    expect(greetingWords({ pair: true, mateMoved: true })).toEqual(['mate', 'praise', 'hard']);
    for (const word of greetingWords({ pair: true, mateMoved: true })) expect(GREETING_WORDS[word]).toBeTruthy();
  });
});

describe('待ったと中断', () => {
  it('待ったで戻したら、相手がもう一度指すまで話せない。返事の回数は戻さない', () => {
    const { state } = talk(newGreeting(), 'hard', { who: null, rival: plain(20) });
    const back = trimGreeting({ ...state, open: true }, 18);
    expect(greetingMode(back, { ply: 18, rival: plain(18) })).toBe('rest');
    expect(greetingMode(back, { ply: 20, rival: plain(20) })).toBe('talk');
    expect(back.counts).toEqual({ hard: 1 });
    expect(trimGreeting(back, 30)).toBe(back);
  });

  it('保存した控えから戻る。壊れた控え・控えのない古い保存でも遊べる', () => {
    const { state } = talk(bow(newGreeting(), { who: null, rival: null }).state, 'praise', { who: null, rival: plain(12) });
    expect(restoreGreeting(JSON.parse(JSON.stringify(state)), 13)).toEqual(state);
    expect(restoreGreeting(state, 10).spoken).toBe(10);
    for (const broken of [undefined, null, 'x', 3, [], {}, { spoken: 'a', counts: { praise: -1, x: 3 } }]) expect(restoreGreeting(broken, 5)).toEqual(newGreeting());
  });
});

describe('相手の最後の手', () => {
  it('まだ指していなければnull。先後どちらの相手でも、最後の手を返す', () => {
    expect(lastRivalMove(play([]).current, Color.WHITE)).toBeNull();
    expect(lastRivalMove(play(['7g7f']).current, Color.WHITE)).toBeNull();
    expect(lastRivalMove(play(['7g7f', '3c3d']).current, Color.WHITE)).toEqual({ ply: 2, fact: 'plain' });
    expect(lastRivalMove(play(['7g7f', '3c3d', '2g2f']).current, Color.WHITE)).toEqual({ ply: 2, fact: 'plain' });
    expect(lastRivalMove(play(['7g7f']).current, Color.BLACK)).toEqual({ ply: 1, fact: 'plain' });
  });

  it('だれが見ても分かる事実だけで分ける', () => {
    // 取って成った手は「取った」、王手はほかより先。
    expect(lastRivalMove(play(['7g7f', '3c3d', '8h2b+']).current, Color.BLACK).fact).toBe('capture');
    expect(lastRivalMove(play(['5e5b'], '4k4/9/9/9/4R4/9/9/9/4K4 b - 1').current, Color.BLACK).fact).toBe('check');
    expect(lastRivalMove(play(['1e1c+'], '4k4/9/9/9/8R/9/9/9/4K4 b - 1').current, Color.BLACK).fact).toBe('promote');
  });
});

describe('返事', () => {
  it('口調は対局中の相手の一言と同じ分け方。名前のないCPUは別', () => {
    expect(greetingVoice(null)).toBe('cpu');
    expect(greetingVoice(attacker)).toBe('attack');
    expect(greetingVoice({ story: HANANE })).toBe('hanane');
    expect(greetingVoice({ story: YOSHIHIKO })).toBe('yoshihiko');
    expect(greetingVoice({ disciple: { run: 1 } })).toBe('disciple');
  });

  it('「うまい」は手の事実で返し、2回目は別の言葉、3回目からはうなずくだけ', () => {
    const voice = GREETING_REPLIES.attack;
    let state = newGreeting();
    const said = [];
    for (let ply = 2; ply <= 8; ply += 2) {
      const done = talk(state, 'praise', { who: attacker, rival: { ply, fact: 'capture' } });
      state = done.state;
      said.push(done.reply);
    }
    expect(said[0]).toEqual({ text: voice.praise.capture });
    expect(said[1]).toEqual({ text: voice.praise.again });
    expect(said[SPOKEN_REPLIES]).toEqual({ text: voice.nod, nod: true });
    expect(said[3]).toEqual(said[2]);
    // ほかの言葉の返事は、まだ残っている。
    expect(talk(state, 'hard', { who: attacker, rival: plain(10) }).reply).toEqual({ text: voice.hard[0] });
    expect(replyText('岡本', said[2])).toBe('岡本は、うなずいて盤をにらんだ');
    expect(replyText('岡本', said[0])).toBe(`岡本「${voice.praise.capture}」`);
  });

  it('相棒への「いい手」は相棒の口調で返す', () => {
    const now = { who: attacker, rival: plain(8), call: 'あゆむさん' };
    expect(talk(newGreeting(), 'mate', { ...now, mate: 'momoka' }).reply.text).toBe('やったあ！ あゆむさんにほめられた！');
    expect(talk(newGreeting(), 'mate', { ...now, mate: 'hanane' }).reply.text).toBe(MATE_REPLIES.hanane.lines[0]);
    expect(talk({ ...newGreeting(), counts: { mate: 2 } }, 'mate', { ...now, mate: 'yakobihime' }).reply.nod).toBe(true);
  });

  it('終わりの礼は、勝ち負けと将棋の長さで返す。終局の一言は、いつもの一言と同じ', () => {
    const { thanks } = GREETING_REPLIES.attack;
    expect([80, 81].map((plies) => thankReply({ who: attacker, outcome: 'won', plies }).text)).toEqual(thanks.won);
    expect(thanks.lost).toContain(thankReply({ who: attacker, outcome: 'lost', plies: LONG_GAME_PLIES - 1 }).text);
    expect(thanks.long).toContain(thankReply({ who: attacker, outcome: 'lost', plies: LONG_GAME_PLIES }).text);
    expect(closingLine(attacker, 'won')).toBe(opponentLine('loss', attacker));
    expect(closingLine({ story: HANANE }, 'lost')).toBe(opponentLine('win', { story: HANANE }));
    for (const who of [null, attacker, { story: HANANE }, { story: YOSHIHIKO }]) for (const outcome of ['won', 'lost', 'draw']) expect(closingLine(who, outcome)).toBeTruthy();
  });
});

describe('言葉', () => {
  it('どの口調にも同じ種類の返事があり、対局中の返事はスマホの1行に収まる', () => {
    for (const [id, voice] of Object.entries(GREETING_REPLIES)) {
      expect(voice.hard.length).toBeGreaterThanOrEqual(SPOKEN_REPLIES);
      expect(voice.good.length).toBeGreaterThanOrEqual(SPOKEN_REPLIES);
      expect(Object.keys(voice.praise).sort()).toEqual(['again', 'capture', 'check', 'plain', 'promote']);
      for (const outcome of ['won', 'lost', 'draw', 'long']) expect(voice.thanks[outcome].length).toBeGreaterThan(0);
      for (const text of during(voice)) expect([...text].length, `${id}: ${text}`).toBeLessThanOrEqual(id === 'cpu' ? 14 : 19);
    }
    for (const partner of Object.values(MATE_REPLIES)) expect(partner.lines.length).toBeGreaterThanOrEqual(SPOKEN_REPLIES);
  });

  it('羽音は敬語と「！」を使わない。弟子は先生と呼ぶ。相手はだれも「！」で騒がない', () => {
    const hanane = [...during(GREETING_REPLIES.hanane), ...after(GREETING_REPLIES.hanane), ...MATE_REPLIES.hanane.lines, closingLine({ story: HANANE }, 'draw')];
    for (const text of hanane) expect(text).not.toMatch(/です|ます|ました|ません|ください|！/);
    expect(after(GREETING_REPLIES.disciple).join('')).toContain('先生');
    for (const voice of Object.values(GREETING_REPLIES)) for (const text of [...during(voice), ...after(voice)]) expect(text).not.toContain('！');
  });

  it('対局中の返事は、手の良し悪しや形勢を言わない(助言を切った人へのヒントにしない)', () => {
    const hint = /悪手|好手|最善|緩手|疑問手|ミス|失敗|間違|自信がな|優勢|劣勢|有利|不利|勝勢|敗勢|苦しい|良くな|悪くな|詰み|勝てそう|負けそう/;
    for (const voice of Object.values(GREETING_REPLIES)) for (const text of during(voice)) expect(text).not.toMatch(hint);
  });
});
