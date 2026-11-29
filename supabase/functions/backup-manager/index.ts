import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const TABLES=["profiles","user_roles","visa_cases","visa_pipelines","visa_types","countries","case_documents","case_finances","case_notes","case_number_counters","appointments","companies","company_employees","company_employee_attachments","individual_customers","individual_customer_attachments","flight_pipelines","flight_tickets","document_requirements","document_types","payments","tasks","notifications","activity_logs","message_queue","message_templates","gemini_settings","pipedrive_settings","pipedrive_people","pipedrive_organizations","app_icon_settings","app_launcher_settings"];
const BUCKETS=["visa-case-documents","employee-passports","flight-tickets","company-logos"];
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
function toBase64(bytes:Uint8Array){let s="";for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s)}
function fromBase64(s:string){const raw=atob(s),out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return reply({error:"Authentication required"},401);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:u,error:ue}=await auth.auth.getUser(token);if(ue||!u.user)return reply({error:"Invalid session"},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:r}=await db.from("user_roles").select("role").eq("user_id",u.user.id).eq("role","admin").maybeSingle();
  const {data:p}=await db.from("profiles").select("is_active").eq("id",u.user.id).maybeSingle();
  if(!r||!p?.is_active)return reply({error:"Administrator access required"},403);
  const body=await req.json();
  if(body.action==="history"){
   const {data:events,error}=await db.from("backup_events").select("id,table_name,operation,row_id,changed_by,changed_at").order("changed_at",{ascending:false}).limit(150);if(error)throw error;
   const {data:files,error:fe}=await db.storage.from("system-backups").list("",{limit:100,sortBy:{column:"created_at",order:"desc"}});if(fe)throw fe;
   return reply({events:events||[],archives:(files||[]).filter(x=>x.name.endsWith(".json"))});
  }
  if(body.action==="snapshot"){
   const tables:Record<string,unknown[]>={};
   for(const name of TABLES){const {data,error}=await db.from(name).select("*");if(error)throw new Error("Export "+name+": "+error.message);tables[name]=data||[]}
   const files:Record<string,unknown[]>={};
   for(const bucket of BUCKETS){
    files[bucket]=[];
    const walk=async(prefix="")=>{let offset=0;while(true){
     const {data,error}=await db.storage.from(bucket).list(prefix,{limit:100,offset,sortBy:{column:"name",order:"asc"}});if(error)throw error;if(!data?.length)break;
     for(const item of data){const path=prefix?prefix+"/"+item.name:item.name;if(item.id===null){await walk(path);continue}
      const {data:file,error:fe}=await db.storage.from(bucket).download(path);if(fe)throw fe;
      (files[bucket] as unknown[]).push({path,contentType:item.metadata?.mimetype||"application/octet-stream",base64:toBase64(new Uint8Array(await file.arrayBuffer()))});
     }if(data.length<100)break;offset+=100;
    }};
    await walk();
   }
   const archive={format:"BLUELINE_VISA_BACKUP",version:1,createdAt:new Date().toISOString(),createdBy:u.user.email,tables,files};
   const filename="blue-line-visa-backup-"+new Date().toISOString().replace(/[:.]/g,"-")+".json";
   const blob=new Blob([JSON.stringify(archive)],{type:"application/json"});
   const {error}=await db.storage.from("system-backups").upload(filename,blob,{contentType:"application/json",upsert:false});if(error)throw error;
   return new Response(blob,{headers:{...cors,"Content-Type":"application/json",'Content-Disposition':'attachment; filename="'+filename+'"'}});
  }
  if(body.action==="restore"){
   const a=body.archive;if(!a||a.format!=="BLUELINE_VISA_BACKUP"||a.version!==1||!a.tables||!a.files)return reply({error:"Invalid backup archive"},400);
   const restored:Record<string,number>={};
   for(const name of [...TABLES].reverse()){const rows=a.tables[name];if(!Array.isArray(rows)||!rows.length){restored[name]=0;continue}
    const {error}=await db.from(name).upsert(rows);if(error)throw new Error("Restore "+name+": "+error.message);restored[name]=rows.length;
   }
   let count=0;
   for(const bucket of BUCKETS)for(const f of (Array.isArray(a.files[bucket])?a.files[bucket]:[])){
    const {error}=await db.storage.from(bucket).upload(f.path,fromBase64(f.base64),{contentType:f.contentType||"application/octet-stream",upsert:true});if(error)throw new Error("Restore file "+f.path+": "+error.message);count++;
   }
   return reply({ok:true,restored,files:count,mode:"merge"});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){console.error(e);return reply({error:e instanceof Error?e.message:"Backup failed"},500)}
});