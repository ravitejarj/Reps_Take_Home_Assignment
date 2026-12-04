import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.core.config  # noqa: F401  (loads .env)
from app.api.extras import router as extras_router
from app.api.routes import router

app = FastAPI(title="Reps Knowledge-to-Action Search", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000").split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
app.include_router(router)
app.include_router(extras_router)
