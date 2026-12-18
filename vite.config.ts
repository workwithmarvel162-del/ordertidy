import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function localApiDevPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'ordertidy-local-api',
    configureServer(server) {
      // Expose server-only env vars from .env / .env.local without VITE_ prefix
      for (const [key, val] of Object.entries(env)) {
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }

      server.middlewares.use('/api/extract', async (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
          }
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: {
                code: 'METHOD_NOT_ALLOWED',
                message: 'Use POST /api/extract.',
                retryable: false,
              },
            })
          );
          return;
        }

        try {
          const [handlerMod, httpMod] = await Promise.all([
            server.ssrLoadModule('/src/server/extractHandler.ts'),
            server.ssrLoadModule('/src/server/httpRequest.ts'),
          ]);

          let parsedBody: unknown = null;
          try {
            parsedBody = await httpMod.readJsonBodyWithLimit(req);
          } catch (err) {
            if (err instanceof httpMod.PayloadTooLargeError) {
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: {
                    code: 'PAYLOAD_TOO_LARGE',
                    message: 'Request body is too large. Please paste a shorter order message.',
                    retryable: false,
                  },
                })
              );
              return;
            }
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: {
                  code: 'INVALID_JSON',
                  message: 'Request body must be valid JSON.',
                  retryable: false,
                },
              })
            );
            return;
          }

          const clientIp = httpMod.getTrustedClientIp(req);
          const result = await handlerMod.handleExtractRequest(parsedBody, { clientIp });

          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          if (result.headers) {
            for (const [hKey, hVal] of Object.entries(result.headers)) {
              res.setHeader(hKey, String(hVal));
            }
          }
          res.end(JSON.stringify(result.body));
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), localApiDevPlugin(env)],
    test: {
      environment: 'node',
      include: ['src/__tests__/**/*.test.ts'],
    },
  };
});
