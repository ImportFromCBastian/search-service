import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { JwtStrategy } from './jwt.strategy';
import { UserIdentityResolver } from './user-identity-resolver';

jest.mock('jwks-rsa', () => ({
  passportJwtSecret: jest.fn(() => () => {}),
}));

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let mockConfigService: Partial<ConfigService>;
  let resolver: UserIdentityResolver;

  const mockReq = {
    headers: { authorization: 'Bearer test.jwt.token' },
  } as unknown as Request;

  beforeEach(() => {
    mockConfigService = {
      get: jest.fn((key: string, defaultValue?: string) => {
        if (key === 'AUTH0_ISSUER_URL') return 'https://dev-cfkfy2vu4qu6hnhb.us.auth0.com/';
        if (key === 'AUTH0_AUDIENCE') return 'https://search-service-api.demo.com';
        return defaultValue;
      }),
    };
    resolver = new UserIdentityResolver(mockConfigService as ConfigService);
    strategy = new JwtStrategy(mockConfigService as ConfigService, resolver);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should validate and resolve email as userId from Auth0 JWT payload', async () => {
    const payload = {
      sub: 'auth0|66f000000000000000000001',
      email: 'Test@Example.com',
      scope: 'openid profile email',
    };

    const result = await strategy.validate(mockReq, payload);

    expect(result).toBeDefined();
    expect(result.sub).toBe(payload.sub);
    expect(result.email).toBe('test@example.com');
    expect(result.userId).toBe('test@example.com');
    expect(result.payload).toEqual(payload);
  });

  it('should support namespaced email claim in JWT payload', async () => {
    const payload = {
      sub: 'google-oauth2|1234567890',
      'https://search-service-api.demo.com/email': 'custom@example.com',
    };

    const result = await strategy.validate(mockReq, payload);
    expect(result.userId).toBe('custom@example.com');
    expect(result.email).toBe('custom@example.com');
  });

  it('should fallback to /userinfo when email claim is absent from Access Token', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ sub: 'google-oauth2|123', email: 'UserInfo@Example.com' }),
    } as Response);

    const payload = {
      sub: 'google-oauth2|123',
      scope: 'openid profile email',
    };

    const result = await strategy.validate(mockReq, payload);
    expect(result.userId).toBe('userinfo@example.com');
    expect(result.email).toBe('userinfo@example.com');
  });

  it('should throw UnauthorizedException if sub is missing', async () => {
    await expect(strategy.validate(mockReq, {})).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException if email cannot be resolved', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
    } as Response);

    await expect(strategy.validate(mockReq, { sub: 'auth0|no-email' })).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
