# Hosted PR-video renderer on Nanoframes. Build context: the repository root.
FROM node:22.23.4-bookworm-slim

ARG FFMPEG_RELEASE=https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-02-28-12-59
ARG FFMPEG_BUILD=ffmpeg-n8.0.1-66-g27b8d1a017
ARG FFMPEG_SHA256_AMD64=26d2ecd0cefba99f9d1ea92252a3a4f743a58df4c1c3cf9f8bbaaa40b1fca5b0
ARG FFMPEG_SHA256_ARM64=d72cc324cb65dd92a9ffe699cc95ccbacfef4def8d3ad9fe2b5164a6a71b9595

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl unzip xz-utils chromium gh git \
    libgbm1 libnss3 libatk-bridge2.0-0 libdrm2 libxcomposite1 \
    libxdamage1 libxrandr2 libcups2 libasound2 libpangocairo-1.0-0 \
    libxshmfence1 libgtk-3-0 libsndfile1 \
    fonts-liberation fonts-noto-color-emoji fonts-noto-cjk fonts-noto-core \
    fonts-noto-extra fonts-noto-ui-core fonts-freefont-ttf fonts-dejavu-core \
    fontconfig \
    && rm -rf /var/lib/apt/lists/* && apt-get clean && fc-cache -fv

RUN case "$(dpkg --print-architecture)" in \
      amd64) FF_ARCH=linux64; FF_SHA256="$FFMPEG_SHA256_AMD64" ;; \
      arm64) FF_ARCH=linuxarm64; FF_SHA256="$FFMPEG_SHA256_ARM64" ;; \
      *) echo "unsupported architecture $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac \
    && curl -fsSL -o /tmp/ffmpeg.tar.xz "$FFMPEG_RELEASE/$FFMPEG_BUILD-$FF_ARCH-gpl-8.0.tar.xz" \
    && echo "$FF_SHA256  /tmp/ffmpeg.tar.xz" | sha256sum -c - \
    && tar -xJf /tmp/ffmpeg.tar.xz -C /usr/local/bin --strip-components=2 --wildcards '*/bin/ffmpeg' '*/bin/ffprobe' \
    && rm /tmp/ffmpeg.tar.xz

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
RUN uv python install 3.13 && ln -s "$(uv python find 3.13)" /usr/local/bin/python3.13

ENV CHROME_PATH=/usr/bin/chromium \
    CONTAINER=true \
    CLEANTAKE_PROJECTS=/work/films \
    DO_NOT_TRACK=1

WORKDIR /app
COPY plugin/skills/cleantake/package.json plugin/skills/cleantake/package-lock.json plugin/skills/cleantake/
COPY plugin/skills/cleantake/scripts/setup.sh plugin/skills/cleantake/scripts/
RUN cd plugin/skills/cleantake && npm ci --ignore-scripts --no-audit --no-fund
COPY plugin plugin
COPY assets/app-icons assets/app-icons
COPY github-app github-app
RUN bash plugin/skills/cleantake/scripts/setup.sh

ENTRYPOINT ["node"]
