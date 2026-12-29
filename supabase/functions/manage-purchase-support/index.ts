import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const url=Deno.env.get("SUPABASE_URL")??"",anon=Deno.env.get("SUPABASE_ANON_KEY")??"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={"access-control-allow-origin":"*","access-control-allow-headers":"authorization, x-client-info, apikey, content-type","access-control-allow-methods":"POST, OPTIONS","content-type":"application/json","cache-control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const valid=(v:unknown,min:number,max:number)=>typeof v==="string"&&v.trim().length>=min&&v.trim().length<=max;
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 if(!url||!anon||!service)return json({error:"Support service is not configured"},500);
 const auth=req.headers.get("authorization")??"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"Sign in is required"},401);
 const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await userClient.auth.getUser(token);
 const user=authData?.user,email=user?.email?.trim().toLowerCase();
 if(authError||!user||!email)return json({error:"Valid sign-in is required"},401);
 let body:any;try{const raw=await req.text();if(raw.length>12000)return json({error:"Request is too large"},413);body=JSON.parse(raw)}catch{return json({error:"Invalid request body"},400)}
 if(body.action==="buyer_create"){
  const sid=body.checkout_session_id,kind=body.case_type;
  if(typeof sid!=="string"||!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid))return json({error:"A valid checkout reference is required"},400);
  if(!["product_question","refund_request","access_issue"].includes(kind))return json({error:"Invalid request type"},400);
  if(!valid(body.subject,3,120)||!valid(body.message,5,3000))return json({error:"Subject or message length is invalid"},400);
  const {data:ent,error}=await db.from("purchase_entitlements").select("owner_id,workspace_id,product_key,product_name,customer_email").eq("stripe_checkout_session_id",sid).eq("customer_email",email).maybeSingle();
  if(error||!ent)return json({error:"This signed-in email is not associated with an eligible order"},403);
  const {data:row,error:insertError}=await db.from("purchase_support_cases").insert({stripe_checkout_session_id:sid,owner_id:ent.owner_id,workspace_id:ent.workspace_id,customer_email:email,product_key:ent.product_key,product_name:ent.product_name,case_type:kind,subject:body.subject.trim(),message:body.message.trim()}).select("id,status,created_at").single();
  if(insertError)return json({error:"Could not create support request"},500);
  return json({case:row,created:true});
 }
 if(body.action==="seller_list"){
  const {data,error}=await db.from("purchase_support_cases").select("id,stripe_checkout_session_id,customer_email,product_key,product_name,case_type,subject,message,status,created_at,updated_at").eq("owner_id",user.id).order("created_at",{ascending:false}).limit(100);
  if(error)return json({error:"Could not load support queue"},500);
  return json({cases:data??[]});
 }
 if(body.action==="seller_update"){
  const id=body.case_id,status=body.status;
  if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id)||!["open","in_progress","resolved","closed"].includes(status))return json({error:"Invalid case update"},400);
  const {data,error}=await db.from("purchase_support_cases").update({status,updated_at:new Date().toISOString()}).eq("id",id).eq("owner_id",user.id).select("id,status").maybeSingle();
  if(error)return json({error:"Could not update case"},500);
  if(!data)return json({error:"Support case not found for this seller"},404);
  return json({case:data,updated:true});
 }
 return json({error:"Unsupported action"},400);
});
