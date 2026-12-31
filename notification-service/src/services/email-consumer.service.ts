import type { EachMessagePayload } from "kafkajs";
import { consumer, EMAIL_OTP_TOPIC } from "../config/kafka.js";
import logger from "../config/logger.js";
import { sendEmail, type EmailNotification } from "../config/resend.js";

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isEmailNotification = (value: unknown): value is EmailNotification => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const email = value as Record<string, unknown>;
  return (
    isNonEmptyString(email.to) &&
    isNonEmptyString(email.subject) &&
    isNonEmptyString(email.html) &&
    isNonEmptyString(email.text)
  );
};

const parseEmailNotification = (value: Buffer | null): EmailNotification => {
  if (!value) {
    throw new Error("Email notification message is empty");
  }

  let payload: unknown;
  try {
    payload = JSON.parse(value.toString("utf8"));
  } catch {
    throw new Error("Email notification message is not valid JSON");
  }

  if (!isEmailNotification(payload)) {
    throw new Error("Email notification message has an invalid shape");
  }

  return payload;
};

const commitMessage = async ({
  topic,
  partition,
  message,
}: EachMessagePayload): Promise<void> => {
  await consumer.commitOffsets([
    {
      topic,
      partition,
      offset: (BigInt(message.offset) + 1n).toString(),
    },
  ]);
};

const processEmailMessage = async (
  payload: EachMessagePayload,
): Promise<void> => {
  let email: EmailNotification;
  try {
    email = parseEmailNotification(payload.message.value);
  } catch (error) {
    const details =
      error instanceof Error ? error.message : "Unknown validation error";
    logger.error(
      `Skipping invalid Kafka message ${payload.topic}:${payload.partition}@${payload.message.offset}: ${details}`,
    );
    await commitMessage(payload);
    return;
  }

  try {
    await sendEmail(email);
  } catch (error) {
    const details =
      error instanceof Error ? error.message : "Unknown email delivery error";
    logger.error(
      `Email delivery failed for Kafka message ${payload.topic}:${payload.partition}@${payload.message.offset}: ${details}`,
    );
    throw error;
  }

  await commitMessage(payload);
  logger.info(
    `Delivered email for Kafka message ${payload.topic}:${payload.partition}@${payload.message.offset}`,
  );
};

export const startEmailConsumer = async (): Promise<void> => {
  await consumer.connect();
  await consumer.subscribe({
    topic: EMAIL_OTP_TOPIC,
    fromBeginning: true,
  });
  await consumer.run({
    autoCommit: false,
    eachMessage: processEmailMessage,
  });
};

export const stopEmailConsumer = async (): Promise<void> => {
  await consumer.stop();
  await consumer.disconnect();
};
