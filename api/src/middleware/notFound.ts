import { NextFunction, Request, Response } from "express";

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  const err: any = new Error("Not Found");
  err.statusCode = 404;
  next(err);
}

