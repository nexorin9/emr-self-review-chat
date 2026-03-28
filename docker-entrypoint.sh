#!/bin/bash
# =============================================================================
# EMR Self-Review Chat - Docker Entrypoint Script
# =============================================================================

set -e

echo "[Docker] 病历实时自审系统启动中..."

# Function to wait for Redis (if enabled)
wait_for_redis() {
    if [ -n "$REDIS_ENABLED" ] && [ "$REDIS_ENABLED" = "true" ]; then
        echo "[Docker] 等待 Redis 就绪..."
        until redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping &> /dev/null; do
            echo "[Docker] Redis 未就绪，等待 1 秒..."
            sleep 1
        done
        echo "[Docker] Redis 已就绪"
    fi
}

# Function to setup directories
setup_directories() {
    # Ensure data directories exist
    mkdir -p /app/logs /app/data/cache 2>/dev/null || true

    # Set proper permissions
    chmod -R 755 /app/logs /app/data 2>/dev/null || true
}

# Check for required environment variables
check_env() {
    if [ -z "$OPENAI_API_KEY" ]; then
        echo "[Warning] OPENAI_API_KEY 未设置，请通过环境变量或 .env 文件配置"
    fi
}

# Parse command line arguments
parse_args() {
    case "$1" in
        web)
            echo "[Docker] 启动 Web 服务模式..."
            CMD="node dist/web/index.js"
            ;;
        cli)
            echo "[Docker] 启动 CLI 模式..."
            shift
            CMD="node dist/cli/index.js $*"
            ;;
        batch)
            echo "[Docker] 启动批量分析模式..."
            shift
            CMD="node dist/cli/index.js batch $*"
            ;;
        *)
            # Default to web server
            echo "[Docker] 启动 Web 服务模式 (默认)..."
            CMD="node dist/web/index.js"
            ;;
    esac
}

# Main entrypoint
main() {
    setup_directories
    check_env
    wait_for_redis

    # Parse command
    if [ $# -gt 0 ]; then
        parse_args "$@"
    else
        CMD="node dist/web/index.js"
    fi

    echo "[Docker] 执行: $CMD"
    exec $CMD
}

# Run main with all arguments
main "$@"
