import { UnauthorizedException } from '@nestjs/common';
import {
  NamespacedEmailClaimStrategy,
  StandardEmailClaimStrategy,
  SubEmailStrategy,
  UserIdentityResolver,
  UserInfoEmailStrategy,
} from './user-identity-resolver';

describe('UserIdentityResolver & Email Strategies', () => {
  let resolver: UserIdentityResolver;

  beforeEach(() => {
    resolver = new UserIdentityResolver();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('StandardEmailClaimStrategy', () => {
    const strategy = new StandardEmailClaimStrategy();

    it('should support and normalize standard email claim', () => {
      const ctx = { payload: { email: '  User@Example.COM ' } };
      expect(strategy.supports(ctx)).toBe(true);
      expect(strategy.resolve(ctx)).toBe('user@example.com');
    });

    it('should not support missing or malformed email', () => {
      expect(strategy.supports({ payload: {} })).toBe(false);
      expect(strategy.supports({ payload: { email: 'not-an-email' } })).toBe(false);
    });
  });

  describe('NamespacedEmailClaimStrategy', () => {
    const strategy = new NamespacedEmailClaimStrategy();

    it('should extract email from configured audience namespace claim', () => {
      const ctx = {
        audience: 'https://search-service-api.demo.com',
        payload: {
          'https://search-service-api.demo.com/email': 'Alice@Demo.com',
        },
      };
      expect(strategy.supports(ctx)).toBe(true);
      expect(strategy.resolve(ctx)).toBe('alice@demo.com');
    });

    it('should extract email from generic */email namespaced claim', () => {
      const ctx = {
        payload: {
          'https://custom.app/email': 'bob@custom.org',
        },
      };
      expect(strategy.supports(ctx)).toBe(true);
      expect(strategy.resolve(ctx)).toBe('bob@custom.org');
    });
  });

  describe('SubEmailStrategy', () => {
    const strategy = new SubEmailStrategy();

    it('should extract email when sub contains an email address', () => {
      const ctx = { payload: { sub: 'auth0|Carol@Example.com' } };
      expect(strategy.supports(ctx)).toBe(true);
      expect(strategy.resolve(ctx)).toBe('carol@example.com');
    });

    it('should not support non-email sub', () => {
      expect(strategy.supports({ payload: { sub: 'google-oauth2|1234567890' } })).toBe(false);
    });
  });

  describe('UserInfoEmailStrategy', () => {
    it('should fetch email from Auth0 /userinfo and cache it per sub', async () => {
      const strategy = new UserInfoEmailStrategy();
      const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ email: 'FetchedUser@Example.com' }),
      } as Response);

      const ctx = {
        accessToken: 'header.payload.signature',
        issuer: 'https://tenant.us.auth0.com/',
        payload: { sub: 'google-oauth2|123', exp: Math.floor(Date.now() / 1000) + 3600 },
      };

      expect(strategy.supports(ctx)).toBe(true);
      const firstResult = await strategy.resolve(ctx);
      const secondResult = await strategy.resolve(ctx);

      expect(firstResult).toBe('fetcheduser@example.com');
      expect(secondResult).toBe('fetcheduser@example.com');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://tenant.us.auth0.com/userinfo',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer header.payload.signature',
          }),
        }),
      );
    });

    it('should return null when /userinfo responds with non-ok status', async () => {
      const strategy = new UserInfoEmailStrategy();
      jest.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 401,
      } as Response);

      const result = await strategy.resolve({
        accessToken: 'bad.token.here',
        issuer: 'https://tenant.us.auth0.com/',
        payload: { sub: 'auth0|999' },
      });

      expect(result).toBeNull();
    });
  });

  describe('UserIdentityResolver chain', () => {
    it('should prioritize standard email claim over /userinfo', async () => {
      const fetchSpy = jest.spyOn(globalThis, 'fetch');

      const resolved = await resolver.resolve({
        payload: { sub: 'auth0|123', email: 'Primary@Example.com' },
        accessToken: 'token',
        issuer: 'https://tenant.us.auth0.com/',
      });

      expect(resolved).toBe('primary@example.com');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('should fallback to namespaced claim when standard email is absent', async () => {
      const resolved = await resolver.resolve({
        payload: {
          sub: 'auth0|123',
          'https://search-service-api.demo.com/email': 'Namespaced@Example.com',
        },
        audience: 'https://search-service-api.demo.com',
      });

      expect(resolved).toBe('namespaced@example.com');
    });

    it('should throw UnauthorizedException when no strategy can resolve an email', async () => {
      await expect(
        resolver.resolve({
          payload: { sub: 'auth0|123456' },
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
