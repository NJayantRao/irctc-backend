import express from "express";
import type { Express, Request, RequestHandler, Response } from "express";
import corsMiddleware from "./middlewares/cors.middleware.js";
import AsyncHandler from "./utils/async-handler.js";
import ApiResponse from "./utils/api-response.js";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import errorMiddleware from "./middlewares/error-handler.middleware.js";
import morganMiddleware from "./middlewares/morgan.middleware.js";
import { ENV } from "./config/env.js";
import authRouter from "./routes/auth.routes.js";
import userRouter from "./routes/user.routes.js";
import { authMiddleware } from "./middlewares/auth.middleware.js";

const app: Express = express();

app.use(corsMiddleware());
app.use(helmet());
app.use(morganMiddleware as RequestHandler);

app.use(express.json());
app.use(cookieParser());

app.get(
  "/",
  AsyncHandler(async (_req: Request, res: Response) => {
    return res
      .status(200)
      .json(new ApiResponse(200, "Welcome to the IRCTC Backend API!"));
  })
);

app.get(
  "/health",
  AsyncHandler(async (_req: Request, res: Response) => {
    return res
      .status(200)
      .json(new ApiResponse(200, `${ENV.SERVICE_NAME} Service is healthy!`));
  })
);

app.use("/api/v1", authRouter);
app.use("/api/v1/users", authMiddleware, userRouter);

app.use(errorMiddleware);

export default app;
