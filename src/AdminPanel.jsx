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

// The two kinds of reset: [endpoint, confirmation text, done message, button label]
const RESETS = {
  roster: [
    '/api/admin/reset-roster',
    'Clear the roster for a new war? Players who already joined this week still can’t sign up again. Export first if you need the list.',
    'Roster cleared',
    'Reset roster',
  ],
  week: [
    '/api/admin/reset',
    'Full reset for the whole week? This clears the roster AND the weekly limit, so everyone can join again. Export first if you need the list.',
    'Week reset',
    'Full reset (whole week)',
  ],
}

export default function AdminPanel({ settings, onSettings, onReset, players, onRoster }) {
  const dialog = useRef(null)
  const passwordRef = useRef(null)
  const pressedOnBackdrop = useRef(false)
  const [password, setPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [form, setForm] = useState(settings)
  const [bans, setBans] = useState([])
  const [banTag, setBanTag] = useState('')
  const [banNote, setBanNote] = useState('')
  const [confirming, setConfirming] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  function open() {
    dialog.current.showModal()
    // Focus after the dialog has rendered; autoFocus only fires on first mount
    requestAnimationFrame(() => passwordRef.current?.focus())
  }

  function close() {
    dialog.current.close()
  }

  // Runs on every close path (Close button, Esc, backdrop click)
  function resetState() {
    setPassword('')
    setUnlocked(false)
    setConfirming(null)
    setBanTag('')
    setBanNote('')
    setNotice(null)
    setBusy(false)
  }

  // Esc: if a confirmation is open, cancel it first instead of closing the panel
  function handleCancel(e) {
    if (confirming) {
      e.preventDefault()
      setConfirming(null)
    }
  }

  // Click outside: only close if the press AND the release both happened on the backdrop,
  // so dragging a text selection out of the panel doesn't close it
  function handleMouseDown(e) {
    pressedOnBackdrop.current = e.target === dialog.current
  }

  function handleClick(e) {
    if (pressedOnBackdrop.current && e.target === dialog.current) close()
    pressedOnBackdrop.current = false
  }

  async function run(action) {
    setNotice(null)
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  function login(e) {
    e.preventDefault()
    run(async () => {
      const current = await request('/api/admin/login', { password })
      setBans(await request('/api/admin/bans', { password }))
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

  function reset(kind) {
    run(async () => {
      await request(RESETS[kind][0], { password })
      onReset()
      setConfirming(null)
      setNotice({ type: 'success', text: RESETS[kind][2] })
    })
  }

  // Remove, ban and unban all answer with { players, bans }
  function change(url, body, done) {
    run(async () => {
      const data = await request(url, { password, ...body })
      onRoster(data.players)
      setBans(data.bans)
      setNotice({ type: 'success', text: done })
    })
  }

  function removePlayer(p) {
    if (window.confirm(`Remove ${p.name} (${p.tag}) from the roster?`)) {
      change('/api/admin/remove', { tag: p.tag }, `${p.name} removed`)
    }
  }

  function banPlayer(p) {
    if (window.confirm(`Ban ${p.name} (${p.tag}) and remove them from the roster?`)) {
      change('/api/admin/ban', { tag: p.tag }, `${p.name} banned`)
    }
  }

  function unban(b) {
    if (window.confirm(`Unban ${b.name || b.tag}?`)) {
      change('/api/admin/unban', { tag: b.tag }, 'Tag unbanned')
    }
  }

  function addBan(e) {
    e.preventDefault()
    run(async () => {
      const data = await request('/api/admin/ban', { password, tag: banTag, note: banNote })
      onRoster(data.players)
      setBans(data.bans)
      setBanTag('')
      setBanNote('')
      setNotice({ type: 'success', text: 'Tag banned' })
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
      <button className="ghost" onClick={open}>Admin</button>
      <dialog
        ref={dialog}
        className="admin"
        aria-labelledby="admin-title"
        onCancel={handleCancel}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        onClose={resetState}
      >
        <div className="card-head">
          <h2 id="admin-title">{unlocked ? 'Admin dashboard' : 'Admin login'}</h2>
          <button className="ghost" onClick={close}>Close</button>
        </div>

        {/* Disables every control inside while a request is in flight */}
        <fieldset disabled={busy}>
          {!unlocked ? (
            <form onSubmit={login}>
              <label htmlFor="password">Password</label>
              <input
                ref={passwordRef}
                id="password"
                className="full"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button className="primary wide">
                {busy ? 'Logging in…' : 'Log in'}
              </button>
            </form>
          ) : (
            <>
              <h3>War settings</h3>
              <form onSubmit={saveSettings}>
                <label htmlFor="minTownHall">Minimum Town Hall</label>
                <input className="full" max="30" {...field('minTownHall')} />
                <label htmlFor="maxPlayers">How many can join</label>
                <input className="full" max="50" {...field('maxPlayers')} />
                <button className="primary wide">
                  {busy ? 'Saving…' : 'Save settings'}
                </button>
              </form>

              <h3>Roster ({players.length})</h3>
              {players.length === 0 ? (
                <p className="muted">The roster is empty.</p>
              ) : (
                <ul className="admin-list">
                  {players.map((p) => (
                    <li key={p.tag}>
                      <div>
                        <strong>{p.name}</strong>
                        <small className="muted">{p.tag} · TH{p.townHall}</small>
                      </div>
                      <div className="row">
                        <button className="ghost small" onClick={() => removePlayer(p)}>Remove</button>
                        <button className="danger small" onClick={() => banPlayer(p)}>Ban</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <button className="ghost wide" onClick={exportRoster}>Export to Excel (.csv)</button>
              {confirming ? (
                <>
                  <p>{RESETS[confirming][1]}</p>
                  <button className="danger wide" onClick={() => reset(confirming)}>
                    Yes, {RESETS[confirming][3].toLowerCase()}
                  </button>
                  <button className="ghost wide" onClick={() => setConfirming(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <button className="danger wide" onClick={() => setConfirming('roster')}>
                    {RESETS.roster[3]}
                  </button>
                  <button className="danger wide" onClick={() => setConfirming('week')}>
                    {RESETS.week[3]}
                  </button>
                  <p className="muted">
                    Reset roster keeps this week’s one-war limit. Full reset also clears it.
                  </p>
                </>
              )}

              <h3>Banned tags ({bans.length})</h3>
              <form onSubmit={addBan}>
                <label htmlFor="ban-tag">Player tag</label>
                <input
                  id="ban-tag"
                  className="full"
                  value={banTag}
                  placeholder="#2PP0YQ"
                  onChange={(e) => setBanTag(e.target.value)}
                  required
                />
                <label htmlFor="ban-note">Reason (optional)</label>
                <input
                  id="ban-note"
                  className="full"
                  value={banNote}
                  maxLength={100}
                  onChange={(e) => setBanNote(e.target.value)}
                />
                <button className="primary wide">Ban tag</button>
              </form>
              {bans.length > 0 && (
                <ul className="admin-list">
                  {bans.map((b) => (
                    <li key={b.tag}>
                      <div>
                        <strong>{b.name || b.tag}</strong>
                        <small className="muted">
                          {[b.name && b.tag, b.note].filter(Boolean).join(' · ')}
                        </small>
                      </div>
                      <button className="ghost small" onClick={() => unban(b)}>Unban</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </fieldset>

        <p role="status" className={notice?.type}>{notice?.text}</p>
      </dialog>
    </>
  )
}