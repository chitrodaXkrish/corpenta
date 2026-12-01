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
  const apiKey = process.env.EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { ok: false, reason: "Email is not configured." };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, reason: "Email provider rejected the message." };
    return { ok: true };
  } catch {
    return { ok: false, reason: "Email provider could not be reached." };
  }
}

export async function sendEnrollmentConfirmations(input: EnrollmentEmailInput, adminEmails: string[]) {
  const safe = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
  const amount = `${safe(input.currency)} ${input.amount.toLocaleString("en-IN")}`;
  const paymentStatus=input.verified?"Payment status: Verified":"Payment status: Pending manual verification";
  const details = `<p>Student: ${safe(input.studentName)}</p><p>Email: ${safe(input.studentEmail)}</p><p>Course: ${safe(input.courseName)}</p><p>Amount: ${amount}</p><p>Enrollment reference: ${safe(input.orderId)}</p><p>${paymentStatus}</p>`;
  const [student, admins] = await Promise.all([
    send([input.studentEmail], input.verified?"Payment verified — Corpenta Global":"Enrollment received — Corpenta Global", input.verified?`<p>Hello ${safe(input.studentName)}, your payment has been verified and course enrollment is active.</p>${details}`:`<p>Hello ${safe(input.studentName)}, we received your course enrollment and payment screenshot. Your payment is pending manual verification; course access will begin after funds are confirmed.</p>${details}`),
    adminEmails.length ? send(adminEmails, input.verified?"UPI payment verified — Corpenta Global":"New course enrollment — Corpenta Global", input.verified?`<p>A manual UPI payment was verified and course access activated.</p>${details}`:`<p>A new enrollment and payment screenshot were submitted.</p>${details}`) : Promise.resolve({ ok: false, reason: "No administrator email is configured in Supabase." }),
  ]);
  return { student: student.ok, admins: admins.ok };
}
