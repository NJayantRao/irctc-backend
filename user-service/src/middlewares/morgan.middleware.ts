import morgan from "morgan";
import type { RequestHandler } from "express";
import logger from "../config/logger.js";

type MorganRequest = unknown;
type MorganResponse = {
  locals: { responseMessage?: string };
};

type MorganTokens = {
  method: (req: MorganRequest, res: MorganResponse) => string | undefined;
  url: (req: MorganRequest, res: MorganResponse) => string | undefined;
  status: (req: MorganRequest, res: MorganResponse) => string | undefined;
  "response-time": (
    req: MorganRequest,
    res: MorganResponse,
  ) => string | undefined;
};

type MorganMiddlewareFactory = (
  format: (
    tokens: MorganTokens,
    req: MorganRequest,
    res: MorganResponse,
  ) => string,
  options: { stream: { write: (message: string) => void } },
) => RequestHandler;

const typedMorgan = morgan as unknown as MorganMiddlewareFactory;

const requestLogger = typedMorgan(
  (tokens, req, res) => {
    return JSON.stringify({
      method: tokens.method(req, res),
      route: tokens.url(req, res),
      statusCode: tokens.status(req, res),
      responseMessage: res.locals.responseMessage,
      responseTime: `${tokens["response-time"](req, res)} ms`,
    });
  },
  {
    stream: {
      write: (message) => {
        const {
          method,
          route,
          statusCode,
          responseMessage,
          responseTime,
        } = JSON.parse(message);

        logger.info(responseMessage || "Request completed", {
          method,
          route,
          statusCode,
          responseMessage,
          responseTime,
        });
      },
    },
  },
);

const morganMiddleware: RequestHandler = (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      res.locals.responseMessage = body.message;
    }

    return originalJson(body);
  }) as typeof res.json;

  requestLogger(req, res, next);
};

export default morganMiddleware;
