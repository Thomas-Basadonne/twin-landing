import { LANGS, type Lang } from '../content';
import { useLang } from '../i18n';

const NAMES: Record<Lang, { short: string; full: string }> = {
  en: { short: 'EN', full: 'English' },
  it: { short: 'IT', full: 'Italiano' },
};

/** EN / IT toggle. Each option is named in its own language, as language pickers should be. */
export function LangSwitch() {
  const { lang, copy, setLang } = useLang();
  return (
    <fieldset className="lang">
      <legend className="sr-only">{copy.nav.language}</legend>
      {LANGS.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={lang === option}
          onClick={() => setLang(option)}
        >
          {NAMES[option].short}
          <span className="sr-only"> {NAMES[option].full}</span>
        </button>
      ))}
    </fieldset>
  );
}
