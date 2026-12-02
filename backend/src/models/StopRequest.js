const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const StopRequest = sequelize.define('StopRequest', {
  boardingId: { type: DataTypes.INTEGER, allowNull: false },
  vehicleId: { type: DataTypes.INTEGER, allowNull: false },
  lineRouteId: { type: DataTypes.INTEGER, allowNull: false },
  stopId: { type: DataTypes.INTEGER, allowNull: false },
  stopSequence: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'sent' },
  closeReason: { type: DataTypes.STRING(50), allowNull: true },
  requestedAt: { type: DataTypes.DATE, allowNull: false },
  closedAt: { type: DataTypes.DATE, allowNull: true },
});

module.exports = StopRequest;