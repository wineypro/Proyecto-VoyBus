const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const VehicleStatusLog = sequelize.define('VehicleStatusLog', {
  vehicleId: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.STRING(35), allowNull: false },
  reason: { type: DataTypes.TEXT, allowNull: true },
  changedByUserId: { type: DataTypes.INTEGER, allowNull: false },
  changedAt: { type: DataTypes.DATE, allowNull: false },
});

module.exports = VehicleStatusLog;