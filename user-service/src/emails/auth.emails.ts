import { mailGenerator } from "../config/mailgen.js";

export interface SignupOtpEmailData {
  firstName: string;
  otp: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const buildSignupOtpEmail = ({
  firstName,
  otp,
}: SignupOtpEmailData): RenderedEmail => {
  const email = {
    body: {
      name: firstName,
      intro:
        "Welcome to IRCTC! You're almost ready to start booking your journeys. Please verify your email address to complete registration.",
      action: {
        instructions:
          "Use the following 6-digit one-time password (OTP) to verify your account:",
        button: {
          color: "#004A8F",
          text: otp,
          link: "https://www.irctc.co.in/",
        },
      },
      table: {
        data: [
          { "Expires in": "5 minutes" },
          {
            Security:
              "Do not share this OTP with anyone, including IRCTC support.",
          },
        ],
      },
      outro:
        "If you did not create an IRCTC account, you can safely ignore this email.",
      signature: "Regards",
    },
  };

  return {
    subject: "Verify your IRCTC Account",
    html: mailGenerator.generate(email),
    text: mailGenerator.generatePlaintext(email),
  };
};

export interface ForgotPasswordEmailData {
  firstName: string;
  otp: string;
}

export const buildForgotPasswordEmail = ({
  firstName,
  otp,
}: ForgotPasswordEmailData): RenderedEmail => {
  const email = {
    body: {
      name: firstName,
      intro:
        "We received a request to reset the password for your IRCTC account.",
      action: {
        instructions:
          "Use the following 6-digit one-time password (OTP) to reset your password:",
        button: {
          color: "#004A8F",
          text: otp,
          link: "https://www.irctc.co.in/",
        },
      },
      table: {
        data: [
          { "Expires in": "10 minutes" },
          {
            Security:
              "Do not share this OTP with anyone, including IRCTC support.",
          },
        ],
      },
      outro:
        "If you did not request a password reset, you can safely ignore this email. Your password will not change.",
      signature: "Regards",
    },
  };

  return {
    subject: "Reset your IRCTC password",
    html: mailGenerator.generate(email),
    text: mailGenerator.generatePlaintext(email),
  };
};
