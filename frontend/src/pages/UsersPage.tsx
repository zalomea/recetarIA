import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  KeyRound,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Eye,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PageLoader } from "../components/Loading";
import { Modal } from "../components/Modal";
import { useToast } from "../toast";
import type { Role, User } from "../types";
import { formatDate, initials } from "../utils";

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<{ username: string; password: string; role: Role }>({
    username: "",
    password: "",
    role: "viewer",
  });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUsers(await api.listUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el equipo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    if (form.password.length < 8) {
      setFormError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    setCreating(true);
    try {
      const created = await api.createUser(form);
      setUsers((current) => [...current, created]);
      setForm({ username: "", password: "", role: "viewer" });
      toast.success(`Usuario «${created.username}» creado.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo crear el usuario.");
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (user: User, role: Role) => {
    setRoleBusyId(user.id);
    try {
      const updated = await api.updateUser(user.id, { role });
      setUsers((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(
        `«${updated.username}» ahora tiene perfil de ${role === "editor" ? "edición" : "visualización"}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar el perfil.");
    } finally {
      setRoleBusyId(null);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    setResetError("");
    if (resetPassword.length < 8) {
      setResetError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    setResetBusy(true);
    try {
      await api.updateUser(resetTarget.id, { password: resetPassword });
      toast.success(`Contraseña actualizada para «${resetTarget.username}».`);
      setResetTarget(null);
      setResetPassword("");
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "No se pudo cambiar la contraseña.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await api.deleteUser(deleteTarget.id);
      setUsers((current) => current.filter((user) => user.id !== deleteTarget.id));
      toast.success(`Usuario «${deleteTarget.username}» eliminado.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar el usuario.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const editorCount = users.filter((user) => user.role === "editor").length;

  return (
    <div className="page-container">
      <div className="page-topbar">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} />
          Recetas
        </Link>
      </div>

      <header className="page-heading">
        <span className="eyebrow">
          <Users size={15} />
          Equipo
        </span>
        <h1>Personas del recetario</h1>
        <p>
          El recetario es compartido: todas las recetas son de todos. Los perfiles solo
          deciden quién puede editar y quién solo puede consultar.
        </p>
      </header>

      {loading ? (
        <PageLoader label="Cargando el equipo…" />
      ) : error ? (
        <div className="error-panel">
          <h3>No hemos podido cargar el equipo</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void loadUsers()}>
            Reintentar
          </button>
        </div>
      ) : (
        <div className="users-layout">
          <section className="users-main">
            <div className="users-list-head">
              <div>
                <h2>Cuentas</h2>
                <p>
                  {users.length} personas · {editorCount} con edición
                </p>
              </div>
            </div>

            <div className="users-list">
              {users.map((user) => {
                const isMe = user.id === currentUser?.id;
                return (
                  <div className="user-row" key={user.id}>
                    <span className="avatar avatar-lg">{initials(user.username)}</span>
                    <div className="user-row-main">
                      <strong>
                        {user.username}
                        {isMe && <span className="you-badge">tú</span>}
                      </strong>
                      <span>Desde {formatDate(user.created_at)}</span>
                    </div>
                    <label className="role-select">
                      <span className="visually-hidden">Perfil de {user.username}</span>
                      <select
                        value={user.role}
                        onChange={(event) =>
                          void handleRoleChange(user, event.target.value as Role)
                        }
                        disabled={isMe || roleBusyId === user.id}
                        title={
                          isMe
                            ? "No puedes cambiar tu propio perfil"
                            : "Cambiar el perfil de esta persona"
                        }
                      >
                        <option value="editor">Edición</option>
                        <option value="viewer">Visualización</option>
                      </select>
                    </label>
                    <div className="user-row-actions">
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => {
                          setResetTarget(user);
                          setResetPassword("");
                          setResetError("");
                        }}
                        aria-label={`Cambiar contraseña de ${user.username}`}
                        title="Cambiar contraseña"
                      >
                        <KeyRound size={17} />
                      </button>
                      <button
                        type="button"
                        className="icon-button danger-text"
                        onClick={() => setDeleteTarget(user)}
                        disabled={isMe}
                        aria-label={`Eliminar a ${user.username}`}
                        title={isMe ? "No puedes eliminar tu propio usuario" : "Eliminar usuario"}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="users-aside">
            <form className="sidebar-card create-user-card" onSubmit={handleCreate}>
              <header>
                <UserPlus size={18} />
                <h2>Añadir persona</h2>
              </header>
              <p className="muted-small">
                Comparte la contraseña de forma segura; podrá cambiarla más adelante.
              </p>

              <label className="field">
                <span>Usuario</span>
                <input
                  type="text"
                  value={form.username}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, username: event.target.value }))
                  }
                  placeholder="maria"
                  autoComplete="off"
                  required
                  minLength={3}
                  maxLength={50}
                />
              </label>

              <label className="field">
                <span>Contraseña inicial</span>
                <input
                  type="password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, password: event.target.value }))
                  }
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  required
                  minLength={8}
                />
              </label>

              <label className="field">
                <span>Perfil</span>
                <select
                  value={form.role}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, role: event.target.value as Role }))
                  }
                >
                  <option value="viewer">Visualización</option>
                  <option value="editor">Edición</option>
                </select>
              </label>

              {formError && <div className="form-error">{formError}</div>}

              <button type="submit" className="btn btn-primary btn-block" disabled={creating}>
                <Plus size={17} />
                {creating ? "Creando…" : "Crear usuario"}
              </button>
            </form>

            <section className="sidebar-card profiles-card">
              <header>
                <ShieldCheck size={18} />
                <h2>Qué puede hacer cada perfil</h2>
              </header>
              <div className="profile-explainer">
                <div>
                  <span className="profile-icon editor">
                    <Pencil size={16} />
                  </span>
                  <div>
                    <strong>Edición</strong>
                    <p>
                      Crear, revisar, publicar y eliminar recetas. Gestionar personas y
                      claves.
                    </p>
                  </div>
                </div>
                <div>
                  <span className="profile-icon viewer">
                    <Eye size={16} />
                  </span>
                  <div>
                    <strong>Visualización</strong>
                    <p>
                      Buscar y leer recetas publicadas, guardar favoritos y crear sus
                      propias claves API.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </aside>
        </div>
      )}

      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Cambiar contraseña"
        eyebrow={resetTarget?.username}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setResetTarget(null)}
              disabled={resetBusy}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleResetPassword()}
              disabled={resetBusy}
            >
              {resetBusy ? "Guardando…" : "Guardar contraseña"}
            </button>
          </>
        }
      >
        <p className="modal-copy">
          Escribe una nueva contraseña para <strong>{resetTarget?.username}</strong>. La
          anterior dejará de funcionar.
        </p>
        <label className="field">
          <span>Nueva contraseña</span>
          <input
            type="password"
            value={resetPassword}
            onChange={(event) => setResetPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            autoFocus
          />
        </label>
        {resetError && <div className="form-error">{resetError}</div>}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar usuario"
        message={`¿Seguro que quieres eliminar a «${deleteTarget?.username}»? Sus recetas se conservarán en el recetario, pero la cuenta y sus favoritos desaparecerán.`}
        confirmLabel="Eliminar usuario"
        danger
        busy={deleteBusy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
