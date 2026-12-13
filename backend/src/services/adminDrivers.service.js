// ADM-02: gestión de conductores por parte del administrador.
const { Op } = require('sequelize');
const { User, Role, Shift, ShiftTrip, Session } = require('../models');
const AppError = require('../utils/AppError');
const { hashPassword } = require('../utils/password');

function serialize(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    driverCode: user.driverCode,
    isActive: user.status === 'active',
    updatedAt: user.updatedAt,
  };
}

async function getDriverRole() {
  const role = await Role.findOne({ where: { name: 'conductor' } });
  if (!role) throw new AppError(500, 'ROLE_NOT_FOUND', 'No existe el rol conductor');
  return role;
}

async function findDriverOrFail(id) {
  const role = await getDriverRole();
  const user = await User.findOne({ where: { id, roleId: role.id } });
  if (!user) throw new AppError(404, 'DRIVER_NOT_FOUND', 'El conductor no existe');
  return user;
}

// Verifica que correo, teléfono y código no estén en uso por otro usuario.
async function assertUnique(data, excludeId = null) {
  const checks = [
    ['email', data.email, 'Ya existe un usuario con el correo'],
    ['phone', data.phone, 'Ya existe un usuario con el teléfono'],
    ['driverCode', data.driverCode, 'Ya existe un conductor con el código'],
  ];
  for (const [field, value, message] of checks) {
    if (value === undefined || value === null) continue;
    const where = { [field]: value };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    if (await User.findOne({ where })) {
      throw new AppError(409, 'DUPLICATE_VALUE', `${message} ${value}`, { field });
    }
  }
}

async function listDrivers() {
  const role = await getDriverRole();
  const users = await User.findAll({ where: { roleId: role.id }, order: [['driverCode', 'ASC']] });
  return users.map(serialize);
}

async function createDriver({ name, email, phone, driverCode, password }) {
  await assertUnique({ email, phone, driverCode });
  const role = await getDriverRole();
  const now = new Date();
  const user = await User.create({
    name,
    email,
    phone: phone ?? null,
    driverCode,
    passwordHash: await hashPassword(password),
    roleId: role.id,
    status: 'active',
    emailVerifiedAt: now,
    privacyAcceptedAt: now,
  });
  return serialize(user);
}

async function updateDriver(id, data) {
  const user = await findDriverOrFail(id);
  await assertUnique(data, user.id);
  await user.update(data);
  return serialize(user);
}

// Un conductor con un viaje en curso no se puede desactivar: se cortaría el servicio.
// El turno puede seguir "scheduled" mientras su viaje va "in_progress", por eso se revisan ambos.
async function setDriverStatus(id, { isActive }) {
  const user = await findDriverOrFail(id);
  if (!isActive && user.status === 'active') {
    const shiftsInProgress = await Shift.count({ where: { driverId: user.id, status: 'in_progress' } });
    const tripsInProgress = await ShiftTrip.count({
      where: { status: 'in_progress' },
      include: [{ model: Shift, as: 'shift', required: true, where: { driverId: user.id } }],
    });
    if (shiftsInProgress + tripsInProgress > 0) {
      throw new AppError(
        409,
        'DRIVER_HAS_SHIFT_IN_PROGRESS',
        'No se puede desactivar a un conductor con un viaje en curso',
      );
    }
  }
  await user.update({ status: isActive ? 'active' : 'disabled' });
  if (!isActive) {
    // Cierra sus sesiones abiertas para que no siga usando la app.
    await Session.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null } });
  }
  return serialize(user);
}

module.exports = { listDrivers, createDriver, updateDriver, setDriverStatus };