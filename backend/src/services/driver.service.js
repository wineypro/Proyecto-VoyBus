const { Op } = require('sequelize');
const {
  Shift,
  ShiftTrip,
  Vehicle,
  VehicleStatusLog,
  Incident,
  Setting,
  Line,
  LineRoute,
  RouteStop,
  Stop,
  PassengerBoarding,
  StopRequest,
} = require('../models');
const AppError = require('../utils/AppError');

const STALE_LOCATION_MS = 20 * 1000;
const DEFAULT_DELAY_TOLERANCE_MINUTES = 10;
const VALID_OPERATIONAL_STATUSES = [
  'operativo',
  'operativo con observaciones',
  'fuera de servicio',
];

function isLocationStale(lastReportedAt) {
  if (!lastReportedAt) return true;
  return Date.now() - new Date(lastReportedAt).getTime() > STALE_LOCATION_MS;
}

function findClosestStopSequence(vehicle, orderedStops) {
  if (
    !vehicle ||
    typeof vehicle.latitude !== 'number' ||
    typeof vehicle.longitude !== 'number' ||
    orderedStops.length === 0
  ) {
    return null;
  }

  let closestSeq = orderedStops[0].sequence;
  let minDistSq = Infinity;

  for (const stop of orderedStops) {
    const dLat = stop.latitude - vehicle.latitude;
    const dLon = stop.longitude - vehicle.longitude;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      closestSeq = stop.sequence;
    }
  }

  return closestSeq;
}

async function getDelayToleranceMinutes() {
  const setting = await Setting.findOne({ where: { key: 'delay_tolerance_minutes' } });
  const parsed = Number(setting?.value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_DELAY_TOLERANCE_MINUTES;
}

function diffMinutes(planned, actual) {
  if (!planned || !actual) return null;
  return Math.round((new Date(actual).getTime() - new Date(planned).getTime()) / 60000);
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

function serializeShift(shift, toleranceMinutes) {
  const startDelayMinutes = diffMinutes(shift.plannedStartAt, shift.actualStartAt);
  const endDelayMinutes = diffMinutes(shift.plannedEndAt, shift.actualEndAt);
  const isStartDelayed =
    startDelayMinutes !== null && startDelayMinutes > toleranceMinutes;
  const isEndDelayed = endDelayMinutes !== null && endDelayMinutes > toleranceMinutes;
  const isEarlyEnd = endDelayMinutes !== null && endDelayMinutes < -toleranceMinutes;

  return {
    id: shift.id,
    driverId: shift.driverId,
    vehicleId: shift.vehicleId,
    status: shift.status,
    plannedStartAt: shift.plannedStartAt,
    plannedEndAt: shift.plannedEndAt,
    actualStartAt: shift.actualStartAt,
    actualEndAt: shift.actualEndAt,
    initialVehicleStatus: shift.initialVehicleStatus,
    finalVehicleStatus: shift.finalVehicleStatus,
    justification: shift.justification,
    delayToleranceMinutes: toleranceMinutes,
    startDelayMinutes,
    endDelayMinutes,
    isDelayed: isStartDelayed || isEndDelayed,
    isEarlyEnd,
    vehicle: serializeVehicle(shift.vehicle),
    trips: (shift.trips || [])
      .sort((a, b) => a.sequence - b.sequence)
      .map(serializeTrip),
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
// 1) el que tiene un viaje en curso, 2) el turno en curso, 3) el próximo que aún no termina,
// 4) si todos ya terminaron, el más reciente.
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

async function findCurrentAssignedShift(driverId) {
  const shiftId = await findCurrentShiftId(driverId);
  if (!shiftId) return null;

  return Shift.findOne({
    where: { id: shiftId },
    include: [
      {
        model: Vehicle,
        as: 'vehicle',
        include: [{ model: Line, as: 'line' }],
      },
    ],
  });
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

  if (shift.status !== 'in_progress') {
    throw new AppError(
      409,
      'SHIFT_NOT_STARTED',
      'Debes iniciar tu turno en la pestaña Turnos antes de comenzar un viaje.',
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

async function getAlerts(driverId) {
  const now = new Date();
  const activeTrip = await findActiveTripRecord(driverId);

  if (!activeTrip || !activeTrip.shift?.vehicle) {
    return {
      activeTripId: null,
      vehicleId: null,
      lineRouteId: null,
      currentStopSequence: null,
      totalRequests: 0,
      alerts: [],
      checkedAt: now,
    };
  }

  const vehicle = activeTrip.shift.vehicle;
  const serializedTrip = serializeTrip(activeTrip);
  const orderedStops = serializedTrip.stops || [];
  const stopById = new Map(orderedStops.map((s) => [s.stopId, s]));

  const currentStopSequence = findClosestStopSequence(vehicle, orderedStops);

  if (currentStopSequence !== null) {
    await StopRequest.update(
      { status: 'closed', closeReason: 'stop_passed', closedAt: now },
      {
        where: {
          vehicleId: vehicle.id,
          lineRouteId: activeTrip.lineRouteId,
          status: { [Op.in]: ['sent', 'upcoming'] },
          stopSequence: { [Op.lt]: currentStopSequence },
        },
      },
    );
  }

  const whereClause = {
    vehicleId: vehicle.id,
    lineRouteId: activeTrip.lineRouteId,
    status: { [Op.in]: ['sent', 'upcoming'] },
  };

  if (currentStopSequence !== null) {
    whereClause.stopSequence = { [Op.gte]: currentStopSequence };
  }

  const pendingRequests = await StopRequest.findAll({
    where: whereClause,
    order: [
      ['stopSequence', 'ASC'],
      ['requestedAt', 'ASC'],
    ],
  });

  const grouped = new Map();
  for (const req of pendingRequests) {
    const key = req.stopId;
    const stopMeta = stopById.get(req.stopId);
    const existing = grouped.get(key);

    if (!existing) {
      grouped.set(key, {
        stopId: req.stopId,
        stopCode: stopMeta?.code || `PAR-${req.stopId}`,
        stopName: stopMeta?.name || `Paradero #${req.stopId}`,
        stopSequence: req.stopSequence,
        requestCount: 1,
        requestIds: [req.id],
        latestRequestedAt: req.requestedAt,
      });
    } else {
      existing.requestCount += 1;
      existing.requestIds.push(req.id);
      if (new Date(req.requestedAt) > new Date(existing.latestRequestedAt)) {
        existing.latestRequestedAt = req.requestedAt;
      }
    }
  }

  const alerts = Array.from(grouped.values()).sort(
    (a, b) => a.stopSequence - b.stopSequence,
  );

  return {
    activeTripId: activeTrip.id,
    vehicleId: vehicle.id,
    lineRouteId: activeTrip.lineRouteId,
    currentStopSequence,
    totalRequests: pendingRequests.length,
    alerts,
    checkedAt: now,
  };
}

// ==========================================
// VEH-03: Turnos, estado del vehículo e incidencias
// ==========================================

async function listShifts(driverId) {
  const toleranceMinutes = await getDelayToleranceMinutes();

  const shifts = await Shift.findAll({
    where: { driverId },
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
    order: [
      ['plannedStartAt', 'DESC'],
      [{ model: ShiftTrip, as: 'trips' }, 'sequence', 'ASC'],
    ],
  });

  const incidents = await Incident.findAll({
    where: { driverId },
    order: [['reportedAt', 'DESC']],
    limit: 20,
  });

  const statusLogs = await VehicleStatusLog.findAll({
    where: { changedByUserId: driverId },
    order: [['changedAt', 'DESC']],
    limit: 20,
  });

  return {
    delayToleranceMinutes: toleranceMinutes,
    shifts: shifts.map((s) => serializeShift(s, toleranceMinutes)),
    incidents: incidents.map((i) => ({
      id: i.id,
      vehicleId: i.vehicleId,
      driverId: i.driverId,
      description: i.description,
      reportedAt: i.reportedAt,
    })),
    statusLogs: statusLogs.map((l) => ({
      id: l.id,
      vehicleId: l.vehicleId,
      status: l.status,
      reason: l.reason,
      changedByUserId: l.changedByUserId,
      changedAt: l.changedAt,
    })),
  };
}

async function startShift(driverId, shiftId, { vehicleStatus, reason } = {}) {
  const shift = await Shift.findOne({
    where: { id: shiftId, driverId },
    include: [
      {
        model: Vehicle,
        as: 'vehicle',
        include: [{ model: Line, as: 'line' }],
      },
      { model: ShiftTrip, as: 'trips' },
    ],
  });

  if (!shift) {
    throw new AppError(404, 'SHIFT_NOT_FOUND', 'Turno no encontrado.');
  }

  if (shift.status !== 'scheduled') {
    throw new AppError(
      409,
      'SHIFT_INVALID_STATE',
      'Solo se pueden iniciar turnos en estado programado.',
    );
  }

  const anotherActive = await Shift.findOne({
    where: { driverId, status: 'in_progress', id: { [Op.ne]: shift.id } },
  });
  if (anotherActive) {
    throw new AppError(
      409,
      'SHIFT_ALREADY_IN_PROGRESS',
      'Ya tienes otro turno en curso. Debes finalizarlo primero.',
    );
  }

  const targetStatus = vehicleStatus || shift.vehicle?.operationalStatus || 'operativo';
  if (!VALID_OPERATIONAL_STATUSES.includes(targetStatus)) {
    throw new AppError(400, 'INVALID_VEHICLE_STATUS', 'Estado operativo de vehículo inválido.');
  }

  const now = new Date();
  await shift.update({
    status: 'in_progress',
    actualStartAt: now,
    initialVehicleStatus: targetStatus,
  });

  if (shift.vehicle) {
    await shift.vehicle.update({
      operationalStatus: targetStatus,
      ...(targetStatus === 'fuera de servicio' ? { status: 'out_of_service' } : {}),
    });

    await VehicleStatusLog.create({
      vehicleId: shift.vehicle.id,
      status: targetStatus,
      reason: reason || `Inicio de turno #${shift.id}`,
      changedByUserId: driverId,
      changedAt: now,
    });
  }

  const toleranceMinutes = await getDelayToleranceMinutes();
  await shift.reload({
    include: [
      { model: Vehicle, as: 'vehicle', include: [{ model: Line, as: 'line' }] },
      { model: ShiftTrip, as: 'trips', include: [{ model: LineRoute, as: 'lineRoute', include: [{ model: Line, as: 'line' }] }] },
    ],
  });

  return serializeShift(shift, toleranceMinutes);
}

async function finishShift(driverId, shiftId, { vehicleStatus, reason } = {}) {
  const shift = await Shift.findOne({
    where: { id: shiftId, driverId },
    include: [
      {
        model: Vehicle,
        as: 'vehicle',
        include: [{ model: Line, as: 'line' }],
      },
      { model: ShiftTrip, as: 'trips' },
    ],
  });

  if (!shift) {
    throw new AppError(404, 'SHIFT_NOT_FOUND', 'Turno no encontrado.');
  }

  if (shift.status !== 'in_progress') {
    throw new AppError(
      409,
      'SHIFT_INVALID_STATE',
      'Solo se pueden finalizar turnos que estén en curso.',
    );
  }

  const activeTrip = (shift.trips || []).find((t) => t.status === 'in_progress');
  if (activeTrip) {
    throw new AppError(
      409,
      'TRIP_STILL_IN_PROGRESS',
      'Debes finalizar el viaje en curso antes de cerrar el turno.',
    );
  }

  const targetStatus = vehicleStatus || shift.vehicle?.operationalStatus || 'operativo';
  if (!VALID_OPERATIONAL_STATUSES.includes(targetStatus)) {
    throw new AppError(400, 'INVALID_VEHICLE_STATUS', 'Estado operativo de vehículo inválido.');
  }

  const now = new Date();
  await shift.update({
    status: 'completed',
    actualEndAt: now,
    finalVehicleStatus: targetStatus,
  });

  if (shift.vehicle) {
    await shift.vehicle.update({
      operationalStatus: targetStatus,
      status: 'out_of_service',
    });

    await VehicleStatusLog.create({
      vehicleId: shift.vehicle.id,
      status: targetStatus,
      reason: reason || `Cierre de turno #${shift.id}`,
      changedByUserId: driverId,
      changedAt: now,
    });
  }

  const toleranceMinutes = await getDelayToleranceMinutes();
  await shift.reload({
    include: [
      { model: Vehicle, as: 'vehicle', include: [{ model: Line, as: 'line' }] },
      { model: ShiftTrip, as: 'trips', include: [{ model: LineRoute, as: 'lineRoute', include: [{ model: Line, as: 'line' }] }] },
    ],
  });

  return serializeShift(shift, toleranceMinutes);
}

async function updateVehicleStatus(driverId, { operationalStatus, reason }) {
  if (!VALID_OPERATIONAL_STATUSES.includes(operationalStatus)) {
    throw new AppError(400, 'INVALID_VEHICLE_STATUS', 'Estado operativo de vehículo inválido.');
  }

  if (operationalStatus !== 'operativo' && (!reason || !reason.trim())) {
    throw new AppError(
      400,
      'REASON_REQUIRED',
      'Debes indicar un motivo u observación para este estado del vehículo.',
    );
  }

  const shift = await findCurrentAssignedShift(driverId);
  if (!shift || !shift.vehicle) {
    throw new AppError(
      404,
      'NO_ASSIGNED_VEHICLE',
      'No tienes un vehículo asignado actualmente.',
    );
  }

  const now = new Date();
  const vehicle = shift.vehicle;

  await vehicle.update({
    operationalStatus,
    ...(operationalStatus === 'fuera de servicio' ? { status: 'out_of_service' } : {}),
  });

  const log = await VehicleStatusLog.create({
    vehicleId: vehicle.id,
    status: operationalStatus,
    reason: reason?.trim() || null,
    changedByUserId: driverId,
    changedAt: now,
  });

  return {
    vehicle: serializeVehicle(vehicle),
    log: {
      id: log.id,
      vehicleId: log.vehicleId,
      status: log.status,
      reason: log.reason,
      changedByUserId: log.changedByUserId,
      changedAt: log.changedAt,
    },
  };
}

async function createIncident(driverId, { description }) {
  const shift = await findCurrentAssignedShift(driverId);
  if (!shift || !shift.vehicle) {
    throw new AppError(
      404,
      'NO_ASSIGNED_VEHICLE',
      'No tienes un vehículo asignado para reportar incidencias.',
    );
  }

  const now = new Date();
  const incident = await Incident.create({
    vehicleId: shift.vehicle.id,
    driverId,
    description: description.trim(),
    reportedAt: now,
  });

  return {
    id: incident.id,
    vehicleId: incident.vehicleId,
    driverId: incident.driverId,
    description: incident.description,
    reportedAt: incident.reportedAt,
  };
}

async function updateShiftJustification(driverId, shiftId, { justification }) {
  const shift = await Shift.findOne({
    where: { id: shiftId, driverId },
    include: [
      { model: Vehicle, as: 'vehicle', include: [{ model: Line, as: 'line' }] },
      { model: ShiftTrip, as: 'trips', include: [{ model: LineRoute, as: 'lineRoute', include: [{ model: Line, as: 'line' }] }] },
    ],
  });

  if (!shift) {
    throw new AppError(404, 'SHIFT_NOT_FOUND', 'Turno no encontrado.');
  }

  await shift.update({
    justification: justification.trim(),
  });

  const toleranceMinutes = await getDelayToleranceMinutes();
  return serializeShift(shift, toleranceMinutes);
}

module.exports = {
  getAssignment,
  getCurrentTrip,
  startTrip,
  updateCurrentLocation,
  finishCurrentTrip,
  getAlerts,
  listShifts,
  startShift,
  finishShift,
  updateVehicleStatus,
  createIncident,
  updateShiftJustification,
};