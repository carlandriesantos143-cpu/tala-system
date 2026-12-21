import { Component, type ReactNode, type ErrorInfo } from "react";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * ErrorBoundary — sinasalo nito ang anumang error na nangyayari habang nagre-render
 * ang mga child component. Kapag walang ganito, isang error lang sa kahit saang bahagi
 * ay nagpapaging blank (white screen) sa BUONG app, na walang paraan para makabawi ang user.
 *
 * Kailangang class component ito: React error boundaries ay gumagana lang sa
 * getDerivedStateFromError / componentDidCatch, na wala sa function components.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    // May error habang nagre-render — ipakita ang fallback sa susunod na render.
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // I-log para sa debugging. Hindi ipinapakita sa user ang teknikal na detalye.
    console.error("[TALA] Uncaught render error:", error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center">
          <div className="w-14 h-14 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-center mb-4">
            <AlertTriangle className="w-7 h-7 text-[#DC2626]" />
          </div>
          <h1 className="text-[#0F172A] font-bold text-lg mb-2">
            Something went wrong
          </h1>
          <p className="text-[#475569] mb-6 max-w-xs text-sm leading-relaxed">
            An unexpected error occurred. Reload the app to recover your offline
            workspace.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="min-h-[48px] bg-[#0F766E] hover:bg-[#115E59] text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors duration-150 cursor-pointer"
          >
            Reload App
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
