export function NavIcon({name}:{name:string}) {
  const paths:Record<string,string>={
    circles:'M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0M20 16a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
    today:'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17m10-10 1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    pulse:'M3 12h4l3-7 4 14 3-7h4',
    city:'M3 21V8h6v13M9 21V3h6v18m0-10h6v10M1 21h22M5 11h2m-2 4h2m4-9h2m-2 4h2m-2 4h2m4 0h2m-2 4h2',
    settings:'M4 7h16M4 17h16M8 4v6m8 4v6',
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
