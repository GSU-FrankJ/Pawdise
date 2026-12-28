import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { createApi } from './server/api.ts'
import { openPet, petsHome } from './server/pets.ts'

/** Gives `npm run dev` the same private API the real server has. */
const petApi = (): Plugin => ({
  name: 'pawdise-api',
  async configureServer(server) {
    const pet = await openPet(petsHome(), process.env.PAWDISE_PET)
    const api = createApi({ pet, album: process.env.PAWDISE_ALBUM })
    server.middlewares.use((request, response, next) => {
      api(request, response).then((done) => !done && next(), next)
    })
  },
})

export default defineConfig({
  plugins: [react(), petApi()],
  build: { outDir: 'dist/web', emptyOutDir: true, target: 'es2023' },
  worker: { format: 'es' },
  // Its own loader finds the .wasm next to it, which pre-bundling would break.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  server: { port: 4171, host: '127.0.0.1' },
})
