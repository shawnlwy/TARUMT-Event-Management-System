/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useState } from 'react'
import AuthLayout from './AuthLayout'
import '../../styles/mfa.css'

function MfaRecoveryCodes({ codes, onContinue }) {
  const [saved, setSaved] = useState(false)
  const [notice, setNotice] = useState('')
  const content = codes.join('\n')

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(content)
      setNotice('Recovery codes copied. Clear your clipboard after storing them securely.')
    } catch { setNotice('Copy unavailable. Download or manually record your codes instead.') }
  }

  function downloadCodes() {
    const url = URL.createObjectURL(new Blob([`TAR UMT EMS recovery codes\n\n${content}\n`], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'ems-recovery-codes.txt'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('Keep the downloaded file in a secure location.')
  }

  return (
    <AuthLayout title="Save your recovery codes" subtitle="Your authenticator is now configured.">
      <div className="recovery-notice">Each code can be used once if you lose access to your authenticator. These codes will not be displayed again. Do not refresh this page before saving them.</div>
      <ul className="mfa-codes" aria-label="Recovery codes">{codes.map((code) => <li key={code}><code>{code}</code></li>)}</ul>
      <div className="mfa-actions"><button type="button" className="otp-text-button" onClick={copyCodes}>Copy codes</button><button type="button" className="otp-text-button" onClick={downloadCodes}>Download codes</button></div>
      {notice && <p role="status" className="mfa-notice">{notice}</p>}
      <div className="auth-form"><label className="auth-remember"><input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />I have saved my recovery codes securely.</label>
      <button className="auth-submit" type="button" disabled={!saved} onClick={onContinue}>Continue to EMS</button></div>
    </AuthLayout>
  )
}
export default MfaRecoveryCodes
