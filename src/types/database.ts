// ============================================================================
// Tipagem TypeScript do Schema PostgreSQL / Supabase
// Espelha com 100% de precisão as 6 tabelas de src/db/schema_vitrine.sql
// ============================================================================

export type PapelUsuarioDb = 'gestao' | 'balcao' | 'producao';

export type CategoriaProdutoDb =
  | 'panificacao'
  | 'salgados_terceirizados'
  | 'bolos_confeitaria'
  | 'bebidas'
  | 'tapioca_lanches'
  | 'frios'
  | 'outros';

export type OrigemProdutoDb = 'producao_propria' | 'terceirizado' | 'revenda';

export type UnidadeControleDb = 'unidade' | 'bandeja' | 'duzia' | 'kg';

export type NivelAlertaDb = 'atencao' | 'critico';

export type StatusAlertaDb = 'aberto' | 'resolvido';

export type Database = {
  public: {
    Tables: {
      usuarios: {
        Row: {
          id: string;
          auth_user_id: string | null;
          nome: string;
          papel: PapelUsuarioDb;
          ativo: boolean;
          criado_em: string;
        };
        Insert: {
          id?: string;
          auth_user_id?: string | null;
          nome: string;
          papel: PapelUsuarioDb;
          ativo?: boolean;
          criado_em?: string;
        };
        Update: {
          id?: string;
          auth_user_id?: string | null;
          nome?: string;
          papel?: PapelUsuarioDb;
          ativo?: boolean;
          criado_em?: string;
        };
        Relationships: [];
      };
      produtos: {
        Row: {
          id: string;
          codigo_referencia: string;
          nome: string;
          categoria: CategoriaProdutoDb;
          origem: OrigemProdutoDb;
          unidade_controle: UnidadeControleDb;
          capacidade_bandeja: number | null;
          ativo: boolean;
          criado_em: string;
        };
        Insert: {
          id?: string;
          codigo_referencia: string;
          nome: string;
          categoria: CategoriaProdutoDb;
          origem: OrigemProdutoDb;
          unidade_controle?: UnidadeControleDb;
          capacidade_bandeja?: number | null;
          ativo?: boolean;
          criado_em?: string;
        };
        Update: {
          id?: string;
          codigo_referencia?: string;
          nome?: string;
          categoria?: CategoriaProdutoDb;
          origem?: OrigemProdutoDb;
          unidade_controle?: UnidadeControleDb;
          capacidade_bandeja?: number | null;
          ativo?: boolean;
          criado_em?: string;
        };
        Relationships: [];
      };
      estoque_vitrine: {
        Row: {
          id: string;
          produto_id: string;
          saldo_atual: number;
          estoque_minimo: number;
          estoque_ideal: number;
          atualizado_em: string;
        };
        Insert: {
          id?: string;
          produto_id: string;
          saldo_atual?: number;
          estoque_minimo?: number;
          estoque_ideal?: number;
          atualizado_em?: string;
        };
        Update: {
          id?: string;
          produto_id?: string;
          saldo_atual?: number;
          estoque_minimo?: number;
          estoque_ideal?: number;
          atualizado_em?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'estoque_vitrine_produto_id_fkey';
            columns: ['produto_id'];
            isOneToOne: true;
            referencedRelation: 'produtos';
            referencedColumns: ['id'];
          },
        ];
      };
      conferencias_vitrine: {
        Row: {
          id: string;
          produto_id: string;
          usuario_id: string;
          quantidade_digitada: number;
          saldo_anterior: number;
          diferenca: number;
          criado_em: string;
        };
        Insert: {
          id?: string;
          produto_id: string;
          usuario_id?: string;
          quantidade_digitada: number;
          saldo_anterior: number;
          diferenca: number;
          criado_em?: string;
        };
        Update: {
          id?: string;
          produto_id?: string;
          usuario_id?: string;
          quantidade_digitada?: number;
          saldo_anterior?: number;
          diferenca?: number;
          criado_em?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'conferencias_vitrine_produto_id_fkey';
            columns: ['produto_id'];
            isOneToOne: false;
            referencedRelation: 'produtos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'conferencias_vitrine_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      alertas_reposicao: {
        Row: {
          id: string;
          produto_id: string;
          nivel: NivelAlertaDb;
          status: StatusAlertaDb;
          aberto_por: string | null;
          resolvido_por: string | null;
          criado_em: string;
          resolvido_em: string | null;
        };
        Insert: {
          id?: string;
          produto_id: string;
          nivel: NivelAlertaDb;
          status?: StatusAlertaDb;
          aberto_por?: string | null;
          resolvido_por?: string | null;
          criado_em?: string;
          resolvido_em?: string | null;
        };
        Update: {
          id?: string;
          produto_id?: string;
          nivel?: NivelAlertaDb;
          status?: StatusAlertaDb;
          aberto_por?: string | null;
          resolvido_por?: string | null;
          criado_em?: string;
          resolvido_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'alertas_reposicao_produto_id_fkey';
            columns: ['produto_id'];
            isOneToOne: false;
            referencedRelation: 'produtos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'alertas_reposicao_aberto_por_fkey';
            columns: ['aberto_por'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'alertas_reposicao_resolvido_por_fkey';
            columns: ['resolvido_por'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      reposicoes_vitrine: {
        Row: {
          id: string;
          produto_id: string;
          alerta_id: string | null;
          usuario_id: string;
          quantidade_reposta: number;
          criado_em: string;
        };
        Insert: {
          id?: string;
          produto_id: string;
          alerta_id?: string | null;
          usuario_id?: string;
          quantidade_reposta: number;
          criado_em?: string;
        };
        Update: {
          id?: string;
          produto_id?: string;
          alerta_id?: string | null;
          usuario_id?: string;
          quantidade_reposta?: number;
          criado_em?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reposicoes_vitrine_produto_id_fkey';
            columns: ['produto_id'];
            isOneToOne: false;
            referencedRelation: 'produtos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reposicoes_vitrine_alerta_id_fkey';
            columns: ['alerta_id'];
            isOneToOne: false;
            referencedRelation: 'alertas_reposicao';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reposicoes_vitrine_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      vitra_registrar_reposicao: {
        Args: {
          p_produto_id: string;
          p_quantidade: number;
        };
        Returns: number;
      };
      vitra_registrar_contagem_lote: {
        Args: {
          p_itens: unknown;
          p_criado_em: string;
          p_atualizar_saldo: boolean;
        };
        Returns: Database['public']['Tables']['conferencias_vitrine']['Row'][];
      };
      vitra_usuario_id: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      vitra_eh_equipe: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      vitra_eh_gestao: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type UsuarioRow = Database['public']['Tables']['usuarios']['Row'];
export type ProdutoRow = Database['public']['Tables']['produtos']['Row'];
export type EstoqueVitrineRow =
  Database['public']['Tables']['estoque_vitrine']['Row'];
export type ConferenciaVitrineRow =
  Database['public']['Tables']['conferencias_vitrine']['Row'];
export type AlertaReposicaoRow =
  Database['public']['Tables']['alertas_reposicao']['Row'];
export type ReposicaoVitrineRow =
  Database['public']['Tables']['reposicoes_vitrine']['Row'];
