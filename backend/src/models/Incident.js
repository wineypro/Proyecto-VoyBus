const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Incident = sequelize.define('Incident', {
  vehicleId: { type: DataTypes.INTEGER, allowNull: false },
  driverId: { type: DataTypes.INTEGER, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: false },
  reportedAt: { type: DataTypes.DATE, allowNull: false },
});

module.exports = Incident;