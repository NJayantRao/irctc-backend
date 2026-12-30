import { randomInt, randomUUID } from "node:crypto";
import { comparePassword, hashPassword } from "../config/bcrypt.js";
import { publishOtpEmail } from "../config/kafka.js";
import logger from "../config/logger.js";
import redis from "../config/redis.js";
import { buildForgotPasswordEmail, buildSignupOtpEmail } from "../emails/auth.emails.js";
import {
  createUser,
  deleteUserById,
  findUserByEmail,
  findUserByEmailForAuth,
  findUserById,
  markUserEmailVerified,
  updateUserPasswordById,
  type UserRecord,
} from "../repository/auth.repository.js";
import ApiError, {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  TooManyRequestsError,
  UnauthorizedError,
} from "../utils/api-error.js";
import { normalizeEmail } from "../utils/email.js";
import {
  OTP_HOURLY_LIMIT_TTL_SECONDS,
  OTP_MAX_REQUESTS_PER_HOUR,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  PASSWORD_RESET_OTP_COOLDOWN_SECONDS,
  PASSWORD_RESET_OTP_HOURLY_LIMIT_TTL_SECONDS,
  PASSWORD_RESET_OTP_MAX_REQUESTS_PER_HOUR,
  PASSWORD_RESET_OTP_TTL_SECONDS,
  otpCooldownKey,
  otpHourlyLimitKey,
  otpKey,
  passwordResetOtpCooldownKey,
  passwordResetOtpHourlyLimitKey,
  passwordResetOtpKey,
  refreshSessionKey,
} from "../utils/redis-keys.js";
import {
  parseForgotPasswordInput,
  parseLoginInput,
  parseResetPasswordInput,
  parseSendOtpInput,
  parseSignupInput,
  parseVerifyOtpInput,
  type SignupInput,
} from "../validators/auth.validator.js";
import {
  blacklistToken,
  isTokenBlacklisted,
  verifyRefreshToken,
  verifyTokenAllowExpired,
  type AuthTokenClaims,
  type TokenPayload,
} from "../middlewares/auth.middleware.js";
import { Role } from "../utils/constants.js";
import { ENV } from "../config/env.js";

export interface SignupResult {
  email: string;
  isVerified: boolean;
}

export interface SendOtpResult {
  sent: boolean;
}

export interface VerifyOtpResult {
  email: string;
  isVerified: boolean;
}

export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isVerified: boolean;
}

export interface LoginResult {
  user: AuthenticatedUser;
  authClaims: AuthTokenClaims;
}

export interface RefreshTokenResult {
  user: AuthenticatedUser;
  authClaims: AuthTokenClaims;
}

const toAuthenticatedUser = (user: UserRecord): AuthenticatedUser => ({
  id: user.id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  isVerified: user.isVerified,
});

const generateOtp = (): string =>
  randomInt(0, 1_000_000).toString().padStart(6, "0");

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : "Unknown error";

const getErrorStack = (error: unknown): string | undefined =>
  error instanceof Error ? error.stack : undefined;

const REFRESH_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const blacklistDecodedToken = async (payload: TokenPayload): Promise<void> => {
  await withRedisFailureHandling(() => blacklistToken(payload));
};

const invalidCredentials = (): UnauthorizedError =>
  new UnauthorizedError("Invalid email or password.", "INVALID_CREDENTIALS");

const buildAuthClaims = (
  user: UserRecord,
  sessionId: string
): AuthTokenClaims => ({
  sub: user.id,
  email: user.email,
  role: Role.User,
  sessionId,
});

const withRedisFailureHandling = async <T>(
  operation: () => Promise<T>
): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    logger.error(`Redis operation failed: ${describeError(error)}`, {
      stack: getErrorStack(error),
    });
    throw new ServiceUnavailableError(
      "Verification service is temporarily unavailable. Please try again later.",
      "REDIS_UNAVAILABLE"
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
        "OTP_LIMIT_EXCEEDED"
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
      redis.set(otpKey(email), hashedOtp, "EX", OTP_TTL_SECONDS)
    );

    const { subject, html, text } = buildSignupOtpEmail({ firstName, otp });
    await publishOtpEmail({ to: email, subject, html, text });
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    logger.error(`Failed to dispatch OTP: ${describeError(error)}`, {
      stack: getErrorStack(error),
    });
    throw new ServiceUnavailableError(
      "Unable to send verification email right now. Please try again later.",
      "OTP_DISPATCH_FAILED"
    );
  }
};

const persistRefreshSession = async (
  userId: string,
  sessionId: string
): Promise<void> => {
  await withRedisFailureHandling(() =>
    redis.set(
      refreshSessionKey(userId),
      sessionId,
      "EX",
      REFRESH_SESSION_TTL_SECONDS
    )
  );
};

export const signup = async (rawInput: unknown): Promise<SignupResult> => {
  const input: SignupInput = parseSignupInput(rawInput);
  const email = normalizeEmail(input.email);

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    throw new ConflictError(
      "An account with this email already exists.",
      "EMAIL_ALREADY_EXISTS"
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
      redis.set(otpCooldownKey(email), "1", "EX", OTP_RESEND_COOLDOWN_SECONDS)
    );
    await dispatchOtp(email, createdUser.firstName);
  } catch (error) {
    // Allow the user to retry signup if verification could not be dispatched
    await deleteUserById(createdUser.id).catch((cleanupError: unknown) => {
      logger.error(
        `Failed to clean up user after OTP dispatch failure: ${describeError(cleanupError)}`,
        { stack: getErrorStack(cleanupError) }
      );
    });
    throw error;
  }

  return {
    email: createdUser.email,
    isVerified: createdUser.isVerified,
  };
};

export const verifyOtp = async (
  rawInput: unknown
): Promise<VerifyOtpResult> => {
  const { email: rawEmail, otp } = parseVerifyOtpInput(rawInput);
  const email = normalizeEmail(rawEmail);

  const user = await findUserByEmail(email);
  if (!user) {
    throw new NotFoundError("Account not found.", "USER_NOT_FOUND");
  }

  if (user.isVerified) {
    throw new ConflictError("Account is already verified.", "ALREADY_VERIFIED");
  }

  const storedOtpHash = await withRedisFailureHandling(() =>
    redis.get(otpKey(email))
  );

  if (!storedOtpHash) {
    throw new BadRequestError(
      "OTP has expired or is invalid. Please request a new OTP.",
      "OTP_EXPIRED_OR_INVALID"
    );
  }

  // OTPs are hashed before storage; bcrypt hashes are non-deterministic, so
  // comparison must use bcrypt.compare (never string equality).
  const isOtpValid = await comparePassword(otp, storedOtpHash);
  if (!isOtpValid) {
    // Do not delete the stored OTP on an incorrect attempt.
    throw new BadRequestError("Invalid OTP.", "OTP_INVALID");
  }

  // Update DB first (conditional on isVerified=false) so the OTP is only removed
  // after the verification state is persisted. Concurrent requests cannot both
  // succeed because only one conditional update returns a row.
  const verifiedUser = await markUserEmailVerified(user.id);
  if (!verifiedUser) {
    throw new ConflictError("Account is already verified.", "ALREADY_VERIFIED");
  }

  await withRedisFailureHandling(async () => {
    await redis.del(otpKey(email), otpCooldownKey(email));
  }).catch((error: unknown) => {
    // Verification is already persisted; log cleanup failure without failing response.
    logger.error(
      `Failed to clear OTP keys after verification: ${describeError(error)}`,
      { stack: getErrorStack(error) }
    );
  });

  return {
    email: verifiedUser.email,
    isVerified: verifiedUser.isVerified,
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
        "NX"
      )
    );
    cooldownAcquired = acquired === "OK";

    if (!cooldownAcquired) {
      throw new TooManyRequestsError(
        "Please wait before requesting another OTP.",
        "OTP_COOLDOWN"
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
export const login = async (rawInput: unknown): Promise<LoginResult> => {
  const input = parseLoginInput(rawInput);
  const email = normalizeEmail(input.email);

  const user = await findUserByEmailForAuth(email);
  if (!user) {
    throw invalidCredentials();
  }

  if (!user.isVerified) {
    throw new ForbiddenError(
      "Please verify your email before logging in.",
      "EMAIL_NOT_VERIFIED"
    );
  }

  const isPasswordValid = await comparePassword(input.password, user.password);
  if (!isPasswordValid) {
    throw invalidCredentials();
  }

  const sessionId = randomUUID();
  await persistRefreshSession(user.id, sessionId);

  return {
    user: toAuthenticatedUser(user),
    authClaims: buildAuthClaims(user, sessionId),
  };
};

export const refreshTokens = async (
  refreshToken: string | undefined
): Promise<RefreshTokenResult> => {
  if (!refreshToken) {
    throw new UnauthorizedError(
      "Refresh token is required.",
      "REFRESH_TOKEN_MISSING"
    );
  }

  let decoded: TokenPayload;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      throw error;
    }
    throw new UnauthorizedError(
      "Invalid or expired refresh token.",
      "INVALID_REFRESH_TOKEN"
    );
  }

  if (await withRedisFailureHandling(() => isTokenBlacklisted(decoded))) {
    throw new UnauthorizedError("Unauthorized request.", "UNAUTHORIZED");
  }

  const activeSession = await withRedisFailureHandling(() =>
    redis.get(refreshSessionKey(decoded.sub))
  );

  if (!activeSession || activeSession !== decoded.sessionId) {
    throw new UnauthorizedError(
      "Refresh token is invalid or has been rotated.",
      "REFRESH_TOKEN_REUSED"
    );
  }

  const user = await findUserById(decoded.sub);
  if (!user || !user.isVerified) {
    throw new UnauthorizedError("Unauthorized request.", "UNAUTHORIZED");
  }

  // Atomic compare-and-swap rotation: only a request presenting the current
  // sessionId can replace it, preventing concurrent/replayed refresh reuse.
  const nextSessionId = randomUUID();
  const rotated = await withRedisFailureHandling(() =>
    redis.eval(
      `if redis.call("GET", KEYS[1]) == ARGV[1] then
         return redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[3])
       end
       return nil`,
      1,
      refreshSessionKey(user.id),
      decoded.sessionId,
      nextSessionId,
      String(REFRESH_SESSION_TTL_SECONDS)
    )
  );

  if (rotated !== "OK") {
    throw new UnauthorizedError(
      "Refresh token is invalid or has been rotated.",
      "REFRESH_TOKEN_REUSED"
    );
  }

  // Invalidate the rotated refresh token so it cannot be reused after logout/rotation.
  await blacklistDecodedToken(decoded);

  return {
    user: toAuthenticatedUser(user),
    authClaims: buildAuthClaims(user, nextSessionId),
  };
};
export interface LogoutResult {
  loggedOut: boolean;
}

export const logout = async (
  accessToken: string | undefined,
  refreshToken: string | undefined,
  authenticatedUserId: string,
): Promise<LogoutResult> => {
  const accessPayload = accessToken
    ? verifyTokenAllowExpired(accessToken, ENV.ACCESS_TOKEN_SECRET, "access")
    : null;
  const refreshPayload = refreshToken
    ? verifyTokenAllowExpired(refreshToken, ENV.REFRESH_TOKEN_SECRET, "refresh")
    : null;

  // Only blacklist tokens that belong to the authenticated user and are valid JWTs.
  if (accessPayload?.sub === authenticatedUserId) {
    await blacklistDecodedToken(accessPayload);
  }
  if (refreshPayload?.sub === authenticatedUserId) {
    await blacklistDecodedToken(refreshPayload);
  }

  // Invalidate server-side session so existing non-blacklisted access tokens cannot be used.
  await withRedisFailureHandling(() => redis.del(refreshSessionKey(authenticatedUserId)));

  return { loggedOut: true };
};

export interface ForgotPasswordResult {
  requested: boolean;
}

export interface ResetPasswordResult {
  reset: boolean;
}

const consumePasswordResetOtpQuota = async (email: string): Promise<void> => {
  const key = passwordResetOtpHourlyLimitKey(email);

  await withRedisFailureHandling(async () => {
    const requests = await redis.incr(key);
    await redis.expire(key, PASSWORD_RESET_OTP_HOURLY_LIMIT_TTL_SECONDS, "NX");
    if (requests > PASSWORD_RESET_OTP_MAX_REQUESTS_PER_HOUR) {
      throw new TooManyRequestsError(
        "Too many password reset requests. Please try again later.",
        "PASSWORD_RESET_LIMIT_EXCEEDED",
      );
    }
  });
};

const releasePasswordResetOtpCooldown = async (email: string): Promise<void> => {
  await withRedisFailureHandling(async () => {
    await redis.del(passwordResetOtpCooldownKey(email));
  });
};

const dispatchPasswordResetOtp = async (
  email: string,
  firstName: string,
): Promise<void> => {
  const otp = generateOtp();

  try {
    const hashedOtp = await hashPassword(otp);
    await withRedisFailureHandling(() =>
      redis.set(
        passwordResetOtpKey(email),
        hashedOtp,
        "EX",
        PASSWORD_RESET_OTP_TTL_SECONDS,
      ),
    );

    const { subject, html, text } = buildForgotPasswordEmail({ firstName, otp });
    await publishOtpEmail({ to: email, subject, html, text });
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    logger.error(`Failed to dispatch password reset OTP: ${describeError(error)}`, {
      stack: getErrorStack(error),
    });
    throw new ServiceUnavailableError(
      "Unable to send password reset email right now. Please try again later.",
      "PASSWORD_RESET_OTP_DISPATCH_FAILED",
    );
  }
};

export const forgotPassword = async (
  rawInput: unknown,
): Promise<ForgotPasswordResult> => {
  const input = parseForgotPasswordInput(rawInput);
  const email = normalizeEmail(input.email);
  let cooldownAcquired = false;

  try {
    const acquired = await withRedisFailureHandling(() =>
      redis.set(
        passwordResetOtpCooldownKey(email),
        "1",
        "EX",
        PASSWORD_RESET_OTP_COOLDOWN_SECONDS,
        "NX",
      ),
    );
    cooldownAcquired = acquired === "OK";

    if (!cooldownAcquired) {
      throw new TooManyRequestsError(
        "Please wait before requesting another password reset OTP.",
        "PASSWORD_RESET_COOLDOWN",
      );
    }

    await consumePasswordResetOtpQuota(email);

    const user = await findUserByEmail(email);
    // Generic response to avoid account enumeration.
    if (!user || !user.isVerified) {
      await releasePasswordResetOtpCooldown(email);
      return { requested: true };
    }

    await dispatchPasswordResetOtp(email, user.firstName);
    return { requested: true };
  } catch (error) {
    if (
      cooldownAcquired &&
      !(error instanceof TooManyRequestsError) &&
      !(error instanceof ServiceUnavailableError)
    ) {
      await releasePasswordResetOtpCooldown(email).catch(() => undefined);
    }
    throw error;
  }
};

export const resetPassword = async (
  rawInput: unknown,
): Promise<ResetPasswordResult> => {
  const input = parseResetPasswordInput(rawInput);
  const email = normalizeEmail(input.email);

  const storedOtpHash = await withRedisFailureHandling(() =>
    redis.get(passwordResetOtpKey(email)),
  );

  if (!storedOtpHash) {
    throw new BadRequestError(
      "OTP has expired or is invalid. Please request a new password reset OTP.",
      "PASSWORD_RESET_OTP_EXPIRED_OR_INVALID",
    );
  }

  // OTPs are hashed before storage; bcrypt hashes are non-deterministic.
  const isOtpValid = await comparePassword(input.otp, storedOtpHash);
  if (!isOtpValid) {
    // Do not delete the stored OTP on an incorrect attempt.
    throw new BadRequestError("Invalid OTP.", "PASSWORD_RESET_OTP_INVALID");
  }

  // Atomically claim OTP so it cannot be reused concurrently.
  const claimedOtpHash = await withRedisFailureHandling(() =>
    redis.getdel(passwordResetOtpKey(email)),
  );
  if (!claimedOtpHash) {
    throw new BadRequestError(
      "OTP has expired or is invalid. Please request a new password reset OTP.",
      "PASSWORD_RESET_OTP_EXPIRED_OR_INVALID",
    );
  }

  const user = await findUserByEmailForAuth(email);
  if (!user || !user.isVerified) {
    throw new BadRequestError(
      "OTP has expired or is invalid. Please request a new password reset OTP.",
      "PASSWORD_RESET_OTP_EXPIRED_OR_INVALID",
    );
  }

  try {
    const passwordHash = await hashPassword(input.password);
    const updatedUser = await updateUserPasswordById(user.id, passwordHash);
    if (!updatedUser) {
      throw new NotFoundError("Account not found.", "USER_NOT_FOUND");
    }

    await withRedisFailureHandling(async () => {
      await redis.del(
        passwordResetOtpKey(email),
        passwordResetOtpCooldownKey(email),
        refreshSessionKey(user.id),
      );
    }).catch((error: unknown) => {
      // Password is already updated; log cleanup failure without failing response.
      logger.error(
        `Failed to clear auth state after password reset: ${describeError(error)}`,
        { stack: getErrorStack(error) },
      );
    });

    return { reset: true };
  } catch (error) {
    // Best-effort restore so the user can retry if password update failed.
    await withRedisFailureHandling(() =>
      redis.set(
        passwordResetOtpKey(email),
        claimedOtpHash,
        "EX",
        PASSWORD_RESET_OTP_TTL_SECONDS,
        "NX",
      ),
    ).catch((restoreError: unknown) => {
      logger.error(
        `Failed to restore password reset OTP after error: ${describeError(restoreError)}`,
        { stack: getErrorStack(restoreError) },
      );
    });
    throw error;
  }
};