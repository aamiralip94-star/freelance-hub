import React,{useState} from 'react';
import {base44} from '@/api/base44Client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {toast} from 'sonner';
export default function EmailVerification({user,onVerified}){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
 if(!user||user.emailVerified||done)return null;
 const perform=async(fn)=>{setBusy(true);try{await fn();}catch(e){toast.error(e.message);}finally{setBusy(false);}};
 return <section className="border rounded-lg p-4 space-y-2 mb-5 text-left"><h2 className="font-semibold">Verify your email</h2><p className="text-sm text-gray-500">Confirm your email address before purchasing, adding funds or applying as a seller. If no code arrives, use Send verification code; the platform owner must configure real email delivery.</p><Button size="sm" variant="outline" disabled={busy} onClick={()=>perform(async()=>{await base44.auth.resendOtp(user.email);toast.success('Verification code sent');})}>Send verification code</Button><div className="flex gap-2"><Input aria-label="Email verification code" placeholder="6-digit code" value={code} onChange={e=>setCode(e.target.value)} maxLength={6}/><Button disabled={busy||code.length!==6} onClick={()=>perform(async()=>{await base44.auth.verifyOtp({email:user.email,otpCode:code});setDone(true);toast.success('Email verified');onVerified?.();})}>Verify</Button></div></section>;
}
