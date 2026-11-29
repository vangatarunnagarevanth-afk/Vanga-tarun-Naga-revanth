import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Clock,
  Edit3,
  PackagePlus,
  Pill,
  Plus,
  Search,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Trash2,
  Volume2,
} from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { AlarmSound, LanguageCode, Medicine, UserProfile } from '../types.ts';
import {
  ALARM_SOUND_ASSETS,
  ALARM_SOUND_LABELS,
  playAlarmSound,
  resolveEffectiveAlarmSound,
} from '../utils/audioAndNotify.ts';
import { formatTime12h, getTimePeriod, type TimePeriod } from '../utils/scheduleHelpers.ts';

interface MedicinesTabProps {
  medicines: Medicine[];
  profile: UserProfile;
  language: LanguageCode;
  initialSubTab?: 'list' | 'timing';
  onOpenAdd: () => void;
  onOpenEdit: (med: Medicine) => void;
  onRequestRefill: (med: Medicine) => void;
  onDelete: (id: string) => Promise<void>;
  onQuickUpdateTimes: (med: Medicine, nextTimes: string[]) => Promise<void>;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onTestAlert: () => void;
}

const PERIODS: {
  id: TimePeriod;
  range: string;
  icon: typeof Sunrise;
}[] = [
  { id: 'morning', range: '05:00 – 11:59', icon: Sunrise },
  { id: 'afternoon', range: '12:00 – 16:59', icon: Sun },
  { id: 'evening', range: '17:00 – 20:59', icon: Sunset },
  { id: 'night', range: '21:00 – 04:59', icon: Moon },
];

export default function MedicinesTab({
  medicines,
  profile,
  language,
  initialSubTab = 'list',
  onOpenAdd,
  onOpenEdit,
  onRequestRefill,
  onDelete,
  onQuickUpdateTimes,
  onUpdateProfile,
  onTestAlert,
}: MedicinesTabProps) {
  const [subTab, setSubTab] = useState<'list' | 'timing'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingSlotKey, setEditingSlotKey] = useState<string | null>(null);
  const [slotTimeInput, setSlotTimeInput] = useState('');

  const filteredMeds = medicines.filter((m) =>
    `${m.name} ${m.dosage} ${m.type}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  // Build flat timing entries across active medicines
  const timingEntries = medicines
    .filter((m) => m.active)
    .flatMap((m) =>
      m.times.map((time) => ({
        medicine: m,
        time,
        period: getTimePeriod(time),
      }))
    )
    .sort((a, b) => a.time.localeCompare(b.time));

  async function handleConfirmDelete(id: string) {
    setDeletingId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSaveInlineTime(med: Medicine, oldTime: string) {
    if (!/^\d{2}:\d{2}$/.test(slotTimeInput)) return;
    const nextTimes = Array.from(
      new Set(med.times.map((tm) => (tm === oldTime ? slotTimeInput : tm)))
    ).sort();
    await onQuickUpdateTimes(med, nextTimes);
    setEditingSlotKey(null);
  }

  async function handleRemoveSlotTime(med: Medicine, targetTime: string) {
    if (med.times.length <= 1) {
      onOpenEdit(med);
      return;
    }
    const nextTimes = med.times.filter((tm) => tm !== targetTime);
    await onQuickUpdateTimes(med, nextTimes);
  }

  return (
    <div className="space-y-6">
      {/* Header + Segmented View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'list'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t(language, 'myMedicines')} ({medicines.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('timing')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'timing'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t(language, 'timingControl')}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenAdd}
          className="min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t(language, 'addMedicine')}</span>
        </button>
      </div>

      {subTab === 'list' ? (
        <>
          {medicines.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicines by name, dosage, or type..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          )}

          {filteredMeds.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto mb-3">
                <Pill className="w-6 h-6" />
              </div>
              <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                {medicines.length === 0 ? 'No medicines added yet' : 'No matching medicines'}
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {medicines.length === 0
                  ? 'Add medicine details, photo, stock quantity, dates, and reminder times.'
                  : 'Try another search keyword or add a new prescription.'}
              </p>
              {medicines.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenAdd}
                  className="mt-4 min-h-[44px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t(language, 'addMedicine')}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMeds.map((med) => {
                const isLow = med.active && med.quantity < med.lowStockThreshold;
                const confirming = confirmDeleteId === med.id;

                return (
                  <article
                    key={med.id}
                    className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      {med.photoDataUrl ? (
                        <img
                          src={med.photoDataUrl}
                          alt={med.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                          <Pill className="w-6 h-6" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white truncate">
                            {med.name}
                          </h3>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              med.active
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {med.active ? 'Active' : 'Paused'}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          {med.dosage} · {t(language, med.type)} · {t(language, med.instructions)}
                        </p>

                        <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {med.times.map(formatTime12h).join(' · ')}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>{t(language, med.frequency)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Stock: {med.quantity}
                          </span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() =>
                              playAlarmSound(
                                resolveEffectiveAlarmSound(med.alarmSound, profile.alarmSound),
                                profile.vibrationEnabled,
                                profile.alarmVolume
                              )
                            }
                            title="Preview medicine alarm sound"
                            className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:underline font-medium"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>
                              {med.alarmSound && med.alarmSound !== 'default'
                                ? `${ALARM_SOUND_LABELS[med.alarmSound]} (Custom)`
                                : `${ALARM_SOUND_LABELS[profile.alarmSound]} (Global)`}
                            </span>
                          </button>
                          {isLow && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-semibold inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                {t(language, 'refillSoon')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {med.startDate}
                        {med.endDate ? ` → ${med.endDate}` : ''}
                      </span>

                      {confirming ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === med.id}
                            onClick={() => handleConfirmDelete(med.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                          >
                            {deletingId === med.id ? 'Removing...' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isLow && (
                            <button
                              type="button"
                              onClick={() => onRequestRefill(med)}
                              className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              <span>{t(language, 'markRefilled')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEdit(med)}
                            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(med.id)}
                            aria-label={`Delete ${med.name}`}
                            className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Timing Control Dashboard + Time Alert Sound Settings */
        <div className="space-y-5">
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Volume2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    Time Alert &amp; Sound Settings
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose your alert chime, volume, and repeat rings when a scheduled time arrives.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onTestAlert}
                className="min-h-[40px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors self-start sm:self-auto shrink-0"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Test Time Alert</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Alert Sound
                </label>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Global Default Alert Sound"
                    value={profile.alarmSound}
                    onChange={(e) => onUpdateProfile({ alarmSound: e.target.value as AlarmSound })}
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {ALARM_SOUND_ASSETS.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.label} — {asset.description}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      playAlarmSound(
                        profile.alarmSound,
                        profile.vibrationEnabled,
                        profile.alarmVolume
                      )
                    }
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                  >
                    Preview
                  </button>
                </div>
              </div>

              <div className="md:col-span-4">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Alert Volume
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {Math.round((profile.alarmVolume ?? 0.8) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={Math.round((profile.alarmVolume ?? 0.8) * 100)}
                  onChange={(e) =>
                    onUpdateProfile({ alarmVolume: Number(e.target.value) / 100 })
                  }
                  className="w-full h-10 accent-sky-600 cursor-pointer"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Repeat Rings
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  {([1, 2, 3] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => onUpdateProfile({ alarmRepeat: count })}
                      className={`min-h-[34px] rounded-lg text-xs font-mono font-semibold transition-colors ${
                        (profile.alarmRepeat ?? 2) === count
                          ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {count}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PERIODS.map((p) => {
            const PeriodIcon = p.icon;
            const items = timingEntries.filter((entry) => entry.period === p.id);

            return (
              <section
                key={p.id}
                className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center">
                      <PeriodIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                        {t(language, p.id)}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {p.range}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {items.length} {items.length === 1 ? 'dose' : 'doses'}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                    No reminders scheduled for {t(language, p.id).toLowerCase()}.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                    {items.map((item) => {
                      const slotKey = `${item.medicine.id}-${item.time}`;
                      const isEditing = editingSlotKey === slotKey;

                      return (
                        <div
                          key={slotKey}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.medicine.name}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {item.medicine.dosage} · {t(language, item.medicine.instructions)} ·{' '}
                              {item.medicine.alarmSound && item.medicine.alarmSound !== 'default'
                                ? `${ALARM_SOUND_LABELS[item.medicine.alarmSound]} (Custom)`
                                : `${ALARM_SOUND_LABELS[profile.alarmSound]} (Global)`}
                            </p>
                          </div>

                          {isEditing ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="time"
                                value={slotTimeInput}
                                onChange={(e) => setSlotTimeInput(e.target.value)}
                                className="min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlineTime(item.medicine, item.time)}
                                className="min-h-[36px] px-2.5 rounded-lg bg-sky-600 text-white text-xs font-semibold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSlotKey(null)}
                                className="min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSlotKey(slotKey);
                                  setSlotTimeInput(item.time);
                                }}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <Clock className="w-3 h-3" />
                                <span>{formatTime12h(item.time)}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveSlotTime(item.medicine, item.time)}
                                aria-label="Delete reminder time"
                                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}
