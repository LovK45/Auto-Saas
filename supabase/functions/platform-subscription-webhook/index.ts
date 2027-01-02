import Stripe from "https://esm.sh/stripe@17.7.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const stripe=new Stripe(Deno.env.get("STRIPE_SECRET_KEY")??"",{apiVersion:"2025-01-27.acacia"});
const cryptoProvider=Stripe.createSubtleCryptoProvider();
const url=Deno.env.get("SUPABASE_URL")??"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",secret=Deno.env.get("STRIPE_PLATFORM_SUBSCRIPTION_WEBHOOK_SECRET")??"";
const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
function json(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}})}
async function syncSubscription(sub:Stripe.Subscription){
 const ownerId=sub.metadata?.owner_id;
 if(!ownerId)return;
 const customerId=typeof sub.customer==="string"?sub.customer:sub.customer.id;
 const item=sub.items.data[0];
 const priceId=item?.price.id??"";
 const {data:plan}=await db.from("autopilot_plan_prices").select("plan_key,stripe_monthly_price_id,stripe_annual_price_id").or("stripe_monthly_price_id.eq."+priceId+",stripe_annual_price_id.eq."+priceId).maybeSingle();
 const planKey=sub.metadata?.plan_key??plan?.plan_key;
 if(!planKey || !["pro","business"].includes(planKey))throw new Error("Subscription has no recognized plan metadata");
 const interval=(sub.metadata?.billing_interval??(item?.price.recurring?.interval==="year"?"year":"month")) as "month"|"year";
 const {error}=await db.from("autopilot_subscriptions").upsert({
  owner_id:ownerId,stripe_customer_id:customerId,stripe_subscription_id:sub.id,plan_key:planKey,billing_interval:interval,status:sub.status,
  current_period_start:item?.current_period_start?new Date(item.current_period_start*1000).toISOString():null,
  current_period_end:item?.current_period_end?new Date(item.current_period_end*1000).toISOString():null,
  cancel_at_period_end:sub.cancel_at_period_end,canceled_at:sub.canceled_at?new Date(sub.canceled_at*1000).toISOString():null,
  trial_end:sub.trial_end?new Date(sub.trial_end*1000).toISOString():null,
  latest_invoice_id:typeof sub.latest_invoice==="string"?sub.latest_invoice:sub.latest_invoice?.id??null,updated_at:new Date().toISOString()
 },{onConflict:"stripe_subscription_id"});
 if(error)throw error;
}
Deno.serve(async req=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 if(!secret||!url||!serviceKey||!Deno.env.get("STRIPE_SECRET_KEY"))return json({error:"Webhook is not configured"},500);
 const signature=req.headers.get("stripe-signature");if(!signature)return json({error:"Missing signature"},400);
 let event:Stripe.Event;
 try{event=await stripe.webhooks.constructEventAsync(await req.text(),signature,secret,undefined,cryptoProvider)}
 catch(e){console.error("Subscription webhook signature failed",e);return json({error:"Invalid signature"},400)}
 const supported=["checkout.session.completed","customer.subscription.created","customer.subscription.updated","customer.subscription.deleted","invoice.payment_failed","invoice.payment_succeeded"];
 if(!supported.includes(event.type))return json({received:true,ignored:true});
 const {error:reserve}=await db.from("autopilot_subscription_webhook_events").insert({stripe_event_id:event.id,event_type:event.type,processing_status:"processing"});
 if(reserve){if(reserve.code==="23505")return json({received:true,duplicate:true});return json({error:"Could not reserve event"},500)}
 try{
  if(event.type==="checkout.session.completed"){
   const session=event.data.object as Stripe.Checkout.Session;
   if(session.mode==="subscription" && session.subscription){
    const subId=typeof session.subscription==="string"?session.subscription:session.subscription.id;
    const sub=await stripe.subscriptions.retrieve(subId);
    await syncSubscription(sub);
    const {error}=await db.from("autopilot_subscriptions").update({stripe_checkout_session_id:session.id,updated_at:new Date().toISOString()}).eq("stripe_subscription_id",subId);
    if(error)throw error;
   }
  }else if(event.type.startsWith("customer.subscription.")){
   await syncSubscription(event.data.object as Stripe.Subscription);
  }else if(event.type.startsWith("invoice.")){
   const invoice=event.data.object as Stripe.Invoice;
   const subId=typeof invoice.subscription==="string"?invoice.subscription:invoice.subscription?.id;
   if(subId){
    const sub=await stripe.subscriptions.retrieve(subId);
    await syncSubscription(sub);
   }
  }
  const {error:done}=await db.from("autopilot_subscription_webhook_events").update({processing_status:"processed",processed_at:new Date().toISOString()}).eq("stripe_event_id",event.id);
  if(done)throw done;
  return json({received:true});
 }catch(e){await db.from("autopilot_subscription_webhook_events").delete().eq("stripe_event_id",event.id);console.error("Subscription webhook processing failed",e);return json({error:"Processing failed; Stripe may retry"},500)}
});
