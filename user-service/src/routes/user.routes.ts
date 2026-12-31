import { Router } from "express";
import {
  deleteUserProfileController,
  getUserProfileController,
  updateUserProfileController,
} from "../controllers/user.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import AsyncHandler from "../utils/async-handler.js";

const userRouter: Router = Router();

userRouter.use(authMiddleware);
userRouter.get("/profile", AsyncHandler(getUserProfileController));
userRouter.patch("/profile", AsyncHandler(updateUserProfileController));
userRouter.delete("/profile", AsyncHandler(deleteUserProfileController));

export default userRouter;
