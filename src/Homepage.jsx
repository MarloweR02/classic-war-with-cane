import { useEffect, useState } from 'react'
import './homepage.css'

function Homepage() {
  const [tag, setTag] = useState('')
  const [players, setPlayers] = useState([])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch('/api/players')
      .then((r) => r.json())
      .then(setPlayers)
      .catch(() => setMessage('Could not load players'))
  }, [])

  async function join(e) {
    e.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      const r = await fetch('/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tag }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error)
      setPlayers((list) => [...list, data])
      setMessage(`${data.name} joined!`)
      setTag('')
    } catch (err) {
      setMessage(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main>
      <h1>Classic War with Viewers</h1>
      <form onSubmit={join}>
        <input
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          placeholder="#PLAYERTAG"
          aria-label="Player tag"
          required
        />
        <button disabled={loading}>{loading ? 'Checking…' : 'Join'}</button>
      </form>
      <p role="status">{message}</p>

      <h2>Joined ({players.length}/50)</h2>
      <ol>
        {players.map((p) => (
          <li key={p.tag}>
            {p.name} · TH{p.townHall} · {p.tag}
          </li>
        ))}
      </ol>
    </main>
  )
}

export default Homepage