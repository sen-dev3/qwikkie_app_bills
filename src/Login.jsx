import { useState } from 'react'
import { api, session } from './api.js'
import { ErrorNote } from './ui.jsx'

/** Customer sign-in: password first, then the OTP the backend sends. A pasted token also works. */
export default function Login({ onDone }) {
  const [mode, setMode] = useState('password') // password | otp | token
  const [identity, setIdentity] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [note, setNote] = useState('')

  const who = () => (identity.includes('@') ? { email: identity.trim() } : { phone_number: identity.trim() })

  const run = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const initiate = (e) => {
    e.preventDefault()
    run(async () => {
      const res = await api.loginInitiate(who(), password)
      setNote(res.message)
      setMode('otp')
    })
  }

  const verify = (e) => {
    e.preventDefault()
    run(async () => {
      const res = await api.loginVerify(who(), otp)
      session.set(res.access_token, res.user)
      onDone()
    })
  }

  const useToken = (e) => {
    e.preventDefault()
    session.set(token.trim())
    onDone()
  }

  return (
    <div className="login">
      <p className="muted">Browsing is open to everyone. Paying, saved accounts and history need a customer login.</p>
      <ErrorNote error={error} />

      {mode === 'password' && (
        <form onSubmit={initiate}>
          <label>
            Phone number or email
            <input value={identity} onChange={(e) => setIdentity(e.target.value)} required autoFocus />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          </label>
          <button disabled={busy}>{busy ? 'Checking…' : 'Send OTP'}</button>
          <button type="button" className="link" onClick={() => setMode('token')}>
            I already have an access token
          </button>
        </form>
      )}

      {mode === 'otp' && (
        <form onSubmit={verify}>
          {note && <div className="alert info">{note}</div>}
          <label>
            OTP code
            <input value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" maxLength={6} required autoFocus />
          </label>
          <button disabled={busy}>{busy ? 'Verifying…' : 'Sign in'}</button>
          <button type="button" className="link" onClick={() => setMode('password')}>
            Back
          </button>
        </form>
      )}

      {mode === 'token' && (
        <form onSubmit={useToken}>
          <label>
            Access token (JWT)
            <textarea rows={4} value={token} onChange={(e) => setToken(e.target.value)} required />
          </label>
          <button>Use token</button>
          <button type="button" className="link" onClick={() => setMode('password')}>
            Back
          </button>
        </form>
      )}
    </div>
  )
}
