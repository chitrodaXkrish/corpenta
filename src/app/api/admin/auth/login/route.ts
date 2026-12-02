import {NextResponse} from "next/server";
import {z} from "zod";
import {setAdminSession} from "@/lib/admin-auth";

const schema=z.object({password:z.string().min(1).max(512)});

export async function POST(request:Request){
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return NextResponse.json({error:"Admin data access is not configured on the server."},{status:503});
  let body;
  try{body=schema.parse(await request.json())}catch{return NextResponse.json({error:"Enter the admin password."},{status:400})}
  const response=NextResponse.json({ok:true});
  if(!setAdminSession(response,body.password))return NextResponse.json({error:process.env.ADMIN_DASHBOARD_PASSWORD?"Incorrect admin password.":"Admin password is not configured on the server."},{status:process.env.ADMIN_DASHBOARD_PASSWORD?401:503});
  return response;
}
