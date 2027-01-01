import type { AdminUserSummary } from './adminControl.service';

// Anahtarlar admin-control-center içindeki EVENT_SOURCES kind değerleriyle aynıdır.
export const FEATURES: Array<{ kind: string; label: string }> = [
  { kind: 'field', label: 'Tarla ekleme' },
  { kind: 'pdf', label: 'PusulaPDF' },
  { kind: 'photo_ai', label: 'Fotoğrafla teşhis' },
  { kind: 'pusula_ai', label: 'Pusula AI' },
  { kind: 'activity', label: 'Tarla işlemi' },
  { kind: 'todo', label: 'Görev' },
  { kind: 'reminder', label: 'Hatırlatma' },
  { kind: 'inventory', label: 'Depom' },
  { kind: 'note', label: 'Not' },
  { kind: 'observation', label: 'Gözlem fotoğrafı' },
  { kind: 'ad', label: 'Ödüllü reklam' },
  { kind: 'issue', label: 'Sorun bildirme' },
];

export const featureCount = (user: AdminUserSummary, kind: string) => user.features_30?.[kind] ?? 0;
