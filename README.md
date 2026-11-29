import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api, setAuthToken } from './api/client.ts';
import AIAssistantTab from './components/AIAssistantTab.tsx';
import AppShell, { type NavTab } from './components/AppShell.tsx';
import AuthView from './components/AuthView.tsx';
import DashboardTab from './components/DashboardTab.tsx';
import HistoryTab from './components/HistoryTab.tsx';
import LowStockAlertModal from './components/LowStockAlertModal.tsx';
import MedicineFormModal from './components/MedicineFormModal.tsx';
import MedicinesTab from './components/MedicinesTab.tsx';
import ProfileTab from './components/ProfileTab.tsx';
import RefillModal from './components/RefillModal.tsx';
import ReminderModal from './components/ReminderModal.tsx';
import type {
  ActiveReminderAlert,
  ChatMessage,
  DoseLog,
  DoseStatus,
  HealthNote,
  LanguageCode,
  Medicine,
  ThemeMode,
  UserProfile,
  WellnessLog,
} from './types.ts';
import { playAlarmSound, sendBrowserNotification } from './utils/audioAndNotify.ts';
import {
  buildDailyScheduleSlots,
  currentTimeHHMM,
  isMedicineScheduledOnDate,
  todayDateStr,
} from './utils/scheduleHelpers.ts';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [guestTheme, setGuestTheme] = useState<ThemeMode>('light');
  const [guestLanguage, setGuestLanguage] = useState<LanguageCode>('en');

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [history, setHistory] = useState<DoseLog[]>([]);
  const [notes, setNotes] = useState<HealthNote[]>([]);
  const [wellness, setWellness] = useState<WellnessLog>({
    userId: '',
    date: todayDateStr(),
    waterMl: 0,
    exerciseDone: false,
    sleepLogged: false,
    updatedAt: new Date().toISOString(),
  });
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [medicinesSubTab, setMedicinesSubTab] = useState<'list' | 'timing'>('list');
  const [profileSection, setProfileSection] = useState<'profile' | 'notepad' | 'settings'>('profile');

  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [activeAlert, setActiveAlert] = useState<ActiveReminderAlert | null>(null);
  const [lowStockPopupMeds, setLowStockPopupMeds] = useState<Medicine[]>([]);
  const [refillTargetMed, setRefillTargetMed] = useState<Medicine | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const firedSlotKeysRef = useRef<Set<string>>(new Set());
  const alertedLowStockKeysRef = useRef<Set<string>>(new Set());

  const activeTheme: ThemeMode = profile ? profile.theme : guestTheme;

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [activeTheme]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }, []);

  const notifyLowStockMedicines = useCallback(
    (candidates: Medicine[], activeProfile?: UserProfile | null) => {
      const targetProfile = activeProfile ?? profile;
      const newlyLow = candidates.filter((m) => {
        if (!m.active || m.quantity >= m.lowStockThreshold) return false;
        const key = `${m.id}:${m.quantity}`;
        if (alertedLowStockKeysRef.current.has(key)) return false;
        alertedLowStockKeysRef.current.add(key);
        return true;
      });

      if (newlyLow.length === 0) return;

      const summary = newlyLow
        .map((m) => `${m.name} (${m.quantity} left, threshold < ${m.lowStockThreshold})`)
        .join(', ');

      sendBrowserNotification(
        newlyLow.length === 1 ? `Low Stock Alert: ${newlyLow[0].name}` : 'Low Stock Alert',
        newlyLow.length === 1
          ? `Only ${newlyLow[0].quantity} left (threshold < ${newlyLow[0].lowStockThreshold}). Tap Mark as Refilled once restocked.`
          : `${summary}.`
      );

      if (targetProfile && targetProfile.remindersEnabled) {
        playAlarmSound(
          targetProfile.alarmSound || 'gentle',
          targetProfile.vibrationEnabled,
          targetProfile.alarmVolume ?? 0.8
        );
      }

      setLowStockPopupMeds((prev) => {
        const byId = new Map(prev.map((m) => [m.id, m]));
        for (const med of newlyLow) {
          byId.set(med.id, med);
        }
        return Array.from(byId.values());
      });
    },
    [profile]
  );

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.bootstrap(todayDateStr());
      setProfile(data.profile);
      setMedicines(data.medicines);
      setHistory(data.history);
      setNotes(data.notes);
      setWellness(data.wellness);
      setChatHistory(data.chatHistory);
      notifyLowStockMedicines(data.medicines, data.profile);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load your health data.');
    } finally {
      setLoading(false);
    }
  }, [notifyLowStockMedicines]);

  function handleAuthenticated(nextToken: string, initialProfile: UserProfile) {
    setAuthToken(nextToken);
    setToken(nextToken);
    setProfile(initialProfile);
    loadBootstrap();
  }

  function handleLogout() {
    setAuthToken(null);
    setToken(null);
    setProfile(null);
    setMedicines([]);
    setHistory([]);
    setNotes([]);
    setChatHistory([]);
    setActiveAlert(null);
    setLowStockPopupMeds([]);
    setRefillTargetMed(null);
    firedSlotKeysRef.current.clear();
    alertedLowStockKeysRef.current.clear();
    setActiveTab('home');
  }

  async function handleUpdateProfile(patch: Partial<UserProfile>) {
    if (!profile) return;
    const optimistic = { ...profile, ...patch };
    setProfile(optimistic);
    const res = await api.updateProfile(patch);
    setProfile(res.profile);
  }

  async function handleSaveMedicine(
    payload: Omit<Medicine, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) {
    if (editingId) {
      const res = await api.updateMedicine(editingId, payload);
      setMedicines((prev) => prev.map((m) => (m.id === editingId ? res.medicine : m)));
      showToast(`${res.medicine.name} updated.`);
      if (res.medicine.active && res.medicine.quantity < res.medicine.lowStockThreshold) {
        notifyLowStockMedicines([res.medicine]);
      } else {
        setLowStockPopupMeds((prev) => prev.filter((m) => m.id !== res.medicine.id));
      }
    } else {
      const res = await api.createMedicine(payload);
      setMedicines((prev) => [...prev, res.medicine]);
      showToast(`${res.medicine.name} added to your schedule.`);
      if (res.medicine.active && res.medicine.quantity < res.medicine.lowStockThreshold) {
        notifyLowStockMedicines([res.medicine]);
      }
    }
  }

  async function handleDeleteMedicine(id: string) {
    await api.deleteMedicine(id);
    setMedicines((prev) => prev.filter((m) => m.id !== id));
    setLowStockPopupMeds((prev) => prev.filter((m) => m.id !== id));
    showToast('Medicine removed.');
  }

  async function handleQuickUpdateTimes(med: Medicine, nextTimes: string[]) {
    const res = await api.updateMedicine(med.id, { times: nextTimes });
    setMedicines((prev) => prev.map((m) => (m.id === med.id ? res.medicine : m)));
    showToast('Reminder times updated.');
  }

  async function handleResetAllMedicineSounds() {
    const customMeds = medicines.filter((m) => m.alarmSound && m.alarmSound !== 'default');
    if (customMeds.length === 0) return;
    const updatedList = await Promise.all(
      customMeds.map((m) => api.updateMedicine(m.id, { alarmSound: 'default' }))
    );
    const updatedById = new Map(updatedList.map((r) => [r.medicine.id, r.medicine]));
    setMedicines((prev) => prev.map((m) => updatedById.get(m.id) || m));
    showToast('All medicines now use your global default alarm sound.');
  }

  async function handleConfirmRefill(
    medicine: Medicine,
    payload: { mode: 'add' | 'set'; amount: number }
  ) {
    const res = await api.refillMedicine(medicine.id, payload);
    setMedicines((prev) => prev.map((m) => (m.id === medicine.id ? res.medicine : m)));

    for (const key of Array.from(alertedLowStockKeysRef.current)) {
      if (key.startsWith(`${medicine.id}:`)) {
        alertedLowStockKeysRef.current.delete(key);
      }
    }

    setLowStockPopupMeds((prev) =>
      res.medicine.quantity < res.medicine.lowStockThreshold
        ? prev.map((m) => (m.id === medicine.id ? res.medicine : m))
        : prev.filter((m) => m.id !== medicine.id)
    );
    setRefillTargetMed(null);
    showToast(`Refilled ${res.medicine.name} — ${res.medicine.quantity} units now in stock.`);
  }

  async function handleRecordDose(
    medicine: Medicine,
    scheduledDate: string,
    scheduledTime: string,
    status: DoseStatus,
    snoozeMins?: number
  ) {
    const snoozeUntil =
      status === 'snoozed' && snoozeMins
        ? new Date(Date.now() + snoozeMins * 60_000).toISOString()
        : null;

    const res = await api.recordDose({
      medicineId: medicine.id,
      scheduledDate,
      scheduledTime,
      status,
      snoozeUntil,
    });

    setMedicines((prev) => prev.map((m) => (m.id === medicine.id ? res.medicine : m)));
    setHistory((prev) => {
      const filtered = prev.filter(
        (h) =>
          !(
            h.medicineId === medicine.id &&
            h.scheduledDate === scheduledDate &&
            h.scheduledTime === scheduledTime
          )
      );
      return [res.log, ...filtered];
    });

    if (status === 'taken') {
      showToast(`Marked ${medicine.name} as taken.`);
      if (res.medicine.active && res.medicine.quantity < res.medicine.lowStockThreshold) {
        notifyLowStockMedicines([res.medicine]);
      }
    } else if (status === 'snoozed') {
      showToast(`Snoozed ${medicine.name} for ${snoozeMins || 15} minutes.`);
    } else if (status === 'skipped') {
      showToast(`Skipped ${medicine.name}.`);
    }
  }

  async function handleUpdateWellness(patch: Partial<WellnessLog>) {
    const res = await api.updateWellness({ ...patch, date: todayDateStr() });
    setWellness(res.wellness);
  }

  const getEffectiveSound = useCallback(
    (med: Medicine) =>
      med.alarmSound && med.alarmSound !== 'default'
        ? med.alarmSound
        : profile?.alarmSound || 'gentle',
    [profile?.alarmSound]
  );

  const handleTestAlert = useCallback(() => {
    if (!profile) return;
    const sampleMed: Medicine = medicines[0] || {
      id: '__preview__',
      userId: profile.userId,
      name: 'Sample Morning Dose',
      photoDataUrl: '',
      dosage: '1 tablet',
      quantity: 30,
      lowStockThreshold: 5,
      type: 'tablet',
      startDate: todayDateStr(),
      endDate: '',
      frequency: 'daily',
      customDays: [0, 1, 2, 3, 4, 5, 6],
      times: [currentTimeHHMM()],
      instructions: 'after_food',
      alarmSound: 'default',
      notes: 'Preview of your time alert sound and reminder modal',
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const sound = getEffectiveSound(sampleMed);
    playAlarmSound(sound, profile.vibrationEnabled, profile.alarmVolume ?? 0.8);
    sendBrowserNotification(
      `Time Alert Test: ${sampleMed.name}`,
      `${sampleMed.dosage} · ${sampleMed.instructions.replace('_', ' ')}`
    );
    setActiveAlert({
      medicine: sampleMed,
      scheduledDate: todayDateStr(),
      scheduledTime: sampleMed.times[0] || currentTimeHHMM(),
    });
  }, [profile, medicines, getEffectiveSound]);

  // Repeat alert chime according to profile.alarmRepeat while ReminderModal is open
  useEffect(() => {
    if (!activeAlert || !profile) return;
    const repeatCount = profile.alarmRepeat ?? 2;
    if (repeatCount <= 1) return;

    let ringsLeft = repeatCount - 1;
    const sound = getEffectiveSound(activeAlert.medicine);
    const interval = setInterval(() => {
      if (ringsLeft <= 0) {
        clearInterval(interval);
        return;
      }
      ringsLeft -= 1;
      playAlarmSound(sound, profile.vibrationEnabled, profile.alarmVolume ?? 0.8);
    }, 3500);

    return () => clearInterval(interval);
  }, [activeAlert, profile, getEffectiveSound]);

  // Real-Time Reminder Engine (15-second tick)
  useEffect(() => {
    if (!token || !profile?.remindersEnabled) return;

    const checkReminders = () => {
      if (activeAlert) return;
      const today = todayDateStr();
      const nowHHMM = currentTimeHHMM();
      const nowMs = Date.now();

      // 1. Check snoozed alerts ready to re-fire
      for (const log of history) {
        if (log.scheduledDate !== today || log.status !== 'snoozed' || !log.snoozeUntil) continue;
        const snoozeMs = Date.parse(log.snoozeUntil);
        if (!Number.isNaN(snoozeMs) && nowMs >= snoozeMs) {
          const snoozeKey = `snooze:${log.id}:${log.snoozeUntil}`;
          if (firedSlotKeysRef.current.has(snoozeKey)) continue;
          const med = medicines.find((m) => m.id === log.medicineId && m.active);
          if (!med) continue;
          firedSlotKeysRef.current.add(snoozeKey);
          playAlarmSound(
            getEffectiveSound(med),
            profile.vibrationEnabled,
            profile.alarmVolume ?? 0.8
          );
          sendBrowserNotification(
            `Snoozed reminder: ${med.name}`,
            `${med.dosage} — Time to take your medicine.`
          );
          setActiveAlert({
            medicine: med,
            scheduledDate: today,
            scheduledTime: log.scheduledTime,
            isSnoozeFollowUp: true,
          });
          return;
        }
      }

      // 2. Check due scheduled slots matching current HH:MM
      for (const med of medicines) {
        if (!isMedicineScheduledOnDate(med, today)) continue;
        for (const time of med.times) {
          if (time !== nowHHMM) continue;
          const slotKey = `${today}:${med.id}:${time}`;
          if (firedSlotKeysRef.current.has(slotKey)) continue;

          const existingLog = history.find(
            (h) =>
              h.medicineId === med.id &&
              h.scheduledDate === today &&
              h.scheduledTime === time
          );
          if (existingLog) continue;

          firedSlotKeysRef.current.add(slotKey);
          playAlarmSound(
            getEffectiveSound(med),
            profile.vibrationEnabled,
            profile.alarmVolume ?? 0.8
          );
          sendBrowserNotification(
            `Medicine time: ${med.name}`,
            `${med.dosage} · ${med.instructions.replace('_', ' ')}`
          );
          setActiveAlert({
            medicine: med,
            scheduledDate: today,
            scheduledTime: time,
          });
          return;
        }
      }
    };

    checkReminders();
    const timer = setInterval(checkReminders, 15_000);
    return () => clearInterval(timer);
  }, [token, profile, medicines, history, activeAlert, getEffectiveSound]);

  if (!token) {
    return (
      <AuthView
        theme={guestTheme}
        language={guestLanguage}
        onToggleTheme={() => setGuestTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onChangeLanguage={setGuestLanguage}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (loading && !profile) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-sky-600 dark:text-sky-400 mb-3" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading your MediCare AI dashboard...
        </p>
      </div>
    );
  }

  if (!profile || loadError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 mb-3">
          {loadError || 'Unable to load account data.'}
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadBootstrap}
            className="min-h-[44px] px-5 rounded-xl bg-sky-600 text-white text-sm font-semibold"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const todaySlots = buildDailyScheduleSlots(medicines, history, todayDateStr());
  const missedCount = todaySlots.filter((s) => s.effectiveStatus === 'missed').length;
  const lowStockCount = medicines.filter((m) => m.active && m.quantity < m.lowStockThreshold).length;
  const unreadAlertCount = missedCount + lowStockCount;

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'medicines') setMedicinesSubTab('list');
          if (tab === 'profile') setProfileSection('profile');
        }}
        profile={profile}
        onToggleTheme={() =>
          handleUpdateProfile({ theme: profile.theme === 'light' ? 'dark' : 'light' })
        }
        onChangeLanguage={(lang) => handleUpdateProfile({ language: lang })}
        onOpenAddMedicine={() => {
          setEditingMedicine(null);
          setMedModalOpen(true);
        }}
        unreadAlertCount={unreadAlertCount}
      >
        {toastMsg && (
          <div
            role="status"
            className="mb-4 px-4 py-3 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-semibold"
          >
            {toastMsg}
          </div>
        )}

        {activeTab === 'home' && (
          <DashboardTab
            profile={profile}
            medicines={medicines}
            history={history}
            wellness={wellness}
            onRecordDose={handleRecordDose}
            onUpdateWellness={handleUpdateWellness}
            onOpenAddMedicine={() => {
              setEditingMedicine(null);
              setMedModalOpen(true);
            }}
            onRequestRefill={(med) => setRefillTargetMed(med)}
            onNavigate={(tab, subTarget) => {
              setActiveTab(tab);
              if (tab === 'medicines' && subTarget === 'timing') setMedicinesSubTab('timing');
              if (tab === 'profile' && subTarget === 'notepad') setProfileSection('notepad');
            }}
          />
        )}

        {activeTab === 'medicines' && (
          <MedicinesTab
            medicines={medicines}
            profile={profile}
            language={profile.language}
            initialSubTab={medicinesSubTab}
            onOpenAdd={() => {
              setEditingMedicine(null);
              setMedModalOpen(true);
            }}
            onOpenEdit={(med) => {
              setEditingMedicine(med);
              setMedModalOpen(true);
            }}
            onRequestRefill={(med) => setRefillTargetMed(med)}
            onDelete={handleDeleteMedicine}
            onQuickUpdateTimes={handleQuickUpdateTimes}
            onUpdateProfile={handleUpdateProfile}
            onTestAlert={handleTestAlert}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            medicines={medicines}
            history={history}
            language={profile.language}
          />
        )}

        {activeTab === 'ai' && (
          <AIAssistantTab
            messages={chatHistory}
            onMessagesChange={setChatHistory}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            profile={profile}
            medicines={medicines}
            notes={notes}
            initialSection={profileSection}
            onUpdateProfile={handleUpdateProfile}
            onResetMedicineSounds={handleResetAllMedicineSounds}
            onNotesChange={setNotes}
            onRestoreComplete={loadBootstrap}
            onTestAlert={handleTestAlert}
            onLogout={handleLogout}
          />
        )}
      </AppShell>

      <MedicineFormModal
        open={medModalOpen}
        editingMedicine={editingMedicine}
        language={profile.language}
        globalAlarmSound={profile.alarmSound}
        alarmVolume={profile.alarmVolume ?? 0.8}
        vibrationEnabled={profile.vibrationEnabled}
        onClose={() => setMedModalOpen(false)}
        onSave={handleSaveMedicine}
      />

      <ReminderModal
        alert={activeAlert}
        language={profile.language}
        onTaken={async () => {
          if (!activeAlert) return;
          const target = activeAlert;
          setActiveAlert(null);
          if (target.medicine.id === '__preview__') {
            showToast('Time alert preview completed.');
            return;
          }
          await handleRecordDose(target.medicine, target.scheduledDate, target.scheduledTime, 'taken');
        }}
        onSkip={async () => {
          if (!activeAlert) return;
          const target = activeAlert;
          setActiveAlert(null);
          if (target.medicine.id === '__preview__') return;
          await handleRecordDose(target.medicine, target.scheduledDate, target.scheduledTime, 'skipped');
        }}
        onSnooze={async (mins) => {
          if (!activeAlert) return;
          const target = activeAlert;
          setActiveAlert(null);
          if (target.medicine.id === '__preview__') {
            showToast(`Preview snooze (${mins}m) tested.`);
            return;
          }
          await handleRecordDose(
            target.medicine,
            target.scheduledDate,
            target.scheduledTime,
            'snoozed',
            mins
          );
        }}
        onDismiss={() => setActiveAlert(null)}
      />

      <LowStockAlertModal
        medicines={lowStockPopupMeds}
        language={profile.language}
        onMarkRefilled={(med) => {
          setLowStockPopupMeds((prev) => prev.filter((m) => m.id !== med.id));
          setRefillTargetMed(med);
        }}
        onDismiss={() => setLowStockPopupMeds([])}
      />

      <RefillModal
        medicine={refillTargetMed}
        language={profile.language}
        onClose={() => setRefillTargetMed(null)}
        onConfirm={handleConfirmRefill}
      />
    </>
  );
}
