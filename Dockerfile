FROM node:22-slim

# Install FFmpeg for RTSP ingestion, snapshots, and live MJPEG streaming
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install production runtime dependencies (includes tsx)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy backend server and shared modules
COPY tsconfig.json server.ts ./
COPY src ./src

# Persistent storage directory (mount as volume in production)
RUN mkdir -p /app/data/snapshots

ENV NODE_ENV=production
ENV BACKEND_ONLY=true
ENV PORT=3000
ENV DATA_DIR=/app/data
ENV FFMPEG_PATH=ffmpeg

EXPOSE 3000
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
