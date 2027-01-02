import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Types } from 'mongoose';
import { password, startApp, type StartedApp } from './start-app';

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

it('moves the users of the old login with everything but their password', async () => {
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
      password: '$2b$10$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      ...common,
    },
    {
      _id: google,
      name: 'Gil',
      email: 'gil@example.test',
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
  expect(await accounts()).toBe(0);
  await move('--apply');
  expect(await users.find().sort({ _id: 1 }).toArray()).toEqual(after);
  expect(await accounts()).toBe(0);

  // Nobody knows who has the old passwords, so each user chooses a new one by email.
  await on.logIn('dana@example.test').expect(401);
  await on
    .send('post', '/auth/request-password-reset')
    .send({ email: 'dana@example.test' })
    .expect(200);
  const text = on.printed.mock.calls.flat().join('\n');
  const link = new URL(text.match(/https?:\/\/\S+/g)!.at(-1)!);
  await on
    .send('post', '/auth/reset-password')
    .send({
      token: link.pathname.split('/').at(-1),
      newPassword: password,
    })
    .expect(200);
  const token = (await on.logIn('dana@example.test').expect(200)).headers[
    'set-auth-token'
  ];
  expect((await on.send('get', '/user/profile', token)).body).toMatchObject({
    id: dana.toString(),
    name: 'Dana',
    salt: 'salt',
    verifyToken: 'verify-token',
  });
  const { body } = await on.send('get', '/card', token).expect(200);
  expect(body).toMatchObject([card]);
});
