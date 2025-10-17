import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '')
    // Debug: show resolved port from env
    // This runs in Node at config time
    // eslint-disable-next-line no-console
    console.log(`[vite] mode=${mode} VITE_PORT=${env.VITE_PORT ?? 'undefined'}`)

    // Derive host/port from VITE_MAIN_URL if provided (e.g., http://localhost:4000)
    let host: string | undefined
    let port: number | undefined
    if (env.VITE_OUT_MAIN_URL) {
        try {
            const u = new URL(env.VITE_OUT_MAIN_URL)
            host = u.hostname
            port = u.port ? Number(u.port) : undefined
        } catch {
            // ignore parse error; fallback to VITE_PORT
        }
    }
    if (!port && env.VITE_PORT) port = Number(env.VITE_PORT)

    // Bind host rule: if MAIN_URL host is public/non-local, do not bind to it (will cause EADDRNOTAVAIL)
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === undefined
    const bindHost = env.VITE_HOST || (isLocalHost ? (host || 'localhost') : '0.0.0.0')

    // Dev-only API proxy to avoid CORS during local development
    // It forwards requests hitting the API base path to the API origin from VITE_API_URL
    let devProxy: Record<string, any> | undefined

    // Only enable proxy in development mode and when API URL is available
    if (mode === 'dev' || mode === 'localdev') {
        const isProxyDotDoEnabled = String(env.VITE_PROXY_DOT_DO).toLowerCase() === 'true'
        const apiUrl = isProxyDotDoEnabled ? env.VITE_API_LEGACY_URL : env.VITE_API_URL

        if (apiUrl) {
            try {
                const parsedUrl = new URL(apiUrl)
                const apiOrigin = `${parsedUrl.protocol}//${parsedUrl.host}`

                if (isProxyDotDoEnabled) {
                    // Legacy JSP-style endpoints (.do) proxy configuration
                    devProxy = {
                        '^/.+\\.do($|\\?)': {
                            target: apiOrigin,
                            changeOrigin: true,
                            secure: false,
                            // Add error handling for connection refused
                            onError: (err: any, req: any, res: any) => {
                                console.warn(`[vite] Legacy API proxy error for ${req.url}:`, err.message)
                                // Return a mock response instead of failing
                                res.writeHead(200, { 'Content-Type': 'application/json' })
                                res.end(JSON.stringify({
                                    error: 'Legacy API server not available',
                                    message: 'Mock response for development',
                                    data: []
                                }))
                            },
                        },
                    }
                } else {
                    // Standard API proxy configuration
                    const apiPath = parsedUrl.pathname.endsWith('/')
                        ? parsedUrl.pathname.slice(0, -1)
                        : parsedUrl.pathname || '/'

                    // Use a STRICT proxy mount that matches '/api' or '/api/...', but NOT '/api-test'
                    const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')
                    const strictMount = apiPath === '/'
                        ? '^/$'
                        : `^${escapeRegExp(apiPath || '/api')}(?:/|$)`

                    devProxy = {
                        [strictMount]: {
                            target: apiOrigin,
                            changeOrigin: true,
                            secure: false,
                            // Add error handling for connection refused
                            onError: (err: any, req: any, res: any) => {
                                console.warn(`[vite] API proxy error for ${req.url}:`, err.message)
                                // Return a mock response instead of failing
                                res.writeHead(200, { 'Content-Type': 'application/json' })
                                res.end(JSON.stringify({
                                    error: 'API server not available',
                                    message: 'Mock response for development',
                                    data: []
                                }))
                            },
                        },
                    }
                }
            } catch (error) {
                console.warn(`[vite] Invalid API URL configuration:`, error)
                // ignore parse errors
            }
        }
    }
    return {
        plugins: [react(), tailwindcss()],
        server: {
            host: bindHost,
            port: port || 5173,
            strictPort: true, // don't auto-pick another port; fail if in use
            proxy: devProxy,
        },
        preview: {
            host: bindHost,
            port: port || 5173,
            strictPort: true,
        },
    }
})
