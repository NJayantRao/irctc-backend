import { Kafka } from "kafkajs";
import { ENV } from "./env.js";

export const EMAIL_OTP_TOPIC = "notification.email.otp";

const kafka = new Kafka({
  clientId: "irctc-notification-service",
  brokers: ENV.KAFKA_BROKERS,
});

export const consumer = kafka.consumer({
  groupId: ENV.KAFKA_GROUP_ID,
  allowAutoTopicCreation: true,
});
