# Backend Dockerfile for House Price Prediction API
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY . .

# Train model only if serialized pipeline is missing
RUN if [ ! -f models/model.joblib ]; then python train_model.py; fi

ENV PORT=8000
ENV MODEL_PATH=models/model.joblib
ENV CORS_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:8000

EXPOSE 8000

CMD ["sh", "-c", "python seed.py && uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
