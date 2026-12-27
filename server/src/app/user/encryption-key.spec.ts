import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { ChildProcess, spawn, spawnSync } from 'child_process';
import cookieParser from 'cookie-parser';
import { mkdtempSync, rmSync } from 'fs';
import * as jwt from 'jsonwebtoken';
import { Connection, createConnection, Types } from 'mongoose';
import { ZodValidationPipe } from 'nestjs-zod';
import { AddressInfo, createServer } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';
import { CloudinaryService } from '../../lib/cloudinary/cloudinary.service';
import { COOKIE_NAMES } from '../../lib/constants';
import { JwtStrategy } from '../auth/jwt.strategy';
import { CardModel, CardSchema } from '../card/schemas/card.schema';
import { UserModel, UserSchema } from './schemas/user.schema';
import { UserController } from './user.controller';
import { UserService } from './user.service';

// These tests start their own empty MongoDB and never read MONGO_URI.
const MONGOD = process.env.MONGOD_BINARY ?? 'mongod';
const hasMongod = spawnSync(MONGOD, ['--version']).status === 0;
if (!hasMongod) {
  console.warn('mongod is not installed: skipping the encryption key tests');
}

const JWT_SECRET = 'only-for-tests';

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

// Transactions need a replica set, so start one with a single member.
async function startMongo() {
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
  return { mongod, dir, uri: `mongodb://${host}/test?replicaSet=test` };
}

(hasMongod ? describe : describe.skip)('encryption key', () => {
  let app: INestApplication;
  let db: Connection;
  let mongod: ChildProcess;
  let dir: string;

  const owner = new Types.ObjectId();
  const other = new Types.ObjectId();
  const both = new Types.ObjectId();
  const cvvOnly = new Types.ObjectId();
  const plain = new Types.ObjectId();
  const foreign = new Types.ObjectId();

  const card = (_id: Types.ObjectId, user: Types.ObjectId, fields = {}) => ({
    _id,
    user,
    name: 'Card',
    supplier: new Types.ObjectId(),
    amount: 100,
    currency: 'ILS',
    ...fields,
  });

  const send = (
    route: string,
    body: object,
    method: 'patch' | 'post' = 'patch',
  ) =>
    request(app.getHttpServer())
      [method](`/api/user/${route}`)
      .set(
        'Cookie',
        `${COOKIE_NAMES.ACCESS_TOKEN}=${jwt.sign({ id: owner.toString() }, JWT_SECRET)}`,
      )
      .send(body);
  const change = (cards: unknown, extra = {}) =>
    send('change-encryption-key', {
      salt: 'new-salt',
      verifyToken: 'new-token',
      cards,
      ...extra,
    });
  const reset = (body: object) => send('reset-encryption-key', body);
  const setFirst = (body: object) => send('encryption-key', body, 'post');

  // The website sends whole cards, so these have more than the encrypted fields.
  const newBoth = {
    ...card(both, owner),
    id: both.toString(),
    cardNumber: 'new-number',
    cvv: 'new-cvv',
    last4: '1111',
  };
  const newCvvOnly = {
    ...card(cvvOnly, owner),
    id: cvvOnly.toString(),
    cardNumber: null,
    cvv: 'new-cvv-2',
  };

  const snapshot = async () => ({
    users: await db.collection('users').find().sort({ _id: 1 }).toArray(),
    cards: await db.collection('cards').find().sort({ _id: 1 }).toArray(),
  });
  const findCard = (_id: Types.ObjectId) =>
    db.collection('cards').findOne({ _id });

  beforeAll(async () => {
    const mongo = await startMongo();
    ({ mongod, dir } = mongo);
    const module = await Test.createTestingModule({
      imports: [
        PassportModule,
        MongooseModule.forRoot(mongo.uri),
        MongooseModule.forFeature([
          { name: UserModel.name, schema: UserSchema },
          { name: CardModel.name, schema: CardSchema },
        ]),
      ],
      controllers: [UserController],
      providers: [
        JwtStrategy,
        UserService,
        { provide: CloudinaryService, useValue: {} },
        { provide: ConfigService, useValue: { get: () => JWT_SECRET } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    app.use(cookieParser());
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
    db = app.get<Connection>(getConnectionToken());
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    if (mongod) {
      const stopped = new Promise((resolve) => mongod.once('exit', resolve));
      mongod.kill();
      await stopped;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await db.collection('users').deleteMany({});
    await db.collection('cards').deleteMany({});
    await db.collection('users').insertMany(
      [owner, other].map((_id) => ({
        _id,
        name: 'User',
        email: `${_id.toString()}@example.com`,
        password: 'hash',
        salt: 'old-salt',
        verifyToken: 'old-token',
      })),
    );
    await db.collection('cards').insertMany([
      card(both, owner, {
        cardNumber: 'old-number',
        cvv: 'old-cvv',
        last4: '1234',
      }),
      card(cvvOnly, owner, { cardNumber: null, cvv: 'old-cvv-2' }),
      card(plain, owner),
      card(foreign, other, { cardNumber: 'foreign-number', last4: '9999' }),
    ]);
  });

  describe('first key', () => {
    const body = { salt: 'new-salt', verifyToken: 'new-token' };
    const removeKey = () =>
      db
        .collection('users')
        .updateOne({ _id: owner }, { $unset: { salt: '', verifyToken: '' } });

    it('saves the key of a user who has none', async () => {
      await removeKey();
      await setFirst(body).expect(201);
      expect(
        await db.collection('users').findOne({ _id: owner }),
      ).toMatchObject({ ...body, password: 'hash' });
      expect(
        await db.collection('users').findOne({ _id: other }),
      ).toMatchObject({ salt: 'old-salt', verifyToken: 'old-token' });
    });

    it('refuses to replace a key', async () => {
      const before = await snapshot();
      const response = await setFirst(body);
      expect(await snapshot()).toEqual(before);
      expect(response.status).toBe(409);
    });

    // The website asks for a first key when either half is missing.
    it.each([
      ['a missing token', { $unset: { verifyToken: '' } }],
      ['a missing salt', { $unset: { salt: '' } }],
      ['empty values', { $set: { salt: '', verifyToken: '' } }],
      ['null values', { $set: { salt: null, verifyToken: null } }],
    ])('saves the key of a user with %s', async (_name, change) => {
      await db.collection('users').updateOne({ _id: owner }, change);
      await setFirst(body).expect(201);
      expect(
        await db.collection('users').findOne({ _id: owner }),
      ).toMatchObject(body);
    });

    it('saves only one of several keys sent at the same time', async () => {
      await removeKey();
      const responses = await Promise.all(
        [1, 2, 3, 4, 5].map((n) =>
          setFirst({ salt: `salt-${n}`, verifyToken: `token-${n}` }),
        ),
      );
      const statuses = responses.map((response) => response.status);
      expect([...statuses].sort()).toEqual([201, 409, 409, 409, 409]);
      const winner = statuses.indexOf(201) + 1;
      expect(
        await db.collection('users').findOne({ _id: owner }),
      ).toMatchObject({
        salt: `salt-${winner}`,
        verifyToken: `token-${winner}`,
      });
    });

    it.each([
      ['nothing', {}],
      ['no token', { salt: 'new-salt' }],
      ['no salt', { verifyToken: 'new-token' }],
      ['an empty salt', { ...body, salt: '' }],
      ['an empty token', { ...body, verifyToken: '' }],
      ['a salt that is not text', { ...body, salt: { $ne: 1 } }],
    ])('refuses a request with %s', async (_name, sent) => {
      await removeKey();
      const before = await snapshot();
      const response = await setFirst(sent);
      expect(await snapshot()).toEqual(before);
      expect(response.status).toBe(400);
    });
  });

  describe('change', () => {
    it('saves the new key and every encrypted card', async () => {
      const response = await change([newBoth, newCvvOnly]);
      expect(response.status).toBe(200);
      expect(
        await db.collection('users').findOne({ _id: owner }),
      ).toMatchObject({
        salt: 'new-salt',
        verifyToken: 'new-token',
        password: 'hash',
      });
      expect(await findCard(both)).toMatchObject({
        cardNumber: 'new-number',
        cvv: 'new-cvv',
      });
      expect(await findCard(cvvOnly)).toMatchObject({
        cardNumber: null,
        cvv: 'new-cvv-2',
      });
    });

    it('changes nothing but the encrypted fields of a card', async () => {
      const before = await findCard(both);
      await change([
        {
          ...newBoth,
          user: other.toString(),
          name: 'Changed',
          amount: 1,
          last4: '0000',
        },
        newCvvOnly,
      ]).expect(200);
      const after = await findCard(both);
      expect({ ...after, updatedAt: undefined }).toEqual({
        ...before,
        cardNumber: 'new-number',
        cvv: 'new-cvv',
        updatedAt: undefined,
      });
    });

    it('works for a user with no encrypted cards', async () => {
      await db.collection('cards').deleteMany({ user: owner });
      await change([]).expect(200);
      expect(
        await db.collection('users').findOne({ _id: owner }),
      ).toMatchObject({ salt: 'new-salt' });
    });

    const refused: [string, number, () => unknown][] = [
      ['misses an encrypted card', 409, () => [newBoth]],
      [
        'misses an encrypted field of a card',
        409,
        () => [{ ...newBoth, cvv: undefined }, newCvvOnly],
      ],
      [
        'has an empty value for an encrypted field',
        409,
        () => [{ ...newBoth, cardNumber: '' }, newCvvOnly],
      ],
      [
        'has a value for a field the card does not have',
        409,
        () => [newBoth, { ...newCvvOnly, cardNumber: 'new' }],
      ],
      [
        "has another user's card",
        409,
        () => [
          newBoth,
          newCvvOnly,
          { id: foreign.toString(), cardNumber: 'stolen' },
        ],
      ],
      [
        'has the same card twice',
        409,
        () => [newBoth, newCvvOnly, { ...newBoth, cvv: 'again' }],
      ],
      ['has no list of cards', 400, () => undefined],
      [
        'has a query in place of a value',
        400,
        () => [{ ...newBoth, cvv: { $ne: 1 } }, newCvvOnly],
      ],
    ];
    it.each(refused)(
      'changes nothing when the request %s',
      async (_name, status, cards) => {
        const before = await snapshot();
        const response = await change(cards());
        expect(await snapshot()).toEqual(before);
        expect(response.status).toBe(status);
      },
    );

    it('refuses an empty salt or token', async () => {
      const before = await snapshot();
      await change([newBoth, newCvvOnly], { salt: '' }).expect(400);
      await change([newBoth, newCvvOnly], { verifyToken: '' }).expect(400);
      expect(await snapshot()).toEqual(before);
    });

    it('keeps the old key and cards when saving a card fails', async () => {
      const before = await snapshot();
      // The database refuses one of the two cards.
      await db.db!.command({
        collMod: 'cards',
        validator: { cvv: { $ne: 'new-cvv-2' } },
      });
      try {
        await change([newBoth, newCvvOnly]).expect(500);
      } finally {
        await db.db!.command({ collMod: 'cards', validator: {} });
      }
      expect(await snapshot()).toEqual(before);
    });
  });

  describe('reset', () => {
    const body = { salt: 'new-salt', verifyToken: 'new-token' };

    it("saves the new key and clears only the user's own encrypted data", async () => {
      const foreignBefore = await findCard(foreign);
      await reset(body).expect(200);
      expect(
        await db.collection('users').findOne({ _id: owner }),
      ).toMatchObject(body);
      expect(await findCard(both)).toMatchObject({
        cardNumber: null,
        cvv: null,
        last4: null,
        name: 'Card',
        amount: 100,
      });
      expect(await findCard(cvvOnly)).toMatchObject({ cvv: null });
      expect(await findCard(foreign)).toEqual(foreignBefore);
    });

    it('refuses a request without the new key', async () => {
      const before = await snapshot();
      await reset({ password: 'password' }).expect(400);
      await reset({ salt: '', verifyToken: '' }).expect(400);
      expect(await snapshot()).toEqual(before);
    });

    it('keeps the old key and cards when clearing a card fails', async () => {
      const before = await snapshot();
      await db.db!.command({
        collMod: 'cards',
        validator: { $or: [{ cvv: { $ne: null } }, { _id: { $ne: cvvOnly } }] },
      });
      try {
        await reset(body).expect(500);
      } finally {
        await db.db!.command({ collMod: 'cards', validator: {} });
      }
      expect(await snapshot()).toEqual(before);
    });
  });

  it('needs a login', async () => {
    const http = request(app.getHttpServer());
    await http.post('/api/user/encryption-key').send({}).expect(401);
    await http.patch('/api/user/change-encryption-key').send({}).expect(401);
    await http.patch('/api/user/reset-encryption-key').send({}).expect(401);
  });

  it('changes no cards when the user was just deleted', async () => {
    await db.collection('users').deleteMany({ _id: owner });
    const before = await snapshot();
    const users = app.get(UserService);
    await expect(
      users.setEncryptionKey(owner.toString(), 'new-salt', 'new-token'),
    ).rejects.toThrow('User not found');
    await expect(
      users.updateEncryptionKey(owner.toString(), 'new-salt', 'new-token', [
        newBoth,
        newCvvOnly,
      ] as never),
    ).rejects.toThrow('User not found');
    await expect(
      users.resetEncryptionKey(owner.toString(), 'new-salt', 'new-token'),
    ).rejects.toThrow('User not found');
    expect(await snapshot()).toEqual(before);
  });
});
