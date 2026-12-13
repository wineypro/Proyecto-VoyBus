const { Op } = require('sequelize');
const {
  Shift,
  ShiftTrip,
  Vehicle,
  Line,
  LineRoute,
  RouteStop,
  Stop,
  PassengerBoarding,
  StopRequest,
} = require('../models');
const AppError = require('../utils/AppError');

const STALE_LOCATION_MS = 20 * 1000;

function isLocationStale(lastReportedAt) {
  if (!lastReportedAt) return true;
  return Date.now() - new Date(lastReportedAt).getTime() > STALE_LOCATION_MS;
}

function serializeVehicle(v) {
  if (!v) return null;
  return {
    id: v.id,
    code: v.code,
    plate: v.plate,
    status: v.status,
    capacity: v.capacity,
    operationalStatus: v.operationalStatus,
    latitude: v.latitude,
    longitude: v.longitude,
    lastReportedAt: v.lastReportedAt,
    locationStale: isLocationStale(v.lastReportedAt),
    line: v.line
      ? {
          id: v.line.id,
          code: v.line.code,
          name: v.line.name,
          color: v.line.color,
        }
      : null,
  };
}

function serializeTrip(trip) {
  if (!trip) return null;
  const stops = [...(trip.lineRoute?.routeStops || [])]
    .sort((a, b) => a.sequence - b.sequence)
    .filter((rs) => rs.stop)
    .map((rs) => ({
      stopId: rs.stop.id,
      code: rs.stop.code,
      name: rs.stop.name,
      sequence: rs.sequence,
      latitude: rs.stop.latitude,
      longitude: rs.stop.longitude,
    }));

  return {
    id: trip.id,
    shiftId: trip.shiftId,
    lineRouteId: trip.lineRouteId,
    sequence: trip.sequence,
    status: trip.status,
    plannedStartAt: trip.plannedStartAt,
    plannedEndAt: trip.plannedEndAt,
    actualStartAt: trip.actualStartAt,
    actualEndAt: trip.actualEndAt,
    route: trip.lineRoute
      ? {
          id: trip.lineRoute.id,
          direction: trip.lineRoute.direction,
          origin: trip.lineRoute.origin,
          destination: trip.lineRoute.destination,
          schedule: trip.lineRoute.schedule,
          line: trip.lineRoute.line
            ? {
                id: trip.lineRoute.line.id,
                code: trip.lineRoute.line.code,
                name: trip.lineRoute.line.name,
                color: trip.lineRoute.line.color,
              }
            : null,
        }
      : null,
    stops,
  };
}

async function findActiveTripRecord(driverId) {
  return ShiftTrip.findOne({
    where: { status: 'in_progress' },
    include: [
      {
        model: Shift,
        as: 'shift',
        where: { driverId },
        include: [
          {
            model: Vehicle,
            as: 'vehicle',
            include: [{ model: Line, as: 'line' }],
          },
        ],
      },
      {
        model: LineRoute,
        as: 'lineRoute',
        include: [
          { model: Line, as: 'line' },
          {
            model: RouteStop,
            as: 'routeStops',
            include: [{ model: Stop, as: 'stop' }],
          },
        ],
      },
    ],
    order: [['actualStartAt', 'DESC']],
  });
}

// Elige el turno vigente del conductor (ADM-03 puede dejarle varios turnos asignados):
// 1) el que tiene un viaje en curso, 2) el próximo que aún no termina (el más cercano),
// 3) si todos ya terminaron, el más reciente.
async function findCurrentShiftId(driverId) {
  const activeTrip = await ShiftTrip.findOne({
    where: { status: 'in_progress' },
    include: [{ model: Shift, as: 'shift', required: true, where: { driverId } }],
  });
  if (activeTrip) return activeTrip.shiftId;

  const shifts = await Shift.findAll({
    where: { driverId, status: { [Op.in]: ['scheduled', 'in_progress'] } },
    attributes: ['id', 'status', 'plannedStartAt', 'plannedEndAt'],
  });
  if (shifts.length === 0) return null;

  const inProgress = shifts.find((s) => s.status === 'in_progress');
  if (inProgress) return inProgress.id;

  const now = new Date();
  const upcoming = shifts
    .filter((s) => s.plannedEndAt >= now)
    .sort((a, b) => a.plannedStartAt - b.plannedStartAt);
  if (upcoming.length > 0) return upcoming[0].id;

  return shifts.sort((a, b) => b.plannedStartAt - a.plannedStartAt)[0].id;
}

async function getAssignment(driverId) {
  const shift = await Shift.findOne({
    where: { id: (await findCurrentShiftId(driverId)) ?? -1 },
    include: [
      {
        model: Vehicle,
        as: 'vehicle',
        include: [{ model: Line, as: 'line' }],
      },
      {
        model: ShiftTrip,
        as: 'trips',
        include: [
          {
            model: LineRoute,
            as: 'lineRoute',
            include: [{ model: Line, as: 'line' }],
          },
        ],
      },
    ],
    order: [[{ model: ShiftTrip, as: 'trips' }, 'sequence', 'ASC']],
  });

  if (!shift) {
    return { shift: null, vehicle: null, trips: [], currentTrip: null };
  }

  const trips = (shift.trips || []).map(serializeTrip);
  const currentTrip = trips.find((t) => t.status === 'in_progress') || null;

  return {
    shift: {
      id: shift.id,
      status: shift.status,
      plannedStartAt: shift.plannedStartAt,
      plannedEndAt: shift.plannedEndAt,
      actualStartAt: shift.actualStartAt,
      actualEndAt: shift.actualEndAt,
    },
    vehicle: serializeVehicle(shift.vehicle),
    trips,
    currentTrip,
  };
}

async function getCurrentTrip(driverId) {
  const trip = await findActiveTripRecord(driverId);
  if (!trip) return null;

  return {
    trip: serializeTrip(trip),
    vehicle: serializeVehicle(trip.shift?.vehicle),
  };
}

async function startTrip(driverId, { shiftTripId } = {}) {
  const activeTrip = await findActiveTripRecord(driverId);
  if (activeTrip) {
    throw new AppError(
      409,
      'TRIP_ALREADY_IN_PROGRESS',
      'Ya tienes un viaje en curso. Debes finalizarlo antes de iniciar otro.',
    );
  }

  const shift = await Shift.findOne({
    where: { id: (await findCurrentShiftId(driverId)) ?? -1 },
    include: [
      { model: Vehicle, as: 'vehicle' },
      { model: ShiftTrip, as: 'trips' },
    ],
    order: [[{ model: ShiftTrip, as: 'trips' }, 'sequence', 'ASC']],
  });

  if (!shift || !shift.vehicle) {
    throw new AppError(
      404,
      'NO_ASSIGNED_SHIFT',
      'No tienes un turno ni vehículo asignado para iniciar un viaje.',
    );
  }

  if (shift.vehicle.operationalStatus === 'fuera de servicio') {
    throw new AppError(
      409,
      'VEHICLE_OUT_OF_SERVICE',
      'El vehículo está fuera de servicio y no puede iniciar viajes.',
    );
  }

  const pendingTrips = (shift.trips || [])
    .filter((t) => t.status === 'pending')
    .sort((a, b) => a.sequence - b.sequence);

  const targetTrip = shiftTripId
    ? pendingTrips.find((t) => t.id === shiftTripId)
    : pendingTrips[0];

  if (!targetTrip) {
    throw new AppError(
      404,
      'NO_PENDING_TRIP',
      'No hay viajes pendientes por iniciar en tu turno actual.',
    );
  }

  const now = new Date();
  await targetTrip.update({
    status: 'in_progress',
    actualStartAt: now,
  });

  await shift.vehicle.update({
    lineRouteId: targetTrip.lineRouteId,
    status: 'in_service',
    lastReportedAt: now,
  });

  return getCurrentTrip(driverId);
}

async function updateCurrentLocation(driverId, { latitude, longitude }) {
  const activeTrip = await findActiveTripRecord(driverId);
  if (!activeTrip || !activeTrip.shift?.vehicle) {
    throw new AppError(
      404,
      'NO_ACTIVE_TRIP',
      'No tienes un viaje en curso para actualizar la ubicación.',
    );
  }

  const now = new Date();
  await activeTrip.shift.vehicle.update({
    latitude,
    longitude,
    status: 'in_service',
    lastReportedAt: now,
  });

  return {
    vehicleId: activeTrip.shift.vehicle.id,
    latitude,
    longitude,
    lastReportedAt: now,
    locationStale: false,
  };
}

async function finishCurrentTrip(driverId) {
  const activeTrip = await findActiveTripRecord(driverId);
  if (!activeTrip || !activeTrip.shift?.vehicle) {
    throw new AppError(
      404,
      'NO_ACTIVE_TRIP',
      'No tienes un viaje en curso para finalizar.',
    );
  }

  const now = new Date();
  const vehicle = activeTrip.shift.vehicle;

  await activeTrip.update({
    status: 'completed',
    actualEndAt: now,
  });

  // Desvincula automáticamente a los pasajeros a bordo y cierra sus solicitudes pendientes
  const activeBoardings = await PassengerBoarding.findAll({
    where: {
      vehicleId: vehicle.id,
      lineRouteId: activeTrip.lineRouteId,
      status: 'active',
    },
  });

  let unlinkedPassengers = 0;
  if (activeBoardings.length > 0) {
    const boardingIds = activeBoardings.map((b) => b.id);
    unlinkedPassengers = boardingIds.length;

    await PassengerBoarding.update(
      { status: 'ended', unlinkedAt: now },
      { where: { id: { [Op.in]: boardingIds } } },
    );

    await StopRequest.update(
      { status: 'closed', closeReason: 'trip_ended', closedAt: now },
      {
        where: {
          boardingId: { [Op.in]: boardingIds },
          status: { [Op.in]: ['sent', 'upcoming'] },
        },
      },
    );
  }

  await vehicle.update({
    status: 'out_of_service',
    lastReportedAt: now,
  });

  return {
    tripId: activeTrip.id,
    status: 'completed',
    actualStartAt: activeTrip.actualStartAt,
    actualEndAt: now,
    unlinkedPassengers,
  };
}

module.exports = {
  getAssignment,
  getCurrentTrip,
  startTrip,
  updateCurrentLocation,
  finishCurrentTrip,
};