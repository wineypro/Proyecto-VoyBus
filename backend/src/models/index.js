// Punto único de importación de modelos. Las asociaciones (hasMany, belongsTo...) van aquí.
// Archivo compartido: avisar antes de editarlo y subirlo rápido a dev.
const sequelize = require('../config/database');
const Role = require('./Role');
const Line = require('./Line');
const Stop = require('./Stop');
const LineRoute = require('./LineRoute');
const RouteStop = require('./RouteStop');
const User = require('./User');
const Session = require('./Session');
const FavoriteLine = require('./FavoriteLine');
const FavoriteStop = require('./FavoriteStop');
const HistoryRecord = require('./HistoryRecord');
const OneTimeCode = require('./OneTimeCode');
const Vehicle = require('./Vehicle');
const PassengerBoarding = require('./PassengerBoarding');
const StopRequest = require('./StopRequest');
const VehicleStatusLog = require('./VehicleStatusLog');
const Incident = require('./Incident');
const Shift = require('./Shift');
const ShiftTrip = require('./ShiftTrip');
const Setting = require('./Setting');
const Notification = require('./Notification');

Line.hasMany(LineRoute, { foreignKey: 'lineId', as: 'routes' });
LineRoute.belongsTo(Line, { foreignKey: 'lineId', as: 'line' });

LineRoute.hasMany(RouteStop, { foreignKey: 'lineRouteId', as: 'routeStops' });
RouteStop.belongsTo(LineRoute, { foreignKey: 'lineRouteId', as: 'lineRoute' });

Stop.hasMany(RouteStop, { foreignKey: 'stopId', as: 'routeStops' });
RouteStop.belongsTo(Stop, { foreignKey: 'stopId', as: 'stop' });

Role.hasMany(User, { foreignKey: 'roleId', as: 'users' });
User.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

User.hasMany(Session, { foreignKey: 'userId', as: 'sessions' });
Session.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(FavoriteLine, { foreignKey: 'userId', as: 'favoriteLines' });
FavoriteLine.belongsTo(User, { foreignKey: 'userId', as: 'user' });
FavoriteLine.belongsTo(Line, { foreignKey: 'lineId', as: 'line' });

User.hasMany(FavoriteStop, { foreignKey: 'userId', as: 'favoriteStops' });
FavoriteStop.belongsTo(User, { foreignKey: 'userId', as: 'user' });
FavoriteStop.belongsTo(Stop, { foreignKey: 'stopId', as: 'stop' });

User.hasMany(HistoryRecord, { foreignKey: 'userId', as: 'historyRecords' });
HistoryRecord.belongsTo(User, { foreignKey: 'userId', as: 'user' });
HistoryRecord.belongsTo(Line, { foreignKey: 'lineId', as: 'line' });
HistoryRecord.belongsTo(Stop, { foreignKey: 'stopId', as: 'stop' });

User.hasMany(OneTimeCode, { foreignKey: 'userId', as: 'codes' });
OneTimeCode.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Line.hasMany(Vehicle, { foreignKey: 'lineId', as: 'vehicles' });
Vehicle.belongsTo(Line, { foreignKey: 'lineId', as: 'line' });

LineRoute.hasMany(Vehicle, { foreignKey: 'lineRouteId', as: 'vehicles' });
Vehicle.belongsTo(LineRoute, { foreignKey: 'lineRouteId', as: 'lineRoute' });

Vehicle.hasMany(PassengerBoarding, { foreignKey: 'vehicleId', as: 'boardings' });
PassengerBoarding.belongsTo(Vehicle, { foreignKey: 'vehicleId', as: 'vehicle' });
PassengerBoarding.belongsTo(Line, { foreignKey: 'lineId', as: 'line' });
PassengerBoarding.belongsTo(LineRoute, { foreignKey: 'lineRouteId', as: 'lineRoute' });
PassengerBoarding.belongsTo(User, { foreignKey: 'userId', as: 'user' });

PassengerBoarding.hasMany(StopRequest, { foreignKey: 'boardingId', as: 'stopRequests' });
StopRequest.belongsTo(PassengerBoarding, { foreignKey: 'boardingId', as: 'boarding' });
StopRequest.belongsTo(Vehicle, { foreignKey: 'vehicleId', as: 'vehicle' });
StopRequest.belongsTo(LineRoute, { foreignKey: 'lineRouteId', as: 'lineRoute' });
StopRequest.belongsTo(Stop, { foreignKey: 'stopId', as: 'stop' });

Vehicle.hasMany(VehicleStatusLog, { foreignKey: 'vehicleId', as: 'statusLogs' });
VehicleStatusLog.belongsTo(Vehicle, { foreignKey: 'vehicleId', as: 'vehicle' });
VehicleStatusLog.belongsTo(User, { foreignKey: 'changedByUserId', as: 'changedBy' });

Vehicle.hasMany(Incident, { foreignKey: 'vehicleId', as: 'incidents' });
Incident.belongsTo(Vehicle, { foreignKey: 'vehicleId', as: 'vehicle' });
Incident.belongsTo(User, { foreignKey: 'driverId', as: 'driver' });

User.hasMany(Shift, { foreignKey: 'driverId', as: 'shifts' });
Shift.belongsTo(User, { foreignKey: 'driverId', as: 'driver' });
Vehicle.hasMany(Shift, { foreignKey: 'vehicleId', as: 'shifts' });
Shift.belongsTo(Vehicle, { foreignKey: 'vehicleId', as: 'vehicle' });

Shift.hasMany(ShiftTrip, { foreignKey: 'shiftId', as: 'trips' });
ShiftTrip.belongsTo(Shift, { foreignKey: 'shiftId', as: 'shift' });
ShiftTrip.belongsTo(LineRoute, { foreignKey: 'lineRouteId', as: 'lineRoute' });

User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

module.exports = {
  sequelize,
  Role,
  Line,
  Stop,
  LineRoute,
  RouteStop,
  User,
  Session,
  FavoriteLine,
  FavoriteStop,
  HistoryRecord,
  OneTimeCode,
  Vehicle,
  PassengerBoarding,
  StopRequest,
  VehicleStatusLog,
  Incident,
  Shift,
  ShiftTrip,
  Setting,
  Notification,
};