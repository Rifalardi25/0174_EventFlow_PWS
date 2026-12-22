"use strict";

const fs = require("fs");
const path = require("path");
const Sequelize = require("sequelize");
const pg = require("pg");
const process = require("process");

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || "development";
const config = require(path.join(__dirname, "..", "config", "config.js"))[env];
const db = {};

let sequelize;

if (config.use_env_variable) {
  const connectionUrl = process.env[config.use_env_variable];

  if (!connectionUrl) {
    throw new Error(
      `Environment variable ${config.use_env_variable} belum diatur.`
    );
  }

  const url = new URL(connectionUrl);
  url.searchParams.delete("sslmode");

  sequelize = new Sequelize(url.toString(), {
    ...config,
    dialect: "postgres",
    dialectModule: pg,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    },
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

fs.readdirSync(__dirname)
  .filter((file) => {
    return (
      file.indexOf(".") !== 0 &&
      file !== basename &&
      file.slice(-3) === ".js" &&
      file.indexOf(".test.js") === -1
    );
  })
  .forEach((file) => {
    const model = require(path.join(__dirname, file))(
      sequelize,
      Sequelize.DataTypes
    );
    db[model.name] = model;
  });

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
