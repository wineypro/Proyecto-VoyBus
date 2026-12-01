// Capa de servicios: selección de destino y solicitud digital de parada (VIA-02).
const { Op } = require('sequelize');
const {
  PassengerBoarding,
  StopRequest,
  Vehicle,
  Line,
  RouteStop,
  Stop,
} = require('../models');
const AppError = require('../utils/AppError');

function passengerWhere({ userId, guestId }) {
  return userId ? { userId, status: 'active' } : { guestId, status: 'active' };
}

function passengerAnyWhere({ userId, guestId }) {
  return userId ? { userId } : { guestId };
}

// Determina el paradero más cercano al vehículo para saber cuáles ya fueron superados
function findCurrentVehicleSequence(vehicle, orderedRouteStops) {
  if (!orderedRouteStops.length) return 0;

  let closest = orderedRouteStops[0];
  let minDistSq = Infinity;

  for (const rs of orderedRouteStops) {
    if (!rs.stop) continue;
    const dLat = rs.stop.latitude - vehicle.latitude;
    const dLon = rs.stop.longitude - vehicle.longitude;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      closest = rs;
    }
  }

  return closest.sequence;
}

function serializeStopRequest(sr) {
  return {
    id: sr.id,
    boardingId: sr.boardingId,
    vehicleId: sr.vehicleId,
    lineRouteId: sr.lineRouteId,
    stopId: sr.stopId,
    stopSequence: sr.stopSequence,
    status: sr.status,
    closeReason: sr.closeReason,
    requestedAt: sr.requestedAt,
    closedAt: sr.closedAt,
    stop: sr.stop
      ? {
          id: sr.stop.id,
          code: sr.stop.code,
          name: sr.stop.name,
          latitude: sr.stop.latitude,
          longitude: sr.stop.longitude,
        }
      : null,
  };
}

async function getActiveBoardingOrThrow(passenger) {
  const boarding = await PassengerBoarding.findOne({
    where: passengerWhere(passenger),
    include: [
      {
        model: Vehicle,
        as: 'vehicle',
        include: [{ model: Line, as: 'line' }],
      },
    ],
    order: [['linkedAt', 'DESC']],
  });

  if (!boarding) {
    const lastBoarding = await PassengerBoarding.findOne({
      where: passengerAnyWhere(passenger),
      order: [['linkedAt', 'DESC']],
    });

    if (lastBoarding && lastBoarding.status === 'ended') {
      throw new AppError(
        409,
        'TRIP_ENDED',
        'Fin de recorrido: el vehículo llegó al paradero final y tu vinculación fue cerrada automáticamente.',
      );
    }

    throw new AppError(
      404,
      'NO_ACTIVE_BOARDING',
      'Debes estar vinculado a un vehículo en servicio para solicitar una parada',
    );
  }

  if (!boarding.vehicle || boarding.vehicle.status !== 'in_service') {
    throw new AppError(
      409,
      'TRIP_ENDED',
      'Fin de recorrido: el vehículo finalizó su servicio y tu vinculación fue cerrada.',
    );
  }

  return boarding;
}

async function getOrderedRouteStops(lineRouteId) {
  return RouteStop.findAll({
    where: { lineRouteId },
    include: [{ model: Stop, as: 'stop' }],
    order: [['sequence', 'ASC']],
  });
}

async function getAvailableStops(passenger) {
  const boarding = await getActiveBoardingOrThrow(passenger);
  const routeStops = await getOrderedRouteStops(boarding.lineRouteId);
  const currentSequence = findCurrentVehicleSequence(boarding.vehicle, routeStops);

  const pendingRequest = await StopRequest.findOne({
    where: {
      boardingId: boarding.id,
      status: { [Op.in]: ['sent', 'upcoming'] },
    },
    include: [{ model: Stop, as: 'stop' }],
    order: [['requestedAt', 'DESC']],
  });

  const stops = routeStops
    .filter((rs) => rs.stop)
    .map((rs) => ({
      stopId: rs.stop.id,
      code: rs.stop.code,
      name: rs.stop.name,
      sequence: rs.sequence,
      latitude: rs.stop.latitude,
      longitude: rs.stop.longitude,
      passed: rs.sequence <= currentSequence,
      available: rs.sequence > currentSequence,
    }));

  return {
    boardingId: boarding.id,
    vehicleId: boarding.vehicleId,
    currentSequence,
    vehicle: {
      id: boarding.vehicle.id,
      code: boarding.vehicle.code,
      lineCode: boarding.vehicle.line ? boarding.vehicle.line.code : 'BUS',
      lineColor: boarding.vehicle.line ? boarding.vehicle.line.color : '#28A778',
      latitude: boarding.vehicle.latitude,
      longitude: boarding.vehicle.longitude,
      lastReportedAt: boarding.vehicle.lastReportedAt,
    },
    stops,
    activeRequest: pendingRequest ? serializeStopRequest(pendingRequest) : null,
  };
}

async function getCurrentRequest(passenger) {
  const boarding = await PassengerBoarding.findOne({
    where: passengerWhere(passenger),
    order: [['linkedAt', 'DESC']],
  });
  if (!boarding) return null;

  const pendingRequest = await StopRequest.findOne({
    where: {
      boardingId: boarding.id,
      status: { [Op.in]: ['sent', 'upcoming'] },
    },
    include: [{ model: Stop, as: 'stop' }],
    order: [['requestedAt', 'DESC']],
  });

  return pendingRequest ? serializeStopRequest(pendingRequest) : null;
}

async function createStopRequest(passenger, stopId) {
  const boarding = await getActiveBoardingOrThrow(passenger);

  const existing = await StopRequest.findOne({
    where: {
      boardingId: boarding.id,
      status: { [Op.in]: ['sent', 'upcoming'] },
    },
  });

  if (existing) {
    throw new AppError(
      409,
      'STOP_REQUEST_ALREADY_EXISTS',
      'Ya tienes una solicitud de parada pendiente en este viaje',
    );
  }

  const routeStops = await getOrderedRouteStops(boarding.lineRouteId);
  const target = routeStops.find((rs) => rs.stopId === stopId && rs.stop);

  if (!target) {
    throw new AppError(
      404,
      'STOP_NOT_IN_ROUTE',
      'El paradero seleccionado no pertenece al recorrido actual del vehículo',
    );
  }

  const currentSequence = findCurrentVehicleSequence(boarding.vehicle, routeStops);
  if (target.sequence <= currentSequence) {
    throw new AppError(
      409,
      'STOP_ALREADY_PASSED',
      'El vehículo ya superó ese paradero. Selecciona uno posterior.',
    );
  }

  const created = await StopRequest.create({
    boardingId: boarding.id,
    vehicleId: boarding.vehicleId,
    lineRouteId: boarding.lineRouteId,
    stopId: target.stopId,
    stopSequence: target.sequence,
    status: 'sent',
    closeReason: null,
    requestedAt: new Date(),
    closedAt: null,
  });

  return serializeStopRequest({
    ...created.toJSON(),
    stop: target.stop,
  });
}

module.exports = {
  getAvailableStops,
  getCurrentRequest,
  createStopRequest,
};