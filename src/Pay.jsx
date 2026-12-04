import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import { BottomSheet, ErrorNote, Header, Logo, Spinner, StatusBadge, naira } from './ui.jsx'

const ESSENTIALS = ['airtime', 'data', 'cable-tv', 'electricity', 'internet']
const isNigerianPhone = (v) => /^0\d{10}$/.test(v)
const shortName = (name) => name.replace(/ Data$/, '')
const pageTitle = (c) => (['airtime', 'data'].includes(c.slug) ? `Buy ${c.name}` : c.name)

/* ---------- Bills home: grouped category tiles ---------- */

export function BillsHome({ onPick }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    api.categories().then(setItems).catch(setError)
  }, [])

  const groups = useMemo(() => {
    if (!items) return []
    return [
      ['Essentials', items.filter((c) => ESSENTIALS.includes(c.slug))],
      ['Others', items.filter((c) => !ESSENTIALS.includes(c.slug))],
    ].filter(([, list]) => list.length)
  }, [items])

  return (
    <>
      <Header title="Bills" />
      <div className="body">
        <ErrorNote error={error} />
        {!items && !error && <Spinner />}
        {groups.map(([label, list]) => (
          <section key={label}>
            <h4 className="section">{label}</h4>
            <div className="tiles">
              {list.map((c) => (
                <button key={c.id} className="tile" disabled={c.coming_soon} onClick={() => onPick(c)}>
                  <Logo item={c} size={34} />
                  <span>{['airtime', 'data'].includes(c.slug) ? `Buy ${c.name}` : c.name}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

/* ---------- Category page: provider tiles, fields, package sheet, Add to Cart / Pay Now ---------- */

export function CategoryPage({ category, prefill, signedIn, needLogin, onBack, onPaid, onAddToCart, onContacts, pickedPhone }) {
  const [billers, setBillers] = useState(null)
  const [code, setCode] = useState(prefill?.billerCode || null)
  const [biller, setBiller] = useState(null)
  const [values, setValues] = useState(prefill?.account ? { __account: prefill.account } : {})
  const [touched, setTouched] = useState({})
  const [verified, setVerified] = useState(null) // { valid, customer_name, message }
  const [verifying, setVerifying] = useState(false)
  const [sheet, setSheet] = useState(null) // 'package' | 'pin'
  const [pin, setPin] = useState('')
  const [search, setSearch] = useState('')
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState(null)
  const idempotencyKey = useRef(crypto.randomUUID()) // reused on retry; renewed when the form changes

  useEffect(() => {
    api.billers(category.slug).then(setBillers).catch(setError)
  }, [category.slug])

  // Load the chosen provider's fields and plans.
  useEffect(() => {
    if (!code) return setBiller(null)
    let live = true
    setBiller(null)
    api
      .biller(code)
      .then((b) => {
        if (!live) return
        setBiller(b)
        setVerified(null)
        setValues((v) => {
          const keep = {}
          const acct = b.fields.find((f) => f.is_account)
          for (const f of b.fields) if (!f.is_plan && !f.is_amount && v[f.parameter] != null) keep[f.parameter] = v[f.parameter]
          if (v.__account && acct && keep[acct.parameter] == null) keep[acct.parameter] = v.__account
          if (v.__account) keep.__account = v.__account
          return keep
        })
      })
      .catch((e) => live && setError(e))
    return () => {
      live = false
    }
  }, [code])

  // A phone number picked on the Contacts screen.
  useEffect(() => {
    if (!pickedPhone) return
    const f = biller?.fields.find((x) => x.input_type === 'phone' && x.is_account) || biller?.fields.find((x) => x.input_type === 'phone')
    set(f?.parameter || 'phone', pickedPhone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedPhone, biller])

  const fields = useMemo(() => [...(biller?.fields || [])].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)), [biller])
  const phoneField = fields.find((f) => f.input_type === 'phone' && f.is_account)
  const planField = fields.find((f) => f.is_plan)
  // Airtime and data show the phone box before a network is picked; its parameter is 'phone'.
  const earlyPhone = !phoneField && !code && ['airtime', 'data'].includes(category.slug)
  const phoneParam = phoneField?.parameter || 'phone'
  const amountField = fields.find((f) => f.is_amount)
  const plan = biller?.plans?.find((p) => p.code === values[planField?.parameter])
  const amount = plan ? Number(plan.amount) : Number(values[amountField?.parameter]) || 0
  const showAmount = !!amountField
  const others = fields.filter((f) => f !== phoneField && f !== planField && f !== amountField)
  const ordered = [planField, amountField, ...others].filter(Boolean) // design order below the provider tiles

  function set(name, value) {
    setValues((s) => ({ ...s, [name]: value }))
    setVerified(null)
    idempotencyKey.current = crypto.randomUUID()
  }

  const payload = () =>
    Object.fromEntries(Object.entries(values).filter(([k, v]) => k !== '__account' && v !== '' && v != null))

  const validatorFields = fields.filter((f) => f.in_validate)
  const readyToVerify = biller?.can_validate && signedIn && validatorFields.every((f) => values[f.parameter])

  const verify = async () => {
    if (!readyToVerify || verifying) return
    setVerifying(true)
    try {
      setVerified(await api.validateAccount(biller.code, payload()))
    } catch (e) {
      setVerified({ valid: false, message: e.message })
    } finally {
      setVerifying(false)
    }
  }

  const requiredOk = fields
    .filter((f) => f.is_required && !(f.is_amount && biller?.has_plans))
    .every((f) => String(values[f.parameter] ?? '').trim() !== '')
  const phoneOk = !phoneField || isNigerianPhone(values[phoneField.parameter] || '')
  const amountOk = amount > 0 && (!amountField || biller?.has_plans || (amount >= (amountField.min_value || 1) && (!amountField.max_value || amount <= amountField.max_value)))
  const verifyOk = !biller?.can_validate || !signedIn || verified?.valid
  const canSubmit = !!biller && requiredOk && phoneOk && amountOk && verifyOk

  const pay = async (e) => {
    e.preventDefault()
    setPaying(true)
    setError(null)
    try {
      const res = await api.pay({
        biller: biller.code,
        pin,
        fields: payload(),
        idempotency_key: idempotencyKey.current,
        beneficiary_name: verified?.customer_name || undefined,
        os_type: 'web',
        device_model: navigator.userAgent.slice(0, 100),
      })
      setSheet(null)
      onPaid(res.data, res.message)
    } catch (err) {
      setError(err)
      if (err.status === 401) needLogin()
    } finally {
      setPaying(false)
      setPin('')
    }
  }

  const label = (f) => (f.input_type === 'phone' ? 'Phone Number' : f.name)
  const holder = verified?.valid ? verified.customer_name : ''
  const filteredPlans = (biller?.plans || []).filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <>
      <Header title={pageTitle(category)} onBack={onBack} />
      <div className="body form">
        {(phoneField || earlyPhone) && (
          <Field label="Phone Number" error={touched[phoneParam] && values[phoneParam] && !isNigerianPhone(values[phoneParam]) ? 'Invalid number' : ''}>
            <div className="with-action">
              <input
                type="tel"
                inputMode="numeric"
                maxLength={11}
                placeholder="Enter your phone number"
                value={values[phoneParam] || ''}
                onChange={(e) => set(phoneParam, e.target.value.replace(/\D/g, ''))}
                onBlur={() => setTouched((t) => ({ ...t, [phoneParam]: true }))}
              />
              <button type="button" className="icon-btn action" onClick={onContacts} aria-label="Choose from contacts">
                👤
              </button>
            </div>
          </Field>
        )}

        <Field label={category.slug === 'airtime' || category.slug === 'data' ? 'Select Network' : 'Choose a Provider'}>
          {!billers && !error && <Spinner />}
          <div className="providers">
            {billers?.map((b) => (
              <button
                type="button"
                key={b.id}
                className={`provider ${code === b.code ? 'on' : ''}`}
                disabled={b.coming_soon}
                onClick={() => setCode(b.code)}
              >
                <Logo item={b} size={36} />
                <span>{shortName(b.name)}</span>
              </button>
            ))}
          </div>
        </Field>

        {!code && billers?.some((b) => b.has_plans) && (
          <Field label="Package">
            <button type="button" className="select" disabled>
              Select package
            </button>
          </Field>
        )}
        {code && !biller && !error && <Spinner />}

        {ordered.map((f) => {
          if (f === planField) {
            return (
              <Field key={f.id} label="Package">
                <button type="button" className="select" onClick={() => setSheet('package')}>
                  {plan ? `${plan.name} - ${naira(plan.amount)}` : 'Select package'}
                  <span>⌄</span>
                </button>
              </Field>
            )
          }
          if (f === amountField) {
            if (biller?.has_plans) {
              return (
                <Field key={f.id} label="Amount">
                  <input value={plan ? naira(plan.amount) : ''} readOnly placeholder="Amount" />
                </Field>
              )
            }
            return (
              <Field key={f.id} label="Amount" hint={f.min_value ? `Between ${naira(f.min_value)} and ${naira(f.max_value)}` : ''}>
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Amount"
                  min={f.min_value ?? undefined}
                  max={f.max_value ?? undefined}
                  value={values[f.parameter] || ''}
                  onChange={(e) => set(f.parameter, e.target.value)}
                />
              </Field>
            )
          }
          const isValidator = f.in_validate
          return (
            <Field key={f.id} label={label(f)} hint={f.description}>
              {f.input_type === 'select' ? (
                <select value={values[f.parameter] || ''} onChange={(e) => set(f.parameter, e.target.value)}>
                  <option value="">Select…</option>
                  {(f.options || []).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.input_type === 'number' ? 'text' : f.input_type === 'phone' ? 'tel' : 'text'}
                  inputMode={['number', 'phone'].includes(f.input_type) ? 'numeric' : undefined}
                  placeholder={f.name}
                  value={values[f.parameter] || ''}
                  onChange={(e) => set(f.parameter, e.target.value)}
                  onBlur={isValidator ? verify : undefined}
                />
              )}
            </Field>
          )
        })}

        {biller?.can_validate && (
          <Field label={category.slug === 'cable-tv' ? 'Smart Card Holder' : 'Account Name'} error={verified && !verified.valid ? verified.message || 'Invalid number' : ''}>
            <div className="with-action">
              <input value={verifying ? 'Verifying…' : holder} readOnly placeholder={signedIn ? 'Filled in after verification' : 'Sign in to verify'} />
              <button type="button" className="icon-btn action text" onClick={verify} disabled={!readyToVerify || verifying}>
                Verify
              </button>
            </div>
          </Field>
        )}

        <ErrorNote error={error} />
      </div>

      <div className="actions">
        <button
          type="button"
          className="outline"
          disabled={!canSubmit}
          onClick={() =>
            onAddToCart({
              id: crypto.randomUUID(),
              key: crypto.randomUUID(),
              biller: biller.code,
              billerName: biller.name,
              planName: plan?.name,
              accountLabel: values[(phoneField || fields.find((f) => f.is_account))?.parameter],
              amount,
              fields: payload(),
              beneficiary: verified?.customer_name,
            })
          }
        >
          Add to Cart
        </button>
        <button type="button" disabled={!canSubmit} onClick={() => (signedIn ? setSheet('pin') : needLogin())}>
          Pay Now
        </button>
      </div>

      {sheet === 'package' && (
        <BottomSheet title="Choose Package" onClose={() => setSheet(null)}>
          <input className="search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
          <ul className="options">
            {groupPlans(filteredPlans).map(([group, list]) => (
              <li key={group}>
                <span className="group">{group}</span>
                {list.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={plan?.id === p.id ? 'option on' : 'option'}
                    onClick={() => {
                      set(planField.parameter, p.code)
                      setSheet(null)
                      setSearch('')
                    }}
                  >
                    {p.name} - {naira(p.amount)}
                  </button>
                ))}
              </li>
            ))}
            {filteredPlans.length === 0 && <li className="muted center">No packages found.</li>}
          </ul>
        </BottomSheet>
      )}

      {sheet === 'pin' && (
        <BottomSheet title="Enter transaction PIN" onClose={() => setSheet(null)}>
          <form onSubmit={pay}>
            <p className="muted">
              Paying <strong>{naira(amount)}</strong> to {biller.name}
              {holder ? ` for ${holder}` : ''}.
            </p>
            <input
              className="pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              autoFocus
            />
            <ErrorNote error={error} />
            <button disabled={paying || pin.length !== 4}>{paying ? 'Paying…' : 'Confirm payment'}</button>
          </form>
        </BottomSheet>
      )}
    </>
  )
}

function Field({ label, hint, error, children }) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="muted small">{hint}</span> : null}
    </div>
  )
}

function groupPlans(plans) {
  const groups = new Map()
  for (const p of [...plans].sort((a, b) => (a.group_rank ?? 99) - (b.group_rank ?? 99) || (a.rank ?? 0) - (b.rank ?? 0))) {
    const key = p.group || 'Packages'
    groups.set(key, [...(groups.get(key) || []), p])
  }
  return [...groups.entries()]
}

/* ---------- Contacts: saved beneficiaries, plus the phone's own contacts where the browser allows ---------- */

export function Contacts({ signedIn, onPick, onBack }) {
  const [items, setItems] = useState(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!signedIn) return setItems([])
    api
      .savedAccounts()
      .then((list) => setItems(list.filter((a) => /^0\d{10}$/.test(a.account_number || ''))))
      .catch(setError)
  }, [signedIn])

  const fromDevice = async () => {
    try {
      const [c] = await navigator.contacts.select(['tel'], { multiple: false })
      const tel = c?.tel?.[0]?.replace(/\D/g, '').replace(/^234/, '0')
      if (tel) onPick(tel)
    } catch {
      /* cancelled */
    }
  }

  const list = (items || []).filter((a) => `${a.name} ${a.account_number}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <Header title="Contacts" onBack={onBack} />
      <div className="body">
        <input className="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        {'contacts' in navigator && (
          <button className="outline" onClick={fromDevice}>
            Pick from phone contacts
          </button>
        )}
        <ErrorNote error={error} />
        {!items && !error && <Spinner />}
        {!signedIn && <p className="muted center">Sign in to see people you have paid before.</p>}
        <ul className="contacts">
          {list.map((a) => (
            <li key={a.id}>
              <button onClick={() => onPick(a.account_number)}>
                <span className="avatar">{(a.name || a.account_number)[0].toUpperCase()}</span>
                <span>
                  <strong>{a.name || a.account_number}</strong>
                  <span className="muted small">{a.account_number}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {signedIn && items && list.length === 0 && <p className="muted center">No saved phone numbers yet.</p>}
      </div>
    </>
  )
}

/* ---------- Result: the payment is queued, so poll until it settles ---------- */

export function Result({ initial, message, onAgain }) {
  const [tx, setTx] = useState(initial)
  const [error, setError] = useState(null)
  const [checking, setChecking] = useState(false)
  const settled = tx.status !== 'pending'

  const check = useCallback(async () => {
    setChecking(true)
    try {
      setTx((await api.refresh(tx.reference)).data) // asks the provider, then returns the transaction
      setError(null)
    } catch (e) {
      setError(e)
    } finally {
      setChecking(false)
    }
  }, [tx.reference])

  useEffect(() => {
    if (settled) return
    const timer = setInterval(() => api.transaction(tx.reference).then(setTx).catch(() => {}), 4000)
    return () => clearInterval(timer)
  }, [settled, tx.reference])

  return (
    <>
      <Header title="Payment" />
      <div className="body center">
        <div className={`big-status ${tx.status}`}>{tx.status === 'success' ? '✓' : settled ? '✕' : '…'}</div>
        <h2>{settled ? tx.status_label || tx.status : 'Processing your payment'}</h2>
        <p className="muted">{settled ? message : 'This usually takes a few seconds.'}</p>
        <Receipt tx={tx} />
        <ErrorNote error={error} />
        {!settled && (
          <button className="outline" onClick={check} disabled={checking}>
            {checking ? 'Checking…' : 'Check with provider now'}
          </button>
        )}
        <button onClick={onAgain}>Done</button>
      </div>
    </>
  )
}

export function Receipt({ tx }) {
  const rows = [
    ['Reference', tx.reference],
    ['Biller', tx.biller_name],
    ['Plan', tx.plan_name],
    ['Account', tx.account_number],
    ['Name', tx.account_name],
    ['Amount', naira(tx.amount)],
    ['Fee', tx.fee ? naira(tx.fee) : null],
    ['Total', naira(tx.total)],
  ].filter(([, v]) => v)
  return (
    <>
      <dl className="receipt">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {tx.token && (
        <div className="token">
          <span className="muted small">Token / PIN</span>
          <code>{tx.token}</code>
          <button className="ghost" onClick={() => navigator.clipboard?.writeText(tx.token)}>
            Copy
          </button>
        </div>
      )}
    </>
  )
}

export { StatusBadge }
