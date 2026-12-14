import type { Response } from 'express';
import type { Meta } from '@lovaura/contracts';

/** Success envelope: `{ data, meta? }`. */
export function sendData<T>(res: Response, data: T, options: { status?: number; meta?: Meta } = {}): void {
  res.status(options.status ?? 200).json(options.meta === undefined ? { data } : { data, meta: options.meta });
}

/** 204 with an empty body (no JSON, no content type). */
export function sendNoContent(res: Response): void {
  res.status(204).end();
}
