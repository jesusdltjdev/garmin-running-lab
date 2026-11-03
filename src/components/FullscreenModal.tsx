import React, { useEffect } from "react";
import { createPortal } from "react-dom";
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

export const FullscreenModal: React.FC<FullscreenModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  actionableTip,
  headerActions,
  children
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-2xl"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[1520px] flex-col overflow-hidden rounded-[28px] border border-white/12 bg-[#0b0f17]/95 shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] px-6 py-4 sm:px-8 sm:py-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold tracking-tight text-slate-50 sm:text-xl">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-2.5">
            {headerActions}
            <button
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/12 cursor-pointer"
              title="Cerrar vista ampliada (Esc)"
            >
              <X className="h-4 w-4" />
              <span>Cerrar</span>
              <kbd className="ml-0.5 hidden rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-300 sm:inline">
                Esc
              </kbd>
            </button>
          </div>
        </div>

        {/* Main Expanded Canvas */}
        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6">{children}</div>

        {/* Actionable Interpretation Bar */}
        {actionableTip && (
          <div className="border-t border-white/[0.07] bg-white/[0.025] px-6 py-3.5 sm:px-8">
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
              <div>
                <span className="font-semibold text-slate-100">Lectura actuable: </span>
                {actionableTip}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
