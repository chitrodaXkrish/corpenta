import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";

const COOKIE="corpenta_admin_session";
const SESSION_SECONDS=8*60*60;

function signature(expires:string){
  const secret=process.env.ADMIN_DASHBOARD_PASSWORD;
  return secret?createHmac("sha256",secret).update(`corpenta-admin-session:${expires}`).digest("hex"):null;
}

function validPassword(input:string){
  const expected=process.env.ADMIN_DASHBOARD_PASSWORD;
  if(!expected)return false;
  const inputHash=createHash("sha256").update(input).digest();
  const expectedHash=createHash("sha256").update(expected).digest();
  return timingSafeEqual(inputHash,expectedHash);
}

export function setAdminSession(response:NextResponse,password:string){
  if(!validPassword(password))return false;
  const expires=String(Math.floor(Date.now()/1000)+SESSION_SECONDS);
  const signed=signature(expires);
  if(!signed)return false;
  response.cookies.set(COOKIE,`${expires}.${signed}`,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:SESSION_SECONDS});
  return true;
}

export async function hasAdminSession(){
  const value=(await cookies()).get(COOKIE)?.value;
  if(!value)return false;
  const [expires,provided,extra]=value.split(".");
  if(!expires||!provided||extra||!/^\d+$/.test(expires)||Number(expires)<=Math.floor(Date.now()/1000))return false;
  const expected=signature(expires);
  if(!expected||provided.length!==expected.length)return false;
  return timingSafeEqual(Buffer.from(provided),Buffer.from(expected));
}

export async function requireAdmin(){
  if(!await hasAdminSession())redirect("/admin-login");
  const db=createAdminClient();
  if(!db)redirect("/admin-login?setup=1");
  return {db};
}

export async function requireAdminApi(){
  if(!await hasAdminSession())return {response:NextResponse.json({error:"Admin sign-in required."},{status:401})};
  const db=createAdminClient();
  if(!db)return {response:NextResponse.json({error:"Admin data service is not configured."},{status:503})};
  return {db};
}
