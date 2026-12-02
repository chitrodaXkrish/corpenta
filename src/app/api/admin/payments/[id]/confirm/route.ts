import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {getAdminNotificationEmails,sendEnrollmentConfirmations} from "@/lib/enrollment-email";

const uuid=z.string().uuid();
export async function POST(_req:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!uuid.safeParse(id).success)return NextResponse.json({error:"Invalid payment reference."},{status:400});
  const session=await createClient();
  const {data:{user}}=await session?.auth.getUser()??{data:{user:null}};
  if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  const {data:role}=await session!.from("user_roles").select("user_id").eq("user_id",user.id).eq("role","admin").maybeSingle();
  if(!role)return NextResponse.json({error:"Admin access required."},{status:403});
  const admin=createAdminClient();
  if(!admin)return NextResponse.json({error:"Payment service is not configured."},{status:503});
  const {data:payment}=await admin.from("payments").select("id,student_id,course_id,provider,provider_order_id,amount,currency,status,audit").eq("id",id).eq("provider","upi_manual").maybeSingle();
  if(!payment)return NextResponse.json({error:"Manual UPI payment was not found."},{status:404});
  if(payment.status!=="pending")return NextResponse.json({error:"This payment is not pending verification."},{status:409});
  const audit=payment.audit as Record<string,unknown>;
  if(typeof audit.drive_file_id!=="string"||!audit.drive_file_id)return NextResponse.json({error:"A payment screenshot must be submitted before verification."},{status:409});
  const {data:confirmed,error}=await admin.rpc("confirm_manual_upi_payment",{p_payment_id:payment.id});
  if(error){
    console.error("Manual payment confirmation RPC failed",{code:error.code});
    if(error.code==="PGRST202"||error.code==="42883")return NextResponse.json({error:"The Supabase confirmation function is missing. Apply the latest database migration: supabase/migrations/202612010001_upi_enrollment_details.sql."},{status:503});
    if(error.code==="42501")return NextResponse.json({error:"Supabase denied the confirmation function call. Reapply the migration grants and verify that SUPABASE_SERVICE_ROLE_KEY is set correctly in production."},{status:503});
    if(error.code==="P0001")return NextResponse.json({error:"The payment state changed before confirmation. Reload the enrollment list and check its current status."},{status:409});
    return NextResponse.json({error:`Supabase could not confirm this payment (database error ${error.code||"unknown"}). Check the deployment logs for the confirmation RPC details.`},{status:503});
  }
  if(!confirmed)return NextResponse.json({error:"This payment was already confirmed."},{status:409});
  const [{data:profile},{data:course},{data:student}]=await Promise.all([
    admin.from("profiles").select("full_name").eq("id",payment.student_id).maybeSingle(),
    admin.from("courses").select("title").eq("id",payment.course_id).maybeSingle(),
    admin.auth.admin.getUserById(payment.student_id),
  ]);
  const recipients=await getAdminNotificationEmails(admin);
  const notifications=await sendEnrollmentConfirmations({studentEmail:student.user?.email||"",studentName:profile?.full_name||"Student",courseName:course?.title||"Course",amount:Number(payment.amount),currency:payment.currency,orderId:payment.provider_order_id||payment.id,verified:true},recipients);
  return NextResponse.json({ok:true,notificationsSent:notifications.student&&notifications.admins,notifications});
}
