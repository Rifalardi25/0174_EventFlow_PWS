"use strict";

const Sequelize = require("sequelize");
const pg = require("pg");
const allConfigs = require("../config/config");

const env = process.env.NODE_ENV || "development";
const config = allConfigs[env] || allConfigs.development;
const db = {};

function resolveConnectionUrl(cfg) {
  const candidates = [
    cfg.use_env_variable,
    ...(Array.isArray(cfg.fallback_env_variables)
      ? cfg.fallback_env_variables
      : []),
  ].filter(Boolean);

  for (const key of candidates) {
    const value = process.env[key];
    if (value && String(value).trim() !== "") {
      return String(value).trim();
    }
  }

  throw new Error(
    `Environment variable koneksi database (${candidates.join(" atau ")}) belum diatur.`
  );
}

let sequelize;

if (config.use_env_variable) {
  const connectionUrl = resolveConnectionUrl(config);
  const url = new URL(connectionUrl);
  url.searchParams.delete("sslmode");

  const {
    use_env_variable: _primaryEnv,
    fallback_env_variables: _fallbackEnvs,
    ...sequelizeOptions
  } = config;

  sequelize = new Sequelize(url.toString(), {
    ...sequelizeOptions,
    dialect: "postgres",
    dialectModule: pg,
  });
} else {
  sequelize = new Sequelize(
    config.database,
    config.username,
    config.password,
    {
      ...config,
      dialectModule: pg,
    }
  );
}

const modelDefiners = [
  require("./announcement.js"),
  require("./category.js"),
  require("./event.js"),
  require("./registration.js"),
  require("./user.js"),
];

for (const defineModel of modelDefiners) {
  const model = defineModel(sequelize, Sequelize.DataTypes);
  db[model.name] = model;
}

Object.keys(db).forEach((modelName) => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

const { User, Category, Event, Registration, Announcement } = db;

// 1. Category <-> Event (1:M)
Category.hasMany(Event, {
  foreignKey: "category_id",
  as: "events",
  onDelete: "RESTRICT",
  onUpdate: "CASCADE",
});
Event.belongsTo(Category, {
  foreignKey: "category_id",
  as: "category",
});

// 2. User (Organizer) <-> Event (1:M)
User.hasMany(Event, {
  foreignKey: "organizer_id",
  as: "organized_events",
  onDelete: "RESTRICT",
  onUpdate: "CASCADE",
});
Event.belongsTo(User, {
  foreignKey: "organizer_id",
  as: "organizer",
});

// 3. User (Participant) <-> Registration (1:M)
User.hasMany(Registration, {
  foreignKey: "user_id",
  as: "registrations",
  onDelete: "RESTRICT",
  onUpdate: "CASCADE",
});
Registration.belongsTo(User, {
  foreignKey: "user_id",
  as: "participant",
});

// 4. Event <-> Registration (1:M)
Event.hasMany(Registration, {
  foreignKey: "event_id",
  as: "registrations",
  onDelete: "RESTRICT",
  onUpdate: "CASCADE",
});
Registration.belongsTo(Event, {
  foreignKey: "event_id",
  as: "event",
});

// 5. Event <-> Announcement (1:M)
Event.hasMany(Announcement, {
  foreignKey: "event_id",
  as: "announcements",
  onDelete: "RESTRICT",
  onUpdate: "CASCADE",
});
Announcement.belongsTo(Event, {
  foreignKey: "event_id",
  as: "event",
});

// 6. User (Organizer) <-> Announcement (1:M)
User.hasMany(Announcement, {
  foreignKey: "created_by",
  as: "announcements",
  onDelete: "RESTRICT",
  onUpdate: "CASCADE",
});
Announcement.belongsTo(User, {
  foreignKey: "created_by",
  as: "author",
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;
