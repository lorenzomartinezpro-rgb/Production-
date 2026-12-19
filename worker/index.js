const cors = (origin, env) => ({
  "Access-Control-Allow-Origin": origin && origin === (env.MAX_ORIGIN || "https://max-personal-9g4.pages.dev") ? origin : (env.MAX_ORIGIN || "https://max-personal-9g4.pages.dev"),
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin"
});
const json = (data,status=200,headers={}) => new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...headers}});
function authorized(request,env){const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");return !!env.MAX_PASSWORD&&token===env.MAX_PASSWORD;}
async function providerChat(provider,messages,env){
 const system=messages.find(m=>m.role==="system")?.content||"Tu es Max, assistant personnel. Réponds en français.";
 const history=messages.filter(m=>m.role!=="system");
 if(provider==="gemini"){
  if(!env.GOOGLE_API_KEY)throw new Error("Clé Google non configurée.");
  const model=env.GEMINI_MODEL||"gemini-2.5-flash";
  const contents=history.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(env.GOOGLE_API_KEY),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents,generationConfig:{temperature:0.2},tools:[{google_search:{}}]})});
  const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Erreur Google "+r.status);
  return {text:(j.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join(""),provider,sources:(j.candidates?.[0]?.groundingMetadata?.groundingChunks||[]).filter(x=>x.web).map(x=>({url:x.web.uri,title:x.web.title}))};
 }
 if(provider==="groq"){
  if(!env.GROQ_API_KEY)throw new Error("Clé Groq non configurée.");
  const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+env.GROQ_API_KEY},body:JSON.stringify({model:env.GROQ_MODEL||"openai/gpt-oss-120b",temperature:0.2,max_completion_tokens:8000,messages:[{role:"system",content:system},...history]})});
  const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Erreur Groq "+r.status);
  return {text:j.choices?.[0]?.message?.content||"",provider,sources:[]};
 }
 if(provider==="anthropic"){
  if(!env.ANTHROPIC_API_KEY)throw new Error("Clé Anthropic non configurée.");
  const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json","x-api-key":env.ANTHROPIC_API_KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify({model:env.CLAUDE_MODEL||"claude-sonnet-4-5",max_tokens:8000,system,messages:history.map(m=>({role:m.role,content:m.content})),tools:[{type:"web_search_20250305",name:"web_search",max_uses:5}]})});
  const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Erreur Anthropic "+r.status);
  const blocks=j.content||[];return {text:blocks.filter(b=>b.type==="text").map(b=>b.text).join("\n"),provider,sources:blocks.flatMap(b=>(b.citations||[]).filter(c=>c.url).map(c=>({url:c.url,title:c.title||c.url})))};
 }
 throw new Error("Moteur inconnu.");
}
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",headers=cors(origin,env);
 if(request.method==="OPTIONS")return new Response(null,{headers});
 const url=new URL(request.url);
 if(!url.pathname.startsWith("/api/"))return json({ok:true,name:"MAX API"},200,headers);
 // Diagnostic public : expose uniquement la présence des services, jamais les secrets.
 if(url.pathname==="/api/health")return json({ok:true,storage:!!env.DB,providers:{gemini:!!env.GOOGLE_API_KEY,groq:!!env.GROQ_API_KEY,anthropic:!!env.ANTHROPIC_API_KEY}},200,headers);
 if(!authorized(request,env))return json({error:"Accès refusé. Mot de passe MAX incorrect."},401,headers);
 try{
  if(url.pathname==="/api/health")return json({ok:true,storage:!!env.DB,providers:{gemini:!!env.GOOGLE_API_KEY,groq:!!env.GROQ_API_KEY,anthropic:!!env.ANTHROPIC_API_KEY}},200,headers);
  if(url.pathname==="/api/agents"&&request.method==="POST"){
   const body=await request.json();
   const question=String(body.question||"").trim();
   const context=String(body.system||"Tu es MAX, assistant personnel. Réponds en français.").slice(0,12000);
   const history=Array.isArray(body.history)?body.history.slice(-12).filter(m=>m&&["user","assistant"].includes(m.role)).map(m=>({role:m.role,content:String(m.content||"").slice(0,12000)})):[];
   if(!question)return json({error:"Question vide."},400,headers);
   const configured=["anthropic","gemini","groq"].filter(p=>p==="anthropic"?!!env.ANTHROPIC_API_KEY:p==="gemini"?!!env.GOOGLE_API_KEY:!!env.GROQ_API_KEY);
   if(!configured.length)return json({error:"Aucun moteur IA configuré côté serveur."},503,headers);
   const today=new Date().toISOString().slice(0,10);
   const tasks=[
    {name:"expert",role:"Expert technique",provider:configured.includes("anthropic")?"anthropic":configured[0],instruction:"Analyse le problème en profondeur. Pour les sujets français, distingue droit fiscal, comptabilité et droit social ; identifie les textes applicables, leur date d’entrée en vigueur, la doctrine BOFiP/URSSAF, la jurisprudence pertinente et les faits manquants. Priorise CGI, LPF, BOFiP, Légifrance et sources officielles. Ne fabrique aucune référence et indique ce qui doit être vérifié. Sépare les faits établis des hypothèses."},
    {name:"contradicteur",role:"Contradicteur indépendant",provider:configured.includes("gemini")?"gemini":configured[configured.length-1],instruction:"Cherche les erreurs et contre-arguments dans l’analyse. Examine exceptions, jurisprudence contraire, risques de requalification et limites. Si une source n’est pas vérifiable, signale-le."},
    {name:"reviseur",role:"Réviseur qualité",provider:configured.includes("groq")?"groq":configured[0],instruction:"Révise comme un associé de cabinet. Vérifie la cohérence logique, les hypothèses, les dates, les calculs et la distinction fiscal/comptable/social. Signale tout point non démontré."}
   ];
   const unique=[];const used=new Set();
   for(const t of tasks){if(!used.has(t.provider)){used.add(t.provider);unique.push(t)}}
   const outputs=await Promise.all(unique.map(async t=>{
    try{const r=await providerChat(t.provider,[{role:"system",content:context+"\n\nTu es "+t.role+". Date du jour : "+today+". "+t.instruction+" Réponds en français, de manière structurée et concise."},...history,{role:"user",content:question}],env);return {agent:t.name,role:t.role,provider:t.provider,text:r.text,sources:r.sources||[]}}
    catch(e){return {agent:t.name,role:t.role,provider:t.provider,error:e.message}}
   }));
   const successful=outputs.filter(x=>x.text);
   if(!successful.length)return json({error:"Les agents n’ont pas pu répondre.",agents:outputs},502,headers);
   const synthesisProvider=body.synthesisProvider&&configured.includes(body.synthesisProvider)?body.synthesisProvider:(configured.length>1?configured[configured.length-1]:configured[0]);
   const synthesisPrompt="Tu es le coordinateur de MAX. Date : "+today+". Synthétise les analyses des agents ci-dessous en français. Distingue convergences, désaccords, points à vérifier et conclusion provisoire. Ne transforme jamais une hypothèse en certitude. Ne crée aucune référence juridique. Pour une question juridique/fiscale française, indique explicitement les sources qui restent à vérifier et le degré de certitude.\n\nCONTEXTE MAX : "+context+"\n\nHISTORIQUE :\n"+history.map(m=>m.role+": "+m.content).join("\n")+"\n\nQUESTION : "+question+"\n\nANALYSES :\n"+successful.map(x=>"### "+x.role+" ("+x.provider+")\n"+x.text).join("\n\n");
   let synthesis;
   try{synthesis=await providerChat(synthesisProvider,[{role:"user",content:synthesisPrompt}],env)}
   catch(e){return json({agents:outputs,error:"Synthèse indisponible : "+e.message},502,headers)}
   return json({mode:"multi-agent",synthesis:synthesis.text,synthesisProvider,agents:outputs,sources:[...new Map([...successful.flatMap(x=>x.sources||[]),...(synthesis.sources||[])].map(s=>[s.url,s])).values()]},200,headers);
  }
  if(url.pathname==="/api/chat"&&request.method==="POST"){
   const body=await request.json(),messages=body.messages||[];if(!messages.length)return json({error:"Conversation vide."},400,headers);
   const providers=body.providers||[body.provider||"gemini"];
   const results=await Promise.all(providers.map(async p=>{try{return await providerChat(p,messages,env)}catch(e){return {provider:p,error:e.message}}}));
   return json({results},200,headers);
  }
  if(!env.DB)return json({error:"Base D1 non configurée."},503,headers);
  if(url.pathname==="/api/conversations"&&request.method==="GET"){
   const {results}=await env.DB.prepare("SELECT id,title,updated_at FROM conversations ORDER BY updated_at DESC LIMIT 100").all();return json({conversations:results},200,headers);
  }
  if(url.pathname==="/api/conversations"&&request.method==="POST"){
   const b=await request.json(),id=b.id||crypto.randomUUID(),now=new Date().toISOString();
   await env.DB.prepare("INSERT INTO conversations(id,title,updated_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,updated_at=excluded.updated_at").bind(id,(b.title||"Nouvelle conversation").slice(0,160),now).run();
   if(Array.isArray(b.messages)){await env.DB.prepare("DELETE FROM messages WHERE conversation_id=?").bind(id).run();for(const m of b.messages)await env.DB.prepare("INSERT INTO messages(conversation_id,role,content,created_at) VALUES(?,?,?,?)").bind(id,m.role,m.content,new Date().toISOString()).run();}
   return json({id,ok:true},200,headers);
  }
  const match=url.pathname.match(/^\/api\/conversations\/([a-f0-9-]+)$/i);
  if(match&&request.method==="GET"){const {results}=await env.DB.prepare("SELECT role,content,created_at FROM messages WHERE conversation_id=? ORDER BY id").bind(match[1]).all();return json({messages:results},200,headers);}
  return json({error:"Route inconnue."},404,headers);
 }catch(e){return json({error:e.message||"Erreur serveur."},500,headers);}
}};