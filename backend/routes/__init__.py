"""
Routes package for API endpoint definitions.
"""

from .routes import router, set_model_server
from .platform_routes import platform_router

__all__ = ["router", "platform_router", "set_model_server"]
