import { Injectable, Logger } from '@nestjs/common';
import { MessagesService } from '../messages/messages.service';
import { ScrapingService } from '../scraping/scraping.service';

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly scraping: ScrapingService,
    private readonly messages: MessagesService,
  ) {}

  triggerScraping() {
    return this.run('All shop lists', () => this.scraping.scrapeAll());
  }

  triggerBuyMeScraping() {
    return this.run('BuyMe', () => this.scraping.scrapeBuyMe());
  }

  triggerLoveCardScraping() {
    return this.run('LoveCard', () => this.scraping.scrapeLoveCard());
  }

  triggerGoldCardScraping() {
    return this.run('TheGoldCard', () => this.scraping.scrapeTheGoldCard());
  }

  triggerNofshonitScraping() {
    return this.run('Nofshonit', () => this.scraping.scrapeNofshonit());
  }

  triggerDreamCardScraping() {
    return this.run('DreamCard', () => this.scraping.scrapeDreamCard());
  }

  triggerMaxScraping() {
    return this.run('MaxGiftCard', () => this.scraping.scrapeMaxGiftCard());
  }

  /** `scrape` gives the names of the lists that failed. One message for all of them. */
  private async run(name: string, scrape: () => Promise<string[]>) {
    this.logger.log(`Updating: ${name}`);
    const failed = await scrape();
    if (failed.length > 0) {
      await this.messages.tellDevelopers(
        `⚠️ Could not update these shop lists: ${failed.join(', ')}. The old lists stay.`,
      );
    }
    return { success: true, message: `${name}: done`, failed };
  }
}
