"""
API de SBRPGenetic: expone el núcleo (algoritmo, resultados, análisis) a la interfaz web.

Desarrollo (desde la raíz del proyecto):
    python -m uvicorn api.main:app --reload --port 8000
En producción sirve también la interfaz compilada (web/dist) en el mismo puerto.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import FileResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

from api import settings  # noqa: E402
from api.routers import catalog, jobs, lab, launches, meta, overview  # noqa: E402
from api.services.jobs import JobManager  # noqa: E402


def create_app() -> FastAPI:
    app = FastAPI(title="SBRPGenetic API", version="1.0")
    # Servidor de desarrollo de Vite
    app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
                       allow_methods=["*"], allow_headers=["*"])
    # Gestor de trabajos (uno por aplicación; guarda sus registros en results/.jobs)
    app.state.jobs = JobManager()
    for router in (meta.router, overview.router, catalog.router, jobs.router, launches.router, lab.router):
        app.include_router(router, prefix="/api")

    if settings.WEB_DIST.exists():
        app.mount("/assets", StaticFiles(directory=settings.WEB_DIST / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            # Las rutas de la interfaz (/instancias/inst54, …) devuelven index.html; el enrutado lo hace React
            if path == "api" or path.startswith("api/"):
                raise HTTPException(404, f"No existe /{path}.")
            file = settings.WEB_DIST / path
            return FileResponse(file if path and file.is_file() else settings.WEB_DIST / "index.html")

    return app


app = create_app()
