import {
  type CanActivate,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

/** With `.overrideGuard(LoggedIn).useValue(believesHeader)`: who is logged in, for tests without Vidar. */
export const AS_USER = 'x-test-user';
export const believesHeader: CanActivate = {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: { id: string };
    }>();
    const id = req.headers[AS_USER];
    if (!id) throw new UnauthorizedException();
    req.user = { id };
    return true;
  },
};
