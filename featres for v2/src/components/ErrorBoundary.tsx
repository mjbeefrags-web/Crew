import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { failed: boolean; attempts: number };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, attempts: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[crewww] route render failed", error);
    window.dispatchEvent(
      new CustomEvent("crewww:error", { detail: { error } }),
    );
    // A failed lazy chunk usually means the visitor has an older HTML file
    // naming bundles that no longer exist. Reload once from the network with
    // a cache-busting parameter so they land on the current build.
    const key = "crewww:recover";
    let attempts = 0;
    try {
      attempts = Number(window.sessionStorage.getItem(key) ?? "0");
    } catch {
      /* storage may be unavailable */
    }
    if (attempts < 1) {
      try {
        window.sessionStorage.setItem(key, String(attempts + 1));
      } catch {
        /* continue without persisted attempt count */
      }
      window.setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set("__crewww_recover", String(Date.now()));
        window.location.replace(url.toString());
      }, 450);
    }
  }

  private retry = () => {
    // A stale HTML file can reference chunk names that no longer exist after
    // a deploy. Reload from the network with a cache-busting parameter so the
    // visitor gets the current build instead of retrying the same broken URL.
    const url = new URL(window.location.href);
    url.searchParams.set("__crewww_retry", String(Date.now()));
    window.location.replace(url.toString());
  };

  render() {
    if (this.state.failed) {
      return (
        <RetryRouteBoundary
          attempts={this.state.attempts}
          onRetry={this.retry}
        />
      );
    }
    return this.props.children;
  }
}

function RetryRouteBoundary({
  attempts,
  onRetry,
}: {
  attempts: number;
  onRetry: () => void;
}) {
  return (
    <div className="catalog-skeleton" role="alert">
      <p>
        The page could not load right now.{" "}
        <button type="button" onClick={onRetry}>
          Retry.
        </button>
        {attempts > 0 && (
          <>
            {" "}
            Still stuck?{" "}
            <button type="button" onClick={() => window.location.reload()}>
              Reload the store.
            </button>
          </>
        )}
      </p>
    </div>
  );
}
