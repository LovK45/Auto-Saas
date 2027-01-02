import Stripe from "https://esm.sh/stripe@17.7.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", { apiVersion: "2025-01-27.acacia" });
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const baseUrl = (Deno.env.get("APP_BASE_URL") ?? "").replace(/\/$/, "");
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

function json(body: unknown, status = 200, origin = "") {
  return new Response(JSON.stringify(body), { status, headers: {
    "content-type":"application/json", "cache-control":"no-store",
    "access-control-allow-origin":origin, "access-control-allow-headers":"authorization, apikey, content-type",
    "access-control-allow-methods":"POST, OPTIONS", "vary":"Origin"
  }});
}
Deno.serve(async req => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") return baseUrl && origin === new URL(baseUrl).origin ? json({},200,origin) : new Response("Forbidden",{status:403});
  if (req.method !== "POST") return json({error:"Method not allowed"},405,origin);
  if (!baseUrl || origin !== new URL(baseUrl).origin) return json({error:"Origin not allowed"},403,origin);
  if (!supabaseUrl || !anonKey || !serviceKey || !Deno.env.get("STRIPE_SECRET_KEY")) return json({error:"Subscription billing is not configured"},500,origin);
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i,"");
  if (!token) return json({error:"Sign in is required"},401,origin);
  const userClient = createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await userClient.auth.getUser(token);
  if(authError || !user) return json({error:"Invalid or expired session"},401,origin);
  let input:{plan_key?:string;billing_interval?:string};
  try{input=await req.json()}catch{return json({error:"Invalid JSON"},400,origin)}
  const plan=input.plan_key, interval=input.billing_interval;
  if(!["pro","business"].includes(plan ?? "") || !["month","year"].includes(interval ?? "")) return json({error:"Choose a valid plan and billing interval"},400,origin);
  const {data:planRow,error:planError}=await admin.from("autopilot_plan_prices").select("*").eq("plan_key",plan).eq("active",true).maybeSingle();
  if(planError || !planRow) return json({error:"This plan is not yet enabled. Configure its Stripe Price ID first."},409,origin);
  const priceId=interval==="year"?planRow.stripe_annual_price_id:planRow.stripe_monthly_price_id;
  if(!priceId) return json({error:"The selected billing interval has no configured Stripe Price ID"},409,origin);
  try {
    const {data:existing}=await admin.from("autopilot_subscriptions").select("stripe_customer_id,status").eq("owner_id",user.id).in("status",["active","trialing","past_due","unpaid","incomplete"]).maybeSingle();
    if(existing?.stripe_customer_id && ["active","trialing","past_due"].includes(existing.status)) return json({error:"An active subscription already exists. Use Manage billing to change your plan."},409,origin);
    const session=await stripe.checkout.sessions.create({
      mode:"subscription",
      line_items:[{price:priceId,quantity:1}],
      customer:existing?.stripe_customer_id || undefined,
      customer_email:existing?.stripe_customer_id ? undefined : user.email,
      client_reference_id:user.id,
      metadata:{owner_id:user.id,plan_key:plan,billing_interval:interval},
      subscription_data:{metadata:{owner_id:user.id,plan_key:plan,billing_interval:interval}},
      success_url:baseUrl+"/?billing=success&session_id={CHECKOUT_SESSION_ID}",
      cancel_url:baseUrl+"/?billing=cancelled"
    });
    if(!session.url) return json({error:"Stripe did not return a Checkout URL"},502,origin);
    return json({checkout_url:session.url},200,origin);
  } catch(error) {
    console.error("Platform subscription Checkout failed",error);
    return json({error:"Unable to create subscription Checkout session"},502,origin);
  }
});
