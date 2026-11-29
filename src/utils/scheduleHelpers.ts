import type { DoseLog, DoseStatus, Medicine } from '../types.ts';

export type TimePeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export interface ScheduledSlot {
  medicine: Medicine;
  scheduledDate: string;
  scheduledTime: string;
  period: TimePeriod;
  log?: DoseLog;
  effectiveStatus: DoseStatus | 'upcoming' | 'due';
}

export function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return '—';
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function getTimePeriod(hhmm: string): TimePeriod {
  const [h] = hhmm.split(':').map(Number);
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

export function isMedicineScheduledOnDate(med: Medicine, dateStr: string): boolean {
  if (!med.active) return false;
  if (med.startDate && dateStr < med.startDate) return false;
  if (med.endDate && dateStr > med.endDate) return false;

  if (med.frequency === 'daily') return true;

  const targetDate = new Date(`${dateStr}T12:00:00`);
  const dayOfWeek = targetDate.getDay();

  if (med.frequency === 'weekly') {
    const startRef = med.startDate ? new Date(`${med.startDate}T12:00:00`) : targetDate;
    return dayOfWeek === startRef.getDay();
  }

  return Array.isArray(med.customDays) && med.customDays.includes(dayOfWeek);
}

export function buildDailyScheduleSlots(
  medicines: Medicine[],
  history: DoseLog[],
  dateStr: string
): ScheduledSlot[] {
  const today = todayDateStr();
  const nowMinutes = timeToMinutes(currentTimeHHMM());
  const slots: ScheduledSlot[] = [];

  for (const med of medicines) {
    if (!isMedicineScheduledOnDate(med, dateStr)) continue;
    for (const time of med.times) {
      const log = history.find(
        (h) =>
          h.medicineId === med.id &&
          h.scheduledDate === dateStr &&
          h.scheduledTime === time
      );

      let effectiveStatus: ScheduledSlot['effectiveStatus'] = 'upcoming';
      if (log) {
        effectiveStatus = log.status;
      } else if (dateStr < today) {
        effectiveStatus = 'missed';
      } else if (dateStr === today) {
        const slotMins = timeToMinutes(time);
        if (nowMinutes - slotMins > 45) {
          effectiveStatus = 'missed';
        } else if (nowMinutes >= slotMins && nowMinutes - slotMins <= 45) {
          effectiveStatus = 'due';
        } else {
          effectiveStatus = 'upcoming';
        }
      }

      slots.push({
        medicine: med,
        scheduledDate: dateStr,
        scheduledTime: time,
        period: getTimePeriod(time),
        log,
        effectiveStatus,
      });
    }
  }

  return slots.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}

export function computeAdherenceStats(
  medicines: Medicine[],
  history: DoseLog[],
  daysBack: number
): { taken: number; skipped: number; missed: number; totalExpected: number; adherencePct: number } {
  const today = new Date(`${todayDateStr()}T12:00:00`);
  let taken = 0;
  let skipped = 0;
  let missed = 0;
  let totalExpected = 0;

  for (let i = 0; i < daysBack; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

    const slots = buildDailyScheduleSlots(medicines, history, dateStr);
    for (const slot of slots) {
      if (slot.effectiveStatus === 'upcoming') continue;
      totalExpected += 1;
      if (slot.effectiveStatus === 'taken') taken += 1;
      else if (slot.effectiveStatus === 'skipped') skipped += 1;
      else if (slot.effectiveStatus === 'missed') missed += 1;
    }
  }

  const adherencePct = totalExpected > 0 ? Math.round((taken / totalExpected) * 100) : 100;
  return { taken, skipped, missed, totalExpected, adherencePct };
}

export function exportHistoryCsv(history: DoseLog[]): string {
  const header = ['Date', 'Scheduled Time', 'Medicine', 'Dosage', 'Status', 'Recorded At'];
  const rows = history
    .slice()
    .sort((a, b) => `${b.scheduledDate} ${b.scheduledTime}`.localeCompare(`${a.scheduledDate} ${a.scheduledTime}`))
    .map((h) =>
      [h.scheduledDate, h.scheduledTime, h.medicineName, h.dosage, h.status, h.recordedAt]
        .map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`)
        .join(',')
    );
  return [header.join(','), ...rows].join('\n');
}

export function buildDailyDoseHistoryCsv(
  medicines: Medicine[],
  history: DoseLog[],
  selectedDate: string,
  daysBack: number
): { csv: string; rowCount: number } {
  const header = [
    'Date',
    'Scheduled Time',
    'Time (12h)',
    'Medicine',
    'Dosage',
    'Type',
    'Instructions',
    'Status',
    'Recorded At',
  ];

  const rowMap = new Map<string, string[]>();
  const medById = new Map(medicines.map((m) => [m.id, m]));

  // 1. Include all explicitly recorded dose logs
  for (const h of history) {
    if (daysBack === 1 && h.scheduledDate !== selectedDate) continue;
    const med = medById.get(h.medicineId);
    const key = `${h.scheduledDate}|${h.scheduledTime}|${h.medicineId}`;
    rowMap.set(key, [
      h.scheduledDate,
      h.scheduledTime,
      formatTime12h(h.scheduledTime),
      h.medicineName,
      h.dosage,
      med?.type || '',
      med?.instructions ? med.instructions.replace(/_/g, ' ') : '',
      h.status,
      h.recordedAt,
    ]);
  }

  // 2. Include scheduled daily slots for the selected date (daily) or past N days (weekly/monthly)
  const anchor = new Date(`${(daysBack === 1 ? selectedDate : todayDateStr())}T12:00:00`);
  for (let i = 0; i < daysBack; i++) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

    const slots = buildDailyScheduleSlots(medicines, history, dateStr);
    for (const slot of slots) {
      const key = `${slot.scheduledDate}|${slot.scheduledTime}|${slot.medicine.id}`;
      if (rowMap.has(key)) continue;
      rowMap.set(key, [
        slot.scheduledDate,
        slot.scheduledTime,
        formatTime12h(slot.scheduledTime),
        slot.medicine.name,
        slot.medicine.dosage,
        slot.medicine.type,
        slot.medicine.instructions.replace(/_/g, ' '),
        slot.effectiveStatus,
        slot.log?.recordedAt || '',
      ]);
    }
  }

  const sortedRows = Array.from(rowMap.values()).sort((a, b) =>
    `${b[0]} ${b[1]}`.localeCompare(`${a[0]} ${a[1]}`)
  );

  const csvBody = [
    header.join(','),
    ...sortedRows.map((row) =>
      row.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');

  return {
    csv: `\uFEFF${csvBody}`,
    rowCount: sortedRows.length,
  };
}
