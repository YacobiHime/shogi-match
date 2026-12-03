import { describe, expect, it } from 'vitest';
import { communityFileText, communityIdOf, inertText, submissionIssue, submissionToOpening } from './opening-submission-review.mjs';
import { openingPayload } from './opening-submit.mjs';
import { normalizeMyOpening } from './my-openings.mjs';

const OPENING = /** @type {any} */ (normalizeMyOpening({
  id: 'my-test-0003', kind: 'strategy', label: 'わたしの棒銀', note: '早く銀を出す', blackMoves: ['2g2f', '2f2e', '3i3h', '3h2g', '2g2f'],
  completionSquares: [['2f', 'S']], rookStyle: 'static',
}));

// 送る形(Firestoreの値をJSに戻したもの)を作る。
const sent = (extra = {}) => JSON.parse(JSON.stringify({
  ...openingPayload({ opening: OPENING, anon: 'anon-1', author: 'たろう', check: { ok: true, summary: '居飛車・振り飛車とも最後まで' }, app: 'v1', at: new Date('2026-12-03T00:00:00Z') }),
  ...extra,
}));

describe('送られた定跡を読む', () => {
  it('送った中身を、自作の定跡の形に戻せる(idはcm-)', () => {
    const opening = submissionToOpening('AbC123xyz', sent());
    expect(opening).toMatchObject({ id: 'cm-abc123xyz', kind: 'strategy', label: 'わたしの棒銀', blackMoves: OPENING.blackMoves, author: 'たろう' });
    expect(opening?.completionSquares).toEqual([['2f', 'S']]);
    expect(communityIdOf('!!')).toBe('');
    expect(submissionToOpening('AbC123xyz', { opening: { kind: 'strategy', moves: ['zz'] } })).toBeNull();
  });

  it('Issueの本文では、送られた文字のメンション・Markdown・HTMLが働かない', () => {
    expect(inertText('@owner <b>#1</b> `x`\nnext')).not.toMatch(/[@<>#`\n]/);
    const issue = submissionIssue('AbC123xyz', sent({ author: '@someone', opening: { ...sent().opening, label: '<img src=x>', note: '[link](http://x)' } }));
    expect(issue?.labels).toEqual(['opening-submission']);
    expect(issue?.title).not.toMatch(/[<>]/);
    expect(issue?.body).not.toMatch(/@someone|<img|\]\(/);
    expect(issue?.body).toMatch(/▲２六歩/);
    expect(issue?.body).toMatch(/--adopt AbC123xyz/);
  });

  it('みんなの定跡のファイルは、読み直すと同じ中身になる', async () => {
    const opening = submissionToOpening('AbC123xyz', sent());
    const text = communityFileText([opening]);
    const url = `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
    const { COMMUNITY_OPENINGS } = await import(/* @vite-ignore */ url);
    expect(normalizeMyOpening(COMMUNITY_OPENINGS[0])).toEqual(opening);
    expect(communityFileText([])).toMatch(/Object\.freeze\(\[\]\)/);
  });
});
