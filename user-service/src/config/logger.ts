import { createLogger, format, transports } from "winston";
import { ENV } from "./env.js";

const { combine, timestamp, printf, colorize, errors } = format;

const logFormat = printf((info) => {
  const {
    timestamp,
    level,
    message,
    service = ENV.SERVICE_NAME || "user-service",
    method,
    route,
    statusCode,
    responseTime,
    stack,
  } = info;

  const httpMetadata =
    method && route && statusCode && responseTime
      ? ` [${method}] [${route}] [${statusCode}] [${responseTime}]`
      : "";

  const stackTrace = typeof stack === "string" ? `\n${stack}` : "";

  return `[${timestamp}] [${service}]${httpMetadata} ${level}: ${message}${stackTrace}`;
});

const logger = createLogger({
  level: "info",
  format: combine(
    errors({ stack: true }),
    timestamp({ format: "YYYY-MM-DD HH:mm:ss.SSS" }),
    logFormat
  ),
  defaultMeta: {
    service: process.env.SERVICE_NAME || "irctc-backend",
  },
  transports: [
    new transports.Console({
      format: combine(colorize(), logFormat),
    }),
  ],
});

export default logger;
