import {
  AppEdition,
  buildInstallmentReminderMessage,
  CompanyProfile,
  formatDzd,
  hasEditionFeature,
} from '@sahl/shared';
import { CheckCircle2, MessageCircle, Plus, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { UpgradeGate } from '../components/UpgradeGate.js';
import { AppLang } from '../lib/i18n.js';
import { sahlClient } from '../lib/transport.js';

export function InstallmentsPage({
  lang,
  company,
  edition,
  onOpenSettings,
}: {
  lang: AppLang;
  company: CompanyProfile;
  edition: AppEdition;
  onOpenSettings?: () => void;
}) {
  if (!hasEditionFeature(edition, 'installments')) {
    return (
      <UpgradeGate
        requiredEdition="PRO"
        featureName={
          lang === 'ar'
            ? 'نظام الأقساط وتنبيهات واتساب'
            : 'Installment Plans & WhatsApp Reminders'
        }
        lang={lang}
        onOpenSettings={onOpenSettings}
      />
    );
  }
  const [plans, setPlans] = useState<Array<Record<string, unknown>>>([]);
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [showAddCust, setShowAddCust] = useState(false);
  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    address: '',
    isBusiness: false,
    rc: '',
    nif: '',
    nis: '',
    ai: '',
    creditLimitDzd: 0,
  });

  const load = async () => {
    const [p, c] = await Promise.all([sahlClient.listInstallments(), sahlClient.listCustomers()]);
    setPlans(p);
    setCustomers(c);
  };

  useEffect(() => {
    load();
  }, []);

  const handlePay = async (paymentId: string, remaining: number) => {
    const amount = Number(
      window.prompt(lang === 'ar' ? 'المبلغ المدفوع (د.ج):' : 'Montant encaissé (DA):', String(remaining)),
    );
    if (Number.isNaN(amount) || amount <= 0) return;
    await sahlClient.payInstallment(paymentId, amount);
    await load();
  };

  const handleSaveCustomer = async () => {
    if (!custForm.name) return;
    await sahlClient.upsertCustomer(custForm);
    setShowAddCust(false);
    setCustForm({
      name: '',
      phone: '',
      address: '',
      isBusiness: false,
      rc: '',
      nif: '',
      nis: '',
      ai: '',
      creditLimitDzd: 0,
    });
    await load();
  };

  const openWhatsApp = (phone: string, customerName: string, remainingDzd: number, dueDateIso: string) => {
    const text = buildInstallmentReminderMessage({
      customerName,
      businessName: company.businessName,
      remainingDzd,
      dueDateIso,
      lang: lang === 'ar' ? 'ar' : 'fr',
    });
    const cleanPhone = phone.replace(/\D/g, '');
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* Installment Plans */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">
          {lang === 'ar' ? 'متابعة الأقساط والتحصيل' : 'Suivi des Échéanciers & Recouvrement'}
        </h2>

        {plans.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            {lang === 'ar'
              ? 'لا توجد عقود تقسيط حالياً. يمكنك إنشاء عقد من نقطة البيع باختيار "بيع بالتقسيط".'
              : 'Aucun échéancier actif. Créez-en un depuis le POS en choisissant "Échéancier".'}
          </div>
        ) : (
          <div className="space-y-4">
            {plans.map((plan) => {
              const payments = (plan.payments as Array<Record<string, unknown>>) ?? [];
              return (
                <div key={String(plan.id)} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <span className="font-bold text-slate-900">{String(plan.customer_name)}</span>
                      <span className="mx-2 font-mono text-xs text-slate-500">
                        {String(plan.doc_number)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold" dir="ltr">
                      Total: {formatDzd(Number(plan.total_amount_dzd))} | Financé:{' '}
                      {formatDzd(Number(plan.financed_amount_dzd))}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {payments.map((pay) => {
                      const rem = Number(pay.amount_dzd) - Number(pay.paid_dzd);
                      const isPaid = pay.status === 'PAID';
                      return (
                        <div
                          key={String(pay.id)}
                          className={`rounded-lg border p-2.5 text-xs ${
                            pay.status === 'OVERDUE'
                              ? 'border-rose-300 bg-rose-50'
                              : isPaid
                                ? 'border-amber-200 bg-amber-50'
                                : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="flex justify-between font-bold">
                            <span>#{String(pay.sequence_number)} — {String(pay.due_date_iso)}</span>
                            <span>{String(pay.status)}</span>
                          </div>
                          <div className="mt-1" dir="ltr">
                            {formatDzd(Number(pay.paid_dzd))} / {formatDzd(Number(pay.amount_dzd))}
                          </div>
                          {!isPaid && (
                            <div className="mt-2 flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePay(String(pay.id), rem)}
                                className="flex items-center gap-1 rounded bg-orange-600 px-2 py-1 text-[11px] font-bold text-white"
                              >
                                <CheckCircle2 className="h-3 w-3" /> {lang === 'ar' ? 'تحصيل' : 'Encaisser'}
                              </button>
                              {Boolean(plan.customer_phone) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openWhatsApp(
                                      String(plan.customer_phone),
                                      String(plan.customer_name),
                                      rem,
                                      String(pay.due_date_iso),
                                    )
                                  }
                                  className="flex items-center gap-1 rounded bg-amber-400 px-2 py-1 text-[11px] font-bold text-stone-950"
                                >
                                  <MessageCircle className="h-3 w-3" /> WhatsApp
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Customers Directory */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {lang === 'ar' ? 'سجل العملاء (الأفراد والشركات B2B)' : 'Répertoire Clients (Particuliers & B2B)'}
          </h3>
          <button
            type="button"
            onClick={() => setShowAddCust(!showAddCust)}
            className="flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700"
          >
            <UserPlus className="h-4 w-4" /> {lang === 'ar' ? 'عميل جديد' : 'Nouveau Client'}
          </button>
        </div>

        {showAddCust && (
          <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-amber-200 bg-amber-50/40 p-3 sm:grid-cols-3">
            <input
              placeholder={lang === 'ar' ? 'اسم العميل / المؤسسة' : 'Nom / Raison sociale'}
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              placeholder="Téléphone"
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              placeholder="Adresse"
              value={custForm.address}
              onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={custForm.isBusiness}
                onChange={(e) => setCustForm({ ...custForm, isBusiness: e.target.checked })}
              />
              {lang === 'ar' ? 'شركة (B2B - RC/NIF)' : 'Client Professionnel (B2B)'}
            </label>
            {custForm.isBusiness && (
              <>
                <input
                  placeholder="RC"
                  value={custForm.rc}
                  onChange={(e) => setCustForm({ ...custForm, rc: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <input
                  placeholder="NIF"
                  value={custForm.nif}
                  onChange={(e) => setCustForm({ ...custForm, nif: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <input
                  placeholder="NIS"
                  value={custForm.nis}
                  onChange={(e) => setCustForm({ ...custForm, nis: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <input
                  placeholder="AI"
                  value={custForm.ai}
                  onChange={(e) => setCustForm({ ...custForm, ai: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </>
            )}
            <button
              type="button"
              onClick={handleSaveCustomer}
              className="flex items-center justify-center gap-1 rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700"
            >
              <Plus className="h-3.5 w-3.5" /> {lang === 'ar' ? 'حفظ العميل' : 'Enregistrer'}
            </button>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="p-2.5 text-start">{lang === 'ar' ? 'الاسم' : 'Nom'}</th>
                <th className="p-2.5 text-start">Tél</th>
                <th className="p-2.5 text-start">RC / NIF</th>
                <th className="p-2.5 text-end">{lang === 'ar' ? 'الرصيد المستحق' : 'Solde Dû'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={String(c.id)}>
                  <td className="p-2.5 font-semibold">{String(c.name)}</td>
                  <td className="p-2.5">{String(c.phone || '-')}</td>
                  <td className="p-2.5 font-mono text-[11px]">
                    {c.is_business ? `${String(c.rc)} / ${String(c.nif)}` : 'Particulier'}
                  </td>
                  <td className="p-2.5 text-end font-bold" dir="ltr">
                    {formatDzd(Number(c.balance_dzd))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
