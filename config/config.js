require("dotenv").config();

const development = {
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_DATABASE,
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT) || 5432,
  dialect: process.env.DB_DIALECT || "postgres",
  logging: false,
};

const production = {
  use_env_variable: "POSTGRES_URL",
  dialect: "postgres",
  logging: false,
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false,
    },
  },
  pool: {
    max: 2,
    min: 0,
    idle: 10000,
  },
};

module.exports = {
  development,
  production,
};
