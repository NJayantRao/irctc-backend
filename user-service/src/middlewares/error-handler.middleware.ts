import type { ErrorRequestHandler } from "express";
import ApiError from "../utils/api-error.js";
import logger from "../config/logger.js";

const errorMiddleware: ErrorRequestHandler = (err, req, res, _next) => {
  const statusCode = err instanceof ApiError ? err.statusCode : 500;

  const message =
    err instanceof ApiError ? err.message : "Internal Server Error";

  logger.error("Request failed", {
    method: req.method,
    route: req.path,
    statusCode,
    error: err.message,
    stack: err instanceof Error ? err.stack : undefined,
  });

  res.status(statusCode).json({
    success: false,
    message,
  });
};

export default errorMiddleware;
