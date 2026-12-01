import { Component, type ErrorInfo, type ReactNode } from "react";
import { LoadError } from "../states";

type Props = { title: string; reason: string; onRetry: () => void; children: ReactNode };

/** Keeps a render error inside one region so the rest of the app stays usable. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(this.props.title, error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <LoadError title={this.props.title} reason={this.props.reason} onRetry={() => { this.setState({ failed: false }); this.props.onRetry(); }} />;
  }
}
