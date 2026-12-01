import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'HelpDesk Cloud', description: 'Portail de support informatique' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
