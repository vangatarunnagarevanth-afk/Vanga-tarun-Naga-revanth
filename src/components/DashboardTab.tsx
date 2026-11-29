import {
  Activity,
  AlarmClock,
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Droplets,
  MessageSquareHeart,
  Moon,
  NotebookPen,
  PackagePlus,
  Pill,
  Plus,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { DoseLog, DoseStatus, Medicine, UserProfile, WellnessLog } from '../types.ts';
import {
  buildDailyScheduleSlots,
  computeAdherenceStats,
  currentTimeHHMM,
  formatTime12h,
  todayDateStr,
} from '../utils/scheduleHelpers.ts';

interface DashboardTabProps {
  profile: UserProfile;
  medicines: Medicine[];
  history: DoseLog[];
  wellness: WellnessLog;
  onRecordDose: (medicine: Medicine, date: string, time: string, status: DoseStatus, snoozeMins?: number) => void;
  onUpdateWellness: (patch: Partial<WellnessLog>) => void;
  onOpenAddMedicine: () => void;
  onRequestRefill: (medicine: Medicine) => void;
  onNavigate: (tab: 'medicines' | 'history' | 'ai' | 'profile', subTarget?: string) => void;
}

const DAILY_WELLNESS_TIPS = [
  'Keep a glass of water next to your morning medicine organizer so you never take tablets dry.',
  'Consistent sleep and wake times help anchor your morning and bedtime medication routine.',
  'Take a 20-to-30 minute brisk walk after meals when cleared by your clinician to support circulation.',
  'Review medicine expiry dates and refill counts once every Sunday evening.',
];

export default function DashboardTab({
  profile,
  medicines,
  history,
  wellness,
  onRecordDose,
  onUpdateWellness,
  onOpenAddMedicine,
  onRequestRefill,
  onNavigate,
}: DashboardTabProps) {
  const lang = profile.language;
  const today = todayDateStr();
  const nowHHMM = currentTimeHHMM();
  const slots = buildDailyScheduleSlots(medicines, history, today);

  const takenCount = slots.filter((s) => s.effectiveStatus === 'taken').length;
  const missedSlots = slots.filter((s) => s.effectiveStatus === 'missed');
  const upcomingOrDueSlots = slots.filter(
    (s) => s.effectiveStatus === 'upcoming' || s.effectiveStatus === 'due' || s.effectiveStatus === 'snoozed'
  );
  const nextSlot =
    upcomingOrDueSlots.find((s) => s.scheduledTime >= nowHHMM || s.effectiveStatus === 'due' || s.effectiveStatus === 'snoozed') ||
    upcomingOrDueSlots[0] ||
    null;

  const lowStockMeds = medicines.filter(
    (m) => m.active && m.quantity < m.lowStockThreshold
  );

  const progressPct = slots.length > 0 ? Math.round((takenCount / slots.length) * 100) : 0;
  const weeklyStats = computeAdherenceStats(medicines, history, 7);

  const firstName = profile.name ? profile.name.split(' ')[0] : '';
  const tipIndex = new Date().getDate() % DAILY_WELLNESS_TIPS.length;
  const waterPct = Math.min(100, Math.round((wellness.waterMl / Math.max(500, profile.hydrationGoalMl)) * 100));

  const ringRadius = 36;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (progressPct / 100) * ringCirc;

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            {firstName ? `${t(lang, 'helloThere')}, ${firstName}` : t(lang, 'welcomeBack')}
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenAddMedicine}
          className="min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addMedicine')}</span>
        </button>
      </div>

      {/* Hero Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Progress & Next Dose Anchor Card */}
        <section className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'takenToday')}
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                  {takenCount}
                </span>
                <span className="text-lg font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  / {slots.length} doses
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                7-day adherence:{' '}
                <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {weeklyStats.adherencePct}%
                </span>
              </p>
            </div>

            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="text-emerald-500 transition-all duration-300"
                />
              </svg>
              <span className="absolute text-base font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {progressPct}%
              </span>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {nextSlot ? (
              <>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                    {t(lang, 'nextDose')}
                  </p>
                  <p className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white truncate">
                    {nextSlot.medicine.name} · {nextSlot.medicine.dosage}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    <span className="font-mono tabular-nums font-semibold">
                      {formatTime12h(nextSlot.scheduledTime)}
                    </span>{' '}
                    · {t(lang, nextSlot.medicine.instructions)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onRecordDose(nextSlot.medicine, today, nextSlot.scheduledTime, 'taken')
                    }
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>{t(lang, 'markTaken')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRecordDose(nextSlot.medicine, today, nextSlot.scheduledTime, 'snoozed', 15)
                    }
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    {t(lang, 'markSnooze')} 15m
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between w-full gap-4">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {t(lang, 'noUpcomingDose')}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('medicines', 'timing')}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                >
                  {t(lang, 'timingControl')} →
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Daily Health Summary & Wellness Card */}
        <section className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {t(lang, 'dailyHealthSummary')}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {waterPct}% goal
              </span>
            </div>

            {/* Hydration Row */}
            <div className="mt-4 p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {t(lang, 'hydration')}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {wellness.waterMl} / {profile.hydrationGoalMl} ml
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateWellness({ waterMl: wellness.waterMl + 250 })}
                  className="min-h-[36px] px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors"
                >
                  +250 ml
                </button>
              </div>
              <div className="mt-2.5 h-1.5 rounded-full bg-sky-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-600 dark:bg-sky-400 transition-all duration-300"
                  style={{ width: `${waterPct}%` }}
                />
              </div>
            </div>

            {/* Exercise & Sleep Check-ins */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onUpdateWellness({ exerciseDone: !wellness.exerciseDone })}
                className={`min-h-[56px] p-3 rounded-2xl border text-left transition-colors ${
                  wellness.exerciseDone
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Activity
                    className={`w-4 h-4 ${
                      wellness.exerciseDone
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {wellness.exerciseDone ? 'Done' : 'Log'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  {t(lang, 'exerciseGoal')} ({profile.exerciseGoalMins}m)
                </p>
              </button>

              <button
                type="button"
                onClick={() => onUpdateWellness({ sleepLogged: !wellness.sleepLogged })}
                className={`min-h-[56px] p-3 rounded-2xl border text-left transition-colors ${
                  wellness.sleepLogged
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Moon
                    className={`w-4 h-4 ${
                      wellness.sleepLogged
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {wellness.sleepLogged ? 'Ready' : 'Target'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  {t(lang, 'sleepTarget')} · {formatTime12h(profile.sleepTargetTime)}
                </p>
              </button>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {DAILY_WELLNESS_TIPS[tipIndex]}
            </p>
          </div>
        </section>
      </div>

      {/* Missed Dose & Low Stock Alerts */}
      {(missedSlots.length > 0 || lowStockMeds.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {missedSlots.length > 0 && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                  {t(lang, 'missedAlerts')} ({missedSlots.length})
                </p>
                <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">
                  {missedSlots
                    .map((s) => `${s.medicine.name} (${formatTime12h(s.scheduledTime)})`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          )}

          {lowStockMeds.length > 0 && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <Pill className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    {t(lang, 'lowStockAlert')} ({lowStockMeds.length})
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
                    Quantity has fallen below your threshold. Mark refilled once restocked.
                  </p>
                </div>
              </div>

              <div className="divide-y divide-amber-200/70 dark:divide-amber-900/60">
                {lowStockMeds.map((med) => (
                  <div
                    key={med.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-amber-950 dark:text-amber-100 truncate">
                        {med.name}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-amber-800 dark:text-amber-300">
                        {med.quantity} left · threshold &lt; {med.lowStockThreshold}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRequestRefill(med)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>{t(lang, 'markRefilled')}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Today's Medicine Schedule List */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {t(lang, 'todaySchedule')}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('medicines', 'timing')}
            className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
          >
            {t(lang, 'timingControl')} →
          </button>
        </div>

        {slots.length === 0 ? (
          <div className="py-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto mb-3">
              <Pill className="w-6 h-6" />
            </div>
            <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
              No medicines scheduled for today
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Add your prescribed medicines with dosage, meal instructions, and reminder times to start tracking today&apos;s routine.
            </p>
            <button
              type="button"
              onClick={onOpenAddMedicine}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'addMedicine')}</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {slots.map((slot) => {
              const statusColor =
                slot.effectiveStatus === 'taken'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : slot.effectiveStatus === 'missed'
                    ? 'text-rose-700 dark:text-rose-400'
                    : slot.effectiveStatus === 'skipped'
                      ? 'text-slate-500 dark:text-slate-400'
                      : slot.effectiveStatus === 'snoozed'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-sky-700 dark:text-sky-400';

              return (
                <div
                  key={`${slot.medicine.id}-${slot.scheduledTime}`}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {slot.medicine.photoDataUrl ? (
                      <img
                        src={slot.medicine.photoDataUrl}
                        alt={slot.medicine.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                        <Pill className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {slot.medicine.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTime12h(slot.scheduledTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{slot.medicine.dosage}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t(lang, slot.medicine.instructions)}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold capitalize ${statusColor}`}>
                          {t(lang, slot.effectiveStatus)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onRecordDose(slot.medicine, today, slot.scheduledTime, 'taken')
                      }
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        slot.effectiveStatus === 'taken'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t(lang, 'markTaken')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onRecordDose(slot.medicine, today, slot.scheduledTime, 'snoozed', 15)
                      }
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <AlarmClock className="w-3.5 h-3.5" />
                      <span>{t(lang, 'markSnooze')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onRecordDose(slot.medicine, today, slot.scheduledTime, 'skipped')
                      }
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                        slot.effectiveStatus === 'skipped'
                          ? 'border-slate-400 bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>{t(lang, 'markSkip')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* AI Assistant & Personal Notepad Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('ai')}
          className="p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-700 text-left flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <MessageSquareHeart className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-display font-bold text-slate-900 dark:text-white">
                {t(lang, 'askAssistant')}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Schedule help, food timing &amp; safe missed-dose guidance
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profile', 'notepad')}
          className="p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700 text-left flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <NotebookPen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-display font-bold text-slate-900 dark:text-white">
                {t(lang, 'openNotepad')}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Doctor instructions, symptoms &amp; appointment notes
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );
}
