import Link from "next/link";
import {ArrowUpRight,CalendarDays,LockKeyhole,Youtube} from "lucide-react";
import {createClient} from "@/lib/supabase/server";

function isYouTubeUrl(value:string){
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&["youtube.com","www.youtube.com","m.youtube.com","youtu.be","www.youtu.be"].includes(url.hostname.toLowerCase());
  }catch{return false;}
}

export default async function LiveClasses(){
  const db=await createClient();
  let signedIn=false;
  let youtubeUrl:string|null=null;
  if(db){
    const {data:{user}}=await db.auth.getUser();
    signedIn=Boolean(user);
    if(user){
      const {data}=await db.from("go_live_settings").select("youtube_url,is_published").eq("id",true).eq("is_published",true).maybeSingle();
      if(data&&isYouTubeUrl(data.youtube_url))youtubeUrl=data.youtube_url;
    }
  }

  return <main className="page-main wrap student-live-page">
    <div className="page-heading"><span className="eyebrow">STUDENT SPACE · GO LIVE</span><h1>Go Live.</h1><p>Join the current Corpenta Global Power Hour session on YouTube.</p></div>
    {!signedIn?<section className="locked-panel student-live-state"><div><LockKeyhole size={19}/><div><strong>Sign in or create an account to access Go Live</strong><p>The session link is available to registered students.</p></div></div><div className="student-live-auth-actions"><Link className="button button-dark" href="/login?next=%2Fstudent%2Flive-classes">Sign in</Link><Link className="button button-quiet" href="/register?next=%2Fstudent%2Flive-classes">Create account</Link></div></section>:youtubeUrl?<section className="student-live-card"><span className="student-live-icon"><Youtube size={24}/></span><div><span className="eyebrow">POWER HOUR SESSION</span><h2>The session is ready.</h2><p>Open the current YouTube session. The link will open in this tab.</p></div><a className="student-go-live-button" href={youtubeUrl}><span>Go Live</span><ArrowUpRight size={18}/></a></section>:<section className="locked-panel student-live-state"><div><CalendarDays size={19}/><div><strong>No Go Live link is published yet</strong><p>The session link will appear here when the academy publishes it.</p></div></div><span className="status-chip">SESSION PENDING</span></section>}
  </main>;
}
