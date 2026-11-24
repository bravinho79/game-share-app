"use strict";
const crypto = require('node:crypto');
const {onCall, HttpsError} = require('firebase-functions/v2/https');
const {defineSecret} = require('firebase-functions/params');
const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.firestore();
const puzzleSecret = defineSecret('GAMESHARE_PUZZLE_SECRET');
const opts = {region:'europe-west1',secrets:[puzzleSecret],maxInstances:10};
function dayUTC(){return new Date().toISOString().slice(0,10)}
function puzzle(uid,day){
 const seed=crypto.createHmac('sha256',puzzleSecret.value()).update(uid+':'+day).digest();
 const a=3+seed.readUInt16BE(0)%14,b=2+seed.readUInt16BE(2)%17;
 return {question:`¿Cuánto es ${a} × ${b}?`,answer:a*b};
}
async function member(uid){
 if(!uid)throw new HttpsError('unauthenticated','Inicia sesión.');
 const snap=await db.doc('profiles/'+uid).get();
 if(!snap.exists || snap.get('disabled')!==false)throw new HttpsError('permission-denied','Cuenta sin activar o desactivada.');
 return snap;
}
exports.getDailyChallenge=onCall(opts,async(req)=>{
 const uid=req.auth?.uid;const p=await member(uid);const day=dayUTC();
 return {question:puzzle(uid,day).question,completed:p.get('lastReward')===day};
});
exports.claimDailyReward=onCall(opts,async(req)=>{
 const uid=req.auth?.uid;await member(uid);
 const answer=req.data?.answer;
 if(!Number.isSafeInteger(answer))throw new HttpsError('invalid-argument','Respuesta incorrecta.');
 const day=dayUTC();
 if(answer!==puzzle(uid,day).answer)throw new HttpsError('invalid-argument','Respuesta incorrecta.');
 const rewardRef=db.doc(`rewards/${uid}_${day}`),profileRef=db.doc('profiles/'+uid);
 await db.runTransaction(async tx=>{
  const [pr,reward]=await Promise.all([tx.get(profileRef),tx.get(rewardRef)]);
  if(!pr.exists || pr.get('disabled')!==false)throw new HttpsError('permission-denied','Cuenta no habilitada.');
  if(reward.exists || pr.get('lastReward')===day)throw new HttpsError('already-exists','Ya ganaste los puntos de hoy.');
  tx.create(rewardRef,{uid,day,earnedAt:admin.firestore.FieldValue.serverTimestamp()});
  tx.update(profileRef,{points:admin.firestore.FieldValue.increment(10),lastReward:day});
 });
 return {earned:10,day};
});
