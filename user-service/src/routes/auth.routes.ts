import { Router } from "express";
import {
  forgotPasswordController,
  loginController,
  logoutController,
  refreshTokenController,
  resetPasswordController,
  sendOtpController,
  signupController,
  verifyOtpController,
} from "../controllers/auth.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { rateLimiter } from "../middlewares/rate-limiter.middleware.js";
import AsyncHandler from "../utils/async-handler.js";

const authRouter: Router = Router();

authRouter.post("/sign-up", rateLimiter, AsyncHandler(signupController));
authRouter.post("/send-otp", rateLimiter, AsyncHandler(sendOtpController));
authRouter.post("/verify-otp", rateLimiter, AsyncHandler(verifyOtpController));
authRouter.post("/login", rateLimiter, AsyncHandler(loginController));
authRouter.post(
  "/refresh-token",
  rateLimiter,
  AsyncHandler(refreshTokenController),
);
authRouter.post("/logout", rateLimiter, authMiddleware, AsyncHandler(logoutController));
authRouter.post("/forgot-password", rateLimiter, AsyncHandler(forgotPasswordController));
authRouter.post("/reset-password", rateLimiter, AsyncHandler(resetPasswordController));

export default authRouter;
