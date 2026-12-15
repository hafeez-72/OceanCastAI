from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.routes import router

app = FastAPI(
    title=settings.app_name,
    description="OceanCast AI marine forecasting and intelligence platform",
    version=settings.version,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        *settings.frontend_origins,
        "https://ocean-cast-ai-swart.vercel.app",
    ],
    allow_origin_regex=r"^https://ocean-cast-[a-z0-9-]+-hafeez-72\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix=settings.api_prefix)


@app.get("/")
def root():
    return {
        "app": settings.app_name,
        "status": "running",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "backend": "operational",
    }
