import { environment } from '../../../environments/environment';

/**
 * Confere se uma URL de envio ou download aponta para o Storage do próprio projeto.
 * Fora de endereço local, exige https. O http só é aceito quando o Supabase configurado é local
 * (127.0.0.1 ou localhost), como nos testes de ponta a ponta.
 */
export function isProjectStorageUrl(url: URL): boolean {
  const configured = new URL(environment.supabase.url);
  if (url.origin !== configured.origin) return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(configured.hostname);
}
