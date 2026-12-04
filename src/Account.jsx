import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import { ErrorNote, Modal, Spinner, StatusBadge, naira, when } from './ui.jsx'
import { Receipt } from './Pay.jsx'

/* ---------- saved accounts & beneficiaries ---------- */

export function SavedAccounts({ onPayAgain }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(() => api.savedAccounts().then(setItems).catch(setError), [])
  useEffect(() => {
    load()
  }, [load])

  const remove = async (a) => {
    if (!confirm(`Remove ${a.name || a.account_number}?`)) return
    try {
      await api.deleteSavedAccount(a.id)
      setItems((list) => list.filter((x) => x.id !== a.id))
    } catch (e) {
      setError(e)
    }
  }

  if (error && !items) return <ErrorNote error={error} />
  if (!items) return <Spinner />

  return (
    <>
      <p className="muted">Accounts are saved after a successful payment, so repeat payments take two taps.</p>
      <ErrorNote error={error} />
      {items.length === 0 && <p className="muted center">Nothing saved yet. Make a payment and it will appear here.</p>}
      <div className="list">
        {items.map((a) => (
          <div key={a.id} className="row static">
            <span className="grow">
              <strong>{a.name || a.account_number}</strong>
              <span className="muted small">
                {a.biller_name} · {a.account_number}
                {a.is_beneficiary ? ' · beneficiary' : ''}
                {a.last_used_at ? ` · used ${when(a.last_used_at)}` : ''}
              </span>
            </span>
            <button className="secondary" onClick={() => onPayAgain(a)}>
              Pay again
            </button>
            <button className="ghost danger" onClick={() => remove(a)} aria-label="Remove">
              🗑
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

/* ---------- history ---------- */

const STATUSES = ['pending', 'success', 'failure', 'reversed']

export function History({ categories }) {
  const [filters, setFilters] = useState({ status: '', category: '' })
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null) // { data, meta }
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null) // transaction shown in the modal

  useEffect(() => {
    setResult(null)
    api
      .transactions({ ...filters, page, per_page: 10 })
      .then((r) => {
        setResult(r)
        setError(null)
      })
      .catch(setError)
  }, [filters, page])

  const change = (key, value) => {
    setPage(1)
    setFilters((f) => ({ ...f, [key]: value }))
  }

  return (
    <>
      <div className="filters">
        <select value={filters.status} onChange={(e) => change('status', e.target.value)}>
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={filters.category} onChange={(e) => change('category', e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <ErrorNote error={error} />
      {!result && !error && <Spinner />}
      {result?.data.length === 0 && <p className="muted center">No payments match.</p>}

      <div className="list">
        {result?.data.map((t) => (
          <button key={t.id} className="row" onClick={() => setOpen(t)}>
            <span className="grow">
              <strong>{t.narration || t.biller_name}</strong>
              <span className="muted small">
                {when(t.created_at)} · {t.reference}
              </span>
            </span>
            <span className="right">
              <strong>{naira(t.total)}</strong>
              <StatusBadge status={t.status} label={t.status_label} />
            </span>
          </button>
        ))}
      </div>

      {result?.meta && result.meta.last_page > 1 && (
        <div className="pager">
          <button className="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ‹ Prev
          </button>
          <span className="muted">
            Page {result.meta.current_page} of {result.meta.last_page} · {result.meta.total} payments
          </span>
          <button className="secondary" disabled={!result.meta.has_more_pages} onClick={() => setPage(page + 1)}>
            Next ›
          </button>
        </div>
      )}

      {open && <Detail tx={open} onClose={() => setOpen(null)} onUpdated={(t) => setResult((r) => ({ ...r, data: r.data.map((x) => (x.id === t.id ? t : x)) }))} />}
    </>
  )
}

function Detail({ tx: initial, onClose, onUpdated }) {
  const [tx, setTx] = useState(initial)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // Fetch the full record (the list may be a trimmed view).
  useEffect(() => {
    api.transaction(initial.reference).then(setTx).catch(setError)
  }, [initial.reference])

  const refresh = async () => {
    setBusy(true)
    try {
      const t = (await api.refresh(tx.reference)).data
      setTx(t)
      onUpdated(t)
      setError(null)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Payment details" onClose={onClose}>
      <StatusBadge status={tx.status} label={tx.status_label} />
      <Receipt tx={tx} />
      <ErrorNote error={error} />
      {tx.status === 'pending' && (
        <button className="secondary" onClick={refresh} disabled={busy}>
          {busy ? 'Checking…' : 'Check with provider'}
        </button>
      )}
    </Modal>
  )
}
