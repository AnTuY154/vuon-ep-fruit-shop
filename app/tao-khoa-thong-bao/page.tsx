'use client';
import { useState } from 'react';
const b64=(buf:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export default function Page(){
 const [pub,setPub]=useState(''); const [priv,setPriv]=useState('');
 async function gen(){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const raw=await crypto.subtle.exportKey('raw',pair.publicKey);
  const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
  setPub(b64(raw)); setPriv(jwk.d||'');
 }
 return <main style={{maxWidth:760,margin:'40px auto',padding:20,fontFamily:'sans-serif'}}>
  <h1>Tạo cặp khóa thông báo</h1><button onClick={gen}>Tạo cặp khóa VAPID</button>
  <label style={{display:'block',marginTop:20}}>NEXT_PUBLIC_VAPID_PUBLIC_KEY<textarea readOnly value={pub} rows={3} style={{width:'100%'}} /></label>
  <label style={{display:'block',marginTop:20}}>VAPID_PRIVATE_KEY<textarea readOnly value={priv} rows={3} style={{width:'100%'}} /></label>
 </main>;
}
