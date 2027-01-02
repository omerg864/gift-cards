import { App, createOdinClient, Environment } from '@omerg864/vidar';
import { password } from './start-app';
import { type StartedOnline, startOnline } from './start-online';

let on: StartedOnline;
beforeAll(async () => {
  on = await startOnline();
}, 60_000);
afterAll(() => on?.stop());
beforeEach(() => on.reset());

const chrome = 'Mozilla/5.0 (Windows NT 10.0) Chrome/150.0 Safari/537.36';

describe('events', () => {
  it('tells once about a signup, a verified email and a login', async () => {
    const email = 'events@example.test';
    await on
      .send('post', '/auth/sign-up/email')
      .send({ email, password, name: 'E' })
      .expect(200);
    const link = new URL(
      /https?:\/\/\S+/.exec(on.sentTo(email)[0].text)?.[0] ?? '',
    );
    await on
      .send('get', link.pathname.replace('/api', '') + link.search)
      .expect(302);
    await on.logIn(email).expect(200);
    expect(on.events()).toEqual([
      ['user_signed_up', { method: 'email' }],
      ['user_verified', {}],
      ['user_signed_in', { method: 'email' }],
    ]);
    expect(new Set(on.google.events.map(({ userId }) => userId)).size).toBe(1);
  });

  it('tells about cards and suppliers, with only their IDs', async () => {
    const user = await on.newUser('cards');
    on.google.clear();
    const shop = { name: 'Secret shop', fromColor: '#000', toColor: '#fff' };
    const details = { name: 'Secret', amount: 777, currency: 'ILS' };
    const supplier = (
      await user.send('post', '/supplier').send(shop).expect(201)
    ).body as { id: string };
    const card = (
      await user
        .send('post', '/card')
        .send({ card: { ...details, supplier: supplier.id } })
        .expect(201)
    ).body as { id: string };
    await user
      .send('patch', `/card/${card.id}`)
      .send({ card: { ...details, supplier: supplier.id } })
      .expect(200);
    await user.send('delete', `/card/${card.id}`).expect(200);
    expect(on.events()).toEqual([
      ['supplier_created', { supplierId: supplier.id }],
      ['card_created', { cardId: card.id }],
      ['card_updated', { cardId: card.id }],
      ['card_deleted', { cardId: card.id }],
    ]);
    expect(JSON.stringify(on.google.events)).not.toMatch(/Secret|777|ILS/);

    on.google.clear();
    await user
      .send('post', '/card')
      .send({ card: details, supplier: shop })
      .expect(201);
    expect(on.events().map(([name]) => name)).toEqual([
      'supplier_created',
      'card_created',
    ]);
  });

  it('says nothing when a card was not saved, and saves one when Bifrost is down', async () => {
    const user = await on.newUser('down');
    const supplier = await on.newSharedSupplier();
    on.google.clear();
    await user
      .send('post', '/card')
      .send({ card: { name: '' } })
      .expect(400);
    expect(on.google.events).toEqual([]);
    on.google.reply.events = 403;
    await user
      .send('post', '/card')
      .send({ card: { name: 'A', supplier, amount: 1, currency: 'ILS' } })
      .expect(201);
  });

  it('says nothing about what Odin does as the user', async () => {
    const user = await on.newUser('odin');
    const supplier = await on.newSharedSupplier();
    on.google.clear();
    const odin = createOdinClient({
      app: App.GiftCards,
      environment: Environment.Staging,
      url: on.url,
      odinKey: process.env.ODIN_KEY!,
    });
    const { url } = await odin.createLogin(user.id);
    const code = new URLSearchParams(new URL(url).hash.slice(1)).get('code');
    const login = await on
      .send('post', '/auth/odin-login')
      .set('user-agent', chrome)
      .send({ code })
      .expect(200);
    await on
      .send('post', '/card', login.headers['set-auth-token'])
      .send({ card: { name: 'A', supplier, amount: 1, currency: 'ILS' } })
      .expect(201);
    expect(on.google.events).toEqual([]);
    expect(on.sentTo(user.email)).toEqual([]);
  });
});
