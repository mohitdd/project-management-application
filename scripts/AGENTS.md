# Scripts context

This folder contains start/stop scripts for local Docker-based development.

## Windows

- `start_windows.ps1`
- `stop_windows.ps1`

## Linux

- `start_linux.sh`
- `stop_linux.sh`

## macOS

- `start_macos.sh`
- `stop_macos.sh`

## Behavior

- Start scripts build the Docker image and run container `pm-mvp-container` on port `8000`.
- Stop scripts remove the same container.

## Notes

- Scripts assume Docker is installed and running.
- Start scripts pass repo root `.env` into the container.