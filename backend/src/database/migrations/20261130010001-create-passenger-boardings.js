const { DataTypes } = require('sequelize');

module.exports = {
  async up({ context: qi }) {
    await qi.createTable('PassengerBoardings', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Vehicles', key: 'id' },
        onDelete: 'CASCADE',
      },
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
      userId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: 'Users', key: 'id' },
        onDelete: 'SET NULL',
      },
      guestId: { type: DataTypes.STRING(80), allowNull: true },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'active' },
      linkedAt: { type: DataTypes.DATE, allowNull: false },
      unlinkedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });
  },

  async down({ context: qi }) {
    await qi.dropTable('PassengerBoardings');
  },
};