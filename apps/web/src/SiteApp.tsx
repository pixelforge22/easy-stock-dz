import { useEffect, useState } from 'react';
import { AppLang } from './lib/i18n.js';
import { LandingPage } from './pages/LandingPage.js';

export function App() {
  const [lang, setLang] = useState<AppLang>('en');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  return <LandingPage lang={lang} onChangeLang={setLang} />;
}
