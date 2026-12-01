import Link from 'next/link';
export default function Missing() { return <main className="shared-page"><h1>Este momento<br />ya es privado.</h1><p>El enlace no existe o su autor dejó de compartirlo.</p><Link className="primary-button" href="/">Ir a Mood ↗</Link></main>; }
