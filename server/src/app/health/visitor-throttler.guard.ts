import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/** Counts requests by the visitor's address. */
@Injectable()
export class VisitorThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: {
    ip: string;
    headers: Record<string, string | undefined>;
  }): Promise<string> {
    // Vercel replaces this header, so there it is real. Elsewhere anyone could make it up.
    const address = process.env.VERCEL && req.headers['x-forwarded-for'];
    return Promise.resolve(address || req.ip);
  }
}
