const {
  sequelize,
  Role,
  Line,
  Stop,
  LineRoute,
  RouteStop,
  User,
  FavoriteLine,
  FavoriteStop,
  HistoryRecord,
  Vehicle,
  Shift,
  ShiftTrip,
  Setting,
} = require('../models');
const { hashPassword } = require('../utils/password');

// El seed es idempotente: se puede ejecutar varias veces sin duplicar datos.
async function seed() {
  const rolesByName = {};
  for (const name of ['pasajero', 'conductor', 'administrador']) {
    const [role] = await Role.findOrCreate({ where: { name } });
    rolesByName[name] = role;
  }

  const linesData = [
    {
      code: 'L1',
      name: 'Línea 1 · Centro - Costanera',
      color: '#D32F2F',
      status: 'active',
      origin: 'Plaza Colón',
      destination: 'Mall Costanera',
      isActive: true,
    },
    {
      code: 'L2',
      name: 'Línea 2 · Terminal - Universidad',
      color: '#1976D2',
      status: 'active',
      origin: 'Terminal Norte',
      destination: 'Campus UCN',
      isActive: true,
    },
    {
      code: 'L3',
      name: 'Línea 3 · Hospital - Plaza',
      color: '#7B1FA2',
      status: 'suspended',
      origin: 'Hospital Regional',
      destination: 'Plaza Sotomayor',
      isActive: true,
    },
  ];

  const linesByCode = {};
  for (const item of linesData) {
    const [line] = await Line.findOrCreate({ where: { code: item.code }, defaults: item });
    await line.update(item);
    linesByCode[item.code] = line;
  }

  // Catálogo inicial con 10 paraderos (validación de RED-02: al menos 10 paraderos).
  const stopsData = [
    { code: 'P01', name: 'Plaza Colón', latitude: -23.6464, longitude: -70.398 },
    { code: 'P02', name: 'Mercado Central', latitude: -23.6485, longitude: -70.3965 },
    { code: 'P03', name: 'Avenida Brasil', latitude: -23.6542, longitude: -70.4001 },
    { code: 'P04', name: 'Balneario Municipal', latitude: -23.665, longitude: -70.4045 },
    { code: 'P05', name: 'Mall Costanera', latitude: -23.6735, longitude: -70.4045 },
    { code: 'P06', name: 'Terminal Norte', latitude: -23.619, longitude: -70.3885 },
    { code: 'P07', name: 'Hospital Regional', latitude: -23.6355, longitude: -70.392 },
    { code: 'P08', name: 'Estadio Regional', latitude: -23.6695, longitude: -70.402 },
    { code: 'P09', name: 'Campus UCN', latitude: -23.6805, longitude: -70.4095 },
    { code: 'P10', name: 'Plaza Sotomayor', latitude: -23.6498, longitude: -70.395 },
  ];

  const stopsByCode = {};
  for (const item of stopsData) {
    const [stop] = await Stop.findOrCreate({ where: { code: item.code }, defaults: item });
    await stop.update(item);
    stopsByCode[item.code] = stop;
  }

  // Recorridos por sentido (Ida y Regreso) para cada línea
  const routesData = [
    {
      key: 'L1_IDA',
      lineCode: 'L1',
      direction: 'Ida · Centro → Costanera',
      operatingDays: 'Lunes a Domingo',
      schedule: '06:00 - 22:30',
      origin: 'Plaza Colón',
      destination: 'Mall Costanera',
      stops: ['P01', 'P02', 'P03', 'P04', 'P05'],
    },
    {
      key: 'L1_REG',
      lineCode: 'L1',
      direction: 'Regreso · Costanera → Centro',
      operatingDays: 'Lunes a Domingo',
      schedule: '06:30 - 23:00',
      origin: 'Mall Costanera',
      destination: 'Plaza Colón',
      stops: ['P05', 'P04', 'P03', 'P02', 'P01'],
    },
    {
      key: 'L2_IDA',
      lineCode: 'L2',
      direction: 'Ida · Terminal → Universidad',
      operatingDays: 'Lunes a Sábado',
      schedule: '06:15 - 22:00',
      origin: 'Terminal Norte',
      destination: 'Campus UCN',
      stops: ['P06', 'P07', 'P01', 'P08', 'P09'],
    },
    {
      key: 'L2_REG',
      lineCode: 'L2',
      direction: 'Regreso · Universidad → Terminal',
      operatingDays: 'Lunes a Sábado',
      schedule: '06:45 - 22:30',
      origin: 'Campus UCN',
      destination: 'Terminal Norte',
      stops: ['P09', 'P08', 'P01', 'P07', 'P06'],
    },
    {
      key: 'L3_IDA',
      lineCode: 'L3',
      direction: 'Ida · Hospital → Plaza',
      operatingDays: 'Lunes a Viernes',
      schedule: '07:00 - 21:00',
      origin: 'Hospital Regional',
      destination: 'Plaza Sotomayor',
      stops: ['P07', 'P01', 'P02', 'P10'],
    },
    {
      key: 'L3_REG',
      lineCode: 'L3',
      direction: 'Regreso · Plaza → Hospital',
      operatingDays: 'Lunes a Viernes',
      schedule: '07:30 - 21:30',
      origin: 'Plaza Sotomayor',
      destination: 'Hospital Regional',
      stops: ['P10', 'P02', 'P01', 'P07'],
    },
  ];

  const routesByKey = {};
  for (const r of routesData) {
    const line = linesByCode[r.lineCode];
    const [lineRoute] = await LineRoute.findOrCreate({
      where: { lineId: line.id, direction: r.direction },
      defaults: {
        lineId: line.id,
        direction: r.direction,
        operatingDays: r.operatingDays,
        schedule: r.schedule,
        origin: r.origin,
        destination: r.destination,
      },
    });
    routesByKey[r.key] = lineRoute;

    await RouteStop.destroy({ where: { lineRouteId: lineRoute.id } });
    for (let i = 0; i < r.stops.length; i++) {
      const stop = stopsByCode[r.stops[i]];
      await RouteStop.create({
        lineRouteId: lineRoute.id,
        stopId: stop.id,
        sequence: i + 1,
      });
    }
  }

  // Cuenta demo de pasajero verificada para probar ACC-05 y ACC-07
  const demoPasswordHash = await hashPassword('VoyBus123!');
  const [demoUser] = await User.findOrCreate({
    where: { email: 'demo@voybus.cl' },
    defaults: {
      name: 'Adriano Pasajero',
      email: 'demo@voybus.cl',
      phone: '56912345678',
      passwordHash: demoPasswordHash,
      roleId: rolesByName.pasajero.id,
      status: 'active',
      emailVerifiedAt: new Date(),
      privacyAcceptedAt: new Date(),
      alias: 'adriano26',
      photoUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
    },
  });

  await FavoriteLine.findOrCreate({
    where: { userId: demoUser.id, lineId: linesByCode.L1.id },
  });
  await FavoriteStop.findOrCreate({
    where: { userId: demoUser.id, stopId: stopsByCode.P01.id },
  });

  // Cuentas demo de administrador y conductores
  await User.findOrCreate({
    where: { email: 'admin@voybus.cl' },
    defaults: {
      name: 'Administrador VoyBus',
      email: 'admin@voybus.cl',
      phone: '56920000001',
      passwordHash: demoPasswordHash,
      roleId: rolesByName.administrador.id,
      status: 'active',
      emailVerifiedAt: new Date(),
      privacyAcceptedAt: new Date(),
      alias: 'adminvb',
    },
  });

  const [driver1] = await User.findOrCreate({
    where: { email: 'conductor1@voybus.cl' },
    defaults: {
      name: 'Carlos Conductor',
      email: 'conductor1@voybus.cl',
      phone: '56920000002',
      driverCode: 'COND-01',
      passwordHash: demoPasswordHash,
      roleId: rolesByName.conductor.id,
      status: 'active',
      emailVerifiedAt: new Date(),
      privacyAcceptedAt: new Date(),
      alias: 'conductor1',
    },
  });

  await User.findOrCreate({
    where: { email: 'conductor2@voybus.cl' },
    defaults: {
      name: 'María Conductora',
      email: 'conductor2@voybus.cl',
      phone: '56920000003',
      driverCode: 'COND-02',
      passwordHash: demoPasswordHash,
      roleId: rolesByName.conductor.id,
      status: 'active',
      emailVerifiedAt: new Date(),
      privacyAcceptedAt: new Date(),
      alias: 'conductor2',
    },
  });

  // Configuración inicial: margen de tolerancia de atrasos en minutos (ADM-03 / VEH-03)
  await Setting.findOrCreate({
    where: { key: 'delay_tolerance_minutes' },
    defaults: { value: '10' },
  });

  // Catálogo inicial con 10 vehículos (validación de Visualización de vehículos en ERS)
  const vehiclesSeed = [
    { code: 'BUS-01', plate: 'BB-CC-11', line: 'L1', route: 'L1_IDA', stop: 'P01', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: 0, dLon: 0 },
    { code: 'BUS-02', plate: 'BB-CC-12', line: 'L1', route: 'L1_IDA', stop: 'P03', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: 0.0005, dLon: -0.0004 },
    { code: 'BUS-03', plate: 'BB-CC-13', line: 'L1', route: 'L1_REG', stop: 'P04', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: -0.0004, dLon: 0.0005 },
    { code: 'BUS-04', plate: 'BB-CC-14', line: 'L1', route: 'L1_REG', stop: 'P02', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: 0.0004, dLon: 0.0004 },
    { code: 'BUS-05', plate: 'BB-CC-15', line: 'L2', route: 'L2_IDA', stop: 'P06', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: 0.0006, dLon: -0.0005 },
    { code: 'BUS-06', plate: 'BB-CC-16', line: 'L2', route: 'L2_IDA', stop: 'P07', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: -0.0005, dLon: -0.0004 },
    { code: 'BUS-07', plate: 'BB-CC-17', line: 'L2', route: 'L2_REG', stop: 'P09', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: 0.0005, dLon: 0.0005 },
    { code: 'BUS-08', plate: 'BB-CC-18', line: 'L2', route: 'L2_REG', stop: 'P08', status: 'in_service', capacity: 40, operationalStatus: 'operativo', dLat: -0.0004, dLon: 0.0004 },
    { code: 'BUS-09', plate: 'BB-CC-19', line: 'L3', route: 'L3_IDA', stop: 'P07', status: 'out_of_service', capacity: 35, operationalStatus: 'operativo', dLat: 0.0002, dLon: 0.0002 },
    { code: 'BUS-10', plate: 'BB-CC-20', line: 'L3', route: 'L3_REG', stop: 'P10', status: 'out_of_service', capacity: 35, operationalStatus: 'operativo con observaciones', dLat: -0.0002, dLon: -0.0002 },
  ];

  const vehiclesByCode = {};
  const now = new Date();
  for (const v of vehiclesSeed) {
    const anchor = stopsByCode[v.stop];
    const [vehicle] = await Vehicle.findOrCreate({
      where: { code: v.code },
      defaults: {
        code: v.code,
        plate: v.plate,
        lineId: linesByCode[v.line].id,
        lineRouteId: routesByKey[v.route].id,
        latitude: anchor.latitude + v.dLat,
        longitude: anchor.longitude + v.dLon,
        status: v.status,
        capacity: v.capacity,
        operationalStatus: v.operationalStatus,
        lastReportedAt: now,
      },
    });
    vehiclesByCode[v.code] = vehicle;
  }

  const demoVehicle = vehiclesByCode['BUS-01'];

  const shiftStart = new Date();
  shiftStart.setHours(8, 0, 0, 0);
  const shiftEnd = new Date();
  shiftEnd.setHours(16, 0, 0, 0);

  const existingShift = await Shift.findOne({
    where: { driverId: driver1.id, vehicleId: demoVehicle.id },
  });

  if (!existingShift) {
    const demoShift = await Shift.create({
      driverId: driver1.id,
      vehicleId: demoVehicle.id,
      plannedStartAt: shiftStart,
      plannedEndAt: shiftEnd,
      status: 'scheduled',
    });

    const trip1End = new Date(shiftStart.getTime() + 60 * 60 * 1000);
    const trip2End = new Date(shiftStart.getTime() + 120 * 60 * 1000);

    await ShiftTrip.create({
      shiftId: demoShift.id,
      lineRouteId: routesByKey.L1_IDA.id,
      sequence: 1,
      plannedStartAt: shiftStart,
      plannedEndAt: trip1End,
      status: 'pending',
    });

    await ShiftTrip.create({
      shiftId: demoShift.id,
      lineRouteId: routesByKey.L1_REG.id,
      sequence: 2,
      plannedStartAt: trip1End,
      plannedEndAt: trip2End,
      status: 'pending',
    });
  }

  // Historial de demostración (ACC-07) para la cuenta demo, con fechas relativas a hoy.
  // Se borra y se vuelve a crear para que el seed siga siendo idempotente.
  // Las horas se escriben en hora de Chile (UTC-3 en verano).
  const daysAgo = (days, hour, minute) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - days);
    d.setUTCHours(hour + 3, minute, 0, 0);
    return d;
  };
  const historyData = [
    { days: 1, h: 18, m: 40, line: 'L1', dir: 'Regreso · Costanera → Centro', stop: 'P02', status: 'notified', reason: 'El conductor recibió el aviso antes de llegar al paradero' },
    { days: 1, h: 8, m: 15, line: 'L1', dir: 'Ida · Centro → Costanera', stop: 'P03', status: 'notified', reason: 'El conductor recibió el aviso antes de llegar al paradero' },
    { days: 2, h: 7, m: 50, line: 'L2', dir: 'Ida · Terminal → Universidad', stop: 'P08', status: 'cancelled', reason: 'El pasajero canceló la solicitud antes de llegar' },
    { days: 3, h: 13, m: 5, line: 'L2', dir: 'Regreso · Universidad → Terminal', stop: 'P01', status: 'expired', reason: 'El viaje terminó sin que el conductor atendiera la solicitud' },
    { days: 5, h: 9, m: 30, line: 'L3', dir: 'Ida · Hospital → Plaza', stop: 'P10', status: 'notified', reason: 'El conductor recibió el aviso antes de llegar al paradero' },
    { days: 6, h: 19, m: 20, line: 'L1', dir: 'Ida · Centro → Costanera', stop: 'P04', status: 'notified', reason: 'El conductor recibió el aviso antes de llegar al paradero' },
  ];
  await HistoryRecord.destroy({ where: { userId: demoUser.id } });
  for (const h of historyData) {
    const line = linesByCode[h.line];
    const stop = stopsByCode[h.stop];
    await HistoryRecord.create({
      userId: demoUser.id,
      lineId: line.id,
      stopId: stop.id,
      lineCode: line.code,
      lineName: line.name,
      routeDirection: h.dir,
      stopName: stop.name,
      status: h.status,
      closeReason: h.reason,
      occurredAt: daysAgo(h.days, h.h, h.m),
    });
  }

  console.log('Seed completado (3 líneas, 10 paraderos, 10 vehículos)');
}

seed()
  .then(() => sequelize.close())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });