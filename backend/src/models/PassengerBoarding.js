const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PassengerBoarding = sequelize.define('PassengerBoarding', {
  vehicleId: { type: DataTypes.INTEGER, allowNull: false },
  lineId: { type: DataTypes.INTEGER, allowNull: false },
  lineRouteId: { type: DataTypes.INTEGER, allowNull: false },
  userId: { type: DataTypes.INTEGER, allowNull: true },
  guestId: { type: DataTypes.STRING(80), allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'active' },
  linkedAt: { type: DataTypes.DATE, allowNull: false },
  unlinkedAt: { type: DataTypes.DATE, allowNull: true },
});

module.exports = PassengerBoarding;