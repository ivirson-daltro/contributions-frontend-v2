import { ChangeDetectionStrategy, Component, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { ClassKind, ClassPayload, EbdClass } from '../../models/ebd';
import { EbdAuth, EbdService, ebdError } from '../../services/ebd.service';

/** Cadastro e edição de classe (nome, faixa etária, sala) */
@Component({
  selector: 'app-class-form',
  imports: [ReactiveFormsModule, CustomConfirmComponent],
  template: `
    <app-custom-confirm [title]="editing() ? 'Editar classe' : 'Nova classe'" message="A faixa etária ajuda a sugerir a classe de cada aluno."
      [confirmLabel]="editing() ? 'Salvar' : 'Criar classe'" [busy]="busy()" (confirmed)="save()">
      <form class="form" [formGroup]="form" (submit)="$event.preventDefault(); save()">
        <label>Nome <input formControlName="name" maxlength="80" placeholder="Ex.: Jovens, Adultos, Juniores" /></label>
        <label>Tipo
          <select formControlName="kind">
            <option value="AGE">Por faixa etária</option>
            <option value="SPECIAL">Especial (ex.: novos convertidos)</option>
          </select>
        </label>
        @if (form.controls.kind.value === 'AGE') {
          <div class="row">
            <label>Idade mínima <input type="number" min="0" max="120" formControlName="minAge" /></label>
            <label>Idade máxima <input type="number" min="0" max="120" formControlName="maxAge" /></label>
          </div>
          <p class="muted">O aluno só entra na classe se a idade dele couber na faixa.</p>
        } @else {
          <p class="muted">Só o superintendente da EBD coloca ou tira alunos de uma classe especial.</p>
        }
        <label>Sala <input formControlName="room" maxlength="80" /></label>
        <label>Descrição <textarea formControlName="description" rows="2" maxlength="500"></textarea></label>
        @if (editing()) {
          <label class="check"><input type="checkbox" formControlName="active" /> Classe ativa (inativa não recebe matrículas)</label>
        }
      </form>
    </app-custom-confirm>
  `,
  styleUrls: ['../ebd.scss'],
  styles: [':host { display: contents; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassFormComponent {
  private readonly service = inject(EbdService);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required(CustomConfirmComponent);

  readonly auth = input.required<EbdAuth>();
  readonly saved = output<EbdClass>();

  protected readonly editing = signal<EbdClass | null>(null);
  protected readonly busy = signal(false);
  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    kind: new FormControl<ClassKind>('AGE', { nonNullable: true }),
    minAge: new FormControl<number | null>(null, [Validators.min(0), Validators.max(120)]),
    maxAge: new FormControl<number | null>(null, [Validators.min(0), Validators.max(120)]),
    room: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  open(klass: EbdClass | null = null): void {
    this.editing.set(klass);
    this.form.reset({
      name: klass?.name ?? '', kind: klass?.kind ?? 'AGE', minAge: klass?.minAge ?? null, maxAge: klass?.maxAge ?? null, room: klass?.room ?? '',
      description: klass?.description ?? '', active: klass?.active ?? true,
    });
    this.dialog().open();
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    const value = this.form.getRawValue();
    if (!value.name.trim() || this.form.invalid) {
      this.toast.warning('Informe o nome e idades entre 0 e 120.');
      return;
    }
    if (value.kind === 'AGE' && value.minAge !== null && value.maxAge !== null && value.maxAge < value.minAge) {
      this.toast.warning('A idade máxima deve ser igual ou maior que a mínima.');
      return;
    }
    const special = value.kind === 'SPECIAL';
    const payload: ClassPayload = {
      name: value.name.trim(), kind: value.kind, minAge: special ? null : value.minAge, maxAge: special ? null : value.maxAge, room: value.room.trim() || null,
      description: value.description.trim() || null, ...(this.editing() ? { active: value.active } : {}),
    };
    this.busy.set(true);
    try {
      const current = this.editing();
      const saved = current ? await this.service.updateClass(this.auth(), current.id, payload) : await this.service.createClass(this.auth(), payload);
      this.busy.set(false);
      this.dialog().close();
      this.toast.success(current ? 'Classe atualizada.' : 'Classe criada. Agora atribua os professores.');
      this.saved.emit(saved);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar a classe.'));
    } finally {
      this.busy.set(false);
    }
  }
}
