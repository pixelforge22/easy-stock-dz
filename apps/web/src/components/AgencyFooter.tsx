import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageCircle,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { AppLang } from '../lib/i18n.js';
import { EasyLogo } from './EasyLogo.js';

export const PIXEL_FORGE_INFO = {
  name: 'PixelForge',
  tagline: 'Forging Digital Solutions with Pixel Perfection',
  url: 'https://pixel-forge-dev.web.app/',
  whatsappDisplay: '+213 656417029',
  whatsappUrl: 'https://wa.me/213656417029',
  socials: [
    { label: 'Instagram', handle: '@pixelforge.devv', url: 'https://www.instagram.com/pixelforge.devv' },
    { label: 'Facebook', handle: 'pixelforgedev', url: 'https://www.facebook.com/people/pixelforgedev/61591340784090' },
    { label: 'GitHub', handle: 'pixelforge22', url: 'https://github.com/pixelforge22' },
    { label: 'LinkedIn', handle: 'Pixel Forge', url: 'https://www.linkedin.com/in/pixel-forge-b2837a41b' },
    { label: 'TikTok', handle: '@pixelforge', url: 'https://vt.tiktok.com/ZSqAxwBSX/' },
  ],
};

export function AgencyFooter({ lang }: { lang: AppLang }) {
  const [copied, setCopied] = useState(false);

  const copyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(PIXEL_FORGE_INFO.whatsappDisplay);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const copy = {
    en: {
      productDesc:
        'Minimalist inventory, POS, and Algerian legal invoicing software engineered for offline PC speed and cloud sync.',
      navTitle: 'Product',
      features: 'Stock Engine',
      pricing: 'Versions & Pricing',
      agencyTitle: 'Developed by PixelForge',
      agencyRole: 'Custom Software, Web & Desktop Engineering Agency',
      contactBtn: 'Chat on WhatsApp',
      visitSite: 'Visit Agency Portfolio',
      socialTitle: 'Connect with PixelForge',
      rights: 'Engineered & developed by PixelForge. All rights reserved.',
    },
    fr: {
      productDesc:
        'Logiciel minimaliste de gestion de stock, caisse POS et facturation algérienne pour PC hors-ligne et Cloud.',
      navTitle: 'Produit',
      features: 'Gestion Stock',
      pricing: 'Versions & Tarifs',
      agencyTitle: 'Développé par PixelForge',
      agencyRole: 'Agence d’Ingénierie Logicielle, Web & Desktop',
      contactBtn: 'Discuter sur WhatsApp',
      visitSite: 'Voir le Portfolio',
      socialTitle: 'Réseaux PixelForge',
      rights: 'Conçu et développé par PixelForge. Tous droits réservés.',
    },
    ar: {
      productDesc:
        'برنامج عصري لإدارة المخزون ونقاط البيع والفوترة الجزائرية، يعمل على سطح المكتب أوفلاين وعبر الويب.',
      navTitle: 'المنتج',
      features: 'محرك المخزون',
      pricing: 'النسخ والأسعار',
      agencyTitle: 'تطوير وكالة PixelForge',
      agencyRole: 'وكالة هندسة البرمجيات وتطبيقات الويب وسطح المكتب',
      contactBtn: 'تواصل عبر واتساب',
      visitSite: 'زيارة موقع الوكالة',
      socialTitle: 'حسابات PixelForge',
      rights: 'تم التطوير والبرمجة بواسطة PixelForge. جميع الحقوق محفوظة.',
    },
  }[lang];

  return (
    <footer className="border-t border-amber-200/80 bg-white pt-12 pb-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 pb-10 md:grid-cols-12">
          {/* Column 1: Easy Brand */}
          <div className="space-y-3 md:col-span-4">
            <EasyLogo size="md" />
            <p className="max-w-xs text-xs leading-relaxed text-stone-600">{copy.productDesc}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-stone-600">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-orange-800">
                <ShieldCheck className="h-3 w-3 text-orange-600" /> Windows PC + Web
              </span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-orange-800">
                DZD (د.ج)
              </span>
            </div>
          </div>

          {/* Column 2: Product Quick Links */}
          <div className="space-y-3 md:col-span-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-900">
              {copy.navTitle}
            </h4>
            <ul className="space-y-2 text-xs font-medium text-stone-600">
              <li>
                <a href="#features" className="transition hover:text-orange-600">
                  {copy.features}
                </a>
              </li>
              <li>
                <a href="#pricing" className="transition hover:text-orange-600">
                  {copy.pricing}
                </a>
              </li>
              <li>
                <a
                  href={`${PIXEL_FORGE_INFO.whatsappUrl}?text=${encodeURIComponent('Hello PixelForge, I want to request a demo of Easy Stock & POS.')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-orange-600"
                >
                  WhatsApp Demo
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: PixelForge Software Dev Agency Card & Contacts */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/45 p-5 md:col-span-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <a
                href={PIXEL_FORGE_INFO.url}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center gap-3.5"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-white p-1.5 shadow-2xs transition group-hover:border-orange-400">
                  <img
                    src="./assets/pixelforge_logo.png"
                    alt="PixelForge Logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wide text-orange-700">
                    {copy.agencyTitle}
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-base font-extrabold text-stone-950 group-hover:text-orange-700">
                    <span>{PIXEL_FORGE_INFO.name}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-orange-600" />
                  </div>
                  <p className="text-[11px] text-stone-600">{copy.agencyRole}</p>
                </div>
              </a>

              <a
                href={PIXEL_FORGE_INFO.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 transition hover:border-orange-400 hover:text-orange-700"
              >
                <Globe className="h-3.5 w-3.5 text-orange-600" />
                {copy.visitSite}
              </a>
            </div>

            {/* Direct Contacts Row */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-amber-200/70 pt-4">
              <a
                href={PIXEL_FORGE_INFO.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-orange-700"
                dir="ltr"
              >
                <MessageCircle className="h-3.5 w-3.5 text-amber-300" />
                <span>{copy.contactBtn}: {PIXEL_FORGE_INFO.whatsappDisplay}</span>
              </a>

              <button
                type="button"
                onClick={copyWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-100/80 px-3 py-2 text-xs font-bold text-orange-950 transition hover:bg-amber-200"
                dir="ltr"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-orange-700" /> : <Copy className="h-3.5 w-3.5 text-orange-700" />}
                <span>{copied ? 'Copied!' : PIXEL_FORGE_INFO.whatsappDisplay}</span>
              </button>

              <a
                href={PIXEL_FORGE_INFO.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-orange-700"
                dir="ltr"
              >
                <Phone className="h-3.5 w-3.5 text-orange-600" />
                <span>Algeria (+213)</span>
              </a>
            </div>

            {/* Social Links Row */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="me-1 text-[11px] font-semibold text-stone-500">
                {copy.socialTitle}:
              </span>
              {PIXEL_FORGE_INFO.socials.map((soc) => (
                <a
                  key={soc.label}
                  href={soc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:border-orange-400 hover:bg-amber-50 hover:text-orange-700"
                >
                  {soc.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Copyright Line */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-100 pt-5 text-[11px] text-stone-500">
          <span>© {new Date().getFullYear()} Easy. {copy.rights}</span>
          <a
            href={PIXEL_FORGE_INFO.url}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-orange-700 hover:underline"
          >
            pixel-forge-dev.web.app
          </a>
        </div>
      </div>
    </footer>
  );
}
