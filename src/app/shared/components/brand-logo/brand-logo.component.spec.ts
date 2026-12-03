import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ThemeService } from '../../../core/theme/theme.service';
import { BrandLogoComponent } from './brand-logo.component';

describe('BrandLogoComponent', () => {
  const dark = signal(false);

  function render(surface?: 'auto' | 'dark') {
    TestBed.configureTestingModule({
      imports: [BrandLogoComponent],
      providers: [{ provide: ThemeService, useValue: { isDarkTheme: dark.asReadonly() } }],
    });
    const fixture = TestBed.createComponent(BrandLogoComponent);
    if (surface) fixture.componentRef.setInput('surface', surface);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => dark.set(false));

  it('follows the theme by default', () => {
    const fixture = render();
    const img = () => (fixture.nativeElement as HTMLElement).querySelector('img')!;
    expect(img().getAttribute('src')).toBe('/eklesis-horizontal.svg');
    dark.set(true);
    fixture.detectChanges();
    expect(img().getAttribute('src')).toBe('/eklesis-negativo.svg');
  });

  it('always uses the negative logo on a dark surface', () => {
    const fixture = render('dark');
    expect((fixture.nativeElement as HTMLElement).querySelector('img')!.getAttribute('src')).toBe('/eklesis-negativo.svg');
  });
});
