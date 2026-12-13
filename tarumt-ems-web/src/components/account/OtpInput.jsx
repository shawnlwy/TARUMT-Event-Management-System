/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useRef } from 'react'

function OtpInput({ value, onChange, disabled = false }) {
  const inputs = useRef([])

  useEffect(() => {
    inputs.current[0]?.focus()
  }, [])

  function focusInput(index) {
    inputs.current[index]?.focus()
    inputs.current[index]?.select()
  }

  function insertDigits(index, rawValue) {
    const incoming = rawValue.replace(/\D/g, '')

    if (!incoming) return

    const next = [...value]

    const start = incoming.length >= 6 ? 0 : index

    const digits = incoming.slice(0, 6 - start)

    digits.split('').forEach((digit, offset) => {
      next[start + offset] = digit
    })

    onChange(next)

    const nextIndex = Math.min(start + digits.length, 5)

    focusInput(nextIndex)
  }

  function handleChange(index, rawValue) {
    const digits = rawValue.replace(/\D/g, '')

    if (!digits) {
      const next = [...value]

      next[index] = ''

      onChange(next)

      return
    }

    insertDigits(index, digits)
  }

  function handleKeyDown(index, event) {
    if (event.key === 'Backspace') {
      event.preventDefault()

      const next = [...value]

      if (next[index]) {
        next[index] = ''
      } else if (index > 0) {
        next[index - 1] = ''

        focusInput(index - 1)
      }

      onChange(next)

      return
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()

      focusInput(index - 1)
    }

    if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault()

      focusInput(index + 1)
    }
  }

  function handlePaste(index, event) {
    event.preventDefault()

    const pasted = event.clipboardData.getData('text')

    insertDigits(index, pasted)
  }

  return (
    <div
      className="otp-input-group"
      role="group"
      aria-label="Six-digit verification code"
    >
      {value.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            inputs.current[index] = element
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Verification digit ${index + 1}`}
          value={digit}
          disabled={disabled}
          className={`otp-input ${digit ? 'otp-input-filled' : ''}`}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
          onClick={(event) => event.target.select()}
        />
      ))}
    </div>
  )
}

export default OtpInput
