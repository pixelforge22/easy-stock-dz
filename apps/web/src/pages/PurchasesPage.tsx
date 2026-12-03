import { AppEdition, formatDzd, hasEditionFeature, PaymentMethod, TvaRate } from '@sahl/shared';
import { PackagePlus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { UpgradeGate } from '../components/UpgradeGate.js';
import { AppLang } from '../lib/i18n.js';
import { sahlClient } from '../lib/transport.js';

export function PurchasesPage({
  lang,
  edition,
  onOpenSettings,
}: {
  lang: AppLang;
  edition: AppEdition;
  onOpenSettings?: () => void;
}) {
  if (!hasEditionFeature(edition, 'purchases_wac')) {
    return (
      <UpgradeGate
        requiredEdition="PRO"
        featureName={
          lang === 'ar' ? 'المشتريات وإعادة حساب التكلفة (WAC)' : 'Supplier Purchases & Auto WAC'
        }
        lang={lang}
        onOpenSettings={onOpenSettings}
      />
    );
  }
  const [suppliers, setSuppliers] = useState<Array<Record<string, unknown>>>([]);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [supplierId, setSupplierId] = useState('sup-1');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [lines, setLines] = useState<
    Array<{
      productId: string;
      quantity: number;
      unitCostHtDzd: number;
      tvaRate: TvaRate;
      serialsRaw: string;
      batchCode: string;
      expiryDate: string;
    }>
  >([]);
  const [message, setMessage] = useState('');

  const load = async () => {
    const [sups, prods] = await Promise.all([
      sahlClient.listSuppliers(),
      sahlClient.listProducts(),
    ]);
    setSuppliers(sups);
    setProducts(prods);
    if (sups[0]) setSupplierId(String(sups[0].id));
  };

  useEffect(() => {
    load();
  }, []);

  const addLine = () => {
    const first = products[0];
    if (!first) return;
    setLines([
      ...lines,
      {
        productId: String(first.id),
        quantity: 1,
        unitCostHtDzd: Number(first.wac_cost_dzd),
        tvaRate: Number(first.tva_rate) as TvaRate,
        serialsRaw: '',
        batchCode: '',
        expiryDate: '',
      },
    ]);
  };

  const submitPurchase = async () => {
    if (lines.length === 0) return;
    const payload = {
      supplierId,
      paymentMethod,
      lines: lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        unitCostHtDzd: l.unitCostHtDzd,
        tvaRate: l.tvaRate,
        serialNumbers: l.serialsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        batchCode: l.batchCode || undefined,
        expiryDate: l.expiryDate || undefined,
      })),
    };
    const created = await sahlClient.createPurchase(payload);
    setMessage(
      `${lang === 'ar' ? 'تم تسجيل فاتورة الشراء وتحديث التكلفة المتوسطة (WAC):' : 'Achat enregistré & CUMP mis à jour:'} ${String(created.doc_number)}`,
    );
    setLines([]);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {lang === 'ar' ? 'إدخال فاتورة شراء وتحديث التكلفة (WAC / CUMP)' : 'Réception Achat & Mise à jour CUMP'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'ar'
                ? 'يتم إعادة حساب متوسط تكلفة الصنف تلقائياً مع كل عملية شراء.'
                : 'Le coût moyen pondéré est recalculé automatiquement à chaque achat.'}
            </p>
          </div>
          <button
            type="button"
            onClick={addLine}
            className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" /> {lang === 'ar' ? 'إضافة سطر شراء' : 'Ajouter ligne'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {lang === 'ar' ? 'المورد' : 'Fournisseur'}
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {suppliers.map((s) => (
                <option key={String(s.id)} value={String(s.id)}>
                  {String(s.name)} (Solde: {formatDzd(Number(s.balance_dzd))})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {lang === 'ar' ? 'طريقة السداد' : 'Paiement'}
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="CASH">Espèces / نقداً</option>
              <option value="BANK_TRANSFER">Virement / تحويل بنكي</option>
              <option value="CHECK">Chèque / شيك</option>
              <option value="CREDIT">À crédit / آجل</option>
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {lines.map((line, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6"
            >
              <select
                value={line.productId}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].productId = e.target.value;
                  setLines(next);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs sm:col-span-2"
              >
                {products.map((p) => (
                  <option key={String(p.id)} value={String(p.id)}>
                    {lang === 'ar' ? String(p.name_ar) : String(p.name_fr)} (WAC: {String(p.wac_cost_dzd)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                placeholder="Qté"
                value={line.quantity}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].quantity = Number(e.target.value);
                  setLines(next);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="Coût HT (DZD)"
                value={line.unitCostHtDzd}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].unitCostHtDzd = Number(e.target.value);
                  setLines(next);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <input
                placeholder="IMEI/Serials (comma)"
                value={line.serialsRaw}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].serialsRaw = e.target.value;
                  setLines(next);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                className="flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {lines.length > 0 && (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={submitPurchase}
              className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
            >
              <PackagePlus className="h-4 w-4" />
              {lang === 'ar' ? 'تأكيد الاستلام وتحديث المخزن' : 'Valider Réception Stock'}
            </button>
          </div>
        )}

        {message && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-orange-900">
            {message}
          </div>
        )}
      </div>
    </div>
  );
}
