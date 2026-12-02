import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { LegalPageComponent } from './legal-page.component';
import { PRIVACY_POLICY, TERMS_OF_USE } from '../legal-documents';

describe('LegalPageComponent', () => {
  function render(document: 'privacy' | 'terms'): HTMLElement {
    TestBed.configureTestingModule({
      imports: [LegalPageComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { data: { document } } } }],
    });
    const fixture = TestBed.createComponent(LegalPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the privacy policy with every section and a link to the terms', () => {
    const el = render('privacy');
    expect(el.querySelector('h1')?.textContent).toContain('Política de Privacidade');
    expect(el.querySelectorAll('.legal-content section').length).toBe(PRIVACY_POLICY.sections.length);
    expect(el.querySelectorAll('.legal-toc a').length).toBe(PRIVACY_POLICY.sections.length);
    expect(el.textContent).toContain('convicção religiosa');
    expect(el.querySelector('.legal-footer')?.textContent).toContain('Termos de Uso');
    expect(el.querySelector('nav a.active')?.textContent).toContain('Privacidade');
  });

  it('renders the terms of use with lists', () => {
    const el = render('terms');
    expect(el.querySelector('h1')?.textContent).toContain('Termos de Uso');
    expect(el.querySelectorAll('.legal-content section').length).toBe(TERMS_OF_USE.sections.length);
    expect(el.querySelectorAll('.legal-content ul').length).toBeGreaterThan(0);
    expect(el.querySelector('nav a.active')?.getAttribute('aria-current')).toBe('page');
  });

  it('scrolls to a section when its index link is clicked', () => {
    const el = render('terms');
    const target = el.querySelector<HTMLElement>('#foro')!;
    target.scrollIntoView = vi.fn();
    const link = Array.from(el.querySelectorAll<HTMLAnchorElement>('.legal-toc a')).find((a) => a.hash === '#foro')!;
    document.body.appendChild(el);
    const event = new MouseEvent('click', { cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(target.scrollIntoView).toHaveBeenCalled();
    el.remove();
  });
});
