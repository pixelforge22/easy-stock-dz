import {
  AppEdition,
  CompanyProfile,
  EDITIONS,
  hasEditionFeature,
  InvoiceTemplate,
  LicenseState,
  TaxRegime,
  TemplateElement,
} from '@sahl/shared';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Eye,
  EyeOff,
  FolderOpen,
  HardDriveDownload,
  KeyRound,
  LayoutTemplate,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { UpgradeGate } from '../components/UpgradeGate.js';
import { AppLang } from '../lib/i18n.js';
import { isDesktopRuntime, sahlClient } from '../lib/transport.js';

export function SettingsPage({
  lang,
  company,
  license,
  onCompanyUpdated,
  onLicenseUpdated,
}: {
  lang: AppLang;
  company: CompanyProfile;
  license: LicenseState;
  onCompanyUpdated: (c: CompanyProfile) => void;
  onLicenseUpdated: (l: LicenseState) => void;
}) {
  const [form, setForm] = useState<CompanyProfile>(company);
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [activeTplIndex, setActiveTplIndex] = useState(0);
  const [savedMsg, setSavedMsg] = useState('');
  const [licenseInput, setLicenseInput] = useState(license.licenseKey);
  const [licenseError, setLicenseError] = useState('');
  const [dbInfo, setDbInfo] = useState<{
    engine: string;
    dbPath: string;
    backupDir: string;
    sizeBytes: number;
    backupCount: number;
    lastBackupFile: string | null;
  } | null>(null);
  const desktop = isDesktopRuntime();

  useEffect(() => {
    setForm(company);
    sahlClient.listTemplates().then(setTemplates);
    if (desktop) {
      sahlClient.getDesktopDbInfo().then(setDbInfo);
    }
  }, [company, desktop]);

  const handleBackupDb = async () => {
    const res = await sahlClient.backupDesktopDb();
    if (res) {
      setSavedMsg(`Database snapshot created: ${res.backupFile}`);
      sahlClient.getDesktopDbInfo().then(setDbInfo);
    }
  };

  const handleActivateKey = async () => {
    setLicenseError('');
    try {
      const updated = await sahlClient.activateLicense(licenseInput);
      onLicenseUpdated(updated);
      setLicenseInput(updated.licenseKey);
      setSavedMsg(`Activated ${updated.definition.nameEn}`);
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Invalid license key');
    }
  };

  const handleSwitchEdition = async (ed: AppEdition) => {
    setLicenseError('');
    const updated = await sahlClient.switchEdition(ed);
    onLicenseUpdated(updated);
    setLicenseInput(updated.licenseKey);
    setSavedMsg(`Switched active version to ${updated.definition.nameEn}`);
  };

  const handleSaveCompany = async () => {
    const updated = await sahlClient.updateCompany(form);
    onCompanyUpdated(updated);
    setSavedMsg(lang === 'ar' ? 'تم حفظ إعدادات المؤسسة والنظام الضريبي.' : 'Paramètres fiscaux enregistrés.');
  };

  const activeTemplate = templates[activeTplIndex];

  const updateElement = (elId: string, patch: Partial<TemplateElement>) => {
    if (!activeTemplate) return;
    const next = [...templates];
    next[activeTplIndex] = {
      ...activeTemplate,
      elements: activeTemplate.elements.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
    };
    setTemplates(next);
  };

  const moveElement = (index: number, delta: -1 | 1) => {
    if (!activeTemplate) return;
    const target = index + delta;
    if (target < 0 || target >= activeTemplate.elements.length) return;
    const copy = [...activeTemplate.elements];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    const next = [...templates];
    next[activeTplIndex] = { ...activeTemplate, elements: copy };
    setTemplates(next);
  };

  const handleSaveTemplate = async () => {
    if (!activeTemplate) return;
    await sahlClient.saveTemplate(activeTemplate);
    setSavedMsg(lang === 'ar' ? 'تم حفظ قالب الفاتورة بنجاح.' : 'Modèle de facture enregistré.');
  };

  return (
    <div className="space-y-6">
      {savedMsg && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-orange-900">
          {savedMsg}
        </div>
      )}

      {/* 3-Version License & Edition Manager */}
      <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-orange-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-950">
                {lang === 'ar'
                  ? 'إدارة النسخة والترخيص (3 إصدارات)'
                  : 'Version & License Activation (3 Editions)'}
              </h2>
              <p className="text-xs text-stone-500">
                Active: <strong className="text-orange-700">{license.definition.nameEn}</strong> • Max Warehouses: {license.definition.maxWarehouses} • Max Users: {license.definition.maxUsers}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-1">
            {(['STARTER', 'PRO', 'ENTERPRISE'] as AppEdition[]).map((ed) => (
              <button
                key={ed}
                type="button"
                onClick={() => handleSwitchEdition(ed)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  license.edition === ed
                    ? 'bg-orange-600 text-white shadow-2xs'
                    : 'text-stone-600 hover:text-orange-800'
                }`}
              >
                {EDITIONS[ed].nameEn}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            value={licenseInput}
            onChange={(e) => setLicenseInput(e.target.value)}
            placeholder="EASY-PRO-DZ01-XXXX"
            className="min-w-[240px] flex-1 rounded-xl border border-stone-200 px-3 py-2 font-mono text-xs outline-hidden focus:border-orange-500"
            dir="ltr"
          />
          <button
            type="button"
            onClick={handleActivateKey}
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-300"
          >
            {lang === 'ar' ? 'تفعيل المفتاح' : 'Activate Key'}
          </button>
        </div>
        {licenseError && <p className="mt-2 text-xs font-semibold text-rose-600">{licenseError}</p>}
      </div>

      {/* Built-in Desktop SQLite Database Status & Backup */}
      {desktop && dbInfo && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-stone-950">{dbInfo.engine}</h3>
                <p className="font-mono text-[11px] text-stone-600">{dbInfo.dbPath}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs font-bold text-stone-700">
                {(dbInfo.sizeBytes / 1024).toFixed(1)} KB • {dbInfo.backupCount} backups
              </span>
              <button
                type="button"
                onClick={handleBackupDb}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700"
              >
                <HardDriveDownload className="h-3.5 w-3.5" /> Backup Now
              </button>
              <button
                type="button"
                onClick={() => sahlClient.openDesktopDbFolder()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-stone-800 hover:bg-amber-50"
              >
                <FolderOpen className="h-3.5 w-3.5 text-orange-600" /> Open Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Algerian Company & Fiscal Profile */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {lang === 'ar'
                ? 'الهوية القانونية والنظام الجبائي الجزائري'
                : 'Identité Légale & Régime Fiscal Algérien'}
            </h2>
            <p className="text-xs text-slate-500">
              Law 04-02 / Decree 05-468 — RC, NIF, NIS, AI, Régime Réel (TVA 19%/9%) ou IFU
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveCompany}
            className="flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
          >
            <Save className="h-4 w-4" /> {lang === 'ar' ? 'حفظ الإعدادات' : 'Enregistrer'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Raison Sociale / اسم المؤسسة
            </label>
            <input
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Forme Juridique
            </label>
            <select
              value={form.legalForm}
              onChange={(e) => setForm({ ...form, legalForm: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="Personne Physique">Personne Physique</option>
              <option value="EURL">EURL</option>
              <option value="SARL">SARL</option>
              <option value="SPA">SPA</option>
              <option value="SNC">SNC</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              النظام الضريبي / Régime Fiscal
            </label>
            <select
              value={form.taxRegime}
              onChange={(e) => setForm({ ...form, taxRegime: e.target.value as TaxRegime })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
            >
              <option value="REEL">Régime Réel (TVA 19% / 9%)</option>
              <option value="IFU">IFU (Sans TVA — معفى من الرسم)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">RC (Registre de Commerce)</label>
            <input
              value={form.rc}
              onChange={(e) => setForm({ ...form, rc: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">NIF (15/20 chiffres)</label>
            <input
              value={form.nif}
              onChange={(e) => setForm({ ...form, nif: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">NIS</label>
            <input
              value={form.nis}
              onChange={(e) => setForm({ ...form, nis: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">AI (Article d’Imposition)</label>
            <input
              value={form.ai}
              onChange={(e) => setForm({ ...form, ai: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Wilaya / الولاية</label>
            <input
              value={form.wilaya}
              onChange={(e) => setForm({ ...form, wilaya: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Téléphone</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Built-in Visual Invoice Designer (Replacing MS Excel Dependency) */}
      {!hasEditionFeature(license.edition, 'visual_designer') ? (
        <UpgradeGate
          requiredEdition="PRO"
          featureName={
            lang === 'ar'
              ? 'مصمم الفواتير المدمج A4 & 80mm'
              : 'Built-in Visual A4 & 80mm Invoice Designer'
          }
          lang={lang}
        />
      ) : (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {lang === 'ar'
                  ? 'مصمم الفواتير المدمج (بديل تصميم Excel)'
                  : 'Concepteur Visuel de Factures & Tickets'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'ar'
                  ? 'رتّب عناصر الفاتورة واختر إظهارها وحجم خطها مباشرة.'
                  : 'Réorganisez, affichez ou masquez chaque bloc sans Microsoft Excel.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={activeTplIndex}
              onChange={(e) => setActiveTplIndex(Number(e.target.value))}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
            >
              {templates.map((tpl, idx) => (
                <option key={tpl.id} value={idx}>
                  {tpl.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSaveTemplate}
              className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-300"
            >
              {lang === 'ar' ? 'حفظ القالب' : 'Sauvegarder Modèle'}
            </button>
          </div>
        </div>

        {activeTemplate && (
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="space-y-2">
              {activeTemplate.elements.map((el, idx) => (
                <div
                  key={el.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{el.label}</div>
                    <div className="text-[11px] text-slate-500">
                      Font: {el.fontSize}px | Align: {el.align}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveElement(idx, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 hover:bg-slate-100"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveElement(idx, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 hover:bg-slate-100"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateElement(el.id, { visible: !el.visible })}
                      className={`rounded-lg p-1.5 ${
                        el.visible ? 'bg-amber-100 text-orange-700' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {el.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Live Wireframe Preview */}
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-5">
              <div className="mx-auto max-w-md space-y-2 rounded-xl bg-white p-4 shadow-sm">
                <div className="text-center text-[11px] font-bold uppercase text-slate-400">
                  {activeTemplate.format} Live Layout Preview
                </div>
                {activeTemplate.elements
                  .filter((e) => e.visible)
                  .map((el) => (
                    <div
                      key={el.id}
                      style={{ fontSize: `${Math.max(10, el.fontSize)}px`, textAlign: el.align }}
                      className="rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2 font-semibold text-orange-950"
                    >
                      {el.label}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
