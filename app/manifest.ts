// Lets phones save Firstword to the home screen with the right name, icon and colours.
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Firstword', short_name: 'Firstword',
    description: 'Reply to every lead first, and follow up until they answer.',
    start_url: '/app', display: 'standalone', background_color: '#F7F8F6', theme_color: '#1F7A5C',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
