import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react({
      // Disable all HMR and Fast Refresh features
      jsxRuntime: 'automatic',
      babel: {
        plugins: [
          // Remove react-refresh babel plugin
        ]
      }
    })
  ],
  optimizeDeps: {
    exclude: ['pdfjs-dist']
  },
  assetsInclude: ['**/*.mjs'],
  server: {
    hmr: false, // Disable HMR completely
    watch: {
      usePolling: true // Use polling for file changes
    }
  }
})
