import { generateKeyPairSync } from 'node:crypto';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

/** A key of the right shape, for Heimdall and Bifrost, that opens nothing. */
export const madeUpKey = Buffer.from(
  JSON.stringify({
    client_email: 'app@p.iam.gserviceaccount.com',
    private_key_id: 'k',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }),
).toString('base64url');

export type Email = { to: string; subject: string; text: string; html: string };
type Event = {
  name: string;
  userId: string;
  properties: Record<string, unknown>;
};

/**
 * Takes the place of Google, where emails, Slack messages and events go, so that no test can send a real one.
 * `start` it before the app is loaded.
 */
export function fakeGoogle() {
  const real = globalThis.fetch;
  const google = {
    emails: [] as Email[],
    slack: [] as string[],
    events: [] as Event[],
    /** What Google answers, and how long it takes. */
    reply: { emails: 200, events: 200 },
    takes: { emails: 0, events: 0 },
    clear() {
      google.emails.length = google.slack.length = google.events.length = 0;
    },
    start() {
      globalThis.fetch = async (input, init) => {
        const address = input instanceof Request ? input.url : input.toString();
        if (!address.startsWith('https://pubsub.googleapis.com/'))
          return real(input, init);
        const kind = address.includes('/topics/bifrost-') ? 'events' : 'emails';
        await new Promise((done) => setTimeout(done, google.takes[kind]));
        if (google.reply[kind] !== 200)
          return new Response('{}', { status: google.reply[kind] });
        const { messages } = JSON.parse(init?.body as string) as {
          messages: { data: string }[];
        };
        for (const { data } of messages) {
          const message = JSON.parse(
            Buffer.from(data, 'base64').toString(),
          ) as Email & Event;
          if (kind === 'events') google.events.push(message);
          else if (address.includes('-slack:')) google.slack.push(message.text);
          else google.emails.push(message);
        }
        return new Response('{"messageIds":["1"]}');
      };
    },
    stop() {
      globalThis.fetch = real;
    },
  };
  return google;
}
