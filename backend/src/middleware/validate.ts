import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { AppError } from '../utils/AppError';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        next(
          new AppError(
            'Validation failed',
            400,
            'VALIDATION_ERROR',
            err.errors.map((e) => ({
              field: e.path.join('.'),
              message: e.message
            }))
          )
        );
        return;
      }
      next(err);
    }
  };
}
