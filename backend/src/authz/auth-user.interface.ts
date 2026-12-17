/**
 * Representa el usuario autenticado en el contexto de la aplicación.
 * Utiliza el correo electrónico extraído del token de Auth0 como identificador unívoco (`userId`).
 */
export interface AuthUser {
  /** Correo electrónico unívoco del usuario (normalizado en minúsculas), usado como clave de propiedad en MongoDB */
  userId: string;

  /** Identificador único del sujeto emitido por Auth0 (ej. 'auth0|123', 'google-oauth2|456') */
  sub: string;

  /** Correo electrónico verificado del usuario */
  email: string;

  /** Scopes/permisos autorizados en el token */
  scope?: string;

  /** Payload completo decodificado del JWT para acceso a claims personalizados */
  payload: Record<string, unknown>;
}
