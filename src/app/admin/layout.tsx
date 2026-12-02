import type {Metadata} from "next";
import {AdminShell} from "@/components/admin-shell";
import {requireAdmin} from "@/lib/admin";
export const metadata:Metadata={title:"Admin dashboard",robots:{index:false,follow:false,googleBot:{index:false,follow:false}}};
export default async function AdminLayout({children}:{children:React.ReactNode}){const {user}=await requireAdmin();return <AdminShell adminEmail={user.email??undefined}>{children}</AdminShell>;}
