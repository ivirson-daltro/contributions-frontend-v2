import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './services/auth.service';

const BEARER = /^Bearer\s+/i;

/**
 * Renovação do token por baixo dos panos.
 *
 * As telas recebem o token uma vez (TenantContext.accessToken) e o repassam às chamadas; ele expira em cerca de
 * uma hora, enquanto o cliente Supabase renova a sessão sozinho. Aqui, toda chamada autenticada à API sai com o
 * token atual da sessão. Se mesmo assim a API responder 401, a sessão é renovada uma vez e a chamada é repetida.
 * Se não der para renovar, a sessão acabou de fato: limpa a sessão local e leva ao login, em vez de travar a tela.
 */
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(environment.apiUrl) || !BEARER.test(request.headers.get('Authorization') ?? '')) {
    return next(request);
  }
  const auth = inject(AuthService);
  const router = inject(Router);
  const withToken = (token: string | null): HttpRequest<unknown> =>
    token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return from(auth.getAccessToken().catch(() => null)).pipe(
    switchMap((token) => next(withToken(token))),
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) return throwError(() => error);
      return from(auth.refreshAccessToken()).pipe(
        switchMap((fresh) => {
          if (!fresh) {
            void auth.clearLocalSession().then(() => router.navigate(['/login'], { replaceUrl: true }));
            return throwError(() => error);
          }
          return next(withToken(fresh));
        }),
      );
    }),
  );
};
