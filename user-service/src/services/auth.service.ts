import { randomInt } from "node:crypto";
import { hashPassword } from "../config/bcrypt.js";
import logger from "../config/logger.js";
import redis from "../config/redis.js";
import { sendEmail } from "../config/resend.js";
import { buildSignupOtpEmail } from "../emails/auth.emails.js";
import {
  createUser,
  deleteUserById,
  findUserByEmail,
} from "../repository/auth.repository.js";
import ApiError, {
  ConflictError,
  ServiceUnavailableError,
  TooManyRequestsError,
} from "../utils/api-error.js";
import { normalizeEmail } from "../utils/email.js";
import {
  OTP_HOURLY_LIMIT_TTL_SECONDS,
  OTP_MAX_REQUESTS_PER_HOUR,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  otpCooldownKey,
  otpHourlyLimitKey,
  otpKey,
} from "../utils/redis-keys.js";
import {
  parseSendOtpInput,
  parseSignupInput,
  type SignupInput,
} from "../validators/auth.validator.js";

export interface SignupResult {
  email: string;
  isVerified: boolean;
}

export interface SendOtpResult {
  sent: boolean;
}

const generateOtp = (): string =>
  randomInt(0, 1_000_000).toString().padStart(6, "0");

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : "Unknown error";

const withRedisFailureHandling = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    logger.error(`Redis operation failed: ${describeError(error)}`);
    throw new ServiceUnavailableError(
      "Verification service is temporarily unavailable. Please try again later.",
      "REDIS_UNAVAILABLE",
    );
  }
};

/**
 * Atomic fixed-window quota: the first INCR creates the counter and EXPIRE NX
 * starts the 1-hour window. Subsequent requests increment the same counter
 * without ever resetting or extending its TTL.
 */
const consumeOtpRequestQuota = async (email: string): Promise<void> => {
  const key = otpHourlyLimitKey(email);

  await withRedisFailureHandling(async () => {
    const requests = await redis.incr(key);
    await redis.expire(key, OTP_HOURLY_LIMIT_TTL_SECONDS, "NX");

    if (requests > OTP_MAX_REQUESTS_PER_HOUR) {
      throw new TooManyRequestsError(
        "Too many OTP requests. Please try again later.",
        "OTP_LIMIT_EXCEEDED",
      );
    }
  });
};

const releaseOtpCooldown = async (email: string): Promise<void> => {
  await withRedisFailureHandling(async () => {
    await redis.del(otpCooldownKey(email));
  });
};

/**
 * Generates a 6-digit OTP, hashes it with the existing bcrypt utility before
 * storing it in Redis (5-minute TTL), and delivers the plaintext OTP only to
 * the email service.
 */
const dispatchOtp = async (email: string, firstName: string): Promise<void> => {
  const otp = generateOtp();

  try {
    const hashedOtp = await hashPassword(otp);
    await withRedisFailureHandling(() =>
      redis.set(otpKey(email), hashedOtp, "EX", OTP_TTL_SECONDS),
    );

    const { subject, html, text } = buildSignupOtpEmail({ firstName, otp });
    await sendEmail({ to: email, subject, html, text });
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    logger.error(`Failed to dispatch OTP: ${describeError(error)}`);
    throw new ServiceUnavailableError(
      "Unable to send verification email right now. Please try again later.",
      "OTP_DISPATCH_FAILED",
    );
  }
};

export const signup = async (rawInput: unknown): Promise<SignupResult> => {
  const input: SignupInput = parseSignupInput(rawInput);
  const email = normalizeEmail(input.email);

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    throw new ConflictError(
      "An account with this email already exists.",
      "EMAIL_ALREADY_EXISTS",
    );
  }

  await consumeOtpRequestQuota(email);

  const passwordHash = await hashPassword(input.password);
  const createdUser = await createUser({
    firstName: input.firstName,
    lastName: input.lastName,
    email,
    passwordHash,
  });

  try {
    await withRedisFailureHandling(() =>
      redis.set(otpCooldownKey(email), "1", "EX", OTP_RESEND_COOLDOWN_SECONDS),
    );
    await dispatchOtp(email, createdUser.firstName);
  } catch (error) {
    // Allow the user to retry signup if verification could not be dispatched
    await deleteUserById(createdUser.id).catch((cleanupError: unknown) => {
      logger.error(
        `Failed to clean up user after OTP dispatch failure: ${describeError(cleanupError)}`,
      );
    });
    throw error;
  }

  return {
    email: createdUser.email,
    isVerified: createdUser.isVerified,
  };
};

export const sendOtp = async (rawInput: unknown): Promise<SendOtpResult> => {
  const { email: rawEmail } = parseSendOtpInput(rawInput);
  const email = normalizeEmail(rawEmail);

  let cooldownAcquired = false;

  try {
    // Atomic NX lock enforces a per-email resend cooldown without consuming quota
    const acquired = await withRedisFailureHandling(() =>
      redis.set(
        otpCooldownKey(email),
        "1",
        "EX",
        OTP_RESEND_COOLDOWN_SECONDS,
        "NX",
      ),
    );
    cooldownAcquired = acquired === "OK";

    if (!cooldownAcquired) {
      throw new TooManyRequestsError(
        "Please wait before requesting another OTP.",
        "OTP_COOLDOWN",
      );
    }

    await consumeOtpRequestQuota(email);

    const user = await findUserByEmail(email);
    // Keep the response generic so account existence/verification is not exposed
    if (!user || user.isVerified) {
      await releaseOtpCooldown(email);
      return { sent: false };
    }

    await dispatchOtp(email, user.firstName);
    return { sent: true };
  } catch (error) {
    if (
      cooldownAcquired &&
      !(error instanceof TooManyRequestsError) &&
      !(error instanceof ServiceUnavailableError)
    ) {
      await releaseOtpCooldown(email).catch(() => undefined);
    }
    throw error;
  }
};
