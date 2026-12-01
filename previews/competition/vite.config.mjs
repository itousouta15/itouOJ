import { cloudflare } from "@cloudflare/vite-plugin";

const config = { plugins: [cloudflare()] };

export default config;
