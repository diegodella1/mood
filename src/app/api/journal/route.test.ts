import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ user: '11111111-1111-4111-8111-111111111111' as string | null, from: vi.fn(), limit: vi.fn() }));
vi.mock('@/lib/session', () => ({ requireUser: () => mocks.user ? { ok: true, userId: mocks.user } : { ok: false, response: new Response(null, { status: 401 }) } }));
vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock('@/lib/journal-server', () => ({ limitJournal: mocks.limit, journalError: () => new Response(null, { status: 503 }) }));
import { POST, PATCH, DELETE, GET } from './route';

function query(result: unknown) {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ['insert', 'update', 'delete', 'select', 'eq', 'order', 'limit', 'lt']) chain[method] = vi.fn(() => chain);
  chain.single = vi.fn(async () => result); chain.maybeSingle = vi.fn(async () => result);
  mocks.from.mockReturnValue(chain); return chain;
}
const request = (method: string, body: unknown) => new NextRequest('http://localhost/api/journal', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('journal authorization and persistence', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.user = '11111111-1111-4111-8111-111111111111'; mocks.limit.mockResolvedValue(null); });
  it('requires a session on every operation', async () => {
    mocks.user = null;
    for (const handler of [GET, POST, PATCH, DELETE]) expect((await handler(new NextRequest('http://localhost/api/journal'))).status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('saves mood and note atomically with server identity and no share token', async () => {
    const id = '22222222-2222-4222-8222-222222222222';
    const chain = query({ data: { id, note: 'Privado', mood: 'calm' }, error: null });
    expect((await POST(request('POST', { id, mood: 'calm', note: 'Privado' }))).status).toBe(201);
    expect(chain.insert).toHaveBeenCalledWith({ id, mood: 'calm', note: 'Privado', user_id: mocks.user });
    expect(mocks.from).toHaveBeenCalledTimes(1);
    expect(mocks.from).toHaveBeenCalledWith('journal_entries');
  });
  it('does not allow sharing or deleting another account entry', async () => {
    const id = '22222222-2222-4222-8222-222222222222';
    const chain = query({ data: null, error: null });
    expect((await PATCH(request('PATCH', { id, shared: true }))).status).toBe(404);
    expect(chain.eq).toHaveBeenCalledWith('user_id', mocks.user);
    expect((await DELETE(new NextRequest(`http://localhost/api/journal?id=${id}`, { method: 'DELETE' }))).status).toBe(404);
    expect(chain.eq).toHaveBeenCalledWith('user_id', mocks.user);
  });
  it('retries a saved id without overwriting content', async () => {
    const id = '22222222-2222-4222-8222-222222222222';
    const chain = query({ data: null, error: { code: '23505' } });
    chain.maybeSingle.mockResolvedValue({ data: { id, mood: 'calm', note: 'Original' }, error: null });
    const response = await POST(request('POST', { id, mood: 'happy', note: 'Retry' }));
    expect(response.status).toBe(200);
    expect((await response.json()).entry.note).toBe('Original');
    expect(chain.update).not.toHaveBeenCalled();
  });
  it('surfaces storage failure instead of showing success', async () => {
    query({ error: { code: 'database-unavailable' }, data: null });
    expect((await POST(request('POST', { id: '22222222-2222-4222-8222-222222222222', mood: 'calm', note: '' }))).status).toBe(503);
  });
});
