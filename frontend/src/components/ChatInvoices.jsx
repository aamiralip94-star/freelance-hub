import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {base44} from '@/api/base44Client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {toast} from 'sonner';
export default function ChatInvoices({conversation,user}){
 const [invoices,setInvoices]=useState([]),[gigs,setGigs]=useState([]),[open,setOpen]=useState(false),[busy,setBusy]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const [form,setForm]=useState({gigId:'',title:'',amount:'',deliveryDays:3});
 const load=()=>base44.api.getInvoices(conversation.id).then(setInvoices).catch(()=>{});
 useEffect(()=>{let live=true;const refresh=()=>base44.api.getInvoices(conversation.id).then(x=>{if(live)setInvoices(x);}).catch(()=>{});refresh();const t=setInterval(refresh,10000);if(user?.is_seller)base44.entities.Gig.filter({seller_id:user.id}).then(setGigs).catch(()=>{});return()=>{live=false;clearInterval(t);};},[conversation.id,user?.id]);
 const action=async(fn)=>{if(busy)return;setBusy(true);try{await fn();load();}catch(err){toast.error(err.message);}finally{setBusy(false);}};
 return <div className="border-t px-4 py-2 space-y-2 max-h-64 overflow-y-auto">
 {invoices.length>0&&<Button size="sm" variant="ghost" onClick={()=>setExpanded(!expanded)}>{expanded?'Hide invoice history':'Show invoices ('+invoices.length+')'}</Button>}
 {(expanded?invoices:invoices.filter(i=>i.buyer_id===user?.id&&['offered','accepted'].includes(i.status))).map(i=><div key={i.id} className="rounded-lg border p-3 text-sm"><div className="flex justify-between gap-3"><strong>{i.title}</strong><span>USD {i.price.toFixed(2)}</span></div><p className="text-xs text-gray-500">{i.status} · Total with fee: ${i.total_amount.toFixed(2)} · {i.delivery_days} days</p>
 {i.buyer_id===user?.id&&i.status==='offered'&&<Button size="sm" disabled={busy} onClick={()=>action(()=>base44.api.acceptInvoice(i.id))}>Accept agreed price</Button>}
 {i.buyer_id===user?.id&&i.status==='accepted'&&<Link className="text-primary underline" to={'/checkout?invoice='+i.id}>Pay invoice securely</Link>}
 {i.status==='paid'&&<Link className="text-primary underline" to={'/orders/'+i.order_id}>View paid order</Link>}
 </div>)}
 {user?.is_seller&&<Button size="sm" variant="outline" onClick={()=>setOpen(!open)}>Send invoice</Button>}
 {open&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();action(async()=>{await base44.api.createInvoice(conversation.id,form);setOpen(false);});}}>
 <select aria-label="Invoice service" className="border rounded-md p-2 w-full" required value={form.gigId} onChange={e=>setForm({...form,gigId:e.target.value})}><option value="">Select your service</option>{gigs.filter(g=>['published','featured'].includes(g.status)).map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select>
 <Input aria-label="Invoice title" placeholder="Invoice title" required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
 <div className="flex gap-2"><Input aria-label="Invoice amount USD" placeholder="USD amount" type="number" min="1" max="10000" step="0.01" required value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/><Input aria-label="Delivery days" type="number" min="1" max="90" value={form.deliveryDays} onChange={e=>setForm({...form,deliveryDays:e.target.value})}/><Button disabled={busy} type="submit">Send</Button></div>
 </form>}
 </div>;
}
