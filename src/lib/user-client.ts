export async function userRequest(url: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new Error('El navegador no pudo conectar con Mood. Revisá la conexión y si alguna extensión bloqueó la solicitud.');
  }
  return response;
}

export function userResponseError(response: Response): Error {
  if (response.status === 429) return new Error('Hubo demasiados intentos. Esperá un minuto y volvé a intentar.');
  if (response.status === 401) return new Error('No se pudo conservar tu sesión. Comprobá que este sitio pueda guardar cookies y volvé a intentar.');
  if (response.status === 403) return new Error('La solicitud fue rechazada. Abrí https://mood.diegodella.ar directamente y volvé a intentar.');
  return new Error(`No pudimos abrir tu diario (error ${response.status}). Volvé a intentar en un momento.`);
}
