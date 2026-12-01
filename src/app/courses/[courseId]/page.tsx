import Link from "next/link";
import {notFound} from "next/navigation";
import type {Metadata} from "next";
import {ArrowRight,ArrowUpRight,Check,LockKeyhole} from "lucide-react";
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
  let enrollmentStatus:"active"|null=null;
  let screenshotSubmitted=false;
  let paymentVerified=false;
  let paymentFailed=false;
  let existingUpiOrder:{orderId:string;amount:number;currency:string;courseName:string}|undefined;
  if(db&&user&&databaseCourse){
    const {data:enrollment}=await db.from("enrollments").select("id,status,payment_id").eq("student_id",user.id).eq("course_id",course.id).maybeSingle();
    if(enrollment){
      enrollmentStatus=enrollment.status==="active"?"active":null;
      if(enrollment.payment_id){
        const {data:payment}=await db.from("payments").select("provider,provider_order_id,amount,currency,status,audit").eq("id",enrollment.payment_id).maybeSingle();
        if(payment?.status==="succeeded")paymentVerified=true;
        if(payment?.status==="failed"||payment?.status==="refunded")paymentFailed=true;
        if(payment?.provider==="upi_manual"&&payment.status==="pending"){
          const audit=(payment.audit||{}) as Record<string,unknown>;
          screenshotSubmitted=typeof audit.drive_file_id==="string"&&Boolean(audit.drive_file_id);
          if(!screenshotSubmitted&&payment.provider_order_id)existingUpiOrder={orderId:payment.provider_order_id,amount:Number(payment.amount),currency:payment.currency,courseName:course.title};
        }
      }
    }
  }
  const descriptionLines=(course.full_description??"").split("\n").map(line=>line.trim()).filter(Boolean);
  const courseTagline=descriptionLines[0]&&!descriptionLines[0].startsWith("•")?descriptionLines[0]:null;
  const courseOutcomes=descriptionLines.filter(line=>line.startsWith("•")).map(line=>line.slice(1).trim());
  const isMoneyCode=course.slug==="money-code";
  const courseSummary=isMoneyCode?"A structured introduction to understanding money, managing personal finances and building better financial habits.":course.short_description||courseTagline||"A structured learning experience from Corpenta Global.";
  const moneyCodeTitles=["Understand Money","Manage Your Finances","Build Financial Awareness"];
  const learningCards=isMoneyCode?courseOutcomes.slice(0,3).map((outcome,index)=>({title:moneyCodeTitles[index],body:outcome})):courseOutcomes.map(outcome=>({title:outcome,body:""}));
  const moneyCodeJourney=[
    {week:"WEEK 01",title:"Financial Foundations",topics:courseOutcomes.slice(0,2)},
    {week:"WEEK 02",title:"Financial Planning Basics",topics:courseOutcomes.slice(2,3)},
  ];
  const razorpayAvailable=Boolean(process.env.RAZORPAY_KEY_ID&&process.env.RAZORPAY_KEY_SECRET&&process.env.RAZORPAY_WEBHOOK_SECRET);
  const courseSchema=course.is_published?{"@context":"https://schema.org","@type":"Course","@id":`${SITE_URL}/courses/${course.id}#course`,name:course.title,description:course.short_description||course.full_description||undefined,url:`${SITE_URL}/courses/${course.id}`,provider:{"@type":"Organization","@id":`${SITE_URL}/#organization`,name:SITE_NAME,url:SITE_URL}}:null;
  const breadcrumbSchema={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem",position:1,name:"Home",item:SITE_URL},{"@type":"ListItem",position:2,name:"Courses",item:`${SITE_URL}/courses`},{"@type":"ListItem",position:3,name:course.title}]};

  return <main className="page-main wrap course-detail-page">
    {courseSchema&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLdScript(courseSchema)}}/>}
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLdScript(breadcrumbSchema)}}/>
    <nav className="seo-breadcrumbs course-breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li><Link href="/courses">Academy</Link></li><li aria-current="page">{course.title}</li></ol></nav>
    {isAdmin&&!course.is_published&&<div className="course-draft-notice"><strong>Draft preview</strong><span>Only administrators can see this course until you publish it in the course editor.</span></div>}
    <section className="course-hero" aria-labelledby="course-title">
      <div className="course-hero-copy"><div className="course-hero-eyebrow"><span>CORPENTA GLOBAL</span><i>/</i><span>ACADEMY</span><i>/</i><span>{course.duration_label||"COURSE"}</span></div><h1 id="course-title">{course.title}</h1><p className="course-hero-tagline">{courseTagline||course.short_description}</p><p className="course-hero-description">{courseSummary}</p><div className="course-hero-meta"><div><span>DURATION</span><strong>{course.duration_label||"Course program"}</strong></div>{course.price!==null&&<div><span>ONE-TIME FEE</span><strong>{course.currency} {new Intl.NumberFormat("en-IN").format(Number(course.price))}</strong></div>}</div><Link href="#course-enrollment" className="course-hero-cta">Enroll now{course.price!==null&&<span> · {course.currency} {new Intl.NumberFormat("en-IN").format(Number(course.price))}</span>}<ArrowUpRight size={17}/></Link></div>
      <div className={`course-hero-art${isMoneyCode?" is-money-code":""}`} aria-hidden="true"><div className="course-art-grain"/><div className="course-art-ring course-art-ring-one"/><div className="course-art-ring course-art-ring-two"/><div className="course-art-core"><span>CG</span></div><div className="course-art-rule course-art-rule-top"/><div className="course-art-rule course-art-rule-bottom"/><span className="course-art-kicker">LEARNING FRAMEWORK <b>— 0{Math.max(1,learningCards.length)}</b></span><span className="course-art-word course-art-word-one">UNDERSTAND</span><span className="course-art-word course-art-word-two">APPLY</span><span className="course-art-word course-art-word-three">BUILD</span><span className="course-art-foot">{course.slug?.replaceAll("-"," ").toUpperCase()} <i>·</i> {course.duration_label?.toUpperCase()||"ACADEMY"}</span></div>
    </section>
    <section className="course-learning-section" aria-labelledby="what-you-learn"><div className="course-section-heading"><span className="eyebrow">THE LEARNING FRAMEWORK</span><h2 id="what-you-learn">What you’ll learn<span>.</span></h2><p>Clear concepts, practical context and a stronger foundation for your next financial decisions.</p></div><div className={`course-learning-grid${learningCards.length===3?" has-three":""}`}>{learningCards.map((item,index)=><article className="course-learning-card" key={`${index}-${item.title}`}><span className="course-card-index">0{index+1}</span><div><h3>{item.title}</h3>{item.body&&<p>{item.body}</p>}</div><span className="course-card-mark"><Check size={16}/></span></article>)}</div></section>
    <section className="course-journey-section" aria-labelledby="learning-journey"><div className="course-section-heading course-journey-heading"><span className="eyebrow">A CLEAR PATH THROUGH THE COURSE</span><h2 id="learning-journey">Your learning journey<span>.</span></h2><p>{course.duration_label?`A structured ${course.duration_label.toLowerCase()} program, shaped by the published course outcomes.`:"A structured program shaped by the published course outcomes."}</p></div>{isMoneyCode?<div className="course-journey-grid">{moneyCodeJourney.map((week,index)=><article className="course-journey-week" key={week.week}><span className="course-journey-week-label">{week.week}</span><h3>{week.title}</h3><ul>{week.topics.map(topic=><li key={topic}>{topic}</li>)}</ul><span className="course-journey-marker">0{index+1}</span></article>)}</div>:<ol className="course-outcome-journey">{learningCards.map((item,index)=><li key={item.title}><span>0{index+1}</span><p>{item.title}</p></li>)}</ol>}</section>
    {(course.slug==="nism-certify"||course.slug==="corpenta-funded")&&<aside className="notice-box course-claims-note">{course.slug==="nism-certify"?<p>The exam module and certification requirements are pending confirmation. Course completion does not itself confer NISM certification.</p>:<p>Funding is not guaranteed. Eligibility, evaluation criteria, provider terms, fees and funding conditions are pending confirmation.</p>}</aside>}
    <section className="course-enrollment-section" id="course-enrollment" aria-labelledby="enrollment-heading"><div className="course-enrollment-intro"><span className="eyebrow">ENROLLMENT</span><h2 id="enrollment-heading">{isMoneyCode?"Start your financial learning journey.":`Start learning with ${course.title}.`}</h2><p>Choose your course, complete payment, and submit your details. We’ll guide you through the next step.</p><ul><li>{course.duration_label||"Structured course"} of focused learning</li><li>Clear, accessible financial education</li><li>Course access after payment verification</li></ul><div className="course-enrollment-note"><LockKeyhole size={16}/><p>UPI screenshot payments remain pending until the academy confirms receipt of funds.</p></div></div><div className="course-enrollment-card">{enrollmentStatus==="active"?<div className="course-payment-state is-confirmed"><span className="course-payment-state-icon"><Check size={20}/></span><span className="eyebrow">PAYMENT VERIFIED</span><h3>Enrollment confirmed.</h3><p>Your payment was confirmed and course access is active.</p><Link className="course-state-link" href="/student/my-courses">Go to my courses <ArrowRight size={16}/></Link></div>:screenshotSubmitted?<div className="course-payment-state is-pending"><span className="course-payment-state-icon"><Check size={20}/></span><span className="eyebrow">ENROLLMENT SUBMITTED</span><h3>Payment pending verification.</h3><p>Your payment screenshot was received. The academy will activate course access after confirming the funds.</p><span className="course-pending-pill">PENDING REVIEW</span></div>:<>{paymentVerified&&<div className="course-payment-state is-pending"><span className="eyebrow">PAYMENT VERIFIED</span><h3>Enrollment activation in progress.</h3><p>Payment is confirmed. Course access will appear here once enrollment activation completes.</p></div>}{paymentFailed&&<div className="course-payment-state is-failed"><span className="eyebrow">PAYMENT NOT COMPLETED</span><p>Your previous payment was not confirmed. You can start a new payment below.</p></div>}{catalogEnrollmentAvailable&&course.price!==null?<><div className="course-enrollment-card-heading"><span className="eyebrow">{course.title}</span><span>{course.duration_label||"COURSE"}</span></div><div className="course-enrollment-fee"><span>One-time course fee</span><strong>{course.currency} {new Intl.NumberFormat("en-IN").format(Number(course.price))}</strong></div><CourseEnrollButton courseId={course.id} initialCustomer={{name:typeof user?.user_metadata?.full_name==="string"?user.user_metadata.full_name:"",email:user?.email||"",phone:typeof user?.user_metadata?.phone==="string"?user.user_metadata.phone:""}} initialUpiOrder={existingUpiOrder} razorpayAvailable={razorpayAvailable}/><p className="course-card-payment-note">UPI QR and screenshot upload are available. Payments activate after verification.</p></>:<div className="course-enroll-unavailable"><strong>{course.price===null?"Enrollment is temporarily unavailable":"Enrollment details are being prepared"}</strong><p>{course.price===null?"Contact our academy team for current availability and enrollment assistance.":"We’re preparing enrollment for this course. Please check back shortly or contact the academy."}</p><Link className="underlined-link" href="/contact">Contact the academy <LockKeyhole size={14}/></Link></div>}</>}</div></section>
    <section className="course-faq-section" aria-labelledby="course-faq-heading"><div className="course-section-heading"><span className="eyebrow">GOOD TO KNOW</span><h2 id="course-faq-heading">Frequently asked questions<span>.</span></h2></div><div className="course-faq-list"><details><summary>How long is the course?<span>+</span></summary><p>{course.duration_label?`${course.title} is a ${course.duration_label} program.`:"The course duration is shared during enrollment."}</p></details><details><summary>What is the course fee?<span>+</span></summary><p>{course.price!==null?`The one-time course fee is ${course.currency} ${new Intl.NumberFormat("en-IN").format(Number(course.price))}.`:"Please contact the academy for current course pricing."}</p></details><details><summary>How does payment work?<span>+</span></summary><p>Pay using the UPI QR shown during enrollment and upload your payment screenshot. Secure online checkout is also available when configured.</p></details><details><summary>When will course access be activated?<span>+</span></summary><p>For UPI payments, access is activated after the academy manually verifies receipt of funds. A screenshot submission alone does not confirm payment.</p></details><details><summary>How is my payment verified?<span>+</span></summary><p>The academy reviews the submitted receipt and confirms the payment against funds received. Your payment remains pending until that review is complete.</p></details></div></section>
    <section className="course-final-cta"><span className="eyebrow">CORPENTA GLOBAL · ACADEMY</span><h2>{isMoneyCode?"Your financial foundation starts here.":"Your learning journey starts here."}</h2><p>{isMoneyCode?"Take the first step towards understanding money and managing your finances better.":courseSummary}</p>{course.price!==null&&<Link href="#course-enrollment" className="course-final-cta-link">Enroll in {course.title} <span>— {course.currency} {new Intl.NumberFormat("en-IN").format(Number(course.price))}</span><ArrowUpRight size={18}/></Link>}</section>
  </main>;
}
