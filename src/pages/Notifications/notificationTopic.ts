import {
  Bell, CalendarDays, CloudRain, Droplets, FileText, FlaskConical, Newspaper, Satellite, ShieldAlert, Sprout, type LucideIcon,
} from 'lucide-react';
import type { StoredInboxNotification } from '../../features/notifications/services/notificationInboxState.service';

type Topic = { label: string; tone: 'red' | 'green' | 'sky' | 'blue' | 'amber' | 'brown' | 'violet' | 'teal'; Icon: LucideIcon };

const TOPICS: Array<[RegExp, Topic]> = [
  [/pusulapdf|rapor/, { label: 'Rapor', tone: 'violet', Icon: FileText }],
  [/yabancı ot/, { label: 'Yabancı ot', tone: 'green', Icon: Sprout }],
  [/^weather|don /, { label: 'Hava', tone: 'sky', Icon: CloudRain }],
  [/risk|hastalık|zararlı|sinyalleri|gerileme/, { label: 'Risk', tone: 'red', Icon: ShieldAlert }],
  [/irrigation|sulama/, { label: 'Sulama', tone: 'blue', Icon: Droplets }],
  [/weather|hava|yağış|rüzg[aâ]r|ilaçlama/, { label: 'Hava', tone: 'sky', Icon: CloudRain }],
  [/nutrition|soil|toprak|gübre/, { label: 'Toprak', tone: 'brown', Icon: FlaskConical }],
  [/satellite|uydu|ndvi/, { label: 'Uydu', tone: 'teal', Icon: Satellite }],
  [/phenology|calendar|evre|takvim/, { label: 'Takvim', tone: 'amber', Icon: CalendarDays }],
  [/haber|makale|news|content/, { label: 'Haber', tone: 'violet', Icon: Newspaper }],
];

/** Bildirimin konusunu bulur: önce kaynağına ve başlığına bakar, renk ve simge konudan gelir. */
export function notificationTopic(item: StoredInboxNotification): Topic {
  const text = `${item.source ?? ''} ${item.target ?? ''} ${item.title ?? ''} `.toLocaleLowerCase('tr-TR');
  return TOPICS.find(([pattern]) => pattern.test(text))?.[1]
    ?? (/danger|critical/.test(String(item.severity))
      ? { label: 'Önemli', tone: 'red', Icon: ShieldAlert }
      : { label: 'Bilgi', tone: 'green', Icon: Bell });
}

/** Aynı tarlada aynı başlıkla tekrar gelenleri tek kartta toplar; ilk sıradaki kartta görünür. */
export function groupNotifications(items: StoredInboxNotification[]): StoredInboxNotification[][] {
  const groups = new Map<string, StoredInboxNotification[]>();
  for (const item of items) {
    const title = String(item.title ?? '').trim().toLocaleLowerCase('tr-TR');
    // Raporların her biri ayrı dosyadır; içerik bildirimleri de ayrı yazıya gider.
    const single = !title || item.source === 'pusulapdf' || Boolean((item.data as Record<string, unknown> | undefined)?.contentId);
    const key = single ? `id:${item.id}` : `${item.fieldId ?? ''}|${title}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()];
}

/** Kartları telefonun bildirim ekranı gibi güne göre ayırır; gün içindeki önem sırası korunur. */
export function groupByDay(groups: StoredInboxNotification[][], now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = [
    { label: 'Bugün', from: today, items: [] as StoredInboxNotification[][] },
    { label: 'Dün', from: today - 86_400_000, items: [] as StoredInboxNotification[][] },
    { label: 'Daha önce', from: -Infinity, items: [] as StoredInboxNotification[][] },
  ];
  for (const group of groups) {
    const time = new Date(group[0].updatedAt ?? group[0].createdAt ?? 0).getTime() || 0;
    (days.find((day) => time >= day.from) ?? days[2]).items.push(group);
  }
  return days.filter((day) => day.items.length > 0);
}
