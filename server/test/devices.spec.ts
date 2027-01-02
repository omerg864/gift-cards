import { password } from './start-app';
import { type StartedOnline, startOnline } from './start-online';

let on: StartedOnline;
beforeAll(async () => {
  on = await startOnline();
}, 60_000);
afterAll(() => on?.stop());
beforeEach(() => on.reset());

const chrome = 'Mozilla/5.0 (Windows NT 10.0) Chrome/150.0 Safari/537.36';

describe('a login from a new device', () => {
  it('sends one email, and none for the first or a known one', async () => {
    const user = await on.newUser('devices');
    on.google.clear();
    await on.logIn(user.email).expect(200);
    expect(on.sentTo(user.email)).toEqual([]);
    await on.logIn(user.email, password, chrome).expect(200);
    await on.resetLimits();
    await on.logIn(user.email, password, chrome).expect(200);
    expect(on.sentTo(user.email)).toHaveLength(1);
    expect(on.sentTo(user.email)[0].text).toContain('Chrome (Windows)');
  });

  it('sends one email when two logins arrive together', async () => {
    const user = await on.newUser('together');
    on.google.clear();
    await Promise.all([
      on.logIn(user.email, password, chrome),
      on.logIn(user.email, password, chrome),
    ]);
    expect(on.sentTo(user.email)).toHaveLength(1);
  });

  it('sends none when the user does not want them', async () => {
    const user = await on.newUser('quiet');
    await user
      .send('put', '/settings/mine')
      .send({ emailOnNewDevice: false })
      .expect(200);
    on.google.clear();
    await on.logIn(user.email, password, chrome).expect(200);
    expect(on.google.emails).toEqual([]);
  });

  it('lets the user in when the email cannot be sent', async () => {
    const user = await on.newUser('unlucky');
    on.google.reply.emails = 403;
    await on.logIn(user.email, password, chrome).expect(200);
  });
});
