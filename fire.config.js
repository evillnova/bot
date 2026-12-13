module.exports = {
  apps: [
    {
      name: "fire",
      script: "dist/src/index.js",
      kill_timeout: 3000,
      max_restarts: 5,
      max_memory_restart: "1G",
      exp_backoff_restart_delay: 2500,
      node_args: "--enable-source-maps",
      env: { NODE_ENV: "production" },
    },
  ],
};
