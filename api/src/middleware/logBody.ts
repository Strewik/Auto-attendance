import { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger";

export function logBody(label?: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const l = (req as any).log || logger;
    try {
      l.info({ body: req.body }, label || "request.body");
    } catch {}
    next();
  };
}

