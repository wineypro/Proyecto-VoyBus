// Capa de servicios: vinculación del pasajero con un vehículo (VIA-01).
const { Op } = require('sequelize');
const { PassengerBoarding, StopRequest, Vehicle, Line, LineRoute } = require('../models');
const AppError = require('../utils/AppError');

function normalizeVehicleCode(rawCode) {
  const clean = String(rawCode || '').trim().toUpperCase();
  if (clean.startsWith('VOYBUS:')) {
    return clean.slice('VOYBUS:'.length).trim();
  }
  return clean;
}

function passengerWhere({ userId, guestId }) {
  return userId ? { userId, status: 'active' } : { guestId, status: 'active' };
}

function serializeVehicle(v) {
  return {
    id: v.id,
    code: v.code,
    plate: v.plate,
    status: v.status,
    latitude: v.latitude,
    longitude: v.longitude,
    lastReportedAt: v.lastReportedAt,
    line: v.line
      ? {
          id: v.line.id,
          code: v.line.code,
          name: v.line.name,
          color: v.line.color,
          status: v.line.status,
        }
      : null,
    route: v.lineRoute
      ? {
          id: v.lineRoute.id,
          direction: v.lineRoute.direction,
          origin: v.lineRoute.origin,
          destination: v.lineRoute.destination,
        }
      : null,
  };
}

function serializeBoarding(b) {
  return {
    id: b.id,
    status: b.status,
    linkedAt: b.linkedAt,
    unlinkedAt: b.unlinkedAt,
    vehicle: serializeVehicle(b.vehicle),
  };
}

async function closePendingRequestsForBoarding(boardingId, closeReason) {
  await StopRequest.update(
    {
      status: 'closed',
      closeReason,
      closedAt: new Date(),
    },
    {
      where: {
        boardingId,
        status: { [Op.in]: ['sent', 'upcoming'] },
      },
    },
  );
}

async function findActiveVehicleByCode(rawCode) {
  const code = normalizeVehicleCode(rawCode);
  const vehicle = await Vehicle.findOne({
    where: { code },
    include: [
      { model: Line, as: 'line' },
      { model: LineRoute, as: 'lineRoute' },
    ],
  });

  if (!vehicle) {
    throw new AppError(
      404,
      'VEHICLE_NOT_FOUND',
      `No se encontró ningún vehículo con el código "${code}"`,
    );
  }

  if (vehicle.status !== 'in_service' || !vehicle.line || vehicle.line.status !== 'active') {
    throw new AppError(
      409,
      'VEHICLE_NOT_IN_SERVICE',
      `El vehículo ${vehicle.code} no tiene un viaje en curso actualmente`,
    );
  }

  return vehicle;
}

async function lookupVehicle(rawCode) {
  const vehicle = await findActiveVehicleByCode(rawCode);
  return serializeVehicle(vehicle);
}

async function getCurrentBoarding(passenger) {
  const boarding = await PassengerBoarding.findOne({
    where: passengerWhere(passenger),
    include: [
      {
        model: Vehicle,
        as: 'vehicle',
        include: [
          { model: Line, as: 'line' },
          { model: LineRoute, as: 'lineRoute' },
        ],
      },
    ],
    order: [['linkedAt', 'DESC']],
  });

  if (!boarding) return null;

  if (
    !boarding.vehicle ||
    boarding.vehicle.status !== 'in_service' ||
    boarding.lineRouteId !== boarding.vehicle.lineRouteId
  ) {
    await boarding.update({ status: 'ended', unlinkedAt: new Date() });
    await closePendingRequestsForBoarding(boarding.id, 'trip_ended');
    return null;
  }

  return serializeBoarding(boarding);
}

async function createBoarding(passenger, rawCode) {
  const existing = await getCurrentBoarding(passenger);
  if (existing) {
    throw new AppError(
      409,
      'ALREADY_LINKED',
      `Ya estás vinculado al vehículo ${existing.vehicle.code}. Desvincúlate primero antes de cambiar de vehículo.`,
    );
  }

  const vehicle = await findActiveVehicleByCode(rawCode);

  const created = await PassengerBoarding.create({
    vehicleId: vehicle.id,
    lineId: vehicle.lineId,
    lineRouteId: vehicle.lineRouteId,
    userId: passenger.userId,
    guestId: passenger.guestId,
    status: 'active',
    linkedAt: new Date(),
  });

  return serializeBoarding({
    ...created.toJSON(),
    vehicle,
  });
}

async function unlinkCurrentBoarding(passenger) {
  const boarding = await PassengerBoarding.findOne({
    where: passengerWhere(passenger),
    order: [['linkedAt', 'DESC']],
  });

  if (!boarding) {
    throw new AppError(404, 'NO_ACTIVE_BOARDING', 'No tienes una vinculación activa');
  }

  await boarding.update({ status: 'ended', unlinkedAt: new Date() });
  await closePendingRequestsForBoarding(boarding.id, 'passenger_unlinked');
  return { id: boarding.id, status: 'ended', unlinkedAt: boarding.unlinkedAt };
}

module.exports = {
  lookupVehicle,
  getCurrentBoarding,
  createBoarding,
  unlinkCurrentBoarding,
};