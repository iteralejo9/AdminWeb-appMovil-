import { ApiError, NetworkError, SessionEnded, StorageError } from './session.ts';

/** Where the error happened: changes the wording of 400/401/403/409. */
export type ErrorContext = 'general' | 'login' | 'product' | 'team' | 'accept';

/** Short, human messages (skill diseno-ui-vidrialum §6.1): no HTTP codes, ids or server text. */
export function errorMessage(error: unknown, context: ErrorContext = 'general'): string {
  // Includes TimeoutError, which extends NetworkError.
  if (error instanceof NetworkError || error instanceof StorageError || error instanceof SessionEnded) return error.message;
  if (error instanceof ApiError) {
    if (context === 'login' && error.status === 401) return 'Correo o contraseña incorrectos.';
    // The backend answers a single 400 for every code failure, on purpose.
    if (context === 'accept' && error.status === 400) return 'El código no es válido, ya se usó o es para otro correo.';
    switch (error.status) {
      case 400: return context === 'product' ? 'Revisa los datos del producto.' : context === 'team' ? 'Revisa los datos de la invitación.' : 'Revisa los datos e intenta de nuevo.';
      case 401: return 'Tu sesión terminó. Vuelve a entrar.';
      case 403: return context === 'product' ? 'No tienes permiso para crear productos.' : context === 'team' ? 'No tienes permiso para hacer este cambio.' : 'No tienes acceso a esta sección.';
      case 404: return 'Ya no tienes acceso a esta empresa.';
      case 409: return context === 'product' ? 'Ya existe un producto con ese código.' : context === 'team' ? 'Esta invitación o persona ya no se puede modificar.' : 'La operación no está disponible en este momento.';
      case 429: return 'Demasiados intentos. Espera un momento.';
      case 503: return 'Esta empresa aún no está configurada.';
    }
  }
  return 'No se pudo completar la solicitud. Intenta de nuevo.';
}

/**
 * On company-scoped routes (/companies/:id/...), the backend answers 404 when the membership
 * is gone or the company is not visible, and 503 while access is not configured.
 * Only use it for those routes: a 404 on a future detail route would mean something else.
 */
/** Called when a company-scoped route answers 404/503: the company is no longer usable. */
export type OnCompanyGone = (error: unknown) => void;

export const isCompanyGone = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 503);
