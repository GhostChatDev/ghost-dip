# Ghost Dip hosted desk. Paper by default. Real orders need TRADING_MODE=live, the wallet secrets, and the owner signed in with their wallet.
# Node 22, no npm packages (the worker uses only Node's built-in modules).
FROM node:22-slim
WORKDIR /app
COPY . .
ENV GHOST_HOSTED=on \
    GHOST_DATA_DIR=/data \
    NODE_ENV=production
# /data must be a persistent disk, or paper state and closes are lost on every restart.
CMD ["node", "runner.mjs", "--desk"]
