import type { OperationalStatus } from '@/api/admin';

// Texto para mostrar al administrador (el valor guardado va en minúscula).
export const STATUS_LABEL: Record<OperationalStatus, string> = {
  operativo: 'Operativo',
  'operativo con observaciones': 'Operativo con observaciones',
  'en mantenimiento': 'En mantenimiento',
  'fuera de servicio': 'Fuera de servicio',
};

export const STATUS_HELP: Record<OperationalStatus, string> = {
  operativo: 'Funciona con normalidad.',
  'operativo con observaciones': 'Circula, pero con un detalle que debe revisarse.',
  'en mantenimiento': 'Sale de circulación mientras se repara.',
  'fuera de servicio': 'Sale de circulación y no se asigna a turnos.',
};

export const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};