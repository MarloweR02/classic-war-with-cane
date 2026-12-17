import { useRef, useState } from 'react'

async function request(url, body) {
  const r = await fetch(
    url,
    body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  )
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || 'Server error, please try again')
  return data
}

// Quote every cell, and stop names like "=1+1" running as Excel formulas
const cell = (value) => {
  const text = String(value).replace(/^[=+\-@]/, "'$&")
  return `"${text.replaceAll('"', '""')}"`
}

function download(players) {
  const rows = [
    ['#', 'Name', 'Player tag', 'Town Hall', 'Level', 'Joined'],
    ...players.map((p, i) => [
      i + 1, p.name, p.tag, p.townHall, p.level, new Date(p.joinedAt).toLocaleString(),
    ]),
  ]
  const csv = '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = `war-roster-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

export default function AdminPanel({ settings, onSettings, onReset }) {
  const dialog = useRef(null)
  const [password, setPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [form, setForm] = useState(settings)
  const [confirming, setConfirming] = useState(false)
  const [notice, setNotice] = useState(null)

  function close() {
    setPassword('')
    setUnlocked(false)
    setConfirming(false)
    setNotice(null)
  }

  async function run(action) {
    setNotice(null)
    try {
      await action()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  function login(e) {
    e.preventDefault()
    run(async () => {
      const current = await request('/api/admin/login', { password })
      setForm(current)
      setUnlocked(true)
    })
  }

  function saveSettings(e) {
    e.preventDefault()
    run(async () => {
      onSettings(await request('/api/admin/settings', { password, ...form }))
      setNotice({ type: 'success', text: 'Settings saved' })
    })
  }

  function exportRoster() {
    run(async () => {
      const players = await request('/api/players')
      if (!players.length) throw new Error('The roster is empty')
      download(players)
    })
  }

  function reset() {
    run(async () => {
      await request('/api/admin/reset', { password })
      onReset()
      setConfirming(false)
      setNotice({ type: 'success', text: 'Roster cleared' })
    })
  }

  const field = (key) => ({
    id: key,
    type: 'number',
    min: 1,
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
    required: true,
  })

  return (
    <>
      <button className="ghost" onClick={() => dialog.current.showModal()}>Admin</button>
      <dialog ref={dialog} onClose={close} aria-label="Admin">
        <div className="card-head">
          <h2>{unlocked ? 'Admin dashboard' : 'Admin login'}</h2>
          <button className="ghost" onClick={() => dialog.current.close()}>Close</button>
        </div>

        {!unlocked ? (
          <form onSubmit={login}>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="full"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
            />
            <button className="primary wide">Log in</button>
          </form>
        ) : (
          <>
            <h3>War settings</h3>
            <form onSubmit={saveSettings}>
              <label htmlFor="minTownHall">Minimum Town Hall</label>
              <input className="full" max="30" {...field('minTownHall')} />
              <label htmlFor="maxPlayers">How many can join</label>
              <input className="full" max="50" {...field('maxPlayers')} />
              <button className="primary wide">Save settings</button>
            </form>

            <h3>Roster</h3>
            <button className="ghost wide" onClick={exportRoster}>Export to Excel (.csv)</button>
            {confirming ? (
              <>
                <p>Remove everyone? They will be able to join again. Export first if you need the list.</p>
                <button className="danger wide" onClick={reset}>Yes, reset the roster</button>
                <button className="ghost wide" onClick={() => setConfirming(false)}>Cancel</button>
              </>
            ) : (
              <button className="danger wide" onClick={() => setConfirming(true)}>Reset roster</button>
            )}
          </>
        )}

        <p role="status" className={notice?.type}>{notice?.text}</p>
      </dialog>
    </>
  )
}