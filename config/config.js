require("dotenv").config();

function parseBooleanEnv(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  if (normalized === "true" || normalized === "1") {
    return true;
  }
  if (normalized === "false" || normalized === "0") {
    return false;
  }
  return fallback;
}

function parsePositiveInt(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return fallback;
  }

  const parsed = Number.parseInt(String(value).trim(), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

const useDevSsl = parseBooleanEnv(process.env.DB_SSL, false);
const useProdSsl = parseBooleanEnv(process.env.DB_SSL, true);

const development = {
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_DATABASE,
  host: process.env.DB_HOST || "127.0.0.1",
  port: parsePositiveInt(process.env.DB_PORT, 5432),
  dialect: process.env.DB_DIALECT || "postgres",
  logging: false,
  ...(useDevSsl
    ? {
        dialectOptions: {
          ssl: {
            require: true,
            rejectUnauthorized: false,
          },
        },
      }
    : {}),
};

const test = {
  ...development,
};

const production = {
  use_env_variable: "POSTGRES_URL",
  fallback_env_variables: ["DATABASE_URL"],
  dialect: "postgres",
  logging: false,
  dialectOptions: useProdSsl
    ? {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      }
    : {},
  pool: {
    max: parsePositiveInt(process.env.DB_POOL_MAX, 2),
    min: 0,
    acquire: 30000,
    idle: 5000,
    evict: 5000,
  },
};

module.exports = {
  development,
  test,
  production,
};
