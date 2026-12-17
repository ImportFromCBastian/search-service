import { generateKeyPairSync, sign } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import passport from 'passport';
import { SiteController } from '../site/site.controller';
import { SiteService } from '../site/site.service';
import { AuthzModule } from './authz.module';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

jest.mock('jwks-rsa', () => ({
  passportJwtSecret: jest.fn(
    () => (_req: unknown, _rawJwt: unknown, done: (err: unknown, key?: string) => void) => {
      done(null, publicKey);
    },
  ),
}));

function signTestJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey).toString(
    'base64url',
  );
  return `${header}.${body}.${signature}`;
}

async function invokeApp(
  app: INestApplication,
  options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: Record<string, unknown>;
  },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const expressApp = app.getHttpAdapter().getInstance() as (
    req: IncomingMessage,
    res: ServerResponse,
  ) => void;

  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.method = options.method;
  req.url = options.url;

  const rawBody = options.body ? JSON.stringify(options.body) : '';
  req.headers = {
    ...(options.headers ?? {}),
    ...(rawBody
      ? {
          'content-type': 'application/json',
          'content-length': String(Buffer.byteLength(rawBody)),
        }
      : {}),
  };

  if (rawBody) {
    req.push(rawBody);
  }
  req.push(null);

  const res = new ServerResponse(req);
  const chunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((chunk: unknown, ...args: unknown[]) => {
    if (chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return (origWrite as (...a: unknown[]) => boolean)(chunk, ...args);
  }) as ServerResponse['write'];

  return new Promise((resolve) => {
    res.end = ((chunk?: unknown, ...args: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result = (origEnd as (...a: unknown[]) => ServerResponse)(chunk, ...args);
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed: Record<string, unknown> = {};
      try {
        parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      } catch {
        parsed = { raw };
      }
      resolve({ status: res.statusCode, body: parsed });
      return result;
    }) as ServerResponse['end'];

    expressApp(req, res);
  });
}

describe('Authz HTTP Pipeline (JwtAuthMiddleware -> JwtStrategy -> CurrentUser -> SiteController)', () => {
  let app: INestApplication;

  const mockSiteService = {
    create: jest.fn(async (userId: string, dto: Record<string, unknown>) => ({
      _id: '66f000000000000000000010',
      userId,
      ...dto,
      apiKeyPrefix: 'sk_live_test',
      apiKey: 'sk_live_secret',
    })),
    findAll: jest.fn(async (userId: string) => ({
      items: [{ _id: '66f000000000000000000010', userId, name: 'Test Site' }],
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              AUTH0_ISSUER_URL: 'https://dev-cfkfy2vu4qu6hnhb.us.auth0.com/',
              AUTH0_AUDIENCE: 'https://search-service-api.demo.com',
            }),
          ],
        }),
        AuthzModule,
      ],
      controllers: [SiteController],
      providers: [
        {
          provide: SiteService,
          useValue: mockSiteService,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(passport.initialize());
    await app.init();
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without Bearer token with 401', async () => {
    const res = await invokeApp(app, { method: 'GET', url: '/sites' });
    expect(res.status).toBe(401);
  });

  it('extracts email from JWT payload and passes it as userId to SiteController', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = signTestJwt({
      iss: 'https://dev-cfkfy2vu4qu6hnhb.us.auth0.com/',
      aud: 'https://search-service-api.demo.com',
      sub: 'auth0|user-123',
      email: 'Sebastian@Example.com',
      iat: now,
      exp: now + 3600,
    });

    const res = await invokeApp(app, {
      method: 'GET',
      url: '/sites',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    expect(mockSiteService.findAll).toHaveBeenCalledWith(
      'sebastian@example.com',
      expect.any(Object),
    );
    expect((res.body.items as Array<{ userId: string }>)[0].userId).toBe('sebastian@example.com');
  });

  it('resolves email via Auth0 /userinfo when Access Token omits email claim and keeps same userId across sessions', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ sub: 'google-oauth2|98765', email: 'PersistUser@Example.com' }),
    } as Response);

    const now = Math.floor(Date.now() / 1000);
    const session1Token = signTestJwt({
      iss: 'https://dev-cfkfy2vu4qu6hnhb.us.auth0.com/',
      aud: 'https://search-service-api.demo.com',
      sub: 'google-oauth2|98765',
      iat: now,
      exp: now + 3600,
    });

    const session2Token = signTestJwt({
      iss: 'https://dev-cfkfy2vu4qu6hnhb.us.auth0.com/',
      aud: 'https://search-service-api.demo.com',
      sub: 'google-oauth2|98765',
      iat: now + 60,
      exp: now + 3660,
    });

    const createRes = await invokeApp(app, {
      method: 'POST',
      url: '/sites',
      headers: { authorization: `Bearer ${session1Token}` },
      body: {
        name: 'My Site',
        url: 'https://example.com',
        depth: 1,
        frequency: 'daily',
        extractor: '() => ({})',
      },
    });
    expect(createRes.status).toBe(201);

    const listRes = await invokeApp(app, {
      method: 'GET',
      url: '/sites',
      headers: { authorization: `Bearer ${session2Token}` },
    });
    expect(listRes.status).toBe(200);

    expect(mockSiteService.create).toHaveBeenCalledWith(
      'persistuser@example.com',
      expect.any(Object),
    );
    expect(mockSiteService.findAll).toHaveBeenCalledWith(
      'persistuser@example.com',
      expect.any(Object),
    );
  });

  it('rejects token with 401 when email cannot be resolved from claims or /userinfo', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
    } as Response);

    const now = Math.floor(Date.now() / 1000);
    const token = signTestJwt({
      iss: 'https://dev-cfkfy2vu4qu6hnhb.us.auth0.com/',
      aud: 'https://search-service-api.demo.com',
      sub: 'auth0|no-email-user',
      iat: now,
      exp: now + 3600,
    });

    const res = await invokeApp(app, {
      method: 'GET',
      url: '/sites',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(401);
    expect(res.body.message).toBeDefined();
  });
});
