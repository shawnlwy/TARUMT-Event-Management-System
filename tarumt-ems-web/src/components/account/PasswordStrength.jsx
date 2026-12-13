/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { passwordRules } from '../../utils/passwordPolicy'

function PasswordStrength({ password, required = false }) {
  const rules = passwordRules(password)
  const score = rules.filter(([, passed]) => passed).length

  return (
    <div className="password-strength">
      <div className="strength-heading">
        <span>
          {required
            ? 'Password requirements'
            : 'Recommended password requirements'}
        </span>
        <span>{score}/5</span>
      </div>
      <div className={`strength-meter score-${score}`} aria-hidden="true">
        {rules.map(([label], index) => (
          <span key={label} className={index < score ? 'filled' : ''} />
        ))}
      </div>
      <ul className="strength-rules">
        {rules.map(([label, passed]) => (
          <li key={label} className={passed ? 'met' : ''}>
            <span aria-hidden="true">{passed ? '✓' : '○'}</span>
            {label}
            <span className="ui-sr-only">{passed ? ': met' : ': not met'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default PasswordStrength
