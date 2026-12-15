import { useEffect, useRef } from 'react';

/**
 * Gerencia acessibilidade de modais (WCAG 2.1):
 * - Fecha ao pressionar a tecla Escape (quando não estiver bloqueado em operação);
 * - Bloqueia o scroll do <body> enquanto o modal estiver aberto;
 * - Restaura o foco para o elemento que abriu o modal ao fechar/desmontar.
 */
export function useDialogAcessivel(params: {
  aberto: boolean;
  bloqueado?: boolean;
  onFechar: () => void;
}): void {
  const { aberto, bloqueado = false, onFechar } = params;
  const onFecharRef = useRef(onFechar);
  onFecharRef.current = onFechar;

  const bloqueadoRef = useRef(bloqueado);
  bloqueadoRef.current = bloqueado;

  useEffect(() => {
    if (!aberto || typeof document === 'undefined') {
      return;
    }

    const elementoAnterior =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !bloqueadoRef.current) {
        e.preventDefault();
        e.stopPropagation();
        onFecharRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = overflowAnterior;
      if (elementoAnterior && typeof elementoAnterior.focus === 'function') {
        try {
          elementoAnterior.focus({ preventScroll: true });
        } catch {
          // Ignora se o elemento anterior tiver sido removido do DOM
        }
      }
    };
  }, [aberto]);
}

const TECLAS_INVALIDAS_INTEIRO = new Set(['e', 'E', '+', '-', '.', ',']);

export const MAX_DIGITOS_INPUT_VITRINE = 3;

/**
 * Impede digitação de caracteres científicos/sinais/decimais em <input type="number"> inteiros.
 */
export function bloquearTeclasNaoInteiras(e: {
  key: string;
  preventDefault: () => void;
}): void {
  if (TECLAS_INVALIDAS_INTEIRO.has(e.key)) {
    e.preventDefault();
  }
}

/**
 * Limita entradas numéricas de vitrine a no máximo 3 dígitos inteiros (0..999 no campo, validado até 120).
 */
export function limitarTresDigitosInteiros(valorBruto: string): string {
  if (!valorBruto) return '';
  return valorBruto.replace(/\D/g, '').slice(0, MAX_DIGITOS_INPUT_VITRINE);
}
