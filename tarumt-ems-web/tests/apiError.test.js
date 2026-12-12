import assert from 'node:assert/strict'
import test from 'node:test'
import { getApiError } from '../src/utils/apiError.js'

const forbidden = (message) => ({
  response: { status: 403, data: { message } },
  config: { url: '/login' },
})

test('browser origin denial is not reported as an inactive account', () => {
  assert.match(getApiError(forbidden('Browser origin is not allowed.')), /browser address/)
})

test('inactive account retains its specific error', () => {
  assert.match(getApiError(forbidden('Your account is not active.')), /account is not active/)
})

test('other forbidden requests use the permission error', () => {
  assert.match(getApiError(forbidden('Forbidden')), /do not have permission/)
})
