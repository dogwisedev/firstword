import type { ReactNode } from 'react';
import '@fontsource-variable/bricolage-grotesque/wdth.css';   // weight + width axes (the wordmark stretches)
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import './globals.css';

/** The phone's browser bar matches the page, light or dark. */
export const viewport = {
  viewportFit: 'cover' as const,   // lets the phone layout clear the notch and home bar
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F8F6' },
    { media: '(prefers-color-scheme: dark)', color: '#141A20' },
  ],
};

export const metadata = {
  title: { default: 'Firstword', template: '%s | Firstword' },
  description: 'Follow up with every lead by email and text, from HubSpot and Quo.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies a saved Light/Dark choice before the first paint, so there's no flash. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('fw-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
