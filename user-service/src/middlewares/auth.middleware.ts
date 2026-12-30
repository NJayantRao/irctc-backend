import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { ENV } from "../config/env.js";
import redis from "../config/redis.js";
import { findUserById } from "../repository/auth.repository.js";
import ApiError, {
  ForbiddenError,
  UnauthorizedError,
} from "../utils/api-error.js";
import { Role } from "../utils/constants.js";
import {
  accessTokenBlacklistKey,
  refreshSessionKey,
  refreshTokenBlacklistKey,
} from "../utils/redis-keys.js";

export type TokenType = "access" | "refresh";

export interface TokenPayload {
  sub: string;
  email: string;
  role: Role;
  type: TokenType;
  sessionId: string;
  jti: string;
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isVerified: boolean;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export type AuthenticatedRequest = Request;

const isTokenPayload = (value: unknown): value is TokenPayload => {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.sub === "string" &&
    typeof p.email === "string" &&
    (p.role === Role.Admin || p.role === Role.User) &&
    (p.type === "access" || p.type === "refresh") &&
    typeof p.sessionId === "string" &&
    typeof p.jti === "string" &&
    (p.iat === undefined || typeof p.iat === "number") &&
    (p.exp === undefined || typeof p.exp === "number")
  );
};

export const getCookieToken = (
  req: Request,
  name: string,
): string | undefined => {
  const cookies = req.cookies as unknown;
  if (typeof cookies !== "object" || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

const verifyToken = (
  token: string,
  secret: string,
  expectedType: TokenType
): TokenPayload => {
  const decoded = jwt.verify(token, secret);
  if (!isTokenPayload(decoded) || decoded.type !== expectedType) {
    throw new UnauthorizedError("Unauthorized request", "UNAUTHORIZED");
  }
  return decoded;
};

export const verifyAccessToken = (token: string): TokenPayload =>
  verifyToken(token, ENV.ACCESS_TOKEN_SECRET, "access");

export const verifyRefreshToken = (token: string): TokenPayload =>
  verifyToken(token, ENV.REFRESH_TOKEN_SECRET, "refresh");

export const verifyTokenAllowExpired = (
  token: string,
  secret: string,
  expectedType: TokenType,
): TokenPayload | null => {
  try {
    const decoded = jwt.verify(token, secret, { ignoreExpiration: true });
    if (!isTokenPayload(decoded) || decoded.type !== expectedType) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
};

const authenticateWithPayload = async (
  decoded: TokenPayload,
): Promise<AuthUser> => {
  if (await isTokenBlacklisted(decoded)) {
    throw new UnauthorizedError("Unauthorized request", "UNAUTHORIZED");
  }

  const activeSession = await redis.get(refreshSessionKey(decoded.sub));
  if (!activeSession || activeSession !== decoded.sessionId) {
    throw new UnauthorizedError(
      "Session expired. Please log in again.",
      "SESSION_EXPIRED",
    );
  }

  const user = await findUserById(decoded.sub);
  if (!user || !user.isVerified) {
    throw new UnauthorizedError("Unauthorized request", "UNAUTHORIZED");
  }

  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    isVerified: user.isVerified,
    role: decoded.role,
  };
};

const tryAuthenticateWithRefreshCookie = async (
  req: Request,
): Promise<AuthUser | null> => {
  const refreshToken = getCookieToken(req, "refreshToken");
  if (!refreshToken) {
    return null;
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);
    return await authenticateWithPayload(decoded);
  } catch {
    return null;
  }
};

const authMiddleware = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authorization = req.headers.authorization;
    const bearerToken = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : undefined;
    const token = getCookieToken(req, "accessToken") ?? bearerToken;

    if (!token) {
      const refreshUser = await tryAuthenticateWithRefreshCookie(req);
      if (refreshUser) {
        req.user = refreshUser;
        next();
        return;
      }
      next(new UnauthorizedError("Unauthorized request", "UNAUTHORIZED"));
      return;
    }

    let decoded: TokenPayload;
    try {
      decoded = verifyAccessToken(token);
    } catch (error) {
      // Supports logout when access token is expired but refresh token is valid.
      if (error instanceof jwt.TokenExpiredError) {
        const refreshUser = await tryAuthenticateWithRefreshCookie(req);
        if (refreshUser) {
          req.user = refreshUser;
          next();
          return;
        }
        next(new UnauthorizedError("Token expired", "TOKEN_EXPIRED"));
        return;
      }
      throw error;
    }

    req.user = await authenticateWithPayload(decoded);
    next();
  } catch (error) {
    if (error instanceof ApiError) {
      next(error);
      return;
    }
    if (error instanceof jwt.TokenExpiredError) {
      next(new UnauthorizedError("Token expired", "TOKEN_EXPIRED"));
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      next(new UnauthorizedError("Unauthorized request", "UNAUTHORIZED"));
      return;
    }
    next(error);
  }
};

export interface AuthTokenClaims {
  sub: string;
  email: string;
  role: Role;
  sessionId: string;
}

export interface VerifiedToken {
  token: string;
  payload: TokenPayload;
}

const blacklistKeyFor = (payload: TokenPayload): string =>
  payload.type === "access"
    ? accessTokenBlacklistKey(payload.jti)
    : refreshTokenBlacklistKey(payload.jti);

const getRemainingTokenTtlSeconds = (payload: TokenPayload): number => {
  if (typeof payload.exp !== "number") {
    return 0;
  }
  return Math.max(0, payload.exp - Math.floor(Date.now() / 1000));
};

const buildTokenPayload = (
  userData: AuthTokenClaims,
  type: TokenType,
): TokenPayload => ({
  ...userData,
  type,
  jti: randomUUID(),
});

const generateAccessToken = (userData: AuthTokenClaims): string => {
  const payload = buildTokenPayload(userData, "access");
  return jwt.sign(payload, ENV.ACCESS_TOKEN_SECRET, { expiresIn: "15m" });
};

const generateRefreshToken = (userData: AuthTokenClaims): string => {
  const payload = buildTokenPayload(userData, "refresh");
  return jwt.sign(payload, ENV.REFRESH_TOKEN_SECRET, { expiresIn: "7d" });
};

export const isTokenBlacklisted = async (
  payload: TokenPayload,
): Promise<boolean> => {
  const exists = await redis.exists(blacklistKeyFor(payload));
  return exists === 1;
};

export const blacklistToken = async (payload: TokenPayload): Promise<void> => {
  const ttlSeconds = getRemainingTokenTtlSeconds(payload);
  if (ttlSeconds <= 0) {
    return;
  }
  await redis.set(blacklistKeyFor(payload), "1", "EX", ttlSeconds);
};

const authorizeAdmin = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void => {
  if (req.user?.role !== Role.Admin) {
    next(new ForbiddenError("Forbidden Request", "FORBIDDEN"));
    return;
  }
  next();
};

export {
  authMiddleware,
  generateAccessToken,
  generateRefreshToken,
  authorizeAdmin,
};
