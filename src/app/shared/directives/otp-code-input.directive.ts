import { Directive, inject } from '@angular/core';
import { NgControl } from '@angular/forms';

/**
 * Campo do código do aplicativo autenticador com o mesmo visual e comportamento da tela de verificação
 * do login: centralizado, dígitos espaçados, teclado numérico e só aceita até 6 dígitos.
 */
@Directive({
  selector: 'input[appOtpCode]',
  host: {
    class: 'two-factor-code-input',
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'one-time-code',
    maxlength: '6',
    placeholder: '123 456',
    '(input)': 'onInput($event)',
  },
})
export class OtpCodeInputDirective {
  private readonly control = inject(NgControl, { self: true, optional: true });

  protected onInput(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const digits = event.target.value.replace(/\D/g, '').slice(0, 6);
    if (digits === event.target.value) return;
    event.target.value = digits;
    this.control?.control?.setValue(digits);
  }
}
