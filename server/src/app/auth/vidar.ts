import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  HttpException,
  type INestApplication,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getConnectionToken } from '@nestjs/mongoose';
import { App, Caller, createVidar } from '@omerg864/vidar';
import type { Connection } from 'mongoose';
import type { Configuration } from '../../config/configuration';
import { EventsService } from '../events/events.service';
import { MessagesService } from '../messages/messages.service';
import { AccountService } from '../user/account.service';

/** Who sends a request, after `LoggedIn`. */
export type LoggedInUser = {
  id: string;
  /** Only when Odin is logged in as this user. */
  impersonatedBy?: typeof Caller.Odin;
};

function createAuth(app: INestApplication) {
  const config = app.get<ConfigService<Configuration, true>>(ConfigService);
  const get = <K extends keyof Configuration>(name: K) =>
    config.get(name, { infer: true });
  const events = app.get(EventsService);
  const accounts = app.get(AccountService);
  const connection = app.get<Connection>(getConnectionToken());
  const website = get('CLIENT_URL');
  const clientId = get('GOOGLE_CLIENT_ID');
  const clientSecret = get('GOOGLE_CLIENT_SECRET');
  const odinKey = get('ODIN_KEY');

  return createVidar({
    app: App.GiftCards,
    environment: get('ENVIRONMENT'),
    url: get('SERVER_URL'),
    secret: get('VIDAR_SECRET'),
    database: async () => (await connection.asPromise()).db,
    users: { fields: { emailVerified: 'isVerified' } },
    trustedOrigins: [website],
    pages: {
      resetPassword: `${website}/reset-password`,
      emailVerified: `${website}/verified`,
    },
    // The website and the API are on different domains.
    tokens: 'header',
    login: {
      google: clientId && clientSecret ? { clientId, clientSecret } : undefined,
    },
    ...app.get(MessagesService).forVidar(),
    async onSignup(user, method) {
      events.signedUp(user.id, method);
      await accounts.complete(user);
    },
    onVerified: (user) => events.verified(user.id),
    async onSignin(user, method, { userAgent }) {
      await Promise.all([
        events.signedIn(user.id, method),
        accounts.noticeDevice(user, userAgent),
      ]);
    },
    ipHeader: get('VISITOR_IP_HEADER'),
    // Lets Odin manage the users, and log in as one in one tab for 30 minutes. See `OnlyTheUser`.
    odinKey,
    odinLogin: odinKey ? { page: `${website}/odin-login` } : undefined,
  });
}

let auth: ReturnType<typeof createAuth> | undefined;
const started = () => {
  if (!auth) throw new Error('Vidar has not started');
  return auth;
};

/** Starts Vidar, and returns its handler. Call it before the app takes requests. */
export function startAuth(app: INestApplication) {
  auth = createAuth(app);
  return auth.handler;
}

/** Removes a user with their logins. What the app keeps about them goes first. See `AccountService`. */
export const deleteLogin = (userId: string) => started().deleteUser(userId);

/** For `@UseGuards`. After it, `req.user` is a `LoggedInUser`. */
@Injectable()
export class LoggedIn implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await started().guards.allow(Caller.User).canActivate(context);
    } catch (error) {
      // NestJS logs other errors as its own failures, and someone who is not logged in is not one.
      const { statusCode, message } = error as {
        statusCode?: number;
        message: string;
      };
      throw statusCode
        ? new HttpException({ statusCode, message }, statusCode)
        : error;
    }
  }
}

/**
 * After `LoggedIn`, for what would last longer than a login from Odin, or lock the user out.
 * Vidar closes its own routes, such as the one for the password, in the same way.
 */
@Injectable()
export class OnlyTheUser implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user: LoggedInUser }>();
    if (user.impersonatedBy) {
      throw new ForbiddenException(
        'Only the user can do this, and not a login from Odin.',
      );
    }
    return true;
  }
}
