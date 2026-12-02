import Link from "next/link";
import {AdminUpiConfirm} from "@/components/admin-upi-confirm";
import {requireAdmin} from "@/lib/admin";
import {createAdminClient} from "@/lib/supabase/admin";

type AdminHomeProps={searchParams:Promise<{from?:string;to?:string;course?:string}>};
type EnrollmentPayment={id:string;provider:string;status:string;audit:Record<string,unknown>|null;amount:number;currency:string;provider_order_id:string|null};
type EnrollmentRow={id:string;student_id:string;course_id:string;payment_id:string|null;status:string;created_at:string};
function validDate(value:string|undefined){return value&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value:undefined}

export default async function AdminHome({searchParams}:AdminHomeProps){
  const {db}=await requireAdmin();
  const filters=await searchParams;
  const from=validDate(filters.from),to=validDate(filters.to);
  const [students,enrollments,payments,sessions,recent,courses]=await Promise.all([
    db.from("profiles").select("id",{count:"exact",head:true}),
    db.from("enrollments").select("id",{count:"exact",head:true}).eq("status","active"),
    db.from("payments").select("amount,currency,status"),
    db.from("live_classes").select("id",{count:"exact",head:true}).gte("starts_at",new Date().toISOString()).eq("status","scheduled"),
    db.from("payments").select("id,amount,currency,status,created_at").order("created_at",{ascending:false}).limit(5),
    db.from("courses").select("id,title").order("sort_order"),
  ]);
  const verified=payments.data?.filter((payment)=>payment.status==="succeeded")??[];
  const collected=verified.reduce((sum,payment)=>sum+Number(payment.amount),0);
  let query=db.from("enrollments").select("id,student_id,course_id,payment_id,status,created_at").order("created_at",{ascending:false});
  if(from)query=query.gte("created_at",new Date(`${from}T00:00:00+05:30`).toISOString());
  if(to)query=query.lte("created_at",new Date(`${to}T23:59:59.999+05:30`).toISOString());
  if(filters.course)query=query.eq("course_id",filters.course);
  const enrollmentRows:EnrollmentRow[]=[];
  for(let start=0;start<50000;start+=500){
    const {data}=await query.range(start,start+499);
    const batch=(data??[]) as unknown as EnrollmentRow[];
    enrollmentRows.push(...batch);
    if(batch.length<500)break;
  }
  const courseById=new Map((courses.data??[]).map((course)=>[course.id,course.title]));
  const paymentIds=[...new Set(enrollmentRows.map((row)=>row.payment_id).filter((id):id is string=>Boolean(id)))];
  const {data:paymentRows}=paymentIds.length?await db.from("payments").select("id,provider,status,audit,amount,currency,provider_order_id").in("id",paymentIds):{data:[]};
  const paymentById=new Map(((paymentRows??[]) as EnrollmentPayment[]).map((payment)=>[payment.id,payment]));
  const studentIds=[...new Set(enrollmentRows.map((row)=>row.student_id))];
  const {data:profiles}=studentIds.length?await db.from("profiles").select("id,full_name,phone").in("id",studentIds):{data:[]};
  const profileById=new Map((profiles??[]).map((profile)=>[profile.id,profile]));
  const missingEmailIds=[...new Set(enrollmentRows.filter((row)=>{
    const payment=row.payment_id?paymentById.get(row.payment_id):undefined;
    return typeof payment?.audit?.customer_email!=="string"||!payment.audit.customer_email;
  }).map((row)=>row.student_id))];
  const authAdmin=createAdminClient();
  const authEmails=new Map(await Promise.all(missingEmailIds.map(async(id)=>{
    const {data}=authAdmin?await authAdmin.auth.admin.getUserById(id):{data:{user:null}};
    return [id,data.user?.email??""] as const;
  })));

  return <main className="page-main wrap admin-home-page"><div className="admin-shell">
    <aside className="portal-sidebar"><h3>MANAGEMENT</h3><Link href="/admin">Overview</Link><Link href="/admin/courses">Courses &amp; CMS</Link><Link href="/admin/students">Students</Link><Link href="/admin/scenarios">Scenarios</Link><Link href="/admin/sessions">Live classes</Link><Link href="/admin/finance">Financials</Link></aside>
    <div className="portal-main">
      <div className="portal-title"><div><h1>Academy overview</h1><p>Live figures from the connected database.</p></div><span className="status-chip">ADMIN</span></div>
      <div className="metric-grid"><div className="metric"><span>REGISTERED STUDENTS</span><strong>{students.count??0}</strong></div><div className="metric"><span>ACTIVE ENROLLMENTS</span><strong>{enrollments.count??0}</strong></div><div className="metric"><span>VERIFIED COLLECTIONS</span><strong>{verified.length?`${verified[0].currency} ${collected.toLocaleString()}`:"—"}</strong></div><div className="metric"><span>UPCOMING CLASSES</span><strong>{sessions.count??0}</strong></div></div>
      <section className="data-panel"><h2>Course enrollments</h2>
        <form method="get" className="admin-enrollment-filters"><label>From <input type="date" name="from" defaultValue={from}/></label><label>To <input type="date" name="to" defaultValue={to}/></label><label>Course <select name="course" defaultValue={filters.course??""}><option value="">All courses</option>{courses.data?.map((course)=><option value={course.id} key={course.id}>{course.title}</option>)}</select></label><button className="button button-dark" type="submit">Filter</button><Link className="button" href="/admin">Clear</Link></form>
        {enrollmentRows.length?enrollmentRows.map((row)=>{
          const course=courseById.get(row.course_id),payment=row.payment_id?paymentById.get(row.payment_id):undefined,profile=profileById.get(row.student_id);
          const audit=payment?.audit??{};
          const customerName=profile?.full_name||String(audit.customer_name||"Name not provided");
          const customerEmail=String(audit.customer_email||authEmails.get(row.student_id)||"Email not recorded");
          const customerPhone=profile?.phone||String(audit.customer_phone||"Phone not recorded");
          const driveFileId=typeof audit.drive_file_id==="string"?audit.drive_file_id:null;
          const canConfirm=Boolean(payment&&payment.provider==="upi_manual"&&payment.status==="pending"&&driveFileId);
          return <article className="blank-row admin-enrollment-row" key={row.id}>
            <div className="admin-enrollment-details"><strong>{customerName}</strong><span>{customerEmail} · {customerPhone}</span><span>{course??"Course unavailable"} · Enrolled {new Date(row.created_at).toLocaleDateString()} · Enrollment {row.id.slice(0,8)}</span><span>Enrollment: {row.status} · Payment: {payment?.status??"not linked"}{payment?` · ${payment.currency} ${Number(payment.amount).toLocaleString("en-IN")}`:""}</span>{driveFileId&&<Link href={`https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/view`} target="_blank" rel="noreferrer">View payment screenshot</Link>}</div>
            {canConfirm&&payment&&<AdminUpiConfirm paymentId={payment.id}/>}
          </article>;
        }):<div className="blank-row">No enrollments match these filters.</div>}
      </section>
      <section className="data-panel"><h2>Recent payments</h2>{recent.data?.length?recent.data.map((payment)=><div className="blank-row" key={payment.id}>{new Date(payment.created_at).toLocaleDateString()} · {payment.currency} {payment.amount} · {payment.status}</div>):<div className="blank-row">No payment records yet.</div>}</section>
      <div className="notice-box">Analytics reflect database records. Configure Supabase and apply the migration before using management features.</div>
    </div>
  </div></main>;
}
