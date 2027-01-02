import { password } from './start-app';
import { type StartedOnline, startOnline } from './start-online';

let on: StartedOnline;
beforeAll(async () => {
  on = await startOnline();
}, 60_000);
afterAll(() => on?.stop());
beforeEach(() => on.reset());

describe('how long a reply takes', () => {
  const ask = async (path: string, body: object) => {
    const started = performance.now();
    const reply = await on.send('post', `/auth/${path}`).send(body);
    return {
      status: reply.status,
      took: performance.now() - started,
    };
  };

  it.each(['request-password-reset', 'send-verification-email'])(
    'does not show who has an account: %s',
    async (path) => {
      const email = `steady-${path}@example.test`;
      await on
        .send('post', '/auth/sign-up/email')
        .send({ email, password, name: 'S' })
        .expect(200);
      on.google.clear();
      on.google.takes.emails = 900;
      const [known, unknown] = await Promise.all([
        ask(path, { email }),
        ask(path, { email: 'nobody@example.test' }),
      ]);
      expect(on.google.emails.map(({ to }) => to)).toEqual([email]);
      expect([known.status, unknown.status]).toEqual([200, 200]);
      expect(Math.abs(known.took - unknown.took)).toBeLessThan(150);
    },
  );

  it('does not show in a signup whether the email is taken', async () => {
    const { email } = await on.newUser('taken');
    on.google.takes = { emails: 0, events: 1_500 };
    const [taken, free] = await Promise.all([
      ask('sign-up/email', { email, password, name: 'S' }),
      ask('sign-up/email', { email: 'free@example.test', password, name: 'S' }),
    ]);
    expect([taken.status, free.status]).toEqual([200, 200]);
    expect(Math.abs(taken.took - free.took)).toBeLessThan(150);
  });
});
