import React from "react";

interface ErrorBoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMsg: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMsg: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMsg: error?.message || "Error inesperado al renderizar módulo" };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMsg: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="obs-card p-8 text-center">
          <h2 className="text-lg font-bold text-rose-400">Error al renderizar este módulo</h2>
          <p className="mt-2 font-mono-num text-xs text-slate-300">{this.state.errorMsg}</p>
          <button
            onClick={() => this.setState({ hasError: false, errorMsg: "" })}
            className="mt-4 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
          >
            Reintentar vista
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
