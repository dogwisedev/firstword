import type { ReactNode } from 'react';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import './globals.css';

export const metadata = {
  title: { default: 'Firstword', template: '%s | Firstword' },
  description: 'Follow up with every lead by email and text, from HubSpot and Quo.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
