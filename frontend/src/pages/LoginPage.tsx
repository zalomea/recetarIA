import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Leaf, LogIn, Sparkles } from "lucide-react";
import { useAuth } from "../auth";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from || "/";

  if (!loading && user) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand-top">
          <span className="brand-mark brand-mark-light">
            <Leaf size={22} />
          </span>
          <span className="brand-name brand-name-light">
            Recetar<span>IA</span>
          </span>
        </div>

        <div className="login-brand-copy">
          <span className="eyebrow eyebrow-light">Recetario compartido</span>
          <h1>Las recetas de casa, por fin ordenadas.</h1>
          <p>
            Guardad vuestros platos, revisad los borradores con calma y encontrad qué
            cocinar esta noche en segundos.
          </p>
        </div>

        <div className="login-art" aria-hidden="true">
          <div className="login-art-card art-card-one">
            <span>🍅</span>
            <strong>Tomate</strong>
          </div>
          <div className="login-art-plate">
            <span>🥗</span>
          </div>
          <div className="login-art-card art-card-two">
            <span>⏱️</span>
            <strong>20 min</strong>
          </div>
          <div className="login-art-card art-card-three">
            <span>🌿</span>
            <strong>De casa</strong>
          </div>
        </div>

        <p className="login-quote">
          «Cocinar es el arte de ajustar, probar y volver a probar.»
        </p>
      </section>

      <section className="login-form-panel">
        <div className="login-form-wrap">
          <span className="eyebrow">Acceso</span>
          <h2>Entra al recetario</h2>
          <p className="login-subtitle">
            Usa tu usuario del equipo. Cada persona puede tener perfil de edición o de
            solo visualización.
          </p>

          <form onSubmit={handleSubmit} className="login-form">
            <label className="field">
              <span>Usuario</span>
              <input
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                placeholder="tu usuario"
                required
                autoFocus
              />
            </label>

            <label className="field">
              <span>Contraseña</span>
              <span className="password-field">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>

            {error && <div className="form-error">{error}</div>}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? (
                "Entrando…"
              ) : (
                <>
                  <LogIn size={18} />
                  Entrar
                </>
              )}
            </button>
          </form>

          <div className="login-help">
            <Sparkles size={16} />
            <p>
              ¿Primera vez? Las credenciales iniciales están en el <code>README</code> del
              proyecto. Cámbialas en el archivo <code>.env</code>.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
