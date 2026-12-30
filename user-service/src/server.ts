import app from "./app.js";
import { ENV } from "./config/env.js";
import { connectToKafka } from "./config/kafka.js";
import logger from "./config/logger.js";
import { connectToRedis } from "./config/redis.js";
import { connectToDb } from "./db/db.js";

const startServer = async (): Promise<void> => {
  await connectToDb();
  logger.info("Connected to PostgreSQL");

  await connectToRedis();
  logger.info("Connected to Redis");

  await connectToKafka();
  logger.info("Connected to Kafka");

  app.listen(ENV.PORT, () => {
    logger.info(`${ENV.SERVICE_NAME} Server is running on port ${ENV.PORT}`);
  });
};

startServer().catch((error: unknown) => {
  const details =
    error instanceof Error ? (error.stack ?? error.message) : String(error);
  logger.error(`Server startup failed: ${details}`);
  process.exitCode = 1;
});
