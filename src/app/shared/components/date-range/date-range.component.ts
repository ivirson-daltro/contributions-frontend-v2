import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { merge } from 'rxjs';

interface CalendarDay {
  date: string;
  day: number;
}

@Component({
  selector: 'app-date-range',
  imports: [ReactiveFormsModule],
  templateUrl: './date-range.component.html',
  styleUrl: './date-range.component.scss',
  host: { '(window:resize)': 'positionPopover()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DateRangeComponent implements OnInit {
  readonly from = input.required<FormControl<string>>();
  readonly to = input.required<FormControl<string>>();
  readonly idPrefix = input('date-range');
  private readonly details = viewChild.required<ElementRef<HTMLDetailsElement>>('details');
  private readonly popover = viewChild.required<ElementRef<HTMLDivElement>>('popover');
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  protected readonly calendarMonth = signal(this.firstOfMonth(new Date()));
  protected readonly months = [0, 1];

  ngOnInit(): void {
    merge(this.from().valueChanges, this.to().valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.changeDetector.markForCheck());
  }

  setOpen(open: boolean): void {
    this.details().nativeElement.open = open;
  }

  protected syncCalendarMonth(details: HTMLDetailsElement): void {
    if (!details.open) return;
    const start = this.from().value;
    if (start) {
      const [year, month, day] = start.split('-').map(Number);
      this.calendarMonth.set(this.firstOfMonth(new Date(year, month - 1, day)));
    }
    this.positionPopover();
  }

  protected positionPopover(): void {
    const details = this.details().nativeElement;
    if (!details.open) return;
    const anchor = details.getBoundingClientRect();
    const popover = this.popover().nativeElement;
    const width = popover.getBoundingClientRect().width;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const left = Math.max(16, Math.min(anchor.right - width, viewportWidth - width - 16));
    popover.style.left = `${left - anchor.left}px`;
    popover.style.right = 'auto';
  }

  protected changeCalendarMonth(offset: number): void {
    const month = this.calendarMonth();
    this.calendarMonth.set(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  }

  protected calendarMonthLabel(offset: number): string {
    const month = this.calendarMonth();
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
      new Date(month.getFullYear(), month.getMonth() + offset, 1),
    );
  }

  protected calendarDays(offset: number): Array<CalendarDay | null> {
    const month = this.calendarMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth() + offset;
    const first = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const days: Array<CalendarDay | null> = Array(first.getDay()).fill(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, monthIndex, day);
      days.push({ date: this.toDateInputValue(date), day });
    }
    return days;
  }

  protected isDateInRange(date: string): boolean {
    const from = this.from().value;
    const to = this.to().value;
    return !!from && !!to && date >= from && date <= to;
  }

  protected isSelectedDate(date: string): boolean {
    return date === this.from().value || (!!this.to().value && date === this.to().value);
  }

  protected selectCalendarDate(date: string): void {
    const from = this.from().value;
    const to = this.to().value;
    if (!from || to) {
      this.from().setValue(date);
      this.to().setValue('');
    } else if (date < from) {
      this.from().setValue(date);
      this.to().setValue(from);
    } else {
      this.to().setValue(date);
    }
  }

  protected close(details: HTMLDetailsElement): void {
    details.open = false;
    details.querySelector('summary')?.focus();
  }

  protected dateRangeLabel(): string {
    const start = this.from().value;
    const end = this.to().value;
    if (start && end) return `${this.formatDate(start)} – ${this.formatDate(end)}`;
    if (start) return `A partir de ${this.formatDate(start)}`;
    if (end) return `Até ${this.formatDate(end)}`;
    return 'Todas as datas';
  }

  protected formatDate(value: string): string {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  private firstOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  private toDateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
