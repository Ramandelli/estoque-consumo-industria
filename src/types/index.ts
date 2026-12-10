export type Perfil = 'ADMIN' | 'USUARIO';

export interface Usuario {
  id: string;
  username: string;
  senha_hash: string;
  nome: string | null;
  perfil: Perfil;
  primeiro_acesso: boolean;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export type Unidade = 'UN' | 'CX' | 'PCT' | 'LT' | 'KG' | 'JG';

export interface Produto {
  id: string;
  codigo: string | null;
  descricao: string;
  unidade: Unidade;
  estoque_minimo: number;
  estoque_atual: number;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Colaborador {
  id: string;
  nome: string;
  setor: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export type TipoMovimentacao = 'ENTRADA' | 'SAIDA' | 'ESTORNO_ENTRADA' | 'ESTORNO_SAIDA' | 'CONDICIONAL' | 'DEVOLUCAO_CONDICIONAL';

export interface Movimentacao {
  id: string;
  produto_id: string;
  tipo: TipoMovimentacao;
  quantidade: number;
  colaborador_id: string | null;
  usuario_id: string | null;
  usuario_nome: string | null;
  observacao: string | null;
  estornada: boolean;
  estornada_de: string | null;
  estornada_at: string | null;
  estornada_usuario_id: string | null;
  estornada_usuario_nome: string | null;
  estornada_motivo: string | null;
  created_at: string;
  produto?: { descricao: string; unidade: Unidade } | null;
  colaborador?: { nome: string; setor: string | null } | null;
}

export type StatusCondicional = 'ABERTA' | 'DEVOLVIDA';
export type TipoEventoCondicional = 'RETIRADA' | 'DEVOLUCAO' | 'EXTENSAO';

export interface Condicional {
  id: string;
  numero: number;
  produto_id: string;
  colaborador_id: string;
  quantidade_retirada: number;
  quantidade_devolvida: number;
  retirada_at: string;
  vencimento_at: string;
  status: StatusCondicional;
  devolvida_at: string | null;
  usuario_id: string | null;
  usuario_nome: string | null;
  observacao: string | null;
  created_at: string;
  produto?: { descricao: string; unidade: Unidade } | null;
  colaborador?: { nome: string; setor: string | null } | null;
}

export interface CondicionalEvento {
  id: string;
  condicional_id: string;
  tipo: TipoEventoCondicional;
  quantidade: number | null;
  ocorrido_at: string;
  usuario_id: string | null;
  usuario_nome: string | null;
  observacao: string | null;
}

export interface MovimentacaoWithRelations extends Movimentacao {
  produto_descricao?: string;
  produto_unidade?: Unidade;
  colaborador_nome?: string | null;
  colaborador_setor?: string | null;
}
