'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { NavIcon } from '@/components/checkin/NavIcon';

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return <div className="mood-shell">
    <a className="skip-link" href="#main">Ir al contenido</a>
    <header className="mood-header">
      <Link href="/" className="mood-logo" aria-label="Mood, inicio"><span className="logo-flower" aria-hidden="true">✳</span> mood<span className="logo-dot">.</span></Link>
      <nav aria-label="Navegación principal">
        {[['/', 'Hoy', 'today'], ['/pulse', 'Pulso', 'pulse'], ['/city', 'Ciudad', 'city'], ['/circles', 'Círculos', 'circles'], ['/settings', 'Ajustes', 'settings']].map(([href, label, icon]) =>
          <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}><NavIcon name={icon}/><span>{label}</span></Link>)}
      </nav>
      <Link href="/pulse" className="header-note">Tu próxima chispa ✦</Link>
    </header>
    <main id="main">{children}</main>
    <footer className="mood-footer"><span>Un check-in. Mil formas de conectar.</span><Link href="/journal">Mis notas privadas</Link><Link href="/privacy">Tu privacidad</Link></footer>
  </div>;
}
