(()=>{'use strict';
const KEY='autopilot-growth-os-v1';
const $=id=>document.getElementById(id);
const note=t=>{const el=$('toast');if(el){el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2600)}};
const config=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}').settings||{}}catch{return {}}};
let client=null,user=null,subscription=null,interval='month';
const status=t=>{const el=$('billingStatus');if(el)el.textContent=t};
function render(){
 const el=$('billingCurrent');if(!el)return;
 if(!user){el.textContent='Sign in to view your plan and billing status.';return}
 if(!subscription){el.textContent='No paid subscription found. You are on the Free plan.';return}
 const end=subscription.current_period_end?new Date(subscription.current_period_end).toLocaleDateString():'—';
 el.textContent=subscription.plan_key.toUpperCase()+' · '+subscription.status.replaceAll('_',' ')+' · '+(subscription.billing_interval==='year'?'Annual':'Monthly')+' · '+(subscription.cancel_at_period_end?'Cancels':'Renews')+' '+end;
}
async function refresh(){
 if(!client||!user){subscription=null;render();return}
 const {data,error}=await client.from('autopilot_subscriptions').select('plan_key,billing_interval,status,current_period_end,cancel_at_period_end').eq('owner_id',user.id).order('updated_at',{ascending:false}).limit(1).maybeSingle();
 if(error){status('Could not load billing status. Apply the subscription migration and check Supabase access.');return}
 subscription=data||null;render();
}
async function connect(){
 const c=config();if(!c.supabaseUrl||!c.supabaseAnonKey||!window.supabase)return;
 client=window.supabase.createClient(c.supabaseUrl,c.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 const {data}=await client.auth.getSession();user=data.session?.user||null;
 client.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;refresh()});
 status(user?'Billing account connected.':'Sign in above to manage a subscription.');
 await refresh();
}
$('billingInterval')?.addEventListener('change',e=>{interval=e.target.value==='year'?'year':'month';document.querySelectorAll('[data-billing-price]').forEach(el=>{el.textContent=el.dataset[interval]})});
document.querySelectorAll('[data-subscribe-plan]').forEach(button=>button.addEventListener('click',async()=>{
 if(!client||!user){note('Connect Supabase and sign in first.');return}
 if(button.disabled)return;button.disabled=true;status('Opening secure Stripe Checkout…');
 try{
  const {data,error}=await client.functions.invoke('create-platform-subscription',{body:{plan_key:button.dataset.subscribePlan,billing_interval:interval}});
  if(error)throw error;if(!data?.checkout_url)throw new Error(data?.error||'Checkout URL was not returned.');
  location.assign(data.checkout_url);
 }catch(e){status(e?.message||'Subscription Checkout is not configured.');note('Could not start subscription.')}finally{button.disabled=false}
}));
$('manageBilling')?.addEventListener('click',async()=>{
 if(!client||!user)return note('Connect Supabase and sign in first.');
 const b=$('manageBilling');b.disabled=true;status('Opening Stripe billing portal…');
 try{const {data,error}=await client.functions.invoke('create-billing-portal',{body:{}});if(error)throw error;if(!data?.url)throw new Error(data?.error||'Billing portal is not available.');location.assign(data.url)}
 catch(e){status(e?.message||'Billing portal is not configured.');note('Could not open billing portal.')}finally{b.disabled=false}
});
$('refreshBilling')?.addEventListener('click',refresh);
const result=new URLSearchParams(location.search).get('billing');
if(result==='success')status('Checkout returned. Stripe webhook confirmation is still being processed; refresh in a moment.');
if(result==='cancelled')status('Checkout was cancelled. Your existing plan was not changed.');
if(result==='returned')status('Returned from the billing portal. Refresh to see the latest subscription state.');
connect();
})();