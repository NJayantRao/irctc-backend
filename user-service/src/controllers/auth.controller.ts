import type { Request, Response } from "express";
import { sendOtp, signup } from "../services/auth.service.js";
import ApiResponse from "../utils/api-response.js";

export const signupController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const user = await signup(req.body);

  res
    .status(201)
    .json(
      new ApiResponse(
        201,
        "Signup successful. Please verify your email using the OTP sent to your inbox.",
        user,
      ),
    );
};

export const sendOtpController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  await sendOtp(req.body);

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        "If an account exists and is pending verification, a new OTP has been sent.",
      ),
    );
};
