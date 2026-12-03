import { formatDzd } from '@sahl/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Barcode,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  Laptop,
  Layers,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { AgencyFooter, PIXEL_FORGE_INFO } from '../components/AgencyFooter.js';
import { EasyLogo } from '../components/EasyLogo.js';
import { AppLang } from '../lib/i18n.js';

type BillingCycle = 'monthly' | 'annual' | 'lifetime';

interface VersionPlan {
  id: string;
  name: Record<AppLang, string>;
  tagline: Record<AppLang, string>;
  badge?: Record<AppLang, string>;
  pricesDzd: Record<BillingCycle, number>;
  features: Record<AppLang, string[]>;
  highlighted?: boolean;
}

const PLANS: VersionPlan[] = [
  {
    id: 'easy-web-starter',
    name: {
      en: 'Easy Web Starter',
      fr: 'Easy Web Starter',
      ar: 'إيزي ويب — البداية',
    },
    tagline: {
      en: 'Ideal for a single shop or kiosk running in any browser.',
      fr: 'Idéal pour une boutique ou un point de vente sur navigateur.',
      ar: 'مثالي لمحل واحد أو نقطة بيع تعمل مباشرة عبر المتصفح.',
    },
    pricesDzd: {
      monthly: 2900,
      annual: 2300,
      lifetime: 29000,
    },
    features: {
      en: [
        '1 Warehouse & Unlimited SKUs',
        'Fast POS + Barcode Scanner Support',
        'Algerian Invoicing (RC, NIF, NIS, AI, TVA/IFU)',
        'Excel (.xlsx) Bulk Import & Export',
      ],
      fr: [
        '1 Dépôt & Articles illimités',
        'Caisse POS rapide + lecteur code-barres',
        'Facturation DZ (RC, NIF, NIS, AI, TVA/IFU)',
        'Import / Export Excel (.xlsx)',
      ],
      ar: [
        'مخزن واحد وأصناف غير محدودة',
        'نقطة بيع سريعة مع دعم قارئ الباركود',
        'فوترة جزائرية (RC, NIF, NIS, AI, TVA/IFU)',
        'استيراد وتصدير Excel دفعة واحدة',
      ],
    },
  },
  {
    id: 'easy-pro-hybrid',
    name: {
      en: 'Easy Pro (PC + Web)',
      fr: 'Easy Pro (PC + Web)',
      ar: 'إيزي برو (سطح المكتب + الويب)',
    },
    tagline: {
      en: 'Offline Windows Desktop SQL speed synced with your Web workspace.',
      fr: 'Vitesse locale SQL hors-ligne sur PC Windows synchronisée au Web.',
      ar: 'سرعة قواعد البيانات المحلية أوفلاين على ويندوز مع مزامنة الويب.',
    },
    badge: {
      en: 'Most Popular',
      fr: 'Recommandé',
      ar: 'الأكثر طلباً',
    },
    highlighted: true,
    pricesDzd: {
      monthly: 5900,
      annual: 4700,
      lifetime: 49000,
    },
    features: {
      en: [
        'Windows Desktop (.exe) + Web Cloud Sync',
        'Weighted-Average Cost (WAC) Live Profit',
        'Serial / IMEI & Expiry Lot Tracking',
        'Installment Plans + WhatsApp Reminders',
        'Built-in Visual A4 & 80mm Receipt Designer',
      ],
      fr: [
        'Application PC Windows (.exe) + Sync Web',
        'Coût Moyen Pondéré (CUMP) & marge réelle',
        'Suivi Numéros de Série / IMEI & Péremption',
        'Gestion des échéanciers + rappels WhatsApp',
        'Concepteur visuel A4 & Ticket 80mm intégré',
      ],
      ar: [
        'نسخة ويندوز أوفلاين (.exe) + مزامنة الويب',
        'حساب التكلفة المتوسطة (WAC) والأرباح بدقة',
        'تتبع السيريال / IMEI وتواريخ الصلاحية',
        'نظام الأقساط مع تنبيهات واتساب',
        'مصمم فواتير A4 و 80mm مدمج بدون Excel',
      ],
    },
  },
  {
    id: 'easy-enterprise',
    name: {
      en: 'Easy Multi-Branch',
      fr: 'Easy Multi-Dépôts',
      ar: 'إيزي للشركات والفروع',
    },
    tagline: {
      en: 'For wholesalers, distributors, and multi-store retail chains.',
      fr: 'Pour grossistes, distributeurs et réseaux multi-boutiques.',
      ar: 'لتجار الجملة والموزعين وسلاسل المحلات متعددة الفروع.',
    },
    pricesDzd: {
      monthly: 12900,
      annual: 10300,
      lifetime: 98000,
    },
    features: {
      en: [
        'Unlimited Branches, Warehouses & Cashboxes',
        'Inter-Warehouse Stock Transfers & Audits',
        'Multi-Tier Pricing (Retail / Semi / Wholesale)',
        'Immutable Audit Logs & Custom RBAC Roles',
        'Dedicated Onboarding & Priority Support',
      ],
      fr: [
        'Succursales, dépôts et caisses illimités',
        'Transferts inter-dépôts & inventaires',
        'Tarifs multi-niveaux (Détail / Demi / Gros)',
        'Journal d’audit immuable & rôles avancés',
        'Accompagnement dédié & support prioritaire',
      ],
      ar: [
        'فروع ومخازن وصناديق غير محدودة',
        'التحويل بين المخازن وجرد المخزون الفعلي',
        'تسعير متعدد (تجزئة / نصف جملة / جملة)',
        'سجل تدقيق غير قابل للتعديل وصلاحيات متقدمة',
        'تدريب مخصص ودعم فني ذو أولوية',
      ],
    },
  },
];

const COPY = {
  en: {
    navFeatures: 'Stock Engine',
    navPricing: 'Versions & Pricing',
    navCta: 'Buy a Version',
    heroPill: 'PC Desktop + Web • Built for Algeria (DZD)',
    heroTitle: 'Inventory & POS that runs at the speed of your counter.',
    heroSub:
      'Easy replaces cluttered legacy spreadsheets and Windows-only tools with one minimal workspace—combining offline SQL speed, real WAC margins, IMEI tracking, and compliant Algerian invoicing.',
    ctaPrimary: 'Buy a Version',
    ctaSecondary: 'Chat on WhatsApp',
    featuresTitle: 'Engineered for high-precision stock control',
    featuresSub: 'Every movement, serial, and dinar accounted for in one calm interface.',
    pricingTitle: 'Choose your Easy version',
    pricingSub: 'Order your Windows PC offline license or Cloud Web subscription in DZD.',
    cycles: {
      monthly: 'Monthly',
      annual: 'Annual (-20%)',
      lifetime: 'Lifetime PC License',
    },
    buyBtn: 'Order Version',
    perMonth: '/ month',
    oneTime: 'one-time license',
    checkoutTitle: 'Complete Your Easy Version Order',
    checkoutSub: 'Reserve your license key or cloud workspace and receive instant activation via WhatsApp.',
    orderSuccessTitle: 'License Order Confirmed',
    orderSuccessSub: 'Send your reference to PixelForge on WhatsApp to receive your installer & license key.',
    whatsappSendBtn: 'Send Order on WhatsApp',
  },
  fr: {
    navFeatures: 'Gestion Stock',
    navPricing: 'Versions & Tarifs',
    navCta: 'Acheter une Version',
    heroPill: 'PC Bureau + Web • Conçu pour l’Algérie (DA)',
    heroTitle: 'La gestion de stock et caisse à la vitesse de votre comptoir.',
    heroSub:
      'Easy remplace les logiciels complexes par une interface épurée — combinant rapidité SQL hors-ligne, calcul CUMP réel, suivi IMEI et facturation algérienne conforme.',
    ctaPrimary: 'Acheter une Version',
    ctaSecondary: 'Contacter sur WhatsApp',
    featuresTitle: 'Conçu pour un contrôle de stock sans faille',
    featuresSub: 'Chaque mouvement, numéro de série et dinar maîtrisé dans une interface claire.',
    pricingTitle: 'Choisissez votre version Easy',
    pricingSub: 'Commandez votre licence PC Windows hors-ligne ou votre espace Cloud en DA.',
    cycles: {
      monthly: 'Mensuel',
      annual: 'Annuel (-20%)',
      lifetime: 'Licence PC À Vie',
    },
    buyBtn: 'Commander',
    perMonth: '/ mois',
    oneTime: 'paiement unique',
    checkoutTitle: 'Finaliser votre commande Easy',
    checkoutSub: 'Réservez votre licence PC ou espace Cloud et recevez votre activation sur WhatsApp.',
    orderSuccessTitle: 'Commande enregistrée',
    orderSuccessSub: 'Envoyez votre référence à PixelForge sur WhatsApp pour recevoir votre installateur.',
    whatsappSendBtn: 'Envoyer sur WhatsApp',
  },
  ar: {
    navFeatures: 'محرك المخزون',
    navPricing: 'النسخ والأسعار',
    navCta: 'شراء نسخة الآن',
    heroPill: 'سطح المكتب PC + ويب سحابي • مخصص للجزائر (د.ج)',
    heroTitle: 'إدارة المخزون ونقاط البيع بأبسط واجهة وأعلى سرعة.',
    heroSub:
      'تجمع منصة Easy بين سرعة قواعد البيانات المحلية أوفلاين على الكمبيوتر ومرونة الويب السحابي—مع حساب التكلفة المتوسطة، تتبع السيريال، والفوترة الجزائرية القانونية.',
    ctaPrimary: 'شراء نسخة الآن',
    ctaSecondary: 'تواصل عبر واتساب',
    featuresTitle: 'مصمم لرقابة دقيقة على مخزونك وحساباتك',
    featuresSub: 'كل حركة مخزن، رقم تسلسلي، ودينار محسوب بدقة في واجهة هادئة وعملية.',
    pricingTitle: 'اختر نسخة Easy المناسبة لنشاطك',
    pricingSub: 'اطلب ترخيص ويندوز أوفلاين أو اشتراك الويب السحابي بالدينار الجزائري.',
    cycles: {
      monthly: 'اشتراك شهري',
      annual: 'اشتراك سنوي (وفر 20%)',
      lifetime: 'ترخيص PC مدى الحياة',
    },
    buyBtn: 'اطلب هذه النسخة',
    perMonth: '/ شهرياً',
    oneTime: 'دفعة واحدة مدى الحياة',
    checkoutTitle: 'إتمام طلب نسخة Easy',
    checkoutSub: 'احجز مفتاح التفعيل أو حسابك السحابي واختر وسيلة الدفع المناسبة في الجزائر.',
    orderSuccessTitle: 'تم تسجيل طلب النسخة بنجاح',
    orderSuccessSub: 'أرسل رقم الطلب إلى PixelForge على واتساب لاستلام رابط التحميل ومفتاح التفعيل.',
    whatsappSendBtn: 'إرسال الطلب عبر واتساب',
  },
} as const;

interface LandingPageProps {
  lang: AppLang;
  onChangeLang: (lang: AppLang) => void;
}

export function LandingPage({ lang, onChangeLang }: LandingPageProps) {
  const c = COPY[lang];
  const [cycle, setCycle] = useState<BillingCycle>('annual');
  const [selectedPlan, setSelectedPlan] = useState<VersionPlan | null>(null);
  const [orderForm, setOrderForm] = useState({
    companyName: '',
    phone: '',
    email: '',
    wilaya: 'Alger',
    paymentMethod: 'CIB_EDAHABIA',
  });
  const [orderRef, setOrderRef] = useState<string | null>(null);

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const randomCode = `EASY-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    setOrderRef(randomCode);
  };

  const capabilities = [
    {
      icon: Layers,
      title: lang === 'ar' ? 'إدارة مخزون ذكية (WAC)' : lang === 'fr' ? 'Stock & CUMP Temps Réel' : 'Live Stock & WAC Engine',
      desc:
        lang === 'ar'
          ? 'حساب تلقائي لمتوسط التكلفة مع كل فاتورة شراء لمعرفة هامش الربح الحقيقي.'
          : lang === 'fr'
            ? 'Recalcul automatique du coût moyen pondéré à chaque réception fournisseur.'
            : 'Automatic weighted-average cost recalculation on every supplier receipt.',
    },
    {
      icon: Barcode,
      title: lang === 'ar' ? 'تتبع IMEI والصلاحية' : lang === 'fr' ? 'Suivi IMEI & Péremption' : 'IMEI, Serial & Batch Lots',
      desc:
        lang === 'ar'
          ? 'تتبع أرقام السيريال للهواتف والإلكترونيات وتنبيهات قرب انتهاء الصلاحية.'
          : lang === 'fr'
            ? 'Traçabilité complète des numéros de série et alertes de dates d’expiration.'
            : 'Full unit-level serial tracking and 60-day expiry warnings across warehouses.',
    },
    {
      icon: Laptop,
      title: lang === 'ar' ? 'كمبيوتر أوفلاين + ويب' : lang === 'fr' ? 'PC Hors-ligne + Web Sync' : 'Offline PC + Cloud Web',
      desc:
        lang === 'ar'
          ? 'تطبيق ويندوز يعمل بدون إنترنت بسرعة SQL المحلية ويتزامن مع الويب عند الاتصال.'
          : lang === 'fr'
            ? 'Fonctionne sans internet sur PC Windows et synchronise vers le cloud dès reconnexion.'
            : 'Zero-lag local SQLite on Windows Desktop with conflict-safe sync to Web.',
    },
    {
      icon: ShieldCheck,
      title: lang === 'ar' ? 'فوترة جزائرية مطابقة' : lang === 'fr' ? 'Conformité Fiscale DZ' : 'Algerian Legal Compliance',
      desc:
        lang === 'ar'
          ? 'دعم RC و NIF و NIS و AI، نظام حقيقي أو جزافي IFU، الطابع الجبائي، والتفقيط.'
          : lang === 'fr'
            ? 'RC, NIF, NIS, AI, bascule Réel/IFU, droit de timbre espèces et montant en lettres.'
            : 'RC/NIF/NIS/AI headers, Réel vs IFU regime switch, cash Timbre Fiscal & Tafqit.',
    },
    {
      icon: FileSpreadsheet,
      title: lang === 'ar' ? 'استيراد وتصميم الفواتير' : lang === 'fr' ? 'Excel & Designer Visuel' : 'Excel Bulk & Visual Designer',
      desc:
        lang === 'ar'
          ? 'استيراد آلاف الأصناف من Excel مع مصمم مرئي للفواتير A4 ووصلات 80mm.'
          : lang === 'fr'
            ? 'Import massif .xlsx et éditeur visuel intégré pour factures A4 et tickets 80mm.'
            : 'Import thousands of SKUs from .xlsx and customize A4 & 80mm layouts visually.',
    },
    {
      icon: TrendingUp,
      title: lang === 'ar' ? 'التقسيط وتنبيهات واتساب' : lang === 'fr' ? 'Échéancier & WhatsApp' : 'Installments & WhatsApp',
      desc:
        lang === 'ar'
          ? 'جدولة الأقساط، كشف المتأخرات، وإرسال تذكير جاهز للزبون بضغطة واحدة.'
          : lang === 'fr'
            ? 'Planification des paiements, suivi des retards et rappels WhatsApp en un clic.'
            : 'Automated payment schedules, overdue radar, and one-click WhatsApp reminders.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFCF5] text-stone-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-amber-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <EasyLogo size="md" />

          <nav className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex">
            <a href="#features" className="transition hover:text-orange-600">
              {c.navFeatures}
            </a>
            <a href="#pricing" className="transition hover:text-orange-600">
              {c.navPricing}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="flex rounded-lg border border-amber-200 bg-amber-50/70 p-0.5 text-xs font-semibold">
              {(['en', 'fr', 'ar'] as AppLang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onChangeLang(l)}
                  className={`rounded-md px-2 py-1 uppercase transition ${
                    lang === l ? 'bg-orange-600 text-white shadow-2xs' : 'text-stone-600 hover:text-orange-800'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            <a
              href="#pricing"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 shadow-xs transition hover:bg-amber-300 sm:text-sm"
            >
              {c.navCta}
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-6 lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-100/80 px-3 py-1 text-xs font-bold text-orange-800">
              <Sparkles className="h-3.5 w-3.5 text-orange-600" />
              <span>{c.heroPill}</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-stone-950 sm:text-5xl sm:leading-[1.12]">
              {c.heroTitle}
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-stone-600">
              {c.heroSub}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700"
              >
                {c.ctaPrimary}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </a>
              <a
                href={PIXEL_FORGE_INFO.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-100/70 px-5 py-3 text-sm font-bold text-orange-950 shadow-2xs transition hover:bg-amber-200/80"
              >
                <MessageCircle className="h-4 w-4 text-orange-600" />
                {c.ctaSecondary}
              </a>
            </div>
          </motion.div>

          {/* Clean Live Product Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-2xl border border-amber-200/90 bg-white shadow-xl shadow-orange-950/5">
              <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50/60 px-4 py-3">
                <EasyLogo size="sm" />
                <div className="flex items-center gap-2 text-[11px] font-bold text-orange-700">
                  <span className="h-2 w-2 rounded-full bg-orange-500" />
                  <span>{lang === 'ar' ? 'مزامنة نشطة' : 'Live Sync Active'}</span>
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3">
                    <div className="text-[11px] font-medium text-stone-500">
                      {lang === 'ar' ? 'قيمة المخزون' : 'Stock Value'}
                    </div>
                    <div className="mt-1 text-base font-extrabold tabular-nums text-stone-950" dir="ltr">
                      413 400 DA
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3">
                    <div className="text-[11px] font-medium text-stone-500">
                      {lang === 'ar' ? 'أصناف نشطة' : 'Active SKUs'}
                    </div>
                    <div className="mt-1 text-base font-extrabold tabular-nums text-stone-950">
                      1,248
                    </div>
                  </div>
                  <div className="rounded-xl border border-orange-200 bg-orange-50/80 p-3">
                    <div className="text-[11px] font-medium text-orange-800">
                      {lang === 'ar' ? 'نمو الهامش' : 'WAC Margin'}
                    </div>
                    <div className="mt-1 text-base font-extrabold tabular-nums text-orange-700" dir="ltr">
                      +24.8%
                    </div>
                  </div>
                </div>

                {/* Mini Stock Table Preview */}
                <div className="overflow-hidden rounded-xl border border-amber-200/80">
                  <div className="grid grid-cols-4 bg-amber-50/60 px-3 py-2 text-[11px] font-semibold text-stone-500">
                    <span className="col-span-2">SKU / Article</span>
                    <span className="text-end">WAC</span>
                    <span className="text-end">Stock</span>
                  </div>
                  {[
                    { name: 'Samsung Galaxy A55 5G', sku: 'PHN-A55 • IMEI', wac: '54 000 DA', qty: '6 pcs', ok: true },
                    { name: 'Chargeur Rapide 25W', sku: 'ACC-CHG-25', wac: '1 450 DA', qty: '42 pcs', ok: true },
                    { name: 'Huile d’Olive 1L', sku: 'LOT-2026-A', wac: '950 DA', qty: '4 btl', ok: false },
                  ].map((row) => (
                    <div
                      key={row.sku}
                      className="grid grid-cols-4 items-center border-t border-amber-100 px-3 py-2.5 text-xs"
                    >
                      <div className="col-span-2">
                        <div className="font-semibold text-stone-900">{row.name}</div>
                        <div className="font-mono text-[10px] text-stone-400">{row.sku}</div>
                      </div>
                      <div className="text-end font-medium tabular-nums text-stone-600" dir="ltr">
                        {row.wac}
                      </div>
                      <div className="text-end">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            row.ok
                              ? 'bg-amber-100 text-orange-800'
                              : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {row.qty}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="border-y border-amber-200/80 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-extrabold tracking-tight text-stone-950 sm:text-3xl">
              {c.featuresTitle}
            </h2>
            <p className="mt-2 text-sm text-stone-600">{c.featuresSub}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <motion.div
                  key={cap.title}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.04 }}
                  className="rounded-2xl border border-amber-200/70 bg-amber-50/30 p-5 transition hover:border-orange-300 hover:bg-white"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/70 text-orange-600 shadow-2xs">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-stone-950">{cap.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{cap.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing & Versions */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-stone-950 sm:text-3xl">
              {c.pricingTitle}
            </h2>
            <p className="mt-2 text-sm text-stone-600">{c.pricingSub}</p>
          </div>

          {/* Billing Cycle Toggle */}
          <div className="inline-flex rounded-xl border border-amber-200 bg-white p-1 shadow-2xs">
            {(['monthly', 'annual', 'lifetime'] as BillingCycle[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCycle(item)}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  cycle === item ? 'text-white' : 'text-stone-600 hover:text-orange-700'
                }`}
              >
                {cycle === item && (
                  <motion.span
                    layoutId="pricing-cycle-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-orange-600"
                  />
                )}
                <span className="relative z-10">{c.cycles[item]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => {
            const price = plan.pricesDzd[cycle];
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 transition ${
                  plan.highlighted
                    ? 'border-orange-500 bg-white shadow-lg shadow-orange-950/5 ring-1 ring-orange-500/20'
                    : 'border-amber-200/80 bg-white shadow-2xs'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-stone-950">{plan.name[lang]}</h3>
                    {plan.badge && (
                      <span className="rounded-full bg-amber-200/90 px-2.5 py-0.5 text-[11px] font-bold text-orange-900">
                        {plan.badge[lang]}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
                    {plan.tagline[lang]}
                  </p>

                  <div className="mt-5 flex items-baseline gap-1.5 border-b border-amber-100 pb-5">
                    <span className="text-3xl font-extrabold tabular-nums text-stone-950" dir="ltr">
                      {formatDzd(price, lang === 'ar' ? 'ar-DZ' : 'fr-DZ').replace(',00', '')}
                    </span>
                    <span className="text-xs font-medium text-stone-500">
                      {cycle === 'lifetime' ? c.oneTime : c.perMonth}
                    </span>
                  </div>

                  <ul className="mt-5 space-y-2.5 text-xs text-stone-700">
                    {plan.features[lang].map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOrderRef(null);
                    setSelectedPlan(plan);
                  }}
                  className={`mt-6 w-full rounded-xl py-2.5 text-sm font-bold transition ${
                    plan.highlighted
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                  }`}
                >
                  {c.buyBtn}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Agency & Brand Footer */}
      <AgencyFooter lang={lang} />

      {/* Version Checkout Modal */}
      <AnimatePresence>
        {selectedPlan && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-stone-950">
                    {orderRef ? c.orderSuccessTitle : c.checkoutTitle}
                  </h3>
                  <p className="mt-1 text-xs text-stone-500">
                    {orderRef ? c.orderSuccessSub : c.checkoutSub}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-amber-50 hover:text-stone-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {orderRef ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-center">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-orange-600" />
                    <div className="mt-2 font-mono text-base font-extrabold text-orange-950">
                      {orderRef}
                    </div>
                    <div className="mt-1 text-xs text-orange-800">
                      {selectedPlan.name[lang]} —{' '}
                      <strong dir="ltr">
                        {formatDzd(selectedPlan.pricesDzd[cycle])}
                      </strong>
                    </div>
                  </div>
                  <a
                    href={`${PIXEL_FORGE_INFO.whatsappUrl}?text=${encodeURIComponent(
                      `Hello PixelForge, I ordered ${selectedPlan.name.en} (${cycle}) - Ref: ${orderRef} | Business: ${orderForm.companyName} | Wilaya: ${orderForm.wilaya} | Payment: ${orderForm.paymentMethod}`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
                  >
                    <MessageCircle className="h-4 w-4 text-amber-300" />
                    {c.whatsappSendBtn}
                  </a>
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="mt-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-amber-50/70 px-3 py-2.5">
                    <span className="font-bold text-stone-900">{selectedPlan.name[lang]}</span>
                    <strong className="tabular-nums text-orange-700" dir="ltr">
                      {formatDzd(selectedPlan.pricesDzd[cycle])}
                    </strong>
                  </div>

                  <input
                    required
                    placeholder={lang === 'ar' ? 'اسم المحل أو المؤسسة' : 'Business / Store Name'}
                    value={orderForm.companyName}
                    onChange={(e) => setOrderForm({ ...orderForm, companyName: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm outline-hidden focus:border-orange-500"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder={lang === 'ar' ? 'رقم الهاتف' : 'Phone (05/06/07...)'}
                      value={orderForm.phone}
                      onChange={(e) => setOrderForm({ ...orderForm, phone: e.target.value })}
                      className="rounded-xl border border-stone-200 px-3 py-2.5 text-sm outline-hidden focus:border-orange-500"
                    />
                    <input
                      placeholder="Wilaya"
                      value={orderForm.wilaya}
                      onChange={(e) => setOrderForm({ ...orderForm, wilaya: e.target.value })}
                      className="rounded-xl border border-stone-200 px-3 py-2.5 text-sm outline-hidden focus:border-orange-500"
                    />
                  </div>
                  <input
                    type="email"
                    required
                    placeholder="Email"
                    value={orderForm.email}
                    onChange={(e) => setOrderForm({ ...orderForm, email: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm outline-hidden focus:border-orange-500"
                  />
                  <select
                    value={orderForm.paymentMethod}
                    onChange={(e) => setOrderForm({ ...orderForm, paymentMethod: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="CIB_EDAHABIA">CIB / Edahabia (Instant Activation)</option>
                    <option value="BARIDIMOB">BaridiMob / CCP</option>
                    <option value="BANK_TRANSFER">Virement Bancaire</option>
                    <option value="CASH">Paiement au bureau / نقداً</option>
                  </select>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-orange-600 py-3 text-sm font-bold text-white hover:bg-orange-700"
                  >
                    {c.buyBtn}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
