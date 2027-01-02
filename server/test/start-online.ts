import { fakeGoogle, madeUpKey } from './fake-google';
import { startApp } from './start-app';

/** The app as on a live server, where emails go through Heimdall and events through Bifrost. Google is made up. */
export async function startOnline() {
  const google = fakeGoogle();
  google.start();
  const app = await startApp({
    ENVIRONMENT: 'staging',
    HEIMDALL_API_KEY: madeUpKey,
    BIFROST_API_KEY: madeUpKey,
    GOOGLE_CLIENT_ID: 'made-up',
    GOOGLE_CLIENT_SECRET: 'made-up',
  });
  return {
    ...app,
    google,
    events: () =>
      google.events.map(({ name, properties }) => [name, properties]),
    sentTo: (to: string) => google.emails.filter((email) => email.to === to),
    job: (path: string) =>
      app
        .send('get', `/jobs/${path}`)
        .set('x-api-key', process.env.JOBS_API_KEY!),
    /** Before each test: Google works again, nothing was sent, and nobody tried to log in too often. */
    async reset() {
      google.reply = { emails: 200, events: 200 };
      google.takes = { emails: 0, events: 0 };
      google.clear();
      await app.resetLimits();
    },
    stop: async () => {
      await app.stop();
      google.stop();
    },
  };
}

export type StartedOnline = Awaited<ReturnType<typeof startOnline>>;
