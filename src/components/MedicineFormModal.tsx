import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Images,
  Pill,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type {
  AlarmSound,
  LanguageCode,
  MealInstruction,
  Medicine,
  MedicineAlarmSound,
  MedicineFrequency,
  MedicineType,
} from '../types.ts';
import {
  ALARM_SOUND_ASSETS,
  ALARM_SOUND_LABELS,
  playAlarmSound,
  resizeImageFileToDataUrl,
  resolveEffectiveAlarmSound,
} from '../utils/audioAndNotify.ts';
import { todayDateStr } from '../utils/scheduleHelpers.ts';

interface MedicineFormModalProps {
  open: boolean;
  editingMedicine: Medicine | null;
  language: LanguageCode;
  globalAlarmSound: AlarmSound;
  alarmVolume: number;
  vibrationEnabled: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<Medicine, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<void>;
}

const WEEKDAYS = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

const MED_TYPES: MedicineType[] = [
  'tablet',
  'capsule',
  'syrup',
  'injection',
  'drops',
  'inhaler',
  'topical',
];

const INSTRUCTIONS: MealInstruction[] = [
  'before_food',
  'after_food',
  'with_food',
  'empty_stomach',
  'bedtime',
];

const MEDICINE_PLACEHOLDER_GALLERY: {
  id: string;
  label: string;
  type: MedicineType;
  src: string;
}[] = [
  {
    id: 'tablets',
    label: 'Tablet Strip',
    type: 'tablet',
    src: '/src/assets/images/med_gallery_tablets_1795966381126.jpg',
  },
  {
    id: 'capsules',
    label: 'Capsule Bottle',
    type: 'capsule',
    src: '/src/assets/images/med_gallery_capsules_1795966382554.jpg',
  },
  {
    id: 'syrup',
    label: 'Liquid Syrup',
    type: 'syrup',
    src: '/src/assets/images/med_gallery_syrup_1795966383530.jpg',
  },
  {
    id: 'inhaler',
    label: 'Inhaler',
    type: 'inhaler',
    src: '/src/assets/images/med_gallery_inhaler_1795966382585.jpg',
  },
  {
    id: 'drops',
    label: 'Eye Drops',
    type: 'drops',
    src: '/src/assets/images/med_gallery_drops_1795966383988.jpg',
  },
  {
    id: 'ointment',
    label: 'Topical Tube',
    type: 'topical',
    src: '/src/assets/images/med_gallery_ointment_1795966384562.jpg',
  },
];

export default function MedicineFormModal({
  open,
  editingMedicine,
  language,
  globalAlarmSound,
  alarmVolume,
  vibrationEnabled,
  onClose,
  onSave,
}: MedicineFormModalProps) {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [quantity, setQuantity] = useState('30');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [type, setType] = useState<MedicineType>('tablet');
  const [startDate, setStartDate] = useState(todayDateStr());
  const [endDate, setEndDate] = useState('');
  const [frequency, setFrequency] = useState<MedicineFrequency>('daily');
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [instructions, setInstructions] = useState<MealInstruction>('after_food');
  const [alarmSound, setAlarmSound] = useState<MedicineAlarmSound>('default');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [photoSourceMode, setPhotoSourceMode] = useState<'none' | 'camera' | 'gallery'>('none');
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewImgFailed, setPreviewImgFailed] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(
    async (facing: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError('');
      setPhotoSourceMode('camera');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          'Live camera preview is unavailable here. Use the device camera picker or choose from the sample gallery.'
        );
        return;
      }

      setCameraLoading(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 720 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError(
          'Camera access was blocked or no camera was detected. Use the device camera picker or select a sample photo below.'
        );
      } finally {
        setCameraLoading(false);
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (!open) {
      stopCameraStream();
      setPhotoSourceMode('none');
      setCameraError('');
      return;
    }
    setError('');
    setCameraError('');
    setPhotoSourceMode('none');
    setPreviewImgFailed(false);
    if (editingMedicine) {
      setName(editingMedicine.name);
      setDosage(editingMedicine.dosage);
      setQuantity(String(editingMedicine.quantity));
      setLowStockThreshold(String(editingMedicine.lowStockThreshold));
      setType(editingMedicine.type);
      setStartDate(editingMedicine.startDate || todayDateStr());
      setEndDate(editingMedicine.endDate || '');
      setFrequency(editingMedicine.frequency);
      setCustomDays(
        editingMedicine.customDays?.length ? editingMedicine.customDays : [0, 1, 2, 3, 4, 5, 6]
      );
      setTimes(editingMedicine.times?.length ? editingMedicine.times : ['08:00']);
      setInstructions(editingMedicine.instructions);
      setAlarmSound(editingMedicine.alarmSound || 'default');
      setNotes(editingMedicine.notes || '');
      setPhotoDataUrl(editingMedicine.photoDataUrl || '');
      setActive(editingMedicine.active);
    } else {
      setName('');
      setDosage('');
      setQuantity('30');
      setLowStockThreshold('5');
      setType('tablet');
      setStartDate(todayDateStr());
      setEndDate('');
      setFrequency('daily');
      setCustomDays([0, 1, 2, 3, 4, 5, 6]);
      setTimes(['08:00']);
      setInstructions('after_food');
      setAlarmSound('default');
      setNotes('');
      setPhotoDataUrl('');
      setActive(true);
    }
    return () => {
      stopCameraStream();
    };
  }, [open, editingMedicine, stopCameraStream]);

  if (!open) return null;

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
      setPhotoDataUrl(dataUrl);
      setPreviewImgFailed(false);
      stopCameraStream();
      setPhotoSourceMode('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  }

  function handleCaptureCameraFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera feed is still warming up. Please wait a moment and try again.');
      return;
    }
    const maxDim = 360;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Could not capture photo from camera.');
      return;
    }
    ctx.drawImage(video, 0, 0, width, height);
    setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.82));
    setPreviewImgFailed(false);
    stopCameraStream();
    setPhotoSourceMode('none');
  }

  function handleToggleCameraFacing() {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    void startCameraStream(nextFacing);
  }

  function toggleCustomDay(day: number) {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  }

  function updateTimeSlot(idx: number, val: string) {
    setTimes((prev) => prev.map((item, i) => (i === idx ? val : item)));
  }

  function addTimeSlot() {
    if (times.length >= 6) return;
    setTimes((prev) => [...prev, '20:00']);
  }

  function removeTimeSlot(idx: number) {
    if (times.length <= 1) return;
    setTimes((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Medicine name is required.');
      return;
    }
    const validTimes = Array.from(new Set(times.filter((v) => /^\d{2}:\d{2}$/.test(v)))).sort();
    if (validTimes.length === 0) {
      setError('Please enter at least one valid reminder time.');
      return;
    }
    if (frequency === 'custom' && customDays.length === 0) {
      setError('Select at least one day of the week for custom schedules.');
      return;
    }
    if (endDate && startDate && endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setBusy(true);
    try {
      await onSave(
        {
          name: name.trim(),
          photoDataUrl,
          dosage: dosage.trim() || '1 dose',
          quantity: Math.max(0, Number(quantity) || 0),
          lowStockThreshold: Math.max(1, Number(lowStockThreshold) || 5),
          type,
          startDate,
          endDate,
          frequency,
          customDays,
          times: validTimes,
          instructions,
          alarmSound,
          notes: notes.trim(),
          active,
        },
        editingMedicine?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medicine.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="med-form-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col shadow-xl overflow-hidden">
        <div className="px-6 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
            <h2
              id="med-form-title"
              className="text-lg font-display font-bold text-slate-900 dark:text-white"
            >
              {editingMedicine ? t(language, 'editMedicine') : t(language, 'addMedicine')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 text-xs font-medium"
            >
              {error}
            </div>
          )}

          {/* Visual Identification Photo + Name */}
          <div className="space-y-3">
            <div className="flex items-start gap-4">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex flex-col items-center justify-center overflow-hidden">
                  {photoDataUrl && !previewImgFailed ? (
                    <img
                      src={photoDataUrl}
                      alt={name ? `${name} identification photo` : 'Medicine identification preview'}
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400">
                      <Pill className="w-6 h-6" />
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        No photo
                      </span>
                    </div>
                  )}
                </div>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl('');
                      setPreviewImgFailed(false);
                    }}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Medicine Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Metformin 500mg"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                {/* Photo Source Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (photoSourceMode === 'camera') {
                        stopCameraStream();
                        setPhotoSourceMode('none');
                      } else {
                        void startCameraStream(cameraFacing);
                      }
                    }}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      photoSourceMode === 'camera'
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{photoSourceMode === 'camera' ? 'Close Camera' : 'Camera'}</span>
                  </button>

                  <label className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      setPhotoSourceMode((prev) => (prev === 'gallery' ? 'none' : 'gallery'));
                    }}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      photoSourceMode === 'gallery'
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Images className="w-3.5 h-3.5" />
                    <span>Gallery</span>
                  </button>

                  <input
                    ref={nativeCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </div>
              </div>
            </div>

            {/* Live Camera Capture Viewfinder */}
            {photoSourceMode === 'camera' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Camera Photo Capture
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleCameraFacing}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-white dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Flip Camera</span>
                  </button>
                </div>

                {cameraError ? (
                  <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
                    <p>{cameraError}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => nativeCameraInputRef.current?.click()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Open Device Camera Picker</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoSourceMode('gallery')}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Use Sample Gallery
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-900 flex items-center justify-center">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      {cameraLoading && (
                        <div className="absolute inset-0 bg-slate-900/70 flex items-center justify-center text-xs font-medium text-white">
                          Starting camera...
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          stopCameraStream();
                          setPhotoSourceMode('none');
                        }}
                        className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={cameraLoading}
                        onClick={handleCaptureCameraFrame}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Capture Medicine Photo</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Placeholder Medicine Visual Identification Gallery */}
            {photoSourceMode === 'gallery' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Placeholder Visual Gallery
                  </p>
                  <button
                    type="button"
                    onClick={() => setPhotoSourceMode('none')}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Done
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pick a visual reference image to identify this medicine at a glance.
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {MEDICINE_PLACEHOLDER_GALLERY.map((item) => {
                    const selected = photoDataUrl === item.src;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPhotoDataUrl(item.src);
                          setPreviewImgFailed(false);
                        }}
                        className={`group relative rounded-xl border p-1 text-left transition-colors ${
                          selected
                            ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 ring-2 ring-sky-500/30'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400'
                        }`}
                      >
                        <div className="aspect-square w-full rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img
                            src={item.src}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="block mt-1 text-[10px] font-medium text-slate-700 dark:text-slate-300 truncate text-center">
                          {item.label}
                        </span>
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-sky-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Dosage
              </label>
              <input
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g. 1 tablet / 5 ml"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Medicine Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as MedicineType)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {MED_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {t(language, mt)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Stock Quantity
              </label>
              <input
                type="number"
                min={0}
                max={2000}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Low-Stock Alert At
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                End Date (Optional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Schedule Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as MedicineFrequency)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="daily">{t(language, 'daily')}</option>
                <option value="weekly">{t(language, 'weekly')}</option>
                <option value="custom">{t(language, 'custom')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Meal Instructions
              </label>
              <select
                value={instructions}
                onChange={(e) => setInstructions(e.target.value as MealInstruction)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {INSTRUCTIONS.map((inst) => (
                  <option key={inst} value={inst}>
                    {t(language, inst)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {frequency === 'custom' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Days
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map((w) => {
                  const selected = customDays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleCustomDay(w.day)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reminder Times */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Reminder Times *
              </label>
              {times.length < 6 && (
                <button
                  type="button"
                  onClick={addTimeSlot}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 inline-flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add time</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {times.map((tm, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  <input
                    type="time"
                    value={tm}
                    onChange={(e) => updateTimeSlot(idx, e.target.value)}
                    className="flex-1 min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  {times.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeTimeSlot(idx)}
                      aria-label="Remove time slot"
                      className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="med-alarm-sound"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Medicine Alarm Sound
            </label>
            <div className="flex items-center gap-2">
              <select
                id="med-alarm-sound"
                value={alarmSound}
                onChange={(e) => setAlarmSound(e.target.value as MedicineAlarmSound)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="default">
                  Use Global Default ({ALARM_SOUND_LABELS[globalAlarmSound]})
                </option>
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
                    resolveEffectiveAlarmSound(alarmSound, globalAlarmSound),
                    vibrationEnabled,
                    alarmVolume
                  )
                }
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              >
                <Volume2 className="w-4 h-4" />
                <span>Preview</span>
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {alarmSound === 'default'
                ? `Inherits your global default alarm sound (${ALARM_SOUND_LABELS[globalAlarmSound]}).`
                : `Unique alert sound set for this medicine: ${
                    ALARM_SOUND_ASSETS.find((a) => a.id === alarmSound)?.label ||
                    ALARM_SOUND_LABELS[alarmSound]
                  }.`}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Extra Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Take with a full glass of water"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Active Reminder Schedule
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => setActive((v) => !v)}
              className={`w-12 h-7 rounded-full transition-colors p-1 ${
                active ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  active ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {busy ? 'Saving...' : editingMedicine ? 'Save Changes' : 'Save Medicine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
