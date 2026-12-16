// ADM-04: monitoreo de la operación (solo lectura).
const { Op } = require('sequelize');
const {
  Vehicle,
  Line,
  LineRoute,
  RouteStop,
  Stop,
  Shift,
  ShiftTrip,
  User,
  StopRequest,
  PassengerBoarding,
  Incident,
} = require('../models');
const AppError = require('../utils/AppError');

// Misma convención que el resto de la app (VIA-03 y VEH-01): sin reporte hace más de 20 s es "atrasada".
const STALE_LOCATION_MS = 20 * 1000;
const isStale = (lastReportedAt) =>
  !lastReportedAt || Date.now() - new Date(lastReportedAt).getTime() > STALE_LOCATION_MS;

const PENDING_REQUEST_STATUSES = ['sent', 'upcoming'];

const vehicleInclude = [
  { model: Line, as: 'line' },
  { model: LineRoute, as: 'lineRoute' },
];

const driverView = (u) => (u ? { id: u.id, name: u.name, driverCode: u.driverCode } : null);

// Turno de cada vehículo: primero el del viaje en curso (aunque el turno ya haya pasado su hora planificada,
// porque un viaje en curso sigue siendo del conductor que lo inició); si no hay, el turno que esté en su horario.
const shiftInclude = [
  { model: User, as: 'driver' },
  { model: ShiftTrip, as: 'trips', include: [{ model: LineRoute, as: 'lineRoute', include: [{ model: Line, as: 'line' }] }] },
];
const shiftOrder = [
  ['plannedStartAt', 'ASC'],
  [{ model: ShiftTrip, as: 'trips' }, 'sequence', 'ASC'],
];

async function currentShifts(vehicleIds) {
  const result = new Map();
  if (vehicleIds.length === 0) return result;

  const active = await ShiftTrip.findAll({
    where: { status: 'in_progress' },
    attributes: ['id', 'shiftId'],
    include: [{ model: Shift, as: 'shift', attributes: ['id', 'vehicleId'], where: { vehicleId: vehicleIds } }],
  });
  const activeShiftIds = [...new Set(active.map((t) => t.shiftId))];
  if (activeShiftIds.length > 0) {
    const shifts = await Shift.findAll({ where: { id: activeShiftIds }, include: shiftInclude, order: shiftOrder });
    for (const sh of shifts) result.set(sh.vehicleId, sh);
  }

  const rest = vehicleIds.filter((id) => !result.has(id));
  if (rest.length > 0) {
    const now = new Date();
    const shifts = await Shift.findAll({
      where: {
        vehicleId: rest,
        status: { [Op.in]: ['scheduled', 'in_progress'] },
        plannedStartAt: { [Op.lte]: now },
        plannedEndAt: { [Op.gte]: now },
      },
      include: shiftInclude,
      order: shiftOrder,
    });
    for (const sh of shifts) if (!result.has(sh.vehicleId)) result.set(sh.vehicleId, sh);
  }
  return result;
}

async function countsByVehicle(vehicleIds) {
  const pending = new Map();
  const onBoard = new Map();
  if (vehicleIds.length === 0) return { pending, onBoard };
  const requests = await StopRequest.findAll({
    where: { vehicleId: vehicleIds, status: { [Op.in]: PENDING_REQUEST_STATUSES } },
    attributes: ['vehicleId', 'stopId'],
  });
  for (const r of requests) pending.set(r.vehicleId, (pending.get(r.vehicleId) ?? 0) + 1);
  const boardings = await PassengerBoarding.findAll({
    where: { vehicleId: vehicleIds, status: 'active' },
    attributes: ['vehicleId'],
  });
  for (const b of boardings) onBoard.set(b.vehicleId, (onBoard.get(b.vehicleId) ?? 0) + 1);
  return { pending, onBoard };
}

function summary(v, shift, counts) {
  const onTrip = Boolean(shift?.trips.some((t) => t.status === 'in_progress'));
  return {
    id: v.id,
    code: v.code,
    plate: v.plate,
    lineId: v.lineId,
    lineCode: v.line?.code ?? null,
    lineName: v.line?.name ?? null,
    lineColor: v.line?.color ?? null,
    lineRouteId: v.lineRouteId,
    direction: v.lineRoute?.direction ?? null,
    latitude: v.latitude,
    longitude: v.longitude,
    lastReportedAt: v.lastReportedAt,
    locationStale: isStale(v.lastReportedAt),
    operationalStatus: v.operationalStatus,
    onTrip,
    driver: driverView(shift?.driver),
    pendingRequests: counts.pending.get(v.id) ?? 0,
    passengersOnBoard: counts.onBoard.get(v.id) ?? 0,
  };
}

// Vehículos en circulación. Un viaje finalizado deja el vehículo fuera de circulación y deja de aparecer;
// la falta de señal NO lo saca de la lista: se marca como ubicación atrasada.
async function listMonitorVehicles() {
  const vehicles = await Vehicle.findAll({
    where: { status: 'in_service' },
    include: vehicleInclude,
    order: [['code', 'ASC']],
  });
  const ids = vehicles.map((v) => v.id);
  const [shifts, counts] = await Promise.all([currentShifts(ids), countsByVehicle(ids)]);
  return vehicles.map((v) => summary(v, shifts.get(v.id), counts));
}

async function getMonitorVehicle(id) {
  const vehicle = await Vehicle.findByPk(id, { include: vehicleInclude });
  if (!vehicle) throw new AppError(404, 'VEHICLE_NOT_FOUND', 'El vehículo no existe');

  const [shifts, counts] = await Promise.all([currentShifts([id]), countsByVehicle([id])]);
  const shift = shifts.get(id);

  // Paraderos del recorrido actual con la cantidad de solicitudes pendientes en cada uno.
  let stops = [];
  if (vehicle.lineRouteId) {
    const routeStops = await RouteStop.findAll({
      where: { lineRouteId: vehicle.lineRouteId },
      include: [{ model: Stop, as: 'stop' }],
      order: [['sequence', 'ASC']],
    });
    const requests = await StopRequest.findAll({
      where: { vehicleId: id, status: { [Op.in]: PENDING_REQUEST_STATUSES } },
      attributes: ['stopId'],
    });
    const pendingByStop = new Map();
    for (const r of requests) pendingByStop.set(r.stopId, (pendingByStop.get(r.stopId) ?? 0) + 1);
    stops = routeStops
      .filter((rs) => rs.stop)
      .map((rs) => ({
        sequence: rs.sequence,
        stopId: rs.stop.id,
        code: rs.stop.code,
        name: rs.stop.name,
        latitude: rs.stop.latitude,
        longitude: rs.stop.longitude,
        pendingRequests: pendingByStop.get(rs.stop.id) ?? 0,
      }));
  }

  const incidents = await Incident.findAll({
    where: { vehicleId: id },
    include: [{ model: User, as: 'driver' }],
    order: [['reportedAt', 'DESC']],
    limit: 10,
  });

  return {
    ...summary(vehicle, shift, counts),
    capacity: vehicle.capacity,
    shift: shift
      ? {
          id: shift.id,
          plannedStartAt: shift.plannedStartAt,
          plannedEndAt: shift.plannedEndAt,
          trips: shift.trips.map((t) => ({
            id: t.id,
            sequence: t.sequence,
            status: t.status,
            direction: t.lineRoute?.direction ?? null,
            lineCode: t.lineRoute?.line?.code ?? null,
            plannedStartAt: t.plannedStartAt,
            plannedEndAt: t.plannedEndAt,
            actualStartAt: t.actualStartAt,
            actualEndAt: t.actualEndAt,
          })),
        }
      : null,
    stops,
    incidents: incidents.map((i) => ({
      id: i.id,
      description: i.description,
      reportedAt: i.reportedAt,
      driver: driverView(i.driver),
    })),
  };
}

module.exports = { listMonitorVehicles, getMonitorVehicle };