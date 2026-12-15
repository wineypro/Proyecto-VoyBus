const { sequelize, Line, LineRoute, RouteStop, Stop, Vehicle } = require('../models');

// Seed idempotente de 10 vehículos demo (8 en servicio en rutas activas + 2 fuera de servicio)
async function seedVehicles() {
  const routes = await LineRoute.findAll({
    include: [
      { model: Line, as: 'line' },
      {
        model: RouteStop,
        as: 'routeStops',
        include: [{ model: Stop, as: 'stop' }],
      },
    ],
    order: [['id', 'ASC']],
  });

  const activeRoutes = routes.filter((r) => r.line && r.line.status === 'active');
  const suspendedRoutes = routes.filter((r) => r.line && r.line.status !== 'active');

  if (activeRoutes.length === 0) {
    console.log('No hay recorridos activos para poblar vehículos.');
    return;
  }

  const totalVehicles = 10;
  let inServiceCount = 0;

  for (let i = 1; i <= totalVehicles; i++) {
    const isSuspendedSlot = i > 8 && suspendedRoutes.length > 0;
    const pool = isSuspendedSlot ? suspendedRoutes : activeRoutes;
    const route = pool[(i - 1) % pool.length];

    const orderedStops = [...(route.routeStops || [])]
      .sort((a, b) => a.sequence - b.sequence)
      .map((rs) => rs.stop)
      .filter(Boolean);

    if (orderedStops.length === 0) continue;

    const anchor = orderedStops[(i - 1) % orderedStops.length];
    const code = `BUS-${String(i).padStart(2, '0')}`;
    const plate = `BB-CC-${10 + i}`;
    const status = isSuspendedSlot ? 'out_of_service' : 'in_service';

    const offsetLat = ((i % 3) - 1) * 0.0004;
    const offsetLon = (((i + 1) % 3) - 1) * 0.0004;

    const [vehicle] = await Vehicle.findOrCreate({
      where: { code },
      defaults: {
        code,
        plate,
        lineId: route.lineId,
        lineRouteId: route.id,
        latitude: anchor.latitude + offsetLat,
        longitude: anchor.longitude + offsetLon,
        status,
        capacity: isSuspendedSlot ? 35 : 40,
        operationalStatus: 'operativo',
        lastReportedAt: new Date(),
      },
    });

    await vehicle.update({
      lineId: route.lineId,
      lineRouteId: route.id,
      latitude: anchor.latitude + offsetLat,
      longitude: anchor.longitude + offsetLon,
      status,
      lastReportedAt: new Date(),
    });

    if (status === 'in_service') inServiceCount += 1;
  }

  console.log(`Seed de vehículos completado (${totalVehicles} vehículos totales, ${inServiceCount} en servicio)`);
}

seedVehicles()
  .then(() => sequelize.close())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });