import { CompanyProfile, formatDzd } from '@sahl/shared';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CloudUpload,
  FileText,
  Printer,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { InvoicePrintModal } from '../components/InvoicePrintModal.js';
import { AppLang, getTranslations } from '../lib/i18n.js';
import { sahlClient } from '../lib/transport.js';

interface DashboardPageProps {
  lang: AppLang;
  company: CompanyProfile;
  onNavigate: (tab: string) => void;
}

export function DashboardPage({ lang, company, onNavigate }: DashboardPageProps) {
  const t = getTranslations(lang);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [sales, setSales] = useState<Array<Record<string, unknown>>>([]);
  const [alerts, setAlerts] = useState<{
    lowStock: Array<Record<string, unknown>>;
    expiringSoon: Array<Record<string, unknown>>;
  }>({ lowStock: [], expiringSoon: [] });
  const [selectedSale, setSelectedSale] = useState<Record<string, unknown> | null>(null);

  const loadData = async () => {
    const [sum, recent, al] = await Promise.all([
      sahlClient.getDashboard(),
      sahlClient.listSales(12),
      sahlClient.getStockAlerts(),
    ]);
    setSummary(sum);
    setSales(recent);
    setAlerts(al);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openPrint = async (id: string) => {
    const fullSale = await sahlClient.getSaleById(id);
    setSelectedSale(fullSale);
  };

  const kpis = [
    {
      label: t.dashboard.revenue,
      value: formatDzd(summary.totalRevenueDzd ?? 0, lang === 'ar' ? 'ar-DZ' : 'fr-DZ'),
      icon: TrendingUp,
      accent: 'bg-orange-50 text-orange-700 border-orange-200/80',
    },
    {
      label: t.dashboard.netProfit,
      value: formatDzd(summary.netProfitDzd ?? 0, lang === 'ar' ? 'ar-DZ' : 'fr-DZ'),
      icon: Banknote,
      accent: 'bg-amber-100/80 text-orange-800 border-amber-200',
    },
    {
      label: t.dashboard.cashbox,
      value: formatDzd(summary.cashboxBalanceDzd ?? 0, lang === 'ar' ? 'ar-DZ' : 'fr-DZ'),
      icon: Wallet,
      accent: 'bg-amber-50 text-amber-700 border-amber-200/80',
    },
    {
      label: t.dashboard.inventoryVal,
      value: formatDzd(summary.inventoryValueDzd ?? 0, lang === 'ar' ? 'ar-DZ' : 'fr-DZ'),
      icon: FileText,
      accent: 'bg-orange-50 text-orange-600 border-orange-200/80',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{kpi.label}</span>
                <span className={`rounded-xl border p-2 ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-extrabold tabular-nums text-slate-950" dir="ltr">
                {kpi.value}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Algerian Fiscal & Alert Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-sm font-bold text-slate-800">{t.dashboard.tvaNet}</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900" dir="ltr">
              {formatDzd(summary.netTvaPayableDzd ?? 0, lang === 'ar' ? 'ar-DZ' : 'fr-DZ')}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {company.taxRegime}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {t.dashboard.timbreTotal}:{' '}
            <strong dir="ltr">{formatDzd(summary.totalTimbreDzd ?? 0)}</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {t.dashboard.lowStockAlerts} ({alerts.lowStock.length})
          </div>
          <div className="mt-2 space-y-1 text-xs text-amber-800">
            {alerts.lowStock.slice(0, 3).map((item) => (
              <div key={String(item.id)} className="flex justify-between">
                <span>{lang === 'ar' ? String(item.name_ar) : String(item.name_fr)}</span>
                <span className="font-bold">
                  {String(item.quantity)} / min {String(item.min_stock)}
                </span>
              </div>
            ))}
            {alerts.lowStock.length === 0 && (
              <div className="text-orange-700">✓ {lang === 'ar' ? 'المخزون متوازن' : 'Stock optimal'}</div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <CalendarClock className="h-4 w-4 text-rose-500" />
              {t.dashboard.expiryAlerts} ({alerts.expiringSoon.length})
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="rounded-lg bg-orange-600 px-3 py-1 text-xs font-bold text-white hover:bg-orange-700"
            >
              {t.nav.pos}
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
            <CloudUpload className="h-4 w-4 text-amber-600" />
            <span>
              {t.dashboard.pendingSync}: <strong>{summary.pendingSyncCount ?? 0}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Recent Sales */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="font-bold text-slate-900">{t.dashboard.recentSales}</h3>
          <button
            type="button"
            onClick={loadData}
            className="text-xs font-semibold text-orange-700 hover:underline"
          >
            {t.common.refresh}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="p-3 text-start">N°</th>
                <th className="p-3 text-start">{t.pos.docType}</th>
                <th className="p-3 text-start">{t.pos.customer}</th>
                <th className="p-3 text-start">{t.pos.paymentMethod}</th>
                <th className="p-3 text-end">{t.pos.netPayable}</th>
                <th className="p-3 text-end">{t.pos.profitEstimate}</th>
                <th className="p-3 text-center">{t.common.print}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.map((s) => (
                <tr key={String(s.id)} className="hover:bg-slate-50/70">
                  <td className="p-3 font-mono text-xs font-bold">{String(s.doc_number)}</td>
                  <td className="p-3 text-xs">{String(s.doc_type)}</td>
                  <td className="p-3">{String(s.customer_name ?? 'Client Comptoir')}</td>
                  <td className="p-3 text-xs">{String(s.payment_method)}</td>
                  <td className="p-3 text-end font-bold" dir="ltr">
                    {formatDzd(Number(s.net_payable_dzd))}
                  </td>
                  <td className="p-3 text-end text-orange-700 font-semibold" dir="ltr">
                    {formatDzd(Number(s.estimated_profit_dzd))}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => openPrint(String(s.id))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    {lang === 'ar' ? 'لا توجد فواتير بعد — ابدأ من نقطة البيع!' : 'Aucune facture pour le moment.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSale && (
        <InvoicePrintModal
          sale={selectedSale}
          company={company}
          onClose={() => setSelectedSale(null)}
        />
      )}
    </div>
  );
}
