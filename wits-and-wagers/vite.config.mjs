import { defineConfig } from 'vite';
import { partyEmbed } from '../shared/party/vite-plugin.mjs';

export default defineConfig({
  plugins: [partyEmbed()],
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
  build: { target: 'es2022' },
});
