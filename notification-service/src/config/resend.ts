import { Resend } from "resend";
import { ENV } from "./env.js";

export interface EmailNotification {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const resend = new Resend(ENV.RESEND_API_KEY);

export const sendEmail = async ({
  to,
  subject,
  html,
  text,
}: EmailNotification): Promise<void> => {
  const { error } = await resend.emails.send({
    from: ENV.EMAIL_FROM,
    to: [to],
    subject,
    html,
    text,
  });

  if (error) {
    throw new Error(`Email delivery failed: ${error.message}`);
  }
};
