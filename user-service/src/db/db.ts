import "dotenv/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { ENV } from "../config/env.js";

const pool = new Pool({ connectionString: ENV.DATABASE_URL });
const db: NodePgDatabase = drizzle(pool);

export const connectToDb = async (): Promise<void> => {
  await pool.query("SELECT 1");
};

export const closeDb = (): Promise<void> => pool.end();

export default db;
