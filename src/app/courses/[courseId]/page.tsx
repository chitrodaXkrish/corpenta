import Link from "next/link";
import {notFound} from "next/navigation";
import type {Metadata} from "next";
import {ArrowUpRight,LockKeyhole} from "lucide-react";
import {CourseEnrollButton} from "@/components/course-enroll-button";
import {courseCatalog} from "@/lib/course-catalog";
import {createClient} from "@/lib/supabase/server";
import {createPageMetadata,jsonLdScript,SITE_NAME,SITE_URL} from "@/lib/seo";

export const dynamic="force-dynamic";

type CourseRecord={
  id:string;
  slug:string;
  title:string;
  short_description:string|null;
  full_description:string|null;
  price:number|null;
  currency:string;
  duration_label:string|null;
  is_published:boolean;
};

export async function generateMetadata({params}:{params:Promise<{courseId:string}>}):Promise<Metadata>{
  const {courseId}=await params;
  const db=await createClient();
  const {data:course}=db?await db.from("courses").select("title,slug,short_description,is_published").or(`id.eq.${courseId},slug.eq.${courseId}`).is("archived_at",null).maybeSingle():{data:null};
  const fallback=courseCatalog.find(item=>item.id===courseId||item.slug===courseId);
  const title=course?.title||fallback?.title;
  const description=course?.short_description||fallback?.tagline;
  const published=Boolean(course?.is_published||(!course&&fallback));
  return createPageMetadata({
    title:published&&title?`${title} — Currency Education Course`:"Course details",
    description:published?(description||`Explore ${title}, a financial markets education program from ${SITE_NAME}.`):"This course is not currently available for public enrollment.",
    path:`/courses/${courseId}`,
    index:published,
  });
}

export default async function CourseDetail({params}:{params:Promise<{courseId:string}>}){
  const {courseId}=await params;
  const db=await createClient();
  let user=null;
  let isAdmin=false;
  let databaseCourse:CourseRecord|null=null;

  if(db){
    const {data}=await db.auth.getUser();
    user=data.user;
    if(user){
      const {data:role}=await db.from("user_roles").select("user_id").eq("user_id",user.id).eq("role","admin").maybeSingle();
      isAdmin=Boolean(role);
    }
    let query=db.from("courses").select("id,slug,title,short_description,full_description,price,currency,duration_label,is_published").or(`id.eq.${courseId},slug.eq.${courseId}`).is("archived_at",null);
    if(!isAdmin)query=query.eq("is_published",true);
    const {data:courseData}=await query.maybeSingle();
    databaseCourse=courseData as CourseRecord|null;
  }

  const fallback=courseCatalog.find(item=>item.id===courseId||item.slug===courseId);
  if(!databaseCourse&&!fallback)notFound();
  const course:CourseRecord=databaseCourse||{
    id:fallback!.id,
    slug:fallback!.slug,
    title:fallback!.title,
    short_description:fallback!.tagline,
    full_description:[fallback!.tagline,...fallback!.outcomes.map(outcome=>`• ${outcome}`)].join("\n"),
    price:fallback!.price,
    currency:"INR",
    duration_label:fallback!.duration,
    is_published:true,
  };
  // The checked-in catalog is the academy's confirmed public catalog. It keeps
  // enrollment available while a newly provisioned Supabase catalog is synced.
  const catalogEnrollmentAvailable=Boolean(databaseCourse?.is_published||fallback);
  const {data:activeEnrollment}=db&&user&&databaseCourse?await db.from("enrollments").select("id").eq("student_id",user.id).eq("course_id",course.id).eq("status","active").maybeSingle():{data:null};
  const descriptionLines=(course.full_description??"").split("\n").map(line=>line.trim()).filter(Boolean);
  const courseTagline=descriptionLines[0]&&!descriptionLines[0].startsWith("•")?descriptionLines[0]:null;
  const courseOutcomes=descriptionLines.filter(line=>line.startsWith("•")).map(line=>line.slice(1).trim());
  const courseSchema=course.is_published?{"@context":"https://schema.org","@type":"Course","@id":`${SITE_URL}/courses/${course.id}#course`,name:course.title,description:course.short_description||course.full_description||undefined,url:`${SITE_URL}/courses/${course.id}`,provider:{"@type":"Organization","@id":`${SITE_URL}/#organization`,name:SITE_NAME,url:SITE_URL}}:null;
  const breadcrumbSchema={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem",position:1,name:"Home",item:SITE_URL},{"@type":"ListItem",position:2,name:"Courses",item:`${SITE_URL}/courses`},{"@type":"ListItem",position:3,name:course.title}]};

  return <main className="page-main wrap course-detail-page">
    {courseSchema&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLdScript(courseSchema)}}/>}
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLdScript(breadcrumbSchema)}}/>
    <nav className="seo-breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li><Link href="/courses">Courses</Link></li><li aria-current="page">{course.title}</li></ol></nav>
    <div className="page-heading"><span className="eyebrow">CORPENTA GLOBAL · ACADEMY{course.duration_label?` · ${course.duration_label.toUpperCase()}`:""}</span><div className="course-detail-title-row"><h1>{course.title}</h1><Link href="#course-enrollment" className="course-detail-enroll-cta">Enroll Now <ArrowUpRight size={18}/></Link></div><p>{course.short_description}</p></div>
    {isAdmin&&!course.is_published&&<div className="course-draft-notice"><strong>Draft preview</strong><span>Only administrators can see this course until you publish it in the course editor.</span></div>}
    {course.full_description&&<section className="course-detail-copy"><h2>What you’ll learn</h2>{courseTagline&&<p className="course-tagline">{courseTagline}</p>}{courseOutcomes.length?<ul>{courseOutcomes.map(outcome=><li key={outcome}>{outcome}</li>)}</ul>:!courseTagline&&<p>{course.full_description}</p>}</section>}
    {(course.slug==="nism-certify"||course.slug==="corpenta-funded")&&<aside className="notice-box course-claims-note">{course.slug==="nism-certify"?<p>The exam module and certification requirements are pending confirmation. Course completion does not itself confer NISM certification.</p>:<p>Funding is not guaranteed. Eligibility, evaluation criteria, provider terms, fees and funding conditions are pending confirmation.</p>}</aside>}
    <section className="course-purchase-panel" id="course-enrollment" aria-label="Course enrollment and payment">
      <div className="course-purchase-summary"><span className="eyebrow">ENROLLMENT</span><h2>Start learning with {course.title}.</h2><p className="course-purchase-tagline">{courseTagline||course.short_description}</p>{course.price!==null&&<div className="course-purchase-price"><span>One-time course fee</span><strong>{course.currency} {new Intl.NumberFormat("en-IN").format(Number(course.price))}</strong></div>}<ul><li>{course.duration_label?`${course.duration_label} guided learning program`:"Structured online learning program"}</li><li>UPI QR payment or secure online checkout</li><li>Course access after payment verification</li></ul><p className="course-purchase-footnote">Your payment details are handled securely. UPI screenshot submissions remain pending until our team confirms receipt.</p></div>
      <div className="course-purchase-action">{activeEnrollment?<div className="course-enrolled-state"><span className="eyebrow">ENROLLMENT CONFIRMED</span><h2>You’re enrolled.</h2><p>Your course is ready in your learning space.</p><Link className="button button-dark" href="/student/my-courses">Go to my courses <ArrowUpRight size={16}/></Link></div>:catalogEnrollmentAvailable&&course.price!==null?<CourseEnrollButton courseId={course.id} initialCustomer={{name:typeof user?.user_metadata?.full_name==="string"?user.user_metadata.full_name:"",email:user?.email||"",phone:typeof user?.user_metadata?.phone==="string"?user.user_metadata.phone:""}}/>:<div className="course-enroll-unavailable"><strong>{course.price===null?"Enrollment is temporarily unavailable":"Enrollment details are being prepared"}</strong><p>{course.price===null?"Contact our academy team for current availability and enrollment assistance.":"We’re preparing enrollment for this course. Please check back shortly or contact the academy."}</p><Link className="underlined-link" href="/contact">Contact the academy <LockKeyhole size={14}/></Link></div>}</div>
    </section>
  </main>;
}
