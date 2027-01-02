import Stripe from "https://esm.sh/stripe@17.7.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const stripe=new Stripe(Deno.env.get("STRIPE_SECRET_KEY")??"",{apiVersion:"2025-01-27.acacia"});
const supabaseUrl=Deno.env.get("SUPABASE_URL")??"",anonKey=Deno.env.get("SUPABASE_ANON_KEY")??"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",baseUrl=(Deno.env.get("APP_BASE_URL")??"").replace(/\/$/,"");
const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
function json(body:unknown,status=200,origin=""){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store","access-control-allow-origin":origin,"access-control-allow-headers":"authorization, apikey, content-type","access-control-allow-methods":"POST, OPTIONS","vary":"Origin"}})}
Deno.serve(async req=>{
 const origin=req.headers.get("origin")??"";
 if(req.method==="OPTIONS")return baseUrl&&origin===new URL(baseUrl).origin?json({},200,origin):new Response("Forbidden",{status:403});
 if(req.method!=="POST")return json({error:"Method not allowed"},405,origin);
 if(!baseUrl||origin!==new URL(baseUrl).origin)return json({error:"Origin not allowed"},403,origin);
 const token=(req.headers.get("authorization")??"").replace(/^Bearer\s+/i,"");
 if(!token)return json({error:"Sign in is required"},401,origin);
 const client=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await client.auth.getUser(token);
 if(error||!user)return json({error:"Invalid or expired session"},401,origin);
 const {data:sub,error:lookupError}=await admin.from("autopilot_subscriptions").select("stripe_customer_id").eq("owner_id",user.id).not("stripe_customer_id","is",null).order("updated_at",{ascending:false}).limit(1).maybeSingle();
 if(lookupError||!sub?.stripe_customer_id)return json({error:"No Stripe billing customer is linked to this account yet"},404,origin);
 try{const portal=await stripe.billingPortal.sessions.create({customer:sub.stripe_customer_id,return_url:baseUrl+"/?billing=returned"});return json({url:portal.url},200,origin)}
 catch(e){console.error("Billing portal creation failed",e);return json({error:"Unable to open billing portal"},502,origin)}
});
