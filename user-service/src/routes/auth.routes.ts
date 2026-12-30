import { Router } from "express";
import {
  loginController,
  logoutController,
  refreshTokenController,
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

export default authRouter;
