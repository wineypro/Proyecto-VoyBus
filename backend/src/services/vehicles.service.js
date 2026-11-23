// Capa de servicios: consulta y actualización de ubicación de vehículos (RED-03).
const { Vehicle, Line, LineRoute } = require('../models');
const AppError = require('../utils/AppError');

async function listActiveVehicles({ lineId, lineRouteId } = {}) {
  const where = { status: 'in_service' };
  if (lineId) where.lineId = lineId;
  if (lineRouteId) where.lineRouteId = lineRouteId;

  const vehicles = await Vehicle.findAll({
    where,
    include: [
      { model: Line, as: 'line', attributes: ['id', 'code', 'name', 'color', 'status'] },
      { model: LineRoute, as: 'lineRoute', attributes: ['id', 'direction'] },
    ],
    order: [['code', 'ASC']],
  });

  return vehicles
    .filter((v) => v.line && v.line.status === 'active')
    .map((v) => ({
      id: v.id,
      code: v.code,
      plate: v.plate,
      lineId: v.lineId,
      lineCode: v.line.code,
      lineName: v.line.name,
      lineColor: v.line.color,
      lineRouteId: v.lineRouteId,
      direction: v.lineRoute ? v.lineRoute.direction : null,
      latitude: v.latitude,
      longitude: v.longitude,
      status: v.status,
      lastReportedAt: v.lastReportedAt,
    }));
}

async function updateVehicleLocation(id, { latitude, longitude }) {
  const vehicle = await Vehicle.findByPk(id);
  if (!vehicle) {
    throw new AppError(404, 'VEHICLE_NOT_FOUND', 'El vehículo no existe');
  }

  await vehicle.update({
    latitude,
    longitude,
    lastReportedAt: new Date(),
  });

  return {
    id: vehicle.id,
    code: vehicle.code,
    plate: vehicle.plate,
    latitude: vehicle.latitude,
    longitude: vehicle.longitude,
    lastReportedAt: vehicle.lastReportedAt,
  };
}

module.exports = { listActiveVehicles, updateVehicleLocation };