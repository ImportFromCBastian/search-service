import { Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface IdentityResolutionContext {
  payload: Record<string, unknown>;
  accessToken?: string;
  issuer?: string;
  audience?: string;
}

/**
 * Contrato polimórfico para estrategias de extracción del correo electrónico como `userId` unívoco.
 */
export interface EmailResolutionStrategy {
  supports(context: IdentityResolutionContext): boolean;
  resolve(context: IdentityResolutionContext): Promise<string | null> | string | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && EMAIL_REGEX.test(value.trim());
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Estrategia 1: Claim estándar `email` dentro del payload del JWT de Auth0.
 */
export class StandardEmailClaimStrategy implements EmailResolutionStrategy {
  supports({ payload }: IdentityResolutionContext): boolean {
    return isValidEmail(payload.email);
  }

  resolve({ payload }: IdentityResolutionContext): string {
    return normalizeEmail(payload.email as string);
  }
}

/**
 * Estrategia 2: Claim con namespace personalizado inyectado por Auth0 Actions / Rules
 * (ej. `https://search-service-api.demo.com/email` o `${audience}/email`).
 */
export class NamespacedEmailClaimStrategy implements EmailResolutionStrategy {
  private extractEmail(payload: Record<string, unknown>, audience?: string): string | null {
    const candidateKeys = [
      ...(audience ? [`${audience}/email`, `${audience}/userId`] : []),
      'https://search-service-api.demo.com/email',
      'https://search-service-api.demo.com/userId',
      'user_email',
      'userId',
      'user_id',
    ];

    for (const key of candidateKeys) {
      const value = payload[key];
      if (isValidEmail(value)) {
        return normalizeEmail(value);
      }
    }

    // Fallback para cualquier claim con namespace terminado en /email o /userId
    for (const [key, value] of Object.entries(payload)) {
      if ((key.endsWith('/email') || key.endsWith('/userId')) && isValidEmail(value)) {
        return normalizeEmail(value);
      }
    }

    return null;
  }

  supports({ payload, audience }: IdentityResolutionContext): boolean {
    return this.extractEmail(payload, audience) !== null;
  }

  resolve({ payload, audience }: IdentityResolutionContext): string | null {
    return this.extractEmail(payload, audience);
  }
}

/**
 * Estrategia 3: El claim `sub` contiene directamente un correo electrónico (ej. `auth0|user@domain.com`).
 */
export class SubEmailStrategy implements EmailResolutionStrategy {
  private extractFromSub(sub: unknown): string | null {
    if (typeof sub !== 'string') return null;
    const rawPart = sub.includes('|') ? sub.split('|')[1] : sub;
    return isValidEmail(rawPart) ? normalizeEmail(rawPart) : null;
  }

  supports({ payload }: IdentityResolutionContext): boolean {
    return this.extractFromSub(payload.sub) !== null;
  }

  resolve({ payload }: IdentityResolutionContext): string | null {
    return this.extractFromSub(payload.sub);
  }
}

interface CachedEmailEntry {
  email: string;
  expiresAt: number;
}

/**
 * Estrategia 4: Fallback OIDC `/userinfo` de Auth0 con caché en memoria por `sub`.
 * Se utiliza cuando el Access Token de Auth0 no incluye el claim `email` directamente
 * (comportamiento por defecto en Auth0 si no hay una Post-Login Action configurada).
 */
export class UserInfoEmailStrategy implements EmailResolutionStrategy {
  private readonly logger = new Logger(UserInfoEmailStrategy.name);
  private readonly cache = new Map<string, CachedEmailEntry>();
  private readonly defaultTtlMs = 15 * 60 * 1000;

  supports({ accessToken, issuer, payload }: IdentityResolutionContext): boolean {
    return Boolean(accessToken && issuer && typeof payload.sub === 'string' && payload.sub);
  }

  async resolve({
    accessToken,
    issuer,
    payload,
  }: IdentityResolutionContext): Promise<string | null> {
    const sub = payload.sub as string;
    const now = Date.now();
    const cached = this.cache.get(sub);

    if (cached && cached.expiresAt > now) {
      return cached.email;
    }

    const normalizedIssuer = issuer?.endsWith('/') ? issuer : `${issuer}/`;

    try {
      const response = await fetch(`${normalizedIssuer}userinfo`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        this.logger.warn(`Auth0 /userinfo respondió con estado ${response.status} para sub=${sub}`);
        return null;
      }

      const profile = (await response.json()) as { email?: unknown };
      if (!isValidEmail(profile.email)) {
        return null;
      }

      const email = normalizeEmail(profile.email);
      const tokenExpMs =
        typeof payload.exp === 'number' ? payload.exp * 1000 : now + this.defaultTtlMs;
      const expiresAt = Math.min(tokenExpMs, now + this.defaultTtlMs);

      this.cache.set(sub, { email, expiresAt });
      return email;
    } catch (error) {
      this.logger.warn(
        `No se pudo consultar Auth0 /userinfo: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }
}

/**
 * Servicio inyectable de resolución de identidad que aplica en cadena
 * las estrategias polimórficas hasta obtener el correo electrónico unívoco del usuario.
 */
@Injectable()
export class UserIdentityResolver {
  private readonly strategies: EmailResolutionStrategy[] = [
    new StandardEmailClaimStrategy(),
    new NamespacedEmailClaimStrategy(),
    new SubEmailStrategy(),
    new UserInfoEmailStrategy(),
  ];

  constructor(@Optional() private readonly configService?: ConfigService) {}

  async resolve(input: {
    payload: Record<string, unknown>;
    accessToken?: string;
    issuer?: string;
    audience?: string;
  }): Promise<string> {
    const context: IdentityResolutionContext = {
      payload: input.payload,
      accessToken: input.accessToken,
      issuer: input.issuer ?? this.configService?.get<string>('AUTH0_ISSUER_URL'),
      audience: input.audience ?? this.configService?.get<string>('AUTH0_AUDIENCE'),
    };

    for (const strategy of this.strategies) {
      if (strategy.supports(context)) {
        const email = await strategy.resolve(context);
        if (email) {
          return email;
        }
      }
    }

    throw new UnauthorizedException(
      'Token de autenticación inválido: no se pudo extraer el correo electrónico (email) del usuario.',
    );
  }
}
