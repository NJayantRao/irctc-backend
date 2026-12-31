import dotenv from "dotenv";

dotenv.config();

const requiredEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || "development",
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  SERVICE_NAME: process.env.SERVICE_NAME || "notification-service",
  KAFKA_BROKERS: (process.env.KAFKA_BROKERS || "localhost:9092")
    .split(",")
    .map((broker) => broker.trim()),
  KAFKA_GROUP_ID: process.env.KAFKA_GROUP_ID || "irctc-notification-service",
  RESEND_API_KEY: requiredEnv("RESEND_API_KEY"),
  EMAIL_FROM: process.env.EMAIL_FROM || "IRCTC <onboarding@resend.dev>",
};
