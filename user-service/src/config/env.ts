import dotenv from "dotenv";
dotenv.config();

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: process.env.PORT || 5000,
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || "http://localhost:3000",
  SERVICE_NAME: process.env.SERVICE_NAME || "user-service",
  DATABASE_URL:
    process.env.DATABASE_URL ||
    "postgresql://admin:admin@localhost:5432/irctc-db",
  REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",
};
