import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// O resultado é um único dist/index.html, que abre direto do disco, sem servidor.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
});
