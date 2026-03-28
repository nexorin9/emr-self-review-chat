# =============================================================================
# EMR Self-Review Chat - Docker Multi-Stage Build
# Node.js 20 + TypeScript
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Dependencies
# -----------------------------------------------------------------------------
FROM node:20-slim AS deps

WORKDIR /app

# Install dependencies only when needed
COPY package*.json ./

RUN npm ci --only=production && npm cache clean --force

# -----------------------------------------------------------------------------
# Stage 2: Build
# -----------------------------------------------------------------------------
FROM node:20-slim AS builder

WORKDIR /app

# Install all dependencies
COPY package*.json ./
RUN npm ci

# Copy source code
COPY tsconfig.json ./
COPY src/ ./src/

# Build TypeScript
RUN npm run build

# -----------------------------------------------------------------------------
# Stage 3: Production
# -----------------------------------------------------------------------------
FROM node:20-slim AS production

# Add labels
LABEL maintainer="EMR Self-Review Team"
LABEL description="病历实时自审对话系统 - EMR Real-time Self-Review Chat"

# Set environment variables
ENV NODE_ENV=production \
    PORT=3000 \
    # Default memory settings
    NODE_OPTIONS="--max-old-space-size=512"

# Create app directory
WORKDIR /app

# Create non-root user for security
RUN groupadd --gid 1000 appgroup && \
    useradd --uid 1000 --gid appgroup --shell /bin/bash --create-home appuser

# Create necessary directories with proper permissions
RUN mkdir -p /app/logs /app/data/cache /app/public /app/templates && \
    chown -R appuser:appgroup /app

# Copy built artifacts from builder
COPY --from=builder --chown=appuser:appgroup /app/dist ./dist
COPY --from=builder --chown=appuser:appgroup /app/templates ./templates
COPY --from=builder --chown=appuser:appgroup /app/public ./public

# Copy production node_modules
COPY --from=deps --chown=appuser:appgroup /app/node_modules ./node_modules

# Copy entrypoint script
COPY --chown=appuser:appgroup docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# Default command - start web server
ENTRYPOINT ["docker-entrypoint.sh"]

# Run web server by default, can be overridden via CLI mode
CMD ["node", "dist/web/index.js"]
