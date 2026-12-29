import type { RequestHandler } from "express";
import redis from "../config/redis.js";
import AsyncHandler from "../utils/async-handler.js";
import { TooManyRequestsError } from "../utils/api-error.js";
import {
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_SECONDS,
  rateLimitKey,
} from "../utils/redis-keys.js";

const rateLimiter: RequestHandler = AsyncHandler(async (req, _res, next) => {
  const key = rateLimitKey(req.ip ?? "unknown");
  const requests = await redis.incr(key);

  if (requests === 1) {
    await redis.expire(key, RATE_LIMIT_WINDOW_SECONDS);
  }

  if (requests > RATE_LIMIT_MAX_REQUESTS) {
    next(
      new TooManyRequestsError(
        "Too many requests. Please try again later.",
        "RATE_LIMIT_EXCEEDED",
      ),
    );
    return;
  }

  next();
});

export { rateLimiter };
export default rateLimiter;
