import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { App, Component, createHeimdall } from '@omerg864/heimdall';
import type { VidarOptions } from '@omerg864/vidar';
import type { Configuration } from '../../config/configuration';
import type { Email } from './emails';

/** Emails to users and Slack messages to the developers, through Heimdall, which prints them in development. */
@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);
  private readonly heimdall;

  constructor(config: ConfigService<Configuration, true>) {
    this.heimdall = createHeimdall({
      app: App.GiftCards,
      component: Component.Server,
      environment: config.get('ENVIRONMENT', { infer: true }),
      apiKey: config.get('HEIMDALL_API_KEY', { infer: true }),
      onError: (error) => this.logger.error(error.message),
    });
  }

  /** True once the email is accepted. Takes 2 seconds at most and never fails. */
  sendEmail(email: Email): Promise<boolean> {
    return this.heimdall.email.send(email);
  }

  async tellDevelopers(text: string): Promise<void> {
    await this.heimdall.slack.send(text);
  }

  /** How Vidar sends its emails, and where its problems go. */
  forVidar(): Pick<VidarOptions, 'heimdall' | 'onError'> {
    return {
      heimdall: this.heimdall,
      // Vidar has already removed addresses and links.
      onError: async (error) => {
        this.logger.error(error.message);
        await this.heimdall.captureError(error, { category: 'vidar' });
      },
    };
  }
}
