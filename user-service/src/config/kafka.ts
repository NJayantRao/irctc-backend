import { Kafka } from "kafkajs";
import { ENV } from "./env.js";

const kafka = new Kafka({
  clientId: "irctc-user-service",
  brokers: ENV.KAFKA_BROKERS,
});

const producer = kafka.producer({
  allowAutoTopicCreation: true,
  transactionTimeout: 30000,
  idempotent: true,
  retry: {
    maxRetryTime: 5,
  },
});

const EMAIL_OTP_TOPIC = "notification.email.otp";

export interface EmailNotification {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export const connectToKafka = async (): Promise<void> => {
  await producer.connect();
};

export const disconnectFromKafka = async (): Promise<void> => {
  await producer.disconnect();
};

// The user service queues rendered OTP emails; a separate consumer handles delivery.
export const publishOtpEmail = async (
  email: EmailNotification
): Promise<void> => {
  await producer.send({
    topic: EMAIL_OTP_TOPIC,
    messages: [{ value: JSON.stringify(email) }],
  });
};
