import { Router } from "express";
import {
  sendOtpController,
  signupController,
} from "../controllers/auth.controller.js";
import AsyncHandler from "../utils/async-handler.js";

const authRouter: Router = Router();

authRouter.post("/sign-up", AsyncHandler(signupController));
authRouter.post("/send-otp", AsyncHandler(sendOtpController));

export default authRouter;
