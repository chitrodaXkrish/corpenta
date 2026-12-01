import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {sendEnrollmentConfirmations} from "@/lib/enrollment-email";

export const runtime="nodejs";
const MAX_BYTES=5*1024*1024;
const DEFAULT_GOOGLE_APPS_SCRIPT_URL="https://script.google.com/macros/s/AKfycbx1umfQykzZacLnKGsEJTK2FAuz9HJGDpiyzpPAl2Akg-Y8tkG0yU9MlZDCfV4wrxP91g/exec";
const MIME_EXT:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
function validImage(bytes:Buffer,mime:string){
  if(mime==="image/jpeg")return bytes.length>3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes.indexOf(Buffer.from([0xff,0xd9]),2)>=0;
  if(mime==="image/png")return bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(mime==="image/webp")return bytes.length>12&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"&&bytes.readUInt32LE(4)+8<=bytes.length;
  return false;
}

export async function POST(req:Request){
  const contentLength=Number(req.headers.get("content-length")||0);
  if(contentLength>MAX_BYTES+128*1024)return NextResponse.json({error:"Screenshot must be 5 MB or smaller."},{status:413});
  const session=await createClient();
  const {data:{user}}=await session?.auth.getUser()??{data:{user:null}};
  if(!user)return NextResponse.json({error:"Sign in to submit your payment screenshot."},{status:401});
  const endpoint=process.env.GOOGLE_APPS_SCRIPT_URL?.trim()||DEFAULT_GOOGLE_APPS_SCRIPT_URL;
  const secret=process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim()||process.env.UPLOAD_SECRET?.trim();
  if(!endpoint||!secret)return NextResponse.json({error:"Screenshot upload is not configured."},{status:503});
  let form:FormData;
  try{form=await req.formData()}catch{return NextResponse.json({error:"Invalid upload form."},{status:400})}
  const orderId=String(form.get("orderId")||"");
  const file=form.get("screenshot");
  if(!/^[0-9a-f-]{36}$/i.test(orderId)||!(file instanceof File))return NextResponse.json({error:"Choose a payment screenshot and try again."},{status:400});
  if(file.size<1||file.size>MAX_BYTES)return NextResponse.json({error:"Screenshot must be 5 MB or smaller."},{status:413});
  const mime=file.type.toLowerCase();
  if(!MIME_EXT[mime])return NextResponse.json({error:"Upload a JPEG, PNG, or WebP image."},{status:415});
  const buffer=Buffer.from(await file.arrayBuffer());
  if(!validImage(buffer,mime))return NextResponse.json({error:"The uploaded file is not a valid image."},{status:415});
  const admin=createAdminClient();
  if(!admin)return NextResponse.json({error:"Enrollment service is not configured."},{status:503});
  const {data:payment}=await admin.from("payments").select("id,student_id,course_id,provider_order_id,amount,currency,status,audit").eq("provider","upi_manual").eq("provider_order_id",orderId).maybeSingle();
  if(!payment)return NextResponse.json({error:"Enrollment reference was not found."},{status:404});
  if(payment.student_id!==user.id)return NextResponse.json({error:"This enrollment belongs to another account."},{status:403});
  if(payment.status!=="pending")return NextResponse.json({error:"This payment is no longer awaiting verification."},{status:409});
  const prior=payment.audit as Record<string,unknown>;
  if(typeof prior.drive_file_id==="string")return NextResponse.json({error:"A screenshot has already been submitted for this enrollment."},{status:409});
  const [{data:profile},{data:course}]=await Promise.all([
    admin.from("profiles").select("full_name,phone").eq("id",user.id).maybeSingle(),
    admin.from("courses").select("title").eq("id",payment.course_id).maybeSingle(),
  ]);
  if(!course)return NextResponse.json({error:"Enrollment details could not be loaded."},{status:503});
  const customerName=String(prior.customer_name||profile?.full_name||"Student");
  const customerPhone=String(prior.customer_phone||profile?.phone||"Not provided");
  const customerEmail=String(prior.customer_email||user.email||"");
  if(!customerEmail)return NextResponse.json({error:"The account email is missing. Please contact support."},{status:409});
  const payload={secret,orderId,fileName:file.name.slice(0,150),mimeType:mime,base64:buffer.toString("base64"),customerName,customerPhone,paymentAmount:Number(payment.amount),uploadTimestamp:new Date().toISOString()};
  let driveResult:{success?:boolean;fileId?:string;error?:string};
  try{
    const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),cache:"no-store",signal:AbortSignal.timeout(45000)});
    driveResult=await response.json();
    if(!response.ok||!driveResult.success||!driveResult.fileId){
      const scriptError=String(driveResult.error||"");
      if(/YOUR_GOOGLE_DRIVE_FOLDER_ID|invalid file or folder id/i.test(scriptError)){
        return NextResponse.json({error:"Google Drive is not connected: set DRIVE_FOLDER_ID to the real folder ID in the Apps Script project used by this deployment, then deploy a new web app version."},{status:502});
      }
      if(/unauthorized|not configured/i.test(scriptError)){
        return NextResponse.json({error:"Google Drive upload configuration is incomplete. Check that the deployed Apps Script and website use the same secret, folder setting, and latest deployment."},{status:502});
      }
      return NextResponse.json({error:"Google Drive rejected the screenshot. Check that the Apps Script owner can access the target folder and that the latest script version is deployed."},{status:502});
    }
  }catch{return NextResponse.json({error:"Screenshot upload could not reach Google Drive. Please try again."},{status:502})}
  const audit={...prior,drive_file_id:driveResult.fileId,screenshot_uploaded_at:payload.uploadTimestamp,screenshot_mime_type:mime};
  const {error:updateError}=await admin.from("payments").update({audit}).eq("id",payment.id).eq("status","pending");
  if(updateError)return NextResponse.json({error:"The screenshot was uploaded, but enrollment could not be updated. Contact support with your enrollment reference."},{status:503});
  const {data:admins}=await admin.from("user_roles").select("user_id").eq("role","admin");
  const adminEmails=await Promise.all((admins??[]).map(async({user_id})=>{const {data}=await admin.auth.admin.getUserById(user_id);return data.user?.email??null}));
  const notification=await sendEnrollmentConfirmations({studentEmail:customerEmail,studentName:customerName,courseName:course.title,amount:Number(payment.amount),currency:payment.currency,orderId},adminEmails.filter((email):email is string=>Boolean(email)));
  return NextResponse.json({ok:true,paymentStatus:"pending_verification",notificationsSent:notification.student&&notification.admins,notificationStatus:notification});
}
