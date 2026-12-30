import { and, eq } from "drizzle-orm";
import db from "../db/db.js";
import { usersTable } from "../db/schema.js";
import { ConflictError } from "../utils/api-error.js";

export interface UserRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isVerified: boolean;
}

export interface CreateUserData {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

const safeColumns = {
  id: usersTable.id,
  firstName: usersTable.firstName,
  lastName: usersTable.lastName,
  email: usersTable.email,
  isVerified: usersTable.isVerified,
};

const safeColumnsWithPassword = {
  ...safeColumns,
  password: usersTable.password,
};

export interface UserAuthRecord extends UserRecord {
  password: string;
}

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "23505";

export const findUserByEmail = async (
  email: string
): Promise<UserRecord | null> => {
  const rows = await db
    .select(safeColumns)
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  return rows[0] ?? null;
};

export const findUserByEmailForAuth = async (
  email: string
): Promise<UserAuthRecord | null> => {
  const rows = await db
    .select(safeColumnsWithPassword)
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  return rows[0] ?? null;
};

export const findUserById = async (id: string): Promise<UserRecord | null> => {
  const rows = await db
    .select(safeColumns)
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);

  return rows[0] ?? null;
};

export const createUser = async (data: CreateUserData): Promise<UserRecord> => {
  try {
    const rows = await db
      .insert(usersTable)
      .values({
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: data.passwordHash,
      })
      .returning(safeColumns);

    const created = rows[0];
    if (!created) {
      throw new Error("User creation returned no rows");
    }
    return created;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "An account with this email already exists.",
        "EMAIL_ALREADY_EXISTS"
      );
    }
    throw error;
  }
};

// Only updates unverified rows so a verified OTP cannot be reused concurrently.
export const markUserEmailVerified = async (
  id: string
): Promise<UserRecord | null> => {
  const rows = await db
    .update(usersTable)
    .set({ isVerified: true })
    .where(and(eq(usersTable.id, id), eq(usersTable.isVerified, false)))
    .returning(safeColumns);

  return rows[0] ?? null;
};

export const updateUserPasswordById = async (
  id: string,
  passwordHash: string,
): Promise<UserRecord | null> => {
  const rows = await db
    .update(usersTable)
    .set({ password: passwordHash })
    .where(eq(usersTable.id, id))
    .returning(safeColumns);

  return rows[0] ?? null;
};

export const deleteUserById = async (id: string): Promise<void> => {
  await db.delete(usersTable).where(eq(usersTable.id, id));
};
