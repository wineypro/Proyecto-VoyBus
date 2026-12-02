const { DataTypes } = require('sequelize');

module.exports = {
  async up({ context: qi }) {
    await qi.createTable('StopRequests', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      boardingId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'PassengerBoardings', key: 'id' },
        onDelete: 'CASCADE',
      },
      vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Vehicles', key: 'id' },
        onDelete: 'CASCADE',
      },
      lineRouteId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'LineRoutes', key: 'id' },
        onDelete: 'CASCADE',
      },
      stopId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Stops', key: 'id' },
        onDelete: 'CASCADE',
      },
      stopSequence: { type: DataTypes.INTEGER, allowNull: false },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'sent' },
      closeReason: { type: DataTypes.STRING(50), allowNull: true },
      requestedAt: { type: DataTypes.DATE, allowNull: false },
      closedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });
  },

  async down({ context: qi }) {
    await qi.dropTable('StopRequests');
  },
};