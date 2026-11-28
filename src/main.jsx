import React from 'react'
import ReactDOM from 'react-dom/client'
import Session from './Session.jsx'
import './styles.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'offline-worker.js')
    .catch((error) => console.warn('No se pudo preparar el inicio sin conexión.', error))
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Session />
  </React.StrictMode>,
)
