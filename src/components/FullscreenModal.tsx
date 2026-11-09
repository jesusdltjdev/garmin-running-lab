import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Sparkles, X } from "lucide-react";

interface FullscreenModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  actionableTip?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Teatro a pantalla completa accesible (SPEC-06 FR-1.4):
 * role="dialog", aria-modal, focus trap, Esc y devolución de foco vía Radix.
 */
export const FullscreenModal: React.FC<FullscreenModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  actionableTip,
  headerActions,
  children
}) => {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[1200] bg-black/75 backdrop-blur-xl data-[state=open]:animate-fade-in" />
        <Dialog.Content
          className="fixed inset-0 z-[1201] m-auto flex h-fit max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[1520px] flex-col overflow-hidden rounded-[28px] border border-line-strong bg-surface-1/95 shadow-[0_32px_90px_rgba(0,0,0,0.85)] outline-none data-[state=open]:animate-fade-up sm:w-[calc(100%-3rem)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-6 py-4 sm:px-8 sm:py-5">
            <div className="min-w-0">
              <Dialog.Title className="truncate font-display text-lg font-extrabold tracking-tight text-fg sm:text-xl">
                {title}
              </Dialog.Title>
              {subtitle ? (
                <Dialog.Description className="mt-0.5 text-xs text-fg-muted sm:text-sm">{subtitle}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">Vista ampliada</Dialog.Description>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {headerActions}
              <Dialog.Close
                className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-fg-secondary transition hover:bg-white/12 hover:text-fg"
                aria-label="Cerrar vista ampliada"
              >
                <X className="h-4 w-4" aria-hidden />
                <span>Cerrar</span>
                <kbd className="ml-0.5 hidden rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-xs text-fg-secondary sm:inline">
                  Esc
                </kbd>
              </Dialog.Close>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6">{children}</div>

          {actionableTip && (
            <div className="border-t border-line bg-white/[0.025] px-6 py-3.5 sm:px-8">
              <div className="flex items-start gap-2.5 text-sm leading-relaxed text-fg-secondary">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                <div>
                  <span className="font-semibold text-fg">Lectura actuable: </span>
                  {actionableTip}
                </div>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
