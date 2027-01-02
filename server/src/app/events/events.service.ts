import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  App,
  createBifrost,
  GiftCardsEvent,
  ReminderMonths,
  SignupMethod,
} from '@omerg864/bifrost';
import type { Configuration } from '../../config/configuration';
import type { LoggedInUser } from '../auth/vidar';
import { goOn } from '../auth/unfinished';

/** Vidar's own list of ways also has usernames, which this app does not use. */
const methodOf = (method: string) =>
  method === SignupMethod.Google ? SignupMethod.Google : SignupMethod.Email;

/**
 * What happens in the app, for BigQuery. Only IDs, never what is on a card. Always `await` it after saving: it
 * takes 2 seconds at most and never fails.
 */
@Injectable()
export class EventsService {
  private readonly bifrost;

  constructor(config: ConfigService<Configuration, true>) {
    const logger = new Logger(EventsService.name);
    this.bifrost = createBifrost({
      app: App.GiftCards,
      environment: config.get('ENVIRONMENT', { infer: true }),
      // Without one, nothing is sent.
      apiKey: config.get('BIFROST_API_KEY', { infer: true }),
      onError: (error) => logger.error(error.message),
    });
  }

  /** Next to the signup's email and not before it. `steadyReply` waits for it. */
  signedUp(userId: string, method: string): void {
    goOn(
      this.bifrost.track(GiftCardsEvent.UserSignedUp, {
        userId,
        properties: { method: methodOf(method) },
      }),
    );
  }

  verified(userId: string): Promise<void> {
    return this.bifrost.track(GiftCardsEvent.UserVerified, {
      userId,
      properties: {},
    });
  }

  signedIn(userId: string, method: string): Promise<void> {
    return this.bifrost.track(GiftCardsEvent.UserSignedIn, {
      userId,
      properties: { method: methodOf(method) },
    });
  }

  cardCreated(user: LoggedInUser, cardId: string) {
    return this.card(GiftCardsEvent.CardCreated, user, cardId);
  }

  cardUpdated(user: LoggedInUser, cardId: string) {
    return this.card(GiftCardsEvent.CardUpdated, user, cardId);
  }

  cardDeleted(user: LoggedInUser, cardId: string) {
    return this.card(GiftCardsEvent.CardDeleted, user, cardId);
  }

  async supplierCreated(user: LoggedInUser, supplierId: string): Promise<void> {
    if (user.impersonatedBy) return;
    await this.bifrost.track(GiftCardsEvent.SupplierCreated, {
      userId: user.id,
      properties: { supplierId },
    });
  }

  reminderSent(userId: string, cardId: string, months: ReminderMonths) {
    return this.bifrost.track(GiftCardsEvent.ExpiryReminderSent, {
      userId,
      properties: { cardId, months },
    });
  }

  private async card(
    name:
      | typeof GiftCardsEvent.CardCreated
      | typeof GiftCardsEvent.CardUpdated
      | typeof GiftCardsEvent.CardDeleted,
    user: LoggedInUser,
    cardId: string,
  ): Promise<void> {
    // When Odin is logged in as the user, it was not the user.
    if (user.impersonatedBy) return;
    await this.bifrost.track(name, { userId: user.id, properties: { cardId } });
  }
}
