import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AuthUsersRepository } from '../src/auth/auth-users.repository';
import { hashPassword } from '../src/auth/password';
import { BrazilBackendClient } from '../src/shared/clients/brazil-backend.client';

const PASSWORD = 'dummy-password-only-for-tests';
const operator = {
  id: '36a5e31f-02f7-44b5-bd2e-6ed6cd5d0639',
  email: 'operator@example.test',
  role: 'operator',
  country: 'BR',
  active: true,
  tokenVersion: 0,
};
const admin = {
  ...operator,
  id: '6bd2576f-4fef-4e98-8a3c-44e46d794d25',
  email: 'hq@example.test',
  role: 'admin',
  country: 'all',
};

describe('Central auth and proxy routing', () => {
  let app: INestApplication<App>;
  const accounts = [operator, admin];
  const originalSecret = process.env.JWT_SECRET;
  const findById = jest.fn(async (id: string) => accounts.find((u) => u.id === id));
  const localClient = {
    getLots: jest.fn().mockResolvedValue([]),
    getLotDetail: jest.fn(async (id: string) => ({ id })),
    createLot: jest.fn().mockResolvedValue({ id: 'generated-id' }),
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'fixture-central-secret-not-used-outside-tests';
    const passwordHash = await hashPassword(PASSWORD);
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AuthUsersRepository)
      .useValue({
        findById,
        findByEmail: async (email: string) => {
          const user = accounts.find((u) => u.email === email);
          return user && { ...user, passwordHash };
        },
      })
      .overrideProvider(BrazilBackendClient)
      .useValue(localClient)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  const login = async (email: string): Promise<string> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login')
      .send({ email, password: PASSWORD }).expect(200).expect('Cache-Control', 'no-store');
    return (res.body as { accessToken: string }).accessToken;
  };

  it('exposes health and requires auth for the catalogue', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
    await request(app.getHttpServer()).get('/api/countries').expect(401);
  });

  it('rejects invalid credentials and malformed login requests', async () => {
    const http = request(app.getHttpServer());
    await http.post('/api/auth/login').send({ email: operator.email, password: 'wrong-password' }).expect(401);
    await http.post('/api/auth/login').send({ email: operator.email, password: [] }).expect(400);
  });

  it('lets the operator use its own country only and keeps HQ read-only', async () => {
    const http = request(app.getHttpServer());
    const token = await login(` ${operator.email.toUpperCase()} `);
    const hqToken = await login(admin.email);
    await http.get('/api/countries/EC/lots').auth(token, { type: 'bearer' }).expect(403);
    expect(localClient.getLots).not.toHaveBeenCalled();
    await http.get('/api/countries/BR/lots').auth(hqToken, { type: 'bearer' }).expect(200);
    await http.post('/api/countries/BR/lots').auth(hqToken, { type: 'bearer' }).expect(403);
    expect(localClient.createLot).not.toHaveBeenCalled();
    await http.post('/api/countries/BR/lots').auth(token, { type: 'bearer' }).send({}).expect(201);
    await http.get('/api/countries/BR/lots/generated-id').auth(token, { type: 'bearer' }).expect(200, { id: 'generated-id' });
  });

  it('rejects a JWT when the corresponding account no longer authorizes it', async () => {
    const token = await login(operator.email);
    findById.mockResolvedValueOnce({ ...operator, active: false });
    await request(app.getHttpServer()).get('/api/countries').auth(token, { type: 'bearer' }).expect(401);
  });
});
