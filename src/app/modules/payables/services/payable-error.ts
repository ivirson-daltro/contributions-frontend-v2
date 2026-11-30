import { HttpErrorResponse } from '@angular/common/http';

export function payableError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const code: unknown = error.error?.code;
    switch (code) {
      case 'MONTH_CLOSED': return 'O mês está fechado e não permite esta operação.';
      case 'VERSION_MISMATCH': return 'A conta foi alterada por outra pessoa. Atualize os dados.';
      case 'ALREADY_PAID': return 'Esta ocorrência já foi paga. Atualize a listagem.';
      case 'OCCURRENCE_NOT_OPEN': return 'Esta ocorrência não está mais em aberto. Atualize a listagem.';
      case 'PAYMENT_REVERSED': return 'Este pagamento já foi estornado. Atualize a listagem.';
      case 'PAYMENT_RECEIPT_REQUIRED': return 'Adicione um comprovante para registrar o pagamento.';
      case 'ATTACHMENT_INVALID': return 'Um anexo é inválido, expirou ou não foi enviado corretamente.';
      case 'IDEMPOTENCY_KEY_REUSED': return 'A operação conflita com uma tentativa anterior. Confira a listagem.';
      case 'IDEMPOTENCY_IN_PROGRESS': return 'A operação ainda está sendo processada. Tente novamente.';
      case 'INVALID_REFERENCE': return 'Selecione uma categoria ativa e válida.';
      case 'PAYABLE_INACTIVE': return 'Esta conta está inativa. Atualize a listagem.';
      case 'FUTURE_DATE_NOT_ALLOWED': return 'A igreja não permite pagamentos com data futura.';
      case 'ATTACHMENT_LIMIT_EXCEEDED': return 'A quantidade de anexos excede o limite da igreja.';
      case 'ATTACHMENT_TOO_LARGE': return 'O arquivo excede o tamanho permitido pela igreja.';
      case 'OCCURRENCE_HORIZON_EXCEEDED': return 'O período solicitado excede o limite de geração de ocorrências.';
    }
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para executar esta ação.';
    if (typeof error.error?.detail === 'string' && error.error.detail.trim()) return error.error.detail;
  }
  return 'Não foi possível concluir a operação. Tente novamente.';
}
