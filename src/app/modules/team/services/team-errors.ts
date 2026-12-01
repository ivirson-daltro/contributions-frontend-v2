import { HttpErrorResponse } from '@angular/common/http';

export function teamError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    switch (error.error?.code) {
      case 'ALREADY_HAS_ACCESS': return 'Este e-mail já tem acesso a esta igreja.';
      case 'INVITATION_PENDING': return 'Já existe um convite pendente para este e-mail. Reenvie o convite existente.';
      case 'INVITATION_NOT_FOUND': return 'Este convite já foi usado ou revogado. Atualize a página.';
      case 'PLATFORM_INVITATION_READONLY': return 'Convites emitidos pela plataforma são somente leitura nesta área.';
      case 'SELF_CHANGE_FORBIDDEN': return 'Você não pode alterar os próprios perfis ou a própria situação.';
      case 'LAST_TENANT_ADMIN': return 'A igreja precisa manter ao menos um administrador ativo.';
      case 'USER_NOT_FOUND': return 'Este usuário não tem mais acesso à igreja. Atualize a página.';
      case 'MEMBER_ALREADY_LINKED': return 'Este membro já está vinculado a outro acesso ativo.';
      case 'MEMBER_NOT_FOUND': return 'Membro não encontrado.';
      case 'VALIDATION_ERROR': return 'Confira os campos informados.';
    }
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para esta ação ou precisa confirmar a autenticação em duas etapas.';
  }
  return 'Não foi possível concluir a operação. Tente novamente.';
}
