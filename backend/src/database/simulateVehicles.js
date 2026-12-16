const { Op } = require('sequelize');
const {
  Vehicle,
  Line,
  LineRoute,
  RouteStop,
  Stop,
  PassengerBoarding,
  StopRequest,
  Shift,
  ShiftTrip,
} = require('../models');

const STEP_INTERVAL_MS = 8000;

function findClosestStopIndex(vehicle, stops) {
  let closestIdx = 0;
  let minDistSq = Infinity;
  for (let i = 0; i < stops.length; i += 1) {
    const dLat = stops[i].latitude - vehicle.latitude;
    const dLon = stops[i].longitude - vehicle.longitude;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      closestIdx = i;
    }
  }
  return closestIdx;
}

async function closeTripBoardings(vehicleId, finishedRouteId) {
  const activeBoardings = await PassengerBoarding.findAll({
    where: {
      vehicleId,
      lineRouteId: finishedRouteId,
      status: 'active',
    },
  });

  if (activeBoardings.length === 0) return 0;

  const now = new Date();
  const boardingIds = activeBoardings.map((b) => b.id);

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

  return boardingIds.length;
}

async function startSimulation() {
  const vehicles = await Vehicle.findAll({
    where: { status: 'in_service' },
    include: [
      {
        model: Line,
        as: 'line',
        include: [
          {
            model: LineRoute,
            as: 'routes',
            include: [
              {
                model: RouteStop,
                as: 'routeStops',
                include: [{ model: Stop, as: 'stop' }],
              },
            ],
          },
        ],
      },
    ],
  });

  if (vehicles.length === 0) {
    console.log('No hay vehículos en servicio. Ejecuta primero: node src/database/seedVehicles.js');
    process.exit(0);
  }

  const tracks = vehicles
    .map((v) => {
      const routes = [...(v.line?.routes || [])]
        .sort((a, b) => a.id - b.id)
        .map((r) => ({
          id: r.id,
          direction: r.direction,
          stops: [...(r.routeStops || [])]
            .sort((a, b) => a.sequence - b.sequence)
            .map((rs) => rs.stop)
            .filter(Boolean),
        }))
        .filter((r) => r.stops.length > 0);

      if (routes.length === 0) return null;

      let routeIndex = routes.findIndex((r) => r.id === v.lineRouteId);
      if (routeIndex < 0) routeIndex = 0;

      const stopIndex = findClosestStopIndex(v, routes[routeIndex].stops);
      return { vehicle: v, routes, routeIndex, stopIndex };
    })
    .filter(Boolean);

  console.log(
    `Simulando recorridos independientes de ${tracks.length} buses cada ${STEP_INTERVAL_MS / 1000}s (Ctrl + C para detener)...`,
  );

  // Un bus con viaje real en curso lo mueve su conductor (GPS del celular): el simulador no lo toca.
  async function busyVehicleIds() {
    const active = await ShiftTrip.findAll({
      where: { status: 'in_progress' },
      attributes: ['id'],
      include: [{ model: Shift, as: 'shift', attributes: ['vehicleId'] }],
    });
    return new Set(active.map((t) => t.shift?.vehicleId).filter(Boolean));
  }

  setInterval(async () => {
    const busy = await busyVehicleIds();
    for (const track of tracks) {
      if (busy.has(track.vehicle.id)) continue;
      let currentRoute = track.routes[track.routeIndex];
      track.stopIndex += 1;

      // Al llegar al paradero final, cierra el viaje anterior e inicia de inmediato el sentido opuesto
      if (track.stopIndex >= currentRoute.stops.length - 1) {
        const finishedRoute = currentRoute;
        const unlinkedCount = await closeTripBoardings(track.vehicle.id, finishedRoute.id);

        if (track.routes.length > 1) {
          track.routeIndex = (track.routeIndex + 1) % track.routes.length;
          currentRoute = track.routes[track.routeIndex];
        }
        track.stopIndex = 0;

        console.log(
          `[${new Date().toLocaleTimeString()}] ${track.vehicle.code} finalizó ${finishedRoute.direction} (desvinculados: ${unlinkedCount}) e inició ${currentRoute.direction}`,
        );
      }

      const target = currentRoute.stops[track.stopIndex];
      const lat = target.latitude + 0.0004;
      const lon = target.longitude - 0.0004;

      await track.vehicle.update({
        lineRouteId: currentRoute.id,
        latitude: lat,
        longitude: lon,
        lastReportedAt: new Date(),
      });
    }
    console.log(`[${new Date().toLocaleTimeString()}] Posiciones actualizadas`);
  }, STEP_INTERVAL_MS);
}

startSimulation().catch((err) => {
  console.error(err);
  process.exit(1);
});