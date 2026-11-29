import { AlertTriangle, PackagePlus, Pill, X } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { LanguageCode, Medicine } from '../types.ts';

interface LowStockAlertModalProps {
  medicines: Medicine[];
  language: LanguageCode;
  onMarkRefilled: (medicine: Medicine) => void;
  onDismiss: () => void;
}

export default function LowStockAlertModal({
  medicines,
  language,
  onMarkRefilled,
  onDismiss,
}: LowStockAlertModalProps) {
  if (medicines.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="low-stock-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Prescription Inventory Warning
              </p>
              <h2
                id="low-stock-modal-title"
                className="text-lg font-display font-bold text-slate-900 dark:text-white"
              >
                {t(language, 'lowStockAlert')}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss low stock alert"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {medicines.length === 1
            ? 'This medication has fallen below your low-stock threshold. Refill soon to avoid missing scheduled doses.'
            : `${medicines.length} medications have fallen below your low-stock thresholds. Refill soon to stay on schedule.`}
        </p>

        <div className="mt-4 max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/20 px-4">
          {medicines.map((med) => (
            <div
              key={med.id}
              className="py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                {med.photoDataUrl ? (
                  <img
                    src={med.photoDataUrl}
                    alt={med.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Pill className="w-5 h-5" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {med.name}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    {med.quantity} left · alert &lt; {med.lowStockThreshold}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onMarkRefilled(med)}
                className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>{t(language, 'markRefilled')}</span>
              </button>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Dismiss for Now
          </button>
        </div>
      </div>
    </div>
  );
}
