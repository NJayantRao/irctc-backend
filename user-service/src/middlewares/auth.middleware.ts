import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { ENV } from "../config/env.js";
import redis from "../config/redis.js";
import { ForbiddenError, UnauthorizedError } from "../utils/api-error.js";
import { Role } from "../utils/constants.js";

interface IPayload {
  id: string;
  email: string;
  role: string;
  sessionId?: string;
}

interface AuthenticatedRequest extends Request {
  user?: IPayload;
}

export type { IPayload, AuthenticatedRequest };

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
    const token = req.cookies?.accessToken ?? bearerToken;

    if (!token) {
      throw new UnauthorizedError("Token expired", "TOKEN_EXPIRED");
    }

    const decoded = jwt.verify(token, ENV.ACCESS_TOKEN_SECRET) as IPayload;

    if (decoded.sessionId) {
      const activeSession = await redis.get(`active-session:${decoded.id}`);
      if (!activeSession || activeSession !== decoded.sessionId) {
        throw new UnauthorizedError(
          "Session expired. You logged in from another device.",
          "SESSION_EXPIRED",
        );
      }
    }

    req.user = decoded;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      next(new UnauthorizedError("Token expired", "TOKEN_EXPIRED"));
      return;
    }
    next(new UnauthorizedError("Unauthorized request", "UNAUTHORIZED"));
  }
};

const generateAccessToken = (userData: IPayload): string => {
  return jwt.sign(userData, ENV.ACCESS_TOKEN_SECRET, { expiresIn: "15m" });
};

const generateRefreshToken = (userData: IPayload): string => {
  return jwt.sign(userData, ENV.REFRESH_TOKEN_SECRET, { expiresIn: "7d" });
};

const authorizeAdmin = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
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
