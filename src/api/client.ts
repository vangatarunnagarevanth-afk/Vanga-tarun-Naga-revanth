import type {
  BootstrapData,
  ChatMessage,
  DoseLog,
  DoseStatus,
  HealthNote,
  Medicine,
  NoteCategory,
  UserProfile,
  WellnessLog,
} from '../types.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  requestOtp(mobile: string, purpose: 'register' | 'login' | 'reset') {
    return apiFetch<{ ok: true; mobile: string; expiresInSeconds: number; previewOtp: string }>(
      '/api/auth/request-otp',
      {
        method: 'POST',
        body: JSON.stringify({ mobile, purpose }),
      }
    );
  },

  register(payload: { mobile: string; otp: string; password: string; name: string }) {
    return apiFetch<{ token: string; userId: string; mobile: string; profile: UserProfile }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  login(payload: { mobile: string; mode: 'password' | 'otp'; password?: string; otp?: string }) {
    return apiFetch<{ token: string; userId: string; mobile: string; profile: UserProfile }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  resetPassword(payload: { mobile: string; otp: string; newPassword: string }) {
    return apiFetch<{ ok: true }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  bootstrap(date: string) {
    return apiFetch<BootstrapData>(`/api/bootstrap?date=${encodeURIComponent(date)}`);
  },

  updateProfile(patch: Partial<UserProfile>) {
    return apiFetch<{ profile: UserProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  createMedicine(med: Omit<Medicine, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) {
    return apiFetch<{ medicine: Medicine }>('/api/medicines', {
      method: 'POST',
      body: JSON.stringify(med),
    });
  },

  updateMedicine(id: string, patch: Partial<Medicine>) {
    return apiFetch<{ medicine: Medicine }>(`/api/medicines/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  deleteMedicine(id: string) {
    return apiFetch<{ ok: true }>(`/api/medicines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  refillMedicine(id: string, payload: { mode: 'add' | 'set'; amount: number }) {
    return apiFetch<{ medicine: Medicine }>(`/api/medicines/${encodeURIComponent(id)}/refill`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  recordDose(payload: {
    medicineId: string;
    scheduledDate: string;
    scheduledTime: string;
    status: DoseStatus;
    snoozeUntil?: string | null;
  }) {
    return apiFetch<{ log: DoseLog; medicine: Medicine }>('/api/history', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createNote(payload: { title: string; category: NoteCategory; content: string }) {
    return apiFetch<{ note: HealthNote }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateNote(id: string, patch: Partial<Pick<HealthNote, 'title' | 'category' | 'content'>>) {
    return apiFetch<{ note: HealthNote }>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  deleteNote(id: string) {
    return apiFetch<{ ok: true }>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  updateWellness(payload: Partial<WellnessLog> & { date: string }) {
    return apiFetch<{ wellness: WellnessLog }>('/api/wellness', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  exportBackup() {
    return apiFetch<Record<string, unknown>>('/api/backup/export');
  },

  restoreBackup(backupData: Record<string, unknown>) {
    return apiFetch<{ ok: true }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(backupData),
    });
  },

  sendAiMessage(message: string) {
    return apiFetch<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(
      '/api/ai-assistant',
      {
        method: 'POST',
        body: JSON.stringify({ message }),
      }
    );
  },

  clearAiHistory() {
    return apiFetch<{ chatHistory: ChatMessage[] }>('/api/ai-assistant/history', {
      method: 'DELETE',
    });
  },
};
