import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const url=Deno.env.get("SUPABASE_URL")??"",anon=Deno.env.get("SUPABASE_ANON_KEY")??"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={"access-control-allow-origin":"*","access-control-allow-headers":"authorization, x-client-info, apikey, content-type","access-control-allow-methods":"POST, OPTIONS","content-type":"application/json","cache-control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 if(!url||!anon||!service)return json({error:"Dispute service is not configured"},500);
 const auth=req.headers.get("authorization")??"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"Seller sign-in is required"},401);
 const client=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error:authError}=await client.auth.getUser(token),user=data?.user;
 if(authError||!user)return json({error:"Valid seller session required"},401);
 let body:any;try{const raw=await req.text();if(raw.length>12000)return json({error:"Request too large"},413);body=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}
 if(body.action==="seller_list"){
  const {data:rows,error}=await db.from("stripe_disputes").select("id,stripe_dispute_id,stripe_checkout_session_id,product_key,customer_email,amount,currency,reason,status,evidence_due_by,evidence_submitted,is_charge_refundable,evidence_draft,seller_notes,stripe_created_at,updated_at").eq("owner_id",user.id).order("evidence_due_by",{ascending:true,nullsFirst:false}).limit(100);
  if(error)return json({error:"Could not load disputes"},500);
  return json({disputes:rows??[]});
 }
 if(body.action==="seller_save_draft"){
  const id=body.dispute_id,draft=body.evidence_draft,notes=body.seller_notes??"";
  if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id)||!draft||typeof draft!=="object"||Array.isArray(draft)||JSON.stringify(draft).length>8000||typeof notes!=="string"||notes.length>3000)return json({error:"Invalid evidence draft"},400);
  const {data:row,error}=await db.from("stripe_disputes").update({evidence_draft:draft,seller_notes:notes,updated_at:new Date().toISOString()}).eq("id",id).eq("owner_id",user.id).select("id,updated_at").maybeSingle();
  if(error)return json({error:"Could not save evidence draft"},500);
  if(!row)return json({error:"Dispute not found for this seller"},404);
  return json({saved:true,updated_at:row.updated_at});
 }
 return json({error:"Unsupported action"},400);
});
