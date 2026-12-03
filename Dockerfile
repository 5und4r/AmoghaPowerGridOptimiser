# AMOGHA FastAPI + PyTorch Digital Twin Backend (Hugging Face Spaces Docker)
FROM python:3.11-slim

# Non-root user required by Hugging Face Spaces
RUN useradd -m -u 1000 user
WORKDIR /app

# Install Python dependencies + CPU-only PyTorch (keeps image lean)
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt && \
    pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu

# Copy backend source, configs, processed dataset, and pre-trained checkpoints
COPY --chown=user:user configs ./configs
COPY --chown=user:user data ./data
COPY --chown=user:user models ./models
COPY --chown=user:user server ./server
COPY --chown=user:user src ./src

# Ensure writable logs & cache directories for non-root user
RUN mkdir -p /app/logs /app/data/benchmarks_cache && chown -R user:user /app

USER user
ENV HOME=/home/user \
    PATH="/home/user/.local/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PORT=7860

EXPOSE 7860

CMD ["sh", "-c", "uvicorn server.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
