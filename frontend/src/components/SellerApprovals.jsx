import React,{useState,useEffect} from 'react';
import {base44} from '@/api/base44Client';
import {Button} from '@/components/ui/button';
import {toast} from 'sonner';
export default function SellerApprovals(){
 const [profiles,setProfiles]=useState([]);
 const load=()=>base44.entities.SellerProfile.list('-created_date',100).then(setProfiles).catch(e=>toast.error(e.message));
 useEffect(()=>{load();},[]);
 const decide=async(p,status)=>{try{await base44.entities.SellerProfile.update(p.id,{status});toast.success('Seller application '+status);load();}catch(e){toast.error(e.message);}};
 return <section className="bg-white rounded-xl border p-5 space-y-3"><h2 className="font-semibold">Seller approvals & verification</h2>{profiles.map(p=><div key={p.id} className="border-t pt-3 flex justify-between gap-4"><div><strong>{p.display_name}</strong><p className="text-sm text-gray-500">{p.country} · {p.tagline}</p><p className="text-sm">{p.bio}</p><p className="text-xs">Status: {p.status} · {p.is_verified?'Identity reviewed':'Identity not verified'}</p><p className="text-xs text-gray-500">User: {p.user_id}. Verify identity and payout eligibility before approval.</p></div><div className="flex gap-2 flex-wrap items-start">
 {p.status==='approved'&&<><select aria-label={'Seller level '+p.display_name} className="border rounded p-2 text-sm" value={p.level} onChange={async e=>{try{await base44.entities.SellerProfile.update(p.id,{level:e.target.value});load();}catch(err){toast.error(err.message);}}}>{['new','level_1','level_2','top_rated','pro'].map(level=><option key={level}>{level}</option>)}</select><Button size="sm" variant="outline" onClick={async()=>{try{await base44.entities.SellerProfile.update(p.id,{is_verified:!p.is_verified});load();}catch(err){toast.error(err.message);}}}>{p.is_verified?'Remove verification':'Confirm identity reviewed'}</Button><Button size="sm" variant="outline" onClick={()=>decide(p,'suspended')}>Suspend seller</Button></>}
 <Button size="sm" disabled={p.status==='approved'} onClick={()=>decide(p,'approved')}>Approve seller</Button><Button size="sm" variant="outline" onClick={()=>decide(p,'rejected')}>Reject</Button></div></div>)}</section>;
}
