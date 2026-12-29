import cors from "cors";
import { ENV } from "../config/env.js";

const corsMiddleware = () =>
  cors({
    origin: ENV.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim()),
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    credentials: true,
  });

export default corsMiddleware;
