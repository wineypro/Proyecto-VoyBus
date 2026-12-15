import { request } from './client';

export type DriverLine = {
  id: number;
  code: string;
  name: string;
  color: string;
};

export type DriverVehicle = {
  id: number;
  code: string;
  plate: string;
  status: string;
  capacity: number;
  operationalStatus: string;
  latitude: number;
  longitude: number;
  lastReportedAt: string;
  locationStale: boolean;
  line: DriverLine | null;
};

export type DriverStop = {
  stopId: number;
  code: string;
  name: string;
  sequence: number;
  latitude: number;
  longitude: number;
};

export type DriverTrip = {
  id: number;
  shiftId: number;
  lineRouteId: number;
  sequence: number;
  status: 'pending' | 'in_progress' | 'completed';
  plannedStartAt: string;
  plannedEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
  route: {
    id: number;
    direction: string;
    origin: string;
    destination: string;
    schedule: string;
    line: DriverLine | null;
  } | null;
  stops: DriverStop[];
};

export type DriverShiftSummary = {
  id: number;
  status: string;
  plannedStartAt: string;
  plannedEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
};

export type DriverAssignmentResponse = {
  shift: DriverShiftSummary | null;
  vehicle: DriverVehicle | null;
  trips: DriverTrip[];
  currentTrip: DriverTrip | null;
};

export type CurrentTripResponse = {
  trip: DriverTrip;
  vehicle: DriverVehicle | null;
} | null;

export type UpdateLocationResponse = {
  vehicleId: number;
  latitude: number;
  longitude: number;
  lastReportedAt: string;
  locationStale: boolean;
};

export type FinishTripResponse = {
  tripId: number;
  status: 'completed';
  actualStartAt: string | null;
  actualEndAt: string;
  unlinkedPassengers: number;
};

export type DriverStopAlert = {
  stopId: number;
  stopCode: string;
  stopName: string;
  stopSequence: number;
  requestCount: number;
  requestIds: number[];
  latestRequestedAt: string;
};

export type DriverAlertsResponse = {
  activeTripId: number | null;
  vehicleId: number | null;
  lineRouteId: number | null;
  currentStopSequence: number | null;
  totalRequests: number;
  alerts: DriverStopAlert[];
  checkedAt: string;
};

export type OperationalStatus =
  | 'operativo'
  | 'operativo con observaciones'
  | 'fuera de servicio';

export type DriverShiftDetail = {
  id: number;
  driverId: number;
  vehicleId: number;
  status: 'scheduled' | 'in_progress' | 'completed';
  plannedStartAt: string;
  plannedEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
  initialVehicleStatus: OperationalStatus | null;
  finalVehicleStatus: OperationalStatus | null;
  justification: string | null;
  delayToleranceMinutes: number;
  startDelayMinutes: number | null;
  endDelayMinutes: number | null;
  isDelayed: boolean;
  isEarlyEnd: boolean;
  vehicle: DriverVehicle | null;
  trips: DriverTrip[];
};

export type DriverIncident = {
  id: number;
  vehicleId: number;
  driverId: number;
  description: string;
  reportedAt: string;
};

export type DriverVehicleStatusLog = {
  id: number;
  vehicleId: number;
  status: OperationalStatus;
  reason: string | null;
  changedByUserId: number;
  changedAt: string;
};

export type DriverShiftsResponse = {
  delayToleranceMinutes: number;
  shifts: DriverShiftDetail[];
  incidents: DriverIncident[];
  statusLogs: DriverVehicleStatusLog[];
};

export async function getDriverAssignment() {
  return request<DriverAssignmentResponse>('/driver/assignment');
}

export async function getCurrentDriverTrip() {
  return request<CurrentTripResponse>('/driver/trips/current');
}

export async function startDriverTrip(shiftTripId?: number) {
  return request<CurrentTripResponse>('/driver/trips', {
    method: 'POST',
    body: JSON.stringify(shiftTripId ? { shiftTripId } : {}),
  });
}

export async function updateDriverLocation(latitude: number, longitude: number) {
  return request<UpdateLocationResponse>('/driver/trips/current/location', {
    method: 'PATCH',
    body: JSON.stringify({ latitude, longitude }),
  });
}

export async function finishDriverTrip() {
  return request<FinishTripResponse>('/driver/trips/current/finish', {
    method: 'POST',
  });
}

export async function getDriverAlerts() {
  return request<DriverAlertsResponse>('/driver/alerts');
}

export async function getDriverShifts() {
  return request<DriverShiftsResponse>('/driver/shifts');
}

export async function startDriverShift(
  shiftId: number,
  vehicleStatus?: OperationalStatus,
  reason?: string,
) {
  return request<DriverShiftDetail>(`/driver/shifts/${shiftId}/start`, {
    method: 'POST',
    body: JSON.stringify({
      ...(vehicleStatus ? { vehicleStatus } : {}),
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    }),
  });
}

export async function finishDriverShift(
  shiftId: number,
  vehicleStatus?: OperationalStatus,
  reason?: string,
) {
  return request<DriverShiftDetail>(`/driver/shifts/${shiftId}/finish`, {
    method: 'POST',
    body: JSON.stringify({
      ...(vehicleStatus ? { vehicleStatus } : {}),
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    }),
  });
}

export async function updateDriverVehicleStatus(
  operationalStatus: OperationalStatus,
  reason?: string,
) {
  return request<{ vehicle: DriverVehicle; log: DriverVehicleStatusLog }>(
    '/driver/vehicle/status',
    {
      method: 'PATCH',
      body: JSON.stringify({
        operationalStatus,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      }),
    },
  );
}

export async function createDriverIncident(description: string) {
  return request<DriverIncident>('/driver/incidents', {
    method: 'POST',
    body: JSON.stringify({ description: description.trim() }),
  });
}

export async function updateDriverShiftJustification(
  shiftId: number,
  justification: string,
) {
  return request<DriverShiftDetail>(`/driver/shifts/${shiftId}/justification`, {
    method: 'PATCH',
    body: JSON.stringify({ justification: justification.trim() }),
  });
}