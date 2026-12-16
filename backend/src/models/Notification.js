const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Notification = sequelize.define('Notification', {
  userId: { type: DataTypes.INTEGER, allowNull: true },
  guestId: { type: DataTypes.STRING(80), allowNull: true },
  roleTarget: { type: DataTypes.STRING(20), allowNull: false },
  type: { type: DataTypes.STRING(50), allowNull: false },
  title: { type: DataTypes.STRING(120), allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false },
  eventKey: { type: DataTypes.STRING(140), allowNull: false, unique: true },
  relatedType: { type: DataTypes.STRING(30), allowNull: true },
  relatedId: { type: DataTypes.INTEGER, allowNull: true },
  targetRoute: { type: DataTypes.STRING(120), allowNull: true },
  readAt: { type: DataTypes.DATE, allowNull: true },
  occurredAt: { type: DataTypes.DATE, allowNull: false },
});

module.exports = Notification;