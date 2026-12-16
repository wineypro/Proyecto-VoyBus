// Crea un turno de demostración que está vigente AHORA (para probar fuera del horario del seed).
// Uso: npm run demo:shift            (conductor1 + BUS-01)
//      npm run demo:shift -- conductor2@voybus.cl BUS-03
// Solo para pruebas locales: cancela los turnos activos del conductor y del vehículo que se traslapen.
const { Op } = require('sequelize');
const { sequelize, User, Vehicle, Line, LineRoute, Shift, ShiftTrip } = require('../models');

async function main() {
  const email = process.argv[2] || 'conductor1@voybus.cl';
  const code = process.argv[3] || 'BUS-01';

  const driver = await User.findOne({ where: { email } });
  if (!driver) throw new Error(`No existe el conductor ${email}`);
  const vehicle = await Vehicle.findOne({ where: { code }, include: [{ model: Line, as: 'line' }] });
  if (!vehicle) throw new Error(`No existe el vehículo ${code}`);

  const routes = await LineRoute.findAll({ where: { lineId: vehicle.lineId }, order: [['id', 'ASC']] });
  if (routes.length === 0) throw new Error(`La línea ${vehicle.line?.code} no tiene recorridos`);

  const now = Date.now();
  const start = new Date(now - 15 * 60 * 1000); // empezó hace 15 minutos
  const end = new Date(now + 4 * 60 * 60 * 1000); // termina en 4 horas (puede cruzar la medianoche)

  await sequelize.transaction(async (transaction) => {
    await Shift.update(
      { status: 'cancelled', justification: 'Reemplazado por el turno de demostración' },
      {
        where: {
          status: { [Op.in]: ['scheduled', 'in_progress'] },
          [Op.or]: [{ driverId: driver.id }, { vehicleId: vehicle.id }],
          plannedStartAt: { [Op.lt]: end },
          plannedEndAt: { [Op.gt]: start },
        },
        transaction,
      },
    );

    const shift = await Shift.create(
      { driverId: driver.id, vehicleId: vehicle.id, plannedStartAt: start, plannedEndAt: end, status: 'scheduled' },
      { transaction },
    );

    // Dos viajes de 1 hora y media, alternando sentido.
    for (let i = 0; i < 2; i += 1) {
      await ShiftTrip.create(
        {
          shiftId: shift.id,
          lineRouteId: routes[i % routes.length].id,
          sequence: i + 1,
          plannedStartAt: new Date(start.getTime() + i * 90 * 60 * 1000),
          plannedEndAt: new Date(start.getTime() + (i + 1) * 90 * 60 * 1000),
          status: 'pending',
        },
        { transaction },
      );
    }
    console.log(`Turno de demostración #${shift.id} creado: ${driver.name} en ${vehicle.code} (2 viajes, vigente ahora).`);
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });