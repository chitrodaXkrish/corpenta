import type {SupabaseClient} from "@supabase/supabase-js";

type EnrollmentEmailInput = {
  studentEmail: string;
  studentName: string;
  courseName: string;
  amount: number;
  currency: string;
  orderId: string;
  verified?: boolean;
};

async function send(to: string[], subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim()||process.env.EMAIL_API_KEY?.trim();
  const configuredFrom=process.env.EMAIL_FROM?.trim();
  const senderAddress=configuredFrom?.match(/<([^>]+)>/)?.[1]??configuredFrom??"";
  const from=senderAddress.toLowerCase().endsWith("@corpentaglobal.in")?configuredFrom!:"Corpenta Global <noreply@corpentaglobal.in>";
  if (!apiKey) return { ok: false, reason: "EMAIL_API_KEY is missing from the server environment." };
  if (!from) return { ok: false, reason: "EMAIL_FROM is missing from the server environment." };
  if (!to.length || to.some((email) => !email.includes("@"))) return { ok: false, reason: "A valid recipient email address is missing." };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, reason: `Resend rejected the message (HTTP ${response.status}). Check the API key and verify the sender domain in Resend.` };
    return { ok: true };
  } catch {
    return { ok: false, reason: "Resend could not be reached from the server." };
  }
}

export async function getAdminNotificationEmails(admin: SupabaseClient) {
  const {data}=await admin.from("user_roles").select("user_id").eq("role","admin");
  const roleEmails=await Promise.all((data??[]).map(async({user_id}:{user_id:string})=>{
    const {data:userData}=await admin.auth.admin.getUserById(user_id);
    return userData.user?.email??null;
  }));
  const configured=process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  const companyInbox="admin@corpentaglobal.in";
  return [...new Set([companyInbox,configured,...roleEmails].filter((email):email is string=>Boolean(email)).map(email=>email.toLowerCase()))];
}

export async function sendEnrollmentConfirmations(input: EnrollmentEmailInput, adminEmails: string[]) {
  const safe = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
  const amount = `${safe(input.currency)} ${input.amount.toLocaleString("en-IN")}`;
  const paymentStatus=input.verified?"Payment status: Verified":"Payment status: Pending manual verification";
  const details = `<p>Student: ${safe(input.studentName)}</p><p>Email: ${safe(input.studentEmail)}</p><p>Course: ${safe(input.courseName)}</p><p>Amount: ${amount}</p><p>Enrollment reference: ${safe(input.orderId)}</p><p>${paymentStatus}</p>`;
  const studentPromise = send([input.studentEmail], input.verified?"Payment verified — Corpenta Global":"Enrollment received — Corpenta Global", input.verified?`<p>Hello ${safe(input.studentName)}, your payment has been verified and course enrollment is active.</p>${details}`:`<p>Hello ${safe(input.studentName)}, we received your course enrollment and payment screenshot. Your payment is pending manual verification; course access will begin after funds are confirmed.</p>${details}`);
  const adminSubject=input.verified?"UPI payment verified — Corpenta Global":"New course enrollment — Corpenta Global";
  const adminBody=input.verified?`<p>A manual UPI payment was verified and course access activated.</p>${details}`:`<p>A new enrollment and payment screenshot were submitted.</p>${details}`;
  const adminPromises=adminEmails.map((email)=>send([email],adminSubject,adminBody));
  const [student,adminResults]=await Promise.all([
    studentPromise,
    Promise.all(adminPromises),
  ]);
  const admins=adminResults[0]?.ok??false;
  const errors = [student,...adminResults].flatMap((result)=>result.ok?[]:[result.reason??"Email delivery failed."]);
  return {
    student: student.ok,
    admins,
    adminRecipientCount:adminEmails.length,
    errors: errors.length?errors:adminEmails.length?[]:["No administrator email is configured."],
  };
}
