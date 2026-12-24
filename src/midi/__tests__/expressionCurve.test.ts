import { describe, it, expect } from 'vitest';
import { remapExpressionValue } from '../multiLayerRouter';

describe('Expression Pedal Curve Fix (remapExpressionValue)', () => {
  it('passes linear 1:1 through [0, 127]', () => {
    expect(remapExpressionValue(0, 'linear')).toBe(0);
    expect(remapExpressionValue(64, 'linear')).toBe(64);
    expect(remapExpressionValue(127, 'linear')).toBe(127);
  });

  it('tames early throw in vr09-fix mode while preserving endpoints', () => {
    expect(remapExpressionValue(0, 'vr09-fix')).toBe(0);
    expect(remapExpressionValue(127, 'vr09-fix')).toBe(127);
    const mid = remapExpressionValue(64, 'vr09-fix');
    expect(mid).toBeLessThan(45);
    expect(mid).toBeGreaterThan(25);
  });

  it('respects custom min floor and max ceiling', () => {
    expect(remapExpressionValue(0, 'vr09-fix', 24, 110)).toBe(24);
    expect(remapExpressionValue(127, 'vr09-fix', 24, 110)).toBe(110);
  });
});
