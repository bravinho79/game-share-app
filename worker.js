// Cloudflare Worker: TheGamesDB. API key almacenada como secret TGDB_API_KEY.
// Restringe los orígenes de navegador a la web de GameShare.
const ALLOWED_ORIGIN='https://gameshareapp.web.app';
export default {
 async fetch(request,env){
  const origin=request.headers.get('Origin');
  const headers={
   'Access-Control-Allow-Origin':ALLOWED_ORIGIN,
   'Access-Control-Allow-Methods':'GET, OPTIONS',
   'Access-Control-Allow-Headers':'Content-Type',
   'Vary':'Origin',
   'Content-Type':'application/json; charset=utf-8',
   'X-Content-Type-Options':'nosniff'
  };
  const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers});
  if(origin&&origin!==ALLOWED_ORIGIN)return reply({error:'Origin no permitido'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='GET')return reply({error:'Método no permitido'},405);
  const url=new URL(request.url);
  const name=(url.searchParams.get('name')||'').trim();
  if(name.length<2||name.length>120)return reply({error:'Nombre inválido'},400);
  if(!env.TGDB_API_KEY)return reply({error:'Falta configurar TGDB_API_KEY'},503);
  const api=new URL('https://api.thegamesdb.net/v1.1/Games/ByGameName');
  api.searchParams.set('apikey',env.TGDB_API_KEY);
  api.searchParams.set('name',name);
  api.searchParams.set('include','boxart,platform');
  try{
   const upstream=await fetch(api.toString(),{headers:{Accept:'application/json'},cf:{cacheTtl:3600,cacheEverything:true}});
   if(!upstream.ok)return reply({error:'TheGamesDB HTTP '+upstream.status},502);
   const data=await upstream.json();
   return reply(data);
  }catch(e){return reply({error:'Error al consultar TheGamesDB'},502)}
 }
};
