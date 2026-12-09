const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Vehicle = sequelize.define('Vehicle', {
  code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
  plate: { type: DataTypes.STRING(15), allowNull: false, unique: true },
  lineId: { type: DataTypes.INTEGER, allowNull: false },
  lineRouteId: { type: DataTypes.INTEGER, allowNull: false },
  latitude: { type: DataTypes.FLOAT, allowNull: false },
  longitude: { type: DataTypes.FLOAT, allowNull: false },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'in_service' },
  capacity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 40 },
  operationalStatus: {
    type: DataTypes.STRING(35),
    allowNull: false,
    defaultValue: 'operativo',
  },
  lastReportedAt: { type: DataTypes.DATE, allowNull: false },
});

module.exports = Vehicle;