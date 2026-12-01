import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import {
  NOME_CLIENTE_LOJA,
  NOME_SISTEMA,
  SUBTITULO_AMBIENTE,
} from '../data/seedData.ts';
import {
  MENSAGEM_SUPABASE_NAO_CONFIGURADO,
  supabase,
  supabaseConfigurado,
} from '../lib/supabase.ts';
import { obterPerfilAutenticado } from '../services/vitraService.ts';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';

function traduzirErroAuth(mensagemOriginal: string): string {
  const msg = mensagemOriginal.toLowerCase();
  if (
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_credentials')
  ) {
    return 'E-mail ou senha incorretos. Verifique suas credenciais e tente novamente.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Seu e-mail ainda não foi confirmado no Supabase Auth.';
  }
  if (msg.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.';
  }
  return `Não foi possível entrar: ${mensagemOriginal}`;
}

export function LoginView() {
  const { online, carregandoSessao, definirSessaoAutenticada } = useBakery();

  const [email, setEmail] = useState<string>('');
  const [senha, setSenha] = useState<string>('');
  const [mostrarSenha, setMostrarSenha] = useState<boolean>(false);
  const [autenticando, setAutenticando] = useState<boolean>(false);
  const [erro, setErro] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);

    if (!supabaseConfigurado || !supabase) {
      setErro(MENSAGEM_SUPABASE_NAO_CONFIGURADO);
      return;
    }

    const emailLimpo = email.trim().toLowerCase();
    if (!emailLimpo || !senha) {
      setErro('Preencha o e-mail e a senha para entrar.');
      return;
    }

    setAutenticando(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword(
        {
          email: emailLimpo,
          password: senha,
        }
      );

      if (authError || !data.user) {
        setErro(
          traduzirErroAuth(
            authError?.message ?? 'Falha na autenticação com o Supabase.'
          )
        );
        return;
      }

      const perfilUsuario = await obterPerfilAutenticado(data.user.id);

      if (!perfilUsuario || !perfilUsuario.ativo) {
        await supabase.auth.signOut();
        setErro(
          'Sua conta foi autenticada, mas não está vinculada ou ativa em public.usuarios. Solicite a ativação do acesso à gestão.'
        );
        return;
      }

      await definirSessaoAutenticada(perfilUsuario, data.user.email);
    } catch (err) {
      await supabase.auth.signOut().catch(() => undefined);
      setErro(
        err instanceof Error
          ? err.message
          : 'Erro inesperado ao validar o acesso na vitrine.'
      );
    } finally {
      setAutenticando(false);
    }
  };

  return (
    <div
      data-testid="login-view"
      className="flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#F2E9DF] px-4 py-8 text-[#2C1E18] sm:px-6"
    >
      {!online && (
        <div
          role="alert"
          data-testid="offline-banner"
          className="mx-auto mb-4 flex w-full max-w-md items-center justify-center gap-2 rounded-2xl border border-[#B53A22]/40 bg-[#9A2F1B] px-4 py-3 text-center text-xs font-semibold text-[#FAF4EC] sm:text-sm"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Sem conexão com a internet — verifique sua rede para entrar</span>
        </div>
      )}

      <div className="w-full max-w-md space-y-6">
        {/* Identidade Vitra | Skina do Pão */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#4A3228] text-[#FAF4EC] shadow-vitra">
            <ProductIcon icone="pao_frances" className="h-7 w-7" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#2C1E18]">
            {NOME_SISTEMA}
          </h1>
          <p className="mt-1 text-sm font-semibold text-[#C86D51]">
            {NOME_CLIENTE_LOJA}
          </p>
          <p className="mt-0.5 text-xs text-[#6E584C]">{SUBTITULO_AMBIENTE}</p>

          {supabaseConfigurado && (
            <span
              data-testid="login-auth-badge"
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#4E7A58]/35 bg-[#E7F2EA] px-2.5 py-1 text-[11px] font-semibold text-[#2A4C32]"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#4E7A58]" />
              <span>Acesso autenticado · Equipe autorizada</span>
            </span>
          )}
        </div>

        {/* Aviso explícito caso .env.local não tenha VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY */}
        {!supabaseConfigurado && (
          <div
            role="alert"
            data-testid="supabase-config-warning"
            className="rounded-2xl border border-[#B45309]/45 bg-[#FBF0D9] p-4 text-[#78350F] shadow-vitra"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
              <div className="space-y-1.5 text-xs leading-relaxed sm:text-sm">
                <p className="font-bold text-[#2C1E18]">
                  Configuração do Supabase pendente
                </p>
                <p>
                  Para autenticar e sincronizar a vitrine em tempo real, defina{' '}
                  <code className="rounded bg-[#EDE0D1] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#4A3228]">
                    VITE_SUPABASE_URL
                  </code>{' '}
                  e{' '}
                  <code className="rounded bg-[#EDE0D1] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#4A3228]">
                    VITE_SUPABASE_ANON_KEY
                  </code>{' '}
                  no arquivo{' '}
                  <code className="rounded bg-[#EDE0D1] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#4A3228]">
                    .env.local
                  </code>{' '}
                  e reinicie o servidor.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Cartão de Login com E-mail e Senha */}
        <div className="rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-5 shadow-vitra sm:p-6">
          {carregandoSessao ? (
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-[180px] flex-col items-center justify-center gap-3 text-center text-sm font-medium text-[#6E584C]"
            >
              <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
              <span>Verificando sessão ativa...</span>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              data-testid="email-login-form"
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#4A3228] sm:text-sm"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[#C86D51]" />
                  <span>E-mail</span>
                </label>
                <input
                  id="login-email"
                  data-testid="login-email-input"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="equipe@skinadopao.com.br"
                  value={email}
                  disabled={!supabaseConfigurado || autenticando}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (erro) setErro(null);
                  }}
                  required
                  className="min-h-[48px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-4 text-sm font-medium text-[#2C1E18] placeholder:text-[#9A8577] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#4A3228] sm:text-sm"
                >
                  <Lock className="h-4 w-4 shrink-0 text-[#C86D51]" />
                  <span>Senha</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="login-password"
                    data-testid="login-password-input"
                    type={mostrarSenha ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Digite sua senha"
                    value={senha}
                    disabled={!supabaseConfigurado || autenticando}
                    onChange={(e) => {
                      setSenha(e.target.value);
                      if (erro) setErro(null);
                    }}
                    required
                    className="min-h-[48px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-4 pr-12 text-sm font-medium text-[#2C1E18] placeholder:text-[#9A8577] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha((prev) => !prev)}
                    disabled={!supabaseConfigurado || autenticando}
                    aria-label={
                      mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'
                    }
                    className="absolute right-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#6E584C] transition-colors hover:bg-[#EDE0D1] hover:text-[#2C1E18] disabled:opacity-50"
                  >
                    {mostrarSenha ? (
                      <EyeOff className="h-4 w-4 shrink-0" />
                    ) : (
                      <Eye className="h-4 w-4 shrink-0" />
                    )}
                  </button>
                </div>
              </div>

              {erro && (
                <div
                  role="alert"
                  data-testid="login-error-msg"
                  className="rounded-xl border border-[#B53A22]/35 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-[#9A2F1B]"
                >
                  {erro}
                </div>
              )}

              <button
                type="submit"
                disabled={!supabaseConfigurado || autenticando}
                data-testid="login-submit-btn"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#4A3228] px-4 py-3 text-sm font-semibold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {autenticando ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Autenticando...</span>
                  </>
                ) : (
                  <>
                    <span>Entrar na Vitrine</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
