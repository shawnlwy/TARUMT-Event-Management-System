/**
 * Contributors: TAN LI JUN
 */

import { Component } from 'react'
import ErrorPage from './ErrorPage'

class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return <ErrorPage status={500} homeHref="/dashboard" />
    }

    return this.props.children
  }
}

export default ErrorBoundary
