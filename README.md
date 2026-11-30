# RecetarIA

Recetario compartido y autocontenido para personas y agentes de IA. Las recetas pueden
llegar como texto libre, revisarse sin inventar datos, publicarse con campos
estructurados y consultarse por contenido, ingredientes, tiempo o calorías.

La aplicación **no incorpora inteligencia artificial**. Expone una API REST en español
para que agentes externos lean borradores, los estructuren y consulten el recetario. La
interfaz web usa esa misma API.

## Funciones

- **Borradores con texto libre** y revisión posterior sin modificar ni inventar
  ingredientes, cantidades, pasos o tiempos.
- **Creación directa** de una receta completa.
- **Búsqueda libre** y filtros por ingredientes, cocina, etiquetas, tiempo máximo,
  calorías máximas y favoritos.
- **Selección rápida por ingredientes** («¿qué tengo en la nevera?»).
- **Receta aleatoria** para decidir qué cocinar.
- **Cola de pendientes** para el perfil de edición.
- **Favoritos personales**; las recetas son compartidas por todo el equipo.
- **Fotos** de receta almacenadas junto a la base de datos.
- **Dos perfiles**: `editor` y `viewer`.
- **Claves API** por usuario, revocables y sin caducidad, para conectar agentes.
- Documentación interactiva en `/api/docs` y guía para agentes en `/api/agent-guide`.

## Stack

| Capa | Tecnología |
| --- | --- |
| Interfaz | React 19, TypeScript, Vite, React Router, CSS propio, lucide-react |
| API | FastAPI, SQLAlchemy, Pydantic |
| Base de datos | SQLite en un volumen Docker |
| Servidor web | nginx, que sirve React y hace proxy de `/api` y `/media` |
| Despliegue | docker compose, dos servicios |

No hay servicios externos, colas, cachés ni dependencias de IA. Todo cabe en un
`docker compose up`.

## Arranque rápido

Requisitos: Docker con el plugin `docker compose`.

```bash
cp .env.example .env
# Edita .env si quieres cambiar credenciales o el puerto
docker compose up --build -d
```

Abre <http://localhost:8080>.

El puerto se publica solo en `127.0.0.1` por defecto. Si quieres probar desde otro
dispositivo de tu red local, pon `RECETARIA_BIND_ADDR=0.0.0.0` en `.env`; no lo expongas
así directamente a internet. Para publicarlo con HTTPS, consulta la sección siguiente.

Credenciales iniciales (solo se crean si la base de datos está vacía):

| Perfil | Usuario | Contraseña |
| --- | --- | --- |
| Edición | `chef` | `chef1234` |
| Visualización | `invitado` | `invitado1234` |

> **Antes de publicar en internet, cambia estas contraseñas.** Son credenciales de
> ejemplo y están documentadas públicamente.

Con `RECETARIA_SEED_DEMO=true` (valor por defecto en `docker-compose.yml`) se cargan
8 recetas de ejemplo y un borrador de gazpacho de sandía para probar el flujo completo.
Ponlo a `false` antes del primer arranque si prefieres un recetario vacío.

Para ver los registros o parar la aplicación:

```bash
docker compose logs -f
docker compose down
```

Los datos sobreviven a `docker compose down` porque viven en el volumen
`recetaria_data`. Para borrarlo todo, incluida la base de datos y las fotos:

```bash
docker compose down -v   # irreversible
```

## Publicar en internet con HTTPS

RecetarIA no termina TLS por sí misma: está pensada para vivir detrás del proxy que ya
tengas (Caddy, nginx, Traefik, etc.). El puerto web se publica por defecto solo en
`127.0.0.1`, así que el proxy es el único punto de entrada.

### Lista de comprobación

Antes de abrir el dominio:

1. Cambia `RECETARIA_EDITOR_PASSWORD` y `RECETARIA_VIEWER_PASSWORD` en `.env`
   **antes del primer arranque**. Si la base de datos ya existe, cambia las contraseñas
   desde **Usuarios**.
2. Pon `RECETARIA_SEED_DEMO=false` antes del primer arranque si no quieres las recetas de
   ejemplo. Si ya están cargadas, bórralas desde la interfaz.
3. Fija tu dominio en `RECETARIA_ALLOWED_HOSTS`, por ejemplo:
   `RECETARIA_ALLOWED_HOSTS=recetas.example.com,localhost,127.0.0.1`.
4. Deja `RECETARIA_BIND_ADDR=127.0.0.1`.
5. Configura el proxy con TLS y pásale `Host`, `X-Forwarded-For` y
   `X-Forwarded-Proto`.
6. Ajusta el tamaño máximo de subida del proxy a **16 MB** o más (las fotos pueden
   ocupar hasta 8 MB por defecto).
7. Abre solo 80/443 en el cortafuegos. No publiques el 8080.
8. Haz una copia de seguridad del volumen antes de actualizar.

### Ejemplo con Caddy

```caddyfile
recetas.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Caddy obtiene y renueva el certificado automáticamente y envía las cabeceras
`X-Forwarded-*`.

### Ejemplo con nginx

```nginx
server {
    listen 443 ssl http2;
    server_name recetas.example.com;

    ssl_certificate     /etc/letsencrypt/live/recetas.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/recetas.example.com/privkey.pem;

    client_max_body_size 16m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Añade el bloque de redirección de HTTP a HTTPS y renueva los certificados con Certbot o
tu herramienta habitual. El `client_max_body_size` del proxy exterior también debe
permitir las fotos.

### Si el proxy es otro contenedor

Conecta el proxy a la red de RecetarIA y apunta a `http://frontend:80`:

```yaml
services:
  proxy:
    # ...
    networks:
      - recetaria_default

networks:
  recetaria_default:
    external: true
```

En ese caso no necesitas publicar el puerto 8080 en el host.

La configuración de nginx confía en `X-Forwarded-For` cuando llega de redes privadas.
Si tu proxy tiene una IP pública, añádela a `set_real_ip_from` en `frontend/nginx.conf`
para que los límites de intentos usen la IP real del cliente.

### Qué hace la aplicación por su cuenta

- Limita los intentos fallidos de inicio de sesión: 10 por usuario+IP y 50 por IP cada
  15 minutos (configurable).
- Acepta solo los dominios indicados en `RECETARIA_ALLOWED_HOSTS`.
- Añade cabeceras de seguridad: CSP, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy` y HSTS cuando detecta HTTPS.
- Marca las respuestas como `noindex` y las de autenticación como `no-store`.
- Reconoce `X-Forwarded-Proto` para que la guía de agentes genere URLs `https`.
- No expone el puerto del backend: solo nginx habla con FastAPI.

Lo que sigue dependiendo de tu proxy: el certificado TLS, la redirección de HTTP a HTTPS,
el cortafuegos y, si quieres, un límite de peticiones global.

## Configuración

Todas las variables se pueden definir en `.env`; `docker-compose.yml` les aplica valores
por defecto.

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `RECETARIA_BIND_ADDR` | `127.0.0.1` | Interfaz donde se publica el puerto web. |
| `RECETARIA_PORT` | `8080` | Puerto de la interfaz web. |
| `RECETARIA_EDITOR_USER` | `chef` | Usuario editor inicial. |
| `RECETARIA_EDITOR_PASSWORD` | `chef1234` | Contraseña del editor inicial. |
| `RECETARIA_VIEWER_USER` | `invitado` | Usuario de solo lectura inicial. |
| `RECETARIA_VIEWER_PASSWORD` | `invitado1234` | Contraseña del usuario de solo lectura. |
| `RECETARIA_SEED_DEMO` | `true` en compose | Carga recetas de ejemplo la primera vez. |
| `RECETARIA_SESSION_DAYS` | `30` | Duración de las sesiones web. |
| `RECETARIA_MAX_PHOTO_MB` | `8` | Tamaño máximo de una foto. |
| `RECETARIA_CORS_ORIGINS` | localhost:8080 | Orígenes permitidos por CORS. |
| `RECETARIA_ALLOWED_HOSTS` | `*` | Dominios aceptados en la cabecera Host. |
| `RECETARIA_LOGIN_MAX_ATTEMPTS` | `10` | Intentos fallidos por usuario+IP antes de bloquear. |
| `RECETARIA_LOGIN_WINDOW_MINUTES` | `15` | Ventana del límite de intentos. |
| `RECETARIA_DATA_DIR` | `/data` en Docker | Carpeta de la base de datos y las fotos. |
| `RECETARIA_DATABASE_URL` | SQLite en `DATA_DIR` | URL de SQLAlchemy si se quiere cambiar. |

Las credenciales iniciales solo se aplican cuando la tabla de usuarios está vacía. Si ya
hay datos, cambia las contraseñas desde **Usuarios** o crea nuevas cuentas.

## Uso

1. Entra con un perfil de edición.
2. Pulsa **Nueva receta**.
3. Elige **Partir de un texto** para guardar un borrador tal cual, o **Receta completa**
   para rellenar todos los campos.
4. Revisa los borradores en **Pendientes**. Completa solo lo que aparezca en el texto
   original y publica cuando haya título, al menos un ingrediente y al menos un paso.
5. Busca por contenido en la portada, filtra por ingredientes, tiempo o calorías, guarda
   favoritos o usa **Sorpréndeme**.

El perfil `viewer` puede consultar recetas publicadas, marcar favoritos y crear sus
propias claves API, pero no puede ver borradores ni modificar recetas.

## API para agentes

Base: `http://localhost:8080/api`. Documentación interactiva:
<http://localhost:8080/api/docs>. Guía en texto:
<http://localhost:8080/api/agent-guide>.

En un despliegue público sustituye `http://localhost:8080` por tu dominio, por ejemplo
`https://recetas.example.com/api`.

Autenticación con sesión web:

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"chef","password":"chef1234"}' | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')

curl -s http://localhost:8080/api/recipes -H "Authorization: Bearer $TOKEN"
```

O con una clave API creada en **Agentes y API**:

```bash
curl -s http://localhost:8080/api/recipes -H "X-API-Key: TU_CLAVE"
```

Las claves heredan el perfil de su propietario: una clave de `viewer` solo lee recetas
publicadas; una de `editor` puede escribir. Se muestran completas una única vez al
crearlas y se pueden revocar en cualquier momento.

### Flujo de revisión de un borrador

```bash
API=http://localhost:8080/api
TOKEN=TU_TOKEN

# 1. Listar borradores
curl -s "$API/recipes?status=borrador" -H "Authorization: Bearer $TOKEN"

# 2. Leer el texto original (raw_text) y el resto de campos
curl -s "$API/recipes/ID" -H "Authorization: Bearer $TOKEN"

# 3. Estructurar solo con datos presentes en el texto original
curl -s -X PUT "$API/recipes/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Sopa de tomate",
    "servings": 2,
    "ingredients": [
      {"name": "Tomate", "quantity": "500", "unit": "g"},
      {"name": "Cebolla", "quantity": "1", "unit": ""}
    ],
    "steps": [
      {"text": "Sofríe la cebolla, añade el tomate y cuece 15 minutos.", "important": false}
    ]
  }'

# 4. Publicar cuando esté completa
curl -s -X POST "$API/recipes/ID/publish" -H "Authorization: Bearer $TOKEN"
```

Regla de oro: **no inventar** ingredientes, cantidades, pasos, tiempos ni valores
nutricionales. Si un dato no está en el texto, se deja vacío.

### Endpoints principales

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/auth/login` | Obtener un token de sesión. |
| `GET` | `/auth/me` | Usuario de la sesión actual. |
| `POST` | `/auth/logout` | Cerrar la sesión actual. |
| `GET/POST` | `/auth/keys` | Listar o crear claves API propias. |
| `DELETE` | `/auth/keys/{id}` | Revocar una clave API propia. |
| `GET` | `/recipes` | Buscar y listar recetas con filtros. |
| `GET` | `/recipes/random` | Receta aleatoria publicada. |
| `GET` | `/recipes/{id}` | Detalle de una receta. |
| `POST` | `/recipes` | Crear borrador o receta completa. |
| `PUT` | `/recipes/{id}` | Editar una receta. |
| `POST` | `/recipes/{id}/publish` | Publicar un borrador. |
| `DELETE` | `/recipes/{id}` | Eliminar una receta. |
| `POST/DELETE` | `/recipes/{id}/photo` | Subir o quitar la foto. |
| `POST/DELETE` | `/recipes/{id}/favorite` | Añadir o quitar de favoritos. |
| `GET` | `/ingredients` | Ingredientes populares. |
| `GET` | `/facets` | Cocinas y etiquetas disponibles. |
| `GET` | `/stats` | Resumen del recetario. |
| `GET/POST` | `/users` | Listar o crear usuarios (editor). |
| `PATCH/DELETE` | `/users/{id}` | Editar o eliminar usuarios (editor). |
| `GET` | `/health` | Comprobación de servicio. |

Parámetros de `GET /recipes`: `q`, `status` (`borrador`, `publicada`, `all`),
`ingredients` (repetible o separado por comas), `tags`, `cuisine`, `max_minutes`,
`max_calories`, `favorites`, `sort` (`recientes`, `rapidas`, `ligeras`, `titulo`,
`aleatoria`), `limit` y `offset`. El perfil `viewer` solo puede consultar recetas
publicadas.

## Desarrollo local

Backend:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

RECETARIA_DATA_DIR=./data RECETARIA_SEED_DEMO=true \
  uvicorn app.main:app --reload --app-dir backend
```

API y Swagger en <http://localhost:8000/api/docs>.

Frontend, en otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Vite sirve en <http://localhost:5173> y redirige `/api` y `/media` al backend en el
puerto 8000.

### Pruebas

```bash
source .venv/bin/activate
cd backend
python -m pytest tests -q
```

Las pruebas usan una base de datos temporal y no tocan los datos reales.

### Compilación del frontend

```bash
cd frontend
npm run build
```

## Datos y copias de seguridad

Dentro del contenedor, el backend guarda todo en `/data`:

```text
/data/
├── recetaria.db     # SQLite
└── media/           # fotos de las recetas
```

El volumen Docker `recetaria_data` está montado en esa ruta. Para una copia de
seguridad basta con archivar el volumen o copiar ambos elementos:

```bash
docker run --rm -v recetaria_recetaria_data:/data -v "$PWD":/backup alpine \
  tar czf /backup/recetaria-backup.tar.gz -C /data .
```

Para restaurar, descomprime el archivo dentro del volumen con la aplicación parada.

## Estructura del proyecto

```text
.
├── LICENSE                  # Licencia MIT
├── docker-compose.yml       # Backend + frontend nginx
├── .env.example             # Variables de entorno
├── README.md
├── backend/
│   ├── app/
│   │   ├── main.py          # App FastAPI, CORS, media y guía de agentes
│   │   ├── config.py        # Variables RECETARIA_*
│   │   ├── models.py        # SQLAlchemy: usuarios, recetas, favoritos, tokens
│   │   ├── schemas.py       # Contratos Pydantic y validaciones
│   │   ├── security.py      # PBKDF2-SHA256 y tokens opacos
│   │   ├── ratelimit.py     # Límite de intentos de inicio de sesión
│   │   ├── search.py        # Normalización y búsqueda sin acentos
│   │   ├── seed.py          # Usuarios y recetas de ejemplo
│   │   └── routers/         # auth, recipes, meta, users
│   ├── tests/test_api.py
│   ├── requirements.txt
│   └── Dockerfile
└── frontend/
    ├── src/
    │   ├── pages/           # Portada, detalle, formularios, pendientes, API...
    │   ├── components/      # Layout, tarjetas, modales, avisos
    │   ├── api.ts           # Cliente REST
    │   ├── auth.tsx         # Sesión y roles
    │   └── styles.css       # Diseño responsive e impresión
    ├── nginx.conf
    ├── Dockerfile
    └── package.json
```

## Seguridad y alcance

RecetarIA está pensado para un grupo pequeño de 2 a 5 personas. No incluye registro
público, recuperación de contraseñas por correo ni un servidor TLS propio: el HTTPS se
termina en el proxy. El inicio de sesión tiene límite de intentos y las respuestas
incluyen cabeceras de seguridad, pero sigue siendo recomendable mantener el puerto 8080
escuchando solo en `127.0.0.1` y no exponerlo directamente.

Las contraseñas nuevas deben tener al menos 8 caracteres y se guardan con PBKDF2-SHA256
(600 000 iteraciones) y sal aleatoria; los hashes antiguos se actualizan al iniciar
sesión. Los tokens son opacos y se almacenan hasheados. Las sesiones web caducan a los 30
días por defecto; las claves API no caducan y deben revocarse cuando dejen de usarse.

Si publicas el recetario en internet, revisa la lista de comprobación anterior y mantén
copias de seguridad periódicas del volumen.

## Licencia

Distribuido bajo la licencia MIT. Consulta [LICENSE](LICENSE).

Copyright (c) 2026 Gonzalo Méndez.
