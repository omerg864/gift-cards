import { Types } from 'mongoose';
import axios from 'axios';
import { buyMeGiftCardsList } from '../src/app/scraping/constants';
import { ScrapingService } from '../src/app/scraping/scraping.service';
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
