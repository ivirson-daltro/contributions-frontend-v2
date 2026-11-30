import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GridActionComponent } from './grid-action.component';

@Component({
  imports: [GridActionComponent],
  template: `<app-grid-action icon="edit" label="Editar despesa" [ariaLabel]="ariaLabel()" [disabled]="disabled()" (action)="clicks = clicks + 1" />`,
})
class HostComponent {
  readonly ariaLabel = signal<string | null>('Editar Aluguel');
  readonly disabled = signal(false);
  clicks = 0;
}

describe('GridActionComponent', () => {
  function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector<HTMLButtonElement>('button.grid-action')!;
    const tooltip = element.querySelector<HTMLElement>('[role="tooltip"]')!;
    return { fixture, element, button, tooltip };
  }

  it('renders an icon-only button with the tooltip text and accessible label', () => {
    const { button, tooltip } = setup();
    expect(button.type).toBe('button');
    expect(button.textContent?.trim()).toBe('');
    expect(button.querySelector('use')?.getAttribute('href')).toBe('icons/edit.svg#edit');
    expect(button.getAttribute('aria-label')).toBe('Editar Aluguel');
    expect(button.getAttribute('aria-describedby')).toBe(tooltip.id);
    expect(tooltip.textContent?.trim()).toBe('Editar despesa');
    expect(tooltip.getAttribute('popover')).toBe('manual');
  });

  it('falls back to the tooltip text as aria-label', () => {
    const { fixture, button } = setup();
    fixture.componentInstance.ariaLabel.set(null);
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe('Editar despesa');
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });

  it('emits action on click and not while disabled', () => {
    const { fixture, button } = setup();
    button.click();
    expect(fixture.componentInstance.clicks).toBe(1);
    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    button.click();
    expect(fixture.componentInstance.clicks).toBe(1);
  });

  it('shows the tooltip popover on hover and hides it on leave', () => {
    const { element, tooltip } = setup();
    const host = element.querySelector('app-grid-action')!;
    const show = vi.fn();
    const hide = vi.fn();
    Object.assign(tooltip, { showPopover: show, hidePopover: hide });
    vi.spyOn(tooltip, 'matches').mockReturnValue(true);
    host.dispatchEvent(new MouseEvent('mouseenter'));
    expect(show).toHaveBeenCalledTimes(1);
    host.dispatchEvent(new MouseEvent('mouseleave'));
    expect(hide).toHaveBeenCalledTimes(1);
  });
});
