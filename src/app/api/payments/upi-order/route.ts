import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {courseCatalog} from "@/lib/course-catalog";

const input=z.object({courseId:z.string().uuid(),name:z.string().trim().min(2).max(120),email:z.string().trim().email().max(254),phone:z.string().trim().min(7).max(24)});

export async function POST(req:Request){
  let values;
  try{values=input.parse(await req.json())}catch{return NextResponse.json({error:"Enter a valid name, email, and phone number."},{status:400})}
  const session=await createClient();
  const {data:{user}}=await session?.auth.getUser()??{data:{user:null}};
  if(!user)return NextResponse.json({error:"Sign in to enroll."},{status:401});
  if(user.email?.toLowerCase()!==values.email.toLowerCase())return NextResponse.json({error:"Use the email address on your signed-in account."},{status:400});
  const admin=createAdminClient();
  if(!admin)return NextResponse.json({error:"Enrollment service is not configured."},{status:503});
  const {data:courseRecord}=await admin.from("courses").select("id,title,price,currency,is_published,archived_at").eq("id",values.courseId).maybeSingle();
  const fallback=courseCatalog.find(item=>item.id===values.courseId);
  if(courseRecord?.archived_at)return NextResponse.json({error:"This course is no longer available."},{status:409});
  if(!courseRecord&&!fallback)return NextResponse.json({error:"This course is not available for enrollment."},{status:409});
  let course=courseRecord;
  if(!course&&fallback){
    const {data:created,error}=await admin.from("courses").upsert({id:fallback.id,slug:fallback.slug,title:fallback.title,short_description:fallback.tagline,full_description:[fallback.tagline,...fallback.outcomes.map(outcome=>`• ${outcome}`)].join("\n"),duration_label:fallback.duration,price:fallback.price,currency:"INR",sort_order:courseCatalog.indexOf(fallback)+1,is_published:true},{onConflict:"id"}).select("id,title,price,currency,is_published,archived_at").single();
    if(error||!created)return NextResponse.json({error:"Course enrollment is being prepared. Please try again shortly."},{status:503});
    course=created;
  }
  if(course&&fallback&&!course.is_published){
    const {data:published,error}=await admin.from("courses").update({is_published:true,price:course.price??fallback.price,currency:course.currency||"INR"}).eq("id",course.id).is("archived_at",null).select("id,title,price,currency,is_published,archived_at").maybeSingle();
    if(error||!published)return NextResponse.json({error:"Course enrollment is being prepared. Please try again shortly."},{status:503});
    course=published;
  }
  if(!course||course.price===null)return NextResponse.json({error:"Enrollment pricing is being prepared. Please contact the academy."},{status:409});
  const {data:existing}=await admin.from("enrollments").select("id,status,payment_id").eq("student_id",user.id).eq("course_id",course.id).maybeSingle();
  if(existing?.status==="active")return NextResponse.json({error:"You are already enrolled in this course."},{status:409});
  if(existing?.payment_id){
    const {data:pending}=await admin.from("payments").select("provider,provider_order_id,status,audit").eq("id",existing.payment_id).maybeSingle();
    if(pending?.provider==="upi_manual"&&pending.status==="pending"){
      if((pending.audit as Record<string,unknown>|null)?.drive_file_id)return NextResponse.json({error:"Your screenshot is already submitted and awaiting payment verification."},{status:409});
      return NextResponse.json({orderId:pending.provider_order_id,courseName:course.title,amount:Number(course.price),currency:course.currency},{status:200});
    }
  }
  const orderId=crypto.randomUUID();
  const {data:payment,error:paymentError}=await admin.from("payments").insert({student_id:user.id,course_id:course.id,provider:"upi_manual",provider_order_id:orderId,amount:course.price,currency:course.currency,status:"pending",audit:{customer_name:values.name,customer_email:values.email,customer_phone:values.phone}}).select("id").single();
  if(paymentError||!payment)return NextResponse.json({error:"Unable to create your enrollment."},{status:503});
  // Profile fields are a convenience; the complete submitted enrollment data
  // is saved atomically with the payment record above, including the email.
  await admin.from("profiles").update({full_name:values.name,phone:values.phone}).eq("id",user.id);
  const enrollment=await admin.from("enrollments").upsert({student_id:user.id,course_id:course.id,payment_id:payment.id,status:"pending",activated_at:null},{onConflict:"student_id,course_id"});
  if(enrollment.error){await admin.from("payments").delete().eq("id",payment.id);return NextResponse.json({error:"Unable to save your enrollment."},{status:503})}
  return NextResponse.json({orderId,courseName:course.title,amount:Number(course.price),currency:course.currency},{status:201});
}
