import { useRef, useState } from 'react'

export default function AdminPanel({ minTH, onSave }) {
  const dialog = useRef(null)
  const [password, setPassword] = useState('')
  const [level, setLevel] = useState(1)
  const [error, setError] = useState('')

  function open() {
    setLevel(minTH)
    setError('')
    dialog.current.showModal()
  }

  async function submit(e) {
    e.preventDefault()
    try {
      const r = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, minTownHall: level }),
      })
      const data = await r.json()
      if (!r.ok) return setError(data.error)
      onSave(data.minTownHall)
      setPassword('')
      dialog.current.close()
    } catch {
      setError('Could not save settings')
    }
  }

  return (
    <>
      <button className="ghost" onClick={open}>Admin</button>
      <dialog ref={dialog}>
        <h2>War settings</h2>
        <form onSubmit={submit}>
          <label htmlFor="level">Minimum Town Hall</label>
          <div className="row">class="ghost"
            <input id="level" type="number" min="1" max="30" value={level}
              onChange={(e) => setLevel(e.target.value)} required />
          </div>
          <label htmlFor="password">Admin password</label>
          <div className="row">
            <input id="password" type="password" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <p role="alert" className="error">{error}</p>
          <button className="primary wide">Save</button>
          <button type="button" className="ghost wide" onClick={() => dialog.current.close()}>
            Cancel
          </button>
        </form>
      </dialog>
    </>
  )
}