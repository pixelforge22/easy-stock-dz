import { AppEdition, calculateMarginPercent, formatDzd, hasEditionFeature, TvaRate } from '@sahl/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Barcode,
  Boxes,
  Check,
  ClipboardCheck,
  Download,
  Layers,
  Lock,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AppLang, getTranslations } from '../lib/i18n.js';
import { sahlClient } from '../lib/transport.js';

type StockFilter = 'ALL' | 'LOW_STOCK' | 'SERIAL' | 'EXPIRY';

export function InventoryPage({
  lang,
  edition,
  onOpenSettings,
}: {
  lang: AppLang;
  edition: AppEdition;
  onOpenSettings?: () => void;
}) {
  const allowSerial = hasEditionFeature(edition, 'serial_imei');
  const allowExpiry = hasEditionFeature(edition, 'expiry_lots');
  const t = getTranslations(lang);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [serials, setSerials] = useState<Array<Record<string, unknown>>>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockFilter>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [auditMode, setAuditMode] = useState(false);
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>({});
  const [selectedProduct, setSelectedProduct] = useState<Record<string, unknown> | null>(null);
  const [quickAdjustQty, setQuickAdjustQty] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState('');

  const [form, setForm] = useState({
    sku: '',
    barcode: '',
    nameAr: '',
    nameFr: '',
    unitName: 'قطعة / pcs',
    wacCostDzd: 0,
    retailPriceDzd: 0,
    semiWholesalePriceDzd: 0,
    wholesalePriceDzd: 0,
    tvaRate: 19 as TvaRate,
    trackSerial: false,
    trackExpiry: false,
    minStock: 5,
    initialStockQty: 0,
  });

  const load = async (q = search) => {
    const [prods, sers] = await Promise.all([
      sahlClient.listProducts(q),
      sahlClient.listSerials(),
    ]);
    setProducts(prods);
    setSerials(sers);
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalValue = 0;
    let lowCount = 0;
    for (const p of products) {
      const qty = Number(p.total_stock ?? 0);
      const wac = Number(p.wac_cost_dzd ?? 0);
      const min = Number(p.min_stock ?? 5);
      totalUnits += qty;
      totalValue += qty * wac;
      if (qty <= min) lowCount++;
    }
    return {
      skuCount: products.length,
      totalUnits,
      totalValue,
      lowCount,
      inStockSerials: serials.filter((s) => s.status === 'IN_STOCK').length,
    };
  }, [products, serials]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (filter === 'LOW_STOCK') return Number(p.total_stock) <= Number(p.min_stock);
      if (filter === 'SERIAL') return Boolean(p.track_serial);
      if (filter === 'EXPIRY') return Boolean(p.track_expiry);
      return true;
    });
  }, [products, filter]);

  const handleCreate = async () => {
    if (!form.sku || (!form.nameAr && !form.nameFr)) return;
    await sahlClient.upsertProduct({
      ...form,
      nameAr: form.nameAr || form.nameFr,
      nameFr: form.nameFr || form.nameAr,
      semiWholesalePriceDzd: form.semiWholesalePriceDzd || form.retailPriceDzd,
      wholesalePriceDzd: form.wholesalePriceDzd || form.retailPriceDzd,
    });
    setShowAdd(false);
    setForm({
      sku: '',
      barcode: '',
      nameAr: '',
      nameFr: '',
      unitName: 'قطعة / pcs',
      wacCostDzd: 0,
      retailPriceDzd: 0,
      semiWholesalePriceDzd: 0,
      wholesalePriceDzd: 0,
      tvaRate: 19,
      trackSerial: false,
      trackExpiry: false,
      minStock: 5,
      initialStockQty: 0,
    });
    setStatusMsg(lang === 'ar' ? 'تمت إضافة الصنف للمخزن.' : 'Article added to inventory.');
    await load();
  };

  const handleExportExcel = () => {
    const rows = products.map((p) => ({
      SKU: p.sku,
      Barcode: p.barcode,
      Name_AR: p.name_ar,
      Name_FR: p.name_fr,
      Unit: p.unit_name,
      WAC_Cost_DZD: p.wac_cost_dzd,
      Retail_Price_DZD: p.retail_price_dzd,
      Wholesale_Price_DZD: p.wholesale_price_dzd,
      TVA_Rate: p.tva_rate,
      Stock_Qty: p.total_stock,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Easy_Inventory');
    XLSX.writeFile(wb, `easy-stock-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportExcel = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

    const mapped = rawRows.map((r, i) => ({
      sku: String(r.SKU ?? r.sku ?? `IMP-${Date.now()}-${i}`),
      barcode: r.Barcode ? String(r.Barcode) : undefined,
      nameAr: String(r.Name_AR ?? r.nameAr ?? r.Name ?? `Item ${i + 1}`),
      nameFr: String(r.Name_FR ?? r.nameFr ?? r.Name_AR ?? `Article ${i + 1}`),
      unitName: String(r.Unit ?? 'pcs'),
      wacCostDzd: Number(r.WAC_Cost_DZD ?? r.Cost ?? 0),
      retailPriceDzd: Number(r.Retail_Price_DZD ?? r.Price ?? 0),
      wholesalePriceDzd: Number(r.Wholesale_Price_DZD ?? r.Retail_Price_DZD ?? 0),
      tvaRate: Number(r.TVA_Rate ?? 19),
      initialStockQty: Number(r.Stock_Qty ?? r.Qty ?? 0),
    }));

    const res = await sahlClient.importProducts(mapped);
    setStatusMsg(`${res.imported} SKUs imported from Excel`);
    await load();
  };

  const handleSaveAudit = async () => {
    const items = Object.entries(auditCounts).map(([productId, countedQty]) => ({
      productId,
      countedQty,
    }));
    if (items.length === 0) {
      setAuditMode(false);
      return;
    }
    const res = await sahlClient.applyStockAudit(items);
    setStatusMsg(`Stocktaking applied: ${res.adjustments.length} adjustments`);
    setAuditMode(false);
    setAuditCounts({});
    await load();
  };

  const handleQuickAdjust = async () => {
    if (!selectedProduct) return;
    const pid = String(selectedProduct.id);
    await sahlClient.applyStockAudit([
      { productId: pid, countedQty: quickAdjustQty, note: 'Quick Drawer Stock Adjust' },
    ]);
    setStatusMsg(lang === 'ar' ? 'تم تعديل الكمية.' : 'Stock quantity updated.');
    setSelectedProduct(null);
    await load();
  };

  const productLabel = (p: Record<string, unknown>) =>
    lang === 'ar' ? String(p.name_ar) : String(p.name_fr);

  const filterTabs: Array<{ id: StockFilter; label: string; count?: number }> = [
    { id: 'ALL', label: lang === 'ar' ? 'الكل' : lang === 'fr' ? 'Tous' : 'All SKUs', count: products.length },
    { id: 'LOW_STOCK', label: lang === 'ar' ? 'نقص المخزون' : lang === 'fr' ? 'Stock bas' : 'Low Stock', count: stats.lowCount },
    { id: 'SERIAL', label: 'IMEI / Serial' },
    { id: 'EXPIRY', label: lang === 'ar' ? 'صلاحية (Lot)' : 'Lot / Expiry' },
  ];

  return (
    <div className="space-y-5">
      {/* Stock Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'إجمالي الأصناف' : lang === 'fr' ? 'Total Articles' : 'Total SKUs'}</span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
            {stats.skuCount}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'إجمالي الوحدات' : lang === 'fr' ? 'Unités en stock' : 'Units in Stock'}</span>
            <Boxes className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
            {stats.totalUnits}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>{lang === 'ar' ? 'قيمة المخزون (WAC)' : lang === 'fr' ? 'Valeur CUMP' : 'Stock Value (WAC)'}</span>
            <SlidersHorizontal className="h-4 w-4 text-orange-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-orange-700" dir="ltr">
            {formatDzd(stats.totalValue)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'أصناف تحت الحد الأدنى' : lang === 'fr' ? 'Alertes Stock' : 'Low Stock Alerts'}</span>
            <AlertTriangle className={`h-4 w-4 ${stats.lowCount > 0 ? 'text-amber-500' : 'text-slate-400'}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-2xl font-extrabold tabular-nums ${stats.lowCount > 0 ? 'text-amber-600' : 'text-slate-950'}`}>
              {stats.lowCount}
            </span>
            <span className="text-[11px] text-slate-400">• {stats.inStockSerials} IMEI</span>
          </div>
        </div>
      </div>

      {/* Toolbar: Search, Filter Pills & Actions */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                load(e.target.value);
              }}
              placeholder={t.common.search}
              className="w-full rounded-xl border border-amber-200 bg-amber-50/30 py-2 pe-3 ps-9 text-sm outline-hidden transition focus:border-orange-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-amber-50">
              <Upload className="h-3.5 w-3.5 text-orange-600" />
              {t.common.importExcel}
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-amber-50"
            >
              <Download className="h-3.5 w-3.5 text-amber-600" />
              {t.common.exportExcel}
            </button>
            <button
              type="button"
              onClick={() => (auditMode ? handleSaveAudit() : setAuditMode(true))}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                auditMode
                  ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                  : 'border border-amber-200 bg-amber-50/70 text-orange-900 hover:bg-amber-100'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              {auditMode
                ? lang === 'ar'
                  ? 'اعتماد الجرد'
                  : 'Apply Stocktake'
                : lang === 'ar'
                  ? 'جرد المخزن'
                  : 'Stocktake'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(!showAdd)}
              className="flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-700"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'صنف جديد' : lang === 'fr' ? 'Nouvel Article' : 'New SKU'}
            </button>
          </div>
        </div>

        {/* Animated Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-100 pt-3">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            const locked =
              (tab.id === 'SERIAL' && !allowSerial) ||
              (tab.id === 'EXPIRY' && !allowExpiry);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => (locked ? onOpenSettings?.() : setFilter(tab.id))}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  locked
                    ? 'text-stone-400 hover:text-orange-700'
                    : active
                      ? 'text-orange-950'
                      : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                {active && !locked && (
                  <motion.span
                    layoutId="stock-filter-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-amber-100"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {locked && <Lock className="h-3 w-3 text-amber-600" />}
                  {tab.label}
                  {tab.count !== undefined && (
                    <span className="rounded-full bg-white px-1.5 py-0.2 text-[10px] font-bold tabular-nums text-slate-600 shadow-2xs">
                      {tab.count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-orange-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-4 w-4 text-orange-600" /> {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg('')} className="text-orange-700">
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}

      {/* New SKU Panel */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3">
              <input
                placeholder="SKU (e.g. PHN-01)"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                placeholder="Barcode"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                placeholder="الاسم بالعربية"
                value={form.nameAr}
                onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                placeholder="Name (FR / EN)"
                value={form.nameFr}
                onChange={(e) => setForm({ ...form, nameFr: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                type="number"
                placeholder="WAC Cost (DZD)"
                value={form.wacCostDzd || ''}
                onChange={(e) => setForm({ ...form, wacCostDzd: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                type="number"
                placeholder="Retail Price (DZD)"
                value={form.retailPriceDzd || ''}
                onChange={(e) => setForm({ ...form, retailPriceDzd: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                type="number"
                placeholder="Wholesale Price (DZD)"
                value={form.wholesalePriceDzd || ''}
                onChange={(e) => setForm({ ...form, wholesalePriceDzd: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <input
                type="number"
                placeholder="Initial Stock Qty"
                value={form.initialStockQty || ''}
                onChange={(e) => setForm({ ...form, initialStockQty: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-orange-500"
              />
              <select
                value={form.tvaRate}
                onChange={(e) => setForm({ ...form, tvaRate: Number(e.target.value) as TvaRate })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value={19}>TVA 19%</option>
                <option value={9}>TVA 9%</option>
                <option value={0}>TVA 0%</option>
              </select>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.trackSerial}
                  onChange={(e) => setForm({ ...form, trackSerial: e.target.checked })}
                />
                Track Serial / IMEI
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.trackExpiry}
                  onChange={(e) => setForm({ ...form, trackExpiry: e.target.checked })}
                />
                Track Expiry / Lot
              </label>
              <button
                type="button"
                onClick={handleCreate}
                className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white hover:bg-orange-700"
              >
                {t.common.save}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Inventory Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
              <tr>
                <th className="p-3.5 text-start">SKU / Barcode</th>
                <th className="p-3.5 text-start">{lang === 'ar' ? 'الصنف' : 'Item'}</th>
                <th className="p-3.5 text-end">WAC (CUMP)</th>
                <th className="p-3.5 text-end">{t.pos.retail}</th>
                <th className="p-3.5 text-end">{lang === 'ar' ? 'الهامش' : 'Margin'}</th>
                <th className="p-3.5 text-center">TVA</th>
                <th className="p-3.5 text-center">{lang === 'ar' ? 'المخزون' : 'Stock'}</th>
                {auditMode && (
                  <th className="p-3.5 text-center">{lang === 'ar' ? 'الجرد الفعلي' : 'Counted'}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => {
                const qty = Number(p.total_stock ?? 0);
                const min = Number(p.min_stock ?? 5);
                const margin = calculateMarginPercent(
                  Number(p.retail_price_dzd),
                  Number(p.wac_cost_dzd),
                );

                return (
                  <tr
                    key={String(p.id)}
                    onClick={() => {
                      if (!auditMode) {
                        setSelectedProduct(p);
                        setQuickAdjustQty(qty);
                      }
                    }}
                    className={`transition ${auditMode ? '' : 'cursor-pointer hover:bg-slate-50/90'}`}
                  >
                    <td className="p-3.5 font-mono text-xs">
                      <div className="font-bold text-slate-900">{String(p.sku)}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                        <Barcode className="h-3 w-3" /> {String(p.barcode ?? '-')}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900">{productLabel(p)}</div>
                      <div className="mt-0.5 flex gap-1.5 text-[10px] font-semibold">
                        {Boolean(p.track_serial) && (
                          <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-sky-700">
                            IMEI/SN
                          </span>
                        )}
                        {Boolean(p.track_expiry) && (
                          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-700">
                            Lot/Exp
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 text-end text-xs tabular-nums text-slate-600" dir="ltr">
                      {formatDzd(Number(p.wac_cost_dzd))}
                    </td>
                    <td className="p-3.5 text-end font-bold tabular-nums text-slate-900" dir="ltr">
                      {formatDzd(Number(p.retail_price_dzd))}
                    </td>
                    <td className="p-3.5 text-end text-xs font-semibold tabular-nums text-orange-700" dir="ltr">
                      {margin}%
                    </td>
                    <td className="p-3.5 text-center text-xs tabular-nums text-slate-500">
                      {String(p.tva_rate)}%
                    </td>
                    <td className="p-3.5 text-center">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                          qty <= min
                            ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                            : 'bg-amber-100 text-orange-800 ring-1 ring-amber-300'
                        }`}
                      >
                        {qty}
                      </span>
                    </td>
                    {auditMode && (
                      <td className="p-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="number"
                          defaultValue={qty}
                          onChange={(e) =>
                            setAuditCounts({
                              ...auditCounts,
                              [String(p.id)]: Number(e.target.value),
                            })
                          }
                          className="w-20 rounded-lg border border-amber-300 bg-amber-50/40 px-2 py-1 text-center text-xs font-bold tabular-nums"
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Slide-Over Inspector Drawer */}
      <AnimatePresence>
        {selectedProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedProduct(null)}
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
          >
            <motion.div
              initial={{ x: lang === 'ar' ? -380 : 380 }}
              animate={{ x: 0 }}
              exit={{ x: lang === 'ar' ? -380 : 380 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col justify-between border-s border-slate-200 bg-white p-6 shadow-2xl"
            >
              <div className="space-y-5 overflow-y-auto">
                <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                  <div>
                    <span className="font-mono text-xs font-bold text-orange-700">
                      {String(selectedProduct.sku)}
                    </span>
                    <h3 className="mt-1 text-lg font-extrabold text-stone-950">
                      {productLabel(selectedProduct)}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Price Tiers */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <div className="text-slate-500">WAC (CUMP)</div>
                    <div className="mt-1 text-sm font-bold tabular-nums" dir="ltr">
                      {formatDzd(Number(selectedProduct.wac_cost_dzd))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                    <div className="text-stone-500">{t.pos.retail}</div>
                    <div className="mt-1 text-sm font-bold tabular-nums text-orange-700" dir="ltr">
                      {formatDzd(Number(selectedProduct.retail_price_dzd))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <div className="text-slate-500">{t.pos.semiWholesale}</div>
                    <div className="mt-1 text-sm font-bold tabular-nums" dir="ltr">
                      {formatDzd(Number(selectedProduct.semi_wholesale_price_dzd))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <div className="text-slate-500">{t.pos.wholesale}</div>
                    <div className="mt-1 text-sm font-bold tabular-nums" dir="ltr">
                      {formatDzd(Number(selectedProduct.wholesale_price_dzd))}
                    </div>
                  </div>
                </div>

                {/* Quick Stock Adjust */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="text-xs font-bold text-slate-800">
                    {lang === 'ar' ? 'تعديل سريع للمخزون' : 'Quick Stock Adjustment'}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="number"
                      value={quickAdjustQty}
                      onChange={(e) => setQuickAdjustQty(Number(e.target.value))}
                      className="w-28 rounded-xl border border-slate-200 px-3 py-2 text-center text-sm font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAdjust}
                      className="flex-1 rounded-xl bg-orange-600 py-2 text-xs font-bold text-white hover:bg-orange-700"
                    >
                      {t.common.save}
                    </button>
                  </div>
                </div>

                {/* Serials for this item */}
                {Boolean(selectedProduct.track_serial) && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800">IMEI / Serial Numbers</div>
                    <div className="flex flex-wrap gap-1.5">
                      {serials
                        .filter((s) => s.product_id === selectedProduct.id)
                        .map((s) => (
                          <span
                            key={String(s.id)}
                            className={`rounded-md border px-2 py-1 font-mono text-[11px] ${
                              s.status === 'IN_STOCK'
                                ? 'border-amber-200 bg-amber-50 text-orange-800'
                                : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                            }`}
                          >
                            {String(s.serial_number)}
                          </span>
                        ))}
                    </div>
                  </div>
                )}

                {/* Printable Barcode Label Preview */}
                {Boolean(selectedProduct.barcode) && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                    <div className="text-[11px] font-bold text-slate-800">
                      {productLabel(selectedProduct)}
                    </div>
                    <div className="mt-1 font-mono text-xs tracking-widest text-slate-600">
                      |||| || |||| ||| ||||
                    </div>
                    <div className="font-mono text-[11px] font-semibold text-slate-700">
                      {String(selectedProduct.barcode)}
                    </div>
                    <div className="mt-1 text-xs font-extrabold tabular-nums text-slate-950" dir="ltr">
                      {formatDzd(Number(selectedProduct.retail_price_dzd))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
