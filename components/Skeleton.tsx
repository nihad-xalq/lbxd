export function Skeleton() {
  return (
    <div className="salon loading-shell" aria-busy="true" aria-live="polite">
      <header className="bar">
        <span className="brand">myboxdmuseum</span>
        <span className="menu-toggle" aria-hidden="true">
          <span className="menu-bars" />
        </span>
        <nav className="rooms-nav" aria-hidden="true">
          <span className="shimmer-pill" />
          <span className="shimmer-pill" />
          <span className="shimmer-pill short" />
          <span className="shimmer-pill" />
        </nav>
        <span className="bar-portrait shimmer" aria-hidden="true" />
      </header>

      <section className="foyer">
        <div className="identity">
          <span className="portrait shimmer" aria-hidden="true" />
          <div className="loading-copy">
            <p className="eyebrow">One sec</p>
            <span className="shimmer-title" />
            <span className="shimmer-line wide" />
            <span className="shimmer-line" />
            <span className="shimmer-line short" />
          </div>
        </div>
        <div className="foyer-row">
        <div className="favorites">
          <p className="eyebrow">Favorite films</p>
          <div className="favorites-row">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="fav-card">
                <div className="fav-pending">
                  <span className="fav-still shimmer" />
                  <span className="fav-copy">
                    <span className="shimmer-line" />
                    <span className="shimmer-line short" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="profile-stats">
            <dl className="counts" aria-label="Loading profile totals">
              {["Watched", "This year", "Reviews", "Watchlist"].map((label) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <span className="shimmer-num" />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="loading-status">
              <span className="loading-dot" aria-hidden="true" />
              Getting the films
            </p>
        </div>
        </div>
      </section>

      <section className="room" aria-hidden="true">
        <header className="room-head">
          <p className="room-index">01</p>
          <span className="shimmer-heading" />
          <span className="shimmer-line" />
        </header>
        <div className="wall-wrap">
          <div className="wall loading-wall">
            {[440, 330, 250, 330, 250, 440].map((height, index) => (
              <span
                key={index}
                className="loading-piece shimmer"
                style={{ height: `${height}px` }}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
