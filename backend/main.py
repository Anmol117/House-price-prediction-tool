"""
FastAPI application entry point for the Indian House Price Prediction API.

This module initializes the FastAPI application, configures middleware
(CORS, 1MB size limit), sets up global error handlers returning standardized JSON errors,
and mounts prediction, options, model-info, and health routes.
"""

import os
import sys
import logging
from dotenv import load_dotenv
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from contextlib import asynccontextmanager

from db import init_db
from models import ModelServer
from routes import router, platform_router, set_model_server

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load environment variables from .env file
load_dotenv()

# Validate PORT environment variable
def validate_port(port_str: str) -> int:
    """Validate and return the PORT environment variable."""
    try:
        port = int(port_str)
        if port < 1024 or port > 65535:
            print("Invalid PORT value: must be between 1024 and 65535", file=sys.stderr)
            sys.exit(1)
        return port
    except ValueError:
        print("Invalid PORT value: must be a valid integer", file=sys.stderr)
        sys.exit(1)

# Get configuration from environment variables
MODEL_PATH = os.getenv("MODEL_PATH", "models/model.joblib")
PORT = validate_port(os.getenv("PORT", "8000"))
CORS_ALLOWED_ORIGINS = os.getenv(
    "CORS_ALLOWED_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
)

# Resolve relative MODEL_PATH relative to backend directory
if MODEL_PATH and not os.path.isabs(MODEL_PATH):
    MODEL_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), MODEL_PATH))

# Initialize Model Server
model_server = ModelServer()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite DB and load ML model on application startup."""
    init_db()
    if os.path.exists(MODEL_PATH):
        model_server.load_model(MODEL_PATH)
    else:
        logger.warning(f"Model file not found at {MODEL_PATH}. Prediction endpoints will be unavailable.")
    set_model_server(model_server)
    yield

# Initialize FastAPI application
app = FastAPI(
    title="HomeValuate AI - Indian House Price Prediction API",
    description="REST API for predicting Indian residential property prices using trained machine learning models",
    version="2.0.0",
    lifespan=lifespan
)

# 1. Configure CORS Middleware (allows local origins + deployed *.vercel.app domains)
origins = [origin.strip() for origin in CORS_ALLOWED_ORIGINS.split(",") if origin.strip()]
cors_origin_regex = os.getenv("CORS_ORIGIN_REGEX", r"^https://[a-zA-Z0-9-]+\.vercel\.app$")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins else ["*"],
    allow_origin_regex=cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 2. Request Size Limit Middleware (1 MB JSON / 6 MB multipart image uploads)
MAX_CONTENT_LENGTH = 1024 * 1024  # 1 MB
MAX_MULTIPART_LENGTH = 6 * 1024 * 1024  # 6 MB

@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    """Ensure request body does not exceed allowed limits."""
    content_length = request.headers.get("content-length")
    content_type = request.headers.get("content-type", "")
    limit = MAX_MULTIPART_LENGTH if "multipart/form-data" in content_type else MAX_CONTENT_LENGTH
    if content_length and int(content_length) > limit:
        logger.warning(f"Request payload too large: {content_length} bytes from {request.client.host if request.client else 'unknown'}")
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={"error": f"Request body exceeds maximum allowed size of {limit // (1024 * 1024)} MB"}
        )
    return await call_next(request)

# 3. Global Exception Handlers
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Format validation errors as clean error strings."""
    error_messages = []
    for err in exc.errors():
        field = ".".join(str(loc) for loc in err.get("loc", []) if loc != "body")
        msg = err.get("msg", "Invalid value")
        error_messages.append(f"{field}: {msg}" if field else msg)

    combined_error = "; ".join(error_messages)
    logger.warning(f"Validation error: {combined_error} on {request.url.path}")
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"error": f"Validation error: {combined_error}"}
    )

@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Standardize HTTP exceptions to {'error': detail}."""
    logger.error(f"HTTP {exc.status_code} on {request.url.path}: {exc.detail}")
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": str(exc.detail)}
    )

@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """Catch-all unhandled exceptions to prevent stack trace leaks."""
    logger.error(f"Unhandled exception on {request.url.path}: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"error": "Internal server error"}
    )

# Ensure static uploads directory exists and serve uploaded property images
STATIC_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "static"))
os.makedirs(os.path.join(STATIC_DIR, "uploads"), exist_ok=True)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Mount API routes
app.include_router(router)
app.include_router(platform_router)

@app.get("/")
async def root():
    """Root endpoint returning API status and information."""
    return {
        "name": "HomeValuate AI - Indian House Price Prediction API",
        "version": "2.0.0",
        "status": "running"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=PORT)
