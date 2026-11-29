export type LanguageCode = 'en' | 'te' | 'hi' | 'ta';
export type ThemeMode = 'light' | 'dark';
export type AlarmSound =
  | 'gentle'
  | 'digital_pulse'
  | 'soft_whistle'
  | 'calming_nature'
  | 'clinical';
export type MedicineAlarmSound = 'default' | AlarmSound;

export type MedicineType =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'injection'
  | 'drops'
  | 'inhaler'
  | 'topical';

export type MedicineFrequency = 'daily' | 'weekly' | 'custom';

export type MealInstruction =
  | 'before_food'
  | 'after_food'
  | 'with_food'
  | 'empty_stomach'
  | 'bedtime';

export type DoseStatus = 'taken' | 'skipped' | 'snoozed' | 'missed';
export type NoteCategory = 'health_update' | 'doctor_instruction' | 'appointment';

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface HealthInfo {
  bloodGroup: string;
  allergies: string;
  conditions: string;
  doctorName: string;
}

export interface UserProfile {
  userId: string;
  name: string;
  age: string;
  mobile: string;
  email: string;
  photoDataUrl: string;
  emergencyContact: EmergencyContact;
  healthInfo: HealthInfo;
  theme: ThemeMode;
  language: LanguageCode;
  alarmSound: AlarmSound;
  alarmVolume: number;
  alarmRepeat: 1 | 2 | 3;
  vibrationEnabled: boolean;
  remindersEnabled: boolean;
  hydrationGoalMl: number;
  sleepTargetTime: string;
  exerciseGoalMins: number;
  updatedAt: string;
}

export interface Medicine {
  id: string;
  userId: string;
  name: string;
  photoDataUrl: string;
  dosage: string;
  quantity: number;
  lowStockThreshold: number;
  type: MedicineType;
  startDate: string;
  endDate: string;
  frequency: MedicineFrequency;
  customDays: number[]; // 0 = Sun ... 6 = Sat
  times: string[]; // ['08:00', '20:00']
  instructions: MealInstruction;
  alarmSound?: MedicineAlarmSound;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DoseLog {
  id: string;
  userId: string;
  medicineId: string;
  medicineName: string;
  dosage: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  status: DoseStatus;
  snoozeUntil?: string | null;
  recordedAt: string;
}

export interface HealthNote {
  id: string;
  userId: string;
  title: string;
  category: NoteCategory;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface WellnessLog {
  userId: string;
  date: string;
  waterMl: number;
  exerciseDone: boolean;
  sleepLogged: boolean;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface BootstrapData {
  profile: UserProfile;
  medicines: Medicine[];
  history: DoseLog[];
  notes: HealthNote[];
  wellness: WellnessLog;
  chatHistory: ChatMessage[];
}

export interface ActiveReminderAlert {
  medicine: Medicine;
  scheduledDate: string;
  scheduledTime: string;
  isSnoozeFollowUp?: boolean;
}
