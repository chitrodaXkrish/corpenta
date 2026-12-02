import {requireAdmin} from "@/lib/admin";
import {AdminCourseEditor} from "@/components/admin-course-editor";
import {getAdminCourses} from "@/lib/admin-courses";
export default async function AdminCourses(){const {db}=await requireAdmin();const courses=await getAdminCourses(db);return <main className="page-main admin-page"><header className="admin-page-heading"><div><span className="admin-eyebrow">ACADEMY MANAGEMENT</span><h1>Courses &amp; CMS</h1><p>Manage the same confirmed courses shown on the public /courses page.</p></div></header><AdminCourseEditor courses={courses}/></main>}
