import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bot,
  ChevronDown,
  Leaf,
  LogOut,
  Menu,
  Plus,
  UserCog,
  X,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import type { Stats } from "../types";
import { cx, initials } from "../utils";

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cx("nav-link", isActive && "is-active");

export function Layout() {
  const { user, isEditor, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    if (menuRef.current) menuRef.current.open = false;
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .getStats()
      .then((result) => {
        if (active) setStats(result);
      })
      .catch(() => {
        // El contador de pendientes es secundario; no bloquea la navegación.
      });
    return () => {
      active = false;
    };
  }, [user, location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const closeMenu = () => {
    if (menuRef.current) menuRef.current.open = false;
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      <header className="site-header">
        <div className="header-inner container">
          <Link to="/" className="brand" aria-label="RecetarIA, ir al inicio">
            <span className="brand-mark">
              <Leaf size={20} strokeWidth={2.2} />
            </span>
            <span className="brand-name">
              Recetar<span>IA</span>
            </span>
          </Link>

          <nav className="main-nav" aria-label="Navegación principal">
            <NavLink to="/" end className={navLinkClass}>
              Recetas
            </NavLink>
            <NavLink to="/aleatoria" className={navLinkClass}>
              Sorpréndeme
            </NavLink>
            <NavLink to="/favoritos" className={navLinkClass}>
              Favoritos
            </NavLink>
            {isEditor && (
              <NavLink to="/pendientes" className={navLinkClass}>
                Pendientes
                {stats && stats.drafts > 0 && (
                  <span className="nav-badge">{stats.drafts}</span>
                )}
              </NavLink>
            )}
          </nav>

          <div className="header-actions">
            {isEditor && (
              <Link to="/recetas/nueva" className="btn btn-primary btn-sm new-recipe-btn">
                <Plus size={17} />
                Nueva receta
              </Link>
            )}

            <details className="user-menu" ref={menuRef}>
              <summary aria-label="Menú de usuario">
                <span className="avatar">{initials(user?.username ?? "?")}</span>
                <span className="user-menu-name">{user?.username}</span>
                <ChevronDown size={15} className="user-menu-chevron" />
              </summary>
              <div className="user-dropdown">
                <div className="user-dropdown-head">
                  <strong>{user?.username}</strong>
                  <span className={cx("role-pill", isEditor ? "role-editor" : "role-viewer")}>
                    {isEditor ? "Edición" : "Visualización"}
                  </span>
                </div>
                <Link to="/agentes" onClick={closeMenu}>
                  <Bot size={16} />
                  Agentes y API
                </Link>
                {isEditor && (
                  <Link to="/usuarios" onClick={closeMenu}>
                    <UserCog size={16} />
                    Usuarios
                  </Link>
                )}
                <button type="button" onClick={handleLogout}>
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              </div>
            </details>

            <button
              type="button"
              className="mobile-toggle"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Cerrar menú" : "Abrir menú"}
            >
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        <div className={cx("mobile-menu", mobileOpen && "is-open")}>
          <nav className="mobile-nav" aria-label="Navegación móvil">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
              Recetas
            </NavLink>
            <NavLink
              to="/aleatoria"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Sorpréndeme
            </NavLink>
            <NavLink
              to="/favoritos"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Favoritos
            </NavLink>
            {isEditor && (
              <>
                <NavLink
                  to="/pendientes"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Pendientes
                  {stats && stats.drafts > 0 && <span className="nav-badge">{stats.drafts}</span>}
                </NavLink>
                <NavLink
                  to="/recetas/nueva"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Nueva receta
                </NavLink>
                <NavLink
                  to="/usuarios"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Usuarios
                </NavLink>
              </>
            )}
            <NavLink
              to="/agentes"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Agentes y API
            </NavLink>
            <button type="button" className="mobile-logout" onClick={handleLogout}>
              <LogOut size={17} />
              Cerrar sesión
            </button>
          </nav>
        </div>
      </header>

      <main id="contenido" className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="footer-inner container">
          <div className="footer-brand">
            <span className="brand-mark brand-mark-small">
              <Leaf size={16} />
            </span>
            <div>
              <strong>RecetarIA</strong>
              <p>Un recetario compartido, para personas y agentes.</p>
            </div>
          </div>
          <div className="footer-links">
            <a href="/api/docs" target="_blank" rel="noreferrer">
              API
            </a>
            <a href="/api/agent-guide" target="_blank" rel="noreferrer">
              Guía para agentes
            </a>
            <span className="footer-note">Hecho para cocinar en compañía</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
