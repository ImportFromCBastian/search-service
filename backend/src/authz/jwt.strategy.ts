import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { passportJwtSecret } from 'jwks-rsa';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser } from './auth-user.interface';
import { UserIdentityResolver } from './user-identity-resolver';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly jwtExtractor = ExtractJwt.fromAuthHeaderAsBearerToken();

  constructor(
    configService: ConfigService,
    private readonly userIdentityResolver: UserIdentityResolver,
  ) {
    const rawIssuer = configService.get<string>('AUTH0_ISSUER_URL', '');
    const issuer = rawIssuer.endsWith('/') ? rawIssuer : `${rawIssuer}/`;
    const audience = configService.get<string>('AUTH0_AUDIENCE', '');
    console.log('JWKS_URI:', `${issuer}.well-known/jwks.json`, 'ISSUER:', issuer);
    super({
      secretOrKeyProvider: passportJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 5,
        jwksUri: `${issuer}.well-known/jwks.json`,
      }),

      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      audience,
      issuer,
      algorithms: ['RS256'],
      passReqToCallback: true,
    });

    this.issuer = issuer;
    this.audience = audience;
  }

  async validate(req: Request, payload: Record<string, unknown>): Promise<AuthUser> {
    if (!payload || typeof payload !== 'object') {
      throw new UnauthorizedException('Payload de token inválido');
    }

    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    if (!sub) {
      throw new UnauthorizedException('Token inválido: claim "sub" requerido');
    }

    const accessToken = this.jwtExtractor(req) ?? undefined;

    const email = await this.userIdentityResolver.resolve({
      payload,
      accessToken,
      issuer: this.issuer,
      audience: this.audience,
    });

    return {
      userId: email,
      email,
      sub,
      scope: typeof payload.scope === 'string' ? payload.scope : undefined,
      payload,
    };
  }
}
