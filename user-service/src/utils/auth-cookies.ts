import type { Request, Response } from "express";
import {
  generateAccessToken,
  generateRefreshToken,
  type AuthTokenClaims,
} from "../middlewares/auth.middleware.js";
import { accessTokenOptions, refreshTokenOptions } from "./constants.js";

const baseCookieOptions = {
  httpOnly: accessTokenOptions.httpOnly,
  secure: accessTokenOptions.secure,
  sameSite: accessTokenOptions.sameSite,
  path: accessTokenOptions.path,
};

export const ACCESS_TOKEN_COOKIE = "accessToken";
export const REFRESH_TOKEN_COOKIE = "refreshToken";

export const getCookieValue = (
  req: Request,
  name: string
): string | undefined => {
  const cookies = req.cookies as unknown;
  if (typeof cookies !== "object" || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

/**
 * Issues JWTs exclusively via HTTP-only cookies after a user has completed
 * verification/login. Never include tokens in JSON response bodies or logs.
 */
export const setAuthCookies = (
  res: Response,
  userData: AuthTokenClaims
): void => {
  res.cookie(
    ACCESS_TOKEN_COOKIE,
    generateAccessToken(userData),
    accessTokenOptions
  );
  res.cookie(
    REFRESH_TOKEN_COOKIE,
    generateRefreshToken(userData),
    refreshTokenOptions
  );
};

const clearCookieOptions = {
  httpOnly: baseCookieOptions.httpOnly,
  secure: baseCookieOptions.secure,
  sameSite: baseCookieOptions.sameSite,
  path: baseCookieOptions.path,
};

export const clearAuthCookies = (res: Response): void => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, clearCookieOptions);
  res.clearCookie(REFRESH_TOKEN_COOKIE, clearCookieOptions);
};
