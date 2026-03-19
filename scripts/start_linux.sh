#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER_NAME="pm-mvp-container"
IMAGE_NAME="pm-mvp"
DATA_DIR="$ROOT_DIR/backend/data"

if [ ! -f "$ROOT_DIR/.env" ]; then
  echo "Error: .env file not found at $ROOT_DIR/.env"
  echo "Copy .env.example to .env and fill in values."
  exit 1
fi

mkdir -p "$DATA_DIR"

echo "Stopping existing container (if present)..."
docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true

echo "Building Docker image..."
docker build -t "$IMAGE_NAME" -f "$ROOT_DIR/Dockerfile" "$ROOT_DIR"

echo "Starting container..."
docker run --name "$CONTAINER_NAME" -d -p 8000:8000 --env-file "$ROOT_DIR/.env" -v "$DATA_DIR:/app/backend/data" "$IMAGE_NAME" >/dev/null

echo "Server is running at http://localhost:8000"
