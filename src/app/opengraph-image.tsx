import { ImageResponse } from 'next/og';
export const alt = 'Mood — Dejá tu pulso.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export default function Image() { return new ImageResponse(<div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',justifyContent:'center',padding:100,background:'#faf9f4',color:'#6340eb'}}><div style={{fontSize:44}}>mood.</div><div style={{fontSize:70,marginTop:40}}>Dejá tu pulso.</div><div style={{fontSize:32,marginTop:30}}>Encontrá tu gente. Desbloqueá tu próxima chispa.</div></div>, size); }
