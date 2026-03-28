#!/usr/bin/env bash
# Build frontend and start backend (production mode, single service)
set -e

echo ">>> Building frontend..."
cd frontend
npm install
npm run build
cd ..

echo ">>> Starting backend on http://localhost:8000"
cd backend
pip install -r requirements.txt -q
uvicorn main:app --host 0.0.0.0 --port 8000
