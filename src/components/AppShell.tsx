import React from 'react';
import {
  Bell,
  CalendarDays,
  Home,
  MessageSquareHeart,
  Moon,
  Pill,
  Plus,
  Sun,
  User,
} from 'lucide-react';
import { LANGUAGE_LABELS, t } from '../i18n/translations.ts';
import type { LanguageCode, ThemeMode, UserProfile } from '../types.ts';

export type NavTab = 'home' | 'medicines' | 'history' | 'ai' | 'profile';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: UserProfile;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onOpenAddMedicine: () => void;
  unreadAlertCount: number;
  children: React.ReactNode;
}

export default function AppShell({
  activeTab,
  onSelectTab,
  profile,
  onToggleTheme,
  onChangeLanguage,
  onOpenAddMedicine,
  unreadAlertCount,
  children,
}: AppShellProps) {
  const lang = profile.language;
  const theme: ThemeMode = profile.theme;

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: t(lang, 'navHome'), icon: Home },
    { id: 'medicines', label: t(lang, 'navMedicines'), icon: Pill },
    { id: 'history', label: t(lang, 'navHistory'), icon: CalendarDays },
    { id: 'ai', label: t(lang, 'navAI'), icon: MessageSquareHeart },
    { id: 'profile', label: t(lang, 'navProfile'), icon: User },
  ];

  const activeTitle = navItems.find((n) => n.id === activeTab)?.label || t(lang, 'appName');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800">
          <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-display font-bold text-lg shadow-sm">
            +
          </div>
          <span className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            {t(lang, 'appName')}
          </span>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={onOpenAddMedicine}
            className="w-full min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span className="whitespace-nowrap">{t(lang, 'addMedicine')}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
          >
            {profile.photoDataUrl ? (
              <img
                src={profile.photoDataUrl}
                alt={profile.name || 'User avatar'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-display font-bold text-sm shrink-0">
                {(profile.name || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {profile.name || 'My Health Profile'}
              </p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {profile.mobile}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Sticky Top Bar (56px mobile height) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center font-display font-bold text-base shrink-0">
                +
              </div>
              <span className="lg:hidden font-display font-bold text-base text-slate-900 dark:text-white truncate">
                {activeTitle}
              </span>
              <span className="hidden lg:inline font-display font-bold text-lg text-slate-900 dark:text-white truncate">
                {activeTitle}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {unreadAlertCount > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectTab('home')}
                  aria-label="View missed or low stock alerts"
                  className="min-h-[40px] px-2.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{unreadAlertCount}</span>
                </button>
              )}

              <select
                aria-label={t(lang, 'language')}
                value={lang}
                onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
                className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? t(lang, 'lightMode') : t(lang, 'darkMode')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation (64px height) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                active
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
