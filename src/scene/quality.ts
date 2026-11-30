export type Quality = 'high' | 'balanced' | 'constrained';

export interface QualitySignals {
  width: number;
  saveData?: boolean;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  slow?: boolean;
}

const RANK: Record<Quality, number> = { high: 0, balanced: 1, constrained: 2 };

export function recommendedQuality(signals: QualitySignals): Quality {
  if (signals.width < 640 || signals.saveData === true || signals.slow === true) {
    return 'constrained';
  }
  if (
    signals.width < 1100 ||
    (signals.deviceMemory !== undefined && signals.deviceMemory <= 4) ||
    (signals.hardwareConcurrency !== undefined && signals.hardwareConcurrency <= 4)
  ) {
    return 'balanced';
  }
  return 'high';
}

export function downgradeQuality(current: Quality, candidate: Quality): Quality {
  return RANK[candidate] > RANK[current] ? candidate : current;
}
