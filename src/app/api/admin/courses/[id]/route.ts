import {NextResponse} from "next/server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireAdminApi} from "@/lib/admin-auth";

const schema=z.object({title:z.string().trim().min(1).max(140),short_description:z.string().trim().max(300),full_description:z.string().trim().max(8000),price:z.number().nonnegative().nullable(),currency:z.string().length(3),duration_label:z.string().max(100).nullable(),is_published:z.boolean()});

export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
  const auth=await requireAdminApi();if("response" in auth)return auth.response;
  let body;try{body=schema.parse(await req.json())}catch{return NextResponse.json({error:"Check the course details."},{status:400})}
  const {id}=await params;
  const {error}=await auth.db.from("courses").update({...body,updated_at:new Date().toISOString()}).eq("id",id);
  if(error)return NextResponse.json({error:"Unable to save this course."},{status:500});
  revalidatePath("/courses");revalidatePath(`/courses/${id}`);
  return NextResponse.json({ok:true});
}

export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
  const auth=await requireAdminApi();if("response" in auth)return auth.response;
  const {id}=await params;
  const {data,error}=await auth.db.from("courses").update({archived_at:new Date().toISOString(),is_published:false,updated_at:new Date().toISOString()}).eq("id",id).is("archived_at",null).select("id").maybeSingle();
  if(error)return NextResponse.json({error:"Unable to remove this course."},{status:500});
  if(!data)return NextResponse.json({error:"Course not found or already removed."},{status:404});
  revalidatePath("/courses");revalidatePath(`/courses/${id}`);
  return NextResponse.json({ok:true});
}
