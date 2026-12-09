const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ShiftTrip = sequelize.define('ShiftTrip', {
  shiftId: { type: DataTypes.INTEGER, allowNull: false },
  lineRouteId: { type: DataTypes.INTEGER, allowNull: false },
  sequence: { type: DataTypes.INTEGER, allowNull: false },
  plannedStartAt: { type: DataTypes.DATE, allowNull: false },
  plannedEndAt: { type: DataTypes.DATE, allowNull: false },
  actualStartAt: { type: DataTypes.DATE, allowNull: true },
  actualEndAt: { type: DataTypes.DATE, allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending' },
});

module.exports = ShiftTrip;