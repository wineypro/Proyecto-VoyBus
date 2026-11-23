const { Vehicle, LineRoute, RouteStop, Stop } = require('../models');

async function startSimulation() {
  const vehicles = await Vehicle.findAll({
    where: { status: 'in_service' },
    include: [
      {
        model: LineRoute,
        as: 'lineRoute',
        include: [
          {
            model: RouteStop,
            as: 'routeStops',
            include: [{ model: Stop, as: 'stop' }],
          },
        ],
      },
    ],
  });

  if (vehicles.length === 0) {
    console.log('No hay vehículos en servicio. Ejecuta primero: node src/database/seedVehicles.js');
    process.exit(0);
  }

  // Prepara los puntos ordenados de cada bus
  const tracks = vehicles
    .map((v) => {
      const stops = [...(v.lineRoute?.routeStops || [])]
        .sort((a, b) => a.sequence - b.sequence)
        .map((rs) => rs.stop)
        .filter(Boolean);
      return { vehicle: v, stops, index: 0 };
    })
    .filter((t) => t.stops.length > 0);

  console.log(`Simulando movimiento en vivo de ${tracks.length} buses (Ctrl + C para detener)...`);

  setInterval(async () => {
    for (const track of tracks) {
      track.index = (track.index + 1) % track.stops.length;
      const target = track.stops[track.index];
      // Pequeño desplazamiento para no tapar exactamente el pin del paradero
      const lat = target.latitude + 0.0004;
      const lon = target.longitude - 0.0004;
      await track.vehicle.update({
        latitude: lat,
        longitude: lon,
        lastReportedAt: new Date(),
      });
    }
    console.log(`[${new Date().toLocaleTimeString()}] Posiciones actualizadas`);
  }, 4000);
}

startSimulation().catch((err) => {
  console.error(err);
  process.exit(1);
});