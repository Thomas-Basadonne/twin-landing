import { describe, expect, it } from 'vitest';
import { downgradeQuality, isSoftwareRenderer, recommendedQuality } from '../src/scene/quality';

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

  it('uses constrained rendering when WebGL runs on a software rasterizer', () => {
    expect(recommendedQuality({ width: 1920, software: true })).toBe('constrained');
    expect(recommendedQuality({ width: 1920, software: false })).toBe('high');
  });

  it('recognizes software renderers by their WebGL renderer string', () => {
    expect(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))')).toBe(
      true,
    );
    expect(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(isSoftwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver)')).toBe(true);
    expect(isSoftwareRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro)')).toBe(false);
    expect(isSoftwareRenderer('')).toBe(false);
  });

  it('makes a downgrade sticky instead of oscillating between tiers', () => {
    expect(downgradeQuality('high', 'balanced')).toBe('balanced');
    expect(downgradeQuality('balanced', 'high')).toBe('balanced');
    expect(downgradeQuality('balanced', 'constrained')).toBe('constrained');
  });
});
