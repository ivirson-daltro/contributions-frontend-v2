// Conteúdo da Política de Privacidade e dos Termos de Uso.
// Antes da publicação: preencha LEGAL_ENTITY e submeta os textos à revisão jurídica.

export type LegalDocumentKey = 'privacy' | 'terms';

/** Bloco de texto: string vira parágrafo; lista de strings vira lista com marcadores. */
export type LegalBlock = string | string[];

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  key: LegalDocumentKey;
  title: string;
  summary: string;
  updatedAt: string;
  sections: LegalSection[];
}

export const LEGAL_ENTITY = {
  product: 'Eklesis Gestão de Igrejas',
  company: '40.356.504 IVIRSON MAURICIO DALTRO',
  document: '40.356.504/0001-63',
  address: 'Camaçari, BA',
  email: 'privacidade@eklesis.app.br',
  dpo: 'Ivirson Mauricio Daltro',
  forum: 'Camaçari, BA',
};

const E = LEGAL_ENTITY;
const UPDATED_AT = '2 de dezembro de 2026';

export const PRIVACY_POLICY: LegalDocument = {
  key: 'privacy',
  title: 'Política de Privacidade',
  summary:
    `Como o ${E.product} trata os dados pessoais de quem usa o sistema e dos membros cadastrados pelas igrejas, ` +
    'em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).',
  updatedAt: UPDATED_AT,
  sections: [
    {
      id: 'quem-somos',
      title: '1. Quem somos',
      blocks: [
        `O ${E.product} é um sistema de gestão para igrejas, mantido por ${E.company}, inscrita no CNPJ sob o nº ${E.document}, ` +
          `com sede em ${E.address}.`,
        'Esta política vale para todas as pessoas cujos dados passam pelo sistema: usuários com acesso (pastores, tesoureiros, ' +
          'secretários e demais colaboradores convidados) e membros e contribuintes cadastrados pelas igrejas.',
      ],
    },
    {
      id: 'papeis',
      title: '2. Quem decide sobre os seus dados',
      blocks: [
        'Cada igreja é a controladora dos dados que cadastra: membros, contribuições, despesas e comprovantes. É ela quem decide ' +
          `o que registrar, por quanto tempo e quem acessa. O ${E.product} atua como operador, tratando esses dados apenas ` +
          'para prestar o serviço e conforme as instruções da igreja.',
        `O ${E.product} é controlador apenas dos dados necessários para manter as contas de acesso seguras: identificação ` +
          'do usuário, autenticação e registros de segurança.',
        'Os dados de uma igreja ficam isolados das demais. Nenhuma igreja vê dados de outra, e a equipe da plataforma enxerga ' +
          'somente metadados de uso (nome da igreja, situação da conta e contadores), nunca o conteúdo cadastrado.',
      ],
    },
    {
      id: 'dados',
      title: '3. Quais dados tratamos',
      blocks: [
        [
          'Conta de acesso: nome de exibição, e-mail de login, senha (guardada apenas em formato criptográfico irreversível), ' +
            'configuração da verificação em duas etapas e igrejas às quais o usuário tem acesso.',
          'Cadastro de membros: nome, e-mail e telefone de contato, gênero, data de nascimento, endereço, tipo de membro, ' +
            'situação, datas de entrada e de batismo.',
          'Dados financeiros da igreja: contribuições (contribuinte, valor, data e forma de pagamento), despesas, contas a pagar, ' +
            'saldos, fechamentos mensais e comprovantes anexados.',
          'Registros de auditoria: quem fez cada alteração, quando e o que mudou.',
          'Dados técnicos: endereço IP, navegador, data e hora de acesso e registros de erro. Esses registros não incluem ' +
            'conteúdo pessoal ou financeiro.',
        ],
      ],
    },
    {
      id: 'dados-sensiveis',
      title: '4. Dados sensíveis',
      blocks: [
        'Pela LGPD, a informação de que uma pessoa é membro de uma igreja revela convicção religiosa e é considerada dado ' +
          'pessoal sensível (art. 5º, II). Por isso:',
        [
          'a igreja registra o consentimento do membro no próprio cadastro antes de tratar esses dados;',
          'dados como nascimento, batismo e endereço só aparecem para usuários com permissão específica;',
          'esses dados nunca são usados para publicidade, perfilamento ou qualquer finalidade alheia à gestão da igreja.',
        ],
      ],
    },
    {
      id: 'finalidades',
      title: '5. Para que usamos os dados',
      blocks: [
        [
          'Prestar o serviço contratado pela igreja: cadastros, lançamentos, relatórios e fechamentos (execução de contrato, ' +
            'art. 7º, V).',
          'Manter os registros financeiros e contábeis que a igreja precisa guardar (cumprimento de obrigação legal, art. 7º, II).',
          'Tratar os dados de membros que revelam convicção religiosa (consentimento específico coletado pela igreja, art. 11, I).',
          'Proteger as contas, prevenir fraudes e manter a trilha de auditoria (legítimo interesse e garantia da prevenção à ' +
            'fraude e à segurança do titular, arts. 7º, IX, e 11, II, g).',
          'Enviar e-mails do serviço, como convites, recuperação de senha e avisos de contas a vencer. Não enviamos publicidade.',
        ],
      ],
    },
    {
      id: 'compartilhamento',
      title: '6. Com quem compartilhamos',
      blocks: [
        'Não vendemos nem alugamos dados pessoais. Compartilhamos apenas com fornecedores necessários para o funcionamento ' +
          'do sistema, que atuam como suboperadores e seguem obrigações de confidencialidade e segurança:',
        [
          'Supabase: banco de dados, autenticação e armazenamento de comprovantes;',
          'provedor de e-mail transacional: envio de convites, recuperação de senha e avisos;',
          'provedor de hospedagem da aplicação;',
          'serviço de monitoramento de erros, que recebe apenas informações técnicas;',
          'ViaCEP: ao preencher um endereço, apenas o CEP digitado é consultado para completar logradouro, bairro e cidade.',
        ],
        'Dados também podem ser fornecidos a autoridades públicas quando houver obrigação legal ou ordem judicial.',
        'Alguns desses fornecedores podem processar dados fora do Brasil. Nesses casos, a transferência segue as hipóteses do ' +
          'art. 33 da LGPD, com cláusulas contratuais e garantias de proteção equivalentes.',
      ],
    },
    {
      id: 'armazenamento-local',
      title: '7. Armazenamento no navegador',
      blocks: [
        'O sistema não usa cookies de publicidade nem de rastreamento. Guardamos no seu navegador apenas o necessário para ' +
          'o funcionamento: a sessão de acesso, a preferência de tema (claro ou escuro) e, se você marcar a opção, o e-mail ' +
          'de login para o próximo acesso. Você pode apagar essas informações a qualquer momento saindo do sistema ou ' +
          'limpando os dados do site no navegador.',
      ],
    },
    {
      id: 'seguranca',
      title: '8. Como protegemos os dados',
      blocks: [
        [
          'isolamento dos dados de cada igreja no banco de dados;',
          'conexões criptografadas (HTTPS) em todo o tráfego;',
          'verificação em duas etapas para perfis administrativos;',
          'acesso controlado por perfis e permissões definidos pela igreja;',
          'trilha de auditoria imutável das alterações;',
          'cópias de segurança e testes periódicos de restauração.',
        ],
        'Em caso de incidente de segurança que possa causar risco ou dano relevante, comunicaremos a igreja, a Autoridade ' +
          'Nacional de Proteção de Dados (ANPD) e os titulares afetados, conforme o art. 48 da LGPD.',
      ],
    },
    {
      id: 'retencao',
      title: '9. Por quanto tempo guardamos',
      blocks: [
        [
          'Dados da igreja: enquanto a conta da igreja estiver ativa.',
          'Registros de auditoria e comprovantes: no mínimo 5 anos, para atender a obrigações legais e contábeis.',
          'Igreja cancelada: os dados ficam guardados por 90 dias, para eventual exportação, e depois são anonimizados ou ' +
            'excluídos.',
          'Membro excluído: o cadastro sai das listas, mas o histórico financeiro é preservado. A pedido do titular, os dados ' +
            'pessoais são anonimizados, mantendo apenas os totais financeiros sem identificação.',
        ],
      ],
    },
    {
      id: 'direitos',
      title: '10. Seus direitos',
      blocks: [
        'Pelo art. 18 da LGPD, você pode solicitar:',
        [
          'confirmação de que tratamos seus dados e acesso a eles;',
          'correção de dados incompletos, inexatos ou desatualizados;',
          'anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade com a lei;',
          'portabilidade dos dados;',
          'informação sobre com quem seus dados foram compartilhados;',
          'revogação do consentimento, a qualquer momento.',
        ],
        'Usuários podem corrigir os próprios dados em Meu perfil. Membros e contribuintes devem procurar primeiro a ' +
          'secretaria da sua igreja, que é a controladora dos dados. Se preferir, escreva para o nosso encarregado: ' +
          'encaminharemos o pedido à igreja responsável e acompanharemos a resposta.',
      ],
    },
    {
      id: 'contato',
      title: '11. Encarregado e contato',
      blocks: [
        `Encarregado pelo tratamento de dados pessoais (DPO): ${E.dpo}. E-mail: ${E.email}.`,
        'Você também pode apresentar reclamação à ANPD pelo site gov.br/anpd.',
      ],
    },
    {
      id: 'alteracoes',
      title: '12. Alterações desta política',
      blocks: [
        'Esta política pode ser atualizada para refletir mudanças no sistema ou na legislação. Mudanças relevantes serão ' +
          'avisadas no próprio sistema. A data da última atualização aparece no topo desta página.',
      ],
    },
  ],
};

export const TERMS_OF_USE: LegalDocument = {
  key: 'terms',
  title: 'Termos de Uso',
  summary: `As regras para usar o ${E.product}: o que oferecemos, o que esperamos de cada igreja e usuário e como tratamos a conta.`,
  updatedAt: UPDATED_AT,
  sections: [
    {
      id: 'aceitacao',
      title: '1. Aceitação',
      blocks: [
        `Estes termos regem o uso do ${E.product}, mantido por ${E.company} (CNPJ ${E.document}). Ao aceitar um convite ` +
          'ou acessar o sistema, você declara que leu e concorda com estes termos e com a Política de Privacidade.',
        'Se você usa o sistema em nome de uma igreja, declara também que tem autorização para isso.',
      ],
    },
    {
      id: 'servico',
      title: '2. O serviço',
      blocks: [
        `O ${E.product} oferece ferramentas para a gestão administrativa e financeira de igrejas: cadastro de membros, ` +
          'contribuições, despesas, contas a pagar, fechamentos mensais, relatórios, equipe e auditoria.',
        'O sistema organiza informações, mas não substitui a contabilidade, a assessoria jurídica nem as obrigações fiscais da ' +
          'igreja, que continuam sob responsabilidade dela.',
      ],
    },
    {
      id: 'acesso',
      title: '3. Acesso e conta',
      blocks: [
        [
          'Não há cadastro público: cada igreja é criada pela plataforma, e os usuários entram somente por convite do ' +
            'administrador da igreja.',
          'A conta é pessoal e intransferível. Não compartilhe sua senha nem os códigos de verificação.',
          'Perfis administrativos devem usar a verificação em duas etapas.',
          'Avise o administrador da sua igreja imediatamente se suspeitar de uso indevido da sua conta.',
        ],
      ],
    },
    {
      id: 'igreja',
      title: '4. Responsabilidades da igreja',
      blocks: [
        [
          'definir quem tem acesso e com quais permissões, e revogar acessos de quem deixar a função;',
          'cadastrar informações verdadeiras e mantê-las atualizadas;',
          'obter o consentimento dos membros para o tratamento de dados sensíveis e atender aos pedidos dos titulares, ' +
            'como controladora dos dados;',
          'conferir lançamentos, fechamentos e relatórios antes de usá-los em prestações de contas.',
        ],
      ],
    },
    {
      id: 'condutas',
      title: '5. Condutas proibidas',
      blocks: [
        [
          'usar o sistema para fins ilícitos ou alheios à gestão da igreja;',
          'tentar acessar dados de outra igreja, de outro usuário ou áreas sem permissão;',
          'testar vulnerabilidades, sobrecarregar o serviço ou contornar mecanismos de segurança sem autorização por escrito;',
          'inserir conteúdo malicioso, ofensivo ou que viole direitos de terceiros;',
          'copiar, revender ou fazer engenharia reversa do sistema.',
        ],
      ],
    },
    {
      id: 'registros',
      title: '6. Registros financeiros e auditoria',
      blocks: [
        'Para preservar a transparência, lançamentos financeiros não são apagados: são cancelados ou estornados com motivo, ' +
          'e o histórico permanece visível. Toda alteração relevante gera um registro de auditoria com autor, data e ' +
          'conteúdo, que não pode ser editado.',
      ],
    },
    {
      id: 'situacao',
      title: '7. Período de teste e situação da conta',
      blocks: [
        [
          'Teste: a igreja começa com 30 dias de uso completo.',
          'Ativa: uso regular, conforme o plano contratado.',
          'Em atraso: aviso de pendência, com prazo de carência para regularização.',
          'Suspensa: acesso apenas para consulta e exportação dos dados.',
          'Cancelada: o acesso é encerrado, e os dados ficam guardados por 90 dias antes da anonimização ou exclusão.',
        ],
      ],
    },
    {
      id: 'dados',
      title: '8. Dados da igreja',
      blocks: [
        'Os dados cadastrados pertencem à igreja. Ela pode solicitar a exportação deles a qualquer momento, inclusive durante ' +
          'a suspensão e nos 90 dias seguintes ao cancelamento. O tratamento de dados pessoais segue a Política de Privacidade.',
      ],
    },
    {
      id: 'disponibilidade',
      title: '9. Disponibilidade e suporte',
      blocks: [
        'Trabalhamos para manter o sistema disponível de forma contínua, com cópias de segurança e monitoramento. Podem ocorrer ' +
          'interrupções para manutenção, preferencialmente fora do horário comercial e com aviso prévio quando programadas, ' +
          'ou por falhas de terceiros fora do nosso controle.',
      ],
    },
    {
      id: 'propriedade',
      title: '10. Propriedade intelectual',
      blocks: [
        `O sistema, sua marca, seu código e seu layout pertencem a ${E.company}. O uso concedido é pessoal, não exclusivo ` +
          'e limitado à gestão da igreja durante a vigência da conta.',
      ],
    },
    {
      id: 'responsabilidade',
      title: '11. Limitação de responsabilidade',
      blocks: [
        'Não respondemos por decisões tomadas com base em informações cadastradas incorretamente, por acessos feitos com ' +
          'credenciais fornecidas pelo próprio usuário a terceiros, nem por danos indiretos ou lucros cessantes, nos limites ' +
          'permitidos pela legislação brasileira.',
      ],
    },
    {
      id: 'encerramento',
      title: '12. Suspensão e encerramento',
      blocks: [
        'Podemos suspender acessos que violem estes termos ou coloquem em risco a segurança do sistema ou de outras igrejas. ' +
          'O administrador da igreja pode revogar o acesso de qualquer usuário a qualquer momento.',
      ],
    },
    {
      id: 'alteracoes',
      title: '13. Alterações destes termos',
      blocks: [
        'Estes termos podem ser atualizados. Mudanças relevantes serão avisadas no sistema com antecedência razoável. ' +
          'Continuar usando o sistema depois da vigência significa concordar com a nova versão.',
      ],
    },
    {
      id: 'foro',
      title: '14. Lei aplicável e foro',
      blocks: [
        `Estes termos seguem a legislação brasileira. Fica eleito o foro da comarca de ${E.forum} para resolver eventuais ` +
          'conflitos, ressalvado o direito do consumidor de ajuizar ação no próprio domicílio. ' +
          `Dúvidas: ${E.email}.`,
      ],
    },
  ],
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentKey, LegalDocument> = {
  privacy: PRIVACY_POLICY,
  terms: TERMS_OF_USE,
};
