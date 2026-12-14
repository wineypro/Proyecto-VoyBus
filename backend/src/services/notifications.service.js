const { Op } = require('sequelize');
const {
  Notification,
  User,
  Role,
  FavoriteLine,
  Line,
  PassengerBoarding,
  StopRequest,
  Stop,
  Vehicle,
  VehicleStatusLog,
  Incident,
  Shift,
  ShiftTrip,
  Setting,
} = require('../models');
const AppError = require('../utils/AppError');

const STALE_LOCATION_MS = 20 * 1000;
const SHIFT_PROXIMITY_MS = 30 * 60 * 1000;
const DEFAULT_DELAY_TOLERANCE_MINUTES = 10;

async function ensureNotification(payload) {
  await Notification.findOrCreate({
    where: { eventKey: payload.eventKey },
    defaults: payload,
  });
}

async function getDelayToleranceMinutes() {
  const setting = await Setting.findOne({ where: { key: 'delay_tolerance_minutes' } });
  const parsed = Number(setting?.value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_DELAY_TOLERANCE_MINUTES;
}

// NTF-01: Notificaciones al pasajero (registrado o invitado)
async function syncPassengerNotifications({ userId, guestId }) {
  const recipientKey = userId ? `u:${userId}` : `g:${guestId}`;
  const boardingWhere = userId ? { userId } : { guestId };

  const recentBoardings = await PassengerBoarding.findAll({
    where: boardingWhere,
    include: [{ model: Vehicle, as: 'vehicle' }],
    order: [['linkedAt', 'DESC']],
    limit: 3,
  });

  for (const boarding of recentBoardings) {
    const requests = await StopRequest.findAll({
      where: { boardingId: boarding.id },
      include: [{ model: Stop, as: 'stop' }],
      order: [['requestedAt', 'DESC']],
      limit: 2,
    });

    for (const req of requests) {
      const stopName = req.stop?.name || `Paradero #${req.stopId}`;

      if (req.status === 'upcoming') {
        await ensureNotification({
          userId: userId || null,
          guestId: userId ? null : guestId,
          roleTarget: 'pasajero',
          type: 'stop_upcoming',
          title: 'Próximo paradero',
          message: `Tu paradero de destino (${stopName}) es el siguiente del recorrido.`,
          eventKey: `ntf01:${recipientKey}:upcoming:${req.id}`,
          relatedType: 'trip',
          relatedId: boarding.id,
          targetRoute: '/(rider)/trip',
          occurredAt: new Date(),
        });
      }

      if (req.status === 'closed' && req.closeReason === 'trip_ended') {
        await ensureNotification({
          userId: userId || null,
          guestId: userId ? null : guestId,
          roleTarget: 'pasajero',
          type: 'trip_ended_early',
          title: 'Viaje finalizado',
          message: `El viaje finalizó antes de llegar a tu paradero solicitado (${stopName}).`,
          eventKey: `ntf01:${recipientKey}:ended:${req.id}`,
          relatedType: 'trip',
          relatedId: boarding.id,
          targetRoute: '/(rider)/trip',
          occurredAt: req.closedAt || new Date(),
        });
      }
    }

    // Incidencias recientes del vehículo durante un viaje activo
    if (boarding.status === 'active') {
      const incidents = await Incident.findAll({
        where: {
          vehicleId: boarding.vehicleId,
          reportedAt: { [Op.gte]: boarding.linkedAt },
        },
        order: [['reportedAt', 'DESC']],
        limit: 3,
      });

      for (const inc of incidents) {
        await ensureNotification({
          userId: userId || null,
          guestId: userId ? null : guestId,
          roleTarget: 'pasajero',
          type: 'route_incident',
          title: 'Incidencia en tu recorrido',
          message: `Se reportó una incidencia en el bus ${boarding.vehicle?.code || ''}: ${inc.description}`,
          eventKey: `ntf01:${recipientKey}:incident:${inc.id}`,
          relatedType: 'trip',
          relatedId: boarding.id,
          targetRoute: '/(rider)/trip',
          occurredAt: inc.reportedAt,
        });
      }
    }
  }

  // Solo usuarios registrados reciben avisos de líneas favoritas suspendidas
  if (userId) {
    const favs = await FavoriteLine.findAll({
      where: { userId },
      include: [{ model: Line, as: 'line' }],
    });

    for (const fav of favs) {
      if (fav.line && fav.line.status === 'suspended') {
        await ensureNotification({
          userId,
          guestId: null,
          roleTarget: 'pasajero',
          type: 'favorite_line_suspended',
          title: `Línea ${fav.line.code} suspendida`,
          message: `Tu línea favorita ${fav.line.name} se encuentra temporalmente suspendida.`,
          eventKey: `ntf01:${recipientKey}:fav_suspended:${fav.line.id}`,
          relatedType: 'line',
          relatedId: fav.line.id,
          targetRoute: `/(rider)/lines/${fav.line.id}`,
          occurredAt: fav.line.updatedAt || new Date(),
        });
      }
    }
  }
}

// NTF-02: Notificaciones al conductor
async function syncDriverNotifications(driverId) {
  const now = new Date();
  const shifts = await Shift.findAll({
    where: {
      driverId,
      status: { [Op.in]: ['scheduled', 'in_progress'] },
    },
    include: [
      { model: Vehicle, as: 'vehicle' },
      { model: ShiftTrip, as: 'trips' },
    ],
    order: [['plannedStartAt', 'ASC']],
  });

  for (const shift of shifts) {
    // 1. Proximidad del inicio del turno
    if (shift.status === 'scheduled') {
      const msUntilStart = new Date(shift.plannedStartAt).getTime() - now.getTime();
      if (msUntilStart <= SHIFT_PROXIMITY_MS) {
        await ensureNotification({
          userId: driverId,
          guestId: null,
          roleTarget: 'conductor',
          type: 'shift_upcoming',
          title: 'Inicio de turno próximo',
          message: `Tu turno #${shift.id} en ${shift.vehicle?.code || 'vehículo asignado'} está próximo a iniciar.`,
          eventKey: `ntf02:u:${driverId}:shift_upcoming:${shift.id}`,
          relatedType: 'shift',
          relatedId: shift.id,
          targetRoute: '/(driver)/shifts',
          occurredAt: now,
        });
      }
    }

    // 2. Cambios en la asignación del turno
    if (
      shift.updatedAt &&
      shift.createdAt &&
      new Date(shift.updatedAt).getTime() - new Date(shift.createdAt).getTime() > 5000 &&
      shift.status === 'scheduled'
    ) {
      const version = Math.floor(new Date(shift.updatedAt).getTime() / 60000);
      await ensureNotification({
        userId: driverId,
        guestId: null,
        roleTarget: 'conductor',
        type: 'assignment_changed',
        title: 'Cambio en tu asignación',
        message: `Se actualizó el horario o vehículo de tu turno #${shift.id} (${shift.vehicle?.code || 'sin bus'}).`,
        eventKey: `ntf02:u:${driverId}:shift_changed:${shift.id}:${version}`,
        relatedType: 'shift',
        relatedId: shift.id,
        targetRoute: '/(driver)/shifts',
        occurredAt: shift.updatedAt,
      });
    }

    // 3. Pérdida de GPS en viaje activo (sin repetir continuamente por viaje)
    const activeTrip = (shift.trips || []).find((t) => t.status === 'in_progress');
    if (activeTrip && shift.vehicle) {
      const elapsed =
        now.getTime() - new Date(shift.vehicle.lastReportedAt || 0).getTime();
      if (elapsed > STALE_LOCATION_MS) {
        await ensureNotification({
          userId: driverId,
          guestId: null,
          roleTarget: 'conductor',
          type: 'gps_lost',
          title: 'Pérdida de actualización GPS',
          message: `El viaje #${activeTrip.id} dejó de actualizar su ubicación GPS. Verifica tu señal.`,
          eventKey: `ntf02:u:${driverId}:gps_lost:trip:${activeTrip.id}`,
          relatedType: 'trip',
          relatedId: activeTrip.id,
          targetRoute: '/(driver)',
          occurredAt: now,
        });
      }
    }

    // 4. Cambios de estado del vehículo e incidencias
    if (shift.vehicle) {
      const recentLogs = await VehicleStatusLog.findAll({
        where: { vehicleId: shift.vehicle.id },
        order: [['changedAt', 'DESC']],
        limit: 3,
      });

      for (const log of recentLogs) {
        await ensureNotification({
          userId: driverId,
          guestId: null,
          roleTarget: 'conductor',
          type: 'vehicle_status_changed',
          title: `Estado del bus ${shift.vehicle.code}`,
          message: `Estado actualizado a "${log.status}"${log.reason ? `: ${log.reason}` : ''}.`,
          eventKey: `ntf02:u:${driverId}:vstatus:${log.id}`,
          relatedType: 'vehicle',
          relatedId: shift.vehicle.id,
          targetRoute: '/(driver)/shifts',
          occurredAt: log.changedAt,
        });
      }

      const recentIncidents = await Incident.findAll({
        where: { vehicleId: shift.vehicle.id },
        order: [['reportedAt', 'DESC']],
        limit: 3,
      });

      for (const inc of recentIncidents) {
        await ensureNotification({
          userId: driverId,
          guestId: null,
          roleTarget: 'conductor',
          type: 'driver_incident',
          title: `Incidencia en ${shift.vehicle.code}`,
          message: inc.description,
          eventKey: `ntf02:u:${driverId}:incident:${inc.id}`,
          relatedType: 'incident',
          relatedId: inc.id,
          targetRoute: '/(driver)/shifts',
          occurredAt: inc.reportedAt,
        });
      }
    }
  }
}

// NTF-03: Notificaciones al administrador
async function syncAdminNotifications(adminId) {
  const now = new Date();
  const toleranceMin = await getDelayToleranceMinutes();
  const toleranceMs = toleranceMin * 60 * 1000;

  // 1. Turnos que no comenzaron dentro del horario y tolerancia
  const scheduledShifts = await Shift.findAll({
    where: { status: 'scheduled' },
    include: [
      { model: User, as: 'driver' },
      { model: Vehicle, as: 'vehicle' },
    ],
  });

  for (const shift of scheduledShifts) {
    if (now.getTime() > new Date(shift.plannedStartAt).getTime() + toleranceMs) {
      await ensureNotification({
        userId: adminId,
        guestId: null,
        roleTarget: 'administrador',
        type: 'shift_not_started',
        title: `Turno #${shift.id} sin iniciar`,
        message: `El turno de ${shift.driver?.name || 'conductor'} (${shift.vehicle?.code || 'bus'}) superó la tolerancia de ${toleranceMin} min sin iniciar.`,
        eventKey: `ntf03:u:${adminId}:shift_late:${shift.id}`,
        relatedType: 'shift',
        relatedId: shift.id,
        targetRoute: '/(admin)/shifts',
        occurredAt: now,
      });
    }
  }

  // 2. Nuevas incidencias informadas por conductores
  const incidents = await Incident.findAll({
    include: [
      { model: Vehicle, as: 'vehicle' },
      { model: User, as: 'driver' },
    ],
    order: [['reportedAt', 'DESC']],
    limit: 10,
  });

  for (const inc of incidents) {
    await ensureNotification({
      userId: adminId,
      guestId: null,
      roleTarget: 'administrador',
      type: 'new_incident',
      title: `Incidencia en ${inc.vehicle?.code || 'vehículo'}`,
      message: `${inc.driver?.name || 'Conductor'}: ${inc.description}`,
      eventKey: `ntf03:u:${adminId}:incident:${inc.id}`,
      relatedType: 'incident',
      relatedId: inc.id,
      targetRoute: '/(admin)/fleet',
      occurredAt: inc.reportedAt,
    });
  }

  // 3. Vehículos reportados fuera de servicio
  const outVehicles = await Vehicle.findAll({
    where: { operationalStatus: 'fuera de servicio' },
  });

  for (const v of outVehicles) {
    await ensureNotification({
      userId: adminId,
      guestId: null,
      roleTarget: 'administrador',
      type: 'vehicle_out_of_service',
      title: `Vehículo ${v.code} fuera de servicio`,
      message: `El vehículo ${v.code} (${v.plate}) figura fuera de servicio y requiere revisión.`,
      eventKey: `ntf03:u:${adminId}:oos:${v.id}`,
      relatedType: 'vehicle',
      relatedId: v.id,
      targetRoute: '/(admin)/fleet',
      occurredAt: v.updatedAt || now,
    });
  }

  // 4. Viajes que dejan de actualizar su ubicación (informar sin asumir incumplimiento)
  const activeTrips = await ShiftTrip.findAll({
    where: { status: 'in_progress' },
    include: [
      {
        model: Shift,
        as: 'shift',
        include: [
          { model: Vehicle, as: 'vehicle' },
          { model: User, as: 'driver' },
        ],
      },
    ],
  });

  for (const trip of activeTrips) {
    const vehicle = trip.shift?.vehicle;
    if (!vehicle) continue;
    const elapsed = now.getTime() - new Date(vehicle.lastReportedAt || 0).getTime();
    if (elapsed > STALE_LOCATION_MS) {
      await ensureNotification({
        userId: adminId,
        guestId: null,
        roleTarget: 'administrador',
        type: 'trip_location_stale',
        title: `Actualización GPS atrasada (${vehicle.code})`,
        message: `El viaje #${trip.id} (${trip.shift?.driver?.name || 'conductor'}) presenta un problema de actualización de ubicación.`,
        eventKey: `ntf03:u:${adminId}:stale:trip:${trip.id}`,
        relatedType: 'monitor',
        relatedId: vehicle.id,
        targetRoute: '/(admin)/monitor',
        occurredAt: now,
      });
    }
  }
}

async function resolveRole(passenger) {
  if (!passenger?.userId) return 'pasajero';
  const user = await User.findByPk(passenger.userId, {
    include: [{ model: Role, as: 'role' }],
  });
  return user?.role?.name || 'pasajero';
}

async function listNotifications(passenger) {
  const role = await resolveRole(passenger);

  if (role === 'administrador' && passenger.userId) {
    await syncAdminNotifications(passenger.userId);
  } else if (role === 'conductor' && passenger.userId) {
    await syncDriverNotifications(passenger.userId);
  } else {
    await syncPassengerNotifications(passenger);
  }

  const where = passenger.userId
    ? { userId: passenger.userId, roleTarget: role }
    : { guestId: passenger.guestId, roleTarget: 'pasajero' };

  const items = await Notification.findAll({
    where,
    order: [
      ['occurredAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: 50,
  });

  const unreadCount = items.filter((n) => !n.readAt).length;

  return {
    role,
    unreadCount,
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      relatedType: n.relatedType,
      relatedId: n.relatedId,
      targetRoute: n.targetRoute,
      readAt: n.readAt,
      occurredAt: n.occurredAt,
    })),
  };
}

async function markAsRead(passenger, notificationId) {
  const id = Number(notificationId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'INVALID_NOTIFICATION_ID', 'ID de notificación inválido');
  }

  const where = passenger.userId
    ? { id, userId: passenger.userId }
    : { id, guestId: passenger.guestId };

  const record = await Notification.findOne({ where });
  if (!record) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notificación no encontrada');
  }

  if (!record.readAt) {
    await record.update({ readAt: new Date() });
  }

  return {
    id: record.id,
    readAt: record.readAt,
  };
}

async function markAllAsRead(passenger) {
  const role = await resolveRole(passenger);
  const where = passenger.userId
    ? { userId: passenger.userId, roleTarget: role, readAt: null }
    : { guestId: passenger.guestId, roleTarget: 'pasajero', readAt: null };

  const [updated] = await Notification.update({ readAt: new Date() }, { where });
  return { updated };
}

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
};