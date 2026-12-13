// ADM-02: gestión de vehículos, sus estados operativos e incidentes.
const { Op } = require('sequelize');
const {
  sequelize,
  Vehicle,
  Line,
  LineRoute,
  RouteStop,
  Stop,
  Shift,
  ShiftTrip,
  Incident,
  VehicleStatusLog,
  User,
} = require('../models');
const AppError = require('../utils/AppError');

// Estados que sacan al vehículo de circulación.
const BLOCKING_STATUSES = ['en mantenimiento', 'fuera de servicio'];

const vehicleInclude = [
  { model: Line, as: 'line' },
  { model: LineRoute, as: 'lineRoute' },
];

function serialize(v, extras = {}) {
  return {
    id: v.id,
    code: v.code,
    plate: v.plate,
    capacity: v.capacity,
    operationalStatus: v.operationalStatus,
    inService: v.status === 'in_service',
    lineId: v.lineId,
    lineCode: v.line?.code ?? null,
    lineColor: v.line?.color ?? null,
    lineRouteId: v.lineRouteId,
    direction: v.lineRoute?.direction ?? null,
    lastReportedAt: v.lastReportedAt,
    incidentsCount: extras.incidentsCount ?? 0,
    currentDriver: extras.currentDriver ?? null,
  };
}

async function findVehicleOrFail(id) {
  const vehicle = await Vehicle.findByPk(id, { include: vehicleInclude });
  if (!vehicle) throw new AppError(404, 'VEHICLE_NOT_FOUND', 'El vehículo no existe');
  return vehicle;
}

async function assertUnique(field, value, excludeId = null) {
  const where = { [field]: value };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  if (await Vehicle.findOne({ where })) {
    const label = field === 'code' ? 'el código' : 'la patente';
    throw new AppError(409, 'DUPLICATE_VALUE', `Ya existe un vehículo con ${label} ${value}`, { field });
  }
}

// El recorrido debe existir, ser de la línea indicada y la línea debe estar activa.
async function loadLineAndRoute(lineId, lineRouteId) {
  const line = await Line.findByPk(lineId);
  if (!line) throw new AppError(404, 'LINE_NOT_FOUND', 'La línea no existe', { field: 'lineId' });
  if (!line.isActive) {
    throw new AppError(409, 'LINE_INACTIVE', 'No se puede asignar un vehículo a una línea desactivada', {
      field: 'lineId',
    });
  }
  const route = await LineRoute.findByPk(lineRouteId, {
    include: [{ model: RouteStop, as: 'routeStops', include: [{ model: Stop, as: 'stop' }] }],
  });
  if (!route || route.lineId !== line.id) {
    throw new AppError(409, 'ROUTE_NOT_IN_LINE', 'El recorrido no pertenece a la línea elegida', {
      field: 'lineRouteId',
    });
  }
  return { line, route };
}

async function assertNoTripInProgress(vehicleId, message) {
  const trips = await ShiftTrip.count({
    where: { status: 'in_progress' },
    include: [{ model: Shift, as: 'shift', required: true, where: { vehicleId } }],
  });
  if (trips > 0) throw new AppError(409, 'VEHICLE_HAS_TRIP_IN_PROGRESS', message);
}

async function currentDrivers(vehicleIds) {
  if (vehicleIds.length === 0) return new Map();
  const shifts = await Shift.findAll({
    where: { vehicleId: vehicleIds, status: { [Op.in]: ['scheduled', 'in_progress'] } },
    include: [{ model: User, as: 'driver' }],
    order: [['plannedStartAt', 'ASC']],
  });
  const byVehicle = new Map();
  for (const s of shifts) {
    const prev = byVehicle.get(s.vehicleId);
    // Prefiere el turno en curso; si no hay, el más próximo.
    if (!prev || (s.status === 'in_progress' && prev.status !== 'in_progress')) byVehicle.set(s.vehicleId, s);
  }
  return new Map(
    [...byVehicle].map(([vehicleId, s]) => [
      vehicleId,
      s.driver ? { id: s.driver.id, name: s.driver.name, driverCode: s.driver.driverCode } : null,
    ]),
  );
}

async function listVehicles() {
  const vehicles = await Vehicle.findAll({ include: vehicleInclude, order: [['code', 'ASC']] });
  const counts = await Incident.findAll({
    attributes: ['vehicleId', [sequelize.fn('COUNT', sequelize.col('id')), 'total']],
    group: ['vehicleId'],
    raw: true,
  });
  const countByVehicle = new Map(counts.map((c) => [c.vehicleId, Number(c.total)]));
  const drivers = await currentDrivers(vehicles.map((v) => v.id));
  return vehicles.map((v) =>
    serialize(v, { incidentsCount: countByVehicle.get(v.id) ?? 0, currentDriver: drivers.get(v.id) ?? null }),
  );
}

// Un vehículo nuevo parte operativo y fuera de circulación hasta que un conductor inicie un viaje.
// Su posición inicial es el primer paradero del recorrido.
async function createVehicle({ code, plate, capacity, lineId, lineRouteId }) {
  await assertUnique('code', code);
  await assertUnique('plate', plate);
  const { route } = await loadLineAndRoute(lineId, lineRouteId);
  const first = [...(route.routeStops ?? [])].sort((a, b) => a.sequence - b.sequence)[0]?.stop;
  if (!first) {
    throw new AppError(409, 'ROUTE_WITHOUT_STOPS', 'El recorrido no tiene paraderos', { field: 'lineRouteId' });
  }
  const vehicle = await Vehicle.create({
    code,
    plate,
    capacity,
    lineId,
    lineRouteId,
    latitude: first.latitude,
    longitude: first.longitude,
    status: 'out_of_service',
    operationalStatus: 'operativo',
    lastReportedAt: new Date(),
  });
  return serialize(await findVehicleOrFail(vehicle.id));
}

async function updateVehicle(id, data) {
  const vehicle = await findVehicleOrFail(id);
  if (data.code !== undefined && data.code !== vehicle.code) await assertUnique('code', data.code, vehicle.id);
  if (data.plate !== undefined && data.plate !== vehicle.plate) await assertUnique('plate', data.plate, vehicle.id);

  const changes = {};
  for (const key of ['code', 'plate', 'capacity']) if (data[key] !== undefined) changes[key] = data[key];

  if (data.lineId !== undefined && (data.lineId !== vehicle.lineId || data.lineRouteId !== vehicle.lineRouteId)) {
    await assertNoTripInProgress(vehicle.id, 'No se puede cambiar la línea mientras el vehículo tenga un viaje en curso');
    await loadLineAndRoute(data.lineId, data.lineRouteId);
    changes.lineId = data.lineId;
    changes.lineRouteId = data.lineRouteId;
  }
  await vehicle.update(changes);
  return serialize(await findVehicleOrFail(vehicle.id));
}

// Cambia el estado operativo y lo deja registrado. Los estados que sacan al vehículo de circulación
// lo retiran también del mapa de pasajeros. No se permite con un viaje en curso.
async function setVehicleStatus(id, { status, reason }, adminUserId) {
  const vehicle = await findVehicleOrFail(id);
  if (status === vehicle.operationalStatus) {
    throw new AppError(409, 'STATUS_UNCHANGED', 'El vehículo ya tiene ese estado', { field: 'status' });
  }
  if (BLOCKING_STATUSES.includes(status)) {
    await assertNoTripInProgress(
      vehicle.id,
      'No se puede sacar de servicio un vehículo con un viaje en curso. Espera a que termine el viaje',
    );
  }
  await sequelize.transaction(async (transaction) => {
    const changes = { operationalStatus: status };
    if (BLOCKING_STATUSES.includes(status)) changes.status = 'out_of_service';
    await vehicle.update(changes, { transaction });
    await VehicleStatusLog.create(
      { vehicleId: vehicle.id, status, reason: reason || null, changedByUserId: adminUserId, changedAt: new Date() },
      { transaction },
    );
  });
  return serialize(await findVehicleOrFail(vehicle.id));
}

async function listIncidents(id) {
  await findVehicleOrFail(id);
  const incidents = await Incident.findAll({
    where: { vehicleId: id },
    include: [{ model: User, as: 'driver' }],
    order: [['reportedAt', 'DESC']],
  });
  return incidents.map((i) => ({
    id: i.id,
    description: i.description,
    reportedAt: i.reportedAt,
    driver: i.driver ? { id: i.driver.id, name: i.driver.name, driverCode: i.driver.driverCode } : null,
  }));
}

async function listStatusHistory(id) {
  await findVehicleOrFail(id);
  const logs = await VehicleStatusLog.findAll({
    where: { vehicleId: id },
    include: [{ model: User, as: 'changedBy' }],
    order: [['changedAt', 'DESC']],
  });
  return logs.map((l) => ({
    id: l.id,
    status: l.status,
    reason: l.reason,
    changedAt: l.changedAt,
    changedBy: l.changedBy ? l.changedBy.name : null,
  }));
}

module.exports = {
  listVehicles,
  createVehicle,
  updateVehicle,
  setVehicleStatus,
  listIncidents,
  listStatusHistory,
};