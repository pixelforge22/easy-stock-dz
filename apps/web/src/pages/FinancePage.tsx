import { AppEdition, formatDzd, hasEditionFeature } from '@sahl/shared';
import { ArrowDownLeft, ArrowUpRight, Plus, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { UpgradeGate } from '../components/UpgradeGate.js';
import { AppLang } from '../lib/i18n.js';
import { sahlClient } from '../lib/transport.js';

export function FinancePage({
  lang,
  edition,
  onOpenSettings,
}: {
  lang: AppLang;
  edition: AppEdition;
  onOpenSettings?: () => void;
}) {
  const [finance, setFinance] = useState<{
    expenses: Array<Record<string, unknown>>;
    movements: Array<Record<string, unknown>>;
    cashboxes: Array<Record<string, unknown>>;
  }>({ expenses: [], movements: [], cashboxes: [] });
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [expForm, setExpForm] = useState({ category: 'Loyer / كراء', amountDzd: 0, description: '' });

  const load = async () => {
    const [fin, logs] = await Promise.all([sahlClient.getFinance(), sahlClient.listAuditLogs()]);
    setFinance(fin);
    setAuditLogs(logs);
  };

  useEffect(() => {
    load();
  }, []);

  const addExpense = async () => {
    if (expForm.amountDzd <= 0 || !expForm.description) return;
    await sahlClient.recordExpense(expForm);
    setExpForm({ category: 'Loyer / كراء', amountDzd: 0, description: '' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Cashboxes & New Expense */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            {lang === 'ar' ? 'الصناديق والمصاريف اليومية' : 'Caisses & Dépenses'}
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {finance.cashboxes.map((c) => (
              <div key={String(c.id)} className="rounded-xl border border-amber-300 bg-amber-50/70 p-3">
                <div className="text-xs font-semibold text-orange-800">{String(c.name)}</div>
                <div className="mt-1 text-xl font-extrabold text-orange-950" dir="ltr">
                  {formatDzd(Number(c.balance_dzd))}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-700">
              {lang === 'ar' ? 'تسجيل مصروف جديد' : 'Nouvelle Dépense'}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                value={expForm.category}
                onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                placeholder="Catégorie"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                value={expForm.amountDzd || ''}
                onChange={(e) => setExpForm({ ...expForm, amountDzd: Number(e.target.value) })}
                placeholder="Montant (DZD)"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                value={expForm.description}
                onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                placeholder="Description"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={addExpense}
              className="flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <Plus className="h-3.5 w-3.5" /> {lang === 'ar' ? 'صرف من الخزينة' : 'Décaisser'}
            </button>
          </div>
        </div>

        {/* Cash Movements */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-base font-bold text-slate-900">
            {lang === 'ar' ? 'حركة الخزينة الأخيرة' : 'Derniers Mouvements de Caisse'}
          </h3>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {finance.movements.map((m) => (
              <div
                key={String(m.id)}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {m.direction === 'IN' ? (
                    <ArrowDownLeft className="h-4 w-4 text-orange-600" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-rose-600" />
                  )}
                  <div>
                    <div className="font-semibold text-slate-800">{String(m.category)}</div>
                    <div className="text-[11px] text-slate-500">{String(m.note)}</div>
                  </div>
                </div>
                <strong
                  className={m.direction === 'IN' ? 'text-orange-700' : 'text-rose-700'}
                  dir="ltr"
                >
                  {m.direction === 'IN' ? '+' : '-'}
                  {formatDzd(Number(m.amount_dzd))}
                </strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Immutable Audit Log */}
      {!hasEditionFeature(edition, 'audit_logs') ? (
        <UpgradeGate
          requiredEdition="ENTERPRISE"
          featureName={
            lang === 'ar'
              ? 'سجل التدقيق والرقابة غير القابل للتعديل'
              : 'Immutable Multi-Branch Audit Logs'
          }
          lang={lang}
          onOpenSettings={onOpenSettings}
        />
      ) : (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-orange-600" />
          <h3 className="text-base font-bold text-slate-900">
            {lang === 'ar' ? 'سجل التدقيق والرقابة غير القابل للتعديل' : 'Journal d’Audit Immuable'}
          </h3>
        </div>
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="p-2 text-start">Date</th>
                <th className="p-2 text-start">User</th>
                <th className="p-2 text-start">Action</th>
                <th className="p-2 text-start">Entity</th>
                <th className="p-2 text-start">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={String(log.id)}>
                  <td className="p-2 font-mono text-[11px]">
                    {new Date(String(log.created_at)).toLocaleString()}
                  </td>
                  <td className="p-2 font-semibold">{String(log.user_name ?? 'System')}</td>
                  <td className="p-2 font-bold text-orange-700">{String(log.action)}</td>
                  <td className="p-2">{String(log.entity_type)}</td>
                  <td className="max-w-xs truncate p-2 font-mono text-[10px] text-slate-500">
                    {String(log.details_json)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
