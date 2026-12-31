import type { Request, Response } from "express";
import {
  deleteUserProfile,
  getUserProfile,
  updateUserProfile,
} from "../services/user.service.js";
import { UnauthorizedError } from "../utils/api-error.js";
import ApiResponse from "../utils/api-response.js";

const getUserId = (req: Request): string => {
  if (!req.user) {
    throw new UnauthorizedError("Unauthorized request.", "UNAUTHORIZED");
  }
  return req.user.id;
};

export const getUserProfileController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const profile = await getUserProfile(getUserId(req));
  res
    .status(200)
    .json(
      new ApiResponse(200, "User profile retrieved successfully.", profile)
    );
};

export const updateUserProfileController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const profile = await updateUserProfile(getUserId(req), req.body);
  res
    .status(200)
    .json(new ApiResponse(200, "User profile updated successfully.", profile));
};

export const deleteUserProfileController = async (
  req: Request,
  res: Response
): Promise<void> => {
  await deleteUserProfile(getUserId(req));
  res
    .status(200)
    .json(new ApiResponse(200, "User profile deleted successfully."));
};
