import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LEGAL_DOCUMENTS, LEGAL_ENTITY, LegalBlock, LegalDocumentKey } from '../legal-documents';

@Component({
  selector: 'app-legal-page',
  imports: [RouterLink],
  templateUrl: './legal-page.component.html',
  styleUrl: './legal-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegalPageComponent {
  private readonly key = inject(ActivatedRoute).snapshot.data['document'] as LegalDocumentKey;
  protected readonly doc = LEGAL_DOCUMENTS[this.key];
  protected readonly other = LEGAL_DOCUMENTS[this.key === 'privacy' ? 'terms' : 'privacy'];
  protected readonly product = LEGAL_ENTITY.product;
  protected readonly year = new Date().getFullYear();

  protected isList(block: LegalBlock): block is string[] {
    return Array.isArray(block);
  }

  protected scrollTo(event: Event, id: string): void {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected print(): void {
    window.print();
  }
}
