import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ChatMessage,
  DoseLog,
  HealthNote,
  Medicine,
  UserProfile,
  WellnessLog,
} from '../src/types.ts';

export interface StoredUser {
  id: string;
  mobile: string;
  passwordHash: string;
  salt: string;
  verified: boolean;
  createdAt: string;
}

export interface StoredOtp {
  mobile: string;
  purpose: 'register' | 'login' | 'reset';
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

export interface DatabaseSchema {
  users: StoredUser[];
  otps: StoredOtp[];
  profiles: Record<string, UserProfile>;
  medicines: Medicine[];
  history: DoseLog[];
  notes: HealthNote[];
  wellness: Record<string, WellnessLog>; // key: `${userId}:${date}`
  chatHistory: Record<string, ChatMessage[]>; // key: userId
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'medicare-db.json');

const DEFAULT_DB: DatabaseSchema = {
  users: [],
  otps: [],
  profiles: {},
  medicines: [],
  history: [],
  notes: [],
  wellness: {},
  chatHistory: {},
};

let writeQueue: Promise<void> = Promise.resolve();

async function ensureDbFile(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DB_PATH);
  } catch {
    await fs.writeFile(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
  }
}

export async function readDb(): Promise<DatabaseSchema> {
  await ensureDbFile();
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      otps: Array.isArray(parsed.otps) ? parsed.otps : [],
      profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
      medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      wellness: parsed.wellness && typeof parsed.wellness === 'object' ? parsed.wellness : {},
      chatHistory: parsed.chatHistory && typeof parsed.chatHistory === 'object' ? parsed.chatHistory : {},
    };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

export async function updateDb<T>(mutator: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  let result!: T;
  const run = async () => {
    const db = await readDb();
    result = await mutator(db);
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = `${DB_PATH}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmpPath, DB_PATH);
  };
  writeQueue = writeQueue.then(run, run);
  await writeQueue;
  return result;
}
