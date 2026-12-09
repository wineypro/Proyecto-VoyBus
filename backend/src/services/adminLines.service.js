// ADM-01: gestión de líneas por parte del administrador.
const { Op } = require('sequelize');
const { Line, LineRoute, ShiftTrip } = require('../models');
const AppError = require('../utils/AppError');

function serialize(line, routesCount = 0) {
  return {
    id: line.id,
    code: line.code,
    name: line.name,
    color: line.color,
    status: line.status,
    origin: line.origin,
    destination: line.destination,
    isActive: line.isActive,
    routesCount,
    updatedAt: line.updatedAt,
  };
}

async function countRoutes(lineId) {
  return LineRoute.count({ where: { lineId } });
}

// Código único sin distinguir mayúsculas; excludeId permite editar la misma línea.
async function assertCodeAvailable(code, excludeId = null) {
  const where = { code };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  const existing = await Line.findOne({ where });
  if (existing) {
    throw new AppError(
      409,
      'DUPLICATE_CODE',
      `Ya existe una línea con el código ${code}`,
      { field: 'code' },
    );
  }
}

async function findLineOrFail(id) {
  const line = await Line.findByPk(id);
  if (!line) throw new AppError(404, 'LINE_NOT_FOUND', 'La línea no existe');
  return line;
}

// Incluye líneas desactivadas: el administrador debe poder reactivarlas.
async function listLines() {
  const lines = await Line.findAll({ order: [['code', 'ASC']] });
  const counts = await LineRoute.findAll({
    attributes: ['lineId', [LineRoute.sequelize.fn('COUNT', LineRoute.sequelize.col('id')), 'total']],
    group: ['lineId'],
    raw: true,
  });
  const byLine = new Map(counts.map((c) => [c.lineId, Number(c.total)]));
  return lines.map((l) => serialize(l, byLine.get(l.id) ?? 0));
}

async function createLine(data) {
  await assertCodeAvailable(data.code);
  const line = await Line.create({ ...data, isActive: true });
  return serialize(line, 0);
}

async function updateLine(id, data) {
  const line = await findLineOrFail(id);
  if (data.code !== undefined && data.code !== line.code) {
    await assertCodeAvailable(data.code, line.id);
  }
  await line.update(data);
  return serialize(line, await countRoutes(line.id));
}

// Desactivar una línea no puede alterar viajes que ya están en curso.
async function assertNoTripsInProgress(lineId) {
  const inProgress = await ShiftTrip.count({
    where: { status: 'in_progress' },
    include: [{ model: LineRoute, as: 'lineRoute', where: { lineId }, required: true }],
  });
  if (inProgress > 0) {
    throw new AppError(
      409,
      'LINE_HAS_TRIPS_IN_PROGRESS',
      'No se puede desactivar la línea mientras tenga viajes en curso',
    );
  }
}

async function setLineStatus(id, { status, isActive }) {
  const line = await findLineOrFail(id);
  if (isActive === false && line.isActive) {
    await assertNoTripsInProgress(line.id);
  }
  const changes = {};
  if (status !== undefined) changes.status = status;
  if (isActive !== undefined) changes.isActive = isActive;
  await line.update(changes);
  return serialize(line, await countRoutes(line.id));
}

module.exports = { listLines, createLine, updateLine, setLineStatus };