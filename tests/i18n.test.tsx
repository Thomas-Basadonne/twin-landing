import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Inspector } from '../src/components/Inspector';
import { LangSwitch } from '../src/components/LangSwitch';
import { COPY, LANGS } from '../src/content';
import { initialLang, LangProvider } from '../src/i18n';
import { getWorld } from '../src/world';

const world = getWorld();

afterEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('copy parity', () => {
  it('has the same structure in every language', () => {
    const [en, it] = LANGS.map((lang) => COPY[lang]);
    expect(it.chapters.map((c) => [c.id, c.index, Boolean(c.note)])).toEqual(
      en.chapters.map((c) => [c.id, c.index, Boolean(c.note)]),
    );
    expect(it.nav.links.map(([href]) => href)).toEqual(en.nav.links.map(([href]) => href));
    expect(Object.keys(it.reasons).sort()).toEqual(Object.keys(en.reasons).sort());
    expect(it.engine.steps).toHaveLength(en.engine.steps.length);
    expect(it.limits.items).toHaveLength(en.limits.items.length);
    expect(it.scope.next).toHaveLength(en.scope.next.length);
  });

  it('keeps the same numbers in both languages', () => {
    const counts = { files: 30, lines: 286, nodes: 88, edges: 66 };
    const numbers = (text: string) => text.match(/\d+/g);
    expect(numbers(COPY.it.hero.specimen(counts))).toEqual(numbers(COPY.en.hero.specimen(counts)));
    expect(numbers(COPY.it.details.impact(6, 1, 3).join(''))).toEqual(
      numbers(COPY.en.details.impact(6, 1, 3).join('')),
    );
  });
});

describe('language choice', () => {
  it('defaults to English, whatever the browser locale', () => {
    expect(initialLang()).toBe('en');
  });

  it('follows an explicit ?lang= link, then the stored choice', () => {
    window.history.replaceState(null, '', '/?lang=it');
    expect(initialLang()).toBe('it');
    window.history.replaceState(null, '', '/');
    window.localStorage.setItem('twin.lang', 'it');
    expect(initialLang()).toBe('it');
    window.history.replaceState(null, '', '/?lang=de');
    window.localStorage.setItem('twin.lang', 'xx');
    expect(initialLang()).toBe('en');
  });

  it('switches the document, persists the choice and keeps English URLs clean', () => {
    render(
      <LangProvider>
        <LangSwitch />
        <Inspector
          world={world}
          selected={world.impact.origin}
          onSelect={() => {}}
          onPreview={() => {}}
          onTrace={() => {}}
        />
      </LangProvider>,
    );
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByLabelText('Find a symbol')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Italiano/ }));
    expect(document.documentElement.lang).toBe('it');
    expect(document.title).toBe(COPY.it.meta.title);
    expect(window.location.search).toBe('?lang=it');
    expect(window.localStorage.getItem('twin.lang')).toBe('it');
    expect(screen.getByLabelText('Cerca un simbolo')).toBeInTheDocument();
    expect(screen.getByText(/^In uscita · /)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Traccia l’impatto potenziale' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Italiano/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: /English/ }));
    expect(document.documentElement.lang).toBe('en');
    expect(window.location.search).toBe('');
  });
});
