"use client";

import Image from "next/image";
import Link from "next/link";
import {usePathname,useSearchParams} from "next/navigation";
import {createBrowserClient} from "@supabase/ssr";
import {useState} from "react";
import {BookOpen,CalendarDays,ChartNoAxesCombined,ChevronDown,ClipboardList,FileChartColumn,LayoutDashboard,LogOut,Menu,Settings,ShieldCheck,Users,WalletCards,X} from "lucide-react";

const navigation=[
  {section:"OVERVIEW",items:[{label:"Dashboard",href:"/admin",icon:LayoutDashboard}]},
  {section:"ACADEMY MANAGEMENT",items:[
    {label:"Courses & CMS",href:"/admin/courses",icon:BookOpen},
    {label:"Students",href:"/admin/students",icon:Users},
    {label:"Enrollments",href:"/admin?view=enrollments#enrollments",icon:ClipboardList},
    {label:"Scenarios",href:"/admin/scenarios",icon:ChartNoAxesCombined},
    {label:"Go Live",href:"/admin/sessions",icon:CalendarDays},
  ]},
  {section:"FINANCE",items:[
    {label:"Payments & Collections",href:"/admin/finance",icon:WalletCards},
    {label:"Financial Reports",href:"/admin/finance?view=reports#reports",icon:FileChartColumn},
  ]},
  {section:"SYSTEM",items:[{label:"Settings",href:"/admin/settings",icon:Settings}]},
];
const pageTitles:Record<string,string>={"/admin":"Dashboard","/admin/courses":"Courses & CMS","/admin/students":"Students","/admin/scenarios":"Scenarios","/admin/sessions":"Go Live","/admin/finance":"Payments & Collections","/admin/settings":"Settings"};

export function AdminShell({children,adminEmail}:{children:React.ReactNode;adminEmail?:string}){
  const pathname=usePathname(),params=useSearchParams();
  const [drawerOpen,setDrawerOpen]=useState(false),[busy,setBusy]=useState(false),[menuOpen,setMenuOpen]=useState(false);
  const isEnrollments=pathname==="/admin"&&params.get("view")==="enrollments";
  const isReports=pathname==="/admin/finance"&&params.get("view")==="reports";
  const title=isEnrollments?"Enrollments":isReports?"Financial Reports":pageTitles[pathname]??"Admin";
  const initials=adminEmail?.split("@")[0]?.slice(0,2).toUpperCase()||"CG";
  async function logout(){setBusy(true);const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(url&&key){const {error}=await createBrowserClient(url,key).auth.signOut();if(error){setBusy(false);return}}window.location.replace("/login")}
  function linkActive(href:string){if(href==="/admin")return pathname==="/admin"&&!isEnrollments;if(href.startsWith("/admin?"))return isEnrollments;if(href.includes("#reports"))return isReports;if(href==="/admin/finance")return pathname===href&&!isReports;return pathname===href||pathname.startsWith(`${href}/`)}
  return <div className="admin-app">
    {drawerOpen&&<button className="admin-drawer-scrim" aria-label="Close navigation" onClick={()=>setDrawerOpen(false)}/>}
    <aside className={`admin-sidebar${drawerOpen?" is-open":""}`}>
      <Link href="/admin" className="admin-brand" onClick={()=>setDrawerOpen(false)}><Image src="/logo.png" alt="Corpenta Global" width={48} height={44} priority/><span><strong>CORPENTA</strong><small>GLOBAL</small></span></Link>
      <div className="admin-env-label"><ShieldCheck size={14}/> ADMIN WORKSPACE</div>
      <nav className="admin-nav" aria-label="Admin navigation">{navigation.map((group)=><div className="admin-nav-group" key={group.section}><span className="admin-nav-heading">{group.section}</span>{group.items.map(({label,href,icon:Icon})=><Link key={label} href={href} className={`admin-nav-link${linkActive(href)?" is-active":""}`} aria-current={linkActive(href)?"page":undefined} onClick={()=>setDrawerOpen(false)}><Icon size={17} strokeWidth={1.8}/><span>{label}</span></Link>)}</div>)}</nav>
      <div className="admin-sidebar-foot"><span className="admin-status-dot"/>Workspace secure</div>
    </aside>
    <div className="admin-workspace">
      <header className="admin-topbar"><div className="admin-topbar-left"><button className="admin-mobile-menu" aria-label={drawerOpen?"Close menu":"Open menu"} onClick={()=>setDrawerOpen(!drawerOpen)}>{drawerOpen?<X size={20}/>:<Menu size={20}/>}</button><div className="admin-breadcrumb"><span>Corpenta Global</span><span>/</span><strong>{title}</strong></div></div>
        <details className="admin-profile-menu" open={menuOpen} onToggle={(event)=>setMenuOpen(event.currentTarget.open)}><summary><span className="admin-avatar">{initials}</span><span className="admin-profile-copy"><strong>{adminEmail?.split("@")[0]||"Administrator"}</strong><small>Admin</small></span><ChevronDown size={15}/></summary><div className="admin-profile-dropdown"><span className="admin-profile-email">{adminEmail||"Administrator account"}</span><button type="button" onClick={logout} disabled={busy}><LogOut size={15}/>{busy?"Signing out…":"Sign out"}</button></div></details>
      </header>
      <div className="admin-content">{children}</div>
    </div>
  </div>;
}
