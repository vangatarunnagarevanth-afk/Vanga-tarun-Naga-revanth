import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  Camera,
  Check,
  Download,
  Edit3,
  LogOut,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { api } from '../api/client.ts';
import { LANGUAGE_LABELS, t } from '../i18n/translations.ts';
import type {
  AlarmSound,
  HealthNote,
  LanguageCode,
  Medicine,
  NoteCategory,
  UserProfile,
} from '../types.ts';
import {
  ALARM_SOUND_ASSETS,
  getBrowserNotificationPermission,
  playAlarmSound,
  requestBrowserNotificationPermission,
  resizeImageFileToDataUrl,
} from '../utils/audioAndNotify.ts';

interface ProfileTabProps {
  profile: UserProfile;
  medicines?: Medicine[];
  notes: HealthNote[];
  initialSection?: 'profile' | 'notepad' | 'settings';
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onResetMedicineSounds?: () => Promise<void>;
  onNotesChange: (next: HealthNote[]) => void;
  onRestoreComplete: () => Promise<void>;
  onTestAlert: () => void;
  onLogout: () => void;
}

const NOTE_CATEGORY_LABELS: Record<NoteCategory, string> = {
  health_update: 'Daily Health Update',
  doctor_instruction: 'Doctor Instruction',
  appointment: 'Appointment Note',
};

export default function ProfileTab({
  profile,
  medicines = [],
  notes,
  initialSection = 'profile',
  onUpdateProfile,
  onResetMedicineSounds,
  onNotesChange,
  onRestoreComplete,
  onTestAlert,
  onLogout,
}: ProfileTabProps) {
  const lang = profile.language;
  const [section, setSection] = useState<'profile' | 'notepad' | 'settings'>(initialSection);
  const [resettingSounds, setResettingSounds] = useState(false);

  const customSoundMedsCount = medicines.filter(
    (m) => m.alarmSound && m.alarmSound !== 'default'
  ).length;
  const defaultSoundMedsCount = medicines.length - customSoundMedsCount;
  const activeSoundAsset =
    ALARM_SOUND_ASSETS.find((a) => a.id === profile.alarmSound) || ALARM_SOUND_ASSETS[0];

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  // Profile Form State
  const [name, setName] = useState(profile.name);
  const [age, setAge] = useState(profile.age);
  const [email, setEmail] = useState(profile.email);
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.photoDataUrl);
  const [ecName, setEcName] = useState(profile.emergencyContact.name);
  const [ecRelation, setEcRelation] = useState(profile.emergencyContact.relation);
  const [ecPhone, setEcPhone] = useState(profile.emergencyContact.phone);
  const [bloodGroup, setBloodGroup] = useState(profile.healthInfo.bloodGroup);
  const [allergies, setAllergies] = useState(profile.healthInfo.allergies);
  const [conditions, setConditions] = useState(profile.healthInfo.conditions);
  const [doctorName, setDoctorName] = useState(profile.healthInfo.doctorName);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  useEffect(() => {
    setName(profile.name);
    setAge(profile.age);
    setEmail(profile.email);
    setPhotoDataUrl(profile.photoDataUrl);
    setEcName(profile.emergencyContact.name);
    setEcRelation(profile.emergencyContact.relation);
    setEcPhone(profile.emergencyContact.phone);
    setBloodGroup(profile.healthInfo.bloodGroup);
    setAllergies(profile.healthInfo.allergies);
    setConditions(profile.healthInfo.conditions);
    setDoctorName(profile.healthInfo.doctorName);
  }, [profile]);

  // Notepad State
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('health_update');
  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteSearch, setNoteSearch] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  // Notification & Backup State
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [backupMessage, setBackupMessage] = useState('');
  const [backupError, setBackupError] = useState('');

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImageFileToDataUrl(file, 320);
    setPhotoDataUrl(dataUrl);
    await onUpdateProfile({ photoDataUrl: dataUrl });
  }

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileSavedMsg('');
    try {
      await onUpdateProfile({
        name,
        age,
        email,
        photoDataUrl,
        emergencyContact: { name: ecName, relation: ecRelation, phone: ecPhone },
        healthInfo: { bloodGroup, allergies, conditions, doctorName },
      });
      setProfileSavedMsg('Personal profile and health info saved.');
      setTimeout(() => setProfileSavedMsg(''), 3000);
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteContent.trim() || noteBusy) return;
    setNoteBusy(true);
    try {
      if (editingNoteId) {
        const res = await api.updateNote(editingNoteId, {
          title: noteTitle.trim() || NOTE_CATEGORY_LABELS[noteCategory],
          category: noteCategory,
          content: noteContent.trim(),
        });
        onNotesChange(notes.map((n) => (n.id === editingNoteId ? res.note : n)));
        setEditingNoteId(null);
      } else {
        const res = await api.createNote({
          title: noteTitle.trim() || NOTE_CATEGORY_LABELS[noteCategory],
          category: noteCategory,
          content: noteContent.trim(),
        });
        onNotesChange([res.note, ...notes]);
      }
      setNoteTitle('');
      setNoteContent('');
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleDeleteNote(id: string) {
    await api.deleteNote(id);
    onNotesChange(notes.filter((n) => n.id !== id));
    if (editingNoteId === id) {
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteContent('');
    }
  }

  function startEditNote(note: HealthNote) {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteCategory(note.category);
    setNoteContent(note.content);
  }

  const filteredNotes = notes.filter((n) =>
    `${n.title} ${n.content} ${NOTE_CATEGORY_LABELS[n.category]}`
      .toLowerCase()
      .includes(noteSearch.trim().toLowerCase())
  );

  async function handleEnableNotifications() {
    const res = await requestBrowserNotificationPermission();
    setNotifPerm(res);
  }

  async function handleExportBackup() {
    setBackupError('');
    setBackupMessage('');
    try {
      const payload = await api.exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `medicare-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupMessage('Backup JSON downloaded.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Export failed.');
    }
  }

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    setBackupMessage('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await api.restoreBackup(parsed);
      await onRestoreComplete();
      setBackupMessage('Health data restored successfully.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Sub-Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSection('profile')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              section === 'profile'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Profile &amp; Health
          </button>
          <button
            type="button"
            onClick={() => setSection('notepad')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              section === 'notepad'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t(lang, 'openNotepad')} ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('settings')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              section === 'settings'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Alerts &amp; Backup
          </button>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="min-h-[42px] px-4 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>{t(lang, 'logout')}</span>
        </button>
      </div>

      {section === 'profile' && (
        <form
          onSubmit={handleProfileSubmit}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6"
        >
          {/* Avatar Header */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <label className="relative w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-sky-50 dark:bg-sky-950 flex items-center justify-center cursor-pointer overflow-hidden shrink-0 group">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt={name || 'Profile avatar'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-display font-bold text-sky-700 dark:text-sky-300">
                  {(name || 'U').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-5 h-5" />
              </span>
              <input type="file" accept="image/*" onChange={handleAvatarUpload} className="sr-only" />
            </label>

            <div>
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                {name || 'Your Personal Profile'}
              </h2>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                Verified Mobile: {profile.mobile}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Tap avatar to upload a profile photo.
              </p>
            </div>
          </div>

          {profileSavedMsg && (
            <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{profileSavedMsg}</span>
            </div>
          )}

          {/* Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter full name"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Age
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g. 42"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Blood Group
              </label>
              <input
                type="text"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                placeholder="e.g. O+"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-3">
              Emergency Contact Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Name
                </label>
                <input
                  type="text"
                  value={ecName}
                  onChange={(e) => setEcName(e.target.value)}
                  placeholder="Family member / caregiver"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Relationship
                </label>
                <input
                  type="text"
                  value={ecRelation}
                  onChange={(e) => setEcRelation(e.target.value)}
                  placeholder="e.g. Spouse / Daughter"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Emergency Phone
                </label>
                <input
                  type="tel"
                  value={ecPhone}
                  onChange={(e) => setEcPhone(e.target.value)}
                  placeholder="+91 98765 00000"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Personal Health Info */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-3">
              Personal Health Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Primary Physician
                </label>
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="Dr. Name"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Known Allergies
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g. Penicillin, Peanuts"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ongoing Conditions
                </label>
                <input
                  type="text"
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  placeholder="e.g. Hypertension"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Default Global Alarm Sound */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-1">
              Global Default Alarm Sound
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Select the default ringtone applied globally to medicines without a custom alert sound.
            </p>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-xl">
              <select
                aria-label="Global Default Alarm Sound"
                value={profile.alarmSound}
                onChange={(e) => onUpdateProfile({ alarmSound: e.target.value as AlarmSound })}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              >
                <Volume2 className="w-4 h-4" />
                <span>Preview Sound</span>
              </button>
            </div>
            {medicines.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {defaultSoundMedsCount}{' '}
                  {defaultSoundMedsCount === 1 ? 'medicine uses' : 'medicines use'} global default (
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {activeSoundAsset.label}
                  </span>
                  ) · {customSoundMedsCount} custom
                </span>
                {customSoundMedsCount > 0 && onResetMedicineSounds && (
                  <button
                    type="button"
                    disabled={resettingSounds}
                    onClick={async () => {
                      setResettingSounds(true);
                      try {
                        await onResetMedicineSounds();
                      } finally {
                        setResettingSounds(false);
                      }
                    }}
                    className="font-semibold text-sky-700 dark:text-sky-400 hover:underline disabled:opacity-50"
                  >
                    {resettingSounds ? 'Applying...' : 'Apply global default to all medicines'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={profileSaving}
              className="min-h-[46px] px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {profileSaving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {section === 'notepad' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Note Editor */}
          <form
            onSubmit={handleSaveNote}
            className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 self-start"
          >
            <div className="flex items-center gap-2">
              <NotebookPen className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {editingNoteId ? 'Edit Health Note' : 'New Health Note'}
              </h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as NoteCategory)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {(Object.keys(NOTE_CATEGORY_LABELS) as NoteCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {NOTE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Title
              </label>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g. Cardiology Follow-up"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Details
              </label>
              <textarea
                rows={5}
                required
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Record daily health updates, doctor instructions, blood pressure readings, or appointment questions..."
                className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center gap-2">
              {editingNoteId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(null);
                    setNoteTitle('');
                    setNoteContent('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={noteBusy || !noteContent.trim()}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{editingNoteId ? 'Update Note' : 'Save Note'}</span>
              </button>
            </div>
          </form>

          {/* Saved Notes List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="Search saved notes..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {filteredNotes.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {notes.length === 0
                    ? 'No personal notes saved yet. Add doctor instructions or daily health updates.'
                    : 'No notes match your search.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredNotes.map((note) => (
                  <article
                    key={note.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                          {NOTE_CATEGORY_LABELS[note.category]} ·{' '}
                          <span className="font-mono text-slate-500 dark:text-slate-400 font-normal">
                            {new Date(note.updatedAt).toLocaleDateString()}
                          </span>
                        </p>
                        <h3 className="mt-0.5 text-sm font-display font-bold text-slate-900 dark:text-white">
                          {note.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditNote(note)}
                          aria-label="Edit note"
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note.id)}
                          aria-label="Delete note"
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {note.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Reminders, Sound & Wellness Goals */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Notification &amp; Alarm Preferences
            </h2>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Browser Notifications
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Status: <span className="capitalize font-semibold">{notifPerm}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="min-h-[40px] px-3.5 rounded-xl border border-sky-600 dark:border-sky-500 text-sky-700 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-sky-50 dark:hover:bg-sky-950/50"
              >
                <Bell className="w-4 h-4" />
                <span>{notifPerm === 'granted' ? 'Granted' : 'Enable Alerts'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Scheduled Reminders Active
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Trigger automatic sound &amp; alert modals when doses are due
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.remindersEnabled}
                onClick={() => onUpdateProfile({ remindersEnabled: !profile.remindersEnabled })}
                className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 ${
                  profile.remindersEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    profile.remindersEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div>
              <label
                htmlFor="settings-global-alarm-sound"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Global Default Alarm Sound
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                Applies globally to all medicines set to Global Default. You can also set a unique sound per medicine.
              </p>
              <div className="flex items-center gap-2">
                <select
                  id="settings-global-alarm-sound"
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
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Preview</span>
                </button>
              </div>
              {medicines.length > 0 && customSoundMedsCount > 0 && onResetMedicineSounds && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {customSoundMedsCount}{' '}
                    {customSoundMedsCount === 1 ? 'medicine uses' : 'medicines use'} a custom sound
                  </span>
                  <button
                    type="button"
                    disabled={resettingSounds}
                    onClick={async () => {
                      setResettingSounds(true);
                      try {
                        await onResetMedicineSounds();
                      } finally {
                        setResettingSounds(false);
                      }
                    }}
                    className="font-semibold text-sky-700 dark:text-sky-400 hover:underline disabled:opacity-50"
                  >
                    {resettingSounds ? 'Applying...' : 'Reset all to global default'}
                  </button>
                </div>
              )}
            </div>

            <div>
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
                className="w-full h-9 accent-sky-600 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Repeat Alert Chimes
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {([1, 2, 3] as const).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => onUpdateProfile({ alarmRepeat: count })}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      (profile.alarmRepeat ?? 2) === count
                        ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {count === 1 ? 'Once (1x)' : count === 2 ? 'Twice (2x)' : '3 Times (3x)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Device Vibration
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Vibrate supported mobile devices during reminders
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.vibrationEnabled}
                onClick={() => onUpdateProfile({ vibrationEnabled: !profile.vibrationEnabled })}
                className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 ${
                  profile.vibrationEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    profile.vibrationEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={onTestAlert}
              className="w-full min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <BellRing className="w-4 h-4" />
              <span>Test Full Time Alert Popup &amp; Sound</span>
            </button>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Hydration Goal (ml)
                </label>
                <input
                  type="number"
                  min={500}
                  max={6000}
                  step={250}
                  value={profile.hydrationGoalMl}
                  onChange={(e) =>
                    onUpdateProfile({ hydrationGoalMl: Math.max(500, Number(e.target.value) || 2500) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sleep Target Time
                </label>
                <input
                  type="time"
                  value={profile.sleepTargetTime}
                  onChange={(e) => onUpdateProfile({ sleepTargetTime: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* Language, Theme & Backup/Recovery */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Appearance, Language &amp; {t(lang, 'backupRecovery')}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t(lang, 'language')}
                </label>
                <select
                  value={profile.language}
                  onChange={(e) => onUpdateProfile({ language: e.target.value as LanguageCode })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Theme
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ theme: 'light' })}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                      profile.theme === 'light'
                        ? 'bg-white text-sky-700 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ theme: 'dark' })}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                      profile.theme === 'dark'
                        ? 'bg-slate-900 text-sky-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Dark
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Export &amp; Restore Health Records
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Download a portable JSON backup of your profile, prescriptions, adherence logs, and personal notes, or restore from an existing backup file.
              </p>

              {backupMessage && (
                <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                  {backupMessage}
                </div>
              )}

              {backupError && (
                <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-xs font-medium text-rose-800 dark:text-rose-200">
                  {backupError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Backup (.json)</span>
                </button>

                <label className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>Restore from File</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleRestoreBackup}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
