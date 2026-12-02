import Link from "next/link";
import {ArrowUpRight,BookOpen,CalendarClock,CircleDollarSign,GraduationCap,Users} from "lucide-react";
import {AdminUpiConfirm} from "@/components/admin-upi-confirm";
import {requireAdmin} from "@/lib/admin";
import {getAdminCourses} from "@/lib/admin-courses";

type AdminHomeProps={searchParams:Promise<{from?:string;to?:string;course?:string;enrollmentStatus?:string;paymentStatus?:string;search?:string;view?:string}>};
type EnrollmentPayment={id:string;provider:string;status:string;audit:Record<string,unknown>|null;amount:number;currency:string;provider_order_id:string|null};
type EnrollmentRow={id:string;student_id:string;course_id:string;payment_id:string|null;status:string;created_at:string};
function validDate(value:string|undefined){return value&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value:undefined}
function amount(value:number,currency:string){try{return new Intl.NumberFormat("en-IN",{style:"currency",currency}).format(Number(value))}catch{return `${currency} ${Number(value).toLocaleString("en-IN")}`}}

export default async function AdminHome({searchParams}:AdminHomeProps){
  const {db}=await requireAdmin();
  const filters=await searchParams;
  const from=validDate(filters.from),to=validDate(filters.to),search=filters.search?.trim().toLowerCase()??"";
  const showAll=filters.view==="enrollments";
  const [students,activeCount,goLive,recentPayments,courses]=await Promise.all([
    db.from("profiles").select("id",{count:"exact",head:true}),
    db.from("enrollments").select("id",{count:"exact",head:true}).eq("status","active"),
    db.from("go_live_settings").select("is_published").eq("id",true).maybeSingle(),
    db.from("payments").select("id,amount,currency,status,created_at,provider_order_id").order("created_at",{ascending:false}).limit(8),
    getAdminCourses(db),
  ]);
  const paymentTotals:Array<{amount:number;currency:string;status:string}>=[];
  for(let start=0;start<100000;start+=1000){const {data}=await db.from("payments").select("amount,currency,status").range(start,start+999);const batch=data??[];paymentTotals.push(...batch);if(batch.length<1000)break;}
  const verified=paymentTotals.filter((payment)=>payment.status==="succeeded");
  const collectedByCurrency=new Map<string,number>();for(const payment of verified)collectedByCurrency.set(payment.currency,(collectedByCurrency.get(payment.currency)??0)+Number(payment.amount));
  const collected=[...collectedByCurrency].map(([currency,value])=>amount(value,currency)).join(" · ");
  let query=db.from("enrollments").select("id,student_id,course_id,payment_id,status,created_at").order("created_at",{ascending:false});
  if(from)query=query.gte("created_at",new Date(`${from}T00:00:00+05:30`).toISOString());
  if(to)query=query.lte("created_at",new Date(`${to}T23:59:59.999+05:30`).toISOString());
  if(filters.course)query=query.eq("course_id",filters.course);
  if(filters.enrollmentStatus)query=query.eq("status",filters.enrollmentStatus);
  const enrollmentRows:EnrollmentRow[]=[];
  for(let start=0;start<50000;start+=500){const {data}=await query.range(start,start+499);const batch=(data??[]) as unknown as EnrollmentRow[];enrollmentRows.push(...batch);if(batch.length<500)break;}
  const courseById=new Map(courses.map((course)=>[course.id,course.title]));
  const paymentIds=[...new Set(enrollmentRows.map((row)=>row.payment_id).filter((id):id is string=>Boolean(id)))];
  const {data:paymentRows}=paymentIds.length?await db.from("payments").select("id,provider,status,audit,amount,currency,provider_order_id").in("id",paymentIds):{data:[]};
  const paymentById=new Map(((paymentRows??[]) as EnrollmentPayment[]).map((payment)=>[payment.id,payment]));
  const studentIds=[...new Set(enrollmentRows.map((row)=>row.student_id))];
  const {data:profiles}=studentIds.length?await db.from("profiles").select("id,full_name,phone").in("id",studentIds):{data:[]};
  const profileById=new Map((profiles??[]).map((profile)=>[profile.id,profile]));
  const records=enrollmentRows.map((row)=>{
    const payment=row.payment_id?paymentById.get(row.payment_id):undefined,profile=profileById.get(row.student_id),audit=payment?.audit??{};
    const name=profile?.full_name||String(audit.customer_name||"Name not provided");
    const email=String(audit.customer_email||"");
    const phone=profile?.phone||String(audit.customer_phone||"");
    return {row,payment,audit,name,email,phone,course:courseById.get(row.course_id)||"Course unavailable"};
  }).filter((record)=>{
    if(filters.paymentStatus&&filters.paymentStatus!=="not_linked"&&record.payment?.status!==filters.paymentStatus)return false;
    if(filters.paymentStatus==="not_linked"&&record.payment)return false;
    if(search&&!`${record.name} ${record.email} ${record.phone} ${record.course}`.toLowerCase().includes(search))return false;
    return true;
  });
  const visibleRecords=showAll||from||to||filters.course||filters.enrollmentStatus||filters.paymentStatus||search?records:records.slice(0,8);
  const queryBase=new URLSearchParams();if(from)queryBase.set("from",from);if(to)queryBase.set("to",to);if(filters.course)queryBase.set("course",filters.course);if(filters.enrollmentStatus)queryBase.set("enrollmentStatus",filters.enrollmentStatus);if(filters.paymentStatus)queryBase.set("paymentStatus",filters.paymentStatus);if(search)queryBase.set("search",search);if(showAll)queryBase.set("view","enrollments");
  const viewAllHref=`/admin?${new URLSearchParams([...queryBase.entries()].filter(([key])=>key!=="view").concat([["view","enrollments"]])).toString()}#enrollments`;
  const clearHref=showAll?"/admin?view=enrollments#enrollments":"/admin";

  return <main className="page-main admin-page admin-dashboard-page">
    <header className="admin-page-heading"><div><span className="admin-eyebrow">ACADEMY OVERVIEW</span><h1>{showAll?"Enrollments":"Dashboard"}</h1><p>Monitor your academy’s performance, enrollments, and financial activity.</p></div><div className="admin-date-label"><CalendarClock size={16}/><span>{new Date().toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})}</span></div></header>
    <section className="admin-kpi-grid" aria-label="Academy metrics">
      <article className="admin-kpi-card"><span className="admin-kpi-icon"><Users size={18}/></span><span className="admin-kpi-label">Registered students</span><strong>{students.count??0}</strong><small>Total student profiles</small></article>
      <article className="admin-kpi-card"><span className="admin-kpi-icon"><GraduationCap size={18}/></span><span className="admin-kpi-label">Active enrollments</span><strong>{activeCount.count??0}</strong><small>Students with course access</small></article>
      <article className="admin-kpi-card"><span className="admin-kpi-icon"><CircleDollarSign size={18}/></span><span className="admin-kpi-label">Verified collections</span><strong>{verified.length?collected:"—"}</strong><small>Confirmed payments only</small></article>
      <article className="admin-kpi-card"><span className="admin-kpi-icon"><CalendarClock size={18}/></span><span className="admin-kpi-label">Go Live link</span><strong>{goLive.data?.is_published?"Live":"—"}</strong><small>{goLive.data?.is_published?"Published to students":"Not published"}</small></article>
    </section>
    <section className="admin-panel admin-enrollments-panel" id="enrollments">
      <header className="admin-section-heading"><div><span className="admin-eyebrow">ACADEMY MANAGEMENT</span><h2>{showAll?"All Enrollments":"Recent Enrollments"}</h2><p>Student registrations and payment review.</p></div><div className="admin-section-actions"><span className="admin-count-badge">{records.length} records</span>{!showAll&&<Link href={viewAllHref}>View all <ArrowUpRight size={15}/></Link>}</div></header>
      <form method="get" className="admin-filter-toolbar">
        {showAll&&<input type="hidden" name="view" value="enrollments"/>}
        <label className="admin-filter-date">From<input type="date" name="from" defaultValue={from}/></label>
        <label className="admin-filter-date">To<input type="date" name="to" defaultValue={to}/></label>
        <label>Course<select name="course" defaultValue={filters.course??""}><option value="">All courses</option>{courses.map((course)=><option value={course.id} key={course.id}>{course.title}</option>)}</select></label>
        <label>Enrollment<select name="enrollmentStatus" defaultValue={filters.enrollmentStatus??""}><option value="">All statuses</option><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="revoked">Revoked</option></select></label>
        <label>Payment<select name="paymentStatus" defaultValue={filters.paymentStatus??""}><option value="">All payments</option><option value="pending">Pending</option><option value="succeeded">Verified</option><option value="failed">Failed</option><option value="refunded">Refunded</option><option value="not_linked">Not linked</option></select></label>
        <label className="admin-filter-search">Search student<input type="search" name="search" placeholder="Name or email" defaultValue={filters.search??""}/></label>
        <div className="admin-filter-actions"><button type="submit" className="admin-primary-button">Filter</button><Link href={clearHref} className="admin-secondary-button">Clear</Link></div>
      </form>
      {visibleRecords.length?<div className="admin-enrollment-table" role="table" aria-label="Course enrollments">
        <div className="admin-enrollment-table-head" role="row"><span>Student</span><span>Course</span><span>Enrollment date</span><span>Amount</span><span>Payment</span><span>Enrollment</span><span>Actions</span></div>
        {visibleRecords.map(({row,payment,audit,name,email,phone,course})=>{
          const driveFileId=typeof audit.drive_file_id==="string"?audit.drive_file_id:null;
          const canConfirm=Boolean(payment?.provider==="upi_manual"&&payment.status==="pending"&&driveFileId);
          const payClass=payment?.status==="succeeded"?"success":payment?.status==="failed"||payment?.status==="refunded"?"danger":"pending";
          return <article className="admin-enrollment-table-row" role="row" key={row.id}>
            <div className="admin-enrollment-cell admin-student-cell" data-label="Student"><strong>{name}</strong><small>{email||"Email not recorded"}{phone?` · ${phone}`:""}</small></div>
            <div className="admin-enrollment-cell" data-label="Course"><span className="admin-course-cell">{course}</span></div>
            <div className="admin-enrollment-cell" data-label="Enrollment date">{new Date(row.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})}</div>
            <div className="admin-enrollment-cell" data-label="Amount">{payment?amount(payment.amount,payment.currency):"—"}</div>
            <div className="admin-enrollment-cell" data-label="Payment"><span className={`admin-status-badge ${payClass}`}>{payment?.status==="succeeded"?"Verified":payment?.status??"Not linked"}</span></div>
            <div className="admin-enrollment-cell" data-label="Enrollment"><span className={`admin-status-badge ${row.status==="active"?"success":row.status==="revoked"?"danger":"pending"}`}>{row.status}</span></div>
            <div className="admin-enrollment-cell admin-enrollment-actions" data-label="Actions">{driveFileId&&<Link href={`https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/view`} target="_blank" rel="noreferrer" className="admin-table-link">Screenshot</Link>}{canConfirm&&payment&&<AdminUpiConfirm paymentId={payment.id}/>}</div>
          </article>;
        })}
      </div>:<div className="admin-empty-state">No enrollments match these filters.</div>}
    </section>
    <div className="admin-lower-grid">
      <section className="admin-panel admin-activity-panel"><header className="admin-section-heading"><div><span className="admin-eyebrow">LATEST ACTIVITY</span><h2>Recent payments</h2></div><Link href="/admin/finance">View payments <ArrowUpRight size={15}/></Link></header>{recentPayments.data?.length?<div className="admin-payment-list">{recentPayments.data.map((payment)=><div className="admin-payment-item" key={payment.id}><span className={`admin-payment-icon ${payment.status}`}><CircleDollarSign size={17}/></span><div><strong>{payment.provider_order_id||"Payment"}</strong><small>{new Date(payment.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})} · {payment.status}</small></div><b>{amount(Number(payment.amount),payment.currency)}</b></div>)}</div>:<div className="admin-empty-state">No payment activity yet.</div>}</section>
      <section className="admin-panel admin-shortcuts"><span className="admin-eyebrow">QUICK ACCESS</span><h2>Academy workspace</h2><p>Manage course content, student records, and the published Go Live link.</p><div><Link href="/admin/courses"><BookOpen size={16}/>Courses &amp; CMS<ArrowUpRight size={14}/></Link><Link href="/admin/students"><Users size={16}/>Student directory<ArrowUpRight size={14}/></Link><Link href="/admin/sessions"><CalendarClock size={16}/>Go Live<ArrowUpRight size={14}/></Link></div></section>
    </div>
  </main>;
}
