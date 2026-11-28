import { useEffect, useState } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { auth, authorizedUid, configured } from './data/firebase.js'
import App from './App.jsx'

export default function Session() {
  const [user, setUser] = useState(undefined)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (account) => {
      if (account && account.uid !== authorizedUid) {
        setMessage('Esta cuenta no está autorizada para CONTAPEPE.')
        setUser(null)
        signOut(auth).catch(() => {})
        return
      }
      setUser(account)
    }, () => {
      setUser(null)
      setMessage('No se pudo comprobar la sesión.')
    })
  }, [])
  if (!configured) return <App namespace="local" />
  if (user) return <App key={user.uid} namespace={user.uid} uid={user.uid} onLogout={() => signOut(auth)} />

  async function login(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setMessage('')
    try {
      await signInWithEmailAndPassword(auth, form.get('email'), form.get('password'))
    } catch {
      setMessage('No se pudo iniciar sesión. Comprueba la conexión y las credenciales.')
    } finally {
      setBusy(false)
    }
  }
  return <main className="measurement-main session-page">
    <form className="room-card" onSubmit={login}>
      <span className="eyebrow">CONTAPEPE</span>
      <h1>Iniciar sesión</h1>
      <label className="field"><span>Correo electrónico</span><input name="email" type="email" autoComplete="username" required /></label>
      <label className="field"><span>Contraseña</span><input name="password" type="password" autoComplete="current-password" required /></label>
      {message && <p role="alert">{message}</p>}
      <button className="primary-button" disabled={busy || user === undefined}>Entrar</button>
    </form>
  </main>
}
