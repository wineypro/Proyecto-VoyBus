// ADM-01: gestión de paraderos por parte del administrador.
const { Op } = require('sequelize');
const { Stop, RouteStop, LineRoute, ShiftTrip } = require('../models');
const AppError = require('../utils/AppError');

function serialize(stop, routesCount = 0) {
  return {
    id: stop.id,
    code: stop.code,
    name: stop.name,
    latitude: stop.latitude,
    longitude: stop.longitude,
    isActive: stop.isActive,
    routesCount,
    updatedAt: stop.updatedAt,
  };
}

async function countRoutes(stopId) {
  return RouteStop.count({ where: { stopId } });
}

async function findStopOrFail(id) {
  const stop = await Stop.findByPk(id);
  if (!stop) throw new AppError(404, 'STOP_NOT_FOUND', 'El paradero no existe');
  return stop;
}

async function assertCodeAvailable(code, excludeId = null) {
  const where = { code };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  const existing = await Stop.findOne({ where });
  if (existing) {
    throw new AppError(
      409,
      'DUPLICATE_CODE',
      `Ya existe un paradero con el código ${code}`,
      { field: 'code' },
    );
  }
}

// Mover o desactivar un paradero no puede alterar viajes que ya están en curso.
async function assertNoTripsInProgress(stopId) {
  const inProgress = await ShiftTrip.count({
    where: { status: 'in_progress' },
    include: [
      {
        model: LineRoute,
        as: 'lineRoute',
        required: true,
        include: [{ model: RouteStop, as: 'routeStops', where: { stopId }, required: true }],
      },
    ],
  });
  if (inProgress > 0) {
    throw new AppError(
      409,
      'STOP_IN_USE_BY_TRIP',
      'No se puede cambiar este paradero mientras haya un viaje en curso que lo use',
    );
  }
}

// Incluye paraderos desactivados: el administrador debe poder reactivarlos.
async function listStops() {
  const stops = await Stop.findAll({ order: [['code', 'ASC']] });
  const counts = await RouteStop.findAll({
    attributes: ['stopId', [RouteStop.sequelize.fn('COUNT', RouteStop.sequelize.col('id')), 'total']],
    group: ['stopId'],
    raw: true,
  });
  const byStop = new Map(counts.map((c) => [c.stopId, Number(c.total)]));
  return stops.map((s) => serialize(s, byStop.get(s.id) ?? 0));
}

async function createStop(data) {
  await assertCodeAvailable(data.code);
  const stop = await Stop.create({ ...data, isActive: true });
  return serialize(stop, 0);
}

async function updateStop(id, data) {
  const stop = await findStopOrFail(id);
  if (data.code !== undefined && data.code !== stop.code) {
    await assertCodeAvailable(data.code, stop.id);
  }
  const movesLocation =
    (data.latitude !== undefined && data.latitude !== stop.latitude) ||
    (data.longitude !== undefined && data.longitude !== stop.longitude);
  if (movesLocation) {
    await assertNoTripsInProgress(stop.id);
  }
  await stop.update(data);
  return serialize(stop, await countRoutes(stop.id));
}

async function setStopStatus(id, { isActive }) {
  const stop = await findStopOrFail(id);
  if (isActive === false && stop.isActive) {
    await assertNoTripsInProgress(stop.id);
  }
  await stop.update({ isActive });
  return serialize(stop, await countRoutes(stop.id));
}

module.exports = { listStops, createStop, updateStop, setStopStatus };