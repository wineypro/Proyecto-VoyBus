const { z } = require('zod');
const driverService = require('../services/driver.service');
const { ok } = require('../utils/response');
const AppError = require('../utils/AppError');

const operationalStatusEnum = z.enum([
  'operativo',
  'operativo con observaciones',
  'fuera de servicio',
]);

const startTripSchema = z.object({
  shiftTripId: z.number().int().positive().optional(),
});

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const shiftActionSchema = z.object({
  vehicleStatus: operationalStatusEnum.optional(),
  reason: z.string().max(500).optional(),
});

const vehicleStatusSchema = z.object({
  operationalStatus: operationalStatusEnum,
  reason: z.string().max(500).optional(),
});

const incidentSchema = z.object({
  description: z.string().trim().min(3, 'Describe la incidencia con al menos 3 caracteres').max(1000),
});

const justificationSchema = z.object({
  justification: z.string().trim().min(3, 'Ingresa una justificación válida').max(1000),
});

function parseShiftId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'INVALID_SHIFT_ID', 'ID de turno inválido');
  }
  return id;
}

async function getAssignment(req, res, next) {
  try {
    const data = await driverService.getAssignment(req.auth.user.id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function getCurrentTrip(req, res, next) {
  try {
    const data = await driverService.getCurrentTrip(req.auth.user.id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function startTrip(req, res, next) {
  try {
    const parsed = startTripSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Datos inválidos para iniciar el viaje',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.startTrip(req.auth.user.id, parsed.data);
    return ok(res, data, null, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateCurrentLocation(req, res, next) {
  try {
    const parsed = locationSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Coordenadas GPS inválidas',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.updateCurrentLocation(req.auth.user.id, parsed.data);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function finishCurrentTrip(req, res, next) {
  try {
    const data = await driverService.finishCurrentTrip(req.auth.user.id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function getAlerts(req, res, next) {
  try {
    const data = await driverService.getAlerts(req.auth.user.id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function listShifts(req, res, next) {
  try {
    const data = await driverService.listShifts(req.auth.user.id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function startShift(req, res, next) {
  try {
    const shiftId = parseShiftId(req.params.id);
    const parsed = shiftActionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Datos inválidos para iniciar el turno',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.startShift(req.auth.user.id, shiftId, parsed.data);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function finishShift(req, res, next) {
  try {
    const shiftId = parseShiftId(req.params.id);
    const parsed = shiftActionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Datos inválidos para finalizar el turno',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.finishShift(req.auth.user.id, shiftId, parsed.data);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function updateVehicleStatus(req, res, next) {
  try {
    const parsed = vehicleStatusSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Datos inválidos para actualizar el estado del vehículo',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.updateVehicleStatus(req.auth.user.id, parsed.data);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function createIncident(req, res, next) {
  try {
    const parsed = incidentSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Descripción de incidencia inválida',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.createIncident(req.auth.user.id, parsed.data);
    return ok(res, data, null, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateShiftJustification(req, res, next) {
  try {
    const shiftId = parseShiftId(req.params.id);
    const parsed = justificationSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Justificación inválida',
        parsed.error.flatten(),
      );
    }
    const data = await driverService.updateShiftJustification(
      req.auth.user.id,
      shiftId,
      parsed.data,
    );
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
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