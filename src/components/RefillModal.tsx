import React, { useEffect, useState } from 'react';
import { Check, PackagePlus, Pill, X } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { LanguageCode, Medicine } from '../types.ts';

interface RefillModalProps {
  medicine: Medicine | null;
  language: LanguageCode;
  onClose: () => void;
  onConfirm: (
    medicine: Medicine,
    payload: { mode: 'add' | 'set'; amount: number }
  ) => Promise<void>;
}

const REFILL_PRESETS = [15, 30, 60, 90];

export default function RefillModal({
  medicine,
  language,
  onClose,
  onConfirm,
}: RefillModalProps) {
  const [mode, setMode] = useState<'add' | 'set'>('add');
  const [amountInput, setAmountInput] = useState('30');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!medicine) return;
    setMode('add');
    setAmountInput('30');
    setError('');
  }, [medicine]);

  if (!medicine) return null;

  const parsedAmount = Number(amountInput);
  const validAmount =
    Number.isFinite(parsedAmount) && parsedAmount >= (mode === 'add' ? 1 : 0) && parsedAmount <= 2000;
  const resultingTotal = validAmount
    ? mode === 'add'
      ? Math.min(2000, medicine.quantity + Math.round(parsedAmount))
      : Math.min(2000, Math.round(parsedAmount))
    : medicine.quantity;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!medicine) return;
    if (!validAmount) {
      setError(
        mode === 'add'
          ? 'Enter a refill amount between 1 and 2000.'
          : 'Enter a stock total between 0 and 2000.'
      );
      return;
    }

    setBusy(true);
    setError('');
    try {
      await onConfirm(medicine, { mode, amount: Math.round(parsedAmount) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save refill.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="refill-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {t(language, 'markRefilled')}
              </p>
              <h2
                id="refill-modal-title"
                className="text-lg font-display font-bold text-slate-900 dark:text-white truncate"
              >
                {medicine.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close refill dialog"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 text-xs font-medium"
            >
              {error}
            </div>
          )}

          {/* Current Stock Summary */}
          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Pill className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                Current Stock ({medicine.dosage})
              </span>
            </div>
            <span className="text-sm font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
              {medicine.quantity} left · alert &lt; {medicine.lowStockThreshold}
            </span>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('add');
                setAmountInput('30');
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'add'
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Add Refill (+Units)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('set');
                setAmountInput('30');
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'set'
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Set Exact Total
            </button>
          </div>

          {/* Quick Presets (+30 Default Highlighted) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Quick Presets
            </label>
            <div className="grid grid-cols-4 gap-2">
              {REFILL_PRESETS.map((preset) => {
                const active = Number(amountInput) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className={`min-h-[42px] rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {mode === 'add' ? `+${preset}` : preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Quantity Input */}
          <div>
            <label
              htmlFor="refill-custom-amount"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              {mode === 'add' ? 'Refill Quantity to Add' : 'New Total Quantity'}
            </label>
            <input
              id="refill-custom-amount"
              type="number"
              min={mode === 'add' ? 1 : 0}
              max={2000}
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              New stock total after refill:{' '}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {resultingTotal} units
              </span>
            </p>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !validAmount}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>{busy ? 'Updating...' : 'Confirm Refill'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
