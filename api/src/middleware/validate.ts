import { NextFunction, Request, Response } from "express";
import { AnyZodObject, ZodError } from "zod";

export type SchemaShape = {
  body?: AnyZodObject;
  query?: AnyZodObject;
  params?: AnyZodObject;
};

export function validate(shape: SchemaShape) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (shape.body) {
        const parsed = shape.body.parse(req.body);
        (req as any).body = parsed;
      }
      if (shape.query) {
        const parsed = shape.query.parse(req.query);
        (req as any).query = parsed;
      }
      if (shape.params) {
        const parsed = shape.params.parse(req.params);
        (req as any).params = parsed;
      }
      next();
    } catch (e) {
      if (e instanceof ZodError) {
        return next(e);
      }
      next(e as any);
    }
  };
}

