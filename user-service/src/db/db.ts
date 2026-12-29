import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { ENV } from "../config/env.js";

const db = drizzle(ENV.DATABASE_URL);

export const connectToDb = async (): Promise<void> => {
  await db.$client.query("SELECT 1");
};

export const closeDb = (): Promise<void> => db.$client.end();

export default db;
