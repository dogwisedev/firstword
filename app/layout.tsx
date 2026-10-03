import type { ReactNode } from 'react';

export const metadata = { title: 'Firstword', description: 'Email and SMS sequences for HubSpot and Quo.' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>{children}</body>
    </html>
  );
}
