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