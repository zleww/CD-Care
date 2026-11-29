import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, type ErrorBody } from './errors';

export function json<T>(body: T, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    const body: ErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    };
    const res = json(body, err.status);
    if (err.retryAfterSeconds) {
      res.headers.set('Retry-After', String(err.retryAfterSeconds));
    }
    return res;
  }
  // Log the type only. Request bodies may hold passwords or PII.
  console.error('unhandled error', (err as Error)?.name ?? 'unknown');
  const body: ErrorBody = {
    error: { code: 'internal', message: 'Something went wrong.' },
  };
  return json(body, 500);
}

export async function parseJson<S extends z.ZodType>(
  request: NextRequest,
  schema: S,
): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppError(400, 'validation_error', 'Body must be JSON.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      400,
      'validation_error',
      'Some fields are invalid.',
      z.flattenError(parsed.error).fieldErrors,
    );
  }
  return parsed.data;
}

// Blocks cross-site form posts. Browsers always send Origin on POST.
export function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new AppError(403, 'bad_origin', 'Request origin not allowed.');
  }
}

// First hop of X-Forwarded-For. Only trustworthy behind a proxy that
// overwrites the header (Vercel does). Falls back to one shared bucket.
export function clientIp(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  return fwd?.split(',')[0]?.trim() || 'unknown';
}

// Required Idempotency-Key header for retry-safe writes.
export function idempotencyKey(request: NextRequest): string {
  const key = request.headers.get('idempotency-key') ?? '';
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(key)) {
    throw new AppError(400, 'validation_error',
      'Send an Idempotency-Key header (8 to 128 characters).');
  }
  return key;
}
