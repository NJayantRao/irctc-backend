import { normalizeEmail } from "./email.js";

export const OTP_TTL_SECONDS = 5 * 60;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_REQUESTS_PER_HOUR = 5;
export const OTP_HOURLY_LIMIT_TTL_SECONDS = 60 * 60;
export const RATE_LIMIT_WINDOW_SECONDS = 60;
export const RATE_LIMIT_MAX_REQUESTS = 10;

export const otpKey = (email: string): string =>
  `otp:{user:${normalizeEmail(email)}}`;

export const otpCooldownKey = (email: string): string =>
  `otp:cooldown:{user:${normalizeEmail(email)}}`;

export const otpHourlyLimitKey = (email: string): string =>
  `otp:limit:{user:${normalizeEmail(email)}}`;

export const rateLimitKey = (ip: string): string => `rate-limit:${ip}`;

export const refreshSessionKey = (userId: string): string =>
  `refresh-session:${userId}`;

export const accessTokenBlacklistKey = (tokenId: string): string =>
  `blacklist:access:${tokenId}`;

export const refreshTokenBlacklistKey = (tokenId: string): string =>
  `blacklist:refresh:${tokenId}`;

export const PASSWORD_RESET_OTP_TTL_SECONDS = 10 * 60;
export const PASSWORD_RESET_OTP_COOLDOWN_SECONDS = 60;
export const PASSWORD_RESET_OTP_MAX_REQUESTS_PER_HOUR = 5;
export const PASSWORD_RESET_OTP_HOURLY_LIMIT_TTL_SECONDS = 60 * 60;

export const passwordResetOtpKey = (email: string): string =>
  `password-reset-otp:{user:${normalizeEmail(email)}}`;

export const passwordResetOtpCooldownKey = (email: string): string =>
  `password-reset-otp:cooldown:{user:${normalizeEmail(email)}}`;

export const passwordResetOtpHourlyLimitKey = (email: string): string =>
  `password-reset-otp:limit:{user:${normalizeEmail(email)}}`;
