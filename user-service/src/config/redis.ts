import { Redis } from "ioredis";
import { ENV } from "./env.js";

const redis = new Redis(ENV.REDIS_URL, {
  lazyConnect: true,
  retryStrategy: () => null,
});

export const connectToRedis = async (): Promise<void> => {
  await redis.connect();
  await redis.ping();
};

export default redis;
