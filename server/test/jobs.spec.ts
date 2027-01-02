import { Types } from 'mongoose';
import axios from 'axios';
import {
  buyMeGiftCardsList,
  swishCardsList,
} from '../src/app/scraping/constants';
import { ScrapingService } from '../src/app/scraping/scraping.service';
import { updateGoldCard } from '../src/gold-card';
import { type StartedOnline, startOnline } from './start-online';

let on: StartedOnline;
beforeAll(async () => {
  on = await startOnline();
}, 60_000);
afterAll(() => on?.stop());
beforeEach(() => on.reset());

describe('the daily reminders', () => {
  const day = 86_400_000;
  const inDays = (days: number) =>
    new Date(Date.now() + days * day).toISOString().slice(0, 10);
  const addCard = async (user: string, name: string, expiry: unknown) => {
    const { insertedId } = await on.database.collection('cards').insertOne({
      user: new Types.ObjectId(user),
      supplier: new Types.ObjectId(),
      name,
      amount: 5,
      currency: 'ILS',
      expiry,
    });
    return insertedId.toString();
  };
  const remind = async () =>
    (await on.job('monthly-email').expect(200)).body as {
      sent: number;
      failed: number;
    };
  beforeEach(() => on.database.collection('cards').deleteMany({}));

  it('needs the key', async () => {
    await on.send('get', '/jobs/monthly-email').expect(401);
  });

  it('reminds once about each card that is about to expire', async () => {
    const user = await on.newUser('reminded');
    const soon = await addCard(user.id, '<b>Shoes</b>', inDays(14));
    const later = await addCard(user.id, 'Books', new Date(inDays(45)));
    await addCard(user.id, 'Expired', inDays(-2));
    await addCard(user.id, 'Far', inDays(200));
    on.google.clear();

    const check = await on.job('monthly-email?check=true').expect(200);
    expect(check.body).toEqual({ cards: 2, users: 1 });
    expect(on.google.emails).toEqual([]);

    expect(await remind()).toEqual({ sent: 2, failed: 0 });
    const emails = on.sentTo(user.email);
    expect(emails.map(({ subject }) => subject).sort()).toEqual([
      'Your gift card "<b>Shoes</b>" expires in less than a month',
      'Your gift card "Books" expires in less than two months',
    ]);
    expect(emails.map(({ html }) => html).join()).not.toContain('<b>');
    expect(on.events()).toEqual(
      expect.arrayContaining([
        ['expiry_reminder_sent', { cardId: soon, months: 1 }],
        ['expiry_reminder_sent', { cardId: later, months: 2 }],
      ]),
    );
    expect(await remind()).toEqual({ sent: 0, failed: 0 });
  });

  it('follows the settings, and sends when there are none', async () => {
    const [off, none] = [await on.newUser('off'), await on.newUser('none')];
    await off
      .send('put', '/settings/mine')
      .send({ email1MonthNotification: false })
      .expect(200);
    await on.database
      .collection('settings')
      .deleteMany({ user: new Types.ObjectId(none.id) });
    await addCard(off.id, 'A', inDays(10));
    await addCard(none.id, 'B', inDays(10));
    on.google.clear();
    await remind();
    expect(on.google.emails.map(({ to }) => to)).toEqual([none.email]);
  });

  it('writes only to an address that its owner confirmed', async () => {
    const user = await on.newUser('unconfirmed');
    await on.database
      .collection('users')
      .updateOne({ email: user.email }, { $set: { isVerified: false } });
    await addCard(user.id, 'A', inDays(10));
    await addCard(new Types.ObjectId().toString(), 'Nobody’s', inDays(10));
    expect(await remind()).toEqual({ sent: 0, failed: 0 });
  });

  it('reminds again when the card gets another date, and not when only its name changes', async () => {
    const user = await on.newUser('moved');
    const card = await addCard(user.id, 'A', inDays(10));
    const change = (name: string, expiry: string) =>
      user
        .send('patch', `/card/${card}`)
        .send({ card: { name, amount: 5, currency: 'ILS', expiry } })
        .expect(200);
    expect(await remind()).toEqual({ sent: 1, failed: 0 });
    await change('B', `${inDays(10)}T00:00:00.000Z`);
    expect(await remind()).toEqual({ sent: 0, failed: 0 });
    await change('B', inDays(20));
    expect(await remind()).toEqual({ sent: 1, failed: 0 });
  });

  it('tries again the next day when an email was not accepted', async () => {
    const user = await on.newUser('again');
    await addCard(user.id, 'A', inDays(10));
    on.google.reply.emails = 403;
    expect(await remind()).toEqual({ sent: 0, failed: 1 });
    on.google.reply.emails = 200;
    on.google.clear();
    expect(await remind()).toEqual({ sent: 1, failed: 0 });
  });
});

describe('the shop lists', () => {
  /** It keeps what it read for ten minutes. */
  const forget = () =>
    Object.assign(on.app.get(ScrapingService), { cache: {} });
  let answer: (url: string) => unknown;
  const stores = async (name: string) =>
    (await on.database.collection('suppliers').findOne({ name }))?.stores as
      | unknown[]
      | undefined;
  const names = async (name: string) =>
    (await stores(name))?.map((store) => (store as { name: string }).name);
  beforeEach(() => {
    jest.spyOn(axios, 'get').mockImplementation((url: string) => {
      const data = answer(url);
      return data instanceof Error
        ? Promise.reject(data)
        : Promise.resolve({ data });
    });
    forget();
  });
  afterEach(() => jest.restoreAllMocks());

  it('sends nothing to Slack when all is well', async () => {
    answer = () => ({ brands: [{ id: '1', title: 'Shoes' }] });
    await on.job('scrape/buyme').expect(200);
    expect(on.google.slack).toEqual([]);
    expect(await stores(buyMeGiftCardsList[0].name)).toHaveLength(1);
  });

  it('sends one message with every list that failed or was empty, and keeps the old shops', async () => {
    answer = () => ({ brands: [{ id: '1', title: 'Shoes' }] });
    await on.job('scrape/buyme').expect(200);
    const [first] = buyMeGiftCardsList;
    expect(await stores(first.name)).toHaveLength(1);

    forget();
    answer = (url) => (url === first.url ? { brands: [] } : new Error('down'));
    await on.job('scrape/buyme').expect(200);
    expect(on.google.slack).toHaveLength(1);
    for (const { name } of buyMeGiftCardsList)
      expect(on.google.slack[0]).toContain(name);
    expect(await stores(first.name)).toHaveLength(1);
  });

  it('leaves the gold card to its command, because its site answers only in Israel', async () => {
    const asked: string[] = [];
    answer = (url) => {
      asked.push(url);
      return new Error('down');
    };
    await on.job('scrape-providers').expect(200);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.join()).not.toContain('shufersal');
    expect(on.google.slack).toHaveLength(1);
    expect(on.google.slack[0]).not.toContain('תו הזהב');
  });

  it('says when the command could not read the gold card, and keeps its shops', async () => {
    const before = [{ name: 'Old shop' }];
    const suppliers = on.database.collection('suppliers');
    await suppliers.updateOne(
      { name: 'תו הזהב' },
      { $set: { stores: before } },
      { upsert: true },
    );
    answer = () => new Error('down');
    expect(await updateGoldCard()).toBe(false);
    expect(await names('תו הזהב')).toEqual(['Old shop']);
  });

  it('gives up on a site that never answers, and still updates and reports', async () => {
    const service = on.app.get(ScrapingService);
    const before = service.patience;
    service.patience = 300;
    const silent = buyMeGiftCardsList[0];
    let asked = 0;
    jest.spyOn(axios, 'get').mockImplementation((url, config) => {
      if (url !== silent.url)
        return Promise.resolve({
          data: { brands: [{ id: '1', title: 'Shoes' }] },
        });
      asked += 1;
      return new Promise((_, reject) =>
        config?.signal?.addEventListener?.('abort', () =>
          reject(new Error('canceled')),
        ),
      );
    });
    await on.job('scrape/buyme').timeout(3000).expect(200);
    service.patience = before;
    expect(asked).toBe(1);
    expect(on.google.slack).toHaveLength(1);
    expect(on.google.slack[0]).toContain(silent.name);
    expect(await names(buyMeGiftCardsList[1].name)).toEqual(['Shoes']);
  });

  it('reads the brands of Love Card from its rules', async () => {
    answer = () => `
      <ul><li>Another list</li></ul>
      <p>1. הקבוצה בישראל (קרי, המותגים: איב רושה, הודיס, טופ טן, אורבניקה (יחד להלן: "<strong>הקבוצה</strong>"), בחנויות</p>
      <p>6. באתרי סחר של המותגים הבאים:  קסטרו, קסטרו HOME, איב רושה,הודיס, טופ טן וקרולינה למקה בלבד  ("<strong>המותגים</strong>").</p>`;
    await on.job('scrape/lovecard').expect(200);
    expect(on.google.slack).toEqual([]);
    expect(await names('Love Card')).toEqual([
      'איב רושה',
      'הודיס',
      'טופ טן',
      'אורבניקה',
      'קסטרו',
      'קסטרו HOME',
      'קרולינה למקה',
    ]);
  });

  it('reads the brands of Dream Card, each with its own picture', async () => {
    const brand = (id: string, picture: string) =>
      `<div class="brand-item" data-item-id="${id}"><img src="/media/back.jpg" alt=""><img src="${picture}" alt=""></div>`;
    const title = (id: string, name: string) =>
      `<dialog id="modal_${id}"><div id="modal-title">${name}</div><div id="modal-title">${name}</div></dialog>`;
    answer = () =>
      brand('a1', '/media/fox.png') +
      brand('b2', '/media/dyson.png') +
      title('b2', ' DYSON ') +
      title('a1', 'Fox&nbsp;Home');
    await on.job('scrape/dreamcard').expect(200);
    expect(await stores('Dream Card')).toMatchObject([
      { name: 'Fox Home', image: 'https://www.dreamcard.co.il/media/fox.png' },
      { name: 'DYSON', image: 'https://www.dreamcard.co.il/media/dyson.png' },
    ]);
  });

  it('reads the gold card, and its pictures from where they are now', async () => {
    const asked: string[] = [];
    answer = (url) => {
      asked.push(url);
      return {
        isSucceeded: true,
        content: {
          data: {
            networkingCubes: [
              {
                id: 7,
                name: 'יוניברס ',
                nameInAnotherLanguage: 'universe',
                icon: { url: '/media/1/2.png' },
                websilteLink: [{ url: 'https://example.com' }],
              },
              { id: 8, name: 'בי פארם', icon: null, websilteLink: null },
            ],
          },
        },
      };
    };
    expect(await updateGoldCard()).toBe(true);
    expect(asked).toEqual([
      'https://tavhazahav.shufersal.co.il/TavimApi/api/resource/tavzahav',
    ]);
    expect(await stores('תו הזהב')).toMatchObject([
      {
        store_id: '7',
        name: 'יוניברס - universe',
        image: 'https://media.shufersal.co.il/umbracoMedia/prod/media/1/2.png',
        website: 'https://example.com',
      },
      { store_id: '8', name: 'בי פארם' },
    ]);
  });

  describe('of Swish, which was Nofshonit', () => {
    const shop = (chainId: number, storeName: string) => ({
      chainId,
      storeName,
      logo: `https://example.com/${chainId}.png`,
      webSite: 'https://example.com',
    });
    /** Swish's pages hold their data as text inside scripts, cut at any place. */
    const page = (...groups: unknown[][]) => {
      const text = `1:["$",{"tagsChains":${JSON.stringify(groups.map((chainsByWallet) => ({ tagName: 'א', chainsByWallet })))},"more":1}]`;
      const half = Math.floor(text.length / 2);
      return [text.slice(0, half), text.slice(half)]
        .map(
          (part) =>
            `<script>self.__next_f.push([1,${JSON.stringify(part)}])</script>`,
        )
        .join('<script>self.__next_f.push([0])</script>');
    };

    it('reads each shop once', async () => {
      answer = () =>
        page(
          [shop(1, 'ספורטר "א"')],
          [shop(2, 'FOX')],
          [shop(1, 'ספורטר "א"')],
        );
      await on.job('scrape/swish').expect(200);
      expect(on.google.slack).toEqual([]);
      for (const { name } of swishCardsList)
        expect(await stores(name)).toMatchObject([
          {
            store_id: '1',
            name: 'ספורטר "א"',
            image: 'https://example.com/1.png',
            website: 'https://example.com',
          },
          { store_id: '2', name: 'FOX' },
        ]);
    });

    it('reads all the pages at the same time, because one after another takes too long', async () => {
      let waiting = 0;
      let open = () => {};
      const all = new Promise<void>((resolve) => (open = resolve));
      jest.spyOn(axios, 'get').mockImplementation(async () => {
        waiting += 1;
        if (waiting === swishCardsList.length) open();
        await all;
        return { data: page([shop(1, 'FOX')]) };
      });
      await on.job('scrape/swish').timeout(3000).expect(200);
      expect(on.google.slack).toEqual([]);
    });

    it('reports a page without shops, and keeps the old ones', async () => {
      answer = () => page([shop(1, 'FOX')]);
      await on.job('scrape/swish').expect(200);
      const [first, second] = swishCardsList;
      for (const changed of ['<html></html>', page(), '{"tagsChains":[{"']) {
        forget();
        on.google.clear();
        answer = (url) =>
          url === first.url ? changed : page([shop(3, 'GAP')]);
        await on.job('scrape/swish').expect(200);
        expect(on.google.slack).toHaveLength(1);
        expect(on.google.slack[0]).toContain(first.name);
        expect(on.google.slack[0]).not.toContain(second.name);
        expect(await names(first.name)).toEqual(['FOX']);
        expect(await names(second.name)).toEqual(['GAP']);
      }
    });
  });

  it("leaves a user's own supplier with the same name alone", async () => {
    const user = await on.newUser('namesake');
    const [{ name }] = buyMeGiftCardsList;
    const suppliers = on.database.collection('suppliers');
    await suppliers.deleteMany({ name });
    const { body: own } = await user
      .send('post', '/supplier')
      .send({
        name,
        fromColor: '#123',
        toColor: '#456',
        stores: [{ name: 'My shop' }],
      })
      .expect(201);

    answer = () => ({ brands: [{ id: '1', title: 'Shoes' }] });
    for (const _ of [1, 2]) {
      forget();
      await on.job('scrape/buyme').expect(200);
    }
    expect((await user.send('get', `/supplier/${own.id}`)).body).toEqual(own);
    // Everyone else gets the shared one, and only one of it.
    const all = await suppliers.find({ name }).toArray();
    expect(all).toHaveLength(2);
    const shared = all.find(({ user }) => !user);
    expect(shared?.stores).toMatchObject([{ name: 'Shoes' }]);
  });
});
