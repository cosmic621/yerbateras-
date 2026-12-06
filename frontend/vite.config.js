import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

// El ícono de la pestaña del navegador es el MISMO logo del menú: public/logo.svg o, si no hay, public/logo.png
// (el mismo orden que usa el menú). Se decide al compilar. Si no hay ningún logo, queda el ícono por defecto de index.html.
const iconoDelLogo = () => ({
  name: 'icono-del-logo',
  transformIndexHtml(html) {
    const carpeta = fileURLToPath(new URL('./public/', import.meta.url))
    const logo = ['logo.svg', 'logo.png'].find((f) => fs.existsSync(carpeta + f))
    if (!logo) return html
    // ?v=... cambia solo si cambias el archivo, para que el navegador no se quede con un ícono viejo
    const v = createHash('md5').update(fs.readFileSync(carpeta + logo)).digest('hex').slice(0, 8)
    const tipo = logo.endsWith('.svg') ? 'image/svg+xml' : 'image/png'
    const bloque = [
      `<link rel="icon" type="${tipo}" href="/${logo}?v=${v}" />`,
      // iPhone no acepta SVG como ícono de pantalla de inicio: con SVG se mantiene el PNG por defecto
      logo.endsWith('.png') ? `<link rel="apple-touch-icon" href="/${logo}?v=${v}" />` : '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    ].join('\n    ')
    return html.replace(/<!-- ICONO -->[\s\S]*?<!-- \/ICONO -->/, bloque)
  },
})

export default defineConfig({
  plugins: [react(), iconoDelLogo()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // las imágenes subidas las sirve el backend
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      }
    }
  }
})