import type { AlarmSound } from '../types.ts';

export interface AlarmSoundAsset {
  id: AlarmSound;
  label: string;
  description: string;
}

export const ALARM_SOUND_ASSETS: AlarmSoundAsset[] = [
  {
    id: 'gentle',
    label: 'Gentle Chime',
    description: 'Soft ascending harmonic tones',
  },
  {
    id: 'digital_pulse',
    label: 'Digital Pulse',
    description: 'Crisp dual-tone digital reminder',
  },
  {
    id: 'soft_whistle',
    label: 'Soft Whistle',
    description: 'Smooth melodic glide notes',
  },
  {
    id: 'calming_nature',
    label: 'Calming Nature',
    description: 'Warm layered chord progression',
  },
  {
    id: 'clinical',
    label: 'Clinical Bell',
    description: 'Clear healthcare alert bell',
  },
];

export const ALARM_SOUND_LABELS: Record<AlarmSound, string> = {
  gentle: 'Gentle Chime',
  digital_pulse: 'Digital Pulse',
  soft_whistle: 'Soft Whistle',
  calming_nature: 'Calming Nature',
  clinical: 'Clinical Bell',
};

export function resolveEffectiveAlarmSound(
  medicineSound: 'default' | AlarmSound | undefined,
  globalSound: AlarmSound
): AlarmSound {
  return medicineSound && medicineSound !== 'default' ? medicineSound : globalSound;
}

let sharedAudioCtx: AudioContext | null = null;
let activeOscillators: OscillatorNode[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function stopAlarmPreview(): void {
  for (const osc of activeOscillators) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Ignore already-stopped oscillators
    }
  }
  activeOscillators = [];
}

export function playAlarmSound(
  sound: AlarmSound,
  vibrationEnabled: boolean,
  volume = 0.8
): void {
  if (vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([220, 120, 220, 120, 320]);
    } catch {
      // Ignore vibration errors on unsupported devices
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  stopAlarmPreview();

  const clampedVol = Math.max(0.1, Math.min(1, volume));
  const now = ctx.currentTime;

  const playTone = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    gainScale = 0.22,
    glideToFreq?: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    if (glideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(glideToFreq, now + startOffset + duration * 0.85);
    }
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainScale * clampedVol, now + startOffset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
    activeOscillators.push(osc);
    osc.onended = () => {
      activeOscillators = activeOscillators.filter((node) => node !== osc);
    };
  };

  if (sound === 'gentle') {
    playTone(523.25, 0, 0.25, 'sine', 0.18);
    playTone(659.25, 0.2, 0.28, 'sine', 0.2);
    playTone(783.99, 0.42, 0.4, 'sine', 0.22);
  } else if (sound === 'digital_pulse') {
    playTone(880, 0, 0.12, 'triangle', 0.2);
    playTone(1174.66, 0.16, 0.12, 'triangle', 0.22);
    playTone(880, 0.36, 0.12, 'triangle', 0.2);
    playTone(1174.66, 0.52, 0.22, 'triangle', 0.22);
  } else if (sound === 'soft_whistle') {
    playTone(698.46, 0, 0.42, 'sine', 0.16, 987.77);
    playTone(783.99, 0.46, 0.45, 'sine', 0.18, 1046.5);
  } else if (sound === 'calming_nature') {
    playTone(440, 0, 0.45, 'sine', 0.15);
    playTone(554.37, 0.16, 0.45, 'sine', 0.16);
    playTone(659.25, 0.32, 0.5, 'sine', 0.17);
    playTone(880, 0.5, 0.65, 'sine', 0.18);
  } else {
    playTone(880, 0, 0.16, 'triangle', 0.22);
    playTone(880, 0.24, 0.16, 'triangle', 0.22);
    playTone(1046.5, 0.48, 0.3, 'triangle', 0.24);
  }
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      tag: `medicare-${title}`,
    });
  } catch {
    // Ignore errors in restricted iframe environments
  }
}

export async function resizeImageFileToDataUrl(file: File, maxDimension = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
