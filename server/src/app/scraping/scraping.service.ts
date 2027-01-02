import { Injectable, Logger } from '@nestjs/common';
import axios, { type AxiosRequestConfig } from 'axios';
import * as randomUseragent from 'random-useragent';
import { v4 as uuidv4 } from 'uuid';
import { getDarkerColor } from '../../lib/colors';
import { SupplierModel } from '../supplier/schemas/supplier.schema';
import { SupplierService } from '../supplier/supplier.service';
import {
  buyMeGiftCardsList,
  dreamCardList,
  loveCardGiftCardsList,
  maxGiftCardList,
  swishCardsList,
  theGoldCardList,
} from './constants';
import { readDreamCard, readLoveCard, readSwish } from './readers';

interface ScraperOptions {
  retryCount: number;
  cacheTtl: number; // in milliseconds
  /** When all the lists of one company must be done. */
  deadline: AbortSignal;
}

interface CachedResult {
  data: any[];
  expires: number;
}

/** Each `scrape` gives the names of the lists it could not update. */
@Injectable()
export class ScrapingService {
  private readonly logger = new Logger(ScrapingService.name);
  private cache: Record<string, CachedResult> = {};
  /** How long to wait for one list, in milliseconds. Twice this must be well under the 10 seconds that a live request may take. */
  patience = 3_500;
  private readonly defaultUserAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36';

  constructor(private readonly supplierService: SupplierService) {}

  /** Tries again when the site fails, and gives up when it stays silent. */
  private async fetch<T>(
    url: string,
    { retryCount, deadline }: ScraperOptions,
    config: AxiosRequestConfig = {},
  ): Promise<T> {
    const signal = AbortSignal.any([
      deadline,
      AbortSignal.timeout(this.patience),
    ]);
    for (let i = 0; i < retryCount && !signal.aborted; i++) {
      try {
        const userAgent = randomUseragent.getRandom() || this.defaultUserAgent;
        const response = await axios.get<T>(url, {
          ...config,
          headers: { 'User-Agent': userAgent, ...config.headers },
          signal,
        });
        return response.data;
      } catch (err) {
        this.logger.warn(
          `Retry ${i + 1} failed for ${url}: ${(err as Error).message}`,
        );
      }
    }
    throw new Error(
      `${signal.aborted ? 'No answer in time' : 'Failed to fetch'}: ${url}`,
    );
  }

  private options(): ScraperOptions {
    return {
      retryCount: 3,
      cacheTtl: 1000 * 60 * 10,
      deadline: AbortSignal.timeout(2 * this.patience),
    };
  }

  private fetchHtml(url: string, options: ScraperOptions): Promise<string> {
    return this.fetch<string>(url, options);
  }

  private fetchJson(url: string, options: ScraperOptions): Promise<any> {
    return this.fetch<any>(url, options, {
      headers: { Accept: 'application/json' },
    });
  }

  private getCached(url: string): any[] | null {
    const entry = this.cache[url];
    if (entry && entry.expires > Date.now()) {
      return entry.data;
    }
    return null;
  }

  private setCache(url: string, data: any[], ttl: number) {
    this.cache[url] = {
      data,
      expires: Date.now() + ttl,
    };
  }

  // --- BUYME SCRAPER ---
  async scrapeBuyMe(): Promise<string[]> {
    const suppliers: Partial<SupplierModel>[] = [];
    const failed: string[] = [];
    const options = this.options();

    for (const giftCard of buyMeGiftCardsList) {
      try {
        const cached = this.getCached(giftCard.url);
        let stores = [];

        if (cached) {
          stores = cached;
        } else {
          const json = await this.fetchJson(giftCard.url, options);
          if (Array.isArray(json.brands)) {
            stores = json.brands.map((item: any) => ({
              store_id: item.id || uuidv4(),
              name: item.title?.trim() ?? 'Unknown',
              image: item.logo
                ? `https://buyme.co.il/files/${item.logo}`
                : undefined,
              address: item.googleMapAddr,
              description: item.smallPrint,
              website: item.siteLink,
              phone: item.phone,
            }));
          }
          // The site has probably changed. The list from before is better than none.
          if (stores.length === 0) throw new Error('The list is empty');
          this.setCache(giftCard.url, stores, options.cacheTtl);
        }

        suppliers.push({
          name: giftCard.name,
          stores,
          description: 'Buy Me',
          logo: 'https://buyme.co.il/files/siteNewLogo17573670.jpg?v=1743667959',
          fromColor: '#ffc400',
          toColor: getDarkerColor('#ffc400'),
          cardTypes: ['digital'],
        });
      } catch (error) {
        this.logger.error(`Error scraping ${giftCard.name}`, error);
        failed.push(giftCard.name);
      }
    }

    if (suppliers.length > 0) {
      await this.supplierService.upsertMany(suppliers as any);
    }
    return failed;
  }

  // --- LOVE CARD SCRAPER ---
  async scrapeLoveCard(): Promise<string[]> {
    const suppliers: Partial<SupplierModel>[] = [];
    const failed: string[] = [];
    const options = this.options();

    for (const giftCard of loveCardGiftCardsList) {
      try {
        const cached = this.getCached(giftCard.url);
        let stores = [];

        if (cached) {
          stores = cached;
        } else {
          const html = await this.fetchHtml(giftCard.url, options);
          stores = readLoveCard(html).map((name) => ({
            store_id: uuidv4(),
            name,
          }));
          // The site has probably changed. The list from before is better than none.
          if (stores.length === 0) throw new Error('The list is empty');
          this.setCache(giftCard.url, stores, options.cacheTtl);
        }

        suppliers.push({
          name: giftCard.name,
          stores,
          description: 'Love Card',
          logo: 'https://img.ice.co.il/giflib/news/rsPhoto/sz_193/rsz_615_346_lovegiftcard870_190818.jpg',
          fromColor: '#383838',
          toColor: getDarkerColor('#383838'),
          cardTypes: ['digital', 'physical'],
        });
      } catch (error) {
        this.logger.error(`Error scraping ${giftCard.name}`, error);
        failed.push(giftCard.name);
      }
    }

    if (suppliers.length > 0) {
      await this.supplierService.upsertMany(suppliers as any);
    }
    return failed;
  }

  // --- GOLD CARD ---
  async scrapeTheGoldCard(): Promise<string[]> {
    const suppliers: Partial<SupplierModel>[] = [];
    const failed: string[] = [];
    const options = this.options();

    for (const giftCard of theGoldCardList) {
      try {
        const cached = this.getCached(giftCard.url);
        let stores = [];

        if (cached) {
          stores = cached;
        } else {
          const json: any = await this.fetchJson(giftCard.url, options);
          if (
            json.content &&
            json.isSucceeded &&
            json.content.data?.networkingCubes &&
            Array.isArray(json.content.data.networkingCubes)
          ) {
            stores = json.content.data.networkingCubes.map((item: any) => ({
              store_id: `${item.id}`,
              name: [item.name, item.nameInAnotherLanguage]
                .map((name: string | null) => name?.trim())
                .filter(Boolean)
                .join(' - '),
              image: item.icon
                ? `https://media.shufersal.co.il/umbracoMedia/prod${item.icon.url}`
                : undefined,
              address: item.address,
              website: item.websilteLink?.[0]?.url,
              phone: item.phone,
            }));
          }
          // The site has probably changed. The list from before is better than none.
          if (stores.length === 0) throw new Error('The list is empty');
          this.setCache(giftCard.url, stores, options.cacheTtl);
        }

        suppliers.push({
          name: giftCard.name,
          stores,
          description: 'by Shufersal',
          logo: 'https://tavhazahav.shufersal.co.il/tavhazahav/assets/images/logo-zahavt.png',
          fromColor: '#F00000',
          toColor: '#C84664',
          cardTypes: ['digital', 'physical'],
        });
      } catch (error) {
        this.logger.error(`Error scraping ${giftCard.name}`, error);
        failed.push(giftCard.name);
      }
    }
    if (suppliers.length > 0) {
      await this.supplierService.upsertMany(suppliers as any);
    }
    return failed;
  }

  // --- SWISH, WHICH WAS NOFSHONIT ---
  async scrapeSwish(): Promise<string[]> {
    const suppliers: Partial<SupplierModel>[] = [];
    const failed: string[] = [];
    const options = this.options();

    // At the same time, because the pages are big.
    const read = async (giftCard: (typeof swishCardsList)[number]) => {
      try {
        const cached = this.getCached(giftCard.url);
        let stores = [];

        if (cached) {
          stores = cached;
        } else {
          const html = await this.fetchHtml(giftCard.url, options);
          stores = readSwish(html);
          // The site has probably changed. The list from before is better than none.
          if (stores.length === 0) throw new Error('The list is empty');
          this.setCache(giftCard.url, stores, options.cacheTtl);
        }

        suppliers.push({
          name: giftCard.name,
          stores,
          description: 'Nofshonit (נופשונית)',
          logo: 'https://pics.k4a.co.il/share/Swish/logos/Swish.svg',
          fromColor: '#C8F0F2',
          toColor: '#50BEBE',
          cardTypes: ['digital', 'physical'],
        });
      } catch (error) {
        this.logger.error(`Error scraping ${giftCard.name}`, error);
        failed.push(giftCard.name);
      }
    };
    await Promise.all(swishCardsList.map(read));
    if (suppliers.length > 0) {
      await this.supplierService.upsertMany(suppliers as any);
    }
    return failed;
  }

  // --- DREAM CARD ---
  async scrapeDreamCard(): Promise<string[]> {
    const suppliers: Partial<SupplierModel>[] = [];
    const failed: string[] = [];
    const options = this.options();

    for (const giftCard of dreamCardList) {
      try {
        const cached = this.getCached(giftCard.url);
        let stores: { name: string; image: string; store_id: string }[] = [];

        if (cached) {
          stores = cached;
        } else {
          const html = await this.fetchHtml(giftCard.url, options);
          stores = readDreamCard(html, giftCard.url).map((store) => ({
            ...store,
            store_id: uuidv4(),
          }));
          // The site has probably changed. The list from before is better than none.
          if (stores.length === 0) throw new Error('The list is empty');
          this.setCache(giftCard.url, stores, options.cacheTtl);
        }

        suppliers.push({
          name: giftCard.name,
          stores,
          logo: 'https://www.dreamcard.co.il/media/4fjplvy4/dreamcardlogo.jpg',
          fromColor: '#D8039F',
          toColor: '#C841BE',
          cardTypes: ['digital', 'physical'],
        });
      } catch (error) {
        this.logger.error(`Error scraping ${giftCard.name}`, error);
        failed.push(giftCard.name);
      }
    }
    if (suppliers.length > 0) {
      await this.supplierService.upsertMany(suppliers as any);
    }
    return failed;
  }

  private async fetchPdf(
    url: string,
    options: ScraperOptions,
  ): Promise<Buffer> {
    return Buffer.from(
      await this.fetch<ArrayBuffer>(url, options, {
        responseType: 'arraybuffer',
      }),
    );
  }

  async scrapeMaxGiftCard(): Promise<string[]> {
    const suppliers: Partial<SupplierModel>[] = [];
    const failed: string[] = [];
    const options = this.options();

    for (const giftCard of maxGiftCardList) {
      try {
        const cached = this.getCached(giftCard.url);
        let stores = [];

        if (cached) {
          stores = cached;
        } else {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const pdf = await this.fetchPdf(giftCard.url, options);
          // const data = await (PDFParser as any)(pdf);

          stores = [
            { name: 'INTIMA' },
            { name: 'POLGAT' },
            { name: 'FOOT LOCKER' },
            { name: 'TERMINAL X' },
            { name: 'GOLF Kids&Baby' },
            { name: 'GOLF&Co' },
            { name: 'GOLF' },
            { name: 'Aerie' },
            { name: 'FOX' },
            { name: 'FOX Home' },
            { name: 'AMERICAN EAGLE' },
            { name: 'QUIKSILVER' },
            { name: 'BOARDRIDERS' },
            { name: 'ROXY' },
            { name: 'THE CHILDRENS PLACE' },
            { name: 'BILLABONG' },
            { name: 'YANGA' },
            { name: 'LALINE' },
            { name: 'שילב' },
            { name: 'מיננה' },
            { name: 'עמנואל' },
            { name: 'Converse' },
            { name: 'sunglass hut' },
            { name: 'עדיקה' },
            { name: 'LAVAN' },
            { name: 'Asics' },
            { name: 'BIRKENSTOCK' },
            { name: 'המשביר לצרכן' },
            { name: "Original's" },
            { name: 'FACTORY 54' },
            { name: 'Michael Kors' },
            { name: 'HUGO' },
            { name: 'ICE CUBE' },
            { name: 'H&O' },
            { name: 'Kitan' },
            { name: 'Armani Exchange' },
            { name: 'FRED PERRY' },
            { name: 'LEVIS' },
            { name: 'PAUL&SHARK' },
            { name: 'TOMMY HILFIGER' },
            { name: 'PUMA' },
            { name: 'PETIT BATEAU' },
            { name: 'LACOSTE' },
            { name: 'Calvin Klein' },
            { name: 'DIESEL' },
            { name: 'סטימצקי' },
            { name: 'American Comfort' },
            { name: 'עמינח' },
            { name: 'Good Night' },
            { name: 'Desigual' },
            { name: 'LONGCHAMP' },
            { name: 'Superdry' },
            { name: 'TOUS' },
            { name: 'SABON' },
            { name: 'ACE' },
            { name: 'AUTODEPOT' },
            { name: 'מגה ספורט' },
            { name: 'מגה קידס' },
            { name: 'סינמה סיטי' },
            { name: 'DAPHNA LEVINSON' },
            { name: 'NAUTICA' },
            { name: 'REPLAY' },
            { name: 'INTER JEANS' },
            { name: 'STEVE MADDEN' },
            { name: 'לונה פארק' },
            { name: 'הום סנטר' },
            { name: 'LADY COMFORT' },
            { name: 'קפה נטו' },
            { name: 'PERSONAL TRAINERS' },
            { name: 'מלונות אסטרל' },
            { name: 'מלכת שבא' },
            { name: 'BLIK' },
            { name: 'HOME STYLE' },
            { name: 'א.ל.מ' },
            { name: 'ARTIKIM TLV' },
            { name: 'IJUMP' },
            { name: 'HAVAIANAS' },
            { name: 'IL MAKIAGE' },
            { name: 'SKECHERS' },
            { name: "מלונות ג'יקוב" },
            { name: 'עצמלה' },
            { name: 'שקם אלקטריק' },
            { name: 'הבורסה לתכשיטים' },
            { name: 'מוצצים' },
          ].map((s) => ({ ...s, store_id: uuidv4(), image: '' }));
          // The site has probably changed. The list from before is better than none.
          if (stores.length === 0) throw new Error('The list is empty');
          this.setCache(giftCard.url, stores, options.cacheTtl);
        }

        suppliers.push({
          name: giftCard.name,
          stores,
          logo: 'https://max.co.il/files/miscellaneous/max_gift_card.png',
          fromColor: '#e01235',
          toColor: '#304562',
          cardTypes: ['digital', 'physical'],
        });
      } catch (error) {
        this.logger.error(`Error scraping ${giftCard.name}`, error);
        failed.push(giftCard.name);
      }
    }
    if (suppliers.length > 0) {
      await this.supplierService.upsertMany(suppliers as any);
    }
    return failed;
  }

  /** All but the gold card, which has a command of its own: `npm run gold-card`. */
  async scrapeAll(): Promise<string[]> {
    this.logger.log('Scraping all providers...');
    const failed = await Promise.all([
      this.scrapeBuyMe(),
      this.scrapeLoveCard(),
      this.scrapeSwish(),
      this.scrapeDreamCard(),
      this.scrapeMaxGiftCard(),
    ]);
    return failed.flat();
  }
}
