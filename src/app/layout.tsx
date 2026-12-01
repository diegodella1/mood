import type { Metadata, Viewport } from 'next';
import './globals.css';
import './mood.css';
import './pulse.css';
import './fonts.css';
import './circles.css';
import { UserProvider } from '@/providers/UserProvider';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://mood.diegodella.ar'),
  title: { default: 'Mood — Dejá tu pulso. Encontrá tu gente.', template: '%s | Mood' },
  description: 'Dejá tu mood, sumá una pieza a tu semana y descubrí la mezcla de tu círculo. Vos elegís qué compartir.',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: 'Mood', statusBarStyle: 'default' },
  openGraph: { title: 'Mood — Dejá tu pulso. Encontrá tu gente.', description: 'Tu emoción mueve el mapa.', locale: 'es_AR', type: 'website' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#faf9f4', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body className="mood-body"><UserProvider>{children}</UserProvider></body></html>;
}
