import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Types } from 'mongoose';
import { startApp, type StartedApp } from './start-app';

let on: StartedApp;
beforeAll(async () => {
  on = await startApp();
}, 60_000);
afterAll(() => on?.stop());

/** The command of the release, with the same settings. */
const move = async (...extra: string[]) => {
  const server = join(__dirname, '..');
  const { stdout } = await promisify(execFile)(
    join(server, 'node_modules/.bin/vidar'),
    ['users', 'vidar-users.json', ...extra],
    {
      cwd: server,
      env: { ...process.env, MONGODB_URI: process.env.MONGO_URI },
    },
  );
  return stdout;
};

it('moves the users of the old login with their password and everything else', async () => {
  const [dana, google] = [new Types.ObjectId(), new Types.ObjectId()];
  const users = on.database.collection('users');
  const common = {
    isVerified: true,
    tokens: [{ token: 'old', device_id: 'd', name: 'iPhone', type: 'mobile' }],
    salt: 'salt',
    verifyToken: 'verify-token',
  };
  await users.insertMany([
    {
      _id: dana,
      name: 'Dana',
      email: 'Dana@Example.test',
      // "correct horse battery", as the old login kept it.
      password: '$2b$10$ahcg27LP2enf4ZqXY0LZTuP4Z6fKuCcJCYOYbMJX4dF2q7gpFYk/2',
      ...common,
    },
    {
      _id: google,
      name: 'Gil',
      email: 'gil@example.test',
      // The old login gave Google users a random one, which is not a password.
      password: '5f0c7b0e-1111-4222-8333-444455556666',
      ...common,
      isVerified: false,
    },
  ]);
  const card = { name: 'Old', cardNumber: 'encrypted', cvv: 'encrypted-too' };
  await on.database.collection('cards').insertOne({
    user: dana,
    supplier: new Types.ObjectId(),
    amount: 5,
    currency: 'ILS',
    ...card,
  });

  const before = await users.find().sort({ _id: 1 }).toArray();
  await move();
  expect(await users.find().sort({ _id: 1 }).toArray()).toEqual(before);

  await move('--apply');
  const after = await users.find().sort({ _id: 1 }).toArray();
  const accounts = () => on.database.collection('account').countDocuments({});
  expect(await accounts()).toBe(1);
  await move('--apply');
  expect(await users.find().sort({ _id: 1 }).toArray()).toEqual(after);
  expect(await accounts()).toBe(1);

  await on
    .logIn('gil@example.test', '5f0c7b0e-1111-4222-8333-444455556666')
    .expect(401);
  await on.logIn('dana@example.test', 'wrong password').expect(401);
  const token = (
    await on.logIn('dana@example.test', 'correct horse battery').expect(200)
  ).headers['set-auth-token'];
  expect((await on.send('get', '/user/profile', token)).body).toMatchObject({
    id: dana.toString(),
    name: 'Dana',
    salt: 'salt',
    verifyToken: 'verify-token',
  });
  const { body } = await on.send('get', '/card', token).expect(200);
  expect(body).toMatchObject([card]);
});
