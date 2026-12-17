import { useEffect, useRef, useState } from 'react'
import './homepage.css'

async function post(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || 'Server error, try again')
  return data
}

function Homepage() {
  const popup = useRef(null)
  const [players, setPlayers] = useState([])
  const [tag, setTag] = useState('')
  const [found, setFound] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!popup.current.open) popup.current.showModal()
    fetch('/api/players')
      .then((r) => r.json())
      .then(setPlayers)
      .catch(() => setMessage('Could not load players'))
  }, [])

  async function run(action) {
    setLoading(true)
    setMessage('')
    try {
      await action()
    } catch (err) {
      setMessage(err.message)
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
      setMessage(`${player.name} joined!`)
      setFound(null)
      setTag('')
    })
  }

  return (
    <main>
      <dialog ref={popup} onCancel={(e) => e.preventDefault()}>
        <h2>Classic War Rules</h2>
        <ul>
          <li>Use both of your attacks.</li>
          <li>First attack: hit your mirror.</li>
          <li>Second attack: wait for the leader’s call.</li>
        </ul>
        <h2>How to Join</h2>
        <ol>
          <li>Copy your player tag from your in-game profile.</li>
          <li>Paste it and click Verify.</li>
          <li>Check your name and level, then click Join War.</li>
        </ol>
        <button onClick={() => popup.current.close()}>Understood</button>
      </dialog>

      <h1>Classic War with Viewers</h1>

      <div className="columns">
        <section className="card">
          <h2>Joined ({players.length}/50)</h2>
          {players.length === 0 && <p>No players yet.</p>}
          <ol>
            {players.map((p) => (
              <li key={p.tag}>
                <strong>{p.name}</strong>
                <span>TH{p.townHall} · {p.tag}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card">
          <h2>Join the War</h2>
          <form onSubmit={verify}>
            <input
              value={tag}
              onChange={(e) => {
                setTag(e.target.value)
                setFound(null)
              }}
              placeholder="#PLAYERTAG"
              aria-label="Player tag"
              disabled={loading}
              required
            />
            <button disabled={loading}>Verify</button>
          </form>

          {found && (
            <div className="preview">
              <h3>{found.name}</h3>
              <p>Level {found.level} · Town Hall {found.townHall}</p>
              <button onClick={join} disabled={loading}>Join War</button>
            </div>
          )}

          <p role="status">{loading ? 'Please wait…' : message}</p>
        </section>
      </div>
    </main>
  )
}

export default Homepage