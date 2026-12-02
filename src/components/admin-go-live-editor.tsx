"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {ArrowUpRight,Save,Youtube} from "lucide-react";

export function AdminGoLiveEditor({youtubeUrl,isPublished}:{youtubeUrl:string;isPublished:boolean}){
  const router=useRouter();
  const [url,setUrl]=useState(youtubeUrl);
  const [published,setPublished]=useState(isPublished);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");

  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);setMessage("");
    try{
      const response=await fetch("/api/admin/go-live",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({youtubeUrl:url,isPublished:published})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok){setMessage(data.error||"Could not save the YouTube link.");return;}
      setMessage(published?"Go Live link saved and published to signed-in students.":"Go Live link saved but remains hidden from students.");
      router.refresh();
    }catch{setMessage("Could not reach the server. Please try again.");}
    finally{setBusy(false);}
  }

  const validPreview=/^https:\/\/(www\.|m\.)?(youtube\.com\/|youtu\.be\/)/i.test(url.trim());
  return <section className="admin-panel admin-go-live-panel">
    <header className="admin-section-heading"><div><span className="admin-eyebrow">STUDENT BUTTON</span><h2>Go Live</h2><p>Set the YouTube link that signed-in students will open.</p></div><span className={`admin-status-badge ${published&&url?"success":"pending"}`}>{published&&url?"Published":"Hidden"}</span></header>
    <form className="admin-go-live-form" onSubmit={save}>
      <label htmlFor="go-live-youtube-url">YouTube live or replay link</label>
      <div className="admin-go-live-input"><Youtube size={18}/><input id="go-live-youtube-url" type="url" inputMode="url" autoComplete="url" placeholder="https://www.youtube.com/live/..." value={url} onChange={event=>setUrl(event.target.value)} required maxLength={500}/></div>
      <p>Only youtube.com and youtu.be links are accepted.</p>
      <label className="admin-go-live-publish"><input type="checkbox" checked={published} onChange={event=>setPublished(event.target.checked)}/> Show the Go Live button to signed-in students</label>
      <div className="admin-go-live-actions"><button type="submit" className="admin-primary-button" disabled={busy}><Save size={15}/>{busy?"Saving…":"Save Go Live link"}</button>{validPreview&&<a className="admin-secondary-button" href={url.trim()} target="_blank" rel="noreferrer">Preview link <ArrowUpRight size={14}/></a>}</div>
      {message&&<p className="form-status" role="status">{message}</p>}
    </form>
  </section>;
}
