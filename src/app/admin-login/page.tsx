"use client";

import {useState} from "react";

export default function AdminLogin(){
  const [password,setPassword]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");
    try{
      const response=await fetch("/api/admin/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok){setMessage(data.error||"Admin sign-in failed.");return;}
      window.location.replace("/admin");
    }catch{setMessage("Unable to reach the server. Please try again.");}
    finally{setBusy(false);}
  }

  return <main className="page-main wrap admin-login-page"><section className="admin-login-card"><span className="admin-eyebrow">CORPENTA GLOBAL · PRIVATE WORKSPACE</span><h1>Admin sign in</h1><p>Enter the administrator password to access the dashboard.</p><form className="admin-login-form" onSubmit={submit}><label htmlFor="admin-password">Admin password</label><input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)} required/><button className="admin-primary-button" type="submit" disabled={busy}>{busy?"Signing in…":"Sign in to admin"}</button>{message&&<p className="form-status" role="alert">{message}</p>}</form><a className="admin-login-home" href="/">Return to website</a></section></main>;
}
