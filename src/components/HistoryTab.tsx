import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { DoseLog, LanguageCode, Medicine } from '../types.ts';
import {
  buildDailyDoseHistoryCsv,
  buildDailyScheduleSlots,
  computeAdherenceStats,
  formatTime12h,
  todayDateStr,
} from '../utils/scheduleHelpers.ts';

interface HistoryTabProps {
  medicines: Medicine[];
  history: DoseLog[];
  language: LanguageCode;
}

type ReportRange = 'daily' | 'weekly' | 'monthly';

export default function HistoryTab({ medicines, history, language }: HistoryTabProps) {
  const [range, setRange] = useState<ReportRange>('weekly');
  const [selectedDate, setSelectedDate] = useState(todayDateStr());
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [shareFeedback, setShareFeedback] = useState('');

  const daysCount = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;
  const stats = useMemo(
    () => computeAdherenceStats(medicines, history, daysCount),
    [medicines, history, daysCount]
  );

  const selectedDaySlots = useMemo(
    () => buildDailyScheduleSlots(medicines, history, selectedDate),
    [medicines, history, selectedDate]
  );

  const calendarDays = useMemo(() => {
    const first = new Date(calendarMonth.year, calendarMonth.month, 1);
    const startWeekday = first.getDay();
    const totalDays = new Date(calendarMonth.year, calendarMonth.month + 1, 0).getDate();

    const cells: { dateStr: string; dayNum: number; status: 'complete' | 'partial' | 'missed' | 'none' }[] = [];

    for (let i = 0; i < totalDays; i++) {
      const dayNum = i + 1;
      const dateStr = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(
        2,
        '0'
      )}-${String(dayNum).padStart(2, '0')}`;
      const slots = buildDailyScheduleSlots(medicines, history, dateStr);
      const nonUpcoming = slots.filter((s) => s.effectiveStatus !== 'upcoming');

      let status: 'complete' | 'partial' | 'missed' | 'none' = 'none';
      if (nonUpcoming.length > 0) {
        const taken = nonUpcoming.filter((s) => s.effectiveStatus === 'taken').length;
        const missed = nonUpcoming.filter((s) => s.effectiveStatus === 'missed').length;
        if (taken === nonUpcoming.length) status = 'complete';
        else if (taken > 0) status = 'partial';
        else if (missed > 0) status = 'missed';
      }
      cells.push({ dateStr, dayNum, status });
    }

    return { startWeekday, cells };
  }, [calendarMonth, medicines, history]);

  function handlePrevMonth() {
    setCalendarMonth((prev) => {
      if (prev.month === 0) return { year: prev.year - 1, month: 11 };
      return { year: prev.year, month: prev.month - 1 };
    });
  }

  function handleNextMonth() {
    setCalendarMonth((prev) => {
      if (prev.month === 11) return { year: prev.year + 1, month: 0 };
      return { year: prev.year, month: prev.month + 1 };
    });
  }

  function handleDownloadCsv() {
    const { csv, rowCount } = buildDailyDoseHistoryCsv(
      medicines,
      history,
      selectedDate,
      daysCount
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const fileSuffix = range === 'daily' ? selectedDate : `${range}-${todayDateStr()}`;
    a.href = url;
    a.download = `medicare-dose-history-${fileSuffix}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setShareFeedback(
      `Exported ${rowCount} ${rowCount === 1 ? 'dose record' : 'dose records'} to CSV.`
    );
    setTimeout(() => setShareFeedback(''), 3500);
  }

  async function handleShareReport() {
    const summary = `MediCare AI Adherence Report (${range.toUpperCase()}): ${stats.adherencePct}% adherence · ${stats.taken} taken · ${stats.missed} missed · ${stats.skipped} skipped.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MediCare AI Adherence Report', text: summary });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(summary);
      setShareFeedback('Report summary copied to clipboard.');
      setTimeout(() => setShareFeedback(''), 3000);
    } catch {
      setShareFeedback(summary);
    }
  }

  const monthTitle = new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' }
  );

  return (
    <div className="space-y-6">
      {/* Range & Export Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          {(['daily', 'weekly', 'monthly'] as ReportRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                range === r
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{t(language, 'downloadReport')}</span>
          </button>

          <button
            type="button"
            onClick={handleShareReport}
            className="min-h-[42px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {shareFeedback && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {shareFeedback}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'adherenceRate')}
          </p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
            {stats.adherencePct}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'taken')}
          </p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.taken}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'missed')}
          </p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {stats.missed}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'skipped')}
          </p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {stats.skipped}
          </p>
        </div>
      </div>

      {/* Calendar + Selected Day Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              {monthTitle}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: calendarDays.startWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="h-11" />
            ))}
            {calendarDays.cells.map((cell) => {
              const isSelected = cell.dateStr === selectedDate;
              const statusStyle =
                cell.status === 'complete'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : cell.status === 'partial'
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    : cell.status === 'missed'
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`h-11 rounded-xl border text-xs font-mono tabular-nums font-semibold flex flex-col items-center justify-center transition-colors ${statusStyle} ${
                    isSelected ? 'ring-2 ring-sky-600 dark:ring-sky-400' : ''
                  }`}
                >
                  <span>{cell.dayNum}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              All taken
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
              Partial
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
              Missed
            </span>
          </div>
        </section>

        {/* Selected Date Activity */}
        <section className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Schedule for <span className="font-mono">{selectedDate}</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {selectedDaySlots.length} {selectedDaySlots.length === 1 ? 'dose' : 'doses'}
            </span>
          </div>

          {selectedDaySlots.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No scheduled medicines for {selectedDate}.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
              {selectedDaySlots.map((slot) => (
                <div
                  key={`${slot.medicine.id}-${slot.scheduledTime}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {slot.medicine.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        {formatTime12h(slot.scheduledTime)}
                      </span>{' '}
                      · {slot.medicine.dosage}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
                    {slot.effectiveStatus === 'taken' && (
                      <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        {t(language, 'taken')}
                      </span>
                    )}
                    {slot.effectiveStatus === 'missed' && (
                      <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                        <XCircle className="w-4 h-4" />
                        {t(language, 'missed')}
                      </span>
                    )}
                    {slot.effectiveStatus === 'skipped' && (
                      <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <SkipForward className="w-4 h-4" />
                        {t(language, 'skipped')}
                      </span>
                    )}
                    {(slot.effectiveStatus === 'upcoming' ||
                      slot.effectiveStatus === 'due' ||
                      slot.effectiveStatus === 'snoozed') && (
                      <span className="text-sky-700 dark:text-sky-400 capitalize">
                        {slot.effectiveStatus}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Recorded Log Entries */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-base font-display font-bold text-slate-900 dark:text-white mb-3">
          Recent Recorded Activity
        </h2>
        {history.length === 0 ? (
          <p className="py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
            Your recorded Taken, Skipped, and Snoozed actions will appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {history.slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {entry.medicineName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {entry.scheduledDate} · {formatTime12h(entry.scheduledTime)} · {entry.dosage}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold capitalize shrink-0 ${
                    entry.status === 'taken'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : entry.status === 'missed'
                        ? 'text-rose-600 dark:text-rose-400'
                        : entry.status === 'snoozed'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t(language, entry.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
