import { AppEdition, EDITIONS } from '@sahl/shared';
import { Lock, MessageCircle, Sparkles } from 'lucide-react';
import { AppLang } from '../lib/i18n.js';
import { PIXEL_FORGE_INFO } from './AgencyFooter.js';

interface UpgradeGateProps {
  requiredEdition: Exclude<AppEdition, 'STARTER'>;
  featureName: string;
  lang: AppLang;
  onOpenSettings?: () => void;
}

export function UpgradeGate({
  requiredEdition,
  featureName,
  lang,
  onOpenSettings,
}: UpgradeGateProps) {
  const ed = EDITIONS[requiredEdition];
  const editionTitle =
    lang === 'ar' ? ed.nameAr : lang === 'fr' ? ed.nameFr : ed.nameEn;

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50/40 p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-orange-600 ring-1 ring-amber-300">
        <Lock className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-base font-extrabold text-stone-950">{featureName}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-stone-600">
        {lang === 'ar'
          ? `هذه الميزة متوفرة ابتداءً من نسخة ${editionTitle}. يمكنك الترقية أو إدخال مفتاح التفعيل من الإعدادات.`
          : lang === 'fr'
            ? `Cette fonctionnalité est incluse à partir de la version ${editionTitle}. Activez votre licence dans les paramètres.`
            : `This module is unlocked in ${editionTitle} and above. Enter an upgrade license key in Settings or contact PixelForge.`}
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            {lang === 'ar' ? 'إدارة الترخيص والنسخ' : 'Manage License'}
          </button>
        )}
        <a
          href={`${PIXEL_FORGE_INFO.whatsappUrl}?text=${encodeURIComponent(
            `Hello PixelForge, I want to upgrade to ${ed.nameEn} to unlock ${featureName}.`,
          )}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 hover:bg-amber-50"
        >
          <MessageCircle className="h-3.5 w-3.5 text-orange-600" />
          {lang === 'ar' ? 'ترقية عبر واتساب' : 'Upgrade via WhatsApp'}
        </a>
      </div>
    </div>
  );
}
