"use client";
import Link from "next/link";
import {useState} from "react";
import {createBrowserClient} from "@supabase/ssr";

function supabase(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;return url&&key?createBrowserClient(url,key):null}

export default function Login(){
  const[status,setStatus]=useState("");const[showPassword,setShowPassword]=useState(false);const[showSignupPrompt,setShowSignupPrompt]=useState(false);const[signupHref,setSignupHref]=useState("/register");
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setShowSignupPrompt(false);const f=new FormData(e.currentTarget);const client=supabase();if(!client){setStatus("Student sign-in will be available once authentication is configured.");return}const {error}=await client.auth.signInWithPassword({email:String(f.get("email")),password:String(f.get("password"))});if(error){if(/invalid login credentials/i.test(error.message)){const next=new URLSearchParams(location.search).get("next");const safeNext=next?.startsWith("/")&&!next.startsWith("//")?next:null;setSignupHref(safeNext?`/register?next=${encodeURIComponent(safeNext)}`:"/register");setStatus("");setShowSignupPrompt(true)}else setStatus(error.message);return}const next=new URLSearchParams(location.search).get("next");const destination=next?.startsWith("/")&&!next.startsWith("//")?next:"/student/dashboard";location.replace(destination)}
  return <main className="page-main wrap auth-flow-page"><div className="auth-flow-layout">
    <div className="page-heading auth-flow-heading"><span className="eyebrow">STUDENT PORTAL</span><h1>Welcome<br/><em>back.</em></h1><p>Sign in to continue your learning journey.</p></div>
    <div className="auth-flow-card"><span className="eyebrow">WELCOME BACK</span><h2>Student sign in</h2><p>Access is available to verified students with an active enrollment.</p>
      <form className="form-card auth-flow-form" onSubmit={submit}><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" required/><label htmlFor="password">Password</label><div className="password-field"><input id="password" name="password" type={showPassword?"text":"password"} autoComplete="current-password" required/><button type="button" className="password-toggle" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?"Hide":"Show"}</button></div><button className="button button-dark form-submit">Sign in</button>{status&&<p className="form-status" role="status">{status}</p>}</form>
      {showSignupPrompt&&<div className="auth-signup-prompt" role="status"><p>We couldn’t sign you in with those details. If you haven’t created a student account yet, you can create one now.</p><Link className="button button-dark" href={signupHref}>Create an account</Link></div>}
      <div className="auth-flow-links"><Link href="/register">Create an account</Link><Link href="/forgot-password">Forgot password?</Link></div>
    </div>
  </div></main>
}
