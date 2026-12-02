import type {SupabaseClient} from "@supabase/supabase-js";
import {courseCatalog} from "@/lib/course-catalog";

export type AdminCourse={
  id:string;
  title:string;
  short_description:string;
  full_description:string;
  price:number|null;
  currency:string;
  duration_label:string|null;
  is_published:boolean;
};

/**
 * The checked-in catalogue is the source used by /courses. Match its entries
 * to Supabase IDs where possible, but never let stale placeholder rows become
 * visible in the admin workspace or enrollment course labels.
 */
export async function getAdminCourses(db:SupabaseClient):Promise<AdminCourse[]>{
  const {data}=await db.from("courses").select("id,slug").is("archived_at",null);
  const rows=(data??[]) as Array<{id:string;slug:string}>;

  return courseCatalog.map((course)=>{
    const row=rows.find((item)=>item.id===course.id||item.slug===course.slug);
    return {
      id:row?.id??course.id,
      title:course.title,
      short_description:course.tagline,
      full_description:[course.tagline,...course.outcomes.map((outcome)=>`• ${outcome}`)].join("\n"),
      price:course.price,
      currency:"INR",
      duration_label:course.duration,
      is_published:true,
    };
  });
}
