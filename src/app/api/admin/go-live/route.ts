import {NextResponse} from "next/server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireAdminApi} from "@/lib/admin-auth";

const schema=z.object({youtubeUrl:z.string().trim().url().max(500),isPublished:z.boolean()});

function isYouTubeUrl(value:string){
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&["youtube.com","www.youtube.com","m.youtube.com","youtu.be","www.youtu.be"].includes(url.hostname.toLowerCase());
  }catch{return false;}
}

export async function PUT(req:Request){
  const auth=await requireAdminApi();
  if("response" in auth)return auth.response;
  let values;
  try{values=schema.parse(await req.json());}catch{return NextResponse.json({error:"Enter a valid YouTube link and publication status."},{status:400});}
  if(!isYouTubeUrl(values.youtubeUrl))return NextResponse.json({error:"Use a link from youtube.com or youtu.be."},{status:400});
  const {error}=await auth.db.from("go_live_settings").upsert({id:true,youtube_url:values.youtubeUrl,is_published:values.isPublished,updated_at:new Date().toISOString()},{onConflict:"id"});
  if(error)return NextResponse.json({error:"Could not save the Go Live link. Apply the Go Live database migration and try again."},{status:503});
  revalidatePath("/admin");
  revalidatePath("/admin/sessions");
  revalidatePath("/student/live-classes");
  revalidatePath("/student/dashboard");
  return NextResponse.json({ok:true});
}
