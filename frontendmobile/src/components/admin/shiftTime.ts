// Ayudantes de fecha y hora para turnos. Todo se maneja en la hora local del dispositivo
// y se envía al backend como ISO con zona horaria.

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// "2026-12-14" -> Date local a medianoche; null si no es una fecha real.
export function parseDateInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d, 0, 0, 0, 0);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

export const isValidTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());

// Combina fecha ("YYYY-MM-DD") y hora ("HH:MM") locales y devuelve ISO.
export function combine(dateValue: string, timeValue: string): string | null {
  const day = parseDateInput(dateValue);
  if (!day || !isValidTime(timeValue)) return null;
  const [h, mi] = timeValue.trim().split(':').map(Number);
  day.setHours(h, mi, 0, 0);
  return day.toISOString();
}

export function dayBounds(day: Date): { from: string; to: string } {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString() };
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const formatTime = (iso: string) => toTimeInput(new Date(iso));

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const formatDayLabel = (d: Date) =>
  `${WEEKDAYS[d.getDay()]} ${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;