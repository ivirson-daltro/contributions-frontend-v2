import { HttpErrorResponse } from '@angular/common/http';

export function expenseError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const code: unknown = error.error?.code;
    switch (code) {
      case 'MONTH_CLOSED': return 'O mês está fechado e não permite alterações.';
      case 'VERSION_MISMATCH': return 'A despesa foi alterada por outra pessoa. Atualize os dados e tente novamente.';
      case 'EXPENSE_FROM_PAYABLE': return 'Esta despesa é vinculada a um pagamento e deve ser corrigida pelo estorno da baixa.';
      case 'EXPENSE_VOIDED': return 'Esta despesa já foi cancelada. Atualize a listagem.';
      case 'INVALID_REFERENCE': return 'Selecione uma categoria ativa e válida.';
      case 'ATTACHMENT_INVALID': return 'Um comprovante é inválido, expirou ou não foi enviado corretamente.';
      case 'ATTACHMENT_TOO_LARGE': return 'O arquivo excede o tamanho permitido pela igreja.';
      case 'ATTACHMENT_LIMIT_EXCEEDED': return 'A quantidade de comprovantes excede o limite da igreja.';
      case 'FUTURE_DATE_NOT_ALLOWED': return 'A igreja não permite lançamentos com data futura.';
      case 'IDEMPOTENCY_KEY_REUSED': return 'Esta operação conflita com uma tentativa anterior. Confira a listagem.';
      case 'IDEMPOTENCY_IN_PROGRESS': return 'A operação ainda está sendo processada. Tente novamente.';
    }
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para executar esta ação ou precisa confirmar a autenticação em duas etapas.';
  }
  return 'Não foi possível concluir a operação. Tente novamente.';
}

export function isStaleExpense(error: unknown): boolean {
  return error instanceof HttpErrorResponse &&
    ['VERSION_MISMATCH', 'EXPENSE_FROM_PAYABLE', 'EXPENSE_VOIDED'].includes(error.error?.code);
}
