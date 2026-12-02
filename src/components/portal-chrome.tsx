"use client";
import Image from "next/image";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {createBrowserClient} from "@supabase/ssr";
import {useState} from "react";
import {SiteHeader} from "@/components/site-header";

export function PortalChrome(){
  const pathname=usePathname(),[busy,setBusy]=useState(false);
  const portal=pathname.startsWith("/student/");
  if(pathname==="/admin"||pathname.startsWith("/admin/"))return null;
  async function logout(){setBusy(true);const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(url&&key){const {error}=await createBrowserClient(url,key).auth.signOut();if(error){setBusy(false);return}}window.location.replace("/login")}
  return portal?<header className="student-portal-bar"><Link href="/student/dashboard" aria-label="Corpenta Global dashboard"><Image src="/logo.png" alt="Corpenta Global" width={88} height={78} priority/></Link><button type="button" onClick={logout} disabled={busy}>{busy?"Signing out…":"Log out"}</button></header>:<SiteHeader/>;
}
