import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BarcodeFormat,
  BrowserMultiFormatReader,
  type IScannerControls,
} from '@zxing/browser';
import { DecodeHintType } from '@zxing/library';
import {
  AlertTriangle,
  Camera,
  Check,
  Keyboard,
  Loader2,
  ScanLine,
  X,
} from 'lucide-react';
import { extrairCodigoLimpoDeLeitura } from '../../domain/vitraEngine.ts';
import { useDialogAcessivel } from '../../utils/a11yHooks.ts';

interface BarcodeDetectadoItem {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectadoItem[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

const FORMATOS_NATIVOS_DESEJADOS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'itf',
  'qr_code',
];

const FORMATOS_ZXING_FALLBACK: BarcodeFormat[] = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
];

function diagnosticarErroCamera(erro: unknown): string {
  const nome =
    typeof erro === 'object' && erro !== null && 'name' in erro
      ? String((erro as { name?: unknown }).name ?? '')
      : '';

  if (
    nome === 'NotAllowedError' ||
    nome === 'PermissionDeniedError' ||
    nome === 'SecurityError'
  ) {
    return 'Permissão da câmera negada. Permita o uso da câmera nas configurações do navegador ou digite o código / use o leitor físico abaixo.';
  }

  if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError') {
    return 'Nenhuma câmera foi encontrada neste dispositivo. Digite o código ou use o leitor físico com Enter abaixo.';
  }

  if (nome === 'NotReadableError' || nome === 'TrackStartError') {
    return 'A câmera está sendo usada por outro aplicativo. Feche o outro app ou digite o código manualmente abaixo.';
  }

  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'O acesso à câmera exige conexão segura (HTTPS). Digite o código ou use o leitor físico com Enter abaixo.';
  }

  return 'Não foi possível acessar a câmera (verifique permissão e HTTPS). Digite o código ou use o leitor com Enter abaixo.';
}

interface BarcodeScannerModalProps {
  aberto: boolean;
  titulo?: string;
  onFechar: () => void;
  onCodigoLido: (codigoLimpo: string) => void;
}

export function BarcodeScannerModal({
  aberto,
  titulo = 'Ler código de barras ou QR Code',
  onFechar,
  onCodigoLido,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingControlsRef = useRef<IScannerControls | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const onCodigoLidoRef = useRef(onCodigoLido);
  onCodigoLidoRef.current = onCodigoLido;

  const [codigoManual, setCodigoManual] = useState<string>('');
  const [statusCamera, setStatusCamera] = useState<
    'iniciando' | 'ativa' | 'sem_suporte' | 'erro'
  >('iniciando');
  const [modoDecodificador, setModoDecodificador] = useState<
    'nativo' | 'fallback' | null
  >(null);
  const [mensagemCamera, setMensagemCamera] = useState<string>('');

  useDialogAcessivel({
    aberto,
    onFechar,
  });

  useEffect(() => {
    if (!aberto) {
      setCodigoManual('');
      setModoDecodificador(null);
      return;
    }

    let cancelado = false;
    let concluido = false;
    let timerId: number | null = null;

    const encerrarCamera = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (zxingControlsRef.current) {
        try {
          zxingControlsRef.current.stop();
        } catch {
          // ignora erro ao encerrar controle ZXing
        }
        zxingControlsRef.current = null;
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const emitirCodigoDetectado = (valorBruto: string) => {
      if (cancelado || concluido) return;
      const limpo = extrairCodigoLimpoDeLeitura(valorBruto);
      if (!limpo) return;
      concluido = true;
      encerrarCamera();
      onCodigoLidoRef.current(limpo);
    };

    const iniciarDecodificadorFallbackZxing = async (
      stream: MediaStream,
      videoEl: HTMLVideoElement
    ) => {
      const hints = new Map<DecodeHintType, unknown>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, FORMATOS_ZXING_FALLBACK);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 220,
        delayBetweenScanSuccess: 500,
      });

      const controls = await reader.decodeFromStream(
        stream,
        videoEl,
        (result) => {
          if (cancelado || concluido || !result) return;
          emitirCodigoDetectado(result.getText());
        }
      );

      if (cancelado || concluido) {
        controls.stop();
        return;
      }

      zxingControlsRef.current = controls;
      setModoDecodificador('fallback');
    };

    const iniciarLeitura = async () => {
      setStatusCamera('iniciando');
      setMensagemCamera('');
      setModoDecodificador(null);

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        if (!cancelado) {
          setStatusCamera('sem_suporte');
          setMensagemCamera(
            'A leitura por câmera exige conexão segura (HTTPS). Digite o código ou use o leitor físico com Enter abaixo.'
          );
          window.setTimeout(() => {
            manualInputRef.current?.focus();
          }, 60);
        }
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelado) {
          setStatusCamera('sem_suporte');
          setMensagemCamera(
            'Câmera indisponível neste navegador ou ambiente (verifique se está em HTTPS). Digite o código ou use o leitor com Enter abaixo.'
          );
          window.setTimeout(() => {
            manualInputRef.current?.focus();
          }, 60);
        }
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
        } catch (errPrimario) {
          const nomeErro =
            typeof errPrimario === 'object' &&
            errPrimario !== null &&
            'name' in errPrimario
              ? String((errPrimario as { name?: unknown }).name ?? '')
              : '';
          if (
            nomeErro === 'OverconstrainedError' ||
            nomeErro === 'ConstraintNotSatisfiedError'
          ) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw errPrimario;
          }
        }

        if (cancelado) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (!videoEl) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        videoEl.setAttribute('playsinline', 'true');
        videoEl.muted = true;
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => undefined);

        if (cancelado) {
          encerrarCamera();
          return;
        }

        setStatusCamera('ativa');

        // 1) Tenta detector nativo window.BarcodeDetector quando disponível
        const win = window as unknown as {
          BarcodeDetector?: BarcodeDetectorConstructor;
        };

        let detectorNativo: BarcodeDetectorInstance | null = null;
        if (win.BarcodeDetector) {
          try {
            let formatosParaUsar = FORMATOS_NATIVOS_DESEJADOS;
            if (typeof win.BarcodeDetector.getSupportedFormats === 'function') {
              const suportados = await win.BarcodeDetector.getSupportedFormats();
              const intersecao = FORMATOS_NATIVOS_DESEJADOS.filter((f) =>
                suportados.includes(f)
              );
              formatosParaUsar = intersecao;
            }
            if (formatosParaUsar.length > 0) {
              detectorNativo = new win.BarcodeDetector({
                formats: formatosParaUsar,
              });
            }
          } catch {
            detectorNativo = null;
          }
        }

        if (detectorNativo) {
          setModoDecodificador('nativo');
          let detectando = false;
          let falhasNativasSeguidas = 0;

          timerId = window.setInterval(() => {
            if (
              cancelado ||
              concluido ||
              detectando ||
              !videoRef.current ||
              videoRef.current.readyState < 2
            ) {
              return;
            }
            detectando = true;
            detectorNativo!
              .detect(videoRef.current)
              .then((resultados) => {
                falhasNativasSeguidas = 0;
                if (cancelado || concluido || resultados.length === 0) return;
                emitirCodigoDetectado(resultados[0]?.rawValue ?? '');
              })
              .catch(() => {
                falhasNativasSeguidas += 1;
                // Caso BarcodeDetector falhe em runtime no dispositivo, migra automaticamente para o fallback ZXing
                if (
                  falhasNativasSeguidas >= 3 &&
                  !cancelado &&
                  !concluido &&
                  streamRef.current &&
                  videoRef.current
                ) {
                  if (timerId !== null) {
                    window.clearInterval(timerId);
                    timerId = null;
                  }
                  void iniciarDecodificadorFallbackZxing(
                    streamRef.current,
                    videoRef.current
                  ).catch(() => undefined);
                }
              })
              .finally(() => {
                detectando = false;
              });
          }, 260);
        } else {
          // 2) Fallback multiplataforma (@zxing/browser) para Safari/iOS, Firefox e navegadores sem BarcodeDetector
          await iniciarDecodificadorFallbackZxing(stream, videoEl);
        }
      } catch (err) {
        if (!cancelado) {
          encerrarCamera();
          setStatusCamera('erro');
          setMensagemCamera(diagnosticarErroCamera(err));
          window.setTimeout(() => {
            manualInputRef.current?.focus();
          }, 60);
        }
      }
    };

    void iniciarLeitura();

    return () => {
      cancelado = true;
      encerrarCamera();
    };
  }, [aberto]);

  if (!aberto) return null;

  const handleConfirmarManual = (e: FormEvent) => {
    e.preventDefault();
    const limpo = extrairCodigoLimpoDeLeitura(codigoManual);
    if (!limpo) return;
    onCodigoLido(limpo);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-titulo"
      data-testid="barcode-scanner-modal"
      className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full items-end justify-center overflow-hidden bg-[#2C1E18]/65 p-0 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-md min-w-0 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg sm:rounded-2xl sm:p-5">
        <div className="flex items-center justify-between gap-3 border-b border-[#DFD2C2] pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4A3228] text-[#FAF4EC]">
              <ScanLine className="h-5 w-5" />
            </div>
            <h2
              id="scanner-modal-titulo"
              className="min-w-0 break-words text-base font-bold text-[#2C1E18]"
            >
              {titulo}
            </h2>
          </div>

          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar leitor de código"
            data-testid="fechar-scanner-btn"
            className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl text-[#6E584C] hover:bg-[#EDE0D1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visor da câmera (com playsInline + muted para compatibilidade mobile iOS/Android) */}
        <div className="relative overflow-hidden rounded-2xl border border-[#3D281E]/30 bg-[#2C1E18]">
          {statusCamera === 'iniciando' || statusCamera === 'ativa' ? (
            <div className="relative aspect-[4/3] w-full">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                data-testid="scanner-video-preview"
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4">
                <div className="h-28 w-4/5 rounded-2xl border-2 border-dashed border-[#FDBA9F] shadow-[0_0_0_9999px_rgba(44,30,24,0.35)]" />
                <span className="mt-2.5 inline-flex max-w-[92%] items-center gap-1.5 rounded-full bg-[#2C1E18]/85 px-3 py-1 text-center text-[11px] font-semibold text-[#FAF4EC]">
                  {statusCamera === 'iniciando' ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#E39A81]" />
                      <span>Iniciando câmera traseira...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5 shrink-0 text-[#9FE0AC]" />
                      <span>
                        Aponte para o código de barras ou QR Code
                        {modoDecodificador === 'fallback' ? ' · Multiplataforma' : ''}
                      </span>
                    </>
                  )}
                </span>
              </div>
            </div>
          ) : (
            <div
              role="alert"
              data-testid="scanner-camera-fallback-alert"
              className="flex min-h-[140px] flex-col items-center justify-center gap-2 p-5 text-center text-xs text-[#FAF4EC]"
            >
              <AlertTriangle className="h-6 w-6 text-[#FDBA9F]" />
              <p className="max-w-full break-words leading-relaxed text-[#FAF4EC]">
                {mensagemCamera}
              </p>
            </div>
          )}
        </div>

        {/* Alternativa sempre disponível: entrada manual ou leitor físico USB/Bluetooth com Enter e botão Usar */}
        <form onSubmit={handleConfirmarManual} className="min-w-0 space-y-2">
          <label
            htmlFor="scanner-manual-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-[#4A3228]"
          >
            <Keyboard className="h-3.5 w-3.5 shrink-0 text-[#C86D51]" />
            <span>Digitar código ou usar leitor:</span>
          </label>
          <div className="flex min-w-0 items-center gap-2">
            <input
              ref={manualInputRef}
              id="scanner-manual-input"
              data-testid="scanner-manual-input"
              type="text"
              value={codigoManual}
              onChange={(e) => setCodigoManual(e.target.value)}
              placeholder="Ex.: 7894900011517 ou 101 (Enter)"
              className="h-12 min-h-[48px] w-full min-w-0 flex-1 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-base font-semibold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!codigoManual.trim()}
              data-testid="scanner-confirmar-manual-btn"
              className="inline-flex min-h-[48px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-3.5 text-xs font-bold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:opacity-45"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>Usar</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
