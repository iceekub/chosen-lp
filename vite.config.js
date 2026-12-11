import { spawn } from "node:child_process";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const HOLIDAY_PORT = 5275;
const HOLIDAY_ORIGIN = `http://127.0.0.1:${HOLIDAY_PORT}`;

function holidayCardDevPlugin() {
  let child = null;
  let readyPromise = null;

  const ensureChild = () => {
    if (readyPromise) return readyPromise;
    const holidayDir = resolve(__dirname, "holiday-card");
    const viteBin = resolve(holidayDir, "node_modules/.bin/vite");
    child = spawn(
      viteBin,
      ["--port", String(HOLIDAY_PORT), "--strictPort", "--host", "127.0.0.1"],
      {
        cwd: holidayDir,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stderr?.on("data", (chunk) => {
      const text = String(chunk);
      if (text.trim()) process.stderr.write(`[holiday-card] ${text}`);
    });
    const stopChild = () => {
      if (child && !child.killed) {
        child.kill("SIGTERM");
        child = null;
      }
    };
    process.once("exit", stopChild);

    readyPromise = (async () => {
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        try {
          const res = await fetch(`${HOLIDAY_ORIGIN}/christmas/`);
          if (res.ok) return;
        } catch {
          // retry until holiday-card Vite is listening
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error(`Timed out waiting for holiday-card Vite on ${HOLIDAY_ORIGIN}`);
    })();
    return readyPromise;
  };

  return {
    name: "holiday-card-christmas-dev",
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url && /^\/christmas(?:\?|$)/.test(req.url)) {
          req.url = req.url.replace(/^\/christmas/, "/christmas.html");
        }
        return next();
      });
    },
    configureServer(server) {
      void ensureChild().catch((err) => {
        console.error(err);
      });
      server.httpServer?.once("close", () => {
        if (child && !child.killed) {
          child.kill("SIGTERM");
          child = null;
        }
      });
      server.middlewares.use(async (req, _res, next) => {
        if (req.url && /^\/christmas(?:\?|$)/.test(req.url)) {
          req.url = req.url.replace(/^\/christmas/, "/christmas/");
        }
        if (req.url && req.url.startsWith("/christmas")) {
          try {
            await ensureChild();
          } catch (err) {
            return next(err);
          }
        }
        return next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), holidayCardDevPlugin()],
  base: "/",
  preview: {
    proxy: {},
  },
  server: {
    port: 5274,
    proxy: {
      "/api": {
        target: "http://localhost:5261",
        changeOrigin: true,
        secure: false,
      },
      "/christmas": {
        target: HOLIDAY_ORIGIN,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
