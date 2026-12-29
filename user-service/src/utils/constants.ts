import { ENV } from "../config/env.js";

const Role = {
  Admin: "admin",
  User: "user",
} as const;

type Role = (typeof Role)[keyof typeof Role];

const isProduction = ENV.NODE_ENV === "production";

const baseOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  path: "/",
};

const accessTokenOptions = {
  ...baseOptions,
  maxAge: 15 * 60 * 1000,
};

const refreshTokenOptions = {
  ...baseOptions,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export { Role, accessTokenOptions, refreshTokenOptions };
