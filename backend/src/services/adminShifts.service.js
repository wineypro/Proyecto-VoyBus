// ADM-03: turnos, asignaciones y margen de tolerancia de atrasos.
const { Op } = require('sequelize');
const {
  sequelize,
  Shift,
  ShiftTrip,
  User,
  Role,
  Vehicle,
  Line,
  LineRoute,
  Setting,
} = require('../models');
const AppError = require('../utils/AppError');

const TOLERANCE_KEY = 'delay_tolerance_minutes';
const DEFAULT_TOLERANCE = 10;
const ASSIGNABLE_VEHICLE_STATUSES = ['operativo', 'operativo con observaciones'];
const ACTIVE_SHIFT_STATUSES = ['scheduled', 'in_progress'];
const MAX_SHIFT_HOURS = 16;

const shiftInclude = [
  { model: User, as: 'driver' },
  { model: Vehicle, as: 'vehicle', include: [{ model: Line, as: 'line' }] },
  { model: ShiftTrip, as: 'trips', include: [{ model: LineRoute, as: 'lineRoute', include: [{ model: Line, as: 'line' }] }] },
];
const shiftOrder = [
  ['plannedStartAt', 'ASC'],
  [{ model: ShiftTrip, as: 'trips' }, 'sequence', 'ASC'],
];

const fmt = (date) =>
  new Date(date).toLocaleString('es-CL', {
    timeZone: 'America/Santiago',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

// Un turno solo se puede editar o cancelar si aún no empezó ningún viaje.
function isEditable(shift) {
  return shift.status === 'scheduled' && (shift.trips ?? []).every((t) => t.status === 'pending');
}

function serialize(shift) {
  return {
    id: shift.id,
    status: shift.status,
    plannedStartAt: shift.plannedStartAt,
    plannedEndAt: shift.plannedEndAt,
    justification: shift.justification,
    editable: isEditable(shift),
    driver: shift.driver
      ? { id: shift.driver.id, name: shift.driver.name, driverCode: shift.driver.driverCode }
      : null,
    vehicle: shift.vehicle
      ? {
          id: shift.vehicle.id,
          code: shift.vehicle.code,
          plate: shift.vehicle.plate,
          lineId: shift.vehicle.lineId,
          lineCode: shift.vehicle.line?.code ?? null,
          lineColor: shift.vehicle.line?.color ?? null,
        }
      : null,
    trips: (shift.trips ?? []).map((t) => ({
      id: t.id,
      sequence: t.sequence,
      status: t.status,
      lineRouteId: t.lineRouteId,
      lineCode: t.lineRoute?.line?.code ?? null,
      lineColor: t.lineRoute?.line?.color ?? null,
      direction: t.lineRoute?.direction ?? null,
      plannedStartAt: t.plannedStartAt,
      plannedEndAt: t.plannedEndAt,
    })),
  };
}

async function findShiftOrFail(id) {
  const shift = await Shift.findByPk(id, { include: shiftInclude, order: shiftOrder });
  if (!shift) throw new AppError(404, 'SHIFT_NOT_FOUND', 'El turno no existe');
  return shift;
}

// ---- validaciones de negocio -------------------------------------------------

function assertTimes({ startAt, endAt, trips }) {
  if (endAt <= startAt) {
    throw new AppError(400, 'INVALID_TIME_RANGE', 'El término del turno debe ser posterior al inicio', { field: 'endAt' });
  }
  if ((endAt - startAt) / 3600000 > MAX_SHIFT_HOURS) {
    throw new AppError(400, 'SHIFT_TOO_LONG', `Un turno no puede durar más de ${MAX_SHIFT_HOURS} horas`, { field: 'endAt' });
  }
  if (endAt <= new Date()) {
    throw new AppError(400, 'SHIFT_IN_THE_PAST', 'No se puede crear un turno que ya terminó', { field: 'endAt' });
  }
  const sorted = [...trips].sort((a, b) => a.startAt - b.startAt);
  sorted.forEach((t, i) => {
    if (t.endAt <= t.startAt) {
      throw new AppError(400, 'INVALID_TRIP_TIME', `El viaje ${i + 1} debe terminar después de iniciar`, { field: 'trips' });
    }
    if (t.startAt < startAt || t.endAt > endAt) {
      throw new AppError(400, 'TRIP_OUTSIDE_SHIFT', `El viaje ${i + 1} debe estar dentro del horario del turno`, { field: 'trips' });
    }
    if (i > 0 && t.startAt < sorted[i - 1].endAt) {
      throw new AppError(400, 'TRIPS_OVERLAP', `El viaje ${i + 1} se superpone con el anterior`, { field: 'trips' });
    }
  });
  return sorted;
}

async function loadDriver(driverId) {
  const role = await Role.findOne({ where: { name: 'conductor' } });
  const driver = await User.findOne({ where: { id: driverId, roleId: role?.id ?? -1 } });
  if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'El conductor no existe', { field: 'driverId' });
  if (driver.status !== 'active') {
    throw new AppError(409, 'DRIVER_NOT_AVAILABLE', 'Solo se pueden asignar conductores habilitados', { field: 'driverId' });
  }
  return driver;
}

async function loadVehicle(vehicleId) {
  const vehicle = await Vehicle.findByPk(vehicleId, { include: [{ model: Line, as: 'line' }] });
  if (!vehicle) throw new AppError(404, 'VEHICLE_NOT_FOUND', 'El vehículo no existe', { field: 'vehicleId' });
  if (!ASSIGNABLE_VEHICLE_STATUSES.includes(vehicle.operationalStatus)) {
    throw new AppError(
      409,
      'VEHICLE_NOT_AVAILABLE',
      'Solo se pueden asignar vehículos operativos, con o sin observaciones',
      { field: 'vehicleId' },
    );
  }
  return vehicle;
}

// Ni el conductor ni el vehículo pueden tener otro turno con horario superpuesto.
async function assertNoOverlap({ driverId, vehicleId, startAt, endAt }, excludeId = null) {
  const base = {
    status: { [Op.in]: ACTIVE_SHIFT_STATUSES },
    plannedStartAt: { [Op.lt]: endAt },
    plannedEndAt: { [Op.gt]: startAt },
  };
  if (excludeId) base.id = { [Op.ne]: excludeId };

  const driverClash = await Shift.findOne({ where: { ...base, driverId } });
  if (driverClash) {
    throw new AppError(
      409,
      'DRIVER_SHIFT_OVERLAP',
      `El conductor ya tiene un turno de ${fmt(driverClash.plannedStartAt)} a ${fmt(driverClash.plannedEndAt)}`,
      { field: 'driverId', conflictShiftId: driverClash.id },
    );
  }
  const vehicleClash = await Shift.findOne({ where: { ...base, vehicleId } });
  if (vehicleClash) {
    throw new AppError(
      409,
      'VEHICLE_SHIFT_OVERLAP',
      `El vehículo ya está en un turno de ${fmt(vehicleClash.plannedStartAt)} a ${fmt(vehicleClash.plannedEndAt)}`,
      { field: 'vehicleId', conflictShiftId: vehicleClash.id },
    );
  }
}

// Los viajes deben usar recorridos activos de la línea del vehículo.
async function assertRoutes(trips, vehicle) {
  const ids = [...new Set(trips.map((t) => t.lineRouteId))];
  const routes = await LineRoute.findAll({ where: { id: ids }, include: [{ model: Line, as: 'line' }] });
  const byId = new Map(routes.map((r) => [r.id, r]));
  for (const id of ids) {
    const route = byId.get(id);
    if (!route) throw new AppError(404, 'ROUTE_NOT_FOUND', 'Un recorrido del turno no existe', { field: 'trips' });
    if (!route.line || !route.line.isActive) {
      throw new AppError(409, 'LINE_INACTIVE', `La línea ${route.line?.code ?? ''} está desactivada y no se puede asignar`, {
        field: 'trips',
      });
    }
    if (route.lineId !== vehicle.lineId) {
      throw new AppError(
        409,
        'ROUTE_NOT_IN_VEHICLE_LINE',
        `El recorrido "${route.direction}" no es de la línea del vehículo (${vehicle.line?.code ?? '—'})`,
        { field: 'trips' },
      );
    }
  }
}

async function validateShift({ driverId, vehicleId, startAt, endAt, trips }, excludeId = null) {
  const sortedTrips = assertTimes({ startAt, endAt, trips });
  await loadDriver(driverId);
  const vehicle = await loadVehicle(vehicleId);
  await assertRoutes(sortedTrips, vehicle);
  await assertNoOverlap({ driverId, vehicleId, startAt, endAt }, excludeId);
  return sortedTrips;
}

const tripRows = (shiftId, trips) =>
  trips.map((t, i) => ({
    shiftId,
    lineRouteId: t.lineRouteId,
    sequence: i + 1,
    plannedStartAt: t.startAt,
    plannedEndAt: t.endAt,
    status: 'pending',
  }));

// ---- operaciones -------------------------------------------------------------

async function listShifts({ from, to, status } = {}) {
  const where = {};
  if (status) where.status = status;
  if (from || to) {
    where.plannedStartAt = {};
    if (from) where.plannedStartAt[Op.gte] = from;
    if (to) where.plannedStartAt[Op.lt] = to;
  }
  const shifts = await Shift.findAll({ where, include: shiftInclude, order: shiftOrder });
  return shifts.map(serialize);
}

async function getShift(id) {
  return serialize(await findShiftOrFail(id));
}

async function createShift(body) {
  const trips = await validateShift(body);
  const shift = await sequelize.transaction(async (transaction) => {
    const created = await Shift.create(
      {
        driverId: body.driverId,
        vehicleId: body.vehicleId,
        plannedStartAt: body.startAt,
        plannedEndAt: body.endAt,
        status: 'scheduled',
      },
      { transaction },
    );
    await ShiftTrip.bulkCreate(tripRows(created.id, trips), { transaction });
    return created;
  });
  return serialize(await findShiftOrFail(shift.id));
}

async function updateShift(id, body) {
  const shift = await findShiftOrFail(id);
  if (!isEditable(shift)) {
    throw new AppError(409, 'SHIFT_NOT_EDITABLE', 'Solo se puede modificar un turno que aún no ha comenzado');
  }
  const merged = {
    driverId: body.driverId ?? shift.driverId,
    vehicleId: body.vehicleId ?? shift.vehicleId,
    startAt: body.startAt ?? shift.plannedStartAt,
    endAt: body.endAt ?? shift.plannedEndAt,
    trips:
      body.trips ??
      shift.trips.map((t) => ({ lineRouteId: t.lineRouteId, startAt: t.plannedStartAt, endAt: t.plannedEndAt })),
  };
  const trips = await validateShift(merged, shift.id);

  await sequelize.transaction(async (transaction) => {
    await shift.update(
      {
        driverId: merged.driverId,
        vehicleId: merged.vehicleId,
        plannedStartAt: merged.startAt,
        plannedEndAt: merged.endAt,
      },
      { transaction },
    );
    await ShiftTrip.destroy({ where: { shiftId: shift.id }, transaction });
    await ShiftTrip.bulkCreate(tripRows(shift.id, trips), { transaction });
  });
  return serialize(await findShiftOrFail(shift.id));
}

async function cancelShift(id, { reason }) {
  const shift = await findShiftOrFail(id);
  if (!isEditable(shift)) {
    throw new AppError(409, 'SHIFT_NOT_EDITABLE', 'Solo se puede cancelar un turno que aún no ha comenzado');
  }
  await shift.update({ status: 'cancelled', justification: reason });
  return serialize(await findShiftOrFail(shift.id));
}

async function getTolerance() {
  const setting = await Setting.findOne({ where: { key: TOLERANCE_KEY } });
  const minutes = setting ? Number(setting.value) : DEFAULT_TOLERANCE;
  return { minutes: Number.isFinite(minutes) ? minutes : DEFAULT_TOLERANCE };
}

async function setTolerance({ minutes }) {
  const [setting] = await Setting.findOrCreate({
    where: { key: TOLERANCE_KEY },
    defaults: { value: String(minutes) },
  });
  await setting.update({ value: String(minutes) });
  return { minutes };
}

module.exports = {
  listShifts,
  getShift,
  createShift,
  updateShift,
  cancelShift,
  getTolerance,
  setTolerance,
};