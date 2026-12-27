import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import * as jwt from 'jsonwebtoken';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';
import { COOKIE_NAMES } from '../../lib/constants';
import { JwtStrategy } from '../auth/jwt.strategy';
import { UserController } from './user.controller';
import { UserService } from './user.service';

const JWT_SECRET = 'only-for-tests';
const OWNER = '64b000000000000000000001';
const OTHER = '64b000000000000000000002';

describe('user routes', () => {
  let app: INestApplication;
  const users = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn((id: string) =>
      Promise.resolve([OWNER, OTHER].includes(id) ? { id, name: id } : null),
    ),
    findById: jest.fn((id: string) => Promise.resolve({ id, name: id })),
    update: jest.fn((id: string) => Promise.resolve({ id })),
    remove: jest.fn((id: string) => Promise.resolve({ id })),
    setEncryptionKey: jest.fn(),
    updateEncryptionKey: jest.fn(),
    resetEncryptionKey: jest.fn(),
  };

  const cookie = (id: string, secret = JWT_SECRET) =>
    `${COOKIE_NAMES.ACCESS_TOKEN}=${jwt.sign({ id }, secret, { expiresIn: '1h' })}`;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [UserController],
      providers: [
        JwtStrategy,
        { provide: UserService, useValue: users },
        { provide: ConfigService, useValue: { get: () => JWT_SECRET } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });

  beforeEach(() => jest.clearAllMocks());
  afterAll(() => app.close());

  describe('without a login', () => {
    it('does not list users', async () => {
      const response = await http().get('/api/user');
      expect(response.status).toBe(404);
      expect(users.findAll).not.toHaveBeenCalled();
    });

    it('does not create users', async () => {
      const response = await http()
        .post('/api/user')
        .send({ name: 'A', email: 'a@example.com', password: 'password-1' });
      expect(response.status).toBe(404);
      expect(users.create).not.toHaveBeenCalled();
    });

    it('does not show, change or delete a user', async () => {
      await http().get(`/api/user/${OWNER}`).expect(401);
      await http().patch(`/api/user/${OWNER}`).send({ name: 'x' }).expect(401);
      await http().delete(`/api/user/${OWNER}`).expect(401);
      expect(users.update).not.toHaveBeenCalled();
      expect(users.remove).not.toHaveBeenCalled();
    });

    it('refuses a token signed with another secret', async () => {
      await http()
        .delete(`/api/user/${OWNER}`)
        .set('Cookie', cookie(OWNER, 'another-secret'))
        .expect(401);
      expect(users.remove).not.toHaveBeenCalled();
    });
  });

  describe('logged in as someone else', () => {
    it('does not show, change or delete another user', async () => {
      const as = cookie(OTHER);
      await http().get(`/api/user/${OWNER}`).set('Cookie', as).expect(403);
      await http()
        .patch(`/api/user/${OWNER}`)
        .set('Cookie', as)
        .send({ name: 'x' })
        .expect(403);
      await http().delete(`/api/user/${OWNER}`).set('Cookie', as).expect(403);
      expect(users.update).not.toHaveBeenCalled();
      expect(users.remove).not.toHaveBeenCalled();
    });
  });

  describe('logged in as the user', () => {
    it('shows, changes and deletes their own account', async () => {
      const as = cookie(OWNER);
      await http().get(`/api/user/${OWNER}`).set('Cookie', as).expect(200);
      await http()
        .patch(`/api/user/${OWNER}`)
        .set('Cookie', as)
        .field('name', 'New name')
        .expect(200);
      expect(users.update).toHaveBeenCalledWith(
        OWNER,
        { name: 'New name' },
        undefined,
      );
      await http().delete(`/api/user/${OWNER}`).set('Cookie', as).expect(200);
      expect(users.remove).toHaveBeenCalledWith(OWNER);
    });

    it('accepts a new picture as a file', async () => {
      await http()
        .patch(`/api/user/${OWNER}`)
        .set('Cookie', cookie(OWNER))
        .field('name', 'Same')
        .attach('image', Buffer.from('picture'), 'me.png')
        .expect(200);
      expect(users.update).toHaveBeenCalledWith(
        OWNER,
        { name: 'Same' },
        expect.objectContaining({ originalname: 'me.png' }),
      );
    });

    // A new email could be used to reset the password. A picture's address could be
    // another user's, which would then be deleted with it.
    it('ignores an email, a picture address, and anything else but the name', async () => {
      await http()
        .patch(`/api/user/${OWNER}`)
        .set('Cookie', cookie(OWNER))
        .send({
          name: 'Same',
          email: 'new@example.com',
          image: 'users/someone-else',
          password: 'password-2',
          admin: true,
          isVerified: true,
          salt: 'x',
        })
        .expect(200);
      expect(users.update).toHaveBeenCalledWith(
        OWNER,
        { name: 'Same' },
        undefined,
      );
    });
  });
});
