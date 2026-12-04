# Build context is the repository root (the API needs data/, scripts/ and backend/).
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY scripts scripts
COPY data data
COPY evals evals
WORKDIR /app/backend
EXPOSE 8000
# bootstrap fills Postgres and Qdrant on first start, then uvicorn serves the API.
CMD ["sh", "-c", "python ../scripts/bootstrap.py && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
