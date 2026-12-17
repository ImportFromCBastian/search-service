import { createParamDecorator, type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '../../authz/auth-user.interface';

export type CurrentUserProperty = keyof AuthUser | 'user' | 'all';

/**
 * Decorador para inyectar datos del usuario autenticado en los controladores.
 *
 * - `@CurrentUser()`: Retorna por defecto `user.userId` (correo electrónico del usuario en minúsculas).
 * - `@CurrentUser('sub')`: Retorna el identificador `sub` de Auth0.
 * - `@CurrentUser('email')`: Retorna el email del usuario.
 * - `@CurrentUser('user')` / `@CurrentUser('all')`: Retorna el objeto completo `AuthUser`.
 */
export const CurrentUser = createParamDecorator(
  (prop: CurrentUserProperty | undefined, ctx: ExecutionContext): unknown => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;

    if (!user) {
      // Soporte para pruebas locales en desarrollo si se provee el header 'x-user-id' con un correo
      if (process.env.NODE_ENV !== 'production' && request.headers?.['x-user-id']) {
        const headerId = request.headers['x-user-id'];
        if (typeof headerId === 'string' && headerId.trim().length > 0) {
          const email = headerId.trim().toLowerCase();
          return prop === 'user' || prop === 'all'
            ? {
                userId: email,
                email,
                sub: `dev|${email}`,
                payload: {},
              }
            : email;
        }
      }

      throw new UnauthorizedException('Usuario no autenticado en la solicitud actual.');
    }

    if (prop === 'user' || prop === 'all') {
      return user;
    }

    if (prop) {
      return user[prop];
    }

    // Por defecto, retorna el correo electrónico unívoco del usuario
    return user.userId;
  },
);

/**
 * Decorador dedicado para obtener el objeto completo `AuthUser`.
 */
export const CurrentAuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;

    if (!user) {
      throw new UnauthorizedException('Usuario no autenticado en la solicitud actual.');
    }

    return user;
  },
);
