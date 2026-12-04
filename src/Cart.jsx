import { useState } from 'react'
import { api } from './api.js'
import { BottomSheet, ErrorNote, naira } from './ui.jsx'

/**
 * The bill-payment API has no cart, so this one lives in the browser: items wait here
 * until "Pay all" sends each one to POST /pay, one after another, with a single PIN.
 */
export default function Cart({ items, onRemove, onClose, onPaidSome, signedIn, needLogin }) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcomes, setOutcomes] = useState({}) // item id -> { ok, text }
  const [error, setError] = useState(null)

  const total = items.reduce((sum, i) => sum + i.amount, 0)

  const payAll = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const paid = []
    for (const item of items) {
      try {
        const res = await api.pay({
          biller: item.biller,
          pin,
          fields: item.fields,
          idempotency_key: item.key,
          beneficiary_name: item.beneficiary || undefined,
          os_type: 'web',
        })
        paid.push(item.id)
        setOutcomes((o) => ({ ...o, [item.id]: { ok: true, text: res.message } }))
      } catch (err) {
        setOutcomes((o) => ({ ...o, [item.id]: { ok: false, text: err.message } }))
        if (err.status === 401) return needLogin()
        if (err.status === 403 || err.status === 400) {
          setError(err) // PIN problems affect every item, so stop here
          break
        }
      }
    }
    setBusy(false)
    setPin('')
    if (paid.length) onPaidSome(paid)
  }

  return (
    <BottomSheet title={`Cart (${items.length})`} onClose={onClose}>
      {items.length === 0 && <p className="muted center">Your cart is empty.</p>}
      <ul className="cart">
        {items.map((i) => (
          <li key={i.id}>
            <span>
              <strong>{i.billerName}</strong>
              <span className="muted small">
                {[i.planName, i.accountLabel].filter(Boolean).join(' · ')}
              </span>
              {outcomes[i.id] && <span className={outcomes[i.id].ok ? 'ok-text small' : 'field-error'}>{outcomes[i.id].text}</span>}
            </span>
            <span className="right">
              <strong>{naira(i.amount)}</strong>
              <button className="link" onClick={() => onRemove(i.id)}>
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>

      {items.length > 0 && (
        <form onSubmit={payAll}>
          <div className="summary">
            <span>Total</span>
            <strong>{naira(total)}</strong>
          </div>
          {signedIn ? (
            <>
              <input
                className="pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Transaction PIN"
              />
              <ErrorNote error={error} />
              <button disabled={busy || pin.length !== 4}>{busy ? 'Paying…' : `Pay all ${naira(total)}`}</button>
            </>
          ) : (
            <button type="button" onClick={needLogin}>
              Sign in to pay
            </button>
          )}
        </form>
      )}
    </BottomSheet>
  )
}
