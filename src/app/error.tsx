'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="shared-page"><h1>No pudimos abrir<br />este momento.</h1><p>Hubo un problema de conexión. Intentá de nuevo en unos segundos.</p><button className="primary-button" onClick={reset}>Volver a intentar</button></main>;
}
