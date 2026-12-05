import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { OtpCodeInputDirective } from './otp-code-input.directive';

@Component({
  imports: [ReactiveFormsModule, OtpCodeInputDirective],
  template: `<input [formControl]="code" appOtpCode />`,
})
class HostComponent {
  readonly code = new FormControl('', { nonNullable: true });
}

describe('OtpCodeInputDirective', () => {
  it('aplica o visual do login e aceita só 6 dígitos', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;

    expect(input.classList).toContain('two-factor-code-input');
    expect(input.getAttribute('placeholder')).toBe('123 456');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('maxlength')).toBe('6');

    input.value = '12a34-567';
    input.dispatchEvent(new Event('input'));
    expect(input.value).toBe('123456');
    expect(fixture.componentInstance.code.value).toBe('123456');
  });
});
