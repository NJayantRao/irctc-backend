import { z } from "zod";
import logger from "../config/logger.js";
import redis from "../config/redis.js";
import {
  deleteUserProfileById,
  findUserProfileById,
  updateUserProfileById,
  type UpdateUserProfileData,
  type UserProfile,
} from "../repository/user.repository.js";
import { NotFoundError, ValidationError } from "../utils/api-error.js";

const PROFILE_CACHE_TTL_SECONDS = 5 * 60;

const userProfileCacheKey = (userId: string): string =>
  `user-profile:${userId}`;

const updateUserProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(255).optional(),
    lastName: z.string().trim().min(1).max(255).optional(),
    phone: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .regex(/^\+?[0-9\s()-]+$/)
      .nullable()
      .optional(),
    dateOfBirth: z.iso.date().nullable().optional(),
    address: z.string().trim().min(1).max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field must be provided.",
  });

const isUserProfile = (value: unknown): value is UserProfile => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const profile = value as Record<string, unknown>;
  return (
    typeof profile.id === "string" &&
    typeof profile.firstName === "string" &&
    typeof profile.lastName === "string" &&
    typeof profile.email === "string" &&
    typeof profile.isVerified === "boolean" &&
    (typeof profile.phone === "string" || profile.phone === null) &&
    (typeof profile.dateOfBirth === "string" || profile.dateOfBirth === null) &&
    (typeof profile.address === "string" || profile.address === null)
  );
};

const readCachedProfile = async (
  userId: string
): Promise<UserProfile | null> => {
  const key = userProfileCacheKey(userId);
  const cached = await redis.get(key);
  if (!cached) {
    return null;
  }

  try {
    const profile: unknown = JSON.parse(cached);
    if (isUserProfile(profile)) {
      return profile;
    }
    throw new Error("Cached user profile has an invalid shape.");
  } catch (error) {
    logger.error("Invalid user profile cache entry; removing it.", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    await redis.del(key);
    return null;
  }
};

const cacheProfile = async (profile: UserProfile): Promise<void> => {
  await redis.set(
    userProfileCacheKey(profile.id),
    JSON.stringify(profile),
    "EX",
    PROFILE_CACHE_TTL_SECONDS
  );
};

export const getUserProfile = async (userId: string): Promise<UserProfile> => {
  const cachedProfile = await readCachedProfile(userId);
  if (cachedProfile) {
    return cachedProfile;
  }

  const profile = await findUserProfileById(userId);
  if (!profile) {
    throw new NotFoundError("User not found.", "USER_NOT_FOUND");
  }

  await cacheProfile(profile);
  return profile;
};

export const updateUserProfile = async (
  userId: string,
  rawInput: unknown
): Promise<UserProfile> => {
  const result = updateUserProfileSchema.safeParse(rawInput);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ValidationError(
      issue?.message ?? "Invalid profile data.",
      "VALIDATION_ERROR"
    );
  }

  const data: UpdateUserProfileData = {};
  if (result.data.firstName !== undefined) {
    data.firstName = result.data.firstName;
  }
  if (result.data.lastName !== undefined) {
    data.lastName = result.data.lastName;
  }
  if (result.data.phone !== undefined) {
    data.phone = result.data.phone;
  }
  if (result.data.dateOfBirth !== undefined) {
    data.dateOfBirth = result.data.dateOfBirth;
  }
  if (result.data.address !== undefined) {
    data.address = result.data.address;
  }

  await updateUserProfileById(userId, data);
  await redis.del(userProfileCacheKey(userId));
  return getUserProfile(userId);
};

export const deleteUserProfile = async (userId: string): Promise<void> => {
  await deleteUserProfileById(userId);
  await redis.del(userProfileCacheKey(userId));
};
