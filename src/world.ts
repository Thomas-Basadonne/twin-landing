import sources from './data/sources.json';
import specimenJson from './data/specimen.json';
import type { SpecimenData } from './lib/graph';
import { buildWorld, type World } from './scene/twin/model';

export const specimen = specimenJson as unknown as SpecimenData;

let cached: World | null = null;

/** The bundled world: a real Twin v0.8.0 scan of synthetic Magento and PWA fixtures. */
export function getWorld(): World {
  cached ??= buildWorld(specimen, sources);
  return cached;
}
