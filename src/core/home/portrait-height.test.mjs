import { describe, expect, it } from 'vitest';
import { homePortraitPlacement } from './portrait-height.mjs';
import { PORTRAIT_HEIGHT_CM } from '../events/team/team-story.mjs';

describe('ホームの立ち絵の身長差(docs/design/home-roadmap-design.mdの9-19)', () => {
  it('羽音は百花と同じ床に立ち、体の高さが身長の比(147:158)になる', () => {
    const momoka = homePortraitPlacement('momoka');
    const hanane = homePortraitPlacement('hanane');
    expect(momoka.height).toBeCloseTo(1, 6);
    expect(momoka.top).toBeCloseTo(0, 6);
    expect(hanane.height).toBeCloseTo(0.917, 3);
    const at = (place, px) => place.top + (place.height * px) / 2325;
    expect(at(hanane, 2315)).toBeCloseTo(at(momoka, 2311), 6);
    const ratio = (at(hanane, 2315) - at(hanane, 28)) / (at(momoka, 2311) - at(momoka, 56));
    expect(ratio).toBeCloseTo(PORTRAIT_HEIGHT_CM.hanane / PORTRAIT_HEIGHT_CM.momoka, 6);
    expect(at(hanane, 28)).toBeGreaterThan(at(momoka, 56));
    expect(homePortraitPlacement('someone')).toEqual(momoka);
  });
});
