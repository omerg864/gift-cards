import { spawn, spawnSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { createConnection } from 'mongoose';
import { AddressInfo, createServer } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';

// These tests start their own empty MongoDB and never read MONGO_URI.
const MONGOD = process.env.MONGOD_BINARY ?? 'mongod';
export const hasMongod = spawnSync(MONGOD, ['--version']).status === 0;
if (!hasMongod) {
  console.warn('mongod is not installed: skipping the tests that need it');
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

// Transactions need a replica set, so start one with a single member.
export async function startMongo() {
  const dir = mkdtempSync(join(tmpdir(), 'gift-cards-test-'));
  const port = await freePort();
  const host = `127.0.0.1:${port}`;
  const mongod = spawn(
    MONGOD,
    ['--dbpath', dir, '--port', `${port}`, '--bind_ip', '127.0.0.1'].concat([
      '--replSet',
      'test',
    ]),
    { stdio: 'ignore' },
  );
  const admin = await createConnection(
    `mongodb://${host}/admin?directConnection=true`,
  ).asPromise();
  await admin.db!.command({
    replSetInitiate: { _id: 'test', members: [{ _id: 0, host }] },
  });
  await admin.close();
  const stop = async () => {
    const stopped = new Promise((resolve) => mongod.once('exit', resolve));
    mongod.kill();
    await stopped;
    rmSync(dir, { recursive: true, force: true });
  };
  return { uri: `mongodb://${host}/test?replicaSet=test`, stop };
}

export type TestMongo = Awaited<ReturnType<typeof startMongo>>;
