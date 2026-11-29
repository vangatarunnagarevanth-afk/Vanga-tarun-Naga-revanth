import { AlarmClock, BellRing, Check, Pill, X } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { ActiveReminderAlert, LanguageCode } from '../types.ts';
import { formatTime12h } from '../utils/scheduleHelpers.ts';

interface ReminderModalProps {
  alert: ActiveReminderAlert | null;
  language: LanguageCode;
  onTaken: () => void;
  onSkip: () => void;
  onSnooze: (minutes: number) => void;
  onDismiss: () => void;
}

export default function ReminderModal({
  alert,
  language,
  onTaken,
  onSkip,
  onSnooze,
  onDismiss,
}: ReminderModalProps) {
  if (!alert) return null;

  const { medicine, scheduledTime } = alert;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                {alert.isSnoozeFollowUp ? 'Snoozed Medicine Reminder' : 'Medicine Reminder Due'}
              </p>
              <h2
                id="reminder-modal-title"
                className="text-xl font-display font-bold text-slate-900 dark:text-white"
              >
                {medicine.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss reminder popup"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-4">
          {medicine.photoDataUrl ? (
            <img
              src={medicine.photoDataUrl}
              alt={medicine.name}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Pill className="w-6 h-6" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {medicine.dosage} · {t(language, medicine.type)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums font-semibold">
                {formatTime12h(scheduledTime)}
              </span>{' '}
              · {t(language, medicine.instructions)}
            </p>
            {medicine.notes && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                {medicine.notes}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onTaken}
            className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>{t(language, 'markTaken')}</span>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onSnooze(10)}
              className="min-h-[44px] px-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
            >
              <AlarmClock className="w-3.5 h-3.5" />
              <span>10m</span>
            </button>
            <button
              type="button"
              onClick={() => onSnooze(30)}
              className="min-h-[44px] px-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
            >
              <AlarmClock className="w-3.5 h-3.5" />
              <span>30m</span>
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {t(language, 'markSkip')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
