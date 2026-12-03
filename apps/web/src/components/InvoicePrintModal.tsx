import { CompanyProfile, formatDzd, InvoiceTemplate } from '@sahl/shared';
import { Printer, X } from 'lucide-react';
import { useState } from 'react';

interface InvoicePrintModalProps {
  sale: Record<string, unknown>;
  company: CompanyProfile;
  template?: InvoiceTemplate;
  onClose: () => void;
}

export function InvoicePrintModal({ sale, company, template, onClose }: InvoicePrintModalProps) {
  const [format, setFormat] = useState<'A4' | '80MM'>(
    template?.format === 'THERMAL_80MM' ? '80MM' : 'A4',
  );
  const lines = (sale.lines as Array<Record<string, unknown>>) ?? [];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-bold text-slate-900">
              معاينة الطباعة / Aperçu — {String(sale.doc_number)}
            </h3>
            <div className="flex rounded-lg bg-amber-50 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFormat('A4')}
                className={`rounded-md px-3 py-1 ${format === 'A4' ? 'bg-white text-orange-700 shadow-xs' : 'text-stone-600'}`}
              >
                A4 Facture DZ
              </button>
              <button
                type="button"
                onClick={() => setFormat('80MM')}
                className={`rounded-md px-3 py-1 ${format === '80MM' ? 'bg-white text-orange-700 shadow-xs' : 'text-stone-600'}`}
              >
                Ticket 80mm
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
            >
              <Printer className="h-4 w-4" /> طباعة / Imprimer
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto bg-slate-100 p-6">
          <div
            className={`mx-auto bg-white p-6 text-slate-900 shadow-sm ${
              format === '80MM' ? 'w-[320px] text-xs' : 'w-full max-w-[780px] text-sm'
            }`}
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-orange-700">{company.businessName}</h2>
                <p className="text-xs text-slate-600">
                  {company.legalForm} — {company.address}, {company.wilaya}
                </p>
                <p className="text-xs text-slate-600">Tél: {company.phone}</p>
              </div>
              <div className="text-left text-xs text-slate-700" dir="ltr">
                <div><strong>RC:</strong> {company.rc}</div>
                <div><strong>NIF:</strong> {company.nif}</div>
                <div><strong>NIS:</strong> {company.nis}</div>
                <div><strong>AI:</strong> {company.ai}</div>
              </div>
            </div>

            {/* Doc Meta & Customer */}
            <div className="my-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
              <div>
                <div className="text-xs font-bold uppercase text-slate-500">
                  {String(sale.doc_type)} N° {String(sale.doc_number)}
                </div>
                <div className="text-xs text-slate-600">
                  Date: {new Date(String(sale.created_at)).toLocaleString('fr-DZ')}
                </div>
                <div className="text-xs text-slate-600">
                  Règlement: <strong>{String(sale.payment_method)}</strong> ({String(sale.tax_regime)})
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500">الزبون / Client</div>
                <div className="font-semibold">{String(sale.customer_name ?? 'Client Comptoir')}</div>
                {Boolean(sale.customer_is_business) && (
                  <div className="text-[11px] text-slate-600" dir="ltr">
                    RC: {String(sale.customer_rc ?? '')} | NIF: {String(sale.customer_nif ?? '')}
                  </div>
                )}
              </div>
            </div>

            {/* Lines Table */}
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-100">
                  <th className="p-2 text-right">الصنف / Désignation</th>
                  <th className="p-2 text-center">الكمية / Qté</th>
                  <th className="p-2 text-left">P.U HT</th>
                  {String(sale.tax_regime) === 'REEL' && <th className="p-2 text-center">TVA</th>}
                  <th className="p-2 text-left">Total TTC</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={String(line.id)} className="border-b border-slate-200">
                    <td className="p-2">
                      <div className="font-medium">{String(line.product_name)}</div>
                      {String(line.serials_json ?? '[]') !== '[]' && (
                        <div className="text-[10px] text-slate-500">
                          IMEI/SN: {JSON.parse(String(line.serials_json)).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="p-2 text-center">{String(line.quantity)}</td>
                    <td className="p-2 text-left" dir="ltr">
                      {formatDzd(Number(line.unit_price_ht_dzd))}
                    </td>
                    {String(sale.tax_regime) === 'REEL' && (
                      <td className="p-2 text-center">{String(line.tva_rate)}%</td>
                    )}
                    <td className="p-2 text-left font-semibold" dir="ltr">
                      {formatDzd(Number(line.total_ttc_dzd))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="mt-4 flex flex-col items-end gap-1 text-xs">
              <div className="flex w-64 justify-between">
                <span>Total HT:</span>
                <strong dir="ltr">{formatDzd(Number(sale.total_ht_dzd))}</strong>
              </div>
              {String(sale.tax_regime) === 'REEL' ? (
                <div className="flex w-64 justify-between">
                  <span>Total TVA:</span>
                  <strong dir="ltr">{formatDzd(Number(sale.total_tva_dzd))}</strong>
                </div>
              ) : (
                <div className="text-[11px] italic text-slate-500">
                  TVA non applicable — Régime IFU
                </div>
              )}
              {Number(sale.timbre_fiscal_dzd) > 0 && (
                <div className="flex w-64 justify-between">
                  <span>Droit de Timbre:</span>
                  <strong dir="ltr">{formatDzd(Number(sale.timbre_fiscal_dzd))}</strong>
                </div>
              )}
              <div className="mt-1 flex w-64 justify-between border-t border-slate-400 pt-1 text-sm font-extrabold text-orange-700">
                <span>Net à Payer:</span>
                <span dir="ltr">{formatDzd(Number(sale.net_payable_dzd))}</span>
              </div>
            </div>

            {/* Tafqit */}
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <strong>المبلغ بالحروف:</strong> {String(sale.amount_in_words_ar)}
              </div>
              <div className="mt-1 text-slate-600" dir="ltr">
                <strong>Arrêtée la présente facture à la somme de:</strong>{' '}
                {String(sale.amount_in_words_fr)}
              </div>
            </div>

            {format === 'A4' && (
              <div className="mt-8 flex justify-between text-xs text-slate-500">
                <div>Signature Client</div>
                <div>Cachet & Signature / الختم والإمضاء</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
