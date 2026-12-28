import {
  Controller,
  Get,
  Global,
  INestApplication,
  Module,
} from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthModule } from './health.module';

const LIMIT = 60;
const OK = { status: 'ok' };
const UNAVAILABLE = { status: 'unavailable' };

/** Stands in for the database's answer. */
const ping = jest.fn<Promise<unknown>, []>();
const connection: { db?: unknown } = {};

@Global()
@Module({
  providers: [{ provide: getConnectionToken(), useValue: connection }],
  exports: [getConnectionToken()],
})
class FakeDatabaseModule {}

@Controller('other')
class OtherController {
  @Get()
  get() {
    return {};
  }
}

describe('GET /api/health', () => {
  let app: INestApplication;
  const visit = (address = '1.1.1.1', path = '/api/health') =>
    request(app.getHttpServer()).get(path).set('x-forwarded-for', address);

  beforeEach(async () => {
    process.env.VERCEL = '1';
    ping.mockReset().mockResolvedValue({ ok: 1 });
    connection.db = { admin: () => ({ ping }) };
    const module = await Test.createTestingModule({
      imports: [FakeDatabaseModule, HealthModule],
      controllers: [OtherController],
    }).compile();
    app = module.createNestApplication();
    await app.listen(0);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    delete process.env.VERCEL;
    await app.close();
  });

  it('is ok when the database answers, without a login', async () => {
    const reply = await visit();
    expect([reply.status, reply.body]).toEqual([200, OK]);
  });

  it('is unavailable before the database is connected', async () => {
    connection.db = undefined;
    const reply = await visit();
    expect([reply.status, reply.body]).toEqual([503, UNAVAILABLE]);
  });

  it('says nothing about what went wrong', async () => {
    ping.mockRejectedValue(new Error('secret-host refused'));
    const reply = await visit();
    expect([reply.status, reply.body]).toEqual([503, UNAVAILABLE]);
  });

  it('does not wait more than 2 seconds for the database', async () => {
    ping.mockReturnValue(new Promise(() => {}));
    const started = Date.now();
    const reply = await visit();
    expect([reply.status, reply.body]).toEqual([503, UNAVAILABLE]);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it('asks the database once in 10 seconds, also for calls that arrive together', async () => {
    const started = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(started);
    await Promise.all(Array.from({ length: 9 }, () => visit()));
    now.mockReturnValue(started + 9_900);
    await visit();
    expect(ping).toHaveBeenCalledTimes(1);

    ping.mockRejectedValue(new Error('down'));
    now.mockReturnValue(started + 10_100);
    expect((await visit()).status).toBe(503);
    expect(ping).toHaveBeenCalledTimes(2);
  });

  it('limits each visitor, and not the rest of the app', async () => {
    await Promise.all(Array.from({ length: LIMIT }, () => visit()));
    expect((await visit()).status).toBe(429);
    expect((await visit('2.2.2.2')).status).toBe(200);
    expect((await visit('1.1.1.1', '/other')).status).toBe(200);
  });

  it('ignores the address in the header outside Vercel, where a visitor could make it up', async () => {
    delete process.env.VERCEL;
    await Promise.all(Array.from({ length: LIMIT }, () => visit()));
    expect((await visit('2.2.2.2')).status).toBe(429);
  });
});
