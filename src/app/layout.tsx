import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'FBN Portal', description: 'Content management for framebynadeem clients' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
