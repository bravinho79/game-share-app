import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,onAuthStateChanged,signOut,signInWithEmailAndPassword,createUserWithEmailAndPassword} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,collection,doc,addDoc,setDoc,getDoc,updateDoc,deleteDoc,onSnapshot,query,orderBy,limit,where,serverTimestamp,runTransaction,writeBatch} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {firebaseConfig, creatorUid} from './firebase-config.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Date().toISOString().slice(0,10);let auth,db,functions,user=null,games=[],history=[],messages=[],unsubs=[],accessUnsub=null,selected=null,onlyMine=false,profile=null,isAdmin=false,active=false,adminUnsubs=[],members=[],requests=[],invites=[],avatarData='',avatarUnsub=null,dailyScores=[],tradeRequests=[];
const configured=!firebaseConfig.apiKey.includes('PEGA_AQUI')&&!firebaseConfig.projectId.includes('TU_PROYECTO');
let toastTimer;function toast(s){const el=$('#toast');el.textContent=s;el.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add('hidden'),4500);const d=document.querySelector('dialog[open]');if(d){let notice=d.querySelector('.dialog-notice');if(!notice){notice=document.createElement('p');notice.className='dialog-notice';notice.setAttribute('role','status');d.append(notice)}notice.textContent=s;}}
function error(e){console.error(e);const msg=e?.code==='permission-denied'?'Firebase ha rechazado el cambio: comprueba los permisos y las reglas.':'Error: '+(e?.message||e);toast(msg);const d=document.querySelector('dialog[open]');if(d){let el=d.querySelector('.form-error');if(!el){el=document.createElement('p');el.className='form-error';el.setAttribute('role','alert');d.append(el)}el.textContent=msg}}
function defaultProfile(u,code){return {displayName:(u.email?.split('@')[0]||'Jugador').slice(0,45),avatar:(u.photoURL||'').slice(0,800),bio:'',accent:'violet',joinedAt:serverTimestamp(),inviteCode:code,disabled:false,points:0,lastReward:''}}
function stopData(){stopExtras();resetBackground();resetAnnouncement();if(avatarUnsub){avatarUnsub();avatarUnsub=null}avatarData='';unsubs.forEach(f=>f());unsubs=[];adminUnsubs.forEach(f=>f());adminUnsubs=[];games=[];history=[];messages=[];members=[];dailyScores=[];tradeRequests=[];requests=[];invites=[],avatarData='',avatarUnsub=null;active=false;render();renderChat()}
function startData(){if(unsubs.length||!siteReady||(!isAdmin&&siteState.maintenance))return;
 unsubs.push(onSnapshot(doc(db,"settings","sectionImages"),snap=>renderBackground(snap.exists()?snap.data():null),e=>{resetBackground();error(e)}));
 unsubs.push(onSnapshot(doc(db,"settings","announcement"),s=>renderAnnouncement(s.exists()?s.data():null),error));
 unsubs.push(onSnapshot(query(collection(db,'games'),orderBy('createdAt','desc')),s=>{games=s.docs.map(d=>({id:d.id,...d.data()}));render();renderMine()},error));
 unsubs.push(onSnapshot(query(collection(db,'history'),orderBy('returnedAt','desc')),s=>{history=s.docs.map(d=>({id:d.id,...d.data()}));renderRanking();render();renderChat()},error));
 unsubs.push(onSnapshot(query(collection(db,'chat'),orderBy('createdAt','desc'),limit(100)),s=>{messages=s.docs.map(d=>({id:d.id,...d.data()})).reverse();renderChat()},error));
 const tradeLists={fromId:[],ownerId:[]};for(const field of ['fromId','ownerId'])unsubs.push(onSnapshot(query(collection(db,'tradeRequests'),where(field,'==',user.uid)),snap=>{tradeLists[field]=snap.docs.map(d=>({id:d.id,...d.data()}));tradeRequests=[...new Map(Object.values(tradeLists).flat().map(t=>[t.id,t])).values()];renderTrades();render()},error));
 startExtras();
 unsubs.push(onSnapshot(collection(db,'profiles'),s=>{members=s.docs.map(d=>({uid:d.id,...d.data()}));renderRanking();populateBorrowers();render();renderMine();renderChat();if(isAdmin)renderAdmin()},error));
 if(isAdmin){adminUnsubs.push(onSnapshot(collection(db,'requests'),s=>{requests=s.docs.map(d=>({uid:d.id,...d.data()}));renderAdmin()},error));adminUnsubs.push(onSnapshot(collection(db,'invites'),s=>{invites=s.docs.map(d=>({code:d.id,...d.data()}));renderAdmin()},error))}
}
async function signedIn(u){stopSite();if(accessUnsub){accessUnsub();accessUnsub=null}stopData();user=u;profile=null;isAdmin=!!u&&creatorUid!=='PEGA_AQUI_TU_UID'&&u.uid===creatorUid;
 $('#who').textContent=u?'Mi cuenta':'Sin conectar';$('#login').classList.toggle('hidden',!!u);$('#emailLogin').classList.toggle('hidden',!!u);$('#logout').classList.toggle('hidden',!u);
 $('#myProfile').classList.add('hidden');$('#adminSection').classList.add('hidden');$('#gate').classList.add('hidden');$('#privateApp').classList.add('hidden');$('#chatInput').disabled=true;$('#chatSend').disabled=true;
 if(!u)return;
 watchSite(u);
 if(isAdmin){try{const ref=doc(db,'profiles',u.uid);if(!(await getDoc(ref)).exists())await setDoc(ref,defaultProfile(u,'CREATOR'))}catch(e){error(e)}}
 accessUnsub=onSnapshot(doc(db,'profiles',u.uid),async snap=>{
  profile=snap.exists()?{uid:snap.id,...snap.data()}:null;const allowed=!!profile&&profile.disabled!==true;const wasActive=active;
  if(!allowed&&wasActive)stopData();active=allowed;
  $('#gate').classList.toggle('hidden',allowed);$('#privateApp').classList.toggle('hidden',!allowed);$('#myProfile').classList.toggle('hidden',!allowed);
  $('#adminSection').classList.toggle('hidden',!(allowed&&isAdmin));if(allowed)document.querySelectorAll('.gs-nav button[data-pane=admin]').forEach(b=>b.hidden=!isAdmin);$('#chatInput').disabled=!allowed;$('#chatSend').disabled=!allowed;
  $('#gate').querySelector('h2').textContent=profile?.disabled?'Cuenta desactivada':'Activación de GameShare';
  $('#gate').querySelector('p').textContent=profile?.disabled?'El administrador ha desactivado esta cuenta.': 'Introduce tu código personal o espera a que el creador apruebe tu solicitud.';
  $('#inviteForm').classList.toggle('hidden',!!profile?.disabled);
  if(allowed){$('#who').textContent=profile.displayName+(isAdmin?' · Creador':'');$('#myProfile').textContent='Mi perfil';const colors={violet:'#b59bff',blue:'#6daaff',green:'#70dba9',pink:'#ff95c6',orange:'#ffb573'};document.documentElement.style.removeProperty('--accent');startData();renderRanking();updateProfileUI();if(!avatarUnsub)avatarUnsub=onSnapshot(doc(db,'avatars',u.uid),s=>{avatarData=s.exists()?s.data().image:'';updateProfileUI()},error);}
  else if(!profile){try{const req=doc(db,'requests',u.uid);if(!(await getDoc(req)).exists())await setDoc(req,{name:(u.email?.split('@')[0]||'Jugador').slice(0,80),email:(u.email||'').slice(0,150),requestedAt:serverTimestamp()})}catch(e){error(e)}}
 },error);
}
if(!configured){$('#setup').classList.remove('hidden');$('#login').disabled=true;$('#privateApp').classList.add('hidden')}
else{const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);functions=getFunctions(app,'europe-west1');getRedirectResult(auth).catch(error);onAuthStateChanged(auth,u=>signedIn(u).catch(error))}
$('#login').onclick=async()=>{if(!auth)return;try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment'].includes(e.code))await signInWithRedirect(auth,new GoogleAuthProvider());else error(e)}};
$('#logout').onclick=()=>signOut(auth).catch(error);
$('#emailLogin').onclick=()=>$('#authDialog').showModal();
$('#emailAuthForm').onsubmit=async e=>{e.preventDefault();const b=$('#emailAuthForm button[type="submit"]');b.disabled=true;try{await signInWithEmailAndPassword(auth,$('#authEmail').value.trim(),$('#authPassword').value);$('#authDialog').close();$('#authPassword').value=''}catch(err){error(err)}finally{b.disabled=false}};
$('#registerEmail').onclick=async()=>{const email=$('#authEmail').value.trim(),password=$('#authPassword').value;if(!email||password.length<6)return toast('Introduce un correo válido y una contraseña de al menos 6 caracteres');const b=$('#registerEmail');b.disabled=true;try{await createUserWithEmailAndPassword(auth,email,password);$('#authDialog').close();$('#authPassword').value='';toast('Cuenta creada. Necesitas activación para acceder a GameShare.')}catch(err){error(err)}finally{b.disabled=false}};

// Mostrar solo el alias editable del perfil, nunca el nombre completo de Google guardado en juegos antiguos.
function publicUsername(uid){const member=members.find(m=>m.uid===uid);return (uid===user?.uid?profile?.displayName?.trim():null)||member?.displayName?.trim()||'Usuario'}
const late=g=>g.loan?.due<today();
const dayDiff=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
// Bromas sobre el retraso: no son sanciones, ni afectan a la cuenta del usuario.
function warningFor(days,borrower){
 if(days<=0)return '';
 const who=esc(borrower||'La persona que lo tiene');
 const tier=days>=30?4:days>=15?3:days>=7?2:1;
 const messages={
  1:`${who} ha comenzado a negociar con el calendario. El calendario no acepta sobornos.`,
  2:`${who} lleva tantos días de retraso que ya hay un cartel de DESAPARECIDO con la portada del juego.`,
  3:`Se ha abierto una investigación: ${who} es la última persona que vio el juego con vida.`,
  4:`El juego figura en el testamento de ${who}. Sus herederos tampoco piensan devolverlo.`
 };
 const labels={1:'Aviso amistoso',2:'Advertencia por tardón',3:'Alerta de préstamo eterno',4:'Emergencia arqueológica'};
 return `<aside class="roast roast-${tier}" aria-label="Advertencia humorística de retraso"><span class="roast-title">⚠ ${labels[tier]} · ${days} día${days===1?'':'s'} de retraso</span><p>${messages[tier]}</p><span class="roast-note">Mensaje de parodia · Sin penalizaciones reales</span></aside>`;
}

function borrowerName(loan){return loan?.borrowerId?publicUsername(loan.borrowerId):loan?.borrower||'Usuario'}
function populateBorrowers(){const select=$('#borrowerUser');if(!select)return;const current=select.value;const eligible=members.filter(m=>!m.disabled&&m.uid!==user?.uid).sort((a,b)=>(a.displayName||'').localeCompare(b.displayName||'','es'));select.innerHTML='<option value="">Selecciona un usuario</option>'+eligible.map(m=>`<option value="${esc(m.uid)}">${esc(publicUsername(m.uid))}</option>`).join('');if(eligible.some(m=>m.uid===current))select.value=current;}
const loanDetails=g=>{if(!g.loan)return '';const l=g.loan,days=Math.max(1,dayDiff(l.start,l.due)),elapsed=Math.max(0,dayDiff(l.start,today())),remaining=dayDiff(today(),l.due),pct=Math.min(100,Math.round(elapsed/days*100));return `<div class="loan-info"><div><b>Prestado a:</b> ${esc(borrowerName(l))}</div><div><b>Entregado:</b> ${esc(l.start)}</div><div><b>Devolución prevista:</b> ${esc(l.due)}</div><div><b>Duración acordada:</b> ${days} día${days===1?'':'s'}</div><div><b>Tiempo transcurrido:</b> ${elapsed} día${elapsed===1?'':'s'}</div><div class="loan-progress"><span style="width:${pct}%" class="${remaining<0?'overdue':''}"></span></div><div class="${remaining<0?'late-text':'muted'}">${remaining<0?'Retraso: '+Math.abs(remaining)+' día(s)':remaining===0?'Se devuelve hoy':'Quedan '+remaining+' día(s)'}</div>${warningFor(-remaining,borrowerName(l))}</div>`};
function searchText(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es')}

function gameKey(g){return searchText(g.name).trim().replace(/\s+/g,' ')+'|'+searchText(g.platform).trim()}
function groupGames(list){const groups=new Map();for(const g of list){const key=gameKey(g);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(g)}return [...groups.values()]}
function waitQueue(g){return Array.isArray(g?.waitQueue)?g.waitQueue.filter(x=>typeof x==='string'):[]}
function canQueueBorrow(g,uid){const q=waitQueue(g);return !q.length||q[0]===uid}
function loanPatch(g,loan){const q=waitQueue(g);return {...(q.length?{waitQueue:q.filter(x=>x!==loan.borrowerId)}:{}),loan}}
function freeCopy(g){return !g.loan&&g.available!==false}
function returnPending(g){return !!g.loan&&g.returnRequest?.uid===g.loan.borrowerId}
function copyAction(g,action,label,cls='secondary'){return '<button type="button" class="'+cls+'" data-act="'+action+'" data-id="'+esc(g.id)+'">'+esc(label)+'</button>'}
function queueButton(g){if(!user||g.ownerId===user.uid||g.loan?.borrowerId===user.uid)return '';const q=waitQueue(g),pos=q.indexOf(user.uid);if(pos>=0)return copyAction(g,'queue-leave','Salir de la espera · #'+(pos+1));if(!freeCopy(g)||q.length)return copyAction(g,'queue-join','Apuntarme a la espera');return ''}
function copyMenuSection(title,actions){return actions?'<div class="gs-copy-menu-section"><span class="gs-copy-menu-label">'+esc(title)+'</span><div class="gs-copy-menu-buttons">'+actions+'</div></div>':''}
function copyCard(g){const own=g.ownerId===user?.uid,borrower=g.loan?.borrowerId===user?.uid,q=waitQueue(g),free=freeCopy(g),minePos=q.indexOf(user?.uid),reserved=free&&q.length&&!own&&!canQueueBorrow(g,user?.uid);const status=g.loan?(late(g)?'Devolución atrasada':'Prestado'):g.available===false?'No disponible':reserved?'Reservado por orden de espera':'Disponible';
 const queue=queueButton(g),canRequest=!own&&!borrower&&free&&!reserved;
 const main=own?(g.loan?copyAction(g,'return',returnPending(g)?'Confirmar devolución':'Marcar devuelto','primary'):free?copyAction(g,'loan','Prestar','primary'):copyAction(g,'availability','Marcar disponible','primary')):borrower?copyAction(g,returnPending(g)?'cancel-return':'request-return',returnPending(g)?'Cancelar devolución':'Solicitar devolución','primary'):canRequest?copyAction(g,'request','Pedir prestado','primary'):queue;
 const lending=(canRequest?copyAction(g,'trade','Proponer intercambio')+queue:'')+(own&&q.length?copyAction(g,'queue-skip','Pasar al siguiente de la lista'):'');
 const manage=own?(g.available!==false&&!g.loan?copyAction(g,'availability','Marcar no disponible'):'')+copyAction(g,'edit','Editar copia')+(!g.loan?copyAction(g,'delete','Eliminar copia','secondary gs-copy-delete'):''):'';
 const cover=(own||isAdmin)&&(!g.image||isRemoteCover(g.image))?copyAction(g,'repair-cover',g.image?'Guardar portada en Firebase':'Añadir portada'):'';
 const reviews='<button type="button" class="secondary" data-review-game="'+esc(g.id)+'">Reseñas'+reviewSummary(g.id)+'</button>';
 const waitInfo=q.length?'<p class="gs-copy-meta">Espera: '+q.length+' '+(q.length===1?'persona':'personas')+(minePos>=0?' · Tu posición: '+(minePos+1):'')+(own?' · Siguiente: '+esc(publicUsername(q[0])):'')+'</p>':'';
 const loanInfo=g.loan?'<p class="gs-copy-meta">Prestado a '+esc(borrowerName(g.loan))+' · Hasta '+esc(g.loan.due)+'</p><details class="gs-copy-loan" data-copy-disclosure="loan:'+esc(g.id)+'"><summary>Detalles del préstamo</summary>'+loanDetails(g)+'</details>':'';
 return '<div class="gs-copy-row"><div class="gs-copy-head"><p class="muted">De <button type="button" class="gs-link" data-view-member="'+esc(g.ownerId)+'">'+esc(displayAlias(g.ownerId))+'</button></p><span class="status '+(g.loan?(late(g)?'late':'out'):g.available===false||reserved?'unavailable':'')+'">'+esc(status)+'</span></div>'+loanInfo+(returnPending(g)?'<p class="gs-return-note">Devolución pendiente de confirmar.</p>':'')+waitInfo+'<div class="gs-copy-actions">'+main+'<details class="gs-copy-options" data-copy-disclosure="options:'+esc(g.id)+'"><summary>Más opciones <span aria-hidden="true" class="gs-copy-chevron">⌄</span></summary><div class="gs-copy-menu">'+copyMenuSection('Préstamos y espera',lending)+copyMenuSection('Gestionar copia',manage+cover)+copyMenuSection('Información',reviews)+'</div></details></div></div>'
}
function groupedCard(group){const g=group[0],all=games.filter(x=>gameKey(x)===gameKey(g)),image=(all.find(x=>(x.image||'').startsWith('data:image/'))||all.find(x=>x.image))?.image,own=all.find(x=>x.ownerId===user?.uid);return '<article class="game gs-group-game"><div class="cover">'+(image?'<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(image)+'" alt="Portada de '+esc(g.name)+'">':'Sin portada')+'</div><div class="body"><h3>'+esc(g.name)+'</h3><p class="muted gs-group-count">'+esc(g.platform)+' · '+all.length+' '+(all.length===1?'copia':'copias')+' · '+all.filter(freeCopy).length+' libres</p>'+group.map(copyCard).join('')+(active&&user?'<div class="gs-add-copy-wrap"><button type="button" class="secondary gs-add-copy" data-act="add-copy" data-id="'+esc(g.id)+'"><span aria-hidden="true">+</span> '+(own?'Otra copia':'Mi copia')+'</button></div>':'')+'</div></article>'}
async function changeQueue(g,action){const uid=user.uid;await runTransaction(db,async tx=>{const ref=doc(db,'games',g.id),snap=await tx.get(ref);if(!snap.exists())throw Error('La copia ya no existe');const current=snap.data(),q=waitQueue(current);let next=q;if(action==='queue-join'){if(current.ownerId===uid||current.loan?.borrowerId===uid)throw Error('No puedes apuntarte a esta copia');if(q.includes(uid))return;if(q.length>=50)throw Error('La lista está llena');next=[...q,uid]}else if(action==='queue-leave'){if(!q.includes(uid))return;next=q.filter(x=>x!==uid)}else{if(current.ownerId!==uid||!q.length)throw Error('No puedes modificar esta lista');next=q.slice(1)}tx.update(ref,{waitQueue:next})});toast(action==='queue-join'?'Te has apuntado a la lista de espera':action==='queue-leave'?'Has salido de la lista':'Lista actualizada')}
async function requestReturn(g,cancel=false){const uid=user.uid;if(!cancel&&!confirm('¿Solicitar la devolución? Entrega el juego al propietario para que confirme y cierre el préstamo.'))return;await runTransaction(db,async tx=>{const ref=doc(db,'games',g.id),snap=await tx.get(ref),current=snap.data();if(!current?.loan||current.loan.borrowerId!==uid)throw Error('Este préstamo ya no está activo o no es tuyo');tx.update(ref,{returnRequest:cancel?null:{uid,createdAt:serverTimestamp()}})});toast(cancel?'Solicitud cancelada':'Devolución solicitada al propietario')}
function openAddCopy(g){$('#addForm').reset();$('#results').innerHTML='';$('#name').value=g.name;$('#platform').value=g.platform;$('#gameAvailability').value='available';const matches=games.filter(x=>gameKey(x)===gameKey(g));const image=(matches.find(x=>(x.image||'').startsWith('data:image/'))||matches.find(x=>x.image))?.image||'';resetCoverPicker('add',image);$('#addDialog').showModal()}

function updateRequestCounter(){const count=active&&user?tradeRequests.filter(t=>t.ownerId===user.uid&&t.status==='pending').length:0;const b=document.querySelector('.gs-nav [data-pane=trades] .gs-nav-count');if(b){b.hidden=!count;b.textContent=count>99?'99+':String(count)}const nav=document.querySelector('.gs-nav [data-pane=trades]');if(nav)nav.setAttribute('aria-label',count?'Solicitudes: '+count+' pendientes':'Solicitudes')}
function render(){renderAdminStats();updateRequestCounter();renderExtras();const term=searchText($('#query').value.trim()),platform=$('#platformFilter').value,status=$('#statusFilter').value;const visible=games.filter(g=>searchText(g.name+' '+publicUsername(g.ownerId)).includes(term)&&(!platform||g.platform===platform)&&(!onlyMine||g.ownerId===user?.uid)&&(!status||(status==='late'?late(g):status==='borrowed'?!!g.loan:status==='borrowedByMe'?!!user&&g.loan?.borrowerId===user.uid:status==='unavailable'?g.available===false:!g.loan&&g.available!==false)));
 const sort=$('#gameSort')?.value||'recent';if(sort==='az')visible.sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true,sensitivity:'base'}));if(sort==='za')visible.sort((a,b)=>b.name.localeCompare(a.name,'es',{numeric:true,sensitivity:'base'}));if(sort==='due')visible.sort((a,b)=>(a.loan?.due||'9999').localeCompare(b.loan?.due||'9999')||a.name.localeCompare(b.name,'es'));const count=$('#gsVisibleCount');if(count)count.textContent=groupGames(visible).length+' de '+groupGames(games).length+' juegos · '+visible.length+' copias';document.querySelectorAll('[data-quick-status]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.quickStatus===status)));$('#mine').setAttribute('aria-pressed',String(onlyMine));
 $('#total').textContent=groupGames(games).length;$('#available').textContent=games.filter(g=>!g.loan&&g.available!==false).length;$('#borrowed').textContent=games.filter(g=>!!g.loan).length;
 const platforms=[...new Set(games.map(g=>g.platform))].sort();$('#platformFilter').innerHTML='<option value="">Todas las plataformas</option>'+platforms.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join('');$('#platformFilter').value=platform;
 const openCopyDetails=new Set([...$('#games').querySelectorAll('details[data-copy-disclosure][open]')].map(d=>d.dataset.copyDisclosure));
 $('#games').innerHTML=!user?'<div class="empty">Entra con Google para ver la biblioteca compartida.</div>':visible.length?groupGames(visible).map(groupedCard).join(''):'<div class="empty">No hay juegos con estos filtros.</div>'}
 $('#games').querySelectorAll('details[data-copy-disclosure]').forEach(d=>{d.open=openCopyDetails.has(d.dataset.copyDisclosure)});
['query','platformFilter','statusFilter','gameSort'].forEach(id=>$('#'+id)?.addEventListener('input',render));
$('#gsResetFilters')?.addEventListener('click',()=>{$('#query').value='';$('#platformFilter').value='';$('#statusFilter').value='';if($('#gameSort'))$('#gameSort').value='recent';onlyMine=false;$('#mine').textContent='Solo mis juegos: no';render()});
document.querySelectorAll('[data-quick-status]').forEach(b=>b.addEventListener('click',()=>{$('#statusFilter').value=b.dataset.quickStatus;render()}));$('#mine').onclick=()=>{onlyMine=!onlyMine;$('#mine').textContent='Solo mis juegos: '+(onlyMine?'sí':'no');render()};
$('#add').onclick=()=>{if(!active)return toast('Inicia sesión para añadir juegos');resetCoverPicker('add','');$('#addDialog').showModal()};document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close());
$('#addForm').onsubmit=async e=>{e.preventDefault();if(!user)return;const btn=$('#addForm button[type="submit"]');btn.disabled=true;try{const count=Number($('#gsCopyCount').value);if(!Number.isInteger(count)||count<1||count>5)throw Error('Selecciona entre 1 y 5 copias');const name=$('#name').value.trim(),platform=$('#platform').value;let image=await resolveCoverPicker('add');if(!image&&!coverPickers.add.removed)image=games.find(g=>gameKey(g)===gameKey({name,platform})&&g.image)?.image||'';if(image.length>600000)throw Error('La portada es demasiado grande');const batch=writeBatch(db);for(let i=0;i<count;i++)batch.set(doc(collection(db,'games')),{name,platform,ownerId:user.uid,ownerName:profile?.displayName||'Usuario',image,loan:null,available:$('#gameAvailability').value==='available',createdAt:serverTimestamp()});await batch.commit();$('#addForm').reset();$('#results').innerHTML='';updateCoverPreview('image');$('#addDialog').close();}catch(e){error(e)}finally{btn.disabled=false}};
$('#games').onclick=async e=>{const b=e.target.closest('[data-act]');if(!b||!user||!active)return;const g=games.find(x=>x.id===b.dataset.id);if(!g)return;
 if(['queue-join','queue-leave','queue-skip','request-return','cancel-return','add-copy'].includes(b.dataset.act)){b.disabled=true;try{const a=b.dataset.act;if(a==='add-copy'){openAddCopy(g)}else if(a==='request-return'||a==='cancel-return')await requestReturn(g,a==='cancel-return');else if(a!=='queue-skip'||confirm('¿Quitar a la primera persona de esta lista de espera?'))await changeQueue(g,a)}catch(err){error(err)}finally{b.disabled=false}return}
 if(b.dataset.act==='request'||b.dataset.act==='trade'){
  if(g.ownerId===user.uid)return toast('No puedes solicitar tu propio juego');
  if(!freeCopy(g)||!canQueueBorrow(g,user.uid))return toast('Esta copia no está disponible para ti. Puedes apuntarte a la espera.');
  if(b.dataset.act==='trade'){openTradeOffer(g);return}
  try{
   if(tradeRequests.some(t=>t.kind==='loan'&&t.gameId===g.id&&t.fromId===user.uid&&t.status==='pending'))return toast('Ya has solicitado este juego');
   await addDoc(collection(db,'tradeRequests'),{kind:'loan',gameId:g.id,gameName:g.name,ownerId:g.ownerId,fromId:user.uid,fromName:publicUsername(user.uid),status:'pending',createdAt:serverTimestamp()});
   toast('Solicitud enviada al propietario');
  }catch(err){error(err)}
  return;
 }
 if(b.dataset.act==='repair-cover'){if(!isAdmin&&g.ownerId!==user.uid)return;$('#gsRepairTitle').textContent=g.name;resetCoverPicker('repair',g.image||'');$('#gsRepairDialog').dataset.game=g.id;$('#gsRepairDialog').showModal();return}
 if(g.ownerId!==user.uid)return;selected=g;if(b.dataset.act==='edit'){$('#editName').value=g.name;resetCoverPicker('edit',g.image||'');$('#editPlatform').value=g.platform;$('#editAvailability').value=g.available===false?'unavailable':'available';$('#editSgdbSearch').value=g.name;$('#editResults').innerHTML='';$('#editDialog').showModal()}else if(b.dataset.act==='availability'){if(g.loan)return toast('Primero registra la devolución del préstamo');try{await updateDoc(doc(db,'games',g.id),{available:g.available===false});toast('Disponibilidad actualizada')}catch(err){error(err)}}else if(b.dataset.act==='loan'){if(g.available===false)return toast('Marca el juego como disponible antes de prestarlo');$('#loanTitle').textContent=g.name;populateBorrowers();$('#borrowerUser').value='';$('#start').value=today();$('#due').value='';$('#loanDialog').showModal()}else if(b.dataset.act==='delete'){if(g.loan)return toast('Registra la devolución antes de eliminar la copia');if(!confirm('¿Eliminar esta copia de '+g.name+'?'))return;try{await deleteDoc(doc(db,'games',g.id));toast('Juego eliminado')}catch(e){error(e)}}else if(b.dataset.act==='return'){if(!confirm('¿Confirmas que has recibido físicamente esta copia?'))return;try{await runTransaction(db,async tx=>{const ref=doc(db,'games',g.id);const snap=await tx.get(ref);if(!snap.exists()||!snap.data().loan)throw Error('El préstamo ya está devuelto');const current=snap.data();tx.set(doc(collection(db,'history')),{gameName:current.name,ownerId:current.ownerId,ownerName:publicUsername(current.ownerId),borrower:current.loan.borrower,borrowerId:current.loan.borrowerId,start:current.loan.start,due:current.loan.due,returned:today(),returnedAt:serverTimestamp()});tx.update(ref,{loan:null,returnRequest:null});});toast('Devolución registrada')}catch(e){error(e)}}};
$('#loanForm').onsubmit=async e=>{e.preventDefault();if(!selected||!user)return;const start=$('#start').value,due=$('#due').value;if(!start||!due)return toast('Selecciona las dos fechas');if(due<start)return toast('La devolución no puede ser anterior a la entrega');const borrowerId=$('#borrowerUser').value;const borrower=members.find(m=>m.uid===borrowerId&&!m.disabled);if(!borrower||borrower.uid===user.uid)return toast('Selecciona un usuario activo distinto de ti');try{await runTransaction(db,async tx=>{const ref=doc(db,'games',selected.id);const snap=await tx.get(ref);if(!snap.exists()||snap.data().ownerId!==user.uid||snap.data().loan||snap.data().available===false)throw Error('El juego ya no está disponible para prestar');if(!canQueueBorrow(snap.data(),borrower.uid))throw Error('Esta copia está reservada para la primera persona de la espera');tx.update(ref,loanPatch(snap.data(),{borrowerId:borrower.uid,borrower:publicUsername(borrower.uid),start,due}))});$('#loanDialog').close();toast('Préstamo guardado')}catch(e){error(e)}};
$('#history').onclick=()=>{if(!user)return toast('Inicia sesión');$('#historyList').innerHTML=history.length?history.map(h=>`<div style="padding:12px 0;border-bottom:1px solid #36435a"><b>${esc(h.gameName)}</b><p class="muted small">${esc(publicUsername(h.ownerId))} → ${esc(borrowerName(h))}<br>Entrega: ${esc(h.start)} · Prevista: ${esc(h.due)} · Devuelto: ${esc(h.returned)} · Duración real: ${Math.max(0,dayDiff(h.start,h.returned))} días${dayDiff(h.due,h.returned)>0?`<br><span class="history-late">Devuelto con ${dayDiff(h.due,h.returned)} día(s) de retraso. El calendario no olvida.</span>`:''}</p></div>`).join(''):'<p class="muted">Todavía no hay devoluciones.</p>';$('#historyDialog').showModal()};
// Ordenación por relevancia del título.
const ROMAN_NUMBERS={i:'1',ii:'2',iii:'3',iv:'4',v:'5',vi:'6',vii:'7',viii:'8',ix:'9',x:'10',xi:'11',xii:'12',xiii:'13',xiv:'14',xv:'15',xvi:'16'};
function normalizeGameName(value){
 return String(value||'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'')
  .replace(/[’‘`´]/g,"'").replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ')
  .trim().split(/\s+/).filter(Boolean).map(t=>ROMAN_NUMBERS[t]||t).join(' ');
}
const gameTokens=value=>normalizeGameName(value).split(' ').filter(Boolean);
const commonWords=new Set(['the','a','an','of','and','edition','edicion','game','video','videojuego','remastered','remaster','complete','ultimate','deluxe','standard']);
function gameScore(game,query){
 const title=normalizeGameName(game.name),wanted=normalizeGameName(query);
 if(!title||!wanted)return -Infinity;
 if(title===wanted)return 100000;
 const tt=gameTokens(game.name),qt=gameTokens(query),qset=new Set(qt),tset=new Set(tt);
 const meaningful=qt.filter(t=>!commonWords.has(t));
 const hits=meaningful.filter(t=>tset.has(t)).length;
 const coverage=hits/Math.max(1,meaningful.length);
 const titleCoverage=tt.filter(t=>qset.has(t)).length/tt.length;
 const contains=title.includes(wanted);
 const starts=title.startsWith(wanted+' ');
 const missing=meaningful.length-hits;
 const extras=tt.filter(t=>!qset.has(t)&&!commonWords.has(t)).length;
 // Penalizar con fuerza coincidencias solo con la saga, pero no ocultarlas.
 let score=coverage*6500+titleCoverage*2800+hits*320-missing*3100-extras*300;
 if(contains)score+=2600;
 if(starts)score+=1900;
 if(qt.every(t=>tset.has(t)))score+=1700;
 if(qt.length===1&&tt.length>1)score-=700;
 // No permitir que la popularidad supere la relevancia del titulo.
 score+=Math.min(80,Math.log1p(Math.max(0,game.added||0))*8);
 return score;
}
function searchVariants(term){
 const original=term.trim(),normalized=normalizeGameName(original);
 const options=[original];
 if(normalized!==original.toLowerCase())options.push(normalized);
 const withoutNumeral=normalized.replace(/\b\d+\b/g,'').replace(/\s+/g,' ').trim();
 if(withoutNumeral&&withoutNumeral!==normalized&&normalized.split(' ').length>=3)options.push(withoutNumeral);
 return [...new Set(options.filter(Boolean))];
}
// Dirección pública del Worker tras desplegarlo (una sola configuración).
const TGDB_WORKER_URL='https://gameshare-caratulas.gameshareapp.workers.dev';
function tgdbArtwork(g,boxart){
 const data=boxart?.data||{};
 const found=data[String(g.id)]||data[g.id];const items=Array.isArray(found)?found:[];
 const front=items.filter(i=>i&&i.type==='boxart'&&i.side==='front'&&i.filename);
 const chosen=front.find(i=>/boxart\/front/i.test(i.filename||''))||front[0];
 const base=boxart?.base_url?.original||boxart?.base_url?.large||'https://cdn.thegamesdb.net/images/original/';
 return chosen?.filename?new URL(chosen.filename,base.endsWith('/')?base:base+'/').href:'';
}
async function tgdbSearch(term){
 if(TGDB_WORKER_URL.includes('CAMBIA-ESTO'))throw Error('Configura la URL del Worker en app.js');
 const u=new URL(TGDB_WORKER_URL);
 u.searchParams.set('name',term);
 const r=await fetch(u,{signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('TheGamesDB HTTP '+r.status);
 const json=await r.json();
 if(json.code&&Number(json.code)!==200)throw Error('TheGamesDB '+json.code);
 return (json.data?.games||[]).map(g=>({
  name:g.game_title||g.title||'',url:tgdbArtwork(g,json.include?.boxart||json.data?.boxart),
  source:'TheGamesDB',platforms:'Carátula frontal',id:g.id
 })).filter(g=>g.name&&g.url);
}
async function tgdbCovers(term){
 let matches=await tgdbSearch(term);
 if(!matches.length){
  const variants=searchVariants(term);
  for(const v of variants.slice(1,3)){
   try{matches.push(...await tgdbSearch(v))}catch(e){console.warn(e)}
  }
 }
 const seen=new Set();
 return matches.filter(g=>{const k=g.id+':'+g.url;if(seen.has(k))return false;seen.add(k);return true})
  .sort((a,b)=>gameScore(b,term)-gameScore(a,term)).slice(0,20);
}
// Recover broken image layouts; preserve the original stored URL for editing.
function isRemoteCover(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
function coverLoad(url,policy='no-referrer',timeout=7000){return new Promise((resolve,reject)=>{const img=new Image();img.referrerPolicy=policy;let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;if(ok)resolve(img);else{img.removeAttribute('src');reject(Error('La imagen no se puede cargar'))}};const timer=setTimeout(()=>finish(false),timeout);img.onload=()=>finish(img.naturalWidth>0&&img.naturalHeight>0);img.onerror=()=>finish(false);img.src=url})}
async function importRemoteCover(url){
 if(!isRemoteCover(url))throw Error('Introduce una URL HTTPS directa de imagen o sube un archivo.');
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),10000);
 try{const response=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});if(!response.ok)throw Error('HTTP '+response.status);
 if(!isRemoteCover(response.url))throw Error('Redirección de imagen no válida');const type=(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();if(!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(type))throw Error('El enlace no devuelve una imagen compatible');
 const max=5*1024*1024;if(Number(response.headers.get('Content-Length'))>max)throw Error('La imagen supera 5 MB');
 let blob;if(response.body){const reader=response.body.getReader(),chunks=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('La imagen supera 5 MB')}chunks.push(value)}}finally{reader.releaseLock()}blob=new Blob(chunks,{type})}else{blob=await response.blob();if(blob.size>max)throw Error('La imagen supera 5 MB')}
 const objectUrl=URL.createObjectURL(blob);try{const img=await coverLoad(objectUrl);const c=document.createElement('canvas');for(const side of [640,480,320]){const scale=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);for(const q of [.86,.72,.58,.44]){const data=c.toDataURL('image/jpeg',q);if(data.startsWith('data:image/jpeg;base64,')&&data.length<=180000)return data}}throw Error('No se pudo comprimir la imagen')}finally{URL.revokeObjectURL(objectUrl)}
 }finally{clearTimeout(timer)}
}
async function prepareRemoteCover(url,silent=false){if(!isRemoteCover(url))throw Error('Usa una URL HTTPS directa o sube una imagen.');if(!silent)toast('Importando portada…');try{const data=await importRemoteCover(url);if(!silent)toast('Portada guardada como imagen independiente');return data}catch{let loaded=false;for(const policy of ['no-referrer','strict-origin']){try{await coverLoad(url,policy);loaded=true;break}catch{}}if(!loaded)throw Error('La URL no carga. Comprueba que es una imagen pública o sube el archivo.');if(!silent&&!confirm('El servidor permite mostrar la portada, pero no copiarla. ¿Guardar el enlace externo? Podría dejar de funcionar para otros usuarios. Si cancelas, puedes subir la imagen.'))throw Error('No se ha guardado. Sube la imagen directamente.');return url}}
document.addEventListener('error',e=>{const img=e.target;if(!(img instanceof HTMLImageElement))return;const parent=img.parentElement;if(!parent)return;const remote=isRemoteCover(img.getAttribute('src')||'');if(img.matches('.cover img,.gs-cover-choice img,#addCoverPreview,#editCoverPreview,#gsRepairPreview')&&remote&&img.referrerPolicy!=='strict-origin'&&!img.dataset.coverRetried){img.dataset.coverRetried='1';const src=img.getAttribute('src');img.removeAttribute('src');img.referrerPolicy='strict-origin';img.src=src;return}if(img.matches('.cover img,.gs-cover-choice img')){img.hidden=true;img.style.display='none';if(!parent.querySelector('.cover-fallback')){const label=document.createElement('span');label.className='cover-fallback';label.textContent='Portada no disponible';parent.append(label)}}else if(img.matches('#addCoverPreview,#editCoverPreview,#gsRepairPreview')){img.hidden=true;}else if(img.matches('#gsProfilePic,#avatarPreview')){img.style.visibility='hidden'}},true);
document.addEventListener('load',e=>{const img=e.target;if(!(img instanceof HTMLImageElement))return;img.style.visibility='';if(img.matches('.cover img,.gs-cover-choice img')){img.hidden=false;img.style.display='';img.parentElement?.querySelector('.cover-fallback')?.remove()}},true);
async function compressCover(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Selecciona JPG, PNG o WebP');if(file.size>5*1024*1024)throw Error('La imagen original debe ocupar menos de 5 MB');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');const factor=Math.min(1,800/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*factor));c.height=Math.max(1,Math.round(img.naturalHeight*factor));c.getContext('2d').drawImage(img,0,0,c.width,c.height);for(let q=.85;q>=.35;q-=.1){const data=c.toDataURL('image/jpeg',q);if(data.length<=550000)return data}throw Error('No se pudo comprimir la portada')}finally{URL.revokeObjectURL(url)}}
// Unified cover picker: staged local image always takes priority over external URL.
const coverPickers={};
const pickerFields={add:['image','file','addCoverPreview','addDialog'],edit:['editImage','editCoverFile','editCoverPreview','editDialog'],repair:['gsRepairUrl','gsRepairFile','gsRepairPreview','gsRepairDialog']};
const pickerByInput=id=>Object.keys(pickerFields).find(k=>pickerFields[k][0]===id);
function pickerStatus(p,message,err=false){p.status.textContent=message;p.status.dataset.error=String(err)}
function showPickerImage(p,src){p.preview.hidden=!src;p.preview.dataset.coverRetried='';p.preview.referrerPolicy='no-referrer';if(src)p.preview.src=src;else p.preview.removeAttribute('src')}
function syncPicker(p){const url=p.url.value.trim();const src=p.local||(!p.removed&&isRemoteCover(url)?url:'')||(!p.removed&&!url&&p.original.startsWith('data:image/')?p.original:'');showPickerImage(p,src)}
function resetCoverPicker(kind,original=''){const p=coverPickers[kind];if(!p)return;p.seq++;p.pending=null;p.failed=false;p.local='';p.original=original;p.removed=false;p.file.value='';p.url.value=isRemoteCover(original)?original:'';p.root.querySelector('details').open=false;p.root.querySelector('.gs-drop').classList.remove('is-dragging');pickerStatus(p,original?'Portada actual. Puedes cambiarla o quitarla.':'Selecciona, pega o arrastra una imagen.');syncPicker(p)}
function updateCoverPreview(inputId){const p=coverPickers[pickerByInput(inputId)];if(p)syncPicker(p)}
function setCoverLink(inputId,url){const p=coverPickers[pickerByInput(inputId)];if(!p)return;p.seq++;p.pending=null;p.failed=false;p.local='';p.removed=false;p.file.value='';p.url.value=url;pickerStatus(p,'Portada seleccionada. Se intentará copiar a Firebase al guardar.');syncPicker(p)}
async function compressPickerImage(file){if(!file||!file.type.startsWith('image/')||file.type==='image/svg+xml')throw Error('Selecciona una imagen válida, como JPG, PNG o WebP.');if(file.size>20*1024*1024)throw Error('La imagen supera 20 MB. Selecciona otra más pequeña.');const url=URL.createObjectURL(file);try{const img=await coverLoad(url,'no-referrer',15000);const c=document.createElement('canvas');for(const side of [800,640,480,320]){const scale=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);for(const q of [.86,.74,.6,.46]){const data=c.toDataURL('image/jpeg',q);if(data.startsWith('data:image/jpeg;base64,')&&data.length<=180000)return data}}throw Error('No se pudo comprimir la imagen.')}finally{URL.revokeObjectURL(url)}}
function firstImage(files){return Array.from(files||[]).find(f=>f.type.startsWith('image/')&&f.type!=='image/svg+xml')}
function stageCover(p,file){if(!file){p.failed=true;pickerStatus(p,'No se encontró una imagen compatible.',true);return Promise.resolve(false)}const seq=++p.seq;p.failed=false;pickerStatus(p,'Preparando y comprimiendo imagen…');const task=(async()=>{try{const data=await compressPickerImage(file);if(seq!==p.seq)return false;p.local=data;p.removed=false;p.url.value='';p.file.value='';syncPicker(p);pickerStatus(p,'Imagen preparada · '+Math.ceil((data.length-23)*.75/1024)+' KB. Se guardará en Firebase.');return true}catch(e){if(seq===p.seq){p.failed=true;p.file.value='';pickerStatus(p,e.message||'No se pudo abrir la imagen.',true)}return false}finally{if(seq===p.seq)p.pending=null}})();p.pending=task;return task}
async function resolveCoverPicker(kind){const p=coverPickers[kind];if(!p)throw Error('No se ha inicializado el selector');if(p.pending){const ok=await p.pending;if(!ok)throw Error('No se ha podido preparar la nueva portada. Revisa el selector.')}if(p.failed)throw Error('La nueva imagen no se ha podido preparar. Selecciona otra o pulsa Restablecer.');if(p.removed)return '';if(p.local)return p.local;const url=p.url.value.trim();if(url){if(kind==='repair'){try{return await importRemoteCover(url)}catch{throw Error('El servidor no permite copiar esta portada. Pega o selecciona la imagen directamente; no se ha modificado el juego.')}}if((kind==='edit'||kind==='add')&&url===p.original)return url;return await prepareRemoteCover(url,kind==='add')}if(kind==='repair')throw Error('Selecciona o pega una imagen, introduce una URL o pulsa Quitar portada.');return p.original.startsWith('data:image/')?p.original:''}
function initCoverPickers(){for(const [kind,[urlId,fileId,previewId,dialogId]] of Object.entries(pickerFields)){const root=document.querySelector('[data-cover-picker="'+kind+'"]'),dialog=$('#'+dialogId),p={root,dialog,url:$('#'+urlId),file:$('#'+fileId),preview:$('#'+previewId),status:root.querySelector('.gs-picker-status'),seq:0,pending:null,local:'',original:'',removed:false};coverPickers[kind]=p;
 const drop=root.querySelector('.gs-drop');
 p.file.addEventListener('change',()=>{if(p.file.files.length){const file=firstImage(p.file.files);p.file.value='';stageCover(p,file)}});
 p.url.addEventListener('input',()=>{p.removed=false;if(p.local){pickerStatus(p,'La imagen seleccionada tiene prioridad sobre el enlace. Quita la portada para usar otra URL.');return}p.seq++;p.pending=null;p.failed=false;pickerStatus(p,p.url.value?'Se intentará importar el enlace al guardar.':'Sin enlace de portada.');syncPicker(p)});
 root.addEventListener('click',async e=>{const action=e.target.closest('[data-cover-action]')?.dataset.coverAction;if(!action)return;if(action==='choose'){p.file.click();return}if(action==='remove'){p.seq++;p.pending=null;p.failed=false;p.local='';p.removed=true;p.url.value='';p.file.value='';syncPicker(p);pickerStatus(p,'Sin portada. El cambio se aplicará al guardar.');return}if(action==='reset'){resetCoverPicker(kind,p.original);return}if(action==='paste'){drop.focus();if(!navigator.clipboard?.read){pickerStatus(p,'Pulsa Ctrl + V (Windows) o ⌘ + V (Mac), o selecciona una imagen.');return}try{const seq=p.seq;const items=await navigator.clipboard.read();if(!p.dialog.open||seq!==p.seq)return;for(const item of items){const mime=item.types.find(t=>t.startsWith('image/')&&t!=='image/svg+xml');if(mime){const blob=await item.getType(mime);if(!p.dialog.open||seq!==p.seq)return;await stageCover(p,blob);return}}pickerStatus(p,'No hay una imagen copiada. Copia la imagen, no su enlace.',true)}catch{pickerStatus(p,'El navegador no permite leer el portapapeles. Pulsa Ctrl + V o selecciona la imagen.')}}});
 for(const type of ['dragenter','dragover'])drop.addEventListener(type,e=>{e.preventDefault();e.stopPropagation();drop.classList.add('is-dragging');if(e.dataTransfer)e.dataTransfer.dropEffect='copy'});
 drop.addEventListener('dragleave',e=>{if(!drop.contains(e.relatedTarget))drop.classList.remove('is-dragging')});
 drop.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();drop.classList.remove('is-dragging');const file=firstImage(e.dataTransfer?.files);if(file){stageCover(p,file);return}const url=(e.dataTransfer?.getData('text/uri-list')||'').split(/\r?\n/).find(l=>l&&!l.startsWith('#'));if(url&&isRemoteCover(url)){setCoverLink(urlId,url);root.querySelector('details').open=true;return}pickerStatus(p,'Arrastra un archivo de imagen o copia y pega la imagen.',true)});
 dialog.addEventListener('paste',e=>{const file=firstImage(e.clipboardData?.files)||Array.from(e.clipboardData?.items||[]).find(i=>i.kind==='file'&&i.type.startsWith('image/')&&i.type!=='image/svg+xml')?.getAsFile();if(!file)return;e.preventDefault();stageCover(p,file)});
 p.preview.addEventListener('error',()=>{if(!p.local&&isRemoteCover(p.preview.getAttribute('src')||'')&&p.preview.referrerPolicy!=='strict-origin')return;pickerStatus(p,'La vista previa no carga. Puedes seleccionar una imagen local.',true)});
 dialog.addEventListener('close',()=>{if(dialog.open)return;resetCoverPicker(kind,'')});
 resetCoverPicker(kind,'');
}}
function showCoverMatches(container,matches,imageId,nameId){
 if(!matches.length){container.innerHTML='<p class="muted">No aparece en la búsqueda. Puedes escribir el nombre y añadir una portada manualmente.</p>';return}
 container.innerHTML='<p class="muted small">Ordenados por coincidencia con el título. Selecciona una carátula frontal de TheGamesDB.</p><div class="gs-cover-options">'+matches.map((g,i)=>`<button type="button" class="gs-cover-choice" data-cover-index="${i}" aria-label="Elegir imagen de ${esc(g.name)}">${g.url?`<img loading="lazy" src="${esc(g.url)}" alt="Imagen de ${esc(g.name)}">`:`<span class="muted small">Sin imagen</span>`}<span>${esc(g.name)}</span><small>${esc(g.platforms||'Plataforma no indicada')}</small></button>`).join('')+'</div>';
 container.onclick=e=>{const btn=e.target.closest('[data-cover-index]');if(!btn)return;const g=matches[Number(btn.dataset.coverIndex)];if(!g)return;if(g.url)setCoverLink(imageId,g.url);if(nameId){$('#'+nameId).value=g.name;$('#sgdbSearchInput').value=g.name;}updateCoverPreview(imageId);container.querySelectorAll('[data-cover-index]').forEach(el=>el.classList.toggle('selected',el===btn));toast('Juego seleccionado: '+g.name)};
}
async function searchGameCovers(searchId,buttonId,resultsId,imageId,nameId){
 const term=$('#'+searchId).value.trim()||$('#'+(imageId==='editImage'?'editName':'name')).value.trim();if(!term)return toast('Escribe el nombre de un videojuego');
 const button=$('#'+buttonId),results=$('#'+resultsId);button.disabled=true;results.textContent='Buscando carátulas en TheGamesDB...';
 try{showCoverMatches(results,await tgdbCovers(term),imageId,nameId)}
 catch(err){console.error(err);results.textContent='No se pudo consultar TheGamesDB. Puedes añadir el juego y su portada manualmente.'}
 finally{button.disabled=false}
}
$('#sgdbBtn').onclick=()=>searchGameCovers('sgdbSearchInput','sgdbBtn','results','image','name');
$('#editSgdbBtn').onclick=()=>searchGameCovers('editSgdbSearch','editSgdbBtn','editResults','editImage',null);
for(const [input,button] of [['sgdbSearchInput','sgdbBtn'],['editSgdbSearch','editSgdbBtn']]){$('#'+input)?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#'+button)?.click()}})}

render();

// Chat global. Firestore controla que cada mensaje pertenece al usuario autenticado.
function renderChat(){
 const panel=$('#chatMessages');if(!panel)return;
 if(!user){panel.innerHTML='<div class="chat-empty">Inicia sesión para ver el chat.</div>';return}
 if(!messages.length){panel.innerHTML='<div class="chat-empty">Todavía no hay mensajes. Estrena el chat.</div>';return}
 const nearBottom=panel.scrollHeight-panel.scrollTop-panel.clientHeight<80;
 panel.innerHTML=messages.map(m=>{const date=m.createdAt?.toDate?.();const time=date?date.toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Ahora';return `<div class="chat-msg ${m.uid===user.uid?'mine':''}"><div class="chat-meta"><b>${esc(displayAlias(m.uid))}</b><span>${esc(time)}</span></div><div class="chat-body">${esc(m.text)}</div>${isAdmin?`<button class="secondary" data-remove-message="${esc(m.id)}" type="button">Borrar mensaje</button>`:''}</div>`}).join('');
 if(nearBottom)panel.scrollTop=panel.scrollHeight;
}
$('#chatForm').onsubmit=async e=>{
 e.preventDefault();if(!active||!db)return toast('Activa tu cuenta para escribir');
 const field=$('#chatInput'),text=field.value.trim();if(!text||text.length>280)return;
 const button=$('#chatSend');button.disabled=true;
 try{await addDoc(collection(db,'chat'),{uid:user.uid,name:(profile?.displayName||'Usuario').slice(0,80),text,createdAt:serverTimestamp()});field.value='';field.focus()}catch(e){error(e)}finally{button.disabled=false}
};

// Activación: el código se consume en la misma transacción que crea el perfil.
$('#inviteForm').onsubmit=async e=>{e.preventDefault();if(!user||profile)return;const code=$('#inviteCode').value.trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(code))return toast('El código debe tener 32 caracteres');try{
 await runTransaction(db,async t=>{const inv=doc(db,'invites',code),prof=doc(db,'profiles',user.uid);const [i,p]=await Promise.all([t.get(inv),t.get(prof)]);if(p.exists())throw Error('Esta cuenta ya está activada');if(!i.exists()||i.data().claimedBy)throw Error('Código inválido o ya utilizado');t.set(prof,defaultProfile(user,code));t.update(inv,{claimedBy:user.uid})});toast('Cuenta activada. Bienvenido a GameShare.');
 }catch(e){error(e)}};
$('#myProfile').onclick=()=>openProfile();
$('#profileForm').onsubmit=async e=>{e.preventDefault();if(!active||!user)return toast('Tu sesión no está activa');const button=e.currentTarget.querySelector('button[type=submit]');if(button)button.disabled=true;try{const displayName=$('#pName').value.trim();if(!displayName)throw Error('Introduce un nombre de usuario');const file=$('#pAvatarFile').files[0];let newAvatar=avatarData;if(file)newAvatar=await shrinkAvatar(file);if(avatarRemoval)newAvatar='';const changes={displayName};const bio=$('#pBio').value.trim(),accent=$('#pAccent').value||'violet';if(bio!==(profile?.bio||''))changes.bio=bio;if(accent!==(profile?.accent||'violet'))changes.accent=accent;const ref=doc(db,'profiles',user.uid);if(file||avatarRemoval){changes.avatar='';const batch=writeBatch(db);batch.update(ref,changes);if(newAvatar)batch.set(doc(db,'avatars',user.uid),{image:newAvatar,updatedAt:serverTimestamp()});else batch.delete(doc(db,'avatars',user.uid));await batch.commit();}else{await updateDoc(ref,changes);}profile={...profile,...changes};members=members.map(m=>m.uid===user.uid?{...m,...changes}:m);$('#who').textContent=displayName+(isAdmin?' · Creador':'');if(file||avatarRemoval)avatarData=newAvatar;avatarRemoval=false;$('#profileDialog').close();updateProfileUI();render();renderChat();toast('Perfil actualizado')}catch(err){error(err)}finally{if(button)button.disabled=false}};
function totalPoints(uid){return 0}

function lendingRanks(){const counts=new Map();for(const h of history){if(!h.ownerId||!h.borrowerId||h.ownerId===h.borrowerId||!h.returnedAt)continue;counts.set(h.ownerId,(counts.get(h.ownerId)||0)+1)}return members.filter(m=>!m.disabled).map(m=>({uid:m.uid,loans:counts.get(m.uid)||0,points:(counts.get(m.uid)||0)*10})).sort((a,b)=>b.points-a.points||publicUsername(a.uid).localeCompare(publicUsername(b.uid),'es'))}
function lendingPoints(uid){return lendingRanks().find(x=>x.uid===uid)?.points||0}
function crowned(uid){const ranks=lendingRanks();return !!uid&&ranks[0]?.points>0&&ranks.some(r=>r.uid===uid&&r.points===ranks[0].points)}
function displayAlias(uid){return (crowned(uid)?'👑 ':'')+publicUsername(uid)}
function sharingLevel(points){return points>=200?'Leyenda':points>=100?'Veterano':points>=30?'Colaborador':points>=10?'Compañero':'Principiante'}
function renderRanking(){const target=$('#gsLendingRanks'),points=$('#gsProfilePoints');if(points)points.textContent=user?lendingPoints(user.uid)+' puntos · '+sharingLevel(lendingPoints(user.uid)):'';const name=$('#gsProfileName');if(name&&user&&profile)name.textContent=displayAlias(user.uid);if(!target)return;const ranks=active?lendingRanks():[];target.innerHTML=cardList(ranks.map((r,i)=>'<article class="gs-rank-row"><span class="gs-rank-pos">'+(crowned(r.uid)?'👑':i+1)+'</span><div><b>'+esc(publicUsername(r.uid))+'</b><p>'+r.loans+' '+(r.loans===1?'préstamo completado':'préstamos completados')+' · '+sharingLevel(r.points)+'</p></div><strong>'+r.points+' pts</strong></article>'),'Todavía no hay miembros.');const summary=$('#gsMyLendingPoints');if(summary)summary.textContent=(user?lendingPoints(user.uid):0)+' puntos'}
// Reto recreativo compatible con Spark: la validación se hace en el navegador.
// Firestore impide duplicar la recompensa por usuario y día, pero no garantiza la respuesta.
let dailyExpected=null;



$('#newInviteForm').onsubmit=async e=>{e.preventDefault();if(!isAdmin)return;try{const a=new Uint8Array(16);crypto.getRandomValues(a);const code=[...a].map(x=>x.toString(16).padStart(2,'0')).join('');await setDoc(doc(db,'invites',code),{claimedBy:null,note:$('#inviteNote').value.trim(),createdAt:serverTimestamp()});$('#inviteOutput').classList.remove('hidden');$('#inviteOutput').innerHTML='<b>Código único:</b> <code>'+code+'</code><br><span class="small">Cópialo y envíaselo a tu amigo. Solo se usa una vez.</span>';$('#inviteNote').value='';toast('Código generado')}catch(e){error(e)}};
function renderAdmin(){if(!isAdmin)return;renderAdminStats();
 const waiting=requests.filter(r=>!members.some(m=>m.uid===r.uid));
 $('#adminUsers').innerHTML='<h4>Solicitudes pendientes</h4>'+(waiting.map(r=>`<div class="profile-line"><div><b>${esc(r.name)}</b><p class="muted small">${esc(r.email)}</p></div><button class="primary" data-admin="approve" data-uid="${esc(r.uid)}">Activar</button></div>`).join('')||'<p class="muted">Ninguna solicitud pendiente.</p>')+'<h4>Cuentas activadas</h4>'+members.map(m=>`<div class="profile-line"><div><b>${esc(m.displayName)}${m.uid===creatorUid?' (creador)':''}</b><p class="muted small">${m.disabled?'Desactivada':'Activa'}</p></div>${m.uid!==creatorUid?`<button class="secondary" data-admin="toggle" data-uid="${esc(m.uid)}">${m.disabled?'Reactivar':'Desactivar'}</button>`:''}</div>`).join('');
 $('#inviteList').innerHTML=invites.map(i=>`<div class="profile-line"><div><code class="small">${esc(i.code)}</code><p class="muted small">${esc(i.note)} · ${i.claimedBy?'Utilizado':'Sin utilizar'}</p></div>${!i.claimedBy?`<button class="secondary" data-admin="revoke" data-code="${esc(i.code)}">Revocar</button>`:''}</div>`).join('')||'<p class="muted">No hay códigos generados.</p>';
}
$('#adminSection').onclick=async e=>{const b=e.target.closest('[data-admin]');if(!b||!isAdmin)return;try{if(b.dataset.admin==='approve'){const r=requests.find(x=>x.uid===b.dataset.uid);if(!r)return;await setDoc(doc(db,'profiles',r.uid),{displayName:(r.email?.split('@')[0]||r.name||'Jugador').slice(0,45),avatar:'',bio:'',accent:'violet',joinedAt:serverTimestamp(),inviteCode:'MANUAL',disabled:false,points:0,lastReward:''});logAdmin('Cuenta activada: '+publicUsername(r.uid));toast('Cuenta activada sin código')}
 else if(b.dataset.admin==='toggle'){const m=members.find(x=>x.uid===b.dataset.uid);if(!m||m.uid===creatorUid)return;await updateDoc(doc(db,'profiles',m.uid),{disabled:!m.disabled});logAdmin((m.disabled?'Cuenta reactivada: ':'Cuenta desactivada: ')+publicUsername(m.uid));toast('Permisos actualizados')}
 else if(b.dataset.admin==='revoke'){await deleteDoc(doc(db,'invites',b.dataset.code));logAdmin('Código de invitación revocado');toast('Código revocado')}}catch(err){error(err)}};

$('#editForm').onsubmit=async e=>{e.preventDefault();if(!selected||!active)return toast('No hay juego seleccionado');const btn=e.currentTarget.querySelector('button[type=submit]');if(btn)btn.disabled=true;try{const image=await resolveCoverPicker('edit');if(image.length>600000)throw Error('La portada es demasiado grande');await updateDoc(doc(db,'games',selected.id),{name:$('#editName').value.trim(),platform:$('#editPlatform').value,image,available:$('#editAvailability').value==='available'});$('#editDialog').close();toast('Juego editado')}catch(err){error(err)}finally{if(btn)btn.disabled=false}};
$('#chatMessages').onclick=async e=>{const b=e.target.closest('[data-remove-message]');if(!b||!isAdmin)return;if(!confirm('¿Borrar este mensaje del chat?'))return;try{await deleteDoc(doc(db,'chat',b.dataset.removeMessage));logAdmin('Mensaje del chat global eliminado');toast('Mensaje eliminado')}catch(e){error(e)}};

// Navegación independiente sin recargar la aplicación ni perder los listeners.
let currentPane='library',avatarRemoval=false;
function setupNavigation(){
 const root=$('#privateApp');if(!root)return;
 const nav=document.createElement('nav');nav.className='gs-nav';nav.setAttribute('aria-label','Secciones de GameShare');
 const panes={};const labels=[['library','Biblioteca'],['mine','Mis juegos'],['trades','Solicitudes'],['chat','Chat'],['hub','Más'],['profile','Mi cuenta'],['admin','Administración']];
 for(const [id,label] of labels){const btn=document.createElement('button');btn.type='button';const paths={hub:'<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>',library:'<rect x="3" y="7" width="18" height="12" rx="5"/><path d="M7 11v4m-2-2h4m6-1h.01m3 2h.01"/>',mine:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',trades:'<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>',chat:'<path d="M21 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4Z"/><path d="M8 11h8"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',admin:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>'};btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[id]+'</svg><span>'+label+'</span>'+(id==='trades'?'<span class="gs-nav-count" hidden></span>':'');btn.dataset.pane=id;btn.setAttribute('aria-selected','false');btn.onclick=()=>{switchPane(id);window.scrollTo({top:0,behavior:'auto'});};if(id==='admin')btn.hidden=!isAdmin;nav.append(btn);const pane=document.createElement('div');pane.className='gs-pane';pane.dataset.paneContent=id;pane.hidden=true;panes[id]=pane;root.append(pane)}
 root.prepend(nav);
 const hero=root.querySelector('.hero')||document.querySelector('.hero');
 // La cabecera hero está fuera de privateApp; se mantiene como portada.
 const stats=root.querySelector('.stats'),tools=root.querySelector('.tools'),gamesEl=$('#games');
 if(stats)panes.library.append(stats);
 if(tools)panes.library.append(tools);
 if(gamesEl)panes.library.append(gamesEl);
 const chat=root.querySelector('.chat-section');if(chat)panes.chat.append(chat);
 
 const admin=$('#adminSection');if(admin)panes.admin.append(admin);
 const mine=document.createElement('div');mine.innerHTML='<h2 class="gs-heading">Mis juegos y préstamos</h2><p class="muted">Consulta los juegos que has compartido y comprueba las devoluciones pendientes.</p><div class="gs-quick"><button class="primary" id="myAddGame">Añadir juego</button><button class="secondary" id="myHistory">Historial de devoluciones</button></div><div id="loanOverview" class="loan-overview"></div><div id="myGameList" class="grid"></div>';panes.mine.append(mine);
 $('#myAddGame').onclick=()=>$('#add').click();$('#myHistory').onclick=()=>$('#history').click();
 panes.profile.innerHTML='<h2 class="gs-heading">Mi cuenta</h2><div class="gs-profile-summary"><img id="gsProfilePic" alt="Foto de perfil"><div><h2 id="gsProfileName">Mi perfil</h2><p class="muted" id="gsProfileBio">Personaliza tu cuenta</p><p class="gs-profile-points" id="gsProfilePoints"></p></div></div><button class="primary" id="gsEditProfile">Editar perfil y foto</button><p class="gs-help">Solo tú puedes modificar tu perfil. Los permisos se gestionan por separado.</p>';
 $('#gsEditProfile').onclick=()=>openProfile();
 const tradeContent=document.createElement('div');tradeContent.id='gsTradeContent';panes.trades.append(tradeContent);
 switchPane('library');renderTrades();
}
function switchPane(id){if(id==='admin'&&!isAdmin)return;currentPane=id;document.body.dataset.pane=id;document.querySelectorAll('.gs-pane').forEach(el=>el.hidden=el.dataset.paneContent!==id);document.querySelectorAll('.gs-nav button').forEach(el=>{el.setAttribute('aria-selected',String(el.dataset.pane===id));el.hidden=el.dataset.pane==='admin'&&!isAdmin});onlyMine=false;$('#mine').textContent='Solo mis juegos: no';$('#mine').setAttribute('aria-pressed','false');if(id==='mine')renderMine();if(id==='trades')renderTrades();if(id==='library')render();if(id==='profile')updateProfileUI();if(id==='hub')renderExtras();}

// Solicitudes: el propietario decide si acepta. No se modifica un préstamo automáticamente.
function openTradeOffer(target){
 const available=games.filter(g=>g.ownerId===user?.uid&&freeCopy(g)&&canQueueBorrow(g,target.ownerId));
 if(!available.length)return toast('Añade primero un juego disponible para ofrecer');
 const dialog=$('#tradeOfferDialog');
 $('#tradeTargetName').textContent=target.name+' · de '+publicUsername(target.ownerId);
 $('#tradeMyGame').innerHTML=available.map(g=>`<option value="${esc(g.id)}">${esc(g.name)} (${esc(g.platform)})</option>`).join('');
 dialog.dataset.target=target.id;
 dialog.showModal();
}
$('#tradeOfferForm').onsubmit=async e=>{
 e.preventDefault();
 if(!user||!active)return toast('Activa tu cuenta para enviar una propuesta');
 const target=games.find(g=>g.id===$('#tradeOfferDialog').dataset.target);
 const mine=games.find(g=>g.id===$('#tradeMyGame').value);
 if(!target||!mine||target.ownerId===user?.uid||mine.ownerId!==user.uid||target.loan||mine.loan||target.available===false||mine.available===false||!canQueueBorrow(target,user.uid)||!canQueueBorrow(mine,target.ownerId))return toast('Comprueba la disponibilidad de los juegos');
 try{
  await addDoc(collection(db,'tradeRequests'),{kind:'exchange',gameId:target.id,gameName:target.name,offeredGameId:mine.id,offeredGameName:mine.name,ownerId:target.ownerId,fromId:user.uid,fromName:publicUsername(user.uid),status:'pending',createdAt:serverTimestamp()});
  $('#tradeOfferDialog').close();toast('Propuesta de intercambio enviada');
 }catch(err){error(err)}
};
function renderTrades(){
 updateRequestCounter();renderExtras();const el=document.querySelector('#gsTradeContent');if(!el)return;
 if(!user){el.innerHTML='<p>Inicia sesión para ver las solicitudes.</p>';return}
 const relevant=tradeRequests.filter(t=>t.ownerId===user.uid||t.fromId===user.uid).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
 el.innerHTML='<h2 class="gs-heading">Solicitudes</h2><p class="muted">Pide juegos ajenos, ofrece uno de los tuyos y acepta o rechaza las propuestas recibidas. Al aceptar, elige la duración y se registrará el préstamo automáticamente. En un intercambio se prestan ambos juegos durante el mismo plazo.</p>'+
 (relevant.length?relevant.map(t=>{
 const received=t.ownerId===user.uid;
 const kind=t.kind==='exchange'?'Intercambio':'Préstamo solicitado';
 const other=received?publicUsername(t.fromId):publicUsername(t.ownerId);
 const label=t.status==='pending'?'Pendiente':t.status==='accepted'?'Aceptada':'Rechazada';
 return `<article class="gs-trade-card"><b>${esc(kind)}</b> · ${esc(label)}<p>${esc(t.gameName||'Juego')} ${t.kind==='exchange'?`↔ ${esc(t.offeredGameName||'Juego ofrecido')}`:''}</p><p class="muted small">${received?'De':'Para'}: ${esc(other)}</p>${received&&t.status==='pending'?`<div class="buttons"><button class="primary" data-trade-action="accepted" data-trade-id="${esc(t.id)}">Aceptar</button><button class="secondary" data-trade-action="rejected" data-trade-id="${esc(t.id)}">Rechazar</button></div>`:''}${t.status==='accepted'?(t.due?`<p class="muted small">Préstamo registrado · Devolución: ${esc(t.due)}</p>`:'<p class="muted small">Solicitud aceptada anteriormente.</p>'):''}</article>`;
 }).join(''):'<p class="muted">Todavía no hay solicitudes. Puedes pedir prestado o proponer un intercambio desde la biblioteca.</p>');
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-trade-action]');if(!b||!user||!active)return;
 const t=tradeRequests.find(t=>t.id===b.dataset.tradeId);
 if(!t||t.ownerId!==user.uid||t.status!=='pending')return;
 if(b.dataset.tradeAction==='accepted'){
  const d=$('#acceptRequestDialog');d.dataset.requestId=t.id;
  $('#acceptRequestTitle').textContent=t.gameName+(t.kind==='exchange'?' ↔ '+t.offeredGameName:'')+' · '+publicUsername(t.fromId);
  $('#acceptDays').value='7';d.showModal();return;
 }
 b.disabled=true;
 try{await updateDoc(doc(db,'tradeRequests',t.id),{status:'rejected'});toast('Solicitud rechazada')}catch(err){error(err)}finally{b.disabled=false}
});
function requestDates(days,now=new Date()){
 const fmt=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const end=new Date(now);end.setDate(end.getDate()+days);return {start:fmt(now),due:fmt(end)};
}
$('#acceptRequestForm').onsubmit=async e=>{
 e.preventDefault();if(!user||!active)return;
 const days=Number($('#acceptDays').value);if(!Number.isInteger(days)||days<1||days>365)return toast('Introduce una duración de 1 a 365 días');
 const id=$('#acceptRequestDialog').dataset.requestId,uid=user.uid,{start,due}=requestDates(days);
 const button=e.currentTarget.querySelector('button[type=submit]');button.disabled=true;
 try{
  await runTransaction(db,async tx=>{
   const ref=doc(db,'tradeRequests',id),rs=await tx.get(ref);if(!rs.exists())throw Error('La solicitud ya no existe');
   const t=rs.data();if(t.ownerId!==uid||t.status!=='pending')throw Error('La solicitud ya no está pendiente');
   const targetRef=doc(db,'games',t.gameId),target=await tx.get(targetRef);
   const offeredRef=t.kind==='exchange'?doc(db,'games',t.offeredGameId):null;
   const offered=offeredRef?await tx.get(offeredRef):null;
   const free=(s,owner)=>s?.exists()&&s.data().ownerId===owner&&!s.data().loan&&s.data().available!==false;
   if(!free(target,uid))throw Error('Tu juego ya no está disponible');
   if(offeredRef&&!free(offered,t.fromId))throw Error('El juego ofrecido ya no está disponible');
   if(!canQueueBorrow(target.data(),t.fromId)||offeredRef&&!canQueueBorrow(offered.data(),uid))throw Error('Una copia está reservada para la primera persona de su lista de espera');
   tx.update(targetRef,loanPatch(target.data(),{borrowerId:t.fromId,borrower:publicUsername(t.fromId),start,due,requestId:id}));
   if(offeredRef)tx.update(offeredRef,loanPatch(offered.data(),{borrowerId:uid,borrower:publicUsername(uid),start,due,requestId:id}));
   tx.update(ref,{status:'accepted',start,due});
  });
  $('#acceptRequestDialog').close();toast('Solicitud aceptada. Préstamo registrado automáticamente');
 }catch(err){error(err)}finally{button.disabled=false}
};

function renderMine(){const el=$('#myGameList');if(!el)return;const own=games.filter(g=>g.ownerId===user?.uid);const overview=$('#loanOverview');if(overview){const lent=own.filter(g=>g.loan);overview.innerHTML='<div><strong>'+lent.length+'</strong><span>Préstamos activos</span></div><div><strong>'+lent.filter(late).length+'</strong><span>Con retraso</span></div>'}el.innerHTML=own.length?groupGames(own).map(group=>{const g=group[0];return '<article class="game"><div class="cover">'+(g.image?'<img loading="lazy" src="'+esc(g.image)+'" alt="">':'Sin portada')+'</div><div class="body"><h3>'+esc(g.name)+'</h3><p class="muted">'+esc(g.platform)+' · '+group.length+' '+(group.length===1?'copia':'copias')+'</p>'+group.map(c=>'<p class="muted small">'+(c.loan?'Prestado a '+esc(borrowerName(c.loan)):c.available===false?'No disponible':'Disponible')+'</p>'+loanDetails(c)).join('')+'<button class="secondary" data-open-game="'+esc(g.id)+'">Gestionar copias</button></div></article>'}).join(''):'<p class="muted">Todavía no has añadido juegos.</p>'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-open-game]');if(b){switchPane('library');$('#platformFilter').value='';$('#statusFilter').value='';$('#query').value=games.find(g=>g.id===b.dataset.openGame)?.name||'';render();window.scrollTo({top:0,behavior:'auto'});}});
function updateProfileUI(){const name=$('#gsProfileName'),pic=$('#gsProfilePic'),bio=$('#gsProfileBio'),points=$('#gsProfilePoints');if(name)name.textContent=user&&profile?displayAlias(user.uid):'Mi cuenta';if(bio)bio.textContent=profile?.bio||'Sin biografía';if(pic){const src=avatarData||profile?.avatar||'';if(src){pic.src=src;pic.style.display='block'}else pic.style.display='none'}if($('#avatarPreview')){const src=avatarRemoval?'':avatarData||profile?.avatar||'';if(src)$('#avatarPreview').src=src;else $('#avatarPreview').removeAttribute('src')}if(points)points.textContent=user?lendingPoints(user.uid)+' puntos · '+sharingLevel(lendingPoints(user.uid)):'';if(currentPane==='mine')renderMine();}
function openProfile(){if(!profile)return;avatarRemoval=false;$('#pName').value=profile.displayName;$('#pBio').value=profile.bio;$('#pAccent').value=['violet','blue','green','pink','orange'].includes(profile.accent)?profile.accent:'violet';$('#pAvatarFile').value='';updateProfileUI();$('#profileDialog').showModal();}
$('#removeAvatar').onclick=()=>{avatarRemoval=true;$('#pAvatarFile').value='';$('#avatarPreview').removeAttribute('src');};
$('#pAvatarFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const img=await shrinkAvatar(file);$('#avatarPreview').src=img;avatarRemoval=false}catch(err){error(err);e.target.value=''}};
async function shrinkAvatar(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Selecciona JPG, PNG o WebP');if(file.size>5*1024*1024)throw Error('La imagen original debe ocupar menos de 5 MB');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const side=160,c=document.createElement('canvas');c.width=c.height=side;const ctx=c.getContext('2d'),n=Math.min(img.naturalWidth,img.naturalHeight),sx=(img.naturalWidth-n)/2,sy=(img.naturalHeight-n)/2;ctx.drawImage(img,sx,sy,n,n,0,0,side,side);let quality=.78,data=c.toDataURL('image/webp',quality);while(data.length>65000&&quality>.32){quality-=.1;data=c.toDataURL('image/webp',quality)}if(data.length>65000)throw Error('No se pudo comprimir la foto suficientemente');return data}finally{URL.revokeObjectURL(url)}}

// Prism: personal space, in-app alerts and optional shared extensions.
const emptyPersonal=()=>({wishes:[],watch:[],seen:[],blocked:[]});
const emptySite=()=>({name:'GameShare',accent:'prism',logo:'',maintenance:false});
let personal=emptyPersonal(),personalReady=false,extraReviews=[],privateMessages=[],personalNotices=[],auditEntries=[],extraUnsubs=[],extraErrors=new Set(),siteState=emptySite(),siteReady=false,siteUnsub=null,siteWritable=false,installPrompt=null,hubTab='alerts',dmPeer='',calendarMonth=new Date(),siteFormDirty=false;
const validList=(v,max,len)=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.length<=len).slice(0,max):[];
function sanitizePersonal(p){return {wishes:validList(p?.wishes,50,120),watch:validList(p?.watch,50,160),seen:validList(p?.seen,200,300),blocked:validList(p?.blocked,100,128)}}
function stopExtras(){extraUnsubs.forEach(f=>f());extraUnsubs=[];personal=emptyPersonal();personalReady=false;extraReviews=[];privateMessages=[];personalNotices=[];auditEntries=[];extraErrors.clear();dmPeer='';hubTab='alerts';calendarMonth=new Date();const badge=$('#gsBellCount');if(badge){badge.hidden=true;badge.textContent=''}for(const id of ['gsLendingRanks','gsHubAlerts','gsWishList','gsWatchList','gsPeopleList','gsCalendarList','gsActivityList','gsDmList','gsMemberGames','gsReviewList','gsAuditList','gsAdminLoans','gsCalendarGrid'])$('#'+id)?.replaceChildren();for(const id of ['gsMemberDialog','gsReviewDialog']){const d=$('#'+id);if(d?.open)d.close()}for(const id of ['gsWishInput','gsDmInput','gsReviewText','gsNoticeText'])if($('#'+id))$('#'+id).value='';}
function startExtras(){if(extraUnsubs.length||!user||!active)return;const uid=user.uid;const sub=(key,ref,cb)=>extraUnsubs.push(onSnapshot(ref,s=>{extraErrors.delete(key);cb(s);renderExtras()},e=>{console.warn(key,e.code);extraErrors.add(key);renderExtras()}));
 sub('listas',doc(db,'personalExtras',uid),snap=>{personal=sanitizePersonal(snap.data());personalReady=true;render()});
 sub('reseñas',collection(db,'gameReviews'),snap=>{extraReviews=snap.docs.map(d=>({id:d.id,...d.data()}));render()});
 const dmLists={fromId:[],toId:[]};for(const field of ['fromId','toId'])sub('mensajes '+field,query(collection(db,'privateMessages'),where(field,'==',uid)),snap=>{dmLists[field]=snap.docs.map(d=>({id:d.id,...d.data()}));privateMessages=[...new Map(Object.values(dmLists).flat().map(m=>[m.id,m])).values()].sort((a,b)=>stamp(a)-stamp(b))});
 sub('avisos',query(collection(db,'personalNotices'),where('toId','==',uid)),snap=>{personalNotices=snap.docs.map(d=>({id:d.id,...d.data()}))});
 if(isAdmin)sub('registro',query(collection(db,'adminAudit'),orderBy('createdAt','desc'),limit(50)),snap=>{auditEntries=snap.docs.map(d=>({id:d.id,...d.data()}))});
}
const stamp=x=>x?.createdAt?.seconds||0;
function stopSite(){if(siteUnsub)siteUnsub();siteUnsub=null;siteReady=false;siteWritable=false;siteState=emptySite();siteFormDirty=false;applySite();}
function watchSite(u){siteUnsub=onSnapshot(doc(db,'settings','site'),snap=>{if(user?.uid!==u.uid)return;const prior=siteState.maintenance,had=siteReady;const d=snap.data()||{};siteState={name:typeof d.name==='string'?d.name.slice(0,40):'GameShare',accent:['prism','turquoise','orange','fuchsia','blue'].includes(d.accent)?d.accent:'prism',logo:typeof d.logo==='string'&&backgroundSource(d.logo)?d.logo:'',maintenance:d.maintenance===true};siteReady=true;siteWritable=true;applySite();if(isAdmin&&!siteFormDirty)loadSiteForm();if(had&&prior!==siteState.maintenance&&!isAdmin){location.reload();return}if(active)startData();renderExtras()},e=>{console.warn('Configuración del sitio',e.code);siteReady=true;siteWritable=false;applySite();if(active)startData();renderExtras()});}
function applySite(){const logo=$('.logo');if(logo){logo.replaceChildren();if(siteState.logo){const img=new Image();img.src=siteState.logo;img.alt='';img.className='gs-site-logo';logo.append(img);logo.classList.add('custom-logo')}else logo.classList.remove('custom-logo');if(siteState.name==='GameShare'){logo.append(document.createTextNode('Game'));const part=document.createElement('span');part.textContent='Share';logo.append(part)}else logo.append(document.createTextNode(siteState.name))}document.title=siteState.name+' · Biblioteca compartida';document.body.dataset.siteAccent=siteState.accent;document.body.classList.toggle('gs-maintenance',siteState.maintenance&&!isAdmin&&!!user);const notice=$('#gsMaintenanceNotice');if(notice)notice.hidden=!(siteState.maintenance&&!!user&&!isAdmin);}
function loadSiteForm(){if(!$('#gsSiteName'))return;$('#gsSiteName').value=siteState.name;$('#gsSiteAccent').value=siteState.accent;$('#gsSiteMaintenance').checked=siteState.maintenance;$('#gsSiteResetLogo').checked=false;$('#gsSiteLogo').value='';siteFormDirty=false;}
async function changePersonal(fn){if(!active||!user||!personalReady)return toast('Las funciones nuevas necesitan las reglas actualizadas.');const uid=user.uid;try{await runTransaction(db,async tx=>{const ref=doc(db,'personalExtras',uid),snap=await tx.get(ref);const next=fn(sanitizePersonal(snap.data()));tx.set(ref,sanitizePersonal(next))});return true;}catch(e){error(e);return false;}}
function reviewSummary(id){const a=extraReviews.filter(x=>x.gameId===id&&Number.isInteger(x.score)&&x.score>=1&&x.score<=10);return a.length?' · '+(a.reduce((n,r)=>n+r.score,0)/a.length).toFixed(1)+'/10':''}
function alertItems(){if(!user)return [];const uid=user.uid,items=[];const add=(key,title,description)=>items.push({key,title,description});
 for(const t of tradeRequests){if(t.ownerId===uid&&t.status==='pending')add('request:'+t.id,'Solicitud recibida',t.gameName);if(t.fromId===uid&&['accepted','rejected'].includes(t.status))add('result:'+t.id+':'+t.status,t.status==='accepted'?'Solicitud aceptada':'Solicitud rechazada',t.gameName);}
 for(const g of games){if(returnPending(g)&&g.ownerId===uid)add('return:'+g.id+':'+(g.returnRequest.createdAt?.seconds||0),'Solicitud de devolución',g.name+' · '+publicUsername(g.loan.borrowerId));if(freeCopy(g)&&waitQueue(g)[0]===uid)add('queue:'+g.id+':'+(g.createdAt?.seconds||0)+':'+(waitQueue(g).length),'Es tu turno en la lista de espera',g.name+' · '+publicUsername(g.ownerId));if(g.loan&&(g.ownerId===uid||g.loan.borrowerId===uid)){const days=dayDiff(today(),g.loan.due);if(Number.isFinite(days)&&days<=3)add('due:'+g.id+':'+g.loan.due+(days<0?':late':''),days<0?'Devolución atrasada':days===0?'Devolución hoy':'Devolución en '+days+' días',g.name+' · '+g.loan.due);}if(personal.watch.includes(g.id)&&!g.loan&&g.available!==false)add('watch:'+g.id,'Juego disponible',g.name);if(!g.loan&&g.available!==false&&g.ownerId!==uid&&personal.wishes.some(w=>searchText(g.name).includes(searchText(w))))add('wish:'+g.id,'Juego de tu lista de deseos',g.name);}
 for(const m of privateMessages)if(m.toId===uid&&!personal.blocked.includes(m.fromId))add('dm:'+m.id,'Mensaje privado',publicUsername(m.fromId));for(const n of personalNotices)add('notice:'+n.id,'Aviso del administrador',n.text);return items;
}
function cardList(items,empty){return items.length?items.join(''):'<p class="muted gs-extra-empty">'+esc(empty)+'</p>'}
function renderExtras(){const root=$('#gsHub');if(!root||!active||!user)return;renderRanking();const alerts=alertItems(),unread=alerts.filter(a=>!personal.seen.includes(a.key));const count=$('#gsBellCount');if(count){count.hidden=!unread.length;count.textContent=unread.length>99?'99+':String(unread.length)}const more=$('.gs-nav [data-pane=hub]');if(more)more.setAttribute('aria-label',unread.length?'Más: '+unread.length+' notificaciones':'Más');
 $('#gsExtraStatus').textContent=extraErrors.size?'Algunas funciones necesitan publicar las nuevas reglas de Firestore.':!personalReady?'Cargando tus listas…':'';
 const target=$('#gsHubAlerts');target.innerHTML=cardList(alerts.map(a=>'<article class="gs-extra-row"><div><b>'+esc(a.title)+'</b><p>'+esc(a.description)+'</p></div>'+(personal.seen.includes(a.key)?'<span class="muted small">Leída</span>':'<button type="button" class="secondary" data-mark-alert="'+esc(a.key)+'">Marcar leída</button>')+'</article>'),'No tienes notificaciones.');
 $('#gsWishList').innerHTML=cardList(personal.wishes.map(w=>'<article class="gs-extra-row"><div><b>'+esc(w)+'</b></div><button class="secondary" type="button" data-remove-wish="'+esc(w)+'">Quitar</button></article>'),'Tu lista de deseos está vacía.');
 $('#gsQueueList').innerHTML=cardList(games.filter(g=>waitQueue(g).includes(user.uid)||g.ownerId===user.uid&&waitQueue(g).length).map(g=>{const q=waitQueue(g),pos=q.indexOf(user.uid);return '<article class="gs-extra-row"><div><b>'+esc(g.name)+'</b><p>'+esc(g.platform)+' · '+(pos>=0?'Tu posición: '+(pos+1)+(pos===0&&freeCopy(g)?' · Es tu turno':''):'En espera: '+q.length+' · Siguiente: '+esc(publicUsername(q[0])))+'</p></div><button class="secondary" type="button" data-open-game="'+esc(g.id)+'">Ver copia</button>'+(pos>=0?'<button class="secondary" type="button" data-leave-queue="'+esc(g.id)+'">Salir</button>':'')+'</article>'}),'No tienes listas de espera activas.');
 $('#gsWatchList').innerHTML=cardList(personal.watch.map(id=>{const g=games.find(x=>x.id===id);return '<article class="gs-extra-row"><div><b>'+esc(g?.name||'Juego eliminado')+'</b><p>'+esc(!g?'Ya no está en la biblioteca':g.loan?'Prestado':g.available===false?'No disponible':'Disponible')+'</p></div><button class="secondary" type="button" data-watch-game="'+esc(id)+'">Quitar</button></article>'}),'Pulsa «Avisarme» en un juego no disponible.');
 $('#gsPeopleList').innerHTML=cardList(members.filter(m=>!m.disabled).map(m=>'<article class="gs-extra-row"><div><b>'+esc(displayAlias(m.uid))+'</b><p>'+games.filter(g=>g.ownerId===m.uid).length+' juegos</p></div><button class="secondary" type="button" data-view-member="'+esc(m.uid)+'">Ver perfil</button></article>'),'No hay usuarios todavía.');
 const myLoans=games.filter(g=>g.loan&&(g.ownerId===user.uid||g.loan.borrowerId===user.uid)).sort((a,b)=>String(a.loan.due).localeCompare(String(b.loan.due)));
 renderCalendar(myLoans);
 $('#gsCalendarList').innerHTML=cardList(myLoans.map(g=>'<article class="gs-extra-row"><div class="gs-date-tile">'+esc(g.loan.due?.slice(8)||'—')+'<small>'+esc(g.loan.due?.slice(0,7)||'')+'</small></div><div><b>'+esc(g.name)+'</b><p>'+esc(g.ownerId===user.uid?'Te lo devuelve '+borrowerName(g.loan):'Devuélvelo a '+publicUsername(g.ownerId))+'</p></div>'+(g.loan.borrowerId===user.uid?'<button type="button" class="secondary" data-return-copy="'+esc(g.id)+'">'+(returnPending(g)?'Cancelar devolución':'Solicitar devolución')+'</button>':'')+'</article>'),'No tienes devoluciones pendientes.');
 $('#gsActivityList').innerHTML=cardList([...games].sort((a,b)=>stamp(b)-stamp(a)).slice(0,12).map(g=>'<article class="gs-extra-row"><div><b>'+esc(g.name)+'</b><p>Añadido por '+esc(publicUsername(g.ownerId))+' · '+esc(g.platform)+'</p></div></article>'),'Todavía no hay juegos nuevos.');
 fillMembers($('#gsDmPeer'),dmPeer,true);if(!dmPeer&&$('#gsDmPeer').value)dmPeer=$('#gsDmPeer').value;renderDm();
 if(isAdmin){fillMembers($('#gsNoticeTo'),$('#gsNoticeTo').value,false);$('#gsAuditList').innerHTML=cardList(auditEntries.map(a=>'<article class="gs-extra-row"><div><b>'+esc(a.action)+'</b><p>'+esc(a.createdAt?.toDate?.().toLocaleString('es-ES')||'')+'</p></div></article>'),'Aún no hay acciones nuevas registradas.');$('#gsAdminLoans').innerHTML=cardList(games.filter(g=>g.loan).map(g=>'<article class="gs-extra-row"><div><b>'+esc(g.name)+'</b><p>'+esc(publicUsername(g.ownerId))+' → '+esc(borrowerName(g.loan))+' · '+esc(g.loan.due)+'</p></div><button type="button" class="secondary" data-admin-return="'+esc(g.id)+'">Registrar devolución</button></article>'),'No hay préstamos activos.');$('#gsSiteState').textContent=siteWritable?'Configuración disponible.':'Publica las reglas nuevas para activar la personalización.';}
}
function renderCalendar(loans){const grid=$('#gsCalendarGrid');if(!grid)return;const y=calendarMonth.getFullYear(),m=calendarMonth.getMonth();$('#gsCalendarMonth').textContent=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(new Date(y,m,1));const offset=(new Date(y,m,1).getDay()+6)%7,days=new Date(y,m+1,0).getDate();const cells=['L','M','X','J','V','S','D'].map(x=>'<div class="gs-cal-weekday">'+x+'</div>');for(let k=0;k<offset;k++)cells.push('<div class="gs-cal-empty"></div>');for(let day=1;day<=days;day++){const date=y+'-'+String(m+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'),due=loans.filter(g=>g.loan.due===date);cells.push('<div class="'+(due.length?'gs-cal-due ':'')+(date===today()?'gs-cal-today':'')+'"'+(due.length?' title="'+esc(due.map(g=>g.name).join(', '))+'"':'')+'>'+day+(due.length?'<small>'+due.length+' dev.</small>':'')+'</div>')}grid.innerHTML=cells.join('')}
function fillMembers(el,selected,excludeMe){if(!el)return;const list=members.filter(m=>!m.disabled&&(!excludeMe||m.uid!==user?.uid));const value=list.some(m=>m.uid===selected)?selected:list[0]?.uid||'';el.replaceChildren(...list.map(m=>{const o=document.createElement('option');o.value=m.uid;o.textContent=publicUsername(m.uid);return o}));el.value=value;}
function renderDm(){const root=$('#gsDmList');if(!root)return;const blocked=personal.blocked.includes(dmPeer);$('#gsBlockPeer').textContent=blocked?'Desbloquear usuario':'Bloquear usuario';$('#gsBlockPeer').disabled=!dmPeer;$('#gsDmInput').disabled=blocked||!dmPeer;$('#gsDmSend').disabled=blocked||!dmPeer;const msgs=privateMessages.filter(m=>(m.fromId===dmPeer&&m.toId===user?.uid)||(m.fromId===user?.uid&&m.toId===dmPeer));root.innerHTML=blocked?'<p class="muted">Usuario bloqueado.</p>':cardList(msgs.slice(-100).map(m=>'<div class="chat-msg '+(m.fromId===user?.uid?'mine':'')+'"><div class="chat-meta">'+esc(publicUsername(m.fromId))+'</div><div class="chat-body">'+esc(m.text)+'</div></div>'),'No hay mensajes con este usuario.');}
function showHub(tab){hubTab=tab;switchPane('hub');for(const b of document.querySelectorAll('[data-hub-tab]'))b.setAttribute('aria-pressed',String(b.dataset.hubTab===tab));for(const p of document.querySelectorAll('[data-hub-panel]'))p.hidden=p.dataset.hubPanel!==tab;renderExtras();window.scrollTo({top:0,behavior:'auto'});}
function reviewDialog(id){const g=games.find(x=>x.id===id);if(!g)return;const d=$('#gsReviewDialog');d.dataset.game=id;$('#gsReviewTitle').textContent=g.name;const mine=extraReviews.find(r=>r.gameId===id&&r.uid===user.uid);$('#gsReviewScore').value=mine?.score||8;$('#gsReviewText').value=mine?.text||'';$('#gsReviewList').innerHTML=cardList(extraReviews.filter(r=>r.gameId===id).map(r=>'<article class="gs-extra-row"><div><b>'+esc(publicUsername(r.uid))+' · '+esc(r.score)+'/10</b><p>'+esc(r.text)+'</p></div></article>'),'Todavía no hay reseñas.');d.showModal();}
function memberDialog(uid){const m=members.find(m=>m.uid===uid&&!m.disabled);if(!m)return;$('#gsMemberName').textContent=displayAlias(uid);$('#gsMemberBio').textContent=(m.bio||'Sin biografía')+' · '+lendingPoints(uid)+' puntos · '+sharingLevel(lendingPoints(uid));$('#gsMemberGames').innerHTML=cardList(games.filter(g=>g.ownerId===uid).map(g=>'<article class="gs-extra-row"><div><b>'+esc(g.name)+'</b><p>'+esc(g.platform)+' · '+(g.loan?'Prestado':g.available===false?'No disponible':'Disponible')+'</p></div></article>'),'Todavía no tiene juegos.');const btn=$('#gsMemberMessage');btn.hidden=uid===user.uid;btn.onclick=()=>{$('#gsMemberDialog').close();dmPeer=uid;showHub('messages')};$('#gsMemberDialog').showModal();}
function logAdmin(action){if(isAdmin&&siteWritable)audit(action).catch(e=>console.warn('Registro administrativo',e.code))}
function audit(action,batch){const ref=doc(collection(db,'adminAudit'));const data={action:action.slice(0,240),createdAt:serverTimestamp()};if(batch)batch.set(ref,data);else return setDoc(ref,data);}
function initExtras(){
 const pane=document.querySelector('[data-pane-content="hub"]');if(!pane)return;
 pane.innerHTML='<div id="gsHub"><h2 class="gs-heading">Mi espacio</h2><p id="gsExtraStatus" class="muted small" role="status"></p><div class="gs-hub-tabs">'+[['alerts','Notificaciones'],['wishes','Deseos y espera'],['people','Usuarios'],['ranking','Puntos'],['calendar','Devoluciones'],['activity','Actividad'],['messages','Mensajes privados']].map(([k,t])=>'<button type="button" class="secondary" data-hub-tab="'+k+'" aria-pressed="'+(k==='alerts')+'">'+t+'</button>').join('')+'</div><section class="card-section" data-hub-panel="alerts"><h2>Notificaciones</h2><button type="button" class="secondary" id="gsReadAll">Marcar todas como leídas</button><div id="gsHubAlerts"></div></section><section class="card-section" data-hub-panel="wishes" hidden><h2>Lista de deseos</h2><form class="row-fields" id="gsWishForm"><input id="gsWishInput" maxlength="120" placeholder="Nombre del juego" required><button class="primary" type="submit">Añadir</button></form><div id="gsWishList"></div><h2>Lista de espera</h2><p class="muted small">Las personas se atienden por orden de llegada. La primera tiene prioridad cuando se libera una copia.</p><div id="gsQueueList"></div><h2>Avisos anteriores</h2><div id="gsWatchList"></div></section><section class="card-section" data-hub-panel="people" hidden><h2>Usuarios de GameShare</h2><div id="gsPeopleList"></div></section><section class="card-section" data-hub-panel="ranking" hidden><h2>Quién más comparte</h2><div class="gs-points-hero"><span class="gs-crown-symbol">👑</span><div><p>Mis puntos de comunidad</p><strong id="gsMyLendingPoints">0 puntos</strong></div></div><p class="muted small">Gana 10 puntos por cada préstamo completado registrado en el historial. La corona distingue a quien más comparte (si hay empate, a todos los líderes). Los puntos son de reconocimiento, no se compran, se transfieren ni cambian el orden de espera.</p><div id="gsLendingRanks"></div></section><section class="card-section" data-hub-panel="calendar" hidden><h2>Calendario de devoluciones</h2><div class="gs-calendar-controls"><button type="button" class="secondary" id="gsCalendarPrev" aria-label="Mes anterior">‹</button><span class="gs-cal-month" id="gsCalendarMonth"></span><button type="button" class="secondary" id="gsCalendarNext" aria-label="Mes siguiente">›</button></div><div class="gs-calendar" id="gsCalendarGrid"></div><div id="gsCalendarList"></div></section><section class="card-section" data-hub-panel="activity" hidden><h2>Últimos juegos añadidos</h2><div id="gsActivityList"></div></section><section class="card-section" data-hub-panel="messages" hidden><h2>Mensajes privados</h2><p class="muted small">En la web, solo las cuentas participantes pueden leer estos mensajes. No están cifrados de extremo a extremo. No compartas información personal sensible.</p><div class="row-fields"><select id="gsDmPeer" aria-label="Usuario"></select><button type="button" class="secondary" id="gsBlockPeer">Bloquear usuario</button></div><div class="chat-messages" id="gsDmList"></div><form id="gsDmForm" class="chat-compose"><input id="gsDmInput" maxlength="500" required placeholder="Mensaje privado"><button class="primary" id="gsDmSend" type="submit">Enviar</button></form></section><section class="card-section"><h2>Instalar aplicación</h2><button class="primary" type="button" id="gsInstall">Instalar GameShare</button><p class="muted small" id="gsInstallHelp">En iPhone, abre Safari → Compartir → Añadir a pantalla de inicio.</p></section></div>';
 $('#gsCalendarPrev').onclick=()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);renderExtras()};$('#gsCalendarNext').onclick=()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);renderExtras()};$('#gsSiteForm').addEventListener('input',()=>siteFormDirty=true);
 $('#gsBell').onclick=()=>{if(active)showHub('alerts');else toast('Inicia sesión para ver las notificaciones')};
 $('#gsReadAll').onclick=()=>changePersonal(p=>({...p,seen:[...new Set([...p.seen,...alertItems().map(a=>a.key)])].slice(-200)}));
 $('#gsWishForm').onsubmit=async e=>{e.preventDefault();const input=$('#gsWishInput'),v=input.value.trim();if(!v)return;if(await changePersonal(p=>({...p,wishes:[...new Set([...p.wishes,v])].slice(0,50)})))input.value=''};
 $('#gsDmPeer').onchange=e=>{dmPeer=e.target.value;renderDm()};$('#gsBlockPeer').onclick=()=>{if(dmPeer)changePersonal(p=>({...p,blocked:p.blocked.includes(dmPeer)?p.blocked.filter(x=>x!==dmPeer):[...p.blocked,dmPeer]}))};
 $('#gsDmForm').onsubmit=async e=>{e.preventDefault();if(!active||!dmPeer||personal.blocked.includes(dmPeer))return;const input=$('#gsDmInput'),msg=input.value.trim(),b=$('#gsDmSend');if(!msg)return;b.disabled=true;try{await addDoc(collection(db,'privateMessages'),{fromId:user.uid,toId:dmPeer,text:msg,createdAt:serverTimestamp()});input.value='';}catch(err){error(err)}finally{b.disabled=false}};
 $('#gsReviewForm').onsubmit=async e=>{e.preventDefault();const id=$('#gsReviewDialog').dataset.game;if(!active||!id)return;try{await setDoc(doc(db,'gameReviews',id+'_'+user.uid),{gameId:id,uid:user.uid,score:Number($('#gsReviewScore').value),text:$('#gsReviewText').value.trim(),updatedAt:serverTimestamp()});$('#gsReviewDialog').close();toast('Reseña guardada')}catch(err){error(err)}};
 $('#gsInstall').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null}else toast('Usa la opción Instalar aplicación o Añadir a pantalla de inicio del navegador')};
 $('#gsSiteForm').onsubmit=async e=>{e.preventDefault();if(!active||!isAdmin||!siteWritable)return toast('Publica las reglas nuevas primero');try{const file=$('#gsSiteLogo').files[0];const next={name:$('#gsSiteName').value.trim(),accent:$('#gsSiteAccent').value,logo:$('#gsSiteResetLogo').checked?'':file?await compressBackground(file):siteState.logo,maintenance:$('#gsSiteMaintenance').checked,updatedAt:serverTimestamp()};if(!next.name)return toast('Escribe un nombre');const batch=writeBatch(db);batch.set(doc(db,'settings','site'),next);audit('Configuración del sitio actualizada'+(next.maintenance?' · Mantenimiento activado':''),batch);await batch.commit();siteFormDirty=false;$('#gsSiteLogo').value='';$('#gsSiteResetLogo').checked=false;toast('Configuración publicada')}catch(err){error(err)}};
 $('#gsSiteLoad').onclick=()=>{loadSiteForm();toast('Configuración cargada en el formulario')};
 $('#gsNoticeForm').onsubmit=async e=>{e.preventDefault();if(!isAdmin||!active)return;const toId=$('#gsNoticeTo').value,text=$('#gsNoticeText').value.trim();if(!toId||!text)return;try{const batch=writeBatch(db);batch.set(doc(collection(db,'personalNotices')),{toId,text,createdAt:serverTimestamp()});audit('Aviso individual a '+publicUsername(toId),batch);await batch.commit();$('#gsNoticeText').value='';toast('Aviso enviado')}catch(err){error(err)}};
 $('#gsExportBackup').onclick=()=>{if(!active||!isAdmin)return;const data={exportedAt:new Date().toISOString(),games,history,profiles:members.map(({uid,displayName,bio,disabled})=>({uid,displayName,bio,disabled})),site:siteState};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='gameshare-export-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 document.addEventListener('click',async e=>{const b=e.target.closest('[data-hub-tab],[data-view-member],[data-watch-game],[data-review-game],[data-mark-alert],[data-remove-wish],[data-admin-return],[data-leave-queue],[data-return-copy]');if(!b||!active||!user)return;const d=b.dataset;
 if(d.leaveQueue||d.returnCopy){const g=games.find(x=>x.id===(d.leaveQueue||d.returnCopy));if(!g)return;try{if(d.leaveQueue)await changeQueue(g,'queue-leave');else await requestReturn(g,returnPending(g))}catch(err){error(err)}return}if(d.hubTab)return showHub(d.hubTab);if(d.viewMember)return memberDialog(d.viewMember);if(d.reviewGame)return reviewDialog(d.reviewGame);if(d.markAlert)return changePersonal(p=>({...p,seen:[...new Set([...p.seen,d.markAlert])].slice(-200)}));if(d.removeWish)return changePersonal(p=>({...p,wishes:p.wishes.filter(w=>w!==d.removeWish)}));if(d.watchGame)return changePersonal(p=>({...p,watch:p.watch.includes(d.watchGame)?p.watch.filter(x=>x!==d.watchGame):[...p.watch,d.watchGame].slice(0,50)}));
 if(d.adminReturn&&isAdmin&&confirm('¿Registrar la devolución de este préstamo? Comprueba antes que se ha devuelto.'))try{await runTransaction(db,async tx=>{const ref=doc(db,'games',d.adminReturn),snap=await tx.get(ref),g=snap.data();if(!g?.loan)throw Error('Ya está devuelto');tx.set(doc(collection(db,'history')),{gameName:g.name,ownerId:g.ownerId,ownerName:publicUsername(g.ownerId),borrower:g.loan.borrower||borrowerName(g.loan),borrowerId:g.loan.borrowerId||'',start:g.loan.start,due:g.loan.due,returned:today(),returnedAt:serverTimestamp()});tx.update(ref,{loan:null,returnRequest:null});audit('Devolución administrativa: '+g.name,tx)});toast('Devolución registrada')}catch(err){error(err)}
 });
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('PWA',e));

setupNavigation();
initExtras();

document.addEventListener('submit',e=>e.target.closest('dialog')?.querySelector('.form-error')?.remove(),true);

// Aviso global: una sola ficha de Firestore, editable exclusivamente por el creador.
let announcementDraftDirty=false;
function resetAnnouncement(){
 $('#gsAnnouncement').classList.add('hidden');$('#gsAnnouncementText').textContent='';
 $('#gsAnnouncementInput').value='';$('#gsAnnouncementState').textContent='';announcementDraftDirty=false;
}
function renderAnnouncement(data){
 const text=typeof data?.text==='string'?data.text:'';
 $('#gsAnnouncementText').textContent=text;
 $('#gsAnnouncement').classList.toggle('hidden',!(active&&data?.visible===true&&text.trim()));
 if(isAdmin){if(!announcementDraftDirty)$('#gsAnnouncementInput').value=text;$('#gsAnnouncementState').textContent=data?.visible&&text.trim()?'Anuncio publicado':'Sin anuncio visible';}
}
$('#gsAnnouncementInput').addEventListener('input',()=>{announcementDraftDirty=true});
async function saveAnnouncement(visible){
 if(!active||!isAdmin||!user||user.uid!==creatorUid)return;
 const text=$('#gsAnnouncementInput').value.trim();
 if(visible&&!text)return toast('Escribe un mensaje para publicar');
 const buttons=[$('#gsAnnouncementPublish'),$('#gsAnnouncementHide')];buttons.forEach(b=>b.disabled=true);
 try{await setDoc(doc(db,'settings','announcement'),{text,visible,updatedAt:serverTimestamp()});announcementDraftDirty=false;toast(visible?'Anuncio publicado':'Anuncio ocultado');}
 catch(e){error(e)}finally{buttons.forEach(b=>b.disabled=false)}
}
$('#gsAnnouncementForm').addEventListener('submit',e=>{e.preventDefault();saveAnnouncement(true)});
$('#gsAnnouncementHide').addEventListener('click',()=>saveAnnouncement(false));

// Images inserted into sections, never behind content.
let bgConfig=null,bgBusy=false;
const imageSections={library:'Biblioteca',mine:'Mis juegos',trades:'Solicitudes',chat:'Chat',profile:'Mi cuenta',hub:'Mi espacio',admin:'Administración'};
const imagePositions={top:'Inicio',middle:'En medio',bottom:'Final'};
function originalBackground(){return Array.from({length:5},(_,i)=>`./assets/memes/meme-${i+1}.jpg`)}
function backgroundSource(s){return typeof s==='string'&&s.length<=90000&&(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)||originalBackground().includes(s))}
function resetBackground(){bgConfig=null;document.querySelectorAll('.gs-inline-image').forEach(el=>el.remove());$('#gsBgList').replaceChildren();$('#gsBgState').textContent='Cargando configuración…';setBgButtons()}
function setBgButtons(){for(const el of document.querySelectorAll('#gsBgToggle,#gsBgForm button,#gsBgList button,#gsBgList select'))el.disabled=!bgConfig||bgBusy||!isAdmin||!active}
function makeSelect(options,value){const el=document.createElement('select');for(const [key,label] of Object.entries(options)){const op=document.createElement('option');op.value=key;op.textContent=label;el.append(op)}el.value=value;return el}
function renderBackground(data){bgConfig=data?{enabled:data.enabled===true,images:Array.isArray(data.images)?data.images.filter(i=>i&&backgroundSource(i.src)&&Object.hasOwn(imageSections,i.section)&&Object.hasOwn(imagePositions,i.position)).slice(0,8):[]}:{enabled:true,images:[]};
 document.querySelectorAll('.gs-inline-image').forEach(el=>el.remove());
 if(active&&bgConfig.enabled){for(const item of bgConfig.images){const pane=document.querySelector(`[data-pane-content="${item.section}"]`);if(!pane)continue;const div=document.createElement('div');div.className='gs-inline-image';div.dataset.position=item.position;const img=new Image();img.src=item.src;img.alt='Imagen publicada por el administrador';img.loading='lazy';img.onerror=()=>{div.hidden=true};div.append(img);if(item.position==='top'){const anchor=[...pane.children].find(n=>!n.classList.contains('gs-inline-image'));pane.insertBefore(div,anchor||null)}else if(item.position==='middle'){const nodes=[...pane.children].filter(n=>!n.classList.contains('gs-inline-image'));const anchor=nodes.length>1?nodes[Math.ceil(nodes.length/2)]:null;if(anchor)pane.insertBefore(div,anchor);else if(nodes[0]&&nodes[0].children.length>1){const inner=[...nodes[0].children].filter(n=>!n.classList.contains('gs-inline-image'));nodes[0].insertBefore(div,inner[Math.ceil(inner.length/2)]||null)}else pane.append(div)}else pane.append(div)}}
 if(isAdmin){$('#gsBgToggle').textContent=bgConfig.enabled?'Ocultar imágenes para todos':'Mostrar imágenes para todos';$('#gsBgState').textContent=(bgConfig.enabled?'Visibles':'Ocultas')+' · '+bgConfig.images.length+'/8 imágenes';$('#gsBgList').replaceChildren(...bgConfig.images.map((item,i)=>{const div=document.createElement('div'),img=new Image(),section=makeSelect(imageSections,item.section),pos=makeSelect(imagePositions,item.position),save=document.createElement('button'),remove=document.createElement('button');img.src=item.src;img.alt='Imagen '+(i+1);save.type=remove.type='button';save.className=remove.className='secondary';save.textContent='Mover';remove.textContent='Quitar';save.onclick=()=>changeBackground(c=>({...c,images:c.images.map((x,j)=>j===i?{...x,section:section.value,position:pos.value}:x)}));remove.onclick=()=>changeBackground(c=>({...c,images:c.images.filter((_,j)=>j!==i)}));div.append(img,section,pos,save,remove);return div}));}setBgButtons()}
async function changeBackground(change){if(!active||!isAdmin||user?.uid!==creatorUid||!bgConfig||bgBusy)return;bgBusy=true;setBgButtons();try{const ref=doc(db,'settings','sectionImages');await runTransaction(db,async tx=>{const snap=await tx.get(ref);const current=snap.exists()?snap.data():{enabled:true,images:[]};const next=change(current);tx.set(ref,{enabled:next.enabled,images:next.images,updatedAt:serverTimestamp()})});logAdmin('Imágenes de secciones actualizadas');toast('Imágenes actualizadas para todos')}catch(e){error(e)}finally{bgBusy=false;setBgButtons()}}
$('#gsBgToggle').onclick=()=>changeBackground(c=>({...c,enabled:!c.enabled}));
async function compressBackground(file){if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('Selecciona JPG, PNG o WebP de hasta 5 MB');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');const ctx=c.getContext('2d');for(const max of [500,360,240]){const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));ctx.fillStyle='#0c1420';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);for(const q of [.8,.6,.4]){const data=c.toDataURL('image/jpeg',q);if(data.length<=90000)return data}}throw Error('No se pudo reducir la imagen')}finally{URL.revokeObjectURL(url)}}

$('#gsBgForm').onsubmit=async e=>{e.preventDefault();if(!active||!isAdmin||!bgConfig||bgBusy)return;try{const file=$('#gsBgFile').files[0];const src=file?await compressBackground(file):$('#gsBgOriginal').value;if(!backgroundSource(src))throw Error('Elige una imagen');const item={src,section:$('#gsBgSection').value,position:$('#gsBgPosition').value};await changeBackground(c=>{if(c.images.length>=8)throw Error('Máximo 8 imágenes');return {...c,images:[...c.images,item]}});$('#gsBgFile').value=''}catch(err){error(err)}};
// Reinsert if a content refresh removed an inserted image.
let inlineQueued=false;
const inlineObserver=new MutationObserver(()=>{if(!bgConfig?.enabled||!active||inlineQueued||document.querySelectorAll('.gs-inline-image').length===bgConfig.images.length)return;inlineQueued=true;queueMicrotask(()=>{inlineObserver.disconnect();try{if(bgConfig)renderBackground(bgConfig)}finally{inlineQueued=false;inlineObserver.observe($('#privateApp'),{childList:true,subtree:true})}})});
inlineObserver.observe($('#privateApp'),{childList:true,subtree:true});
function renderAdminStats(){if(!isAdmin)return;const el=$('#gsAdminStats');if(!el)return;const values=[['Usuarios activos',members.filter(m=>!m.disabled).length],['Juegos',games.length],['Prestados',games.filter(g=>g.loan).length],['Atrasados',games.filter(g=>g.loan&&late(g)).length],['Sin portada',games.filter(g=>!g.image).length],['Solicitudes de alta',requests.filter(r=>!members.some(m=>m.uid===r.uid)).length]];el.innerHTML=values.map(([name,n])=>`<div><strong>${n}</strong><span class="muted small">${name}</span></div>`).join('')}
$('#gsExportGames').onclick=()=>{if(!active||!isAdmin)return;const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';const lines=[['Juego','Plataforma','Propietario','Estado','Devolución'],...games.map(g=>[g.name,g.platform,publicUsername(g.ownerId),g.loan?(late(g)?'Atrasado':'Prestado'):g.available===false?'No disponible':'Disponible',g.loan?.due||''])];const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='GameShare-inventario-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('#gsCheckCovers').onclick=async()=>{if(!active||!isAdmin)return;const b=$('#gsCheckCovers'),el=$('#gsCoverStatus');b.disabled=true;el.textContent='Consultando TheGamesDB…';try{const u=new URL('https://gameshare-caratulas.gameshareapp.workers.dev');u.searchParams.set('name','Minecraft');const r=await fetch(u);if(!r.ok)throw Error('HTTP '+r.status);const j=await r.json();if(j.code&&j.code!==200)throw Error('TheGamesDB '+j.code);const count=j.data?.games?.length||0;el.textContent=count?'Servicio responde: '+count+' resultados para Minecraft.':'Servicio responde, pero no devuelve resultados.'}catch(e){el.textContent='No se pudo consultar el servicio: '+e.message}finally{b.disabled=false}};

$('#gsRepairForm').onsubmit=async e=>{e.preventDefault();const id=$('#gsRepairDialog').dataset.game,g=games.find(x=>x.id===id);if(!active||!g||(!isAdmin&&g.ownerId!==user?.uid))return;const b=e.currentTarget.querySelector('button[type=submit]');b.disabled=true;try{const image=await resolveCoverPicker('repair');await runTransaction(db,async tx=>{const ref=doc(db,'games',id),snap=await tx.get(ref);if(!snap.exists())throw Error('El juego ya no existe');if((snap.data().image||'')!==(g.image||''))throw Error('La portada ha cambiado; abre el formulario de nuevo');tx.update(ref,{image})});$('#gsRepairDialog').close();toast(image?'Portada guardada en Firebase para todos':'Portada eliminada')}catch(err){error(err)}finally{b.disabled=false}};

initCoverPickers();
