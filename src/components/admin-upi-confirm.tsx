"use client";
import {useState} from "react";
export function AdminUpiConfirm({paymentId}:{paymentId:string}){
  const[busy,setBusy]=useState(false);const[message,setMessage]=useState("");
  async function confirm(){if(!window.confirm("Confirm that funds have been received and activate this enrollment?"))return;setBusy(true);setMessage("");try{const response=await fetch(`/api/admin/payments/${paymentId}/confirm`,{method:"POST"});const data=await response.json() as {error?:string;notificationsSent?:boolean};if(!response.ok)throw new Error(data.error||"Unable to confirm payment.");setMessage(data.notificationsSent?"Payment verified; enrollment activated and emails sent.":"Payment verified and enrollment activated. Email delivery may be delayed.");window.location.reload()}catch(error){setMessage(error instanceof Error?error.message:"Unable to confirm payment.")}finally{setBusy(false)}}
  return <div className="admin-upi-confirm"><button type="button" className="button button-dark" disabled={busy} onClick={confirm}>{busy?"Confirming…":"Confirm funds received"}</button>{message&&<small role="status">{message}</small>}</div>
}
