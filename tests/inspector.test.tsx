import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Inspector } from '../src/components/Inspector';
import type { ImpactPlan } from '../src/scene/twin/model';
import { getWorld } from '../src/world';

const world = getWorld();

function Harness({
  initial = null,
  onPreview = () => {},
  onTrace = () => {},
}: {
  initial?: number | null;
  onPreview?: (node: number | null) => void;
  onTrace?: (plan: ImpactPlan | null) => void;
}) {
  const [selected, setSelected] = useState<number | null>(initial);
  return (
    <Inspector
      world={world}
      selected={selected}
      onSelect={setSelected}
      onPreview={onPreview}
      onTrace={onTrace}
    />
  );
}

const catalog = world.impact.origin;

describe('Inspector', () => {
  it('offers real symbols of the module before anything is selected', () => {
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Catalog' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'CatalogPlugin' })).toBeInTheDocument();
  });

  it('shows the declaring line with its neighbours from the real source file', () => {
    render(<Harness initial={catalog} />);
    expect(screen.getByRole('heading', { name: 'Catalog' })).toBeInTheDocument();
    expect(screen.getByText('TwinDiscovery/Model/Catalog.php:7')).toBeInTheDocument();
    const source = screen.getByRole('figure');
    const declared = within(source).getByText(/final class Catalog implements CatalogInterface/);
    expect(declared.closest('[data-declared]')).not.toBeNull();
    expect(within(source).getAllByText(/^\d+$/).length).toBeGreaterThan(1);
  });

  it('groups relations by direction and merges repeated occurrences by line', () => {
    render(<Harness initial={catalog} />);
    const uses = screen.getByRole('list', { name: /^Uses/ });
    const usedBy = screen.getByRole('list', { name: /^Used by/ });
    const outgoing = world.edges.filter((e) => e.source === catalog);
    const incoming = world.edges.filter((e) => e.target === catalog);
    // Rows are distinct (type, neighbour) pairs; repeated occurrences are reported, not hidden.
    const distinct = (edges: typeof outgoing, end: 'source' | 'target') =>
      new Set(edges.map((e) => `${e.type}|${e[end]}`)).size;
    expect(within(uses).getAllByRole('button')).toHaveLength(distinct(outgoing, 'target'));
    expect(within(usedBy).getAllByRole('button')).toHaveLength(distinct(incoming, 'source'));
    expect(screen.getByText(/Uses · \d+/).textContent).toContain(`${outgoing.length} occurrences`);
    const dependsOn = within(uses)
      .getAllByRole('button')
      .filter((button) => button.textContent?.includes('DEPENDS_ON'));
    expect(dependsOn).toHaveLength(1);
    const lines = outgoing.filter((e) => e.type === 'DEPENDS_ON').map((e) => e.line);
    expect(lines.length).toBeGreaterThan(1);
    expect(dependsOn[0].textContent).toContain(`line ${lines.sort((a, b) => a - b).join(', ')}`);
    expect(within(usedBy).getAllByRole('button').length).toBeGreaterThan(0);
  });

  it('previews a related node in the scene while its row is hovered', () => {
    const onPreview = vi.fn();
    render(<Harness initial={catalog} onPreview={onPreview} />);
    const row = within(screen.getByRole('list', { name: /^Uses/ })).getAllByRole('button')[0];
    fireEvent.mouseEnter(row);
    expect(onPreview).toHaveBeenLastCalledWith(expect.any(Number));
    fireEvent.mouseLeave(row);
    expect(onPreview).toHaveBeenLastCalledWith(null);
  });

  it('follows a relation and can go back to the previous symbol', () => {
    render(<Harness initial={catalog} />);
    const row = within(screen.getByRole('list', { name: /^Uses/ }))
      .getAllByRole('button')
      .find((button) => button.textContent?.includes('IMPLEMENTS'));
    expect(row).toBeDefined();
    if (!row) return;
    fireEvent.click(row);
    expect(screen.getByRole('heading', { name: 'CatalogInterface' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Catalog/ }));
    expect(screen.getByRole('heading', { name: 'Catalog' })).toBeInTheDocument();
  });

  it('traces potential impact, reports the exclusion and hands the plan to the scene', () => {
    const onTrace = vi.fn();
    render(<Harness onTrace={onTrace} />);
    fireEvent.change(screen.getByLabelText('Find a symbol'), { target: { value: 'Catalog' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Catalog class/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Trace potential impact' }));
    expect(screen.getByText(/6 potential dependents/)).toBeInTheDocument();
    expect(screen.getByText(/1 disabled declaration excluded/)).toBeInTheDocument();
    const plan = onTrace.mock.calls.at(-1)?.[0] as ImpactPlan;
    expect(plan.origin).toBe(catalog);
    expect(plan.hits).toBe(6);
    fireEvent.click(screen.getByRole('button', { name: 'Hide potential impact' }));
    expect(onTrace).toHaveBeenLastCalledWith(null);
  });

  it('reports a missing symbol without inventing one', () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText('Find a symbol'), { target: { value: 'nope-404' } });
    expect(screen.getByText('No symbol in this module.')).toBeInTheDocument();
  });
});
