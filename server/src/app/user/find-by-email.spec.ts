import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { hasMongod, startMongo, TestMongo } from '../../../test/start-mongo';
import { CloudinaryService } from '../../lib/cloudinary/cloudinary.service';
import { CardModel, CardSchema } from '../card/schemas/card.schema';
import { UserModel, UserSchema } from './schemas/user.schema';
import { UserService } from './user.service';

(hasMongod ? describe : describe.skip)('findByEmail', () => {
  let mongo: TestMongo;
  let module: TestingModule;
  let users: UserService;

  const find = async (email: unknown) =>
    (await users.findByEmail(email as string))?.email ?? null;

  beforeAll(async () => {
    mongo = await startMongo();
    module = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(mongo.uri),
        MongooseModule.forFeature([
          { name: UserModel.name, schema: UserSchema },
          { name: CardModel.name, schema: CardSchema },
        ]),
      ],
      providers: [
        UserService,
        { provide: CloudinaryService, useValue: {} },
        { provide: ConfigService, useValue: {} },
      ],
    }).compile();
    users = module.get(UserService);
    for (const email of [
      'dana@example.com',
      'Tom+gifts@example.com',
      'mark@example.com',
    ]) {
      await users.create({ name: 'User', email, password: 'x' } as never);
    }
  }, 60_000);

  afterAll(async () => {
    await module?.close();
    await mongo?.stop();
  });

  it.each([
    ['the same address', 'dana@example.com', 'dana@example.com'],
    ['other capitals', 'DANA@Example.com', 'dana@example.com'],
    [
      'a saved address with capitals',
      'tom+gifts@example.com',
      'Tom+gifts@example.com',
    ],
  ])('finds %s', async (_, email, saved) => {
    expect(await find(email)).toBe(saved);
  });

  it.each([
    ['the end of an address', 'ana@example.com'],
    ['the start of an address', 'dana@example.co'],
    ['two addresses in one', 'dana@example.com|x@example.org'],
    ['a dot as any letter', 'dana@example.com'.replace('n', '.')],
    ['a letter that only looks the same', 'mar\u212A@example.com'],
    ['a long s', 'tom+gift\u017F@example.com'],
    ['a pattern', '.*'],
    ['an empty text', ''],
    ['nothing', undefined],
    ['an object', { $ne: null }],
    ['a list', ['dana@example.com']],
  ])('finds nobody for %s', async (_, email) => {
    expect(await find(email)).toBeNull();
  });
});
