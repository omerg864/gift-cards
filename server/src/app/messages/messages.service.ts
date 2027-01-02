import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  App,
  Component,
  createHeimdall,
  Environment,
} from '@omerg864/heimdall';
import type { VidarOptions } from '@omerg864/vidar';
import type { Configuration } from '../../config/configuration';
import type { Email } from './emails';

/** Emails to users and Slack messages to the developers, through Heimdall. */
@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);
  private readonly heimdall;
  /** On a developer's computer, where emails are printed instead of sent. */
  private readonly prints: boolean;

  constructor(config: ConfigService<Configuration, true>) {
    const environment = config.get('ENVIRONMENT', { infer: true });
    this.prints = environment === Environment.Development;
    this.heimdall = createHeimdall({
      app: App.GiftCards,
      component: Component.Server,
      environment,
      apiKey: config.get('HEIMDALL_API_KEY', { infer: true }),
      onError: (error) => this.logger.error(error.message),
    });
  }

  /** True once the email is accepted. Takes 2 seconds at most and never fails. */
  sendEmail(email: Email): Promise<boolean> {
    if (!this.prints) return this.heimdall.email.send(email);
    this.print(email);
    return Promise.resolve(true);
  }

  async tellDevelopers(text: string): Promise<void> {
    if (this.prints) this.logger.warn(text);
    else await this.heimdall.slack.send(text);
  }

  /** How Vidar sends its emails, and where its problems go. */
  forVidar(): Pick<VidarOptions, 'sendEmail' | 'heimdall' | 'onError'> {
    if (this.prints) return { sendEmail: (email) => this.print(email) };
    return {
      heimdall: this.heimdall,
      // Vidar has already removed addresses and links.
      onError: async (error) => {
        this.logger.error(error.message);
        await this.heimdall.captureError(error, { category: 'vidar' });
      },
    };
  }

  private print({ to, subject, text }: Email): void {
    console.log(`\nEmail to ${to}: ${subject}\n${text}\n`);
  }
}
