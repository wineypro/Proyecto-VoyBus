const { z } = require('zod');
const driverService = require('../services/driver.service');
const { ok } = require('../utils/response');
const AppError = require('../utils/AppError');

const startTripSchema = z.object({
  shiftTripId: z.number().int().positive().optional(),
});

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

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

module.exports = {
  getAssignment,
  getCurrentTrip,
  startTrip,
  updateCurrentLocation,
  finishCurrentTrip,
  getAlerts,
};