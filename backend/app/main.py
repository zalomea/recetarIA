from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import config
from .database import Base, SessionLocal, engine
from .routers import auth, meta, recipes, users
from .seed import seed_initial_data

config.DATA_DIR.mkdir(parents=True, exist_ok=True)
config.MEDIA_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_initial_data(db)
    yield


app = FastAPI(
    title="RecetarIA",
    description=(
        "Recetario compartido para personas y agentes de IA. "
        "Los borradores se crean con texto libre y se estructuran después en campos "
        "predefinidos, sin inventar contenido."
    ),
    version=config.APP_VERSION,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
    openapi_tags=[
        {"name": "Autenticación", "description": "Sesiones web y claves API para agentes."},
        {"name": "Recetas", "description": "Crear, revisar, publicar y buscar recetas."},
        {"name": "Descubrimiento", "description": "Ingredientes, cocinas, etiquetas y resumen."},
        {"name": "Usuarios", "description": "Gestión de perfiles de edición y visualización."},
    ],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(TrustedHostMiddleware, allowed_hosts=config.ALLOWED_HOSTS)


@app.middleware("http")
async def no_store_auth(request: Request, call_next):
    """Evita que proxies o navegadores guarden tokens y claves API."""
    response = await call_next(request)
    if request.url.path.startswith("/api/auth"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router, prefix="/api")
app.include_router(recipes.router, prefix="/api")
app.include_router(meta.router, prefix="/api")
app.include_router(users.router, prefix="/api")

app.mount("/media", StaticFiles(directory=config.MEDIA_DIR), name="media")


@app.get("/api/health", tags=["Sistema"], summary="Comprobar que el servicio está vivo")
def health() -> dict[str, str]:
    return {"status": "ok", "app": config.APP_NAME, "version": config.APP_VERSION}


@app.get("/", include_in_schema=False)
def root() -> JSONResponse:
    return JSONResponse(
        {
            "app": config.APP_NAME,
            "version": config.APP_VERSION,
            "docs": "/api/docs",
            "openapi": "/api/openapi.json",
            "agent_guide": "/api/agent-guide",
        }
    )


@app.get(
    "/api/agent-guide",
    response_class=PlainTextResponse,
    tags=["Sistema"],
    summary="Guía de uso de la API para agentes de IA",
)
def agent_guide(request: Request) -> PlainTextResponse:
    base = str(request.base_url).rstrip("/")
    content = f"""# RecetarIA · Guía para agentes de IA

API REST en español para mantener un recetario compartido. No hay IA dentro de la
aplicación: los agentes externos leen, estructuran y publican recetas a través de esta API.

Documentación interactiva: {base}/api/docs
Esquema OpenAPI: {base}/api/openapi.json

## Autenticación

Inicia sesión con un usuario de perfil "editor" para poder escribir:

    curl -s -X POST {base}/api/auth/login \\
      -H "Content-Type: application/json" \\
      -d '{{"username": "chef", "password": "chef1234"}}'

La respuesta incluye un token. Envíalo en cada petición:

    Authorization: Bearer TOKEN

También puedes usar una clave API creada desde la web (sección «Agentes y API») con
la cabecera `X-API-Key: TOKEN`. Las claves API no caducan; las sesiones web sí.

## Flujo de revisión de un borrador

1. Lista los borradores pendientes:

       GET {base}/api/recipes?status=borrador

2. Lee el texto original de cada uno:

       GET {base}/api/recipes/ID

3. Estructura el contenido **sin inventar nada**. Rellena solo lo que aparezca en el
   texto original: título, descripción, cocina, raciones, tiempos, dificultad,
   herramientas, etiquetas, ingredientes con cantidades, pasos, avisos importantes y
   valores nutricionales si están disponibles. Si falta un dato, déjalo vacío; no lo
   inventes ni modifiques la receta.

       PUT {base}/api/recipes/ID
       Content-Type: application/json

       {{
         "title": "Nombre de la receta",
         "description": "Resumen breve",
         "cuisine": "Tailandesa",
         "servings": 2,
         "prep_minutes": 10,
         "cook_minutes": 10,
         "difficulty": "fácil",
         "tags": ["rápida", "vegetariana"],
         "tools": ["Wok", "Cuchillo"],
         "ingredients": [
           {{"name": "Zanahoria", "quantity": "1", "unit": "grande"}},
           {{"name": "Salsa de soja", "quantity": "2", "unit": "cucharadas"}}
         ],
         "steps": [
           {{"text": "Paso tal y como aparece en el texto original.", "important": false}}
         ],
         "important_notes": ["Aviso o consejo presente en el texto original."],
         "nutrition": {{"calories": 420, "protein_g": 18, "carbs_g": 50, "fat_g": 15, "fiber_g": 6}}
       }}

   Los valores nutricionales se refieren a una ración. La duración total se calcula
   automáticamente con `prep_minutes + cook_minutes`; si no indicas ninguno de los dos,
   se suma la duración de los pasos. Puedes enviar `total_minutes` para fijarla a mano.

4. Publica la receta cuando esté completa:

       POST {base}/api/recipes/ID/publish

   Una receta no se puede publicar sin título, al menos un ingrediente y al menos un paso.

5. Si necesitas retirar una receta publicada sin eliminarla, vuelve a borrador:

       POST {base}/api/recipes/ID/unpublish

   Dejará de ser visible para los perfiles de visualización y podrá publicarse de nuevo
   cuando se revise.

También puedes crear un borrador con texto libre:

    POST {base}/api/recipes
    {{"raw_text": "Texto completo de la receta...", "title": "Opcional"}}

O crear una receta ya publicada enviando `"status": "publicada"` y todos los campos.

## Búsqueda libre y filtros

    GET {base}/api/recipes?q=thai%20zanahoria&max_minutes=10&max_calories=100
    GET {base}/api/recipes?ingredients=zanahoria&ingredients=cacahuete&status=publicada
    GET {base}/api/recipes?cuisine=Tailandesa&sort=rapidas
    GET {base}/api/recipes/random?ingredients=calabaza
    GET {base}/api/ingredients?q=tomate
    GET {base}/api/facets

Parámetros útiles: `q`, `ingredients` (repetible o separado por comas), `tags`,
`cuisine`, `max_minutes`, `max_calories`, `favorites`, `sort`
(`recientes`, `rapidas`, `ligeras`, `titulo`, `aleatoria`), `limit` y `offset`.

Las recetas publicadas son visibles para todos los perfiles. Los borradores solo los
ven y editan los perfiles de edición.

## Perfiles

- `editor`: puede crear, editar, publicar y eliminar recetas, y gestionar usuarios.
- `viewer`: solo puede consultar recetas publicadas, marcarlas como favoritas y crear
  sus propias claves API.

Nunca modifiques una receta publicada para «mejorarla» sin que se te pida. Este recetario
conserva el contenido original.
"""
    return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")
