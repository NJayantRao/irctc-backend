import { sql } from "drizzle-orm";
import db from "../db/db.js";

export interface UserProfile extends Record<string, unknown> {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isVerified: boolean;
  phone: string | null;
  dateOfBirth: string | null;
  address: string | null;
}

export interface UpdateUserProfileData {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
}

export const findUserProfileById = async (
  userId: string
): Promise<UserProfile | null> => {
  const result = await db.execute<UserProfile>(sql`
    SELECT
      users.id,
      users."firstName",
      users."lastName",
      users.email,
      users."isVerified",
      profiles.phone,
      profiles."dateOfBirth",
      profiles.address
    FROM users
    LEFT JOIN profiles ON profiles."userId" = users.id
    WHERE users.id = ${userId}
    LIMIT 1
  `);

  return result.rows[0] ?? null;
};

export const updateUserProfileById = async (
  userId: string,
  data: UpdateUserProfileData
): Promise<void> => {
  await db.transaction(async (transaction) => {
    if (data.firstName !== undefined || data.lastName !== undefined) {
      await transaction.execute(sql`
        UPDATE users
        SET
          "firstName" = CASE
            WHEN ${data.firstName !== undefined} THEN ${data.firstName ?? null}
            ELSE "firstName"
          END,
          "lastName" = CASE
            WHEN ${data.lastName !== undefined} THEN ${data.lastName ?? null}
            ELSE "lastName"
          END
        WHERE id = ${userId}
      `);
    }

    if (
      data.phone !== undefined ||
      data.dateOfBirth !== undefined ||
      data.address !== undefined
    ) {
      await transaction.execute(sql`
        INSERT INTO profiles ("userId", phone, "dateOfBirth", address)
        VALUES (
          ${userId},
          ${data.phone ?? null},
          ${data.dateOfBirth ?? null},
          ${data.address ?? null}
        )
        ON CONFLICT ("userId") DO UPDATE SET
          phone = CASE
            WHEN ${data.phone !== undefined} THEN EXCLUDED.phone
            ELSE profiles.phone
          END,
          "dateOfBirth" = CASE
            WHEN ${data.dateOfBirth !== undefined} THEN EXCLUDED."dateOfBirth"
            ELSE profiles."dateOfBirth"
          END,
          address = CASE
            WHEN ${data.address !== undefined} THEN EXCLUDED.address
            ELSE profiles.address
          END
      `);
    }
  });
};

export const deleteUserProfileById = async (userId: string): Promise<void> => {
  await db.execute(sql`
    DELETE FROM profiles
    WHERE "userId" = ${userId}
  `);
};
