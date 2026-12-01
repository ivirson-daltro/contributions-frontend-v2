import { HttpErrorResponse } from '@angular/common/http';

export function closingError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    switch (error.error?.code) {
      case 'MONTH_CLOSED': return 'O mês está fechado. Reabra o mês para fazer alterações.';
      case 'INVALID_WEEK': return 'A semana informada não pertence a este mês. Atualize a página.';
      case 'WEEK_IN_FUTURE': return 'Esta semana ainda não começou.';
      case 'CASH_ENTRY_NOT_FOUND': return 'Esta semana não tem saldo em mãos informado. Atualize a página.';
      case 'CASH_TRANSFER_NOT_FOUND': return 'Este depósito ou saque não existe mais neste mês. Atualize a página.';
      case 'DATE_OUTSIDE_PERIOD': return 'A data deve estar dentro do mês do fechamento.';
      case 'FUTURE_DATE_NOT_ALLOWED': return 'A data não pode ser futura.';
      case 'MONTH_ALREADY_CLOSED': return 'Este mês já foi fechado. Atualize a página.';
      case 'MONTH_NOT_CLOSED': return 'Este mês não está fechado. Atualize a página.';
      case 'MONTH_IN_FUTURE': return 'Este mês ainda não começou.';
      case 'OPENING_UNDEFINED': return 'Defina o saldo de abertura antes de fechar o mês.';
      case 'PREVIOUS_MONTH_OPEN': return 'Feche o mês anterior antes de fechar este.';
      case 'REASON_REQUIRED': return 'Informe o motivo do ajuste.';
      case 'LATER_MONTH_CLOSED': return 'Há meses posteriores fechados. Reabra-os primeiro ou use a reabertura em cascata.';
      case 'CASCADE_REOPEN_NOT_ALLOWED': return 'A reabertura em cascata não está habilitada para o seu perfil.';
      case 'DUPLICATE_PERIOD': return 'Outra pessoa alterou este período ao mesmo tempo. Atualize a página.';
      case 'VALIDATION_ERROR': return 'Confira os campos informados.';
    }
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para executar esta ação ou precisa confirmar a autenticação em duas etapas.';
  }
  return 'Não foi possível concluir a operação. Tente novamente.';
}
