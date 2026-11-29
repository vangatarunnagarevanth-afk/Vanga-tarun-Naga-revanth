import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  generateOtpCode,
  hashSecret,
  isValidMobile,
  normalizeMobile,
  requireAuth,
  signSessionToken,
  verifySecret,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { readDb, updateDb, type DatabaseSchema } from './server/db.ts';
import type {
  AlarmSound,
  ChatMessage,
  DoseLog,
  DoseStatus,
  HealthNote,
  LanguageCode,
  MealInstruction,
  Medicine,
  MedicineFrequency,
  MedicineType,
  NoteCategory,
  ThemeMode,
  UserProfile,
  WellnessLog,
} from './src/types.ts';

dotenv.config();

const PORT = 3000;
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;

const ALLOWED_LANGUAGES: LanguageCode[] = ['en', 'te', 'hi', 'ta'];
const ALLOWED_THEMES: ThemeMode[] = ['light', 'dark'];
const ALLOWED_SOUNDS: AlarmSound[] = [
  'gentle',
  'digital_pulse',
  'soft_whistle',
  'calming_nature',
  'clinical',
];
const ALLOWED_MED_TYPES: MedicineType[] = [
  'tablet',
  'capsule',
  'syrup',
  'injection',
  'drops',
  'inhaler',
  'topical',
];
const ALLOWED_FREQUENCIES: MedicineFrequency[] = ['daily', 'weekly', 'custom'];
const ALLOWED_INSTRUCTIONS: MealInstruction[] = [
  'before_food',
  'after_food',
  'with_food',
  'empty_stomach',
  'bedtime',
];
const ALLOWED_DOSE_STATUSES: DoseStatus[] = ['taken', 'skipped', 'snoozed', 'missed'];
const ALLOWED_NOTE_CATEGORIES: NoteCategory[] = [
  'health_update',
  'doctor_instruction',
  'appointment',
];

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeImageDataUrl(val: unknown): string {
  if (typeof val !== 'string' || !val) return '';
  if (/^\/src\/assets\/images\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(val)) {
    return val;
  }
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) {
    return '';
  }
  if (val.length > 1_500_000) {
    return '';
  }
  return val;
}

function isValidTime(t: unknown): t is string {
  return typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
}

function isValidDate(d: unknown): d is string {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

function createDefaultProfile(userId: string, mobile: string, name = ''): UserProfile {
  return {
    userId,
    name: sanitizeStr(name, 80),
    age: '',
    mobile,
    email: '',
    photoDataUrl: '',
    emergencyContact: { name: '', relation: '', phone: '' },
    healthInfo: { bloodGroup: '', allergies: '', conditions: '', doctorName: '' },
    theme: 'light',
    language: 'en',
    alarmSound: 'gentle',
    alarmVolume: 0.8,
    alarmRepeat: 2,
    vibrationEnabled: true,
    remindersEnabled: true,
    hydrationGoalMl: 2500,
    sleepTargetTime: '22:30',
    exerciseGoalMins: 30,
    updatedAt: new Date().toISOString(),
  };
}

function getOrCreateWellness(db: DatabaseSchema, userId: string, date: string): WellnessLog {
  const key = `${userId}:${date}`;
  return (
    db.wellness[key] || {
      userId,
      date,
      waterMl: 0,
      exerciseDone: false,
      sleepLogged: false,
      updatedAt: new Date().toISOString(),
    }
  );
}

function getInitialAssistantGreeting(name: string): ChatMessage {
  const greetingName = name ? `, ${name.split(' ')[0]}` : '';
  return {
    id: `msg-${crypto.randomUUID()}`,
    role: 'assistant',
    text: `Hello${greetingName}. I am your MediCare AI health companion. I can help organize your medicine schedule, explain general food-timing instructions, and share general missed-dose guidance. Always verify specific dosing decisions with your doctor or pharmacist.`,
    createdAt: new Date().toISOString(),
  };
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // -------------------------------------------------------------------------
  // Auth & OTP Routes
  // -------------------------------------------------------------------------

  app.post('/api/auth/request-otp', async (req, res) => {
    try {
      const rawMobile = sanitizeStr(req.body?.mobile, 24);
      const purpose = req.body?.purpose as 'register' | 'login' | 'reset';
      if (!['register', 'login', 'reset'].includes(purpose)) {
        res.status(400).json({ error: 'Invalid OTP purpose.' });
        return;
      }
      if (!isValidMobile(rawMobile)) {
        res.status(400).json({ error: 'Please enter a valid 10-to-15 digit mobile number.' });
        return;
      }
      const mobile = normalizeMobile(rawMobile);
      const db = await readDb();
      const existingUser = db.users.find((u) => u.mobile === mobile);

      if (purpose === 'register' && existingUser) {
        res.status(409).json({ error: 'An account with this mobile number already exists. Please sign in.' });
        return;
      }
      if ((purpose === 'login' || purpose === 'reset') && !existingUser) {
        res.status(404).json({ error: 'No account found for this mobile number. Please create an account.' });
        return;
      }

      const code = generateOtpCode();
      const { hash, salt } = hashSecret(code);
      const now = Date.now();

      await updateDb((draft) => {
        draft.otps = draft.otps.filter(
          (o) => !(o.mobile === mobile && o.purpose === purpose) && o.expiresAt > now
        );
        draft.otps.push({
          mobile,
          purpose,
          codeHash: hash,
          salt,
          expiresAt: now + OTP_TTL_MS,
          attempts: 0,
          createdAt: now,
        });
      });

      res.json({
        ok: true,
        mobile,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        // Provided so OTP verification works immediately without an external SMS carrier
        previewOtp: code,
      });
    } catch (err) {
      console.error('request-otp error:', err);
      res.status(500).json({ error: 'Unable to generate verification code.' });
    }
  });

  async function consumeAndVerifyOtp(
    mobile: string,
    purpose: 'register' | 'login' | 'reset',
    otp: string
  ): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    return updateDb((draft) => {
      const now = Date.now();
      const idx = draft.otps.findIndex((o) => o.mobile === mobile && o.purpose === purpose);
      if (idx === -1) {
        return { ok: false, status: 400, error: 'Please request a verification code first.' };
      }
      const record = draft.otps[idx];
      if (record.expiresAt < now) {
        draft.otps.splice(idx, 1);
        return { ok: false, status: 400, error: 'Verification code expired. Please request a new one.' };
      }
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        draft.otps.splice(idx, 1);
        return { ok: false, status: 429, error: 'Too many incorrect attempts. Please request a new code.' };
      }
      const match = verifySecret(otp, record.codeHash, record.salt);
      if (!match) {
        record.attempts += 1;
        return { ok: false, status: 400, error: 'Incorrect verification code. Please check and try again.' };
      }
      draft.otps.splice(idx, 1);
      return { ok: true };
    });
  }

  app.post('/api/auth/register', async (req, res) => {
    try {
      const rawMobile = sanitizeStr(req.body?.mobile, 24);
      const otp = sanitizeStr(req.body?.otp, 10);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const name = sanitizeStr(req.body?.name, 80);

      if (!isValidMobile(rawMobile)) {
        res.status(400).json({ error: 'Enter a valid mobile number.' });
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        res.status(400).json({ error: 'Enter the 6-digit OTP verification code.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }

      const mobile = normalizeMobile(rawMobile);
      const dbBefore = await readDb();
      if (dbBefore.users.some((u) => u.mobile === mobile)) {
        res.status(409).json({ error: 'Account already exists for this mobile number.' });
        return;
      }

      const otpCheck = await consumeAndVerifyOtp(mobile, 'register', otp);
      if (!otpCheck.ok) {
        res.status(otpCheck.status).json({ error: otpCheck.error });
        return;
      }

      const userId = `usr_${crypto.randomUUID()}`;
      const { hash, salt } = hashSecret(password);
      const profile = createDefaultProfile(userId, mobile, name);
      const greeting = getInitialAssistantGreeting(name);

      await updateDb((draft) => {
        draft.users.push({
          id: userId,
          mobile,
          passwordHash: hash,
          salt,
          verified: true,
          createdAt: new Date().toISOString(),
        });
        draft.profiles[userId] = profile;
        draft.chatHistory[userId] = [greeting];
      });

      const token = signSessionToken(userId);
      res.status(201).json({ token, userId, mobile, profile });
    } catch (err) {
      console.error('register error:', err);
      res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const rawMobile = sanitizeStr(req.body?.mobile, 24);
      const mode = req.body?.mode === 'otp' ? 'otp' : 'password';
      if (!isValidMobile(rawMobile)) {
        res.status(400).json({ error: 'Enter a valid mobile number.' });
        return;
      }
      const mobile = normalizeMobile(rawMobile);
      const db = await readDb();
      const user = db.users.find((u) => u.mobile === mobile);
      if (!user) {
        res.status(401).json({ error: 'Invalid mobile number or credentials.' });
        return;
      }

      if (mode === 'otp') {
        const otp = sanitizeStr(req.body?.otp, 10);
        if (!/^\d{6}$/.test(otp)) {
          res.status(400).json({ error: 'Enter the 6-digit OTP code.' });
          return;
        }
        const otpCheck = await consumeAndVerifyOtp(mobile, 'login', otp);
        if (!otpCheck.ok) {
          res.status(otpCheck.status).json({ error: otpCheck.error });
          return;
        }
      } else {
        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        if (!password || !verifySecret(password, user.passwordHash, user.salt)) {
          res.status(401).json({ error: 'Invalid mobile number or password.' });
          return;
        }
      }

      const token = signSessionToken(user.id);
      const profile = db.profiles[user.id] || createDefaultProfile(user.id, mobile);
      res.json({ token, userId: user.id, mobile, profile });
    } catch (err) {
      console.error('login error:', err);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const rawMobile = sanitizeStr(req.body?.mobile, 24);
      const otp = sanitizeStr(req.body?.otp, 10);
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!isValidMobile(rawMobile)) {
        res.status(400).json({ error: 'Enter a valid mobile number.' });
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        res.status(400).json({ error: 'Enter the 6-digit OTP code.' });
        return;
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
        return;
      }

      const mobile = normalizeMobile(rawMobile);
      const otpCheck = await consumeAndVerifyOtp(mobile, 'reset', otp);
      if (!otpCheck.ok) {
        res.status(otpCheck.status).json({ error: otpCheck.error });
        return;
      }

      const { hash, salt } = hashSecret(newPassword);
      const updated = await updateDb((draft) => {
        const user = draft.users.find((u) => u.mobile === mobile);
        if (!user) return false;
        user.passwordHash = hash;
        user.salt = salt;
        return true;
      });

      if (!updated) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('reset-password error:', err);
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });

  // -------------------------------------------------------------------------
  // Protected Bootstrap & Profile Routes
  // -------------------------------------------------------------------------

  app.get('/api/bootstrap', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const date = isValidDate(req.query.date) ? req.query.date : todayStr();
      const db = await readDb();
      const user = db.users.find((u) => u.id === userId);
      if (!user) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }
      const storedProfile = db.profiles[userId] || createDefaultProfile(userId, user.mobile);
      const profile: UserProfile = {
        ...storedProfile,
        alarmSound: ALLOWED_SOUNDS.includes(storedProfile.alarmSound)
          ? storedProfile.alarmSound
          : 'gentle',
        alarmVolume:
          typeof storedProfile.alarmVolume === 'number' ? storedProfile.alarmVolume : 0.8,
        alarmRepeat:
          storedProfile.alarmRepeat === 1 ||
          storedProfile.alarmRepeat === 2 ||
          storedProfile.alarmRepeat === 3
            ? storedProfile.alarmRepeat
            : 2,
      };
      const medicines = db.medicines.filter((m) => m.userId === userId);
      const history = db.history.filter((h) => h.userId === userId);
      const notes = db.notes.filter((n) => n.userId === userId);
      const wellness = getOrCreateWellness(db, userId, date);
      const chatHistory =
        db.chatHistory[userId] && db.chatHistory[userId].length > 0
          ? db.chatHistory[userId]
          : [getInitialAssistantGreeting(profile.name)];

      res.json({ profile, medicines, history, notes, wellness, chatHistory });
    } catch (err) {
      console.error('bootstrap error:', err);
      res.status(500).json({ error: 'Failed to load health dashboard.' });
    }
  });

  app.put('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const body = req.body || {};

      const updatedProfile = await updateDb((draft) => {
        const user = draft.users.find((u) => u.id === userId);
        if (!user) return null;
        const current = draft.profiles[userId] || createDefaultProfile(userId, user.mobile);

        const next: UserProfile = {
          ...current,
          name: body.name !== undefined ? sanitizeStr(body.name, 80) : current.name,
          age: body.age !== undefined ? sanitizeStr(body.age, 4) : current.age,
          email: body.email !== undefined ? sanitizeStr(body.email, 120) : current.email,
          photoDataUrl:
            body.photoDataUrl !== undefined
              ? body.photoDataUrl === ''
                ? ''
                : sanitizeImageDataUrl(body.photoDataUrl) || current.photoDataUrl
              : current.photoDataUrl,
          emergencyContact: body.emergencyContact
            ? {
                name: sanitizeStr(body.emergencyContact.name, 80),
                relation: sanitizeStr(body.emergencyContact.relation, 40),
                phone: sanitizeStr(body.emergencyContact.phone, 24),
              }
            : current.emergencyContact,
          healthInfo: body.healthInfo
            ? {
                bloodGroup: sanitizeStr(body.healthInfo.bloodGroup, 10),
                allergies: sanitizeStr(body.healthInfo.allergies, 250),
                conditions: sanitizeStr(body.healthInfo.conditions, 250),
                doctorName: sanitizeStr(body.healthInfo.doctorName, 80),
              }
            : current.healthInfo,
          theme: ALLOWED_THEMES.includes(body.theme) ? body.theme : current.theme,
          language: ALLOWED_LANGUAGES.includes(body.language) ? body.language : current.language,
          alarmSound: ALLOWED_SOUNDS.includes(body.alarmSound) ? body.alarmSound : current.alarmSound,
          alarmVolume:
            typeof body.alarmVolume === 'number' &&
            body.alarmVolume >= 0.1 &&
            body.alarmVolume <= 1
              ? Math.round(body.alarmVolume * 100) / 100
              : typeof current.alarmVolume === 'number'
                ? current.alarmVolume
                : 0.8,
          alarmRepeat:
            body.alarmRepeat === 1 || body.alarmRepeat === 2 || body.alarmRepeat === 3
              ? body.alarmRepeat
              : current.alarmRepeat || 2,
          vibrationEnabled:
            typeof body.vibrationEnabled === 'boolean'
              ? body.vibrationEnabled
              : current.vibrationEnabled,
          remindersEnabled:
            typeof body.remindersEnabled === 'boolean'
              ? body.remindersEnabled
              : current.remindersEnabled,
          hydrationGoalMl:
            typeof body.hydrationGoalMl === 'number' && body.hydrationGoalMl >= 500 && body.hydrationGoalMl <= 6000
              ? Math.round(body.hydrationGoalMl)
              : current.hydrationGoalMl,
          sleepTargetTime: isValidTime(body.sleepTargetTime)
            ? body.sleepTargetTime
            : current.sleepTargetTime,
          exerciseGoalMins:
            typeof body.exerciseGoalMins === 'number' && body.exerciseGoalMins >= 5 && body.exerciseGoalMins <= 240
              ? Math.round(body.exerciseGoalMins)
              : current.exerciseGoalMins,
          updatedAt: new Date().toISOString(),
        };

        draft.profiles[userId] = next;
        return next;
      });

      if (!updatedProfile) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      res.json({ profile: updatedProfile });
    } catch (err) {
      console.error('profile update error:', err);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // -------------------------------------------------------------------------
  // Medicines CRUD
  // -------------------------------------------------------------------------

  app.post('/api/medicines', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const body = req.body || {};
      const name = sanitizeStr(body.name, 100);
      const dosage = sanitizeStr(body.dosage, 80);
      const times: string[] = Array.isArray(body.times)
        ? (body.times as unknown[]).filter(isValidTime).slice(0, 8)
        : [];

      if (!name) {
        res.status(400).json({ error: 'Medicine name is required.' });
        return;
      }
      if (times.length === 0) {
        res.status(400).json({ error: 'At least one valid reminder time (HH:MM) is required.' });
        return;
      }

      const now = new Date().toISOString();
      const med: Medicine = {
        id: `med_${crypto.randomUUID()}`,
        userId,
        name,
        photoDataUrl: sanitizeImageDataUrl(body.photoDataUrl),
        dosage: dosage || '1 dose',
        quantity: Math.max(0, Math.min(2000, Number(body.quantity) || 0)),
        lowStockThreshold: Math.max(1, Math.min(100, Number(body.lowStockThreshold) || 5)),
        type: ALLOWED_MED_TYPES.includes(body.type) ? body.type : 'tablet',
        startDate: isValidDate(body.startDate) ? body.startDate : todayStr(),
        endDate: isValidDate(body.endDate) ? body.endDate : '',
        frequency: ALLOWED_FREQUENCIES.includes(body.frequency) ? body.frequency : 'daily',
        customDays: Array.isArray(body.customDays)
          ? body.customDays
              .filter((d: unknown) => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
              .slice(0, 7)
          : [0, 1, 2, 3, 4, 5, 6],
        times: Array.from(new Set(times)).sort(),
        instructions: ALLOWED_INSTRUCTIONS.includes(body.instructions)
          ? body.instructions
          : 'after_food',
        alarmSound:
          body.alarmSound === 'default' || ALLOWED_SOUNDS.includes(body.alarmSound)
            ? body.alarmSound
            : 'default',
        notes: sanitizeStr(body.notes, 300),
        active: typeof body.active === 'boolean' ? body.active : true,
        createdAt: now,
        updatedAt: now,
      };

      await updateDb((draft) => {
        draft.medicines.push(med);
      });

      res.status(201).json({ medicine: med });
    } catch (err) {
      console.error('create medicine error:', err);
      res.status(500).json({ error: 'Failed to save medicine.' });
    }
  });

  app.put('/api/medicines/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const id = sanitizeStr(req.params.id, 80);
      const body = req.body || {};

      const updated = await updateDb((draft) => {
        const idx = draft.medicines.findIndex((m) => m.id === id && m.userId === userId);
        if (idx === -1) return null;
        const current = draft.medicines[idx];
        const times: string[] = Array.isArray(body.times)
          ? Array.from(new Set((body.times as unknown[]).filter(isValidTime))).sort().slice(0, 8)
          : current.times;

        if (times.length === 0) return 'INVALID_TIMES' as const;

        const next: Medicine = {
          ...current,
          name: body.name !== undefined ? sanitizeStr(body.name, 100) || current.name : current.name,
          photoDataUrl:
            body.photoDataUrl !== undefined
              ? body.photoDataUrl === ''
                ? ''
                : sanitizeImageDataUrl(body.photoDataUrl) || current.photoDataUrl
              : current.photoDataUrl,
          dosage:
            body.dosage !== undefined ? sanitizeStr(body.dosage, 80) || current.dosage : current.dosage,
          quantity:
            body.quantity !== undefined
              ? Math.max(0, Math.min(2000, Number(body.quantity) || 0))
              : current.quantity,
          lowStockThreshold:
            body.lowStockThreshold !== undefined
              ? Math.max(1, Math.min(100, Number(body.lowStockThreshold) || 5))
              : current.lowStockThreshold,
          type: ALLOWED_MED_TYPES.includes(body.type) ? body.type : current.type,
          startDate: isValidDate(body.startDate) ? body.startDate : current.startDate,
          endDate:
            body.endDate === ''
              ? ''
              : isValidDate(body.endDate)
                ? body.endDate
                : current.endDate,
          frequency: ALLOWED_FREQUENCIES.includes(body.frequency) ? body.frequency : current.frequency,
          customDays: Array.isArray(body.customDays)
            ? body.customDays
                .filter((d: unknown) => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
                .slice(0, 7)
            : current.customDays,
          times,
          instructions: ALLOWED_INSTRUCTIONS.includes(body.instructions)
            ? body.instructions
            : current.instructions,
          alarmSound:
            body.alarmSound === 'default' || ALLOWED_SOUNDS.includes(body.alarmSound)
              ? body.alarmSound
              : current.alarmSound || 'default',
          notes: body.notes !== undefined ? sanitizeStr(body.notes, 300) : current.notes,
          active: typeof body.active === 'boolean' ? body.active : current.active,
          updatedAt: new Date().toISOString(),
        };

        draft.medicines[idx] = next;
        return next;
      });

      if (updated === 'INVALID_TIMES') {
        res.status(400).json({ error: 'At least one valid reminder time is required.' });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }
      res.json({ medicine: updated });
    } catch (err) {
      console.error('update medicine error:', err);
      res.status(500).json({ error: 'Failed to update medicine.' });
    }
  });

  app.delete('/api/medicines/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const id = sanitizeStr(req.params.id, 80);

      const deleted = await updateDb((draft) => {
        const before = draft.medicines.length;
        draft.medicines = draft.medicines.filter((m) => !(m.id === id && m.userId === userId));
        return draft.medicines.length < before;
      });

      if (!deleted) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('delete medicine error:', err);
      res.status(500).json({ error: 'Failed to delete medicine.' });
    }
  });

  app.post('/api/medicines/:id/refill', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const id = sanitizeStr(req.params.id, 80);
      const body = req.body || {};
      const mode = body.mode === 'set' ? 'set' : 'add';
      const rawAmount = Number(body.amount);

      if (!Number.isFinite(rawAmount) || rawAmount < 0 || rawAmount > 2000) {
        res.status(400).json({ error: 'Refill quantity must be between 0 and 2000.' });
        return;
      }

      if (mode === 'add' && rawAmount < 1) {
        res.status(400).json({ error: 'Refill amount must be at least 1 unit.' });
        return;
      }

      const updated = await updateDb((draft) => {
        const idx = draft.medicines.findIndex((m) => m.id === id && m.userId === userId);
        if (idx === -1) return null;
        const current = draft.medicines[idx];
        const nextQty =
          mode === 'set'
            ? Math.max(0, Math.min(2000, Math.round(rawAmount)))
            : Math.max(0, Math.min(2000, current.quantity + Math.round(rawAmount)));

        const next: Medicine = {
          ...current,
          quantity: nextQty,
          updatedAt: new Date().toISOString(),
        };
        draft.medicines[idx] = next;
        return next;
      });

      if (!updated) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }
      res.json({ medicine: updated });
    } catch (err) {
      console.error('refill medicine error:', err);
      res.status(500).json({ error: 'Failed to mark medicine as refilled.' });
    }
  });

  // -------------------------------------------------------------------------
  // Dose History & Tracking
  // -------------------------------------------------------------------------

  app.post('/api/history', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const body = req.body || {};
      const medicineId = sanitizeStr(body.medicineId, 80);
      const scheduledDate = isValidDate(body.scheduledDate) ? body.scheduledDate : todayStr();
      const scheduledTime = isValidTime(body.scheduledTime) ? body.scheduledTime : '';
      const status = body.status as DoseStatus;
      const snoozeUntil =
        typeof body.snoozeUntil === 'string' && body.snoozeUntil.length <= 40
          ? body.snoozeUntil
          : null;

      if (!medicineId || !scheduledTime || !ALLOWED_DOSE_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid dose log parameters.' });
        return;
      }

      const result = await updateDb((draft) => {
        const med = draft.medicines.find((m) => m.id === medicineId && m.userId === userId);
        if (!med) return null;

        const existingIdx = draft.history.findIndex(
          (h) =>
            h.userId === userId &&
            h.medicineId === medicineId &&
            h.scheduledDate === scheduledDate &&
            h.scheduledTime === scheduledTime
        );

        const prevStatus = existingIdx >= 0 ? draft.history[existingIdx].status : null;
        const now = new Date().toISOString();

        const entry: DoseLog = {
          id: existingIdx >= 0 ? draft.history[existingIdx].id : `log_${crypto.randomUUID()}`,
          userId,
          medicineId: med.id,
          medicineName: med.name,
          dosage: med.dosage,
          scheduledDate,
          scheduledTime,
          status,
          snoozeUntil: status === 'snoozed' ? snoozeUntil : null,
          recordedAt: now,
        };

        if (existingIdx >= 0) {
          draft.history[existingIdx] = entry;
        } else {
          draft.history.unshift(entry);
        }

        // Adjust stock cleanly when transitioning to/from 'taken'
        if (prevStatus !== 'taken' && status === 'taken' && med.quantity > 0) {
          med.quantity = Math.max(0, med.quantity - 1);
          med.updatedAt = now;
        } else if (prevStatus === 'taken' && status !== 'taken') {
          med.quantity = med.quantity + 1;
          med.updatedAt = now;
        }

        return { log: entry, medicine: med };
      });

      if (!result) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('history log error:', err);
      res.status(500).json({ error: 'Failed to record dose status.' });
    }
  });

  // -------------------------------------------------------------------------
  // Personal Notepad CRUD
  // -------------------------------------------------------------------------

  app.post('/api/notes', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const body = req.body || {};
      const content = sanitizeStr(body.content, 2000);
      const title = sanitizeStr(body.title, 120) || 'Health Note';
      const category = ALLOWED_NOTE_CATEGORIES.includes(body.category)
        ? body.category
        : 'health_update';

      if (!content) {
        res.status(400).json({ error: 'Note content cannot be empty.' });
        return;
      }

      const now = new Date().toISOString();
      const note: HealthNote = {
        id: `note_${crypto.randomUUID()}`,
        userId,
        title,
        category,
        content,
        createdAt: now,
        updatedAt: now,
      };

      await updateDb((draft) => {
        draft.notes.unshift(note);
      });

      res.status(201).json({ note });
    } catch (err) {
      console.error('create note error:', err);
      res.status(500).json({ error: 'Failed to save note.' });
    }
  });

  app.put('/api/notes/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const id = sanitizeStr(req.params.id, 80);
      const body = req.body || {};

      const updated = await updateDb((draft) => {
        const note = draft.notes.find((n) => n.id === id && n.userId === userId);
        if (!note) return null;
        if (body.title !== undefined) note.title = sanitizeStr(body.title, 120) || note.title;
        if (body.content !== undefined) {
          const nextContent = sanitizeStr(body.content, 2000);
          if (!nextContent) return 'EMPTY' as const;
          note.content = nextContent;
        }
        if (ALLOWED_NOTE_CATEGORIES.includes(body.category)) {
          note.category = body.category;
        }
        note.updatedAt = new Date().toISOString();
        return note;
      });

      if (updated === 'EMPTY') {
        res.status(400).json({ error: 'Note content cannot be empty.' });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      res.json({ note: updated });
    } catch (err) {
      console.error('update note error:', err);
      res.status(500).json({ error: 'Failed to update note.' });
    }
  });

  app.delete('/api/notes/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const id = sanitizeStr(req.params.id, 80);
      const deleted = await updateDb((draft) => {
        const before = draft.notes.length;
        draft.notes = draft.notes.filter((n) => !(n.id === id && n.userId === userId));
        return draft.notes.length < before;
      });
      if (!deleted) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('delete note error:', err);
      res.status(500).json({ error: 'Failed to delete note.' });
    }
  });

  // -------------------------------------------------------------------------
  // Wellness Tracker
  // -------------------------------------------------------------------------

  app.put('/api/wellness', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const body = req.body || {};
      const date = isValidDate(body.date) ? body.date : todayStr();

      const wellness = await updateDb((draft) => {
        const current = getOrCreateWellness(draft, userId, date);
        const next: WellnessLog = {
          userId,
          date,
          waterMl:
            typeof body.waterMl === 'number' && body.waterMl >= 0 && body.waterMl <= 10000
              ? Math.round(body.waterMl)
              : current.waterMl,
          exerciseDone:
            typeof body.exerciseDone === 'boolean' ? body.exerciseDone : current.exerciseDone,
          sleepLogged:
            typeof body.sleepLogged === 'boolean' ? body.sleepLogged : current.sleepLogged,
          updatedAt: new Date().toISOString(),
        };
        draft.wellness[`${userId}:${date}`] = next;
        return next;
      });

      res.json({ wellness });
    } catch (err) {
      console.error('wellness update error:', err);
      res.status(500).json({ error: 'Failed to update daily wellness log.' });
    }
  });

  // -------------------------------------------------------------------------
  // Data Backup & Recovery
  // -------------------------------------------------------------------------

  app.get('/api/backup/export', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const db = await readDb();
      const user = db.users.find((u) => u.id === userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const payload = {
        app: 'MediCare AI',
        version: 1,
        exportedAt: new Date().toISOString(),
        profile: db.profiles[userId] || createDefaultProfile(userId, user.mobile),
        medicines: db.medicines.filter((m) => m.userId === userId),
        history: db.history.filter((h) => h.userId === userId),
        notes: db.notes.filter((n) => n.userId === userId),
      };

      res.json(payload);
    } catch (err) {
      console.error('backup export error:', err);
      res.status(500).json({ error: 'Failed to export backup.' });
    }
  });

  app.post('/api/backup/restore', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const body = req.body;
      if (!body || body.app !== 'MediCare AI' || !Array.isArray(body.medicines)) {
        res.status(400).json({ error: 'Invalid MediCare AI backup file format.' });
        return;
      }

      await updateDb((draft) => {
        const user = draft.users.find((u) => u.id === userId);
        if (!user) return;

        if (body.profile && typeof body.profile === 'object') {
          const current = draft.profiles[userId] || createDefaultProfile(userId, user.mobile);
          draft.profiles[userId] = {
            ...current,
            name: sanitizeStr(body.profile.name, 80) || current.name,
            age: sanitizeStr(body.profile.age, 4),
            email: sanitizeStr(body.profile.email, 120),
            emergencyContact: body.profile.emergencyContact
              ? {
                  name: sanitizeStr(body.profile.emergencyContact.name, 80),
                  relation: sanitizeStr(body.profile.emergencyContact.relation, 40),
                  phone: sanitizeStr(body.profile.emergencyContact.phone, 24),
                }
              : current.emergencyContact,
            healthInfo: body.profile.healthInfo
              ? {
                  bloodGroup: sanitizeStr(body.profile.healthInfo.bloodGroup, 10),
                  allergies: sanitizeStr(body.profile.healthInfo.allergies, 250),
                  conditions: sanitizeStr(body.profile.healthInfo.conditions, 250),
                  doctorName: sanitizeStr(body.profile.healthInfo.doctorName, 80),
                }
              : current.healthInfo,
            theme: ALLOWED_THEMES.includes(body.profile.theme) ? body.profile.theme : current.theme,
            language: ALLOWED_LANGUAGES.includes(body.profile.language)
              ? body.profile.language
              : current.language,
            alarmSound: ALLOWED_SOUNDS.includes(body.profile.alarmSound)
              ? body.profile.alarmSound
              : current.alarmSound,
            alarmVolume:
              typeof body.profile.alarmVolume === 'number' &&
              body.profile.alarmVolume >= 0.1 &&
              body.profile.alarmVolume <= 1
                ? Math.round(body.profile.alarmVolume * 100) / 100
                : current.alarmVolume,
            alarmRepeat:
              body.profile.alarmRepeat === 1 ||
              body.profile.alarmRepeat === 2 ||
              body.profile.alarmRepeat === 3
                ? body.profile.alarmRepeat
                : current.alarmRepeat,
            vibrationEnabled:
              typeof body.profile.vibrationEnabled === 'boolean'
                ? body.profile.vibrationEnabled
                : current.vibrationEnabled,
            remindersEnabled:
              typeof body.profile.remindersEnabled === 'boolean'
                ? body.profile.remindersEnabled
                : current.remindersEnabled,
            updatedAt: new Date().toISOString(),
          };
        }

        const restoredMeds: Medicine[] = (body.medicines as unknown[])
          .slice(0, 100)
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .map((m) => ({
            id: sanitizeStr(m.id, 80) || `med_${crypto.randomUUID()}`,
            userId,
            name: sanitizeStr(m.name, 100) || 'Medicine',
            photoDataUrl: sanitizeImageDataUrl(m.photoDataUrl),
            dosage: sanitizeStr(m.dosage, 80) || '1 dose',
            quantity: Math.max(0, Math.min(2000, Number(m.quantity) || 0)),
            lowStockThreshold: Math.max(1, Math.min(100, Number(m.lowStockThreshold) || 5)),
            type: ALLOWED_MED_TYPES.includes(m.type as MedicineType)
              ? (m.type as MedicineType)
              : 'tablet',
            startDate: isValidDate(m.startDate) ? m.startDate : todayStr(),
            endDate: isValidDate(m.endDate) ? m.endDate : '',
            frequency: ALLOWED_FREQUENCIES.includes(m.frequency as MedicineFrequency)
              ? (m.frequency as MedicineFrequency)
              : 'daily',
            customDays: Array.isArray(m.customDays)
              ? m.customDays.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
              : [0, 1, 2, 3, 4, 5, 6],
            times:
              Array.isArray(m.times) && m.times.filter(isValidTime).length > 0
                ? m.times.filter(isValidTime).slice(0, 8)
                : ['08:00'],
            instructions: ALLOWED_INSTRUCTIONS.includes(m.instructions as MealInstruction)
              ? (m.instructions as MealInstruction)
              : 'after_food',
            alarmSound:
              m.alarmSound === 'default' || ALLOWED_SOUNDS.includes(m.alarmSound as AlarmSound)
                ? (m.alarmSound as Medicine['alarmSound'])
                : 'default',
            notes: sanitizeStr(m.notes, 300),
            active: typeof m.active === 'boolean' ? m.active : true,
            createdAt: typeof m.createdAt === 'string' ? m.createdAt : new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));

        draft.medicines = [
          ...draft.medicines.filter((m) => m.userId !== userId),
          ...restoredMeds,
        ];

        if (Array.isArray(body.history)) {
          const restoredHistory: DoseLog[] = (body.history as unknown[])
            .slice(0, 500)
            .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
            .map((h) => ({
              id: sanitizeStr(h.id, 80) || `log_${crypto.randomUUID()}`,
              userId,
              medicineId: sanitizeStr(h.medicineId, 80),
              medicineName: sanitizeStr(h.medicineName, 100),
              dosage: sanitizeStr(h.dosage, 80),
              scheduledDate: isValidDate(h.scheduledDate) ? h.scheduledDate : todayStr(),
              scheduledTime: isValidTime(h.scheduledTime) ? h.scheduledTime : '08:00',
              status: ALLOWED_DOSE_STATUSES.includes(h.status as DoseStatus)
                ? (h.status as DoseStatus)
                : 'taken',
              snoozeUntil: null,
              recordedAt: typeof h.recordedAt === 'string' ? h.recordedAt : new Date().toISOString(),
            }));
          draft.history = [
            ...draft.history.filter((h) => h.userId !== userId),
            ...restoredHistory,
          ];
        }

        if (Array.isArray(body.notes)) {
          const restoredNotes: HealthNote[] = (body.notes as unknown[])
            .slice(0, 200)
            .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
            .map((n) => ({
              id: sanitizeStr(n.id, 80) || `note_${crypto.randomUUID()}`,
              userId,
              title: sanitizeStr(n.title, 120) || 'Health Note',
              category: ALLOWED_NOTE_CATEGORIES.includes(n.category as NoteCategory)
                ? (n.category as NoteCategory)
                : 'health_update',
              content: sanitizeStr(n.content, 2000),
              createdAt: typeof n.createdAt === 'string' ? n.createdAt : new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }))
            .filter((n) => n.content.length > 0);
          draft.notes = [...draft.notes.filter((n) => n.userId !== userId), ...restoredNotes];
        }
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('backup restore error:', err);
      res.status(500).json({ error: 'Failed to restore backup.' });
    }
  });

  // -------------------------------------------------------------------------
  // Gemini AI Health Assistant Proxy
  // -------------------------------------------------------------------------

  app.post('/api/ai-assistant', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const message = sanitizeStr(req.body?.message, 1500);
      if (!message) {
        res.status(400).json({ error: 'Please enter a question for the AI Health Assistant.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI service is not configured yet. Please check your GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const db = await readDb();
      const profile = db.profiles[userId];
      const meds = db.medicines.filter((m) => m.userId === userId && m.active);
      const recentChat = (db.chatHistory[userId] || []).slice(-10);

      const scheduleSummary =
        meds.length > 0
          ? meds
              .map(
                (m) =>
                  `- ${m.name} (${m.dosage}, ${m.type}) at ${m.times.join(', ')} — ${m.instructions.replace('_', ' ')} (${m.frequency})`
              )
              .join('\n')
          : 'No active medicines currently listed.';

      const languageNames: Record<LanguageCode, string> = {
        en: 'English',
        te: 'Telugu',
        hi: 'Hindi',
        ta: 'Tamil',
      };
      const preferredLanguage = profile?.language ? languageNames[profile.language] : 'English';

      const systemInstruction = [
        'You are MediCare AI, a calm, clear, and responsible personal medicine & wellness assistant.',
        `Respond primarily in ${preferredLanguage} unless the user asks in another language.`,
        'CORE SAFETY GUARDRAILS:',
        '1. NEVER diagnose diseases or medical conditions.',
        '2. NEVER independently prescribe, start, stop, or change a prescribed medication dosage.',
        '3. When asked about missed doses, advise checking the official patient information leaflet and contacting their prescribing doctor or pharmacist—never recommend doubling a dose unless instructed by their clinician.',
        '4. For red-flag symptoms (chest pain, difficulty breathing, severe allergic swelling, fainting), advise seeking immediate emergency medical care.',
        '5. You MAY explain general medicine timing/meal instructions (e.g., before food vs after food), help organize daily reminder timetables cleanly, share evidence-aligned general wellness habits (hydration, sleep hygiene, gentle movement), and encourage consulting a doctor or pharmacist when clinical judgment is needed.',
        'Keep answers concise, structured with short clear paragraphs or bullet points, and easy to read on a mobile screen.',
        '',
        `USER CONTEXT (Name: ${profile?.name || 'User'}, Allergies: ${profile?.healthInfo?.allergies || 'None listed'}, Conditions: ${profile?.healthInfo?.conditions || 'None listed'}):`,
        'Current active medicine schedule:',
        scheduleSummary,
      ].join('\n');

      const conversationTurns = recentChat.map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('model' as const),
        parts: [{ text: m.text }],
      }));
      conversationTurns.push({
        role: 'user' as const,
        parts: [{ text: message }],
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: conversationTurns,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const replyText =
        response.text?.trim() ||
        'I could not generate a response right now. Please try rephrasing your question or consult your pharmacist or doctor.';

      const userMsg: ChatMessage = {
        id: `msg_${crypto.randomUUID()}`,
        role: 'user',
        text: message,
        createdAt: new Date().toISOString(),
      };
      const assistantMsg: ChatMessage = {
        id: `msg_${crypto.randomUUID()}`,
        role: 'assistant',
        text: replyText,
        createdAt: new Date().toISOString(),
      };

      await updateDb((draft) => {
        const list = draft.chatHistory[userId] || [];
        draft.chatHistory[userId] = [...list, userMsg, assistantMsg].slice(-60);
      });

      res.json({ userMessage: userMsg, assistantMessage: assistantMsg });
    } catch (err: unknown) {
      console.error('AI assistant error:', err);
      const msg = err instanceof Error ? err.message : 'AI service request failed.';
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error: 'Gemini API key permission error. Please verify your key in Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'AI quota limit reached temporarily. Please try again shortly.',
        });
        return;
      }
      res.status(502).json({ error: 'Unable to reach MediCare AI right now. Please try again.' });
    }
  });

  app.delete('/api/ai-assistant/history', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.userId!;
      const db = await readDb();
      const profile = db.profiles[userId];
      const greeting = getInitialAssistantGreeting(profile?.name || '');

      await updateDb((draft) => {
        draft.chatHistory[userId] = [greeting];
      });

      res.json({ chatHistory: [greeting] });
    } catch (err) {
      console.error('clear chat error:', err);
      res.status(500).json({ error: 'Failed to clear assistant conversation.' });
    }
  });

  // -------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Assets (Prod)
  // -------------------------------------------------------------------------

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediCare AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
