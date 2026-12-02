import {requireAdmin} from "@/lib/admin";
import {AdminGoLiveEditor} from "@/components/admin-go-live-editor";

export default async function AdminSessions(){
  const {db}=await requireAdmin();
  const {data}=await db.from("go_live_settings").select("youtube_url,is_published,updated_at").eq("id",true).maybeSingle();
  return <main className="page-main admin-page">
    <header className="admin-page-heading"><div><span className="admin-eyebrow">ACADEMY MANAGEMENT</span><h1>Go Live</h1><p>Manage the YouTube link on the student Go Live button.</p></div></header>
    <AdminGoLiveEditor youtubeUrl={data?.youtube_url??""} isPublished={Boolean(data?.is_published)}/>
    <p className="admin-settings-note">Students must be signed in to see the Go Live button. Check the session audience and YouTube visibility before publishing the link.</p>
  </main>;
}
