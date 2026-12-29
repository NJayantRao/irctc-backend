import type { Response } from "express";
import {
  generateAccessToken,
  generateRefreshToken,
  type IPayload,
} from "../middlewares/auth.middleware.js";
import { accessTokenOptions, refreshTokenOptions } from "./constants.js";

export const ACCESS_TOKEN_COOKIE = "accessToken";
export const REFRESH_TOKEN_COOKIE = "refreshToken";

/**
 * Issues JWTs exclusively via HTTP-only cookies after a user has completed
 * verification/login. Never include tokens in JSON response bodies or logs.
 */
export const setAuthCookies = (res: Response, userData: IPayload): void => {
  res.cookie(
    ACCESS_TOKEN_COOKIE,
    generateAccessToken(userData),
    accessTokenOptions,
  );
  res.cookie(
    REFRESH_TOKEN_COOKIE,
    generateRefreshToken(userData),
    refreshTokenOptions,
  );
};

export const clearAuthCookies = (res: Response): void => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, { path: "/" });
  res.clearCookie(REFRESH_TOKEN_COOKIE, { path: "/" });
};
