#!/usr/bin/env bash
set -euo pipefail

echo "Stopping and removing container..."
docker rm -f pm-mvp-container

echo "Container stopped."
