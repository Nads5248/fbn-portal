import '@fontsource/archivo/400.css';
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo/900.css';
import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'FBN Portal', description: 'Content management for framebynadeem clients' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
