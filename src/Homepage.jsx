import { useEffect, useRef, useState } from 'react'
import AdminPanel from './AdminPanel.jsx'
import PixelHeroes from './PixelHeroes.jsx'
import './homepage.css'

const CLAN_RULES = [
  ['One war per account each week', 'Each player tag can join once every 7 days.'],
  ['Use both attacks', 'You have 24 hours on battle day.'],
  ['Mirror first', 'Attack the base matching your map number.'],
  ['Second attack', 'Clean up for new stars, or follow the leader’s call.'],
  ['Stay available', 'Only sign up if you can play both days.'],
]

const STEPS = [
  ['1. Copy your player tag', 'Open your in-game profile and tap the tag under your name.'],
  ['2. Verify your account', 'Paste the tag under “Join the war” and tap Verify.'],
  ['3. Reserve your spot', 'Check your name and Town Hall, then tap Join war.'],
  ['4. Join the clan', 'Accept the invite when it’s sent, before war starts.'],
]

async function post(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || 'Server error, please try again')
  return data
}

function Homepage() {
  const popup = useRef(null)
  const [players, setPlayers] = useState([])
  const [tag, setTag] = useState('')
  const [found, setFound] = useState(null)
  const [notice, setNotice] = useState(null)
  const [loading, setLoading] = useState(false)
  const [settings, setSettings] = useState({ minTownHall: 1, maxPlayers: 50 })

  const joined = found && players.some((p) => p.tag === found.tag)
  const { minTownHall: minTH, maxPlayers } = settings
  const full = players.length >= maxPlayers
  const tooLow = found && found.townHall < minTH

  useEffect(() => {
    if (!popup.current.open) popup.current.showModal()
    fetch('/api/settings')
      .then((r) => r.json())
      .then(setSettings)
      .catch(() => { })
    fetch('/api/players')
      .then((r) => r.json())
      .then(setPlayers)
      .catch(() => setNotice({ type: 'error', text: 'Could not load the roster' }))
  }, [])

  async function run(action) {
    setLoading(true)
    setNotice(null)
    try {
      await action()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  function verify(e) {
    e.preventDefault()
    run(async () => setFound(await post('/api/verify', { tag })))
  }

  function join() {
    run(async () => {
      const player = await post('/api/join', { tag: found.tag })
      setPlayers((list) => [...list, player])
      setNotice({ type: 'success', text: `${player.name} is on the roster.` })
    })
  }

  return (
    <main>
      <dialog ref={popup} aria-labelledby="rules-title">
        <h2 id="rules-title">Before you join</h2>
        {[['Clan rules', CLAN_RULES], ['How to join', STEPS]].map(([heading, items]) => (
          <section key={heading}>
            <h3>{heading}</h3>
            <ul className="rules">
              {items.map(([title, text]) => (
                <li key={title}>
                  <strong>{title}</strong>
                  <span className="muted">{text}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <button className="primary wide" onClick={() => popup.current.close()}>
          I understand
        </button>
      </dialog>

      <header>
        <div>
          <h1>Classic War with Viewers</h1>
          <p className="muted">One war per account each week.</p>
        </div>
        <div className="actions">
          <button className="ghost" onClick={() => popup.current.showModal()}>
            War rules
          </button>
          <AdminPanel
            settings={settings}
            onSettings={setSettings}
            players={players}
            onRoster={setPlayers}
            onReset={() => {
              setPlayers([])
              setFound(null)
              setNotice(null)
            }}
          />
        </div>
      </header>

      <PixelHeroes />

      <div className="columns">
        <section className="card roster">
          <div className="card-head">
            <h2>Roster</h2>
            <span className="muted">{players.length} / {maxPlayers}</span>
          </div>
          <progress value={players.length} max={maxPlayers} aria-label="Spots filled" />
          {players.length === 0 ? (
            <p className="muted empty">No players yet. Be the first to join.</p>
          ) : (
            <ol>
              {players.map((p, i) => (
                <li key={p.tag}>
                  <span className="muted">{i + 1}</span>
                  <div>
                    <strong>{p.name}</strong>
                    <small className="muted">{p.tag}</small>
                  </div>
                  <span className="badge">TH{p.townHall}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card join">
          <h2>Join the war</h2>
          {minTH > 1 && <p className="muted">Town Hall {minTH} and above.</p>}
          <form onSubmit={verify}>
            <label htmlFor="tag">Player tag</label>
            <div className="row">
              <input
                id="tag"
                value={tag}
                onChange={(e) => {
                  setTag(e.target.value)
                  setFound(null)
                  setNotice(null)
                }}
                placeholder="#2PP0YQ"
                disabled={loading}
                required
              />
              <button className="primary" disabled={loading}>Verify</button>
            </div>
          </form>

          {found && (
            <div className="preview" key={found.tag}>
              <div>
                <strong>{found.name}</strong>
                <small className="muted">
                  Level {found.level} · Town Hall {found.townHall}
                </small>
              </div>
              <button
                className="primary"
                onClick={join}
                disabled={loading || joined || full || tooLow}
              >
                {joined ? 'Joined ✓' : full ? 'War full' : 'Join war'}
              </button>
            </div>
          )}

          {tooLow && !joined && (
            <p className="error">Sorry, this war is for Town Hall {minTH} and above.</p>
          )}

          <p role="status" className={notice?.type}>
            {loading ? 'Checking…' : notice?.text}
          </p>
        </section>
      </div>
    </main>
  )
}

export default Homepage