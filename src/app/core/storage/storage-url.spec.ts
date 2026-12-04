import { environment } from '../../../environments/environment';
import { isProjectStorageUrl } from './storage-url';

describe('isProjectStorageUrl', () => {
  const original = environment.supabase.url;
  afterEach(() => (environment.supabase.url = original));

  it('aceita só o Storage configurado, em https', () => {
    environment.supabase.url = 'https://projeto.supabase.co';
    expect(isProjectStorageUrl(new URL('https://projeto.supabase.co/storage/v1/object/x'))).toBe(true);
    expect(isProjectStorageUrl(new URL('http://projeto.supabase.co/storage/v1/object/x'))).toBe(false);
    expect(isProjectStorageUrl(new URL('https://outro.example.com/storage/v1/object/x'))).toBe(false);
  });

  it('aceita http só quando o Supabase configurado é local', () => {
    environment.supabase.url = 'http://127.0.0.1:54399';
    expect(isProjectStorageUrl(new URL('http://127.0.0.1:54399/storage/v1/object/x'))).toBe(true);
    expect(isProjectStorageUrl(new URL('http://127.0.0.1:9999/storage/v1/object/x'))).toBe(false);
  });
});
