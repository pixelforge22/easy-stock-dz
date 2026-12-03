import {
  AppEdition,
  calculateInvoiceTotals,
  CompanyProfile,
  DocumentType,
  formatDzd,
  hasEditionFeature,
  PaymentMethod,
  PriceTier,
  SalesLineInput,
  TvaRate,
} from '@sahl/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CreditCard,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { InvoicePrintModal } from '../components/InvoicePrintModal.js';
import { AppLang, getTranslations } from '../lib/i18n.js';
import { sahlClient } from '../lib/transport.js';

interface CartLine extends SalesLineInput {
  barcode?: string;
  trackSerial?: boolean;
}

export function PosPage({
  lang,
  company,
  edition,
  userId,
  onOpenSettings,
}: {
  lang: AppLang;
  company: CompanyProfile;
  edition: AppEdition;
  userId: string;
  onOpenSettings?: () => void;
}) {
  const allowMultiTier = hasEditionFeature(edition, 'multi_tier_pricing');
  const allowTables = hasEditionFeature(edition, 'restaurant_tables');
  const allowInstallments = hasEditionFeature(edition, 'installments');
  const t = getTranslations(lang);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [tables, setTables] = useState<Array<Record<string, unknown>>>([]);
  const [serialsByProd, setSerialsByProd] = useState<Record<string, string[]>>({});
  const [openShift, setOpenShift] = useState<Record<string, unknown> | null>(null);

  const [search, setSearch] = useState('');
  const [priceTier, setPriceTier] = useState<PriceTier>('RETAIL');
  const [docType, setDocType] = useState<DocumentType>('POS_TICKET');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [customerId, setCustomerId] = useState('cust-walkin');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [showTables, setShowTables] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [suspendedCarts, setSuspendedCarts] = useState<Array<{ label: string; lines: CartLine[] }>>([]);
  const [installmentDown, setInstallmentDown] = useState(0);
  const [installmentCount, setInstallmentCount] = useState(3);
  const [lastSale, setLastSale] = useState<Record<string, unknown> | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadPosData = async () => {
    const [prods, custs, tbls, sers, shift] = await Promise.all([
      sahlClient.listProducts(),
      sahlClient.listCustomers(),
      sahlClient.listTables(),
      sahlClient.listSerials(),
      sahlClient.getOpenShift(),
    ]);
    setProducts(prods);
    setCustomers(custs);
    setTables(tbls);
    setOpenShift(shift);

    const map: Record<string, string[]> = {};
    for (const s of sers) {
      if (s.status === 'IN_STOCK') {
        const pid = String(s.product_id);
        map[pid] = map[pid] ?? [];
        map[pid].push(String(s.serial_number));
      }
    }
    setSerialsByProd(map);
  };

  useEffect(() => {
    loadPosData();
  }, []);

  const getTierPrice = (p: Record<string, unknown>, tier: PriceTier) => {
    if (tier === 'WHOLESALE') return Number(p.wholesale_price_dzd);
    if (tier === 'SEMI_WHOLESALE') return Number(p.semi_wholesale_price_dzd);
    return Number(p.retail_price_dzd);
  };

  const addToCart = (p: Record<string, unknown>) => {
    const pid = String(p.id);
    const unitPrice = getTierPrice(p, priceTier);
    const trackSerial = Boolean(p.track_serial);
    const availableSerials = serialsByProd[pid] ?? [];

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === pid && !trackSerial);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      const nextSerial = trackSerial ? availableSerials.find((sn) => !prev.some((c) => c.serialNumbers?.includes(sn))) : undefined;
      return [
        ...prev,
        {
          productId: pid,
          productName: lang === 'ar' ? String(p.name_ar) : String(p.name_fr),
          sku: String(p.sku),
          unitName: String(p.unit_name),
          quantity: 1,
          unitPriceHtDzd: unitPrice,
          discountPercent: 0,
          tvaRate: Number(p.tva_rate) as TvaRate,
          wacCostDzd: Number(p.wac_cost_dzd),
          serialNumbers: nextSerial ? [nextSerial] : [],
          trackSerial,
        },
      ];
    });
  };

  const totals = useMemo(() => {
    return calculateInvoiceTotals({
      lines: cart,
      taxRegime: company.taxRegime,
      paymentMethod,
      documentType: docType,
      timbreBrackets: company.timbreBrackets,
    });
  }, [cart, company.taxRegime, company.timbreBrackets, paymentMethod, docType]);

  const holdCurrentCart = () => {
    if (cart.length === 0) return;
    setSuspendedCarts((prev) => [
      ...prev,
      { label: `#${prev.length + 1} (${cart.length})`, lines: cart },
    ]);
    setCart([]);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setErrorMsg('');
    try {
      const sale = await sahlClient.createSale({
        docType,
        customerId,
        shiftId: openShift ? String(openShift.id) : undefined,
        userId,
        paymentMethod,
        tableId: selectedTableId ?? undefined,
        lines: cart,
        installmentConfig:
          paymentMethod === 'INSTALLMENT'
            ? {
                downPaymentDzd: installmentDown,
                installmentCount,
                frequency: 'MONTHLY',
                startDateIso: new Date().toISOString().slice(0, 10),
              }
            : undefined,
      });
      setLastSale(sale);
      setCart([]);
      setSelectedTableId(null);
      await loadPosData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed');
    }
  };

  // Keyboard shortcuts for fast cashiers: F1 Hold, F2 Search focus, F8 Checkout
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        holdCurrentCart();
      } else if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F8') {
        e.preventDefault();
        handleCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.name_ar).toLowerCase().includes(q) ||
      String(p.name_fr).toLowerCase().includes(q) ||
      String(p.sku).toLowerCase().includes(q) ||
      String(p.barcode ?? '').toLowerCase().includes(q)
    );
  });

  const handleToggleShift = async () => {
    if (openShift) {
      const counted = Number(
        window.prompt(
          lang === 'ar' ? 'أدخل المبلغ الفعلي في الدرج (د.ج):' : 'Montant compté en caisse (DA):',
          String(openShift.opening_amount_dzd),
        ),
      );
      if (Number.isNaN(counted)) return;
      await sahlClient.closeShift(String(openShift.id), counted);
    } else {
      const opening = Number(
        window.prompt(
          lang === 'ar' ? 'رصيد بداية الوردية (د.ج):' : 'Fond de caisse ouverture (DA):',
          '5000',
        ),
      );
      if (Number.isNaN(opening)) return;
      await sahlClient.openShift(opening, userId);
    }
    await loadPosData();
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left/Main Catalog & Restaurant Tables */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              ref={searchInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredProducts.length === 1) {
                  addToCart(filteredProducts[0]);
                  setSearch('');
                }
              }}
              placeholder={t.pos.scanPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-3 ps-9 text-sm outline-hidden focus:border-orange-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['RETAIL', 'SEMI_WHOLESALE', 'WHOLESALE'] as PriceTier[]).map((tier) => {
              const tierLocked = tier !== 'RETAIL' && !allowMultiTier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => (tierLocked ? onOpenSettings?.() : setPriceTier(tier))}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
                    tierLocked
                      ? 'bg-slate-100 text-slate-400 hover:text-orange-700'
                      : priceTier === tier
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-amber-50'
                  }`}
                >
                  {tierLocked && <Lock className="h-3 w-3" />}
                  {tier === 'RETAIL'
                    ? t.pos.retail
                    : tier === 'SEMI_WHOLESALE'
                      ? t.pos.semiWholesale
                      : t.pos.wholesale}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => (allowTables ? setShowTables(!showTables) : onOpenSettings?.())}
              className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                !allowTables
                  ? 'bg-slate-100 text-slate-400 hover:text-orange-700'
                  : showTables
                    ? 'bg-amber-500 text-white'
                    : 'bg-amber-50 text-amber-800'
              }`}
            >
              {!allowTables ? <Lock className="h-3.5 w-3.5" /> : <UtensilsCrossed className="h-3.5 w-3.5" />}{' '}
              {t.pos.restaurantTables}
            </button>

            <button
              type="button"
              onClick={handleToggleShift}
              className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                openShift
                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
              }`}
            >
              {openShift ? <PauseCircle className="h-3.5 w-3.5" /> : <PlayCircle className="h-3.5 w-3.5" />}
              {openShift ? t.pos.closeShift : t.pos.openShift}
            </button>
          </div>
        </div>

        {showTables && (
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-amber-200 bg-amber-50/40 p-3 sm:grid-cols-6">
            {tables.map((tbl) => (
              <button
                key={String(tbl.id)}
                type="button"
                onClick={() => {
                  setSelectedTableId(String(tbl.id));
                  sahlClient.updateTable(String(tbl.id), 'OCCUPIED');
                  setShowTables(false);
                }}
                className={`rounded-xl border p-2 text-center text-xs font-bold ${
                  selectedTableId === String(tbl.id)
                    ? 'border-orange-500 bg-orange-600 text-white'
                    : tbl.status === 'OCCUPIED'
                      ? 'border-amber-400 bg-amber-100 text-amber-900'
                      : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <div>{String(tbl.table_number)}</div>
                <div className="text-[10px] opacity-75">{String(tbl.status)}</div>
              </button>
            ))}
          </div>
        )}

        {/* Suspended Carts Bar */}
        {suspendedCarts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs">
            <span className="font-bold text-sky-800">{t.pos.suspended}:</span>
            {suspendedCarts.map((sc, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setCart(sc.lines);
                  setSuspendedCarts((prev) => prev.filter((_, idx) => idx !== i));
                }}
                className="rounded-lg bg-white px-2.5 py-1 font-semibold text-sky-700 shadow-xs hover:bg-sky-100"
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}

        {/* Product Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {filteredProducts.map((p) => (
            <motion.button
              key={String(p.id)}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => addToCart(p)}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-start shadow-xs transition hover:border-orange-400 hover:shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono">{String(p.sku)}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-bold ${
                      Number(p.total_stock) > 0
                        ? 'bg-amber-100 text-orange-800'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {String(p.total_stock)}
                  </span>
                </div>
                <div className="mt-1.5 line-clamp-2 text-sm font-bold text-slate-900">
                  {lang === 'ar' ? String(p.name_ar) : String(p.name_fr)}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm font-extrabold text-orange-700" dir="ltr">
                  {formatDzd(getTierPrice(p, priceTier))}
                </span>
                <span className="rounded-lg bg-amber-50 p-1 text-orange-700">
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </div>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Right Checkout Panel */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <ShoppingCart className="h-5 w-5 text-orange-600" />
              <span>{selectedTableId ? `Table ${selectedTableId}` : t.nav.pos}</span>
            </div>
            <button
              type="button"
              onClick={holdCurrentCart}
              className="rounded-xl border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {t.pos.holdCart}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold"
            >
              {customers.map((c) => (
                <option key={String(c.id)} value={String(c.id)}>
                  {String(c.name)}
                </option>
              ))}
            </select>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentType)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold"
            >
              <option value="POS_TICKET">Ticket POS / وصل بيع</option>
              <option value="FACTURE">Facture / فاتورة رسمية</option>
              <option value="BON_LIVRAISON">Bon de Livraison / وصل تسليم</option>
              <option value="DEVIS">Devis / عرض سعر</option>
              <option value="AVOIR">Avoir / إرجاع</option>
            </select>
          </div>

          {/* Cart Items */}
          <div className="max-h-[280px] space-y-2 overflow-y-auto py-1">
            <AnimatePresence>
              {cart.map((item, idx) => (
                <motion.div
                  key={`${item.productId}-${idx}`}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-slate-900">{item.productName}</div>
                    <div className="text-[11px] text-slate-500" dir="ltr">
                      {formatDzd(item.unitPriceHtDzd)} × {item.quantity}
                    </div>
                    {item.serialNumbers && item.serialNumbers.length > 0 && (
                      <div className="font-mono text-[10px] text-sky-700">
                        SN: {item.serialNumbers.join(', ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value));
                        setCart((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, quantity: qty } : c)),
                        );
                      }}
                      className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {cart.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-400">
                {lang === 'ar' ? 'السلة فارغة — اختر أصنافاً للبدء' : 'Panier vide — sélectionnez des articles'}
              </div>
            )}
          </div>
        </div>

        {/* Totals & Payment */}
        <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {t.pos.paymentMethod}
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
            >
              <option value="CASH">Espèces / نقداً</option>
              <option value="CIB_EDAHABIA">CIB / Edahabia (0 Timbre)</option>
              <option value="BANK_TRANSFER">Virement / تحويل بنكي (0 Timbre)</option>
              <option value="CHECK">Chèque / شيك (0 Timbre)</option>
              <option value="CREDIT">À Crédit / بيع آجل</option>
              {allowInstallments && (
                <option value="INSTALLMENT">Échéancier / بيع بالتقسيط</option>
              )}
            </select>
          </div>

          {paymentMethod === 'INSTALLMENT' && (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-violet-50 p-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-violet-900">
                  {t.pos.downPayment}
                </label>
                <input
                  type="number"
                  value={installmentDown}
                  onChange={(e) => setInstallmentDown(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-violet-200 bg-white px-2 py-1"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-violet-900">
                  {t.pos.installmentsCount}
                </label>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-violet-200 bg-white px-2 py-1"
                />
              </div>
            </div>
          )}

          <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">{t.pos.subtotalHt}</span>
              <strong dir="ltr">{formatDzd(totals.totalHtDzd)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">
                {t.pos.tva} ({company.taxRegime})
              </span>
              <strong dir="ltr">{formatDzd(totals.totalTvaDzd)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t.pos.timbre}</span>
              <strong dir="ltr">{formatDzd(totals.timbreFiscalDzd)}</strong>
            </div>
            <div className="flex justify-between text-orange-700">
              <span>{t.pos.profitEstimate}</span>
              <strong dir="ltr">{formatDzd(totals.estimatedProfitDzd)}</strong>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
              <span>{t.pos.netPayable}</span>
              <span dir="ltr">{formatDzd(totals.netPayableDzd)}</span>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={cart.length === 0}
            onClick={handleCheckout}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-orange-700 disabled:opacity-40"
          >
            <CreditCard className="h-4 w-4 text-amber-300" />
            {t.pos.checkout}
          </button>
        </div>
      </div>

      {lastSale && (
        <InvoicePrintModal
          sale={lastSale}
          company={company}
          onClose={() => setLastSale(null)}
        />
      )}
    </div>
  );
}
