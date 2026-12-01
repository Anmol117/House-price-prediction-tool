"""
Single-command startup launcher for HomeValuate AI (Full-Stack App).
Automatically initializes & seeds the SQLite database if empty,
then launches both the FastAPI backend (:8000) and Vite frontend (:3000).

Usage:
    python run.py
"""

import os
import sys
import time
import signal
import subprocess

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")


def ensure_seeded():
    """Initialize SQLite DB and insert demo users/properties if empty."""
    seed_script = os.path.join(BACKEND_DIR, "seed.py")
    if os.path.exists(seed_script):
        print("[1/3] Checking SQLite database & demo seed data...")
        subprocess.run([sys.executable, seed_script], cwd=BACKEND_DIR, check=False)


def main():
    ensure_seeded()

    print("[2/3] Starting FastAPI Backend on http://127.0.0.1:8000 ...")
    backend_proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "main:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
        ],
        cwd=BACKEND_DIR,
    )

    print("[3/3] Starting React + Vite Frontend on http://127.0.0.1:3000 ...")
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    frontend_proc = subprocess.Popen(
        [npm_cmd, "run", "dev", "--", "--host", "127.0.0.1", "--port", "3000"],
        cwd=FRONTEND_DIR,
    )

    print("\n" + "=" * 62)
    print("  HomeValuate AI Platform is Running!")
    print("  Frontend App:  http://localhost:3000")
    print("  Backend Docs:  http://localhost:8000/docs")
    print("  Demo Buyer:    buyer@demo.com  / Buyer@123")
    print("  Demo Seller:   seller@demo.com / Seller@123")
    print("  Demo Admin:    admin@demo.com  / Admin@123")
    print("  Press Ctrl+C to stop both servers.")
    print("=" * 62 + "\n")

    def shutdown(*_args):
        print("\nShutting down servers...")
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, shutdown)

    try:
        while True:
            if backend_proc.poll() is not None:
                print("Backend process exited unexpectedly.")
                break
            if frontend_proc.poll() is not None:
                print("Frontend process exited unexpectedly.")
                break
            time.sleep(1)
    finally:
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()


if __name__ == "__main__":
    main()
