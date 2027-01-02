import { App, createOdinClient, Environment } from '@omerg864/vidar';
import { Types } from 'mongoose';
import { startApp, type StartedApp } from './start-app';

let on: StartedApp;
beforeAll(async () => {
  on = await startApp();
}, 60_000);
afterAll(() => on?.stop());

const key = { salt: 'salt', verifyToken: 'token' };
const newCard = (supplier: string) => ({
  card: { name: 'Birthday', supplier, amount: 100, currency: 'ILS' },
});
type Saved = { id: string; user: string };

const count = (collection: string, user: string) =>
  on.database
    .collection(collection)
    .countDocuments({ user: new Types.ObjectId(user) });

/** Logs in as a user the way Odin does, and gives the token of that login. */
async function odinLogin(userId: string): Promise<string> {
  const odin = createOdinClient({
    app: App.GiftCards,
    environment: Environment.Development,
    url: on.url,
    odinKey: process.env.ODIN_KEY!,
  });
  const { url } = await odin.createLogin(userId);
  const code = new URLSearchParams(new URL(url).hash.slice(1)).get('code');
  const reply = await on
    .send('post', '/auth/odin-login')
    .send({ code })
    .expect(200);
  return reply.headers['set-auth-token'];
}

it('makes settings for a new user', async () => {
  const user = await on.newUser('settings');
  expect((await user.send('get', '/settings').expect(200)).body).toMatchObject({
    user: user.id,
    email1MonthNotification: true,
    email2MonthNotification: true,
    emailOnNewDevice: true,
  });
});

it('gives the profile what the website needs, and nothing of the login', async () => {
  const user = await on.newUser('profile');
  await user.send('post', '/user/encryption-key').send(key).expect(201);
  await on.database
    .collection('users')
    .updateOne(
      { email: user.email },
      { $set: { password: 'old-hash', banReason: 'x', knownDevices: ['y'] } },
    );
  const { body } = await user.send('get', '/user/profile').expect(200);
  expect(body).toEqual({
    id: user.id,
    name: 'profile',
    email: user.email,
    isVerified: true,
    admin: false,
    ...key,
  });
});

it('lets a user change only their own name', async () => {
  const [dana, yossi] = [await on.newUser('dana'), await on.newUser('yossi')];
  await dana
    .send('patch', `/user/${dana.id}`)
    .send({ name: 'Dana K' })
    .expect(200);
  await yossi
    .send('patch', `/user/${dana.id}`)
    .send({ name: 'Nobody' })
    .expect(403);
  const { body } = await dana.send('get', '/user/profile');
  expect((body as { name: string }).name).toBe('Dana K');
});

it('keeps each user to their own cards and suppliers', async () => {
  const [dana, yossi] = [await on.newUser('dana2'), await on.newUser('yossi2')];
  const shared = await on.newSharedSupplier();
  const card = (
    await dana.send('post', '/card').send(newCard(shared)).expect(201)
  ).body as Saved;
  expect(card.user).toBe(dana.id);
  await dana.send('get', `/card/${card.id}`).expect(200);
  await yossi.send('get', `/card/${card.id}`).expect(403);
  await yossi.send('delete', `/card/${card.id}`).expect(403);
});

it('saves a card only with a supplier that its user can see', async () => {
  const [owner, other] = [await on.newUser('owner'), await on.newUser('other')];
  const shared = await on.newSharedSupplier();
  const { body: own } = await owner
    .send('post', '/supplier')
    .send({ name: 'Mine', fromColor: '#000', toColor: '#fff' })
    .expect(201);
  const missing = new Types.ObjectId().toString();

  const { body: card } = await other
    .send('post', '/card')
    .send(newCard(shared))
    .expect(201);
  await owner.send('post', '/card').send(newCard(own.id)).expect(201);
  for (const supplier of [own.id, missing, 'not-an-id']) {
    await other.send('post', '/card').send(newCard(supplier)).expect(400);
    await other
      .send('patch', `/card/${card.id}`)
      .send(newCard(supplier))
      .expect(400);
  }
  const { body: cards } = await other.send('get', '/card').expect(200);
  expect(cards).toMatchObject([{ id: card.id, supplier: shared }]);

  // A card whose supplier was deleted can still be changed.
  await on.database
    .collection('suppliers')
    .deleteOne({ _id: new Types.ObjectId(shared) });
  await other
    .send('patch', `/card/${card.id}`)
    .send(newCard(shared))
    .expect(200);
});

it('keeps a supplier that was made together with a card for its owner only', async () => {
  const [dana, yossi] = [await on.newUser('dana3'), await on.newUser('yossi3')];
  await dana
    .send('post', '/card')
    .send({
      card: { name: 'Birthday', amount: 100, currency: 'ILS' },
      supplier: { name: 'My own shop', fromColor: '#000', toColor: '#fff' },
    })
    .expect(201);
  const names = async (user: typeof dana) =>
    JSON.stringify((await user.send('get', '/supplier').expect(200)).body);
  expect(await names(dana)).toContain('My own shop');
  expect(await names(yossi)).not.toContain('My own shop');
});

it('deletes a user with everything of theirs, and nothing of anyone else', async () => {
  const [gone, stays] = [await on.newUser('gone'), await on.newUser('stays')];
  const shared = await on.newSharedSupplier();
  for (const user of [gone, stays]) {
    await user.send('post', '/card').send(newCard(shared)).expect(201);
    await user
      .send('post', '/supplier')
      .send({ name: 'Mine', fromColor: '#000', toColor: '#fff' })
      .expect(201);
  }
  await stays.send('delete', `/user/${gone.id}`).expect(403);
  await gone.send('delete', `/user/${gone.id}`).expect(200);

  for (const collection of ['cards', 'suppliers', 'settings']) {
    expect([collection, await count(collection, gone.id)]).toEqual([
      collection,
      0,
    ]);
    expect([collection, await count(collection, stays.id)]).toEqual([
      collection,
      1,
    ]);
  }
  expect(
    await on.database
      .collection('suppliers')
      .countDocuments({ _id: new Types.ObjectId(shared) }),
  ).toBe(1);
  await gone.send('get', '/card').expect(401);
  await on.logIn(gone.email).expect(401);
  await stays.send('get', '/card').expect(200);
});

describe('a login from Odin', () => {
  it('may do what the user can, but not lock them out', async () => {
    const user = await on.newUser('helped');
    const supplier = await on.newSharedSupplier();
    const token = await odinLogin(user.id);
    await on.send('post', '/card', token).send(newCard(supplier)).expect(201);
    await on
      .send('patch', `/user/${user.id}`, token)
      .send({ name: 'Helped' })
      .expect(200);

    await on.send('post', '/user/encryption-key', token).send(key).expect(403);
    await on
      .send('patch', '/user/change-encryption-key', token)
      .send({ ...key, cards: [] })
      .expect(403);
    await on
      .send('patch', '/user/reset-encryption-key', token)
      .send(key)
      .expect(403);
    await on.send('delete', `/user/${user.id}`, token).expect(403);

    await user.send('post', '/user/encryption-key').send(key).expect(201);
    await user.send('get', '/card').expect(200);
  });
});
