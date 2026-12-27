import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** Only lets users reach their own account: `:id` must be theirs. Goes after JwtAuthGuard. */
@Injectable()
export class SelfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, params } = context.switchToHttp().getRequest<{
      user?: { id?: string };
      params: { id?: string };
    }>();
    if (!user?.id || user.id !== params.id) {
      throw new ForbiddenException('This is not your account');
    }
    return true;
  }
}
