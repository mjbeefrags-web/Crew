import { Component, type ErrorInfo, type ReactNode } from "react";
import { Link } from "react-router-dom";

type Props = {
  children: ReactNode;
  fallback?: ReactNode;
};

type State = {
  hasError: boolean;
  error: Error | null;
};

/**
 * Catches render errors in the component tree, keeps the header/footer alive,
 * and offers a one-click reload that also clears the sessionStorage recovery
 * flag so a fresh build is fetched.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info.componentStack);
  }

  private reload = () => {
    try {
      window.sessionStorage.removeItem("crewww:recover");
    } catch {
      /* ignore */
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="error-page" role="alert">
          <h1>Something went wrong</h1>
          <p>{this.state.error?.message ?? "An unexpected error occurred."}</p>
          <div className="error-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={this.reload}
            >
              Reload the page
            </button>
            <Link to="/" className="btn btn--line">
              Back to the shop
            </Link>
          </div>
          {import.meta.env.DEV && this.state.error && (
            <details className="error-details">
              <summary>Technical details (development)</summary>
              <pre>{this.state.error.stack}</pre>
            </details>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
