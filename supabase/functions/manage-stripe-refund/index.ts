import Stripe from "https://esm.sh/stripe@17.7.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const secret=Deno.env.get("STRIPE_SECRET_KEY")??"",url=Deno.env.get("SUPABASE_URL")??"",anon=Deno.env.get("SUPABASE_ANON_KEY")??"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",base=(Deno.env.get("APP_BASE_URL")??"").replace(/\/$/,"");
const stripe=new Stripe(secret,{apiVersion:"2025-01-27.acacia"});
const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const json=(body:unknown,status=200,origin="")=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store","access-control-allow-origin":origin,"access-control-allow-headers":"authorization, apikey, content-type","access-control-allow-methods":"POST, OPTIONS","vary":"Origin"}});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")??"";
 if(req.method==="OPTIONS")return base&&origin===new URL(base).origin?json({},200,origin):new Response("Forbidden",{status:403});
 if(req.method!=="POST")return json({error:"Method not allowed"},405,origin);
 if(!secret||!url||!anon||!service||!base)return json({error:"Refund service is not configured"},500,origin);
 if(origin!==new URL(base).origin)return json({error:"Origin not allowed"},403,origin);
 const auth=req.headers.get("authorization")??"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"Seller sign-in is required"},401,origin);
 const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await userClient.auth.getUser(token),user=authData?.user;
 if(authError||!user)return json({error:"Invalid or expired seller session"},401,origin);
 let input:any;try{const raw=await req.text();if(raw.length>5000)return json({error:"Request too large"},413,origin);input=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400,origin)}
 if(input.action==="seller_list"){
  const {data:operations,error}=await db.from("stripe_refund_operations").select("id,stripe_checkout_session_id,stripe_refund_id,amount,currency,reason,status,failure_code,created_at,updated_at").eq("owner_id",user.id).order("created_at",{ascending:false}).limit(100);
  if(error)return json({error:"Could not load refund operations"},500,origin);
  return json({operations:operations??[]},200,origin);
 }
 const sid=input.checkout_session_id,key=input.idempotency_key,reason=input.reason??"requested_by_customer";
 if(typeof sid!=="string"||!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid)||typeof key!=="string"||!/^[0-9a-f-]{36}$/i.test(key)||!["requested_by_customer","duplicate","fraudulent"].includes(reason))return json({error:"Invalid refund request"},400,origin);
 const {data:prior,error:priorError}=await db.from("stripe_refund_operations").select("stripe_refund_id,status,amount,currency").eq("idempotency_key",key).maybeSingle();
 if(priorError)return json({error:"Could not check refund idempotency"},500,origin);
 if(prior)return json({refund:prior,replayed:true},200,origin);
 const {data:purchase,error:purchaseError}=await db.from("purchases").select("owner_id,workspace_id,stripe_payment_intent_id,amount_total,amount_refunded,currency,payment_status").eq("stripe_checkout_session_id",sid).eq("owner_id",user.id).maybeSingle();
 if(purchaseError||!purchase)return json({error:"Order not found for this seller"},404,origin);
 if(!purchase.stripe_payment_intent_id||!["paid","partially_refunded"].includes(purchase.payment_status))return json({error:"Only paid, not-fully-refunded orders can be refunded"},409,origin);
 const remaining=Number(purchase.amount_total||0)-Number(purchase.amount_refunded||0);
 if(!Number.isSafeInteger(remaining)||remaining<=0)return json({error:"No refundable balance remains"},409,origin);
 const reservation={idempotency_key:key,owner_id:user.id,workspace_id:purchase.workspace_id,stripe_checkout_session_id:sid,stripe_payment_intent_id:purchase.stripe_payment_intent_id,amount:remaining,currency:String(purchase.currency||"usd").toLowerCase(),reason,status:"processing"};
 const {error:reserveError}=await db.from("stripe_refund_operations").insert(reservation);
 if(reserveError)return json({error:"A refund operation is already active or could not be reserved. Check Stripe and refresh before retrying."},409,origin);
 let refund:Stripe.Refund;
 try{
  refund=await stripe.refunds.create({payment_intent:purchase.stripe_payment_intent_id,amount:remaining,reason},{idempotencyKey:"seller-refund-"+key});
 }catch(error){
  const message=error instanceof Stripe.errors.StripeError?error.code??"stripe_error":"refund_error";
  await db.from("stripe_refund_operations").update({status:"failed",failure_code:message,updated_at:new Date().toISOString()}).eq("idempotency_key",key);
  console.error("Seller refund failed",error);
  return json({error:"Stripe could not process this refund. Review the order in Stripe before retrying.",failure_code:message},502,origin);
 }
 const state=refund.status==="succeeded"?"succeeded":refund.status==="pending"?"pending":"processing";
 const {error:updateError}=await db.from("stripe_refund_operations").update({stripe_refund_id:refund.id,status:state,updated_at:new Date().toISOString()}).eq("idempotency_key",key);
 if(updateError){console.error("Stripe refund created but audit update failed",refund.id,updateError);return json({refund:{stripe_refund_id:refund.id,status:"processing",amount:refund.amount,currency:refund.currency},accepted:true,reconciliation_required:true},202,origin)}
 return json({refund:{stripe_refund_id:refund.id,status:state,amount:refund.amount,currency:refund.currency},accepted:true,webhook_reconciliation_pending:true},200,origin);
});
