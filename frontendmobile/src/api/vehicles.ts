import { request } from './client';

export type ActiveVehicle = {
  id: number;
  code: string;
  plate: string;
  lineId: number;
  lineCode: string;
  lineName: string;
  lineColor: string;
  lineRouteId: number;
  direction: string | null;
  latitude: number;
  longitude: number;
  status: string;
  lastReportedAt: string;
};

export function getActiveVehicles(filters?: { lineId?: number; lineRouteId?: number }) {
  const params = new URLSearchParams();
  if (filters?.lineId) params.set('lineId', String(filters.lineId));
  if (filters?.lineRouteId) params.set('lineRouteId', String(filters.lineRouteId));
  const qs = params.toString();
  return request<ActiveVehicle[]>(qs ? `/vehicles?${qs}` : '/vehicles');
}