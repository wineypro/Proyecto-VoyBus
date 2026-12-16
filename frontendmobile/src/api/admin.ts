// Cliente de API para el módulo de Administración (ADM-01 a ADM-04).
// Una función por endpoint. Las pantallas llaman a estas, nunca a fetch directamente.
import { request } from './client';

// ---------- ADM-01: líneas ----------

export type ServiceStatus = 'active' | 'suspended';

export type AdminLine = {
  id: number;
  code: string;
  name: string;
  color: string;
  status: ServiceStatus;
  origin: string;
  destination: string;
  isActive: boolean;
  routesCount: number;
  updatedAt: string;
};

export type AdminLineInput = {
  code: string;
  name: string;
  color: string;
  origin?: string;
  destination?: string;
  status?: ServiceStatus;
};

export type AdminLineStatusInput = {
  status?: ServiceStatus;
  isActive?: boolean;
};

export const getAdminLines = () => request<AdminLine[]>('/admin/lines');

export const createAdminLine = (input: AdminLineInput) =>
  request<AdminLine>('/admin/lines', { method: 'POST', body: input });

export const updateAdminLine = (id: number, input: Partial<Omit<AdminLineInput, 'status'>>) =>
  request<AdminLine>(`/admin/lines/${id}`, { method: 'PATCH', body: input });

export const setAdminLineStatus = (id: number, input: AdminLineStatusInput) =>
  request<AdminLine>(`/admin/lines/${id}/status`, { method: 'PATCH', body: input });

// ---------- ADM-01: paraderos ----------

export type AdminStop = {
  id: number;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  routesCount: number;
  updatedAt: string;
};

export type AdminStopInput = {
  code: string;
  name: string;
  latitude: number;
  longitude: number;
};

export const getAdminStops = () => request<AdminStop[]>('/admin/stops');

export const createAdminStop = (input: AdminStopInput) =>
  request<AdminStop>('/admin/stops', { method: 'POST', body: input });

export const updateAdminStop = (id: number, input: Partial<AdminStopInput>) =>
  request<AdminStop>(`/admin/stops/${id}`, { method: 'PATCH', body: input });

export const setAdminStopStatus = (id: number, isActive: boolean) =>
  request<AdminStop>(`/admin/stops/${id}/status`, { method: 'PATCH', body: { isActive } });


// ---------- ADM-01: recorridos ----------

export const OPERATING_DAYS = [
  'Lunes a Domingo',
  'Lunes a Sábado',
  'Lunes a Viernes',
  'Sábado y Domingo',
] as const;

export type AdminRouteStop = {
  id: number;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  sequence: number;
};

export type AdminRoute = {
  id: number;
  lineId: number;
  lineCode: string | null;
  lineName: string | null;
  lineColor: string | null;
  direction: string;
  operatingDays: string;
  schedule: string; // "HH:MM - HH:MM"
  origin: string;
  destination: string;
  stops: AdminRouteStop[];
};

export type AdminRouteInput = {
  lineId: number;
  direction: string;
  operatingDays: string;
  schedule: string;
  stopIds: number[];
};

export const getAdminRoutes = () => request<AdminRoute[]>('/admin/routes');

export const createAdminRoute = (input: AdminRouteInput) =>
  request<AdminRoute>('/admin/routes', { method: 'POST', body: input });

export const updateAdminRoute = (
  id: number,
  input: Partial<Pick<AdminRouteInput, 'direction' | 'operatingDays' | 'schedule'>>,
) => request<AdminRoute>(`/admin/routes/${id}`, { method: 'PATCH', body: input });

export const replaceAdminRouteStops = (id: number, stopIds: number[]) =>
  request<AdminRoute>(`/admin/routes/${id}/stops`, { method: 'PUT', body: { stopIds } });


// ---------- ADM-02: conductores ----------

export type AdminDriver = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  driverCode: string;
  isActive: boolean;
  updatedAt: string;
};

export type AdminDriverInput = {
  name: string;
  email: string;
  phone?: string;
  driverCode: string;
  password: string;
};

export const getAdminDrivers = () => request<AdminDriver[]>('/admin/drivers');

export const createAdminDriver = (input: AdminDriverInput) =>
  request<AdminDriver>('/admin/drivers', { method: 'POST', body: input });

// phone: '' quita el teléfono.
export const updateAdminDriver = (
  id: number,
  input: Partial<Pick<AdminDriverInput, 'name' | 'email' | 'phone' | 'driverCode'>>,
) => request<AdminDriver>(`/admin/drivers/${id}`, { method: 'PATCH', body: input });

export const setAdminDriverStatus = (id: number, isActive: boolean) =>
  request<AdminDriver>(`/admin/drivers/${id}/status`, { method: 'PATCH', body: { isActive } });

// ---------- ADM-02: vehículos ----------

export const OPERATIONAL_STATUSES = [
  'operativo',
  'operativo con observaciones',
  'en mantenimiento',
  'fuera de servicio',
] as const;

export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];

export type AdminVehicle = {
  id: number;
  code: string;
  plate: string;
  capacity: number;
  operationalStatus: OperationalStatus;
  inService: boolean;
  lineId: number;
  lineCode: string | null;
  lineColor: string | null;
  lineRouteId: number;
  direction: string | null;
  lastReportedAt: string;
  incidentsCount: number;
  currentDriver: { id: number; name: string; driverCode: string } | null;
};

export type AdminVehicleInput = {
  code: string;
  plate: string;
  capacity: number;
  lineId: number;
  lineRouteId: number;
};

export type AdminIncident = {
  id: number;
  description: string;
  reportedAt: string;
  driver: { id: number; name: string; driverCode: string } | null;
};

export type AdminStatusLog = {
  id: number;
  status: OperationalStatus;
  reason: string | null;
  changedAt: string;
  changedBy: string | null;
};

export const getAdminVehicles = () => request<AdminVehicle[]>('/admin/vehicles');

export const createAdminVehicle = (input: AdminVehicleInput) =>
  request<AdminVehicle>('/admin/vehicles', { method: 'POST', body: input });

export const updateAdminVehicle = (id: number, input: Partial<AdminVehicleInput>) =>
  request<AdminVehicle>(`/admin/vehicles/${id}`, { method: 'PATCH', body: input });

export const setAdminVehicleStatus = (id: number, status: OperationalStatus, reason?: string) =>
  request<AdminVehicle>(`/admin/vehicles/${id}/status`, { method: 'PATCH', body: { status, reason } });

export const getAdminVehicleIncidents = (id: number) =>
  request<AdminIncident[]>(`/admin/vehicles/${id}/incidents`);

export const getAdminVehicleStatusHistory = (id: number) =>
  request<AdminStatusLog[]>(`/admin/vehicles/${id}/status-history`);


// ---------- ADM-03: turnos y tolerancia ----------

export type ShiftStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
export type TripStatus = 'pending' | 'in_progress' | 'completed' | string;

export type AdminShiftTrip = {
  id: number;
  sequence: number;
  status: TripStatus;
  lineRouteId: number;
  lineCode: string | null;
  lineColor: string | null;
  direction: string | null;
  plannedStartAt: string;
  plannedEndAt: string;
};

export type AdminShift = {
  id: number;
  status: ShiftStatus;
  plannedStartAt: string;
  plannedEndAt: string;
  justification: string | null;
  editable: boolean;
  driver: { id: number; name: string; driverCode: string } | null;
  vehicle: {
    id: number;
    code: string;
    plate: string;
    lineId: number;
    lineCode: string | null;
    lineColor: string | null;
  } | null;
  trips: AdminShiftTrip[];
};

export type AdminShiftInput = {
  driverId: number;
  vehicleId: number;
  startAt: string; // ISO con zona horaria
  endAt: string;
  trips: { lineRouteId: number; startAt: string; endAt: string }[];
};

export const getAdminShifts = (from: string, to: string) =>
  request<AdminShift[]>(`/admin/shifts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);

export const createAdminShift = (input: AdminShiftInput) =>
  request<AdminShift>('/admin/shifts', { method: 'POST', body: input });

export const updateAdminShift = (id: number, input: Partial<AdminShiftInput>) =>
  request<AdminShift>(`/admin/shifts/${id}`, { method: 'PATCH', body: input });

export const cancelAdminShift = (id: number, reason: string) =>
  request<AdminShift>(`/admin/shifts/${id}/cancel`, { method: 'PATCH', body: { reason } });

export const getDelayTolerance = () => request<{ minutes: number }>('/admin/settings/tolerance');

export const setDelayTolerance = (minutes: number) =>
  request<{ minutes: number }>('/admin/settings/tolerance', { method: 'PATCH', body: { minutes } });


// ---------- ADM-04: monitoreo ----------

export type MonitorVehicle = {
  id: number;
  code: string;
  plate: string;
  lineId: number;
  lineCode: string | null;
  lineName: string | null;
  lineColor: string | null;
  lineRouteId: number | null;
  direction: string | null;
  latitude: number;
  longitude: number;
  lastReportedAt: string | null;
  locationStale: boolean;
  operationalStatus: OperationalStatus;
  onTrip: boolean;
  driver: { id: number; name: string; driverCode: string } | null;
  pendingRequests: number;
  passengersOnBoard: number;
};

export type MonitorVehicleDetail = MonitorVehicle & {
  capacity: number;
  shift: {
    id: number;
    plannedStartAt: string;
    plannedEndAt: string;
    trips: {
      id: number;
      sequence: number;
      status: string;
      direction: string | null;
      lineCode: string | null;
      plannedStartAt: string;
      plannedEndAt: string;
      actualStartAt: string | null;
      actualEndAt: string | null;
    }[];
  } | null;
  stops: {
    sequence: number;
    stopId: number;
    code: string;
    name: string;
    latitude: number;
    longitude: number;
    pendingRequests: number;
  }[];
  incidents: AdminIncident[];
};

export const getMonitorVehicles = () => request<MonitorVehicle[]>('/admin/monitor/vehicles');

export const getMonitorVehicle = (id: number) => request<MonitorVehicleDetail>(`/admin/monitor/vehicles/${id}`);