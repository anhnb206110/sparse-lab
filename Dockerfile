# Image chạy Sparse Lab; Render truyền cổng qua biến PORT (mặc định 7860 khi chạy ở máy).
FROM python:3.12-slim

# Chạy bằng user thường (uid 1000), không dùng root.
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    NUMBA_CACHE_DIR=/home/user/.cache/numba
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt

COPY --chown=user sparse_lab ./sparse_lab

ENV PORT=7860
EXPOSE 7860
CMD ["sh", "-c", "exec uvicorn sparse_lab.server:app --host 0.0.0.0 --port ${PORT}"]
