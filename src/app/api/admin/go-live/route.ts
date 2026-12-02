import {NextResponse} from "next/server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";

const schema=z.object({youtubeUrl:z.string().trim().url().max(500),isPublished:z.boolean()});

function isYouTubeUrl(value:string){
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&["youtube.com","www.youtube.com","m.youtube.com","youtu.be","www.youtu.be"].includes(url.hostname.toLowerCase());
  }catch{return false;}
}

async function requireAdmin(){
  const db=await createClient();
  if(!db)return {response:NextResponse.json({error:"Database unavailable."},{status:503})};
  const {data:{user}}=await db.auth.getUser();
  if(!user)return {response:NextResponse.json({error:"Sign in required."},{status:401})};
  const {data:role}=await db.from("user_roles").select("user_id").eq("user_id",user.id).eq("role","admin").maybeSingle();
  if(!role)return {response:NextResponse.json({error:"Admin access required."},{status:403})};
  return {db,user};
}

export async function PUT(req:Request){
  const auth=await requireAdmin();
  if("response" in auth)return auth.response;
  let values;
  try{values=schema.parse(await req.json());}catch{return NextResponse.json({error:"Enter a valid YouTube link and publication status."},{status:400});}
  if(!isYouTubeUrl(values.youtubeUrl))return NextResponse.json({error:"Use a link from youtube.com or youtu.be."},{status:400});
  const {error}=await auth.db.from("go_live_settings").upsert({id:true,youtube_url:values.youtubeUrl,is_published:values.isPublished,updated_by:auth.user.id,updated_at:new Date().toISOString()},{onConflict:"id"});
  if(error)return NextResponse.json({error:"Could not save the Go Live link. Apply the Go Live database migration and try again."},{status:503});
  revalidatePath("/admin");
  revalidatePath("/admin/sessions");
  revalidatePath("/student/live-classes");
  revalidatePath("/student/dashboard");
  return NextResponse.json({ok:true});
}
