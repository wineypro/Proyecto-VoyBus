const { DataTypes } = require('sequelize');

module.exports = {
  async up({ context: qi }) {
    // 1. Users.driverCode (índice único separado para compatibilidad con SQLite)
    await qi.addColumn('Users', 'driverCode', {
      type: DataTypes.STRING(30),
      allowNull: true,
    });
    await qi.addIndex('Users', ['driverCode'], {
      unique: true,
      name: 'users_driver_code_unique',
    });

    // 2. Vehicles.capacity y Vehicles.operationalStatus
    await qi.addColumn('Vehicles', 'capacity', {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 40,
    });
    await qi.addColumn('Vehicles', 'operationalStatus', {
      type: DataTypes.STRING(35),
      allowNull: false,
      defaultValue: 'operativo',
    });

    // 3. VehicleStatusLogs
    await qi.createTable('VehicleStatusLogs', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Vehicles', key: 'id' },
        onDelete: 'CASCADE',
      },
      status: { type: DataTypes.STRING(35), allowNull: false },
      reason: { type: DataTypes.TEXT, allowNull: true },
      changedByUserId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE',
      },
      changedAt: { type: DataTypes.DATE, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });

    // 4. Incidents
    await qi.createTable('Incidents', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Vehicles', key: 'id' },
        onDelete: 'CASCADE',
      },
      driverId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE',
      },
      description: { type: DataTypes.TEXT, allowNull: false },
      reportedAt: { type: DataTypes.DATE, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });

    // 5. Shifts
    await qi.createTable('Shifts', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      driverId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE',
      },
      vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Vehicles', key: 'id' },
        onDelete: 'CASCADE',
      },
      plannedStartAt: { type: DataTypes.DATE, allowNull: false },
      plannedEndAt: { type: DataTypes.DATE, allowNull: false },
      actualStartAt: { type: DataTypes.DATE, allowNull: true },
      actualEndAt: { type: DataTypes.DATE, allowNull: true },
      initialVehicleStatus: { type: DataTypes.STRING(35), allowNull: true },
      finalVehicleStatus: { type: DataTypes.STRING(35), allowNull: true },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'scheduled' },
      justification: { type: DataTypes.TEXT, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });

    // 6. ShiftTrips
    await qi.createTable('ShiftTrips', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      shiftId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Shifts', key: 'id' },
        onDelete: 'CASCADE',
      },
      lineRouteId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'LineRoutes', key: 'id' },
        onDelete: 'CASCADE',
      },
      sequence: { type: DataTypes.INTEGER, allowNull: false },
      plannedStartAt: { type: DataTypes.DATE, allowNull: false },
      plannedEndAt: { type: DataTypes.DATE, allowNull: false },
      actualStartAt: { type: DataTypes.DATE, allowNull: true },
      actualEndAt: { type: DataTypes.DATE, allowNull: true },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending' },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });

    // 7. Settings
    await qi.createTable('Settings', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      key: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      value: { type: DataTypes.STRING(255), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });
  },

  async down({ context: qi }) {
    await qi.dropTable('Settings');
    await qi.dropTable('ShiftTrips');
    await qi.dropTable('Shifts');
    await qi.dropTable('Incidents');
    await qi.dropTable('VehicleStatusLogs');
    await qi.removeColumn('Vehicles', 'operationalStatus');
    await qi.removeColumn('Vehicles', 'capacity');
    await qi.removeIndex('Users', 'users_driver_code_unique');
    await qi.removeColumn('Users', 'driverCode');
  },
};