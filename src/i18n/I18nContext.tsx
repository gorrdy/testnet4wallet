import { createContext, useContext, useState, useMemo, type ReactNode } from 'react';
import { STRINGS, type Dict } from './strings';
import { loadLang, saveLang, type Lang } from '../wallet/storage';

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
}

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => loadLang());
  const value = useMemo<I18nCtx>(
    () => ({
      lang,
      setLang: (l) => {
        setLangState(l);
        saveLang(l);
        document.documentElement.lang = l;
      },
      t: STRINGS[lang],
    }),
    [lang],
  );
  if (typeof document !== 'undefined' && document.documentElement.lang !== lang) {
    document.documentElement.lang = lang;
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside provider');
  return v;
}
