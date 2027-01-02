import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ReminderMonths } from '@omerg864/bifrost';
import { chunk } from 'lodash';
import { Model, Types } from 'mongoose';
import type { Configuration } from '../../config/configuration';
import { dayOf } from '../../lib/utils/date.utils';
import { CardDocument, CardModel } from '../card/schemas/card.schema';
import { EventsService } from '../events/events.service';
import { expiryReminder } from '../messages/emails';
import { MessagesService } from '../messages/messages.service';
import { SettingsService } from '../settings/settings.service';
import { UserDocument, UserModel } from '../user/schemas/user.schema';

type Dated = {
  /** Text, or a date on cards from the first version of the app. */
  expiry?: unknown;
  notified1Month?: boolean;
  notified2Month?: boolean;
};
type StoredCard = Dated & { _id: Types.ObjectId; user: unknown; name: string };

/** The setting that turns a reminder off, and the mark on a card that got it. */
const FIELDS = {
  [ReminderMonths.One]: {
    setting: 'email1MonthNotification',
    mark: 'notified1Month',
  },
  [ReminderMonths.Two]: {
    setting: 'email2MonthNotification',
    mark: 'notified2Month',
  },
} as const;
/** How many emails to send at the same time. */
const AT_ONCE = 10;

/** The same day some months later, or the last day of that month when it is shorter. */
function addMonths(date: Date, months: number): Date {
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth() + months];
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

/** The reminder that a card should get now, if any. */
export function reminderFor(
  card: Dated,
  now: Date,
): { months: ReminderMonths; expires: Date } | undefined {
  const day = dayOf(card.expiry);
  if (!day || day < dayOf(now)!) return undefined;
  const months = [ReminderMonths.One, ReminderMonths.Two].find(
    (months) => day <= dayOf(addMonths(now, months))!,
  );
  return months && !card[FIELDS[months].mark]
    ? { months, expires: new Date(day) }
    : undefined;
}

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    @InjectModel(CardModel.name) private cardModel: Model<CardDocument>,
    @InjectModel(UserModel.name) private userModel: Model<UserDocument>,
    private readonly settings: SettingsService,
    private readonly messages: MessagesService,
    private readonly events: EventsService,
    private readonly config: ConfigService<Configuration, true>,
  ) {}

  /** How many reminders would be sent now. Sends nothing. */
  async count(): Promise<{ cards: number; users: number }> {
    const due = await this.findDue();
    return {
      cards: due.length,
      users: new Set(due.map(({ to }) => to)).size,
    };
  }

  /** Reminds users of cards that expire soon. One that could not be sent is tried again next time. */
  async send(): Promise<{ sent: number; failed: number }> {
    const due = await this.findDue();
    const website = this.config.get('CLIENT_URL', { infer: true });
    let sent = 0;
    for (const group of chunk(due, AT_ONCE)) {
      await Promise.all(
        group.map(async ({ card, userId, to, months, expires }) => {
          const email = expiryReminder(
            to,
            { name: card.name, expires },
            months,
            website,
          );
          if (!(await this.messages.sendEmail(email))) return;
          sent += 1;
          // Before anything else, so that nobody gets it twice.
          await this.cardModel.updateOne(
            { _id: card._id },
            { [FIELDS[months].mark]: true },
          );
          await this.events.reminderSent(userId, card._id.toString(), months);
        }),
      );
    }
    const failed = due.length - sent;
    this.logger.log(`Reminders sent: ${sent}, failed: ${failed}`);
    return { sent, failed };
  }

  private async findDue() {
    const now = new Date();
    // As they are stored, because Mongoose would turn a date into text.
    const cards = await this.cardModel
      .find({ expiry: { $nin: [null, ''] } } as object)
      .select('user name expiry notified1Month notified2Month')
      .lean<StoredCard[]>();
    const waiting = cards.flatMap((card) => {
      const reminder = reminderFor(card, now);
      return reminder ? [{ card, userId: String(card.user), ...reminder }] : [];
    });
    if (waiting.length === 0) return [];

    const [users, settings] = await Promise.all([
      this.userModel.find({
        _id: { $in: waiting.map(({ userId }) => userId) },
        // Anyone can sign up with someone else's address.
        isVerified: true,
      }),
      this.settings.findAll(),
    ]);
    const emails = new Map(
      users.map((user) => [user.id as string, user.email]),
    );
    const choices = new Map(settings.map((one) => [String(one.user), one]));
    return waiting.flatMap((reminder) => {
      const to = emails.get(reminder.userId);
      // Someone without settings gets the reminders.
      const wanted =
        choices.get(reminder.userId)?.[FIELDS[reminder.months].setting] !==
        false;
      return to && wanted ? [{ ...reminder, to }] : [];
    });
  }
}
