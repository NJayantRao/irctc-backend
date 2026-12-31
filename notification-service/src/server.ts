import logger from "./config/logger.js";
import {
  startEmailConsumer,
  stopEmailConsumer,
} from "./services/email-consumer.service.js";

let isShuttingDown = false;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const getErrorStack = (error: unknown): string | undefined =>
  error instanceof Error ? error.stack : undefined;

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info(`Received ${signal}; stopping notification consumer`);
  try {
    await stopEmailConsumer();
    logger.info("Notification consumer stopped");
  } catch (error) {
    logger.error(
      `Failed to stop notification consumer: ${describeError(error)}`,
      { stack: getErrorStack(error) },
    );
    process.exitCode = 1;
  }
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

startEmailConsumer()
  .then(() => logger.info("Consuming OTP email notifications"))
  .catch((error: unknown) => {
    logger.error(
      `Notification consumer startup failed: ${describeError(error)}`,
      { stack: getErrorStack(error) },
    );
    process.exitCode = 1;
  });
