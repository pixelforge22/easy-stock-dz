import {
  AppEdition,
  CompanyProfile,
  DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
  EDITIONS,
  generateLicenseKey,
  hasEditionFeature,
  LicenseState,
} from '@sahl/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Boxes,
  CalendarClock,
  CloudUpload,
  Globe,
  Laptop,
  LayoutDashboard,
  Lock,
  PackagePlus,
  Settings,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PIXEL_FORGE_INFO } from './components/AgencyFooter.js';
import { EasyLogo } from './components/EasyLogo.js';
import { AppLang, getTranslations } from './lib/i18n.js';
import { isDesktopRuntime, sahlClient } from './lib/transport.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { FinancePage } from './pages/FinancePage.js';
import { InstallmentsPage } from './pages/InstallmentsPage.js';
import { InventoryPage } from './pages/InventoryPage.js';
import { PosPage } from './pages/PosPage.js';
import { PurchasesPage } from './pages/PurchasesPage.js';
import { SettingsPage } from './pages/SettingsPage.js';

const FALLBACK_COMPANY: CompanyProfile = {
  id: 'company-default',
  businessName: 'Easy Business DZ',
  legalForm: 'EURL',
  address: 'Alger',
  wilaya: 'Alger',
  phone: '',
  rc: '',
  nif: '',
  nis: '',
  ai: '',
  taxRegime: 'REEL',
  defaultCurrency: 'DZD',
  timbreBrackets: DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
};

const envEditionRaw = (import.meta.env.VITE_EDITION ?? 'PRO').toUpperCase();
const DEFAULT_EDITION: AppEdition =
  envEditionRaw === 'STARTER' || envEditionRaw === 'PRO' || envEditionRaw === 'ENTERPRISE'
    ? envEditionRaw
    : 'PRO';

const FALLBACK_LICENSE: LicenseState = {
  edition: DEFAULT_EDITION,
  licenseKey: generateLicenseKey(DEFAULT_EDITION, 'DZ01'),
  activatedAt: new Date().toISOString(),
  definition: EDITIONS[DEFAULT_EDITION],
};

export function App() {
  const desktop = isDesktopRuntime();
  const [lang, setLang] = useState<AppLang>('en');
  const [activeTab, setActiveTab] = useState('inventory');
  const [company, setCompany] = useState<CompanyProfile>(FALLBACK_COMPANY);
  const [license, setLicense] = useState<LicenseState>(FALLBACK_LICENSE);
  const [syncNotice, setSyncNotice] = useState('');
  const t = getTranslations(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    sahlClient
      .getCompany()
      .then(setCompany)
      .catch(() => {
        /* fallback when previewing standalone */
      });
    sahlClient
      .getLicense()
      .then(setLicense)
      .catch(() => {
        /* fallback */
      });
  }, []);

  const navItems = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard, locked: false },
    { id: 'inventory', label: t.nav.inventory, icon: Boxes, locked: false },
    { id: 'pos', label: t.nav.pos, icon: ShoppingBag, locked: false },
    {
      id: 'purchases',
      label: t.nav.purchases,
      icon: PackagePlus,
      locked: !hasEditionFeature(license.edition, 'purchases_wac'),
    },
    {
      id: 'installments',
      label: t.nav.installments,
      icon: CalendarClock,
      locked: !hasEditionFeature(license.edition, 'installments'),
    },
    { id: 'finance', label: t.nav.finance, icon: Wallet, locked: false },
    { id: 'settings', label: t.nav.settings, icon: Settings, locked: false },
  ];

  const handleSync = async () => {
    const res = await sahlClient.triggerDesktopSync();
    setSyncNotice(`Synced ${res.synced} local events`);
    setTimeout(() => setSyncNotice(''), 3000);
  };

  return (
    <div className="flex min-h-screen flex-col bg-amber-50/25 md:flex-row">
      {/* Clean White & Warm Orange/Yellow Workspace Rail */}
      <aside className="no-print flex w-full flex-col justify-between border-b border-amber-200/70 bg-white p-4 md:w-64 md:border-b-0 md:border-e">
        <div>
          <div className="px-1.5 py-1">
            <EasyLogo size="md" subtitle={t.appSubtitle} />
          </div>

          <nav className="mt-6 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'text-orange-950'
                      : 'text-stone-500 hover:bg-amber-50/70 hover:text-stone-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="active-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-amber-100/80 ring-1 ring-orange-300/70"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-4 w-4 shrink-0 ${
                      active ? 'text-orange-600' : 'text-stone-400'
                    }`}
                  />
                  <span className="relative z-10 flex-1 truncate text-start">{item.label}</span>
                  {item.locked && (
                    <Lock className="relative z-10 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 space-y-2 border-t border-amber-100 pt-4 text-xs">
          <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-stone-500">
            {desktop ? (
              <Laptop className="h-4 w-4 text-orange-600" />
            ) : (
              <Globe className="h-4 w-4 text-amber-600" />
            )}
            <span className="truncate text-[11px] font-medium">
              {desktop ? t.desktopMode : t.webMode}
            </span>
          </div>

          {desktop && hasEditionFeature(license.edition, 'desktop_sync') && (
            <button
              type="button"
              onClick={handleSync}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 py-1.5 text-xs font-semibold text-orange-800 hover:bg-amber-50"
            >
              <CloudUpload className="h-3.5 w-3.5 text-orange-600" /> Sync Hub
            </button>
          )}

          <a
            href={PIXEL_FORGE_INFO.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-xl border border-amber-100 bg-amber-50/40 px-2.5 py-2 transition hover:border-orange-300 hover:bg-amber-50"
          >
            <img
              src="./assets/pixelforge_logo.png"
              alt="PixelForge"
              className="h-5 w-5 shrink-0 object-contain"
            />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[10px] text-stone-400">Built by</div>
              <div className="truncate text-[11px] font-bold text-stone-700">PixelForge</div>
            </div>
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="no-print flex items-center justify-between border-b border-amber-200/70 bg-white/90 px-6 py-3.5 backdrop-blur-xs">
          <div>
            <h1 className="text-sm font-extrabold text-stone-900 sm:text-base">
              {company.businessName}
            </h1>
            <div className="flex flex-wrap gap-2 text-[11px] font-medium text-stone-500" dir="ltr">
              <span className="font-semibold text-orange-700">DZD (د.ج)</span>
              <span>•</span>
              <span>{company.taxRegime}</span>
              {company.nif && (
                <>
                  <span>•</span>
                  <span className="font-mono">NIF: {company.nif}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="hidden items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100/80 px-2.5 py-1 text-[11px] font-extrabold text-orange-900 hover:bg-amber-200 sm:inline-flex"
            >
              <span>
                {lang === 'ar'
                  ? license.definition.nameAr
                  : lang === 'fr'
                    ? license.definition.nameFr
                    : license.definition.nameEn}
              </span>
            </button>
            {syncNotice && (
              <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-orange-800">
                {syncNotice}
              </span>
            )}
            <div className="flex rounded-lg border border-amber-200 bg-amber-50/70 p-0.5 text-xs font-semibold">
              {(['en', 'fr', 'ar'] as AppLang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`rounded-md px-2 py-1 uppercase transition ${
                    lang === l ? 'bg-orange-600 text-white shadow-2xs' : 'text-stone-600 hover:text-orange-800'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-5 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === 'dashboard' && (
                <DashboardPage lang={lang} company={company} onNavigate={setActiveTab} />
              )}
              {activeTab === 'pos' && (
                <PosPage
                  lang={lang}
                  company={company}
                  edition={license.edition}
                  userId="user-admin"
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}
              {activeTab === 'inventory' && (
                <InventoryPage
                  lang={lang}
                  edition={license.edition}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}
              {activeTab === 'purchases' && (
                <PurchasesPage
                  lang={lang}
                  edition={license.edition}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}
              {activeTab === 'installments' && (
                <InstallmentsPage
                  lang={lang}
                  company={company}
                  edition={license.edition}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}
              {activeTab === 'finance' && (
                <FinancePage
                  lang={lang}
                  edition={license.edition}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsPage
                  lang={lang}
                  company={company}
                  license={license}
                  onCompanyUpdated={setCompany}
                  onLicenseUpdated={setLicense}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
