const { sequelize, Line, LineRoute, RouteStop, Stop, Vehicle } = require('../models');

// Seed idempotente de vehículos demo en circulación para probar RED-03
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

  let counter = 1;
  for (const route of routes) {
    if (!route.line || route.line.status !== 'active') continue;

    const orderedStops = [...(route.routeStops || [])]
      .sort((a, b) => a.sequence - b.sequence)
      .map((rs) => rs.stop)
      .filter(Boolean);

    if (orderedStops.length === 0) continue;

    // Ubica un bus cerca del segundo paradero (o el primero) de cada sentido activo
    const anchor = orderedStops[Math.min(1, orderedStops.length - 1)];
    const code = `BUS-${String(counter).padStart(2, '0')}`;
    const plate = `VB-${String(1000 + counter)}`;

    const [vehicle] = await Vehicle.findOrCreate({
      where: { code },
      defaults: {
        code,
        plate,
        lineId: route.lineId,
        lineRouteId: route.id,
        latitude: anchor.latitude + 0.0008,
        longitude: anchor.longitude - 0.0006,
        status: 'in_service',
        lastReportedAt: new Date(),
      },
    });

    await vehicle.update({
      lineId: route.lineId,
      lineRouteId: route.id,
      latitude: anchor.latitude + 0.0008,
      longitude: anchor.longitude - 0.0006,
      status: 'in_service',
      lastReportedAt: new Date(),
    });

    counter += 1;
  }

  console.log(`Seed de vehículos completado (${counter - 1} buses en servicio)`);
}

seedVehicles()
  .then(() => sequelize.close())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });