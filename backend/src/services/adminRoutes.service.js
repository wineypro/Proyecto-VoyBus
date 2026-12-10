// ADM-01: gestión de recorridos (sentidos de una línea) y de sus paraderos ordenados.
const { Op } = require('sequelize');
const {
  sequelize,
  Line,
  LineRoute,
  RouteStop,
  Stop,
  ShiftTrip,
  PassengerBoarding,
} = require('../models');
const AppError = require('../utils/AppError');

function serializeStops(routeStops = []) {
  return [...routeStops]
    .sort((a, b) => a.sequence - b.sequence)
    .filter((rs) => rs.stop)
    .map((rs) => ({
      id: rs.stop.id,
      code: rs.stop.code,
      name: rs.stop.name,
      latitude: rs.stop.latitude,
      longitude: rs.stop.longitude,
      isActive: rs.stop.isActive,
      sequence: rs.sequence,
    }));
}

function serialize(route, line, stops) {
  return {
    id: route.id,
    lineId: route.lineId,
    lineCode: line?.code ?? null,
    lineName: line?.name ?? null,
    lineColor: line?.color ?? null,
    direction: route.direction,
    operatingDays: route.operatingDays,
    schedule: route.schedule,
    origin: route.origin,
    destination: route.destination,
    stops,
  };
}

const routeInclude = [
  { model: Line, as: 'line' },
  { model: RouteStop, as: 'routeStops', include: [{ model: Stop, as: 'stop' }] },
];

async function findRouteOrFail(id) {
  const route = await LineRoute.findByPk(id, { include: routeInclude });
  if (!route) throw new AppError(404, 'ROUTE_NOT_FOUND', 'El recorrido no existe');
  return route;
}

async function assertDirectionAvailable(lineId, direction, excludeId = null) {
  const where = { lineId, direction };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  const existing = await LineRoute.findOne({ where });
  if (existing) {
    throw new AppError(
      409,
      'DUPLICATE_DIRECTION',
      `Esta línea ya tiene un recorrido con el sentido "${direction}"`,
      { field: 'direction' },
    );
  }
}

// Los cambios de paraderos no pueden alterar viajes ya en curso ni pasajeros a bordo.
async function assertRouteNotInUse(routeId) {
  const trips = await ShiftTrip.count({ where: { lineRouteId: routeId, status: 'in_progress' } });
  if (trips > 0) {
    throw new AppError(
      409,
      'ROUTE_HAS_TRIPS_IN_PROGRESS',
      'No se pueden cambiar los paraderos mientras el recorrido tenga un viaje en curso',
    );
  }
  const boardings = await PassengerBoarding.count({
    where: { lineRouteId: routeId, status: 'active' },
  });
  if (boardings > 0) {
    throw new AppError(
      409,
      'ROUTE_HAS_ACTIVE_PASSENGERS',
      'No se pueden cambiar los paraderos mientras haya pasajeros a bordo en este recorrido',
    );
  }
}

// Valida que los paraderos existan y estén habilitados.
// Un paradero ya incluido en el recorrido puede conservarse aunque esté desactivado.
async function loadStopsInOrder(stopIds, alreadyInRoute = new Set()) {
  const stops = await Stop.findAll({ where: { id: stopIds } });
  const byId = new Map(stops.map((s) => [s.id, s]));

  const missing = stopIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    throw new AppError(404, 'STOP_NOT_FOUND', `No existen los paraderos con id: ${missing.join(', ')}`, {
      field: 'stopIds',
    });
  }
  const disabled = stopIds.filter((id) => !byId.get(id).isActive && !alreadyInRoute.has(id));
  if (disabled.length > 0) {
    const codes = disabled.map((id) => byId.get(id).code).join(', ');
    throw new AppError(409, 'STOP_INACTIVE', `Los paraderos desactivados no se pueden asignar: ${codes}`, {
      field: 'stopIds',
    });
  }
  return stopIds.map((id) => byId.get(id));
}

async function listRoutes({ lineId } = {}) {
  const where = lineId ? { lineId } : {};
  const routes = await LineRoute.findAll({
    where,
    include: routeInclude,
    order: [
      ['lineId', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  return routes.map((r) => serialize(r, r.line, serializeStops(r.routeStops)));
}

async function getRoute(id) {
  const route = await findRouteOrFail(id);
  return serialize(route, route.line, serializeStops(route.routeStops));
}

async function createRoute({ lineId, direction, operatingDays, schedule, stopIds }) {
  const line = await Line.findByPk(lineId);
  if (!line) throw new AppError(404, 'LINE_NOT_FOUND', 'La línea no existe', { field: 'lineId' });
  if (!line.isActive) {
    throw new AppError(409, 'LINE_INACTIVE', 'No se pueden agregar recorridos a una línea desactivada', {
      field: 'lineId',
    });
  }
  await assertDirectionAvailable(lineId, direction);
  const stops = await loadStopsInOrder(stopIds);

  const routeId = await sequelize.transaction(async (transaction) => {
    const route = await LineRoute.create(
      {
        lineId,
        direction,
        operatingDays,
        schedule,
        origin: stops[0].name,
        destination: stops[stops.length - 1].name,
      },
      { transaction },
    );
    await RouteStop.bulkCreate(
      stops.map((stop, i) => ({ lineRouteId: route.id, stopId: stop.id, sequence: i + 1 })),
      { transaction },
    );
    return route.id;
  });
  return getRoute(routeId);
}

// Edita los datos del recorrido (sentido, días y horario). No toca los paraderos.
async function updateRoute(id, data) {
  const route = await findRouteOrFail(id);
  if (data.direction !== undefined && data.direction !== route.direction) {
    await assertDirectionAvailable(route.lineId, data.direction, route.id);
  }
  await route.update(data);
  return getRoute(route.id);
}

// Reemplaza los paraderos del recorrido por la lista ordenada recibida.
// El primero es el punto de inicio y el último el de término.
async function replaceRouteStops(id, stopIds) {
  const route = await findRouteOrFail(id);
  await assertRouteNotInUse(route.id);

  const current = new Set((route.routeStops ?? []).map((rs) => rs.stopId));
  const stops = await loadStopsInOrder(stopIds, current);

  await sequelize.transaction(async (transaction) => {
    await RouteStop.destroy({ where: { lineRouteId: route.id }, transaction });
    await RouteStop.bulkCreate(
      stops.map((stop, i) => ({ lineRouteId: route.id, stopId: stop.id, sequence: i + 1 })),
      { transaction },
    );
    await route.update(
      { origin: stops[0].name, destination: stops[stops.length - 1].name },
      { transaction },
    );
  });
  return getRoute(route.id);
}

module.exports = { listRoutes, getRoute, createRoute, updateRoute, replaceRouteStops };