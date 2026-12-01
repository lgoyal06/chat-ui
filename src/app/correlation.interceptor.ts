import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { environment } from '../environments/environment';

export const CORRELATION_HEADER = 'X-Correlation-Id';

/** New id per API call (crypto.randomUUID needs a secure context; localhost counts). */
export function newCorrelationId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Adds X-Correlation-Id to every backend (/api) request so one user action can be traced through
 * the UI, chat-client (all log lines) and any downstream service. Failed calls are logged to the
 * browser console with the id, so support can search server logs for it.
 */
export const correlationIdInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBaseUrl)) return next(req);
  const id = req.headers.get(CORRELATION_HEADER) ?? newCorrelationId();
  return next(req.clone({ setHeaders: { [CORRELATION_HEADER]: id } })).pipe(
    catchError((err: HttpErrorResponse) => {
      console.warn(`[${CORRELATION_HEADER}: ${id}] ${req.method} ${req.urlWithParams} failed with ${err.status}`);
      return throwError(() => err);
    })
  );
};

/** Short reference shown to users in error messages (first block of the correlation id). */
export function correlationRef(err: HttpErrorResponse): string {
  const id = err.headers?.get(CORRELATION_HEADER);
  return id ? ` (Ref: ${id.split('-')[0]})` : '';
}
