import type { NextFunction, Request, RequestHandler, Response } from "express";

const AsyncHandler = (
  fn: (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => unknown | Promise<unknown>,
): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await fn(req, res, next);
    } catch (error: unknown) {
      next(error);
    }
  };
};

export default AsyncHandler;
