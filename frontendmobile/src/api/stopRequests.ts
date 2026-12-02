import { guestHeaders } from './boardings';
import { request } from './client';

export type AvailableStopItem = {
  stopId: number;
  code: string;
  name: string;
  sequence: number;
  latitude: number;
  longitude: number;
  passed: boolean;
  available: boolean;
};

export type StopRequestItem = {
  id: number;
  boardingId: number;
  vehicleId: number;
  lineRouteId: number;
  stopId: number;
  stopSequence: number;
  status: 'sent' | 'upcoming' | 'closed';
  closeReason: string | null;
  requestedAt: string;
  closedAt: string | null;
  stop: {
    id: number;
    code: string;
    name: string;
    latitude: number;
    longitude: number;
  } | null;
};

export type LiveVehiclePosition = {
  id: number;
  code: string;
  lineCode: string;
  lineColor: string;
  latitude: number;
  longitude: number;
  lastReportedAt: string;
};

export type AvailableStopsResponse = {
  boardingId: number;
  vehicleId: number;
  currentSequence: number;
  locationStale: boolean;
  vehicle: LiveVehiclePosition;
  stops: AvailableStopItem[];
  activeRequest: StopRequestItem | null;
  latestRequest: StopRequestItem | null;
};

export async function getAvailableStops() {
  return request<AvailableStopsResponse>('/stop-requests/available-stops', {
    headers: await guestHeaders(),
  });
}

export async function createStopRequest(stopId: number) {
  return request<StopRequestItem>('/stop-requests', {
    method: 'POST',
    headers: await guestHeaders(),
    body: JSON.stringify({ stopId }),
  });
}