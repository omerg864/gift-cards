import type { NextFunction, Request, Response } from 'express';
import { allFinished } from './unfinished';

/** Heimdall and Bifrost take 2 seconds at most. The rest is for the database. */
const PERIOD_MS = 2_500;
/** Routes that do more when the account exists, or when it is new. */
const ROUTES =
  /\/(request-password-reset|send-verification-email|sign-up\/email)/;

/** How much longer to wait after work of `took` milliseconds. Work that takes too long waits for the next period. */
export function waitFor(took: number): number {
  return Math.max(1, Math.ceil(took / PERIOD_MS)) * PERIOD_MS - took;
}

/**
 * Makes these routes always take the same time. They wait for the email or event, because a serverless host may
 * stop after the reply, and that wait would show who has an account.
 */
export function steadyReply(req: Request, res: Response, next: NextFunction) {
  if (!ROUTES.test(req.path)) return next();
  let started = performance.now();
  // From the last byte on. Otherwise someone could send it late, after the wait is already over.
  req.once('end', () => {
    started = performance.now();
  });
  const write = res.write.bind(res) as (...args: unknown[]) => boolean;
  const end = res.end.bind(res) as (...args: unknown[]) => Response;
  // Also the first part of the reply, which would already show that the work is done.
  const held: unknown[][] = [];
  res.write = (...args: unknown[]) => held.push(args) > 0;
  res.end = ((...args: unknown[]) => {
    void allFinished().then(() =>
      setTimeout(
        () => {
          for (const part of held) write(...part);
          end(...args);
        },
        waitFor(performance.now() - started),
      ),
    );
    return res;
  }) as Response['end'];
  next();
}
