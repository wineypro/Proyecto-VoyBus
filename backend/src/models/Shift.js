const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Shift = sequelize.define('Shift', {
  driverId: { type: DataTypes.INTEGER, allowNull: false },
  vehicleId: { type: DataTypes.INTEGER, allowNull: false },
  plannedStartAt: { type: DataTypes.DATE, allowNull: false },
  plannedEndAt: { type: DataTypes.DATE, allowNull: false },
  actualStartAt: { type: DataTypes.DATE, allowNull: true },
  actualEndAt: { type: DataTypes.DATE, allowNull: true },
  initialVehicleStatus: { type: DataTypes.STRING(35), allowNull: true },
  finalVehicleStatus: { type: DataTypes.STRING(35), allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'scheduled' },
  justification: { type: DataTypes.TEXT, allowNull: true },
});

module.exports = Shift;