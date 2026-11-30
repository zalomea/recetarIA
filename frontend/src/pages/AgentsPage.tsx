import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Code2,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "../toast";
import type { ApiKey, ApiKeyCreated } from "../types";
import { copyText, formatDateTime, formatRelative, pluralize } from "../utils";

function CopyButton({ value, label = "Copiar" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const handleCopy = async () => {
    try {
      await copyText(value);
      setCopied(true);
      toast.success("Copiado al portapapeles.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No se pudo copiar. Selecciona el texto manualmente.");
    }
  };

  return (
    <button type="button" className="btn btn-ghost btn-sm copy-button" onClick={handleCopy}>
      {copied ? <Check size={15} /> : <Copy size={15} />}
      {copied ? "Copiado" : label}
    </button>
  );
}

export function AgentsPage() {
  const { user, isEditor } = useAuth();
  const toast = useToast();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createdKey, setCreatedKey] = useState<ApiKeyCreated | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [revoking, setRevoking] = useState(false);

  const apiBase = `${window.location.origin}/api`;

  useEffect(() => {
    let active = true;
    api
      .listApiKeys()
      .then((result) => {
        if (active) setKeys(result);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "No se pudieron cargar las claves.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const created = await api.createApiKey(label.trim() || "Agente IA");
      setCreatedKey(created);
      setKeys((current) => [created, ...current]);
      setLabel("");
      toast.success("Clave API creada. Cópiala ahora: no se volverá a mostrar.");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "No se pudo crear la clave.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.deleteApiKey(revokeTarget.id);
      setKeys((current) => current.filter((key) => key.id !== revokeTarget.id));
      if (createdKey?.id === revokeTarget.id) setCreatedKey(null);
      toast.success("Clave API revocada.");
      setRevokeTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo revocar la clave.");
    } finally {
      setRevoking(false);
    }
  };

  const loginExample = `curl -s -X POST "${apiBase}/auth/login" \\
  -H "Content-Type: application/json" \\
  -d '{"username": "${user?.username ?? "chef"}", "password": "TU_CONTRASEÑA"}'`;

  const workflowExample = `API="${apiBase}"
TOKEN="TU_TOKEN"

# 1. Ver los borradores pendientes
curl -s "$API/recipes?status=borrador" -H "Authorization: Bearer $TOKEN"

# 2. Estructurar el borrador (solo con datos del texto original)
curl -s -X PUT "$API/recipes/ID" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Nombre de la receta",
    "ingredients": [{"name": "Zanahoria", "quantity": "1", "unit": "grande"}],
    "steps": [{"text": "Paso tal y como aparece en el original."}]
  }'

# 3. Publicar cuando esté completa
curl -s -X POST "$API/recipes/ID/publish" -H "Authorization: Bearer $TOKEN"`;

  const searchExample = `# Buscar por contenido y filtros
curl -s "$API/recipes?q=thai%20zanahoria&max_minutes=10&max_calories=100" \\
  -H "Authorization: Bearer $TOKEN"

# Elegir una receta al azar
curl -s "$API/recipes/random" -H "Authorization: Bearer $TOKEN"`;

  const apiKeyExample = `curl -s "${apiBase}/recipes" \\
  -H "X-API-Key: TU_CLAVE_API"`;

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
          <Bot size={15} />
          Agentes y API
        </span>
        <h1>Que la IA ayude, sin inventarse la receta</h1>
        <p>
          RecetarIA no lleva inteligencia artificial dentro. Expone una API en español para
          que agentes externos lean borradores, estructuren la información y consulten el
          recetario. Las personas usáis la misma API desde esta interfaz.
        </p>
      </header>

      <div className="agents-layout">
        <div className="agents-main">
          <section className="content-card api-keys-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">Tus credenciales</span>
                <h2>Claves API</h2>
              </div>
              <span className="section-count">
                {keys.length} {pluralize(keys.length, "clave", "claves")}
              </span>
            </div>

            <p className="section-intro">
              Crea una clave para cada agente que vaya a usar el recetario. Heredan tu
              perfil: {isEditor ? "pueden leer y escribir recetas." : "solo pueden leer recetas publicadas."}
            </p>

            <form className="api-key-form" onSubmit={handleCreate}>
              <label className="field">
                <span>Nombre del agente o uso</span>
                <input
                  type="text"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Ej. Agente de revisión de borradores"
                  maxLength={80}
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={creating}>
                <Plus size={17} />
                {creating ? "Creando…" : "Crear clave"}
              </button>
            </form>
            {createError && <div className="form-error">{createError}</div>}

            {createdKey && (
              <div className="token-reveal">
                <div className="token-reveal-head">
                  <div>
                    <strong>Guarda esta clave ahora</strong>
                    <p>Por seguridad, no se volverá a mostrar completa.</p>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setCreatedKey(null)}
                    aria-label="Ocultar clave"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="token-line">
                  <code>{createdKey.token}</code>
                  <CopyButton value={createdKey.token} label="Copiar clave" />
                </div>
              </div>
            )}

            {loading ? (
              <p className="muted-small">Cargando claves…</p>
            ) : error ? (
              <div className="form-error">{error}</div>
            ) : keys.length > 0 ? (
              <div className="api-key-list">
                {keys.map((key) => (
                  <div className="api-key-row" key={key.id}>
                    <span className="api-key-icon">
                      <KeyRound size={18} />
                    </span>
                    <div className="api-key-info">
                      <strong>{key.label}</strong>
                      <span>
                        Creada {formatDateTime(key.created_at)} ·{" "}
                        {key.last_used_at
                          ? `Último uso ${formatRelative(key.last_used_at)}`
                          : "Todavía sin uso"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm danger-text"
                      onClick={() => setRevokeTarget(key)}
                    >
                      <Trash2 size={15} />
                      Revocar
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty-inline">
                Todavía no tienes claves. Crea una cuando quieras conectar un agente.
              </p>
            )}
          </section>

          <section className="content-card api-docs-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">Referencia rápida</span>
                <h2>Cómo usar la API</h2>
              </div>
              <div className="api-doc-links">
                <a href="/api/docs" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                  <BookOpen size={15} />
                  Swagger
                  <ExternalLink size={13} />
                </a>
                <a
                  href="/api/agent-guide"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  Guía de agentes
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>

            <p className="section-intro">
              Base de la API: <code className="inline-code">{apiBase}</code>. Autentica con{" "}
              <code className="inline-code">Authorization: Bearer TOKEN</code> o con{" "}
              <code className="inline-code">X-API-Key: CLAVE</code>.
            </p>

            <div className="code-card">
              <div className="code-card-head">
                <span>
                  <Code2 size={15} />
                  Iniciar sesión y obtener un token
                </span>
                <CopyButton value={loginExample} />
              </div>
              <pre>
                <code>{loginExample}</code>
              </pre>
            </div>

            <div className="code-card">
              <div className="code-card-head">
                <span>
                  <Bot size={15} />
                  Revisar y estructurar borradores
                </span>
                <CopyButton value={workflowExample} />
              </div>
              <pre>
                <code>{workflowExample}</code>
              </pre>
            </div>

            <div className="code-card">
              <div className="code-card-head">
                <span>
                  <Code2 size={15} />
                  Buscar recetas
                </span>
                <CopyButton value={searchExample} />
              </div>
              <pre>
                <code>{searchExample}</code>
              </pre>
            </div>

            <div className="code-card">
              <div className="code-card-head">
                <span>
                  <KeyRound size={15} />
                  Usar una clave API
                </span>
                <CopyButton value={apiKeyExample} />
              </div>
              <pre>
                <code>{apiKeyExample}</code>
              </pre>
            </div>
          </section>
        </div>

        <aside className="agents-aside">
          <section className="sidebar-card">
            <header>
              <ArrowRight size={18} />
              <h2>Flujo recomendado</h2>
            </header>
            <ol className="workflow-list">
              <li>
                <span>1</span>
                <div>
                  <strong>Listar pendientes</strong>
                  <p>
                    <code className="inline-code">GET /recipes?status=borrador</code>
                  </p>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>Leer el texto original</strong>
                  <p>El campo <code className="inline-code">raw_text</code> es la fuente.</p>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>Estructurar sin inventar</strong>
                  <p>Rellena solo los datos que aparecen en el texto.</p>
                </div>
              </li>
              <li>
                <span>4</span>
                <div>
                  <strong>Publicar</strong>
                  <p>
                    <code className="inline-code">POST /recipes/ID/publish</code>
                  </p>
                </div>
              </li>
            </ol>
          </section>

          <section className="sidebar-card">
            <header>
              <ShieldCheck size={18} />
              <h2>Buenas prácticas</h2>
            </header>
            <ul className="plain-list">
              <li>Cada agente debería tener su propia clave, para poder revocarla.</li>
              <li>No compartas las claves ni las incluyas en el texto de una receta.</li>
              <li>Revisa lo que propone un agente antes de publicar.</li>
              <li>Las claves de visualización solo permiten leer recetas publicadas.</li>
            </ul>
          </section>

          <section className="tip-card">
            <Bot size={18} />
            <p>
              La regla de oro también aplica a los agentes: no inventar ingredientes, pasos,
              cantidades ni tiempos.
            </p>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revocar clave API"
        message={`La clave «${revokeTarget?.label}» dejará de funcionar inmediatamente. Los agentes que la estén usando perderán el acceso.`}
        confirmLabel="Revocar clave"
        danger
        busy={revoking}
        onConfirm={() => void handleRevoke()}
        onClose={() => setRevokeTarget(null)}
      />
    </div>
  );
}
