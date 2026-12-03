import { HttpClient, HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { authTokenInterceptor } from './auth-token.interceptor';
import { AuthService } from './services/auth.service';

describe('authTokenInterceptor', () => {
  const auth = { getAccessToken: vi.fn(), refreshAccessToken: vi.fn(), clearLocalSession: vi.fn() };
  let http: HttpClient;
  let backend: HttpTestingController;
  const url = `${environment.apiUrl}/members`;
  const withStale = { headers: new HttpHeaders({ Authorization: 'Bearer stale' }) };
  const flushAsync = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    vi.clearAllMocks();
    auth.clearLocalSession.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sends the current session token instead of the one the screen kept', async () => {
    auth.getAccessToken.mockResolvedValue('fresh');
    const result = firstValueFrom(http.get(url, withStale));
    await flushAsync();
    const request = backend.expectOne(url);
    expect(request.request.headers.get('Authorization')).toBe('Bearer fresh');
    request.flush({ ok: true });
    expect(await result).toEqual({ ok: true });
  });

  it('renews the session once and retries after a 401', async () => {
    auth.getAccessToken.mockResolvedValue('expired');
    auth.refreshAccessToken.mockResolvedValue('renewed');
    const result = firstValueFrom(http.get(url, withStale));
    await flushAsync();
    backend.expectOne(url).flush({ code: 'UNAUTHORIZED' }, { status: 401, statusText: 'Unauthorized' });
    await flushAsync();
    const retry = backend.expectOne(url);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer renewed');
    retry.flush({ ok: true });
    expect(await result).toEqual({ ok: true });
    expect(auth.clearLocalSession).not.toHaveBeenCalled();
  });

  it('goes to the login when the session can no longer be renewed', async () => {
    auth.getAccessToken.mockResolvedValue('expired');
    auth.refreshAccessToken.mockResolvedValue(null);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const result = firstValueFrom(http.get(url, withStale)).catch((error: unknown) => error);
    await flushAsync();
    backend.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await result).toMatchObject({ status: 401 });
    await flushAsync();
    expect(auth.clearLocalSession).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
  });

  it('leaves requests without a bearer token untouched', () => {
    http.get('https://viacep.com.br/ws/01001000/json/').subscribe();
    backend.expectOne('https://viacep.com.br/ws/01001000/json/').flush({});
    expect(auth.getAccessToken).not.toHaveBeenCalled();
  });
});
