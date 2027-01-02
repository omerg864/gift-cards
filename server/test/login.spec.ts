import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import request from 'supertest';
import { password, startApp, type StartedApp, website } from './start-app';

let on: StartedApp;
beforeAll(async () => {
  on = await startApp();
}, 60_000);
afterAll(() => on?.stop());

/** The link in the last email, which is printed instead of sent in development. */
function lastLink(): URL {
  const text = on.printed.mock.calls.flat().join('\n');
  const link = text.match(/https?:\/\/\S+/g)?.at(-1);
  if (!link) throw new Error('no email was printed');
  return new URL(link);
}
const open = ({ pathname, search }: URL) =>
  request(on.url).get(pathname + search);
const signUp = (email: string) =>
  on
    .send('post', '/auth/sign-up/email')
    .send({ email, password, name: email.split('@')[0] });

it('lets a new user in only after the email is confirmed, and shows their cards', async () => {
  await signUp('new@example.test').expect(200);
  const link = lastLink();
  await on.logIn('new@example.test').expect(403);

  const opened = await open(link).expect(302);
  expect(opened.headers.location).toMatch(/^http:\/\/localhost:5173\/verified/);
  await on.logIn('new@example.test', 'something else').expect(401);
  const reply = await on.logIn('new@example.test').expect(200);
  const token = reply.headers['set-auth-token'];
  await on.send('get', '/card', token).expect(200, []);

  await on.send('post', '/auth/sign-out', token).send({}).expect(200);
  await on.send('get', '/card', token).expect(401);
});

it('resets a password through the link in the email', async () => {
  const { email } = await on.newUser('forgot');
  await on
    .send('post', '/auth/request-password-reset')
    .send({ email })
    .expect(200);
  const page = new URL((await open(lastLink()).expect(302)).headers.location);
  expect(page.origin + page.pathname).toBe(`${website}/reset-password`);
  await on
    .send('post', '/auth/reset-password')
    .send({
      token: page.searchParams.get('token'),
      newPassword: 'another password',
    })
    .expect(200);
  await on.logIn(email).expect(401);
  await on.logIn(email, 'another password').expect(200);
});

it('lets the website on another domain send and read the token, and no other website', async () => {
  const { email } = await on.newUser('cors');
  const reply = await on.logIn(email).expect(200);
  expect(reply.headers['access-control-allow-origin']).toBe(website);
  expect(reply.headers['access-control-expose-headers']).toContain(
    'set-auth-token',
  );
  const asked = await request(on.url).options('/api/card').set({
    origin: 'https://evil.test',
    'access-control-request-method': 'GET',
    'access-control-request-headers': 'authorization',
  });
  expect(asked.headers['access-control-allow-origin']).not.toBe(
    'https://evil.test',
  );
});

it.each([
  '/card',
  '/supplier',
  '/settings',
  '/user/profile',
  '/user/64b000000000000000000001',
])('refuses %s without a login', async (path) => {
  const reply = await on.send('get', path).expect(401);
  expect((reply.body as { message: string }).message).toBe('Not logged in');
  await on.send('get', path, 'made-up').expect(401);
});

it.each([
  ['post', '/auth/login'],
  ['post', '/auth/register'],
  ['post', '/auth/refresh'],
  ['post', '/auth/forgot-password'],
  ['post', '/auth/change-password'],
  ['get', '/auth/verify-email/64b000000000000000000001'],
] as const)('no longer has the old login: %s %s', async (method, path) => {
  const reply = await on.send(method, path).send({ password: 'x' });
  expect([400, 401, 404]).toContain(reply.status);
});

it('does not accept the cookie of the old login', async () => {
  await on
    .send('get', '/card')
    .set('cookie', 'accessToken=made-up; better-auth.session_token=made-up')
    .expect(401);
});

it('starts on a host that refuses require() of ES modules, as Vercel does', async () => {
  const program = `
    require('./src/create-app.ts').createApp({ logger: false }).then(async (app) => {
      await app.listen(0, '127.0.0.1');
      const url = 'http://127.0.0.1:' + app.getHttpServer().address().port;
      const session = await fetch(url + '/api/auth/get-session');
      const cards = await fetch(url + '/api/card');
      console.log('answers', session.status, cards.status);
      process.exit();
    });`;
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      '--no-experimental-require-module',
      '-r',
      'ts-node/register/transpile-only',
      '-e',
      program,
    ],
    { cwd: join(__dirname, '..'), env: { ...process.env, NODE_OPTIONS: '' } },
  );
  expect(stdout).toContain('answers 200 401');
}, 60_000);
