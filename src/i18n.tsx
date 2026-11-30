import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { COPY, type Copy, DEFAULT_LANG, LANGS, type Lang } from './content';

const STORAGE_KEY = 'twin.lang';

function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as string[]).includes(value);
}

/**
 * English unless the reader chose otherwise: an explicit `?lang=` link wins, then the last choice
 * stored on this device. The browser locale is deliberately not used.
 */
export function initialLang(): Lang {
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (isLang(param)) return param;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLang(stored)) return stored;
  } catch {
    // Storage can be unavailable (privacy modes); the default still applies.
  }
  return DEFAULT_LANG;
}

interface LangState {
  lang: Lang;
  copy: Copy;
  setLang: (lang: Lang) => void;
}

const LangContext = createContext<LangState>({
  lang: DEFAULT_LANG,
  copy: COPY[DEFAULT_LANG],
  setLang: () => {},
});

export function LangProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initial ?? initialLang());
  const copy = COPY[lang];

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not persisted; the current page still switches.
    }
    const url = new URL(window.location.href);
    if (next === DEFAULT_LANG) url.searchParams.delete('lang');
    else url.searchParams.set('lang', next);
    window.history.replaceState(window.history.state, '', url);
  }, []);

  // The document itself carries the language: screen readers, hyphenation and browser
  // translation offers all read it.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = copy.meta.title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', copy.meta.description);
  }, [lang, copy]);

  const value = useMemo(() => ({ lang, copy, setLang }), [lang, copy, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangState {
  return useContext(LangContext);
}
