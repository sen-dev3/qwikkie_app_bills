import { useCallback, useEffect, useState } from 'react'
import { api, session } from './api.js'
import Login from './Login.jsx'
import Cart from './Cart.jsx'
import { Header } from './ui.jsx'
import { BillsHome, CategoryPage, Contacts, Result } from './Pay.jsx'
import { History, SavedAccounts } from './Account.jsx'

const CART_KEY = 'qwikkie.cart'
const loadCart = () => {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || '[]')
  } catch {
    return []
  }
}

export default function App() {
  const [tab, setTab] = useState('pay') // pay | saved | history | login
  const [signedIn, setSignedIn] = useState(!!session.token)
  const [category, setCategory] = useState(null)
  const [prefill, setPrefill] = useState(null)
  const [pickedPhone, setPickedPhone] = useState(null)
  const [showContacts, setShowContacts] = useState(false)
  const [result, setResult] = useState(null)
  const [categories, setCategories] = useState([])
  const [returnTo, setReturnTo] = useState('pay')
  const [cart, setCart] = useState(loadCart)
  const [cartOpen, setCartOpen] = useState(false)

  useEffect(() => {
    api
      .categories()
      .then((list) => {
        setCategories(list)
        // Deep link: /?category=data opens that category directly.
        const slug = new URLSearchParams(location.search).get('category')
        const match = list.find((c) => c.slug === slug)
        if (match) setCategory(match)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart))
  }, [cart])

  const needLogin = useCallback(() => {
    setCartOpen(false)
    setSignedIn(false)
    setReturnTo(tab === 'login' ? 'pay' : tab)
    setTab('login')
  }, [tab])

  const resetPay = () => {
    setCategory(null)
    setPrefill(null)
    setPickedPhone(null)
    setShowContacts(false)
    setResult(null)
  }

  const go = (next) => {
    if ((next === 'saved' || next === 'history') && !signedIn) {
      setReturnTo(next)
      return setTab('login')
    }
    if (next === 'pay') resetPay()
    setTab(next)
  }

  const signOut = () => {
    session.clear()
    setSignedIn(false)
    resetPay()
    setTab('pay')
  }

  // "Pay again" from a saved account: open that biller's category with the account filled in.
  const payAgain = (account) => {
    const cat = categories.find((c) => c.slug === account.category)
    if (!cat) return
    resetPay()
    setPrefill({ billerCode: account.biller_code, account: account.account_number })
    setCategory(cat)
    setTab('pay')
  }

  const addToCart = (item) => {
    setCart((c) => [...c, item])
    setCartOpen(true)
  }

  const user = session.user

  let screen
  if (tab === 'login') {
    screen = (
      <>
        <Header title="Sign in" onBack={() => setTab('pay')} />
        <div className="body">
          <Login
            onDone={() => {
              setSignedIn(true)
              setTab(returnTo)
            }}
          />
        </div>
      </>
    )
  } else if (tab === 'saved') {
    screen = (
      <>
        <Header title="Saved accounts" />
        <div className="body">
          <SavedAccounts onPayAgain={payAgain} />
        </div>
      </>
    )
  } else if (tab === 'history') {
    screen = (
      <>
        <Header title="History" />
        <div className="body">
          <History categories={categories} />
        </div>
      </>
    )
  } else if (result) {
    screen = <Result initial={result.tx} message={result.message} onAgain={resetPay} />
  } else if (category) {
    // The form stays mounted (just hidden) while Contacts is open, so nothing typed is lost.
    screen = (
      <>
        <div className="page" hidden={showContacts}>
          <CategoryPage
            key={category.slug}
            category={category}
            prefill={prefill}
            signedIn={signedIn}
            needLogin={needLogin}
            pickedPhone={pickedPhone}
            onContacts={() => setShowContacts(true)}
            onBack={resetPay}
            onPaid={(tx, message) => setResult({ tx, message })}
            onAddToCart={addToCart}
          />
        </div>
        {showContacts && (
          <Contacts
            signedIn={signedIn}
            onBack={() => setShowContacts(false)}
            onPick={(phone) => {
              setPickedPhone(phone)
              setShowContacts(false)
            }}
          />
        )}
      </>
    )
  } else {
    screen = <BillsHome onPick={setCategory} />
  }

  return (
    <div className="phone">
      <div className="screen">{screen}</div>

      <nav className="tabbar">
        {[
          ['pay', '🧾', 'Bills'],
          ['saved', '⭐', 'Saved'],
          ['history', '🕘', 'History'],
        ].map(([key, icon, label]) => (
          <button key={key} className={tab === key ? 'on' : ''} onClick={() => go(key)}>
            <span>{icon}</span>
            {label}
          </button>
        ))}
        <button className={cartOpen ? 'on' : ''} onClick={() => setCartOpen(true)}>
          <span>
            🛒{cart.length > 0 && <b className="count">{cart.length}</b>}
          </span>
          Cart
        </button>
        <button onClick={signedIn ? signOut : () => setTab('login')}>
          <span>{signedIn ? '🚪' : '👤'}</span>
          {signedIn ? user?.first_name || 'Sign out' : 'Sign in'}
        </button>
      </nav>

      {cartOpen && (
        <Cart
          items={cart}
          signedIn={signedIn}
          needLogin={needLogin}
          onClose={() => setCartOpen(false)}
          onRemove={(id) => setCart((c) => c.filter((i) => i.id !== id))}
          onPaidSome={(ids) => setCart((c) => c.filter((i) => !ids.includes(i.id)))}
        />
      )}
    </div>
  )
}
