import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { AppLanguage } from '../../types';
import {
  getLanguageMeta,
  getTranslation,
  LANGUAGE_STORAGE_KEY,
  resolveInitialLanguage,
  SUPPORTED_LANGUAGES,
  type TranslationDictionary,
} from '../lib/i18n';
import { Globe } from 'lucide-react';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: TranslationDictionary;
  intlLocale: string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: getTranslation('en'),
  intlLocale: 'en-GB',
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => resolveInitialLanguage());

  const setLanguage = (next: AppLanguage) => {
    setLanguageState(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
    }
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const meta = getLanguageMeta(language);
      document.documentElement.lang = meta.htmlLang;
    }
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => {
    const meta = getLanguageMeta(language);
    return {
      language,
      setLanguage,
      t: getTranslation(language),
      intlLocale: meta.intlLocale,
    };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

interface LanguageSelectorProps {
  compact?: boolean;
  className?: string;
  onAfterChange?: (lang: AppLanguage) => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  compact = false,
  className = '',
  onAfterChange,
}) => {
  const { language, setLanguage } = useLanguage();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = e.target.value as AppLanguage;
    setLanguage(next);
    onAfterChange?.(next);
  };

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <Globe className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
      <label htmlFor={compact ? 'pendo-lang-compact' : 'pendo-lang-full'} className="sr-only">
        Select Language
      </label>
      <select
        id={compact ? 'pendo-lang-compact' : 'pendo-lang-full'}
        aria-label="Select Language"
        value={language}
        onChange={handleChange}
        className="bg-white/95 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 hover:border-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition cursor-pointer"
      >
        {SUPPORTED_LANGUAGES.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {compact ? opt.shortLabel : opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};
