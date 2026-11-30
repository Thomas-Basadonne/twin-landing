import { describe, expect, it } from 'vitest';
import graph from '../src/data/specimen.json';
import type { SpecimenData } from '../src/lib/graph';
import { searchNodes } from '../src/lib/specimen';

const specimen = graph as unknown as SpecimenData;

describe('searchNodes', () => {
  it('ranks an exact symbol name before qualified identifier matches', () => {
    const results = searchNodes(specimen, 'Catalog');

    expect(results.length).toBeGreaterThan(1);
    expect(results[0].name).toBe('Catalog');
    expect(
      results.every((node) => `${node.name} ${node.id}`.toLowerCase().includes('catalog')),
    ).toBe(true);
  });

  it('returns a bounded, stable empty state for a missing symbol', () => {
    expect(searchNodes(specimen, 'not-in-this-fixture')).toEqual([]);
  });
});
