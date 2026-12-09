const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Setting = sequelize.define('Setting', {
  key: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  value: { type: DataTypes.STRING(255), allowNull: false },
});

module.exports = Setting;