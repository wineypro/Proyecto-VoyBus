const { DataTypes } = require('sequelize');

module.exports = {
  async up({ context: qi }) {
    await qi.createTable('Notifications', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE',
      },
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
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    });

    await qi.addIndex('Notifications', ['userId', 'occurredAt']);
    await qi.addIndex('Notifications', ['guestId', 'occurredAt']);
  },

  async down({ context: qi }) {
    await qi.dropTable('Notifications');
  },
};