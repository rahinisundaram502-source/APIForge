import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setAccountOpen(false);
        setCollectionsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  function handleCollectionsClick() {
    if (location.pathname !== '/workspace') {
      navigate('/workspace');
      setCollectionsOpen(true);
    } else {
      setCollectionsOpen((prev) => !prev);
    }
  }

  async function handleLogout() {
    setAccountOpen(false);
    await logout();
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <NavLink to="/workspace" className="topbar-brand">
            APIForge
          </NavLink>

          <nav className="topbar-nav" aria-label="Main navigation">
            <button
              type="button"
              className={`topbar-link ${
                location.pathname === '/workspace' && collectionsOpen ? 'active' : ''
              }`}
              onClick={handleCollectionsClick}
              aria-expanded={collectionsOpen}
            >
              Collections
            </button>

            <NavLink
              to="/dashboard"
              className={({ isActive }) => `topbar-link ${isActive ? 'active' : ''}`}
              onClick={() => setCollectionsOpen(false)}
            >
              Dashboard
            </NavLink>
          </nav>
        </div>

        <div className="account-wrapper" ref={accountRef}>
          <button
            type="button"
            className="account-trigger"
            onClick={() => setAccountOpen((prev) => !prev)}
            aria-expanded={accountOpen}
            aria-haspopup="menu"
          >
            <span>Account</span>
            <span className="helper-text">{user?.name}</span>
          </button>

          {accountOpen && (
            <div className="account-menu" role="menu">
              <div className="account-name">{user?.name}</div>
              <div className="account-email">{user?.email}</div>
              <button
                type="button"
                className="btn btn-block"
                onClick={handleLogout}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="main-content">
        <Outlet context={{ collectionsOpen, setCollectionsOpen }} />
      </main>
    </div>
  );
}
