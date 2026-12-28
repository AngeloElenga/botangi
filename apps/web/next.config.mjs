/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // Autorise les requêtes venant d'une IP LAN en développement (Next 15.3+)
  allowedDevOrigins: [
    '192.168.*.*',
    '10.*.*.*',
    '172.*.*.*',
    '169.*.*.*',
    // Tunnels Cloudflare : l'adresse change à chaque lancement, on les autorise toutes
    "*.trycloudflare.com",
  ],
}


export default nextConfig
