import { Link } from 'react-router';

export default function Header() {
  return (
    <header className="topbar">
      <Link className="brand" to="/" aria-label="Electro Shop home">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="#fff" aria-hidden="true">
            <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
          </svg>
        </span>

        <span className="brand-text">
          <span className="brand-name">Electro Shop</span>
          <span className="brand-tagline">Electronics &amp; gadgets</span>
        </span>
      </Link>

      <nav>
        <Link to="/">Shop</Link>
      </nav>
    </header>
  );
}
