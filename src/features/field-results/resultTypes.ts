export type ResultDay = { date: string; tmin: number | null; rain: number | null; workable: boolean };
export type ResultItem = { id: string; priority: number; tone: 'danger' | 'warning' | 'info'; title: string; action: string; when?: string };
