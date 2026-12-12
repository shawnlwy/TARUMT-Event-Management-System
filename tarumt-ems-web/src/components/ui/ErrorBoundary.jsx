import { Component } from 'react'

class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="error-page ui-error-page">
          <div className="error-page-code" aria-hidden="true">
            !
          </div>
          <h1>Something went wrong</h1>
          <p>
            We couldn't display this page. Please reload or return to the home
            page.
          </p>
          <div className="confirm-actions">
            <a className="account-button secondary error-page-link" href="/">
              Home
            </a>
            <button
              type="button"
              className="account-button"
              onClick={() => window.location.reload()}
            >
              Reload Page
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
