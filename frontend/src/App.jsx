import { useCallback, useEffect, useState } from 'react'
import CoverEditor from './CoverEditor.jsx'
import './App.css'

const WATCH_STATUSES = [
  { value: 'want_to_watch', label: 'Want to watch' },
  { value: 'in_progress', label: 'Watching' },
  { value: 'watched', label: 'Watched' },
]

async function apiRequest(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`)
  }

  return data
}

function AuthForm({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')

    try {
      const result = await apiRequest(`/auth/${mode === 'login' ? 'login' : 'register'}`, {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      onAuthenticated(result.user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const isRegistering = mode === 'register'

  return (
    <main className="auth-page">
      <div className="auth-card">
        <a className="brand" href="#top" aria-label="Cinema Vault home">
          <span className="brand-mark">CV</span>
          <span>Cinema Vault</span>
        </a>
        <span className="eyebrow">YOUR PERSONAL FILM ARCHIVE</span>
        <h1>{isRegistering ? 'Start your collection.' : 'Welcome back.'}</h1>
        <p className="auth-copy">
          Keep the films you love in one thoughtfully ranked place.
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="username">Username</label>
          <input
            id="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            maxLength={80}
            placeholder="Your username"
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={isRegistering ? 8 : undefined}
            placeholder={isRegistering ? 'At least 8 characters' : 'Your password'}
          />
          {error && <p className="notice notice-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : isRegistering ? 'Create account' : 'Sign in'}
            {!busy && <span aria-hidden="true">↗</span>}
          </button>
        </form>

        <p className="auth-switch">
          {isRegistering ? 'Already have an account?' : 'New to Cinema Vault?'}{' '}
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setMode(isRegistering ? 'login' : 'register')
              setError('')
            }}
          >
            {isRegistering ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
      <div className="auth-side-note">A home for the films that stay with you.</div>
    </main>
  )
}

function MovieSearch({ onAddMovie, addingMovieId }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSearch(event) {
    event.preventDefault()
    if (!query.trim()) return

    setLoading(true)
    setError('')
    setResults([])

    try {
      const data = await apiRequest(`/movies/search?q=${encodeURIComponent(query.trim())}`)
      setResults(data.results || [])
      if (!data.results?.length) setError('No films found. Try another title.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="search-section" aria-labelledby="search-heading">
      <div className="section-heading search-heading">
        <div>
          <span className="eyebrow">DISCOVER</span>
          <h2 id="search-heading">Find a film</h2>
        </div>
        <span className="section-number">01 / ADD TO VAULT</span>
      </div>
      <form className="search-form" onSubmit={handleSearch}>
        <span className="search-icon" aria-hidden="true">⌕</span>
        <input
          aria-label="Search movies"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by movie title…"
        />
        <button className="button button-dark" disabled={loading || !query.trim()}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>
      {error && <p className="notice search-notice" role="status">{error}</p>}
      {results.length > 0 && (
        <div className="search-results">
          {results.map((movie) => (
            <article className="result-card" key={movie.external_api_id}>
              <Poster movie={movie} />
              <div className="result-details">
                <h3>{movie.title}</h3>
                <p>{movie.release_year || 'Release year unknown'}</p>
                <button
                  className="button button-outline add-button"
                  onClick={() => onAddMovie(movie)}
                  disabled={addingMovieId === movie.external_api_id}
                >
                  {addingMovieId === movie.external_api_id ? 'Adding…' : '+ Add to collection'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function Poster({ movie, className = '' }) {
  const posterUrl = movie.poster_url || (
    movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null
  )

  return posterUrl ? (
    <img className={`poster ${className}`} src={posterUrl} alt={`${movie.title} poster`} />
  ) : (
    <div className={`poster poster-placeholder ${className}`} aria-label="No poster available">
      <span>CV</span>
    </div>
  )
}

function CollectionCard({ item, index, count, busy, onUpdate, onMove, onDelete }) {
  const movie = item.movie
  const hasCustomCover = Boolean(
    item.cover_shapes?.length ||
    item.cover_title_text ||
    item.cover_background_color !== '#1E1E1E',
  )
  const [showCustomCover, setShowCustomCover] = useState(hasCustomCover)
  const [editingCover, setEditingCover] = useState(false)

  return (
    <article className="film-card">
      <div className="film-poster-wrap">
        {hasCustomCover && showCustomCover ? (
          <div
            className="custom-cover-art"
            style={{ backgroundColor: item.cover_background_color }}
          >
            {item.cover_shapes?.[0] && (
              <img
                src={item.cover_shapes[0]}
                alt=""
                className="custom-cover-drawing"
              />
            )}
            <strong className="custom-cover-title">
              {item.cover_title_text || movie.title}
            </strong>
          </div>
        ) : (
          <Poster movie={movie} className="film-poster" />
        )}
        <span className="rank-badge">{String(item.rank).padStart(2, '0')}</span>
        <span className={`status-tag status-${item.watch_status}`}>
          {WATCH_STATUSES.find((status) => status.value === item.watch_status)?.label}
        </span>
        {hasCustomCover && (
          <button
            type="button"
            className="cover-view-toggle"
            aria-label={showCustomCover ? 'Show original TMDb poster' : 'Show painted cover'}
            onClick={() => setShowCustomCover(!showCustomCover)}
          >
            {showCustomCover ? 'Poster' : 'Custom cover'}
          </button>
        )}
      </div>
      <div className="film-info">
        <div className="film-title-row">
          <div>
            <h3>{movie.title}</h3>
            <p className="film-year">{movie.release_year || 'Year unknown'}</p>
          </div>
          <span className="film-rating" title="Personal rating">
            <span aria-hidden="true">★</span> {item.rating || '—'}
          </span>
        </div>
        {movie.genres?.length > 0 && <p className="film-genres">{movie.genres.slice(0, 3).join(' · ')}</p>}
        <div className="film-controls">
          <label>
            <span>Status</span>
            <select
              value={item.watch_status}
              disabled={busy}
              onChange={(event) => onUpdate(item.id, { watch_status: event.target.value })}
            >
              {WATCH_STATUSES.map((status) => (
                <option value={status.value} key={status.value}>{status.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Your rating</span>
            <select
              value={item.rating ?? ''}
              disabled={busy}
              onChange={(event) => onUpdate(item.id, { rating: event.target.value ? Number(event.target.value) : null })}
            >
              <option value="">Not rated</option>
              {[1, 2, 3, 4, 5].map((rating) => (
                <option value={rating} key={rating}>{rating} / 5</option>
              ))}
            </select>
          </label>
        </div>
        {editingCover && (
          <CoverEditor
            item={item}
            onCancel={() => setEditingCover(false)}
            onSave={async (changes) => {
              await onUpdate(item.id, changes)
              setShowCustomCover(true)
              setEditingCover(false)
            }}
          />
        )}
        <div className="film-actions">
          <div className="move-actions" aria-label={`Reorder ${movie.title}`}>
            <button
              className="icon-button"
              aria-label={`Move ${movie.title} up`}
              disabled={busy || index === 0}
              onClick={() => onMove(item.id, 'up')}
            >↑</button>
            <button
              className="icon-button"
              aria-label={`Move ${movie.title} down`}
              disabled={busy || index === count - 1}
              onClick={() => onMove(item.id, 'down')}
            >↓</button>
          </div>
          <button
            className="cover-edit-button"
            disabled={busy}
            onClick={() => setEditingCover(!editingCover)}
          >
            {editingCover ? 'Close editor' : 'Paint cover'}
          </button>
          <button className="delete-button" disabled={busy} onClick={() => onDelete(item)}>
            Remove
          </button>
        </div>
      </div>
    </article>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [collection, setCollection] = useState([])
  const [loadingCollection, setLoadingCollection] = useState(false)
  const [busyItemId, setBusyItemId] = useState(null)
  const [addingMovieId, setAddingMovieId] = useState(null)
  const [pageError, setPageError] = useState('')
  const [message, setMessage] = useState('')

  const loadCollection = useCallback(async () => {
    setLoadingCollection(true)
    try {
      const data = await apiRequest('/collection-items')
      setCollection(data.collection_items || [])
      setPageError('')
    } catch (requestError) {
      setPageError(requestError.message)
    } finally {
      setLoadingCollection(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      try {
        const data = await apiRequest('/auth/me')
        if (cancelled) return
        setUser(data.user)
        await loadCollection()
      } catch {
        if (!cancelled) setUser(null)
      } finally {
        if (!cancelled) setCheckingSession(false)
      }
    }

    restoreSession()
    return () => { cancelled = true }
  }, [loadCollection])

  async function handleAddMovie(movie) {
    setAddingMovieId(movie.external_api_id)
    setPageError('')
    setMessage('')

    try {
      const imported = await apiRequest('/movies/import', {
        method: 'POST',
        body: JSON.stringify({ tmdb_id: movie.external_api_id }),
      })
      await apiRequest('/collection-items', {
        method: 'POST',
        body: JSON.stringify({ movie_id: imported.movie.id }),
      })
      await loadCollection()
      setMessage(`${movie.title} was added to your collection.`)
    } catch (requestError) {
      setPageError(requestError.message)
    } finally {
      setAddingMovieId(null)
    }
  }

  async function handleUpdate(itemId, changes) {
    setBusyItemId(itemId)
    setPageError('')

    try {
      const data = await apiRequest(`/collection-items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      })
      setCollection((items) => items.map((item) => item.id === itemId ? data.collection_item : item))
    } catch (requestError) {
      setPageError(requestError.message)
      await loadCollection()
    } finally {
      setBusyItemId(null)
    }
  }

  async function handleMove(itemId, direction) {
    setBusyItemId(itemId)
    setPageError('')

    try {
      await apiRequest(`/collection-items/${itemId}/move`, {
        method: 'POST',
        body: JSON.stringify({ direction }),
      })
      await loadCollection()
    } catch (requestError) {
      setPageError(requestError.message)
    } finally {
      setBusyItemId(null)
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Remove “${item.movie.title}” from your collection?`)) return

    setBusyItemId(item.id)
    setPageError('')
    try {
      await apiRequest(`/collection-items/${item.id}`, { method: 'DELETE' })
      await loadCollection()
      setMessage(`${item.movie.title} was removed.`)
    } catch (requestError) {
      setPageError(requestError.message)
    } finally {
      setBusyItemId(null)
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)
      setCollection([])
      setMessage('')
    }
  }

  if (checkingSession) {
    return <main className="loading-screen"><span className="brand-mark">CV</span><p>Opening your vault…</p></main>
  }

  if (!user) {
    return <AuthForm onAuthenticated={(authenticatedUser) => {
      setPageError('')
      setMessage('')
      setUser(authenticatedUser)
      loadCollection()
    }} />
  }

  return (
    <div className="app-shell" id="top">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Cinema Vault home">
          <span className="brand-mark">CV</span>
          <span>Cinema Vault</span>
        </a>
        <div className="account-controls">
          <span className="welcome-user">Hello, {user.username}</span>
          <button className="button button-quiet" onClick={handleLogout}>Sign out</button>
        </div>
      </header>

      <main>
        <section className="welcome-banner">
          <div className="welcome-copy">
            <span className="eyebrow">A COLLECTION, CURATED BY YOU</span>
            <h1>Your story<br />in <em>cinema.</em></h1>
            <p>Keep your favorite films close, in the order that matters to you.</p>
          </div>
          <div className="welcome-art" aria-hidden="true">
            <span className="orbit orbit-one" />
            <span className="orbit orbit-two" />
            <span className="art-star">✳</span>
            <span className="art-caption">NO. 001<br />YOUR PRIVATE ARCHIVE</span>
          </div>
          <div className="banner-index">EST. FOR YOUR EYES ONLY <span>✳</span></div>
        </section>

        <div className="content-wrap">
          <MovieSearch onAddMovie={handleAddMovie} addingMovieId={addingMovieId} />

          {pageError && <p className="notice notice-error page-notice" role="alert">{pageError}</p>}
          {message && <p className="notice notice-success page-notice" role="status">{message}</p>}

          <section className="collection-section" aria-labelledby="collection-heading">
            <div className="section-heading collection-heading">
              <div>
                <span className="eyebrow">THE PERSONAL ARCHIVE</span>
                <h2 id="collection-heading">Your collection <span className="collection-count">{collection.length}</span></h2>
              </div>
              <span className="section-number">RANKED BY YOU</span>
            </div>

            {loadingCollection ? (
              <div className="empty-state"><span className="loading-dot" />Loading your collection…</div>
            ) : collection.length === 0 ? (
              <div className="empty-state">
                <span className="empty-mark">✳</span>
                <h3>Your vault is waiting.</h3>
                <p>Search for a film above and add the first one to your collection.</p>
              </div>
            ) : (
              <div className="collection-grid">
                {collection.map((item, index) => (
                  <CollectionCard
                    key={item.id}
                    item={item}
                    index={index}
                    count={collection.length}
                    busy={busyItemId === item.id}
                    onUpdate={handleUpdate}
                    onMove={handleMove}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#top"><span className="brand-mark">CV</span><span>Cinema Vault</span></a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <span>MADE FOR THE LOVE OF FILM</span>
      </footer>
    </div>
  )
}

export default App
