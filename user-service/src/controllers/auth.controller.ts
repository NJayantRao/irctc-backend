import type { Request, Response } from "express";
import {
  forgotPassword,
  login,
  logout,
  refreshTokens,
  resetPassword,
  sendOtp,
  signup,
  verifyOtp,
} from "../services/auth.service.js";
import {
  ACCESS_TOKEN_COOKIE,
  clearAuthCookies,
  getCookieValue,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
} from "../utils/auth-cookies.js";
import { UnauthorizedError } from "../utils/api-error.js";
import ApiResponse from "../utils/api-response.js";

export const signupController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const user = await signup(req.body);

  res
    .status(201)
    .json(
      new ApiResponse(
        201,
        "Signup successful. Please verify your email using the OTP sent to your Email.",
        user
      )
    );
};

export const sendOtpController = async (
  req: Request,
  res: Response
): Promise<void> => {
  await sendOtp(req.body);

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        "If an account exists and is pending verification, a new OTP has been sent."
      )
    );
};

export const verifyOtpController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const user = await verifyOtp(req.body);

  res
    .status(200)
    .json(new ApiResponse(200, "Email verified successfully.", user));
};

export const loginController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { user, authClaims } = await login(req.body);
  setAuthCookies(res, authClaims);

  res.status(200).json(
    new ApiResponse(200, "Login successful.", {
      user,
    })
  );
};

export const refreshTokenController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const refreshToken = getCookieValue(req, REFRESH_TOKEN_COOKIE);
  const { user, authClaims } = await refreshTokens(refreshToken);
  setAuthCookies(res, authClaims);

  res.status(200).json(
    new ApiResponse(200, "Access token refreshed successfully.", {
      user,
    })
  );
};
export const logoutController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const user = req.user;
  if (!user) {
    throw new UnauthorizedError("Unauthorized request.", "UNAUTHORIZED");
  }

  const accessToken = getCookieValue(req, ACCESS_TOKEN_COOKIE);
  const refreshToken = getCookieValue(req, REFRESH_TOKEN_COOKIE);

  await logout(accessToken, refreshToken, user.id);
  clearAuthCookies(res);

  res.status(200).json(new ApiResponse(200, "Logout successful."));
};

export const forgotPasswordController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  await forgotPassword(req.body);

  res.status(200).json(
    new ApiResponse(
      200,
      "If an account exists for this email, a password reset OTP has been sent.",
    ),
  );
};

export const resetPasswordController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  await resetPassword(req.body);
  clearAuthCookies(res);

  res.status(200).json(
    new ApiResponse(
      200,
      "Password reset successful. Please log in with your new password.",
    ),
  );
};
