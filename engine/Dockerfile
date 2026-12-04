# PocketFolio engine (plan §14). linux/amd64, as Cloudflare Containers run it.
# Base images pinned by digest (security audit hardening #4): a moved tag can't change what the deploy builds.
# To update: docker buildx imagetools inspect python:3.12-slim (and the uv image), then paste the new Digest.
FROM --platform=linux/amd64 python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS build
COPY --from=ghcr.io/astral-sh/uv:0.11@sha256:77280f2f771df71f90786c314fe1bbc1e023feac652969bbf139c280babf2eb7 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/opt/venv
WORKDIR /src
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

FROM --platform=linux/amd64 python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin engine
COPY --from=build /opt/venv /opt/venv
WORKDIR /app
COPY engine ./engine
COPY entrypoint.sh ./
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080
USER engine
EXPOSE 8080
# Run with a read-only root filesystem and tmpfs /tmp (docker run --read-only --tmpfs /tmp). The engine writes nothing.
ENTRYPOINT ["/app/entrypoint.sh"]
