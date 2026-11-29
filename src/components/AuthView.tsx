import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { api, setAuthToken } from '../api/client.ts';
import { LANGUAGE_LABELS, t } from '../i18n/translations.ts';
import type { LanguageCode, ThemeMode, UserProfile } from '../types.ts';

interface AuthViewProps {
  theme: ThemeMode;
  language: LanguageCode;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onAuthenticated: (token: string, profile: UserProfile) => void;
}

type AuthScreenMode = 'login' | 'register' | 'reset';
type LoginMethod = 'password' | 'otp';

export default function AuthView({
  theme,
  language,
  onToggleTheme,
  onChangeLanguage,
  onAuthenticated,
}: AuthViewProps) {
  const [screenMode, setScreenMode] = useState<AuthScreenMode>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [previewOtp, setPreviewOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const switchMode = (next: AuthScreenMode) => {
    setScreenMode(next);
    setError('');
    setSuccessMsg('');
    setOtp('');
    setOtpRequested(false);
    setPreviewOtp('');
  };

  async function handleRequestOtp() {
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const purpose = screenMode === 'register' ? 'register' : screenMode === 'reset' ? 'reset' : 'login';
      const res = await api.requestOtp(mobile, purpose);
      setOtpRequested(true);
      setPreviewOtp(res.previewOtp);
      setSuccessMsg(`Verification code sent to ${res.mobile}. Valid for 10 minutes.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);

    try {
      if (screenMode === 'login') {
        const res = await api.login({
          mobile,
          mode: loginMethod,
          password: loginMethod === 'password' ? password : '',
          otp: loginMethod === 'otp' ? otp : '',
        });
        setAuthToken(res.token);
        onAuthenticated(res.token, res.profile);
      } else if (screenMode === 'register') {
        const res = await api.register({ mobile, otp, password, name });
        setAuthToken(res.token);
        onAuthenticated(res.token, res.profile);
      } else {
        await api.resetPassword({ mobile, otp, newPassword: password });
        setSuccessMsg('Password updated successfully. You can now sign in with your new password.');
        setScreenMode('login');
        setLoginMethod('password');
        setOtp('');
        setPassword('');
        setOtpRequested(false);
        setPreviewOtp('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  const needsOtp = screenMode === 'register' || screenMode === 'reset' || loginMethod === 'otp';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-display font-bold text-lg shadow-sm">
              +
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white">
              {t(language, 'appName')}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label={t(language, 'language')}
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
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
              aria-label={theme === 'dark' ? t(language, 'lightMode') : t(language, 'darkMode')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Healthcare Showcase (Desktop) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-between rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 overflow-hidden">
            <div>
              <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                Personal Medication &amp; Wellness Companion
              </p>
              <h1 className="mt-3 text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                Stay consistent with every dose, every day.
              </h1>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Organize daily prescriptions, receive timely alerts, track adherence reports, keep personal doctor notes, and ask MediCare AI general medication questions.
              </p>
            </div>

            <div className="my-6 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-800 bg-sky-50 dark:bg-slate-800/60 aspect-[4/3]">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/medicare_welcome_visual_1795965229710.jpg"
                  alt="Organized pill box, digital clock, water glass, and fresh mint leaves"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-sky-50 via-white to-emerald-50 dark:from-slate-800 dark:to-slate-900">
                  <ShieldCheck className="w-12 h-12 text-sky-600 dark:text-sky-400 mb-3" />
                  <p className="font-display font-semibold text-slate-900 dark:text-white">
                    MediCare AI Daily Routine
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Smart Alerts</p>
                <p className="mt-0.5">Chimes, snooze &amp; low stock</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Adherence Log</p>
                <p className="mt-0.5">Calendar &amp; CSV reports</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">AI Companion</p>
                <p className="mt-0.5">Safe schedule guidance</p>
              </div>
            </div>
          </div>

          {/* Right Auth Form Card */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
              {/* Segmented Auth Mode Switcher */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-6">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`min-h-[40px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    screenMode === 'login'
                      ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t(language, 'signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`min-h-[40px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    screenMode === 'register'
                      ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t(language, 'createAccount')}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className={`min-h-[40px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    screenMode === 'reset'
                      ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t(language, 'forgotPassword')}
                </button>
              </div>

              <div className="mb-6">
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
                  {screenMode === 'login'
                    ? 'Sign in with your mobile'
                    : screenMode === 'register'
                      ? 'Create your health account'
                      : 'Reset your password'}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {screenMode === 'login'
                    ? 'Access your medicine reminders, adherence history, and personal notes.'
                    : screenMode === 'register'
                      ? 'Verify your mobile number with a 6-digit OTP to get started.'
                      : 'Verify your mobile number via OTP to choose a new password.'}
                </p>
              </div>

              {screenMode === 'login' && (
                <div className="flex items-center gap-2 mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('password');
                      setError('');
                      setOtpRequested(false);
                    }}
                    className={`flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      loginMethod === 'password'
                        ? 'border-sky-600 bg-sky-50 text-sky-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    Mobile + Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('otp');
                      setError('');
                    }}
                    className={`flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      loginMethod === 'otp'
                        ? 'border-sky-600 bg-sky-50 text-sky-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    Mobile + OTP
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 text-xs font-medium"
                >
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="mb-4 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                  {previewOtp && (
                    <div className="mt-2 pt-2 border-t border-emerald-200/80 dark:border-emerald-800 flex items-center justify-between">
                      <span>Verification OTP Preview:</span>
                      <button
                        type="button"
                        onClick={() => setOtp(previewOtp)}
                        className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
                      >
                        {previewOtp} (Tap to fill)
                      </button>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {screenMode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mobile Number
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    {needsOtp && (
                      <button
                        type="button"
                        disabled={busy || !mobile.trim()}
                        onClick={handleRequestOtp}
                        className="min-h-[44px] px-4 rounded-xl border border-sky-600 dark:border-sky-500 text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 text-xs font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        {otpRequested ? 'Resend OTP' : 'Send OTP'}
                      </button>
                    )}
                  </div>
                </div>

                {needsOtp && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      6-Digit OTP Verification Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tracking-widest tabular-nums text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                )}

                {(screenMode !== 'login' || loginMethod === 'password') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {screenMode === 'reset' ? 'New Password (min 6 characters)' : 'Password'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 shadow-sm"
                >
                  {screenMode === 'register' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : screenMode === 'reset' ? (
                    <KeyRound className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {busy
                      ? 'Please wait...'
                      : screenMode === 'login'
                        ? t(language, 'signIn')
                        : screenMode === 'register'
                          ? 'Verify & Create Account'
                          : 'Reset Password'}
                  </span>
                </button>
              </form>

              <p className="mt-5 text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed">
                Your profile, prescriptions, adherence history, and notes are securely saved to your personal MediCare AI account.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
