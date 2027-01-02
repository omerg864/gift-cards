import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { Types } from 'mongoose';
import request from 'supertest';
import { startMongo } from './start-mongo';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export const website = 'http://localhost:5173';
export const password = 'correct horse battery';

/** The whole app with its own database, and a way to send requests as different users. */
export async function startApp(settings: Record<string, string> = {}) {
  const mongo = await startMongo();
  Object.assign(process.env, settings, { MONGO_URI: mongo.uri });
  // In development, emails are printed. These keep them, and keep the results of the tests readable.
  const printed = jest.spyOn(console, 'log').mockImplementation(() => {});
  // Only now, because the app reads its settings as it loads.
  const { createApp } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../src/create-app') as typeof import('../src/create-app');
  const app = await createApp({ logger: false });
  await app.init();
  const listening = (app.getHttpServer() as Server).listen(0, '127.0.0.1');
  await once(listening, 'listening');
  const url = `http://127.0.0.1:${(listening.address() as AddressInfo).port}`;
  const database = app.get<Connection>(getConnectionToken());

  const send = (method: Method, path: string, token?: string) => {
    const sent = request(url)[method](`/api${path}`).set('origin', website);
    return token ? sent.set('authorization', `Bearer ${token}`) : sent;
  };
  const logIn = (email: string, tried = password, browser = 'Firefox') =>
    send('post', '/auth/sign-in/email')
      .set('user-agent', browser)
      .send({ email, password: tried });

  /** Tests log in more often than people do. */
  const resetLimits = async () => {
    for (const name of ['rateLimit', 'vidarLimits'])
      await database.collection(name).deleteMany({});
  };

  /** Confirms the email in the database. `login.spec.ts` tests the link in the email. */
  const newUser = async (name: string) => {
    const email = `${name}@example.test`;
    await send('post', '/auth/sign-up/email')
      .send({ email, password, name })
      .expect(200);
    await database
      .collection('users')
      .updateOne({ email }, { $set: { isVerified: true } });
    const reply = await logIn(email).expect(200);
    const token = reply.headers['set-auth-token'];
    return {
      email,
      token,
      id: (reply.body as { user: { id: string } }).user.id,
      send: (method: Method, path: string) => send(method, path, token),
    };
  };

  /** A supplier that everyone sees, as the daily job makes them. */
  const newSharedSupplier = async () => {
    const { insertedId } = await database.collection('suppliers').insertOne({
      name: `Shop ${new Types.ObjectId().toString()}`,
      fromColor: '#000',
      toColor: '#fff',
      stores: [],
    });
    return insertedId.toString();
  };

  const stop = async () => {
    await app.close();
    await mongo.stop();
    printed.mockRestore();
  };
  return {
    app,
    database,
    url,
    printed,
    send,
    logIn,
    resetLimits,
    newUser,
    newSharedSupplier,
    stop,
  };
}

export type StartedApp = Awaited<ReturnType<typeof startApp>>;
