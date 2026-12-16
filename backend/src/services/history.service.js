// Historial personal (ACC-07). No sabe nada de req/res.
const { Op } = require('sequelize');
const {
  HistoryRecord,
  PassengerBoarding,
  StopRequest,
  Line,
  LineRoute,
  Stop,
} = require('../models');
const AppError = require('../utils/AppError');

const TIME_ZONE = 'America/Santiago';

// El historial solo informa el estado del aviso al conductor: nunca afirma que el pasajero bajó ahí.
const STATUS_LABELS = {
  notified: 'Aviso enviado al conductor',
  cancelled: 'Solicitud cancelada',
  expired: 'Solicitud sin atender',
  sent: 'Aviso enviado al conductor',
  upcoming: 'Próximo paradero (aviso activo)',
  closed: 'Solicitud cerrada',
};

const CLOSE_REASON_LABELS = {
  stop_passed: 'El vehículo superó el paradero solicitado',
  trip_ended: 'El viaje del vehículo finalizó',
  unlinked: 'Te desvinculaste del vehículo',
  passenger_unlinked: 'Te desvinculaste del vehículo',
};

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat('es-CL', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const localDay = (date) => dayFormat.format(date); // AAAA-MM-DD en hora de Chile

function parseFilters({ date, lineId } = {}) {
  const filters = { date: null, lineId: null };

  if (date !== undefined && String(date).trim() !== '') {
    const value = String(date).trim();
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
      new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
    if (!valid) {
      throw new AppError(
        400,
        'INVALID_DATE',
        'La fecha debe tener el formato AAAA-MM-DD, por ejemplo 2026-11-15',
      );
    }
    filters.date = value;
  }

  if (lineId !== undefined && String(lineId).trim() !== '') {
    const id = Number(lineId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'INVALID_LINE', 'La línea indicada no es válida');
    }
    filters.lineId = id;
  }

  return filters;
}

function toHistoryRecordItem(record) {
  const when = new Date(record.occurredAt);
  return {
    id: record.id,
    occurredAt: when,
    lineId: record.lineId,
    date: `${localDay(when)} ${timeFormat.format(when)}`,
    lineCode: record.lineCode,
    lineName: record.lineName,
    routeDirection: record.routeDirection,
    requestedStopName: record.stopName,
    finalStatus: STATUS_LABELS[record.status] ?? record.status,
    closeReason: record.closeReason,
  };
}

async function getRealStopRequestItems(userId, lineIdFilter) {
  const boardingWhere = { userId };
  if (lineIdFilter) boardingWhere.lineId = lineIdFilter;

  const boardings = await PassengerBoarding.findAll({
    where: boardingWhere,
    order: [['linkedAt', 'DESC']],
  });

  if (boardings.length === 0) return [];

  const boardingById = new Map(boardings.map((b) => [b.id, b]));
  const boardingIds = boardings.map((b) => b.id);

  const requests = await StopRequest.findAll({
    where: { boardingId: { [Op.in]: boardingIds } },
    order: [
      ['requestedAt', 'DESC'],
      ['id', 'DESC'],
    ],
  });

  if (requests.length === 0) return [];

  const lineIds = [...new Set(boardings.map((b) => b.lineId).filter(Boolean))];
  const routeIds = [...new Set(requests.map((r) => r.lineRouteId).filter(Boolean))];
  const stopIds = [...new Set(requests.map((r) => r.stopId).filter(Boolean))];

  const [lines, routes, stops] = await Promise.all([
    lineIds.length ? Line.findAll({ where: { id: { [Op.in]: lineIds } } }) : [],
    routeIds.length ? LineRoute.findAll({ where: { id: { [Op.in]: routeIds } } }) : [],
    stopIds.length ? Stop.findAll({ where: { id: { [Op.in]: stopIds } } }) : [],
  ]);

  const lineById = new Map(lines.map((l) => [l.id, l]));
  const routeById = new Map(routes.map((r) => [r.id, r]));
  const stopById = new Map(stops.map((s) => [s.id, s]));

  return requests.map((req) => {
    const boarding = boardingById.get(req.boardingId);
    const line = boarding ? lineById.get(boarding.lineId) : null;
    const route = routeById.get(req.lineRouteId);
    const stop = stopById.get(req.stopId);
    const when = new Date(req.requestedAt);

    const reasonLabel = req.closeReason
      ? (CLOSE_REASON_LABELS[req.closeReason] ?? req.closeReason)
      : 'Solicitud aún activa en el viaje';

    return {
      id: 100000 + req.id,
      occurredAt: when,
      lineId: boarding?.lineId ?? null,
      date: `${localDay(when)} ${timeFormat.format(when)}`,
      lineCode: line?.code ?? 'BUS',
      lineName: line?.name ?? 'Línea registrada',
      routeDirection: route?.direction ?? 'Recorrido asignado',
      requestedStopName: stop?.name ?? `Paradero #${req.stopId}`,
      finalStatus: STATUS_LABELS[req.status] ?? req.status,
      closeReason: reasonLabel,
    };
  });
}

// Solo devuelve registros de la cuenta indicada, del más reciente al más antiguo.
async function listHistory(userId, rawFilters) {
  const filters = parseFilters(rawFilters);

  const where = { userId };
  if (filters.lineId) where.lineId = filters.lineId;

  const [legacyRecords, realItems] = await Promise.all([
    HistoryRecord.findAll({
      where,
      order: [
        ['occurredAt', 'DESC'],
        ['id', 'DESC'],
      ],
    }),
    getRealStopRequestItems(userId, filters.lineId),
  ]);

  const combined = [...realItems, ...legacyRecords.map(toHistoryRecordItem)].sort(
    (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
  );

  const filtered = filters.date
    ? combined.filter((item) => localDay(item.occurredAt) === filters.date)
    : combined;

  const items = filtered.map(({ occurredAt, lineId, ...rest }) => rest);

  return { items, filters };
}

module.exports = { listHistory, STATUS_LABELS };