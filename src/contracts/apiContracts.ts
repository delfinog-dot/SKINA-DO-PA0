/**
 * Contratos técnicos REST da aplicação Vitra (escopo exclusivo de vitrine).
 * Rotas legadas de notas fiscais (/api/notas e /api/notas/*) permanecem bloqueadas com HTTP 403 no servidor.
 */

export interface EndpointRestEspecificacao {
  metodo: 'GET' | 'POST';
  rota: string;
  ativo: boolean;
  descricao: string;
}

export const DEFINICAO_ENDPOINTS_REST: readonly EndpointRestEspecificacao[] =
  [] as const;
