import {afterEach,expect,it,vi} from 'vitest';
import {userRequest,userResponseError} from './user-client';
afterEach(()=>vi.unstubAllGlobals());
it('does not turn a blocked request into a new account request',async()=>{
  const fetch=vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));vi.stubGlobal('fetch',fetch);
  await expect(userRequest('/api/users/me')).rejects.toThrow('extensión');
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('sends first-party credentials and bypasses cached unauthorized responses',async()=>{
  const fetch=vi.fn().mockResolvedValue(new Response('{}'));vi.stubGlobal('fetch',fetch);
  await userRequest('/api/users/me');
  expect(fetch).toHaveBeenCalledWith('/api/users/me',expect.objectContaining({credentials:'same-origin',cache:'no-store'}));
});
it('distinguishes cookie failures from request limits and server outages',()=>{
  expect(userResponseError(new Response(null,{status:401})).message).toContain('cookies');
  expect(userResponseError(new Response(null,{status:429})).message).toContain('un minuto');
  expect(userResponseError(new Response(null,{status:503})).message).toContain('503');
});
