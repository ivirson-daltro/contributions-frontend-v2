export interface ProfileContact {
  email: string | null;
  phone: string | null;
  gender: string | null;
  /** YYYY-MM-DD */
  birthDate: string | null;
  zipCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
}

/** Dados do cadastro mantidos pela igreja (só leitura no perfil) */
export interface ProfileChurchRecord {
  memberType: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'TRANSFERRED' | 'DECEASED' | null;
  entryDate: string | null;
  baptismDate: string | null;
}

export interface Profile {
  displayName: string | null;
  loginEmail: string | null;
  /** Data da última troca da foto de perfil; null quando não há foto */
  avatarUpdatedAt: string | null;
  /** Cadastro de membro vinculado ao acesso; null quando não há vínculo */
  member: (ProfileContact & ProfileChurchRecord & { id: string; name: string }) | null;
}

export interface ProfileFields {
  displayName: string;
  contact?: ProfileContact;
}
