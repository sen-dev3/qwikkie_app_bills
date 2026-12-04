import { useEffect } from 'react'

const ICONS = {
  phone: '📱',
  wifi: '📶',
  bolt: '💡',
  tv: '📺',
  trophy: '🏆',
  'graduation-cap': '🎓',
  globe: '🌐',
}

export const naira = (n) =>
  '₦' + Number(n ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

export const when = (iso) =>
  iso ? new Date(iso).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : ''

/** Logo for a category or biller: a saved image link, else the icon colours, else initials. */
export function Logo({ item, size = 44 }) {
  const style = { width: size, height: size, fontSize: size * 0.5 }
  if (item.image_url) {
    return <img className="logo" style={style} src={item.image_url} alt="" loading="lazy" />
  }
  const icon = item.has_icon ? item.icon?.[0] : null
  if (icon) {
    return (
      <span className="logo icon" style={{ ...style, '--light': icon.light_color, '--dark': icon.dark_color }}>
        {ICONS[icon.name] || icon.name?.[0]?.toUpperCase()}
      </span>
    )
  }
  return (
    <span className="logo initials" style={style}>
      {(item.name || '?').slice(0, 2).toUpperCase()}
    </span>
  )
}

export function StatusBadge({ status, label }) {
  return <span className={`badge ${status}`}>{label || status}</span>
}

export function Spinner({ text = 'Loading…' }) {
  return <p className="muted center">{text}</p>
}

export function ErrorNote({ error }) {
  if (!error) return null
  const fieldErrors = error.errors && typeof error.errors === 'object' ? Object.values(error.errors).flat() : []
  return (
    <div className="alert error" role="alert">
      {error.message}
      {fieldErrors.length > 0 && (
        <ul>
          {fieldErrors.map((m, i) => (
            <li key={i}>{String(m)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Top bar: optional back arrow, centred title, optional right-hand slot. */
export function Header({ title, onBack, right }) {
  return (
    <header className="bar">
      <span className="side">
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            ←
          </button>
        )}
      </span>
      <h1>{title}</h1>
      <span className="side end">{right}</span>
    </header>
  )
}

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

/** Panel that slides up from the bottom (package picker, PIN entry, cart). */
export function BottomSheet({ title, onClose, children }) {
  useEscape(onClose)
  return (
    <div className="backdrop sheet-wrap" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="grabber" />
        <header>
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  useEscape(onClose)
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <header>
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}
