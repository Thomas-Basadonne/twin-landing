import { describe, expect, it } from 'vitest';
import { downgradeQuality, recommendedQuality } from '../src/scene/quality';

describe('scene quality', () => {
  it('does not downgrade a capable desktop on unknown hardware signals', () => {
    expect(recommendedQuality({ width: 1440 })).toBe('high');
    expect(recommendedQuality({ width: 1440, saveData: false })).toBe('high');
  });

  it('uses constrained rendering for small screens, save-data or measured slow frames', () => {
    expect(recommendedQuality({ width: 390 })).toBe('constrained');
    expect(recommendedQuality({ width: 1440, saveData: true })).toBe('constrained');
    expect(recommendedQuality({ width: 1440, slow: true })).toBe('constrained');
  });

  it('makes a downgrade sticky instead of oscillating between tiers', () => {
    expect(downgradeQuality('high', 'balanced')).toBe('balanced');
    expect(downgradeQuality('balanced', 'high')).toBe('balanced');
    expect(downgradeQuality('balanced', 'constrained')).toBe('constrained');
  });
});
