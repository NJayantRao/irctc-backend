import { Resend } from "resend";
import { ENV } from "./env.js";
import logger from "./logger.js";
import { ServiceUnavailableError } from "../utils/api-error.js";

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export const resend = new Resend(ENV.RESEND_API_KEY);

export const sendEmail = async ({
  to,
  subject,
  html,
  text,
}: EmailPayload): Promise<void> => {
  if (!ENV.RESEND_API_KEY) {
    logger.error("Email delivery failed: RESEND_API_KEY is not configured");
    throw new ServiceUnavailableError(
      "Unable to send verification email right now. Please try again later.",
      "EMAIL_DELIVERY_UNAVAILABLE",
    );
  }

  const { error } = await resend.emails.send({
    from: ENV.EMAIL_FROM,
    to: [to],
    subject,
    html,
    text,
  });

  if (error) {
    logger.error(`Email delivery failed: ${error.message}`);
    throw new ServiceUnavailableError(
      "Unable to send verification email right now. Please try again later.",
      "EMAIL_DELIVERY_FAILED",
    );
  }
};
