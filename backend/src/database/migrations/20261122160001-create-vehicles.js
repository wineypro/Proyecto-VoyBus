const { DataTypes } = require('sequelize');

module.exports = {
  async up({ context: qi }) {
    await qi.createTable('Vehicles', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      plate: { type: DataTypes.STRING(15), allowNull: false, unique: true },
      lineId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Lines', key: 'id' },
        onDelete: 'CASCADE',
      },
      lineRouteId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'LineRoutes', key: 'id' },
        onDelete: 'CASCADE',
      },
      latitude: { type: DataTypes.FLOAT, allowNull: false },
      longitude: { type: DataTypes.FLOAT, allowNull: false },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'in_service' },
      lastReportedAt: { type: DataTypes.DATE, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });
  },

  async down({ context: qi }) {
    await qi.dropTable('Vehicles');
  },
};