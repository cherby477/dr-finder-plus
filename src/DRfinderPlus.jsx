import { useState, useMemo, useEffect, useRef, Fragment } from "react";

// ==== engine (bundled) ====
// A plain function, so the same source can also be started inside a Web Worker
// (see callEngine below): the search then runs off the page and the tabs stay usable.
function __drEngine(){
const C = (()=>{
// ============================================================
// CUBE MODEL for EDH finder
// Edge slots : 0=UF 1=UB 2=UL 3=UR 4=DF 5=DB 6=DL 7=DR 8=FL 9=FR 10=BL 11=BR
// Corner slots: 0=UFR 1=UFL 2=UBL 3=UBR 4=DFR 5=DFL 6=DBL 7=DBR
// Axis ids   : 0 = UD, 1 = RL, 2 = FB
// ============================================================

const MOVES = ['U','U2',"U'",'D','D2',"D'",'R','R2',"R'",'L','L2',"L'",'F','F2',"F'",'B','B2',"B'"];
const MOVE_INV = {U:"U'","U'":'U',U2:'U2',D:"D'","D'":'D',D2:'D2',
  R:"R'","R'":'R',R2:'R2',L:"L'","L'":'L',L2:'L2',
  F:"F'","F'":'F',F2:'F2',B:"B'","B'":'B',B2:'B2'};
const MOVE_FACE = {}; for (const m of MOVES) MOVE_FACE[m] = m[0];
const FACE_AXIS = {U:0,D:0,R:1,L:1,F:2,B:2};
const MOVE_AXIS = {}; for (const m of MOVES) MOVE_AXIS[m] = FACE_AXIS[m[0]];
const AXIS_NAME = ['U/D','R/L','F/B'];
const AXIS_KEY  = ['UD','RL','FB'];

// amount: 1 = cw, 2 = half, 3 = ccw
const MOVE_AMT = {}; for (const m of MOVES) MOVE_AMT[m] = m.length===1?1:(m[1]==='2'?2:3);
function mkMove(face, amt){ return face + (amt===1?'':(amt===2?'2':"'")); }

// ---------- edge move table (permutation + per-axis flips) ----------
const MT = {
  U:  {cy:[[0,2,1,3]],    fFB:[],         fUD:[0,2,1,3],  fRL:[]},
  U2: {cy:[[0,1],[2,3]],  fFB:[],         fUD:[],         fRL:[]},
  D:  {cy:[[4,7,5,6]],    fFB:[],         fUD:[4,7,5,6],  fRL:[]},
  D2: {cy:[[4,5],[6,7]],  fFB:[],         fUD:[],         fRL:[]},
  F:  {cy:[[0,9,4,8]],    fFB:[0,9,4,8],  fUD:[],         fRL:[]},
  F2: {cy:[[0,4],[8,9]],  fFB:[],         fUD:[],         fRL:[]},
  B:  {cy:[[1,10,5,11]],  fFB:[1,10,5,11],fUD:[],         fRL:[]},
  B2: {cy:[[1,5],[10,11]],fFB:[],         fUD:[],         fRL:[]},
  L:  {cy:[[2,8,6,10]],   fFB:[],         fUD:[],         fRL:[2,8,6,10]},
  L2: {cy:[[2,6],[8,10]], fFB:[],         fUD:[],         fRL:[]},
  R:  {cy:[[3,11,7,9]],   fFB:[],         fUD:[],         fRL:[3,11,7,9]},
  R2: {cy:[[3,7],[9,11]], fFB:[],         fUD:[],         fRL:[]},
  "U'":{cy:[[0,3,1,2]],   fFB:[],         fUD:[0,3,1,2],  fRL:[]},
  "D'":{cy:[[4,6,5,7]],   fFB:[],         fUD:[4,6,5,7],  fRL:[]},
  "F'":{cy:[[0,8,4,9]],   fFB:[0,8,4,9],  fUD:[],         fRL:[]},
  "B'":{cy:[[1,11,5,10]], fFB:[1,11,5,10],fUD:[],         fRL:[]},
  "L'":{cy:[[2,10,6,8]],  fFB:[],         fUD:[],         fRL:[2,10,6,8]},
  "R'":{cy:[[3,9,7,11]],  fFB:[],         fUD:[],         fRL:[3,9,7,11]},
};
// EPERM[mv][p] = source slot (content of src goes to p)
const EPERM = {}, EFLIP = {};  // EFLIP[mv][axis] = Uint8Array(12) applied at destination
for (const mv of MOVES){
  const src = new Int8Array(12); for(let i=0;i<12;i++) src[i]=i;
  for (const cy of MT[mv].cy){
    if (cy.length===4){ const [i,j,k,l]=cy; src[j]=i; src[k]=j; src[l]=k; src[i]=l; }
    else { const [i,j]=cy; src[j]=i; src[i]=j; }
  }
  EPERM[mv]=src;
  const f=[new Uint8Array(12),new Uint8Array(12),new Uint8Array(12)];
  for(const p of MT[mv].fUD) f[0][p]=1;
  for(const p of MT[mv].fRL) f[1][p]=1;
  for(const p of MT[mv].fFB) f[2][p]=1;
  EFLIP[mv]=f;
}

// ---------- facelets (only used to derive corner tables) ----------
// U(0-8) R(9-17) F(18-26) D(27-35) L(36-44) B(45-53)
const SM = {
  U:   [[6,0,2,8],[7,3,1,5],[18,36,45,9],[19,37,46,10],[20,38,47,11]],
  U2:  [[6,2],[8,0],[7,1],[5,3],[18,45],[9,36],[19,46],[10,37],[20,47],[11,38]],
  "U'":[[6,8,2,0],[7,5,1,3],[18,9,45,36],[19,10,46,37],[20,11,47,38]],
  D:   [[29,35,33,27],[28,32,34,30],[26,17,53,44],[15,51,42,24],[25,16,52,43]],
  D2:  [[29,33],[27,35],[28,34],[30,32],[26,53],[44,17],[15,42],[24,51],[25,52],[43,16]],
  "D'":[[29,27,33,35],[28,30,34,32],[26,44,53,17],[15,24,42,51],[25,43,52,16]],
  F:   [[18,20,26,24],[19,23,25,21],[8,15,27,38],[9,29,44,6],[7,12,28,41]],
  F2:  [[18,26],[20,24],[19,25],[21,23],[8,27],[15,38],[9,44],[29,6],[7,28],[12,41]],
  "F'":[[18,24,26,20],[19,21,25,23],[8,38,27,15],[9,6,44,29],[7,41,28,12]],
  B:   [[45,47,53,51],[46,50,52,48],[2,36,33,17],[11,0,42,35],[1,39,34,14]],
  B2:  [[45,53],[47,51],[46,52],[48,50],[2,33],[17,36],[11,42],[0,35],[1,34],[14,39]],
  "B'":[[45,51,53,47],[46,48,52,50],[2,17,33,36],[11,35,42,0],[1,14,34,39]],
  R:   [[9,11,17,15],[10,14,16,12],[8,45,35,26],[20,2,51,29],[5,48,32,23]],
  R2:  [[9,17],[11,15],[10,16],[12,14],[8,35],[26,45],[20,51],[2,29],[5,32],[23,48]],
  "R'":[[9,15,17,11],[10,12,16,14],[8,26,35,45],[20,29,51,2],[5,23,32,48]],
  L:   [[38,44,42,36],[37,41,43,39],[6,24,33,47],[18,27,53,0],[3,21,30,50]],
  L2:  [[38,42],[36,44],[37,43],[39,41],[6,33],[47,24],[18,53],[0,27],[3,30],[50,21]],
  "L'":[[38,36,42,44],[37,39,43,41],[6,47,33,24],[18,0,53,27],[3,50,30,21]],
};
// corner slot -> 3 facelets, ordered so index 0 is the U/D facelet
const CF = [
  [ 8,  9, 20], // 0 UFR : U R F
  [ 6, 18, 38], // 1 UFL : U F L
  [ 0, 36, 47], // 2 UBL : U L B
  [ 2, 45, 11], // 3 UBR : U B R
  [29, 26, 15], // 4 DFR : D F R
  [27, 44, 24], // 5 DFL : D L F
  [33, 53, 42], // 6 DBL : D B L
  [35, 17, 51], // 7 DBR : D R B
];
const FACELET_FACE = f => Math.floor(f/9);                 // 0U 1R 2F 3D 4L 5B
const FACELET_AXIS = f => [0,1,2,0,1,2][FACELET_FACE(f)];
// SLOT_AXES[p][j] = axis of the j-th facelet of slot p
const SLOT_AXES = CF.map(t => t.map(FACELET_AXIS));
// IDX[axis][p] = index within slot p's triple whose facelet lies on that axis
const IDX = [0,1,2].map(a => CF.map((t,p)=> SLOT_AXES[p].indexOf(a)));

function faceletApply(st, mv){
  const r = st.slice();
  for (const cy of SM[mv]){
    if (cy.length===4){ const [a,b,c,d]=cy; r[b]=st[a]; r[c]=st[b]; r[d]=st[c]; r[a]=st[d]; }
    else { const [a,b]=cy; r[b]=st[a]; r[a]=st[b]; }
  }
  return r;
}
// CPERM[mv][p] = source slot, CTW[mv][p] = twist added at destination p
const CPERM = {}, CTW = {};
{
  const solved = []; for(let i=0;i<54;i++) solved.push(i);
  // colour of facelet index in solved state = its face
  const homeSet = CF.map(t => t.map(FACELET_FACE).slice().sort((a,b)=>a-b).join(','));
  for (const mv of MOVES){
    const st = faceletApply(solved, mv);   // st[p] = facelet that now sits at position p
    const cp = new Int8Array(8), tw = new Int8Array(8);
    for (let p=0;p<8;p++){
      const cols = CF[p].map(f => FACELET_FACE(st[f]));
      const key = cols.slice().sort((a,b)=>a-b).join(',');
      const piece = homeSet.indexOf(key);
      cp[p] = piece;
      // rotation: home sticker j of `piece` sits at slot index (j+tw)%3
      // slot index 0 of p currently holds colour cols[0]; find its home index in piece
      const homeCols = CF[piece].map(FACELET_FACE);
      const j = homeCols.indexOf(cols[0]);
      tw[p] = (0 - j + 3) % 3;   // (j + tw) % 3 === 0
    }
    CPERM[mv]=cp; CTW[mv]=tw;
  }
}

// ---------- state ----------
function initState(){
  return {
    ep:new Int8Array([0,1,2,3,4,5,6,7,8,9,10,11]),
    eo:[new Uint8Array(12),new Uint8Array(12),new Uint8Array(12)], // by axis
    cp:new Int8Array([0,1,2,3,4,5,6,7]),
    co:new Uint8Array(8),   // rotation; equals orientation wrt UD axis
  };
}
function applyMove(s, mv){
  const es=EPERM[mv], fl=EFLIP[mv], cs=CPERM[mv], ct=CTW[mv];
  const ep=new Int8Array(12), eo=[new Uint8Array(12),new Uint8Array(12),new Uint8Array(12)];
  for(let p=0;p<12;p++){ const q=es[p]; ep[p]=s.ep[q];
    eo[0][p]=s.eo[0][q]^fl[0][p]; eo[1][p]=s.eo[1][q]^fl[1][p]; eo[2][p]=s.eo[2][q]^fl[2][p]; }
  const cp=new Int8Array(8), co=new Uint8Array(8);
  for(let p=0;p<8;p++){ const q=cs[p]; cp[p]=s.cp[q]; co[p]=(s.co[q]+ct[p])%3; }
  return {ep,eo,cp,co};
}
function applySeq(s, mvs){ let r=s; for(const m of mvs) r=applyMove(r,m); return r; }
function parseScramble(t){ return t.trim().split(/\s+/).filter(m=>MOVES.includes(m)); }
// the face (0U 1R 2F 3D 4L 5B) whose colour each of the 54 stickers shows after the moves,
// in the order U(0-8) R(9-17) F(18-26) D(27-35) L(36-44) B(45-53), each face read row by row
function faceletsOf(seq){
  let st = []; for(let i = 0; i < 54; i++) st.push(i);
  for(const mv of seq) if(SM[mv]) st = faceletApply(st, mv);
  return st.map(FACELET_FACE);
}
function invertSeq(m){ return [...m].reverse().map(x=>MOVE_INV[x]); }

// ---------- derived properties ----------
// slice pieces / positions for each axis (slice perpendicular to that axis)
const SLICE = [ [8,9,10,11], [0,1,4,5], [2,3,6,7] ]; // UD->E, RL->M, FB->S
const IN_SLICE = [0,1,2].map(a=>{ const s=new Uint8Array(12); for(const p of SLICE[a]) s[p]=1; return s; });

function badEdges(s, axis){ let n=0; const e=s.eo[axis]; for(let p=0;p<12;p++) n+=e[p]; return n; }
function eoSolved(s, axis){ const e=s.eo[axis]; for(let p=0;p<12;p++) if(e[p]) return false; return true; }

// corner orientation wrt axis d at slot p
function coAxis(s, d, p){ return ((IDX[d][s.cp[p]] + s.co[p]) - IDX[d][p] + 6) % 3; }
function badCorners(s, d){ let n=0; for(let p=0;p<8;p++) if(coAxis(s,d,p)!==0) n++; return n; }
// DR edges: number of misplaced pieces relative to slice(d)  (0,2,4,6,8)
function badDrEdges(s, d){
  const inS=IN_SLICE[d]; let out=0;
  for(const p of SLICE[d]) if(!inS[s.ep[p]]) out++;
  return out*2;
}
function drm(s, d){ return {e:badDrEdges(s,d), c:badCorners(s,d)}; }
function isDR(s, d){ return badDrEdges(s,d)===0 && badCorners(s,d)===0; }

// ARM for DR axis d with third axis f (f = the axis that is neither d nor the EO axis)
function arm(s, d, f){
  let c=0;
  for(let p=0;p<8;p++){
    const j = (IDX[d][s.cp[p]] + s.co[p]) % 3;    // slot index holding the d-coloured sticker
    if (SLOT_AXES[p][j] === f) c++;
  }
  let e=0; const inD=IN_SLICE[d];
  for(const p of SLICE[f]) if(inD[s.ep[p]]) e++;
  return {e,c};
}

return {faceletsOf,MOVES,MOVE_INV,MOVE_FACE,FACE_AXIS,MOVE_AXIS,AXIS_NAME,AXIS_KEY,MOVE_AMT,mkMove,EPERM,EFLIP,SLOT_AXES,IDX,CPERM,CTW,initState,applyMove,applySeq,parseScramble,invertSeq,SLICE,IN_SLICE,badEdges,eoSolved,coAxis,badCorners,badDrEdges,drm,isDR,arm,SM};
})();

const H = (()=>{
// HTR corner subset classification (corner permutation only, in a UD-domino frame)
// corner slots 0=UFR 1=UFL 2=UBL 3=UBR 4=DFR 5=DFL 6=DBL 7=DBR

const FACT=[1,1,2,6,24,120,720,5040,40320];
function permIndex(p){           // Lehmer code rank of an 8-permutation
  let r=0;
  for(let i=0;i<8;i++){ let c=0; for(let j=i+1;j<8;j++) if(p[j]<p[i]) c++; r+=c*FACT[7-i]; }
  return r;
}
function indexPerm(idx){
  const avail=[0,1,2,3,4,5,6,7], p=new Int8Array(8);
  for(let i=0;i<8;i++){ const f=FACT[7-i]; const k=Math.floor(idx/f); idx%=f; p[i]=avail[k]; avail.splice(k,1); }
  return p;
}
function compose(a,b){ const r=new Int8Array(8); for(let i=0;i<8;i++) r[i]=a[b[i]]; return r; }

// corner permutation induced by each domino move (perm[p] = source slot)
const DOMINO_MOVES = ['U','U2',"U'",'D','D2',"D'",'R2','L2','F2','B2'];
const HALF_MOVES   = ['U2','D2','R2','L2','F2','B2'];
const CPM = {};
for(const m of C.MOVES){
  const s = C.applySeq(C.initState(), [m]);
  CPM[m] = Int8Array.from(s.cp);   // cp[p] = piece at p  == source slot
}
function applyPerm(p, m){ return compose(p, CPM[m]); }   // (p ∘ move)

// ---- reachable corner permutations of the domino group ----
// ---- QT distance to HTR corners (half turns free, U/D quarter turns cost 1) ----
function buildQT(){
  const QT = new Int8Array(40320).fill(-1);
  // H = half-turn corner group
  const H=[]; { const seen=new Set(); let q=[new Int8Array([0,1,2,3,4,5,6,7])]; seen.add(permIndex(q[0]));
    while(q.length){ const nq=[]; for(const p of q) for(const m of HALF_MOVES){ const r=applyPerm(p,m); const i=permIndex(r);
      if(!seen.has(i)){ seen.add(i); nq.push(r);} } q=nq; }
    for(const i of seen) H.push(i); }
  let frontier=[]; for(const i of H){ QT[i]=0; frontier.push(indexPerm(i)); }
  let d=0;
  while(frontier.length){
    d++;
    const next=[];
    for(const p of frontier){
      for(const m of ['U',"U'",'D',"D'"]){
        let r=applyPerm(p,m);
        // then close under free half turns
        const stack=[r];
        while(stack.length){
          const x=stack.pop(); const xi=permIndex(x);
          if(QT[xi]>=0) continue;
          QT[xi]=d; next.push(x);
          for(const h of HALF_MOVES) stack.push(applyPerm(x,h));
        }
      }
    }
    frontier=next;
  }
  return {QT,H};
}
// tetrads
const TETRAD = new Int8Array([0,1,0,1,1,0,1,0]); // A={0,2,5,7} B={1,3,4,6}
function tetradN(p){ let k=0; for(let i=0;i<8;i++) if(TETRAD[i]===0 && TETRAD[p[i]]===1) k++; return 2*k; }
function badPositions(p){ const r=[]; for(let i=0;i<8;i++) if(TETRAD[i]!==TETRAD[p[i]]) r.push(i); return r; }

const AXIS_SIDE = [ // slot -> side (0/1) for UD, RL, FB
  [0,0,0,0,1,1,1,1],   // U=0 D=1
  [0,1,1,0,0,1,1,0],   // R=0 L=1
  [0,0,1,1,0,0,1,1],   // F=0 B=1
];
function distTriple(p){
  const bad = badPositions(p);
  const t=[];
  for(let a=0;a<3;a++){ let k=0; for(const q of bad) if(AXIS_SIDE[a][q]===0) k++; t.push(Math.min(k,bad.length-k)); }
  t.sort((x,y)=>x-y); return t.join('');
}

return {permIndex,indexPerm,DOMINO_MOVES,HALF_MOVES,buildQT,tetradN,badPositions,distTriple};
})();

const S = (()=>{

// ================= state algebra =================
const MSTATE = {}; for(const m of C.MOVES) MSTATE[m] = C.applySeq(C.initState(), [m]);
// eo may be null: EO is no longer inspected once the EO step is finished, so the
// three flip arrays are simply not carried through the RZP / DR search.
function compose(a,b){
  const ep=new Int8Array(12);
  const keep = a.eo!==null && b.eo!==null;
  const eo = keep? [new Uint8Array(12),new Uint8Array(12),new Uint8Array(12)] : null;
  if(keep){ const a0=a.eo[0],a1=a.eo[1],a2=a.eo[2],b0=b.eo[0],b1=b.eo[1],b2=b.eo[2],e0=eo[0],e1=eo[1],e2=eo[2];
    for(let p=0;p<12;p++){ const q=b.ep[p]; ep[p]=a.ep[q]; e0[p]=a0[q]^b0[p]; e1[p]=a1[q]^b1[p]; e2[p]=a2[q]^b2[p]; } }
  else for(let p=0;p<12;p++) ep[p]=a.ep[b.ep[p]];
  const cp=new Int8Array(8), co=new Uint8Array(8);
  for(let p=0;p<8;p++){ const q=b.cp[p]; cp[p]=a.cp[q]; co[p]=(a.co[q]+b.co[p])%3; }
  return {ep,eo,cp,co};
}
function invert(a){
  const ep=new Int8Array(12);
  const eo = a.eo? [new Uint8Array(12),new Uint8Array(12),new Uint8Array(12)] : null;
  for(let p=0;p<12;p++){ const q=a.ep[p]; ep[q]=p;
    if(eo){ eo[0][q]=a.eo[0][p]; eo[1][q]=a.eo[1][p]; eo[2][q]=a.eo[2][p]; } }
  const cp=new Int8Array(8), co=new Uint8Array(8);
  for(let p=0;p<8;p++){ const q=a.cp[p]; cp[q]=p; co[q]=(3-a.co[p])%3; }
  return {ep,eo,cp,co};
}
const rightMul = (s,m)=>compose(s, MSTATE[m]);
const leftMulInv = (s,m)=>compose(MSTATE[C.MOVE_INV[m]], s);

// ================= coordinates =================
const C12_4=[]; { // combination rank of 4-subset of 12
  const bin=[]; for(let n=0;n<=12;n++){ bin[n]=[]; for(let k=0;k<=4;k++) bin[n][k]= (k===0)?1:(n<k?0:bin[n-1][k-1]+bin[n-1][k]); }
  C12_4.bin=bin;
}
function combRank(pos){ // pos: sorted array of 4 positions
  let r=0,k=4;
  for(let i=11;i>=0 && k>0;i--){ if(pos.includes(i)){ k--; } else { r += C12_4.bin[i][k-1] ? 0:0; } }
  // simpler direct rank
  r=0; let kk=3;
  for(let i=11;i>=0;i--){ if(pos.includes(i)){ r+=C12_4.bin[i][kk]; kk--; if(kk<0) break; } }
  return r;
}
const COMB_LIST=[]; const COMB_ID=new Map();
{ for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)for(let c=b+1;c<12;c++)for(let d=c+1;d<12;d++){
    const key=a*1728+b*144+c*12+d; COMB_ID.set(key, COMB_LIST.length); COMB_LIST.push([a,b,c,d]); } }
function combIdx(arr){ const s=arr.slice().sort((x,y)=>x-y); return COMB_ID.get(s[0]*1728+s[1]*144+s[2]*12+s[3]); }

function combCoord(s,d){ const out=[]; for(let p=0;p<12;p++) if(C.IN_SLICE[d][s.ep[p]]) out.push(p); return combIdx(out); }
function coCoord(s,d){ let r=0; for(let p=6;p>=0;p--) r=r*3+C.coAxis(s,d,p); return r; }

// transition tables
const CB_MOVE = {};   // CB_MOVE[mv] : Int16Array(495)
for(const mv of C.MOVES){
  const t=new Int16Array(495); const src=C.EPERM[mv];
  for(let i=0;i<495;i++){ const set=new Uint8Array(12); for(const p of COMB_LIST[i]) set[p]=1;
    const out=[]; for(let p=0;p<12;p++) if(set[src[p]]) out.push(p); t[i]=combIdx(out); }
  CB_MOVE[mv]=t;
}
const CO_MOVE = [0,1,2].map(d=>{
  const tab={};
  for(const mv of C.MOVES){
    const t=new Int16Array(2187); const src=C.CPERM[mv], tw=C.CTW[mv];
    const delta=new Int8Array(8);
    for(let p=0;p<8;p++) delta[p]=((C.IDX[d][src[p]]+tw[p]-C.IDX[d][p])%3+3)%3;
    for(let i=0;i<2187;i++){
      const v=new Int8Array(8); let x=i,sum=0;
      for(let p=0;p<7;p++){ v[p]=x%3; x=(x-v[p])/3; sum+=v[p]; }
      v[7]=(3-sum%3)%3;
      let r=0; for(let p=6;p>=0;p--) r=r*3+((v[src[p]]+delta[p])%3);
      t[i]=r;
    }
    tab[mv]=t;
  }
  return tab;
});
const coMoveTable=d=>CO_MOVE[d];
const cbMoveTable=()=>CB_MOVE;
function eoMoveSet(eoAxis){
  const set=[];
  for(const f of ['U','D','R','L','F','B']){
    if(C.FACE_AXIS[f]===eoAxis) set.push(f+'2');
    else { set.push(f); set.push(f+'2'); set.push(f+"'"); }
  }
  return set;
}
// ---- DR distance table (within the EO group) ----
const DR_TAB = {};
function drTable(eoAxis, drAxis){
  const key=eoAxis+'_'+drAxis; if(DR_TAB[key]) return DR_TAB[key];
  const mv=eoMoveSet(eoAxis);
  const N=2187*495, tab=new Uint8Array(N).fill(255);
  const goalComb = combIdx(C.SLICE[drAxis]);
  const start = 0*495+goalComb;
  tab[start]=0;
  const co=CO_MOVE[drAxis];
  const cot=mv.map(m=>co[m]), cbt=mv.map(m=>CB_MOVE[m]), NM=mv.length;
  const q=new Int32Array(N); let head=0, tail=0, levelEnd=1;
  q[tail++]=start;
  let d=0;
  while(head<tail){
    const s=q[head++];
    const c=(s/495)|0, b=s%495, nd=tab[s]+1;
    for(let k=0;k<NM;k++){ const ns=cot[k][c]*495+cbt[k][b]; if(tab[ns]===255){ tab[ns]=nd; q[tail++]=ns; } }
  }
  DR_TAB[key]=tab; return tab;
}
// ---- exact distance to the nearest RZP state (DRM in the enabled class set) ----
const BADC=(()=>{ const t=new Uint8Array(2187);
  for(let i=0;i<2187;i++){ let x=i,sum=0,n=0;
    for(let p=0;p<7;p++){ const v=x%3; x=(x-v)/3; sum+=v; if(v) n++; }
    if((3-sum%3)%3) n++; t[i]=n; }
  return t; })();
const BADE=[0,1,2].map(d=>{ const t=new Uint8Array(495), inS=new Uint8Array(12);
  for(const p of C.SLICE[d]) inS[p]=1;
  for(let i=0;i<495;i++){ let k=0; const set=new Uint8Array(12);
    for(const p of COMB_LIST[i]) set[p]=1;
    for(const p of C.SLICE[d]) if(!set[p]) k++;
    t[i]=2*k; }
  return t; });
const RZP_TAB={};
function rzpTable(eoAxis, drAxis, clsSet, sig){
  const key=eoAxis+'_'+drAxis+'_'+sig; if(RZP_TAB[key]) return RZP_TAB[key];
  const mv=eoMoveSet(eoAxis), N=2187*495;
  const tab=new Uint8Array(N).fill(255);
  const bE=BADE[drAxis];
  const q=new Int32Array(N); let head=0, tail=0;
  for(let c=0;c<2187;c++){ const bc=BADC[c];
    for(let b=0;b<495;b++){ if(clsSet.has(bc+'c'+bE[b]+'e')){ const s=c*495+b; tab[s]=0; q[tail++]=s; } } }
  const co=CO_MOVE[drAxis];
  const cot=mv.map(m=>co[m]), cbt=mv.map(m=>CB_MOVE[m]), NM=mv.length;
  while(head<tail){ const s=q[head++]; const c=(s/495)|0, b=s%495, nd=tab[s]+1;
    for(let k=0;k<NM;k++){ const ns=cot[k][c]*495+cbt[k][b]; if(tab[ns]===255){ tab[ns]=nd; q[tail++]=ns; } } }
  RZP_TAB[key]=tab; return tab;
}
// ---- EO distance table ----
const EO_TAB={};
function eoTable(axis){
  if(EO_TAB[axis]) return EO_TAB[axis];
  const tab=new Uint8Array(2048).fill(255); tab[0]=0;
  let fr=[0], d=0;
  const mvs=C.MOVES;
  // eo coordinate: bits of eo[axis][0..10]
  const trans={};
  for(const m of mvs){ const t=new Int16Array(2048); const src=C.EPERM[m], fl=C.EFLIP[m][axis];
    for(let i=0;i<2048;i++){ const v=new Uint8Array(12); let par=0;
      for(let p=0;p<11;p++){ v[p]=(i>>p)&1; par^=v[p]; } v[11]=par;
      let r=0; for(let p=0;p<11;p++) r|=((v[src[p]]^fl[p])<<p);
      t[i]=r; }
    trans[m]=t; }
  const tr=mvs.map(m=>trans[m]);
  while(fr.length){ const nx=[]; for(const s of fr){ const nd=tab[s]+1;
    for(let k=0;k<tr.length;k++){ const ns=tr[k][s]; if(tab[ns]===255){tab[ns]=nd; nx.push(ns);} } } fr=nx; d++; }
  EO_TAB[axis]=tab; return tab;
}
function eoCoord(s,axis){ let r=0; for(let p=0;p<11;p++) r|=(s.eo[axis][p]<<p); return r; }

// ================= HTR labels =================
const RHO_C = [ null, [4,0,3,7,5,1,2,6], [3,2,6,7,0,1,5,4] ];   // RL->UD (z),  FB->UD (x)
const RHO_E = [ null, [9,11,3,7,8,10,2,6,0,4,1,5], [1,5,10,11,0,4,8,9,2,3,6,7] ];
// The finish coordinates [cpi, uei, sei, lb] of compose(s, b) in the domino frame of axis
// d - what finishCoords(toDomino(compose(s, b), d)) gives, without building the states.
const DC_CP=new Int8Array(8), DC_EP=new Int8Array(12), DC_UE=new Int8Array(8), DC_SE=new Int8Array(4);
function dominoCoordsOf(s, b, d){
  const F=buildFinish();
  if(d===0){ for(let i=0;i<8;i++) DC_CP[i]=s.cp[b.cp[i]]; for(let i=0;i<12;i++) DC_EP[i]=s.ep[b.ep[i]]; }
  else { const rc=RHO_C[d], re=RHO_E[d];
    for(let i=0;i<8;i++) DC_CP[rc[i]]=rc[s.cp[b.cp[i]]];
    for(let i=0;i<12;i++) DC_EP[re[i]]=re[s.ep[b.ep[i]]]; }
  for(let i=0;i<8;i++) DC_UE[i]=DC_EP[i]; for(let i=0;i<4;i++) DC_SE[i]=DC_EP[8+i]-8;
  const cpi=H.permIndex(DC_CP), uei=H.permIndex(DC_UE), sei=rank4(DC_SE);
  return [cpi, uei, sei, Math.max(F.pc[cpi*24+sei], F.pe[uei*24+sei])];
}
function toDomino(s, d){
  if(d===0) return {cp:Int8Array.from(s.cp), ep:Int8Array.from(s.ep)};
  const rc=RHO_C[d], re=RHO_E[d];
  const cp=new Int8Array(8), ep=new Int8Array(12);
  for(let i=0;i<8;i++) cp[rc[i]]=rc[s.cp[i]];
  for(let i=0;i<12;i++) ep[re[i]]=re[s.ep[i]];
  return {cp,ep};
}
let QTAB=null;
const SWAP = new Int8Array([4,7,3,0,2,1,5,6]);
const SWAPi = (()=>{ const r=new Int8Array(8); for(let i=0;i<8;i++) r[SWAP[i]]=i; return r; })();
function comp8(a,b){ const r=new Int8Array(8); for(let i=0;i<8;i++) r[i]=a[b[i]]; return r; }
function htrSubset(cp){
  if(!QTAB) QTAB=H.buildQT().QT;
  let p=cp, q=QTAB[H.permIndex(cp)];
  const n0=H.tetradN(cp);
  if(n0>4){ const alt=comp8(SWAPi,cp); const qa=QTAB[H.permIndex(alt)]; if(qa<q){ q=qa; p=alt; } }
  const n=H.tetradN(p), nb=Math.min(n,8-n);
  const shape = nb===4 ? (H.distTriple(p)==='112'?'4b':'4a') : (nb===0?'0c':'2c');
  return {name:shape+q, qt:q, nc:nb};
}
// edges out of HTR: U/D-layer positions holding an edge of the wrong slice-orbit
const ORBIT=new Int8Array(12); for(const p of C.SLICE[1]) ORBIT[p]=1; for(const p of C.SLICE[2]) ORBIT[p]=2; // M=1 S=2 E=0
function htrBadEdges(ep){
  let n=0;
  for(let p=0;p<12;p++){ if(ORBIT[p]===0) continue; if(ORBIT[ep[p]]!==ORBIT[p]) n++; }
  return n;
}

// ================= finish solver (optimal in DR moves) =================
const DM = ['U','U2',"U'",'D','D2',"D'",'R2','L2','F2','B2'];
let FIN=null;
function lehmer8(p,off){ let r=0; const f=[5040,720,120,24,6,2,1,1];
  for(let i=0;i<8;i++){ let c=0; for(let j=i+1;j<8;j++) if(p[j+off]-off<p[i+off]-off) c++; r+=c*f[i]; } return r; }
function lehmer4(p){ let r=0; const f=[6,2,1,1];
  for(let i=0;i<4;i++){ let c=0; for(let j=i+1;j<4;j++) if(p[j]<p[i]) c++; r+=c*f[i]; } return r; }
function buildFinish(){
  if(FIN) return FIN;
  // move tables
  const cpMove={}, ueMove={}, seMove={};
  for(const m of DM){
    const st=C.applySeq(C.initState(),[m]);
    cpMove[m]=Int8Array.from(st.cp); ueMove[m]=Int8Array.from(st.ep.slice(0,8));
    seMove[m]=Int8Array.from([st.ep[8]-8,st.ep[9]-8,st.ep[10]-8,st.ep[11]-8]);
  }
  const CPT={}, UET={}, SET={};
  for(const m of DM){ CPT[m]=new Int32Array(40320); UET[m]=new Int32Array(40320); SET[m]=new Int8Array(24); }
  const r=new Int8Array(8), r2=new Int8Array(8);
  for(let i=0;i<40320;i++){
    const p=H.indexPerm(i);
    for(const m of DM){ const cm=cpMove[m], um=ueMove[m];
      for(let k=0;k<8;k++){ r[k]=p[cm[k]]; r2[k]=p[um[k]]; }
      CPT[m][i]=H.permIndex(r); UET[m][i]=H.permIndex(r2); }
  }
  for(const m of DM){ for(let i=0;i<24;i++){ const p=idx4(i); const q=new Int8Array(4);
    for(let k=0;k<4;k++) q[k]=p[seMove[m][k]]; SET[m][i]=rank4(q); } }
  const bfs=(T)=>{
    const tab=new Uint8Array(40320*24).fill(255); tab[0]=0;
    const tt=DM.map(m=>T[m]), st=DM.map(m=>SET[m]), NM=DM.length;
    const q=new Int32Array(40320*24); let head=0, tail=0; q[tail++]=0;
    while(head<tail){ const s=q[head++]; const a=(s/24)|0, b=s%24, nd=tab[s]+1;
      for(let k=0;k<NM;k++){ const ns=tt[k][a]*24+st[k][b]; if(tab[ns]===255){tab[ns]=nd; q[tail++]=ns;} } }
    return tab; };
  FIN={CPT,UET,SET,pc:bfs(CPT),pe:bfs(UET),
       CP:DM.map(m=>CPT[m]), UE:DM.map(m=>UET[m]), SE:DM.map(m=>SET[m]),
       FC:DM.map(m=>m.charCodeAt(0))};
  return FIN;
}
function idx4(i){ const av=[0,1,2,3], p=new Int8Array(4), f=[6,2,1,1];
  for(let k=0;k<4;k++){ const q=Math.floor(i/f[k]); i%=f[k]; p[k]=av[q]; av.splice(q,1); } return p; }
function rank4(p){ let r=0; const f=[6,2,1,1]; for(let i=0;i<4;i++){ let c=0; for(let j=i+1;j<4;j++) if(p[j]<p[i]) c++; r+=c*f[i]; } return r; }
// the index of the inverse of each 8-permutation and 4-permutation (inverse states' coordinates)
let INV8=null, INV4=null;
function buildInv(){
  if(INV8) return;
  INV8=new Uint16Array(40320); const q=new Int8Array(8);
  for(let i=0;i<40320;i++){ const pp=H.indexPerm(i); for(let k=0;k<8;k++) q[pp[k]]=k; INV8[i]=H.permIndex(q); }
  INV4=new Uint8Array(24); const all=[];
  const gen=(a,u)=>{ if(a.length===4){ all.push(a.slice()); return; } for(let x=0;x<4;x++) if(!(u&(1<<x))){ a.push(x); gen(a,u|(1<<x)); a.pop(); } };
  gen([],0);
  for(const pp of all){ const inv=[0,0,0,0]; pp.forEach((x,k)=>inv[x]=k); INV4[rank4(pp)]=rank4(inv); }
}

function finishCoords(dom){
  const F=buildFinish();
  const cpi=H.permIndex(dom.cp);
  const ue=new Int8Array(8); for(let i=0;i<8;i++) ue[i]=dom.ep[i];
  const uei=H.permIndex(ue);
  const se=new Int8Array(4); for(let i=0;i<4;i++) se[i]=dom.ep[8+i]-8;
  const sei=rank4(se);
  return {cpi,uei,sei, lb:Math.max(F.pc[cpi*24+sei], F.pe[uei*24+sei])};
}
// minDepth lets a caller that is raising the cap one step at a time skip the depths it
// has already proven empty.
function solveFinish(dom, limitSolutions=64, maxDepth=20, minDepth=0, qcap=Infinity){
  const F=buildFinish(); buildFX();
  const QC=qcap<99; if(QC){ buildQL(); buildQD(); }
  const left=(q,lk)=>qcap-q+(lk>=0&&DUF[lk]===1&&DQ[lk]?2:0);
  const cpi=H.permIndex(dom.cp);
  const ue=new Int8Array(8); for(let i=0;i<8;i++) ue[i]=dom.ep[i];
  const uei=H.permIndex(ue);
  const se=new Int8Array(4); for(let i=0;i<4;i++) se[i]=dom.ep[8+i]-8;
  const sei=rank4(se);
  const pc=F.pc, pe=F.pe, CP=F.CP, UE=F.UE, SE=F.SE, FC=F.FC, NM=DM.length;
  // forbidden (previous, current) face pairs: D->U, L->R, B->F
  const BAD={}; BAD[68*128+85]=1; BAD[76*128+82]=1; BAD[66*128+70]=1;
  const sols=[];
  for(let depth=Math.max(finH(cpi,uei,sei),minDepth); depth<=maxDepth; depth++){
    const path=new Array(depth);
    const dfs=(a,b,c,rem,lf,dep,lk,q)=>{
      if(sols.length>=limitSolutions) return;
      if(rem===0){ if(a===0&&b===0&&c===0&&q<=qcap){ const o=new Array(dep);
          for(let i=0;i<dep;i++) o[i]=DM[path[i]]; sols.push(o); } return; }
      if(finH(a,b,c)>rem) return;
      if(QC && qdH(a,b,c,left(q,lk))>rem) return;
      for(let k=0;k<NM;k++){
        const f=FC[k]; if(f===lf) continue;
        if(BAD[lf*128+f]) continue;
        path[dep]=k;
        dfs(CP[k][a],UE[k][b],SE[k][c],rem-1,f,dep+1,k,QC?q+qtStep(lk,k):0);
      }
    };
    dfs(cpi,uei,sei,depth,0,0,-1,0);
    if(sols.length) return {len:depth, sols};
  }
  return {len:-1, sols:[]};
}
// Two more phase-2 bounds: the corner permutation with the set of slots holding the four
// U-layer edges, and the U/D edge permutation with the set of slots holding the four
// U-layer corners (40320 x 70 each).  With the two standard tables they make the optimal
// finish search several times faster.
let FX=null;
function buildFX(){
  if(FX) return FX;
  const F=buildFinish(), NM=DM.length;
  const masks=[], mid=new Int16Array(256).fill(-1);
  for(let mk=0;mk<256;mk++){ let c=0; for(let k=0;k<8;k++) if(mk>>k&1) c++;
    if(c===4){ mid[mk]=masks.length; masks.push(mk); } }
  const MI=new Int8Array(40320);
  for(let i=0;i<40320;i++){ const p=H.indexPerm(i); let r=0;
    for(let k=0;k<8;k++) if(p[k]<4) r|=1<<k; MI[i]=mid[r]; }
  // a set moves the same way whichever pieces fill it: move any representative
  const rep=new Int32Array(70).fill(-1); for(let i=0;i<40320;i++) if(rep[MI[i]]<0) rep[MI[i]]=i;
  const mvC=DM.map((m,k)=>{ const t=new Int8Array(70); for(let x=0;x<70;x++) t[x]=MI[F.CP[k][rep[x]]]; return t; });
  const mvU=DM.map((m,k)=>{ const t=new Int8Array(70); for(let x=0;x<70;x++) t[x]=MI[F.UE[k][rep[x]]]; return t; });
  const bfs=(P,M)=>{ const N=40320*70, tab=new Uint8Array(N).fill(255), q=new Int32Array(N);
    let h=0, t=0; const s0=MI[0]; q[t++]=s0; tab[s0]=0;
    while(h<t){ const s=q[h++], a=(s/70)|0, b=s%70, nd=tab[s]+1;
      for(let k=0;k<NM;k++){ const ns=P[k][a]*70+M[k][b]; if(tab[ns]===255){ tab[ns]=nd; q[t++]=ns; } } }
    return tab; };
  FX={ MI, pcm:bfs(F.CP,mvU), pem:bfs(F.UE,mvC) };
  return FX;
}
// the phase-2 bound from coordinates (corner perm a, U/D edge perm b, slice perm c)
function finH(a,b,c){
  const F=FIN, X=FX;
  let h=F.pc[a*24+c]; const y=F.pe[b*24+c]; if(y>h) h=y;
  const z=X.pcm[a*70+X.MI[b]]; if(z>h) h=z; const w=X.pem[b*70+X.MI[a]]; if(w>h) h=w;
  return h;
}
// ---- quarter turns on the finish (the counting of the FR subsets research) ----
// U U' D D' count 1; U2 D2, the side half turns and a U D' / U' D pair count 0.
// The lower bound (下限qt) of a DR state: 0c0 -> 0 with 0e, else 2; 4a1 -> 1 with 4e,
// else 3; any other subset -> the qt of its corner subset (4b2 2, 2c3 3, ...).  Every
// state has a finish with exactly that many.
const DQ = DM.map(m => (m[0]==='U'||m[0]==='D') && !m.endsWith('2') ? 1 : 0);
const DSG = DM.map(m => !DQ[DM.indexOf(m)] ? 0 : (m.endsWith("'") ? -1 : 1));
const DUF = DM.map(m => m[0]==='U' ? 1 : m[0]==='D' ? 2 : 0);
// qt added by move k after move j (j < 0: none): a U D' type pair takes back the 1
function qtStep(j, k){
  if(!DQ[k]) return 0;
  return j >= 0 && DQ[j] && DUF[j] !== DUF[k] && DSG[j] === -DSG[k] ? -1 : 1;
}
// qt of a written move sequence (any moves; only U/D quarter turns count)
function qtOf(seq){
  let q = 0, pv = '';
  for(const m of seq){
    const f = m[0], amt = C.MOVE_AMT[m];
    if((f === 'U' || f === 'D') && amt !== 2){
      const pf = pv[0], pa = pv ? C.MOVE_AMT[pv] : 2;
      q += (pf && pf !== f && (pf === 'U' || pf === 'D') && pa !== 2 && pa !== amt) ? -1 : 1;
    }
    pv = m;
  }
  return q;
}
// per corner-permutation and U/D-edge-permutation tables for the bound
let QL = null;
function buildQL(){
  if(QL) return QL;
  const CQ = new Int8Array(40320), CK = new Int8Array(40320), CT = new Int8Array(40320), EB = new Int8Array(40320);
  for(let i = 0; i < 40320; i++){
    const p = H.indexPerm(i), sb = htrSubset(p);
    CQ[i] = sb.qt; CK[i] = sb.name === '0c0' ? 1 : sb.name === '4a1' ? 2 : 0; CT[i] = H.tetradN(p);
    let e = 0; for(let k = 0; k < 8; k++) if(ORBIT[p[k]] !== ORBIT[k]) e++;
    EB[i] = e;
  }
  return (QL = { CQ, CK, CT, EB });
}
// the lower bound from coordinates: corner perm a, U/D edge perm b
function qtLBc(a, b){
  const L = QL; let e = L.EB[b]; const raw = L.CT[a];
  if(raw === 6 || raw === 8 || (raw === 4 && e >= 6)) e = 8 - e;
  return L.CK[a] === 1 ? (e === 0 ? 0 : 2) : L.CK[a] === 2 ? (e === 4 ? 1 : 3) : L.CQ[a];
}
function qtLB(dom){ buildQL(); const ue = new Int8Array(8); for(let i = 0; i < 8; i++) ue[i] = dom.ep[i];
  return qtLBc(H.permIndex(dom.cp), H.permIndex(ue)); }
// the setting a state falls under: its corner subset; 0c0 and 4a1, whose bound depends on
// the bad edges (notation-folded), split in two: '0c0,0e' / '0c0,2-8e', '4a1,4e' / '4a1,0-2e'
function qtKey(dom){
  const name = htrSubset(dom.cp).name;
  if(name !== '0c0' && name !== '4a1') return name;
  buildQL(); const ue = new Int8Array(8); for(let i = 0; i < 8; i++) ue[i] = dom.ep[i];
  let e = QL.EB[H.permIndex(ue)]; const raw = QL.CT[H.permIndex(dom.cp)];
  if(raw === 6 || raw === 8 || (raw === 4 && e >= 6)) e = 8 - e;
  return name === '0c0' ? (e === 0 ? '0c0,0e' : '0c0,2-8e') : (e === 4 ? '4a1,4e' : '4a1,0-2e');
}
// Bounds that know the quarter turns left: for k = 0..QK, the fewest moves that solve the
// corners and the slice (QD[k].c, by corner perm x slice perm), or the U/D edges and the
// slice (QD[k].e), with at most k qt.  A U D' / U' D pair is one 2-move step of 0 qt.
// d_k(x) = min( d_k(m x) + |m| over the 0-qt steps, d_{k-1}(m x) + 1 over the quarter
// turns ), filled layer by layer with a bucket queue.  About 20 MB, built when first used.
const QK = 9;
let QD = null;
function buildQD(){
  if(QD) return QD;
  const F = buildFinish(), N = 40320 * 24;
  const zero = [1, 4, 6, 7, 8, 9], quarter = [0, 2, 3, 5];
  // the 0-qt steps as (move, move) pairs (-1: single move); weights 1 or 2
  const ZA = [1, 4, 6, 7, 8, 9, 0, 2], ZB = [-1, -1, -1, -1, -1, -1, 5, 3];
  const layer = (T) => {
    const SE = F.SE, out = [];
    const A0 = ZA.map(k => T[k]), B0 = ZB.map(k => k < 0 ? null : T[k]);
    const SA = ZA.map(k => SE[k]), SB = ZB.map(k => k < 0 ? null : SE[k]);
    const QA = quarter.map(k => T[k]), QS = quarter.map(k => SE[k]);
    const ord = new Int32Array(N), ring = [new Int32Array(N), new Int32Array(N), new Int32Array(N)];
    let prev = null;
    for(let q = 0; q <= QK; q++){
      const d = new Uint8Array(N);
      if(!prev){ d.fill(255); d[0] = 0; }
      else {
        d.set(prev);
        for(let a = 0, x = 0; a < 40320; a++) for(let c = 0; c < 24; c++, x++){
          const v = prev[x]; if(v === 255) continue;
          for(let m = 0; m < 4; m++){ const y = QA[m][a] * 24 + QS[m][c]; if(v + 1 < d[y]) d[y] = v + 1; }
        }
      }
      // the starting values, sorted by counting
      const cnt = new Int32Array(257);
      for(let x = 0; x < N; x++) cnt[d[x] + 1]++;
      for(let v = 1; v < 257; v++) cnt[v] += cnt[v - 1];
      const st = cnt.slice();
      for(let x = 0; x < N; x++) if(d[x] !== 255) ord[st[d[x]]++] = x;
      const len = [0, 0, 0];
      const relax = (x, v) => {
        const a = (x / 24) | 0, c = x - a * 24;
        for(let m = 0; m < 8; m++){
          let y, w;
          if(B0[m]){ const a1 = A0[m][a], c1 = SA[m][c]; y = B0[m][a1] * 24 + SB[m][c1]; w = 2; }
          else { y = A0[m][a] * 24 + SA[m][c]; w = 1; }
          const nv = v + w;
          if(nv < d[y]){ d[y] = nv; const r = nv % 3; ring[r][len[r]++] = y; }
        }
      };
      for(let v = 0; v < 255; v++){
        const r = v % 3;
        const s0 = cnt[v], s1 = cnt[v + 1];
        if(s0 === s1 && !len[r] && !len[(v + 1) % 3] && !len[(v + 2) % 3] && s0 >= cnt[255]) break;
        for(let i = s0; i < s1; i++){ const x = ord[i]; if(d[x] === v) relax(x, v); }
        const R = ring[r];
        for(let i = 0; i < len[r]; i++){ const x = R[i]; if(d[x] === v) relax(x, v); }
        len[r] = 0;
      }
      out.push(d); prev = d;
    }
    return out;
  };
  QD = { c: layer(F.CP), e: layer(F.UE) };
  return QD;
}
// the bound with r qt left (past QK these tables give none)
function qdH(a, b, c, r){
  if(r > QK) return 0;
  if(r < 0) return 99;
  const x = QD.c[r][a * 24 + c], y = QD.e[r][b * 24 + c];
  return x > y ? x : y;
}
// the qt cap a setting gives a state: qt maps a key (see qtKey) to 'min' (the bound only),
// 'p2' (bound + 2) or 'any'
function qtCap(dom, qt){
  if(!qt) return Infinity;
  const m = qt[qtKey(dom)];
  if(m !== 'min' && m !== 'p2') return Infinity;
  return qtLB(dom) + (m === 'p2' ? 2 : 0);
}
const FD_UE=new Int8Array(8), FD_SE=new Int8Array(4);
function fdCoords(z){
  for(let i=0;i<8;i++) FD_UE[i]=z.ep[i]; for(let i=0;i<4;i++) FD_SE[i]=z.ep[8+i]-8;
  return [H.permIndex(z.cp), H.permIndex(FD_UE), rank4(FD_SE)];
}
// the phase-2 bound of a domino-frame state
function finishLB(dom){ buildFinish(); buildFX(); const [a,b,c]=fdCoords(dom); return finH(a,b,c); }
// can a domino-frame state {cp, ep} still be finished in r moves, by the bound?
function finWithin(z, r){ const [a,b,c]=fdCoords(z); return finH(a,b,c)<=r; }
// optimal finish length in DR moves
// qcap: the most quarter turns the finish may use (see qtOf)
// What is known of each state's finish length, per quarter-turn cap: the length (>= 0) or,
// after a search that found none, -(lower bound + 1).  The same DR states come up again
// and again (other fixes, other rows, other twins), and most searches only show that
// nothing fits under a bound, which the next search can start from.
// The maps of all the qt caps together are kept to FLC_MAX states (about 100 MB): each
// cap had its own bound before, and with many caps and many searches the worker grew
// to gigabytes.  Clearing only costs time.
const FLC=new Map(), FLC_MAX=1500000; let FLC_N=0;
function finishLen(dom, maxDepth=20, qcap=Infinity){
  const F=buildFinish(); buildFX();
  const QC=qcap<99; if(QC){ buildQL(); buildQD(); }
  const [a0,b0,c0]=fdCoords(dom);
  if(FLC_N>FLC_MAX){ FLC.clear(); FLC_N=0; }
  let M=FLC.get(qcap); if(!M){ M=new Map(); FLC.set(qcap,M); }
  const key=(a0*40320+b0)*24+c0, known=M.get(key);
  let lbK=0;
  if(known!==undefined){ if(known>=0) return known<=maxDepth?known:-1; lbK=-known-1; if(lbK>maxDepth) return -1; }
  const CP=F.CP, UE=F.UE, SE=F.SE, FC=F.FC, NM=DM.length;
  const BAD={}; BAD[68*128+85]=1; BAD[76*128+82]=1; BAD[66*128+70]=1;
  // after a U-face quarter turn a D-face one can pair with it and take back 2 from the rest
  const left=(q,lk)=>qcap-q+(lk>=0&&DUF[lk]===1&&DQ[lk]?2:0);
  const d0=Math.max(finH(a0,b0,c0), QC?qdH(a0,b0,c0,qcap):0, lbK);
  for(let depth=d0; depth<=maxDepth; depth++){
    const dfs=(a,b,c,rem,lf,lk,q)=>{
      if(rem===0) return a===0&&b===0&&c===0&&q<=qcap;
      if(finH(a,b,c)>rem) return false;
      if(QC && qdH(a,b,c,left(q,lk))>rem) return false;
      for(let k=0;k<NM;k++){
        const f=FC[k]; if(f===lf || BAD[lf*128+f]) continue;
        if(dfs(CP[k][a],UE[k][b],SE[k][c],rem-1,f,k,QC?q+qtStep(lk,k):0)) return true;
      }
      return false;
    };
    if(dfs(a0,b0,c0,depth,0,-1,0)){ if(known===undefined) FLC_N++; M.set(key,depth); return depth; }
  }
  if(known===undefined) FLC_N++;
  M.set(key,-(Math.max(maxDepth,d0-1)+2));
  return -1;
}
// ========== optimal finish written through HTR (NISS allowed for the HTR step) ==========
// HTR = corners in the half-turn group (96 permutations) and every U/D-layer edge in its
// own slice orbit (M or S).  For a legal DR state that is exactly membership of the
// half-turn group, since the edge parity then follows the corners.
// Reaching HTR with normal-side moves only depends on the right coset of the state:
// the corner class (40320 / 96 = 420) and which four U/D-layer positions hold M edges (70),
// 29,400 cosets, distances by BFS.  Inverse-side moves change the coset in a way the
// coset alone does not determine, so they are enumerated outright (they are few).
// The finish after HTR uses half turns only, from an exact BFS of the half-turn group.
let HTRT=null;
const HMV=['U2','D2','R2','L2','F2','B2'];
function buildHTR(){
  if(HTRT) return HTRT;
  const F=buildFinish();
  const mst={}; for(const m of C.MOVES) mst[m]=C.applySeq(C.initState(),[m]);
  // the 96 corner permutations of the half-turn group
  const in96=new Int16Array(40320).fill(-1), list96=[0]; in96[0]=0;
  for(let h=0; h<list96.length; h++) for(const m of HMV){
    const n=F.CPT[m][list96[h]]; if(in96[n]<0){ in96[n]=list96.length; list96.push(n); } }
  // corner classes: orbits of a half-turn premove (h then Z: cp[p] = h[cp[p]]), found by
  // flooding with the six half-turn generators
  const gen=HMV.map(m=>mst[m].cp);
  const left=gen.map(g=>{ const t=new Int32Array(40320), q=new Int8Array(8);
    for(let i=0;i<40320;i++){ const pp=H.indexPerm(i); for(let k=0;k<8;k++) q[k]=g[pp[k]]; t[i]=H.permIndex(q); }
    return t; });
  const cls=new Int16Array(40320).fill(-1), rep=[];
  for(let i=0;i<40320;i++){ if(cls[i]>=0) continue;
    const id=rep.length; rep.push(i); cls[i]=id; const st=[i];
    while(st.length){ const x=st.pop(); for(const t of left){ const y=t[x]; if(cls[y]<0){ cls[y]=id; st.push(y); } } } }
  const NC=rep.length;
  const clsMove=DM.map(m=>{ const t=new Int16Array(NC); for(let c=0;c<NC;c++) t[c]=cls[F.CPT[m][rep[c]]]; return t; });
  // edge cosets: which of the U/D-layer positions 0..7 hold an M-orbit edge
  const maskId=new Int16Array(256).fill(-1), masks=[];
  for(let mk=0; mk<256; mk++){ let b=0; for(let k=0;k<8;k++) if(mk>>k&1) b++;
    if(b===4){ maskId[mk]=masks.length; masks.push(mk); } }
  const maskMove=DM.map(m=>{ const e=mst[m].ep, t=new Int16Array(masks.length);
    masks.forEach((mk,i)=>{ let r=0; for(let k=0;k<8;k++) if(mk>>e[k]&1) r|=1<<k; t[i]=maskId[r]; }); return t; });
  const maskOf=ep=>{ let r=0; for(let k=0;k<8;k++) if(ORBIT[ep[k]]===1) r|=1<<k; return maskId[r]; };
  const NE=masks.length, cd=new Uint8Array(NC*NE).fill(255);
  { const c0=cls[0], e0=maskOf(C.initState().ep); let fr=[c0*NE+e0]; cd[fr[0]]=0;
    for(let d=0; fr.length; d++){ const nx=[];
      for(const x of fr){ const c=(x/NE)|0, e=x%NE;
        for(let k=0;k<DM.length;k++){ const y=clsMove[k][c]*NE+maskMove[k][e];
          if(cd[y]===255){ cd[y]=d+1; nx.push(y); } } }
      fr=nx; } }
  // exact half-turn distances over (corner in the 96) x (M, S, E edge permutations)
  const MPOS=[], SPOS=[]; for(let k=0;k<8;k++) (ORBIT[k]===1?MPOS:SPOS).push(k);
  const sub4=(pos,e)=>{ // how a half turn permutes the four slots of one orbit
    const t=new Int8Array(24);
    for(let i=0;i<24;i++){ const pp=idx4(i), q=new Int8Array(4);
      for(let k=0;k<4;k++) q[k]=pp[pos.indexOf(e[pos[k]])]; t[i]=rank4(q); }
    return t; };
  const EPOS=[8,9,10,11];
  const HC=HMV.map(m=>{ const t=new Int16Array(96); for(let c=0;c<96;c++) t[c]=in96[F.CPT[m][list96[c]]]; return t; });
  const HMt=HMV.map(m=>sub4(MPOS,mst[m].ep)), HSt=HMV.map(m=>sub4(SPOS,mst[m].ep)),
        HEt=HMV.map(m=>sub4(EPOS,mst[m].ep));
  const hd=new Uint8Array(96*13824).fill(255);
  { let fr=new Int32Array([0]); hd[0]=0;
    for(let d=0; fr.length; d++){ const nx=[];
      for(const x of fr){ const c=(x/13824)|0, r=x%13824, mi=(r/576)|0, si=((r/24)|0)%24, ei=r%24;
        for(let k=0;k<6;k++){ const y=HC[k][c]*13824+HMt[k][mi]*576+HSt[k][si]*24+HEt[k][ei];
          if(hd[y]===255){ hd[y]=d+1; nx.push(y); } } }
      fr=nx; } }
  const hIdx=(cp,ep)=>{
    const c=in96[H.permIndex(cp)]; if(c<0) return -1;
    const pm=new Int8Array(4), ps=new Int8Array(4), pe=new Int8Array(4);
    for(let k=0;k<4;k++){ const a=MPOS.indexOf(ep[MPOS[k]]), b=SPOS.indexOf(ep[SPOS[k]]);
      if(a<0||b<0) return -1; pm[k]=a; ps[k]=b; pe[k]=ep[8+k]-8; }
    return c*13824+rank4(pm)*576+rank4(ps)*24+rank4(pe);
  };
  HTRT={F,mst,cls,maskOf,NE,cd,hIdx,hd};
  return HTRT;
}
// domino-frame products: Z then m, and the inverse of a state
function rmul(z,m){ const cp=new Int8Array(8), ep=new Int8Array(12);
  for(let p=0;p<8;p++) cp[p]=z.cp[m.cp[p]]; for(let p=0;p<12;p++) ep[p]=z.ep[m.ep[p]]; return {cp,ep}; }
function dinv(z){ const cp=new Int8Array(8), ep=new Int8Array(12);
  for(let p=0;p<8;p++) cp[z.cp[p]]=p; for(let p=0;p<12;p++) ep[z.ep[p]]=p; return {cp,ep}; }
// An optimal finish, written as an HTR step (both sides) and half turns, with the
// shortest HTR among the optimal finishes.
// With normal moves a and inverse moves b the HTR state is Y = inv(b).Z.a, and
//   inv(b).W in H  <=>  inv(W).b in H,
// so once a is fixed, b is looked for from inv(Z.a) with the coset table as its bound.
// The same holds with the sides swapped, so the short side is enumerated (up to 4 moves)
// from both ends.
// Returns { nm, im, fin, htr } in the domino frame: nm normal-side HTR moves, im
// inverse-side HTR moves (as written in parentheses), fin the half-turn finish.
// The same DR state comes up for many candidates (other fixes, other twins, other rows):
// its result is kept, keyed by the state, the finish length asked for and the qt cap.
const HFC=new Map();
function htrFinish(dom, maxA=4, cap=300, fl, qcap=Infinity){
  const [ka,kb,kc]=fdCoords(dom), hk=((ka*40320+kb)*24+kc)+'|'+fl+'|'+qcap;
  if(HFC.has(hk)){ const r=HFC.get(hk); return r && { ...r, nm:r.nm.slice(), im:r.im.slice(), fin:r.fin.slice() }; }
  if(HFC.size>200000) HFC.clear();
  const r=htrFinish1(dom, fl, qcap);
  HFC.set(hk, r);
  return r && { ...r, nm:r.nm.slice(), im:r.im.slice(), fin:r.fin.slice() };
}
function htrFinish1(dom, fl, qcap){
  // every route is looked at (no cap on the routes or on one side's length), so the
  // shortest HTR among the optimal finishes is always found
  const maxA = Infinity, cap = Infinity;
  // The total comes first: the finish is always an optimal DR finish (its length F from
  // the phase-2 solver).  Among the routes of that length, the HTR step (NISS allowed) is
  // the shortest, then a one-sided HTR beats a two-sided one.  A route a (normal), b
  // (inverse), fin (half turns) is written a fin inv(b), so k + hd(Y) >= F with k = |a|+|b|,
  // and the optimal finish cut at its last quarter turn reaches k + hd = F: some k <= F
  // always works.  Every move on the way has to stay on an optimal finish, so the phase-2
  // bound prunes both sides.
  const T=buildHTR(); buildFX(); buildInv();
  const QC=qcap<99; if(QC) buildQL();
  const FL=fl!=null&&fl>=0?fl:finishLen(dom, 20, qcap);
  if(FL<0) return null;
  const Fn=FIN, CP=Fn.CP, UE=Fn.UE, SE=Fn.SE;
  if(!T.mue){ const t=new Int16Array(40320), e=new Int8Array(12);
    for(let i=0;i<40320;i++){ const pp=H.indexPerm(i); for(let k=0;k<8;k++) e[k]=pp[k]; t[i]=T.maskOf(e); }
    T.mue=t; }
  const face=m=>m[0], opp={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'};
  const okNext=(lf,f)=> !lf || (lf!==f && !(opp[lf]===f && 'DLB'.includes(lf)));
  const MUE=T.mue, CLS=T.cls, NE=T.NE, CD=T.cd;
  // faces as numbers (U R F D L B = 0..5, none = 6) and the allowed (last, next) pairs
  if(!T.okT){ const FI={U:0,R:1,F:2,D:3,L:4,B:5}, fc='URFDLB';
    T.dmf=DM.map(m=>FI[m[0]]);
    T.okT=new Uint8Array(49);
    for(let l=0;l<7;l++) for(let g=0;g<6;g++) T.okT[l*7+g]=okNext(l===6?'':fc[l],fc[g])?1:0; }
  const DMF=T.dmf, OKT=T.okT, NDM=DM.length;
  const coset=z=>T.cls[H.permIndex(z.cp)]*T.NE+T.maskOf(z.ep);
  const hdOf=z=>{ const i=T.hIdx(z.cp,z.ep); return i<0?255:T.hd[i]; };
  const z0={cp:dom.cp, ep:dom.ep}, zi=dinv(z0);
  const best0=Math.min(T.cd[coset(z0)], T.cd[coset(zi)]);
  const along=(z,path)=>{ for(const m of path) z=rmul(z,T.mst[m]); return z; };
  let pick=null, seen=0;
  // everything below runs on coordinates: corner perm a, U/D edge perm b, slice perm c;
  // a move is a table lookup, and the HTR coset is cls[a] with the M-edge set of b
  for(let k=best0; k<=FL && !pick; k++){
    const hNeed=FL-k; seen=0;
    for(const swap of [false,true]){
      const s=swap?zi:z0, [sa,sb,sc]=fdCoords(s);
      // p: the enumerated side (normal when swap=false), w = s.p
      // qa / qb: quarter turns used on the two sides so far, with the last move index
      const recP=(a,b,c,p,lf,qa,la)=>{
        if(seen>cap*40) return;
        const need=k-p.length;
        // the inverse state's coordinates straight from the tables (no state is built);
        // the state itself is only made where a route is complete
        const va=INV8[a], vb=INV8[b], vc=INV4[c];
        let v0=null; const V0=()=>v0||(v0=dinv(along(s,p)));
        if(CD[CLS[va]*NE+MUE[vb]]<=need){
          // q: the other side, from v = inv(w), exactly `need` moves to the HTR coset
          const recQ=(a2,b2,c2,q,lf2,qb,lb2)=>{
            if(seen>cap*40) return;
            const rem=need-q.length;
            if(QC && qa+qb-(la>=0&&DQ[la]?1:0)-(lb2>=0&&DQ[lb2]?1:0)>qcap) return;
            if(rem===0){ seen++;
              if(qa+qb>qcap) return;
              // swap=false: v = inv(Y);  swap=true: v = Y
              const v=along(V0(),q), y=swap?v:dinv(v), h=hdOf(y); if(h!==hNeed) return;
              const A=swap?q.slice():p.slice(), B=swap?p.slice():q.slice();
              const sc=(A.length&&B.length?1:0);
              if(!pick||sc<pick.sc) pick={sc,h,y,a:A,b:B}; return; }
            const left=FL-p.length-q.length-1;
            for(let i=0;i<NDM;i++){ const f=DMF[i]; if(!OKT[lf2*7+f]) continue;
              const na=CP[i][a2], nb=UE[i][b2];
              if(CD[CLS[na]*NE+MUE[nb]]>rem-1) continue;
              const nc=SE[i][c2];
              if(finH(na,nb,nc)>left) continue;
              q.push(DM[i]); recQ(na,nb,nc,q,f,QC?qb+qtStep(lb2,i):0,i); q.pop();
              if(pick&&pick.sc===0) return; }
          };
          recQ(va,vb,vc,[],6,0,-1);
          if(pick&&pick.sc===0) return;
        }
        if(p.length>=Math.min(maxA,k)) return;
        const left=FL-p.length-1;
        for(let i=0;i<NDM;i++){ const f=DMF[i]; if(!OKT[lf*7+f]) continue;
          const na=CP[i][a], nb=UE[i][b], nc=SE[i][c];
          if(finH(na,nb,nc)>left) continue;
          p.push(DM[i]); recP(na,nb,nc,p,f,QC?qa+qtStep(la,i):0,i); p.pop();
          if(pick&&pick.sc===0) return; }
      };
      recP(sa,sb,sc,[],6,0,-1);
      if(pick&&pick.sc===0) break;
    }
  }
  if(!pick){
    // fallback (should not happen): the optimal finish as it is, read one-sided
    const opt=solveFinish(dom,1,20,0,qcap);
    return opt.len<0 ? null : { nm:opt.sols[0], im:[], fin:[], htr:opt.len };
  }
  // half-turn finish by descent; avoid opening on the face the HTR step ended on
  const fin=[]; let y=pick.y, lf=pick.a.length?face(pick.a[pick.a.length-1]):'';
  for(let d=pick.h; d>0; d--){
    let c1=-1, c2=-1;
    for(let i=0;i<HMV.length;i++){ const y2=rmul(y,T.mst[HMV[i]]); if(hdOf(y2)!==d-1) continue;
      if(c2<0) c2=i; if(okNext(lf,face(HMV[i])) && c1<0) c1=i; }
    const i=c1>=0?c1:c2; fin.push(HMV[i]); y=rmul(y,T.mst[HMV[i]]); lf=face(HMV[i]);
  }
  return { nm:pick.a, im:pick.b, fin, htr:pick.a.length+pick.b.length };
}
function fromDomino(mvs, d){
  if(d===0) return mvs;
  const map = d===1 ? {U:'R',R:'D',D:'L',L:'U',F:'F',B:'B'} : {U:'B',B:'D',D:'F',F:'U',R:'R',L:'L'};
  // moves are expressed in the rotated frame; invert the rotation for display
  const inv={}; for(const k in map) inv[map[k]]=k;
  return mvs.map(m=>inv[m[0]]+m.slice(1));
}

return {dominoCoordsOf,compose,invert,rightMul,leftMulInv,combCoord,coCoord,eoMoveSet,drTable,eoTable,eoCoord,rzpTable,coMoveTable,cbMoveTable,toDomino,htrSubset,htrBadEdges,buildFinish,solveFinish,fromDomino,finishCoords,htrFinish,finishLen,finishLB,qtOf,qtLB,qtCap};
})();

const SL = (()=>{
// Real slice moves, derived from the facelet model (centers included).

const EF = [[7,19],[1,46],[3,37],[5,10],[28,25],[34,52],[30,43],[32,16],
            [21,41],[23,12],[50,39],[48,14]];
const CFACE=f=>Math.floor(f/9);
const CAXIS=f=>[0,1,2,0,1,2][CFACE(f)];
const CENTERS=[4,13,22,31,40,49];              // U R F D L B

// facelet cycles of the nine slice moves (E turns like D, M like L, S like F)
const SF = {
  E : [[23,14,50,41],[22,13,49,40],[21,12,48,39]],
  M : [[19,28,52,1],[22,31,49,4],[25,34,46,7]],
  S : [[3,10,32,43],[4,13,31,40],[5,16,30,37]],
};
function inv(cy){ return cy.map(c=>[c[0],c[3],c[2],c[1]]); }
function dbl(cy){ const o=[]; for(const c of cy){ o.push([c[0],c[2]]); o.push([c[1],c[3]]); } return o; }
const SLICE_FACELETS = {
  "E":SF.E, "E'":inv(SF.E), "E2":dbl(SF.E),
  "M":SF.M, "M'":inv(SF.M), "M2":dbl(SF.M),
  "S":SF.S, "S'":inv(SF.S), "S2":dbl(SF.S),
};
const SLICE_NAMES = Object.keys(SLICE_FACELETS);

function applyFacelets(st, cyc){
  const r=st.slice();
  for(const cy of cyc){
    if(cy.length===4){ const [a,b,c,d]=cy; r[b]=st[a]; r[c]=st[b]; r[d]=st[c]; r[a]=st[d]; }
    else { const [a,b]=cy; r[b]=st[a]; r[a]=st[b]; }
  }
  return r;
}
// --- edge orientation convention, resolved against the existing move tables ---
// for axis A the reference facelet of a slot is the one on the partner axis P,
// or the one on A itself when the slot has no P facelet
function edgeTables(A, P){
  const solved=[]; for(let i=0;i<54;i++) solved.push(i);
  const slotRef=EF.map(pr=> CAXIS(pr[0])===P?0:(CAXIS(pr[1])===P?1:(CAXIS(pr[0])===A?0:1)));
  const read=(st)=>{                      // -> {ep, eo}
    const ep=new Int8Array(12), eo=new Uint8Array(12);
    for(let p=0;p<12;p++){
      const cols=[CFACE(st[EF[p][0]]), CFACE(st[EF[p][1]])];
      let piece=-1;
      for(let q=0;q<12;q++){ const h=[CFACE(EF[q][0]),CFACE(EF[q][1])];
        if((h[0]===cols[0]&&h[1]===cols[1])||(h[0]===cols[1]&&h[1]===cols[0])) piece=q; }
      ep[p]=piece;
      const hRef=slotRef[piece];                       // home index of the piece's ref sticker
      const homeCol=CFACE(EF[piece][hRef]);
      eo[p] = (cols[slotRef[p]]===homeCol)?0:1;
    }
    return {ep,eo};
  };
  return {read, slotRef};
}
// facelet cycles of the 18 face moves come from cube.mjs
function faceCycles(mv){ return C.SM[mv]; }
function resolveConvention(){
  const solved=[]; for(let i=0;i<54;i++) solved.push(i);
  const pick={};
  for(let A=0;A<3;A++){
    for(const P of [0,1,2]){
      if(P===A) continue;
      const {read}=edgeTables(A,P);
      let ok=true;
      for(const mv of C.MOVES){
        const st=applyFacelets(solved, C.SM[mv]);
        const got=read(st);
        // expected from the existing move tables
        const exp=C.applySeq(C.initState(),[mv]);
        for(let p=0;p<12;p++){ if(got.ep[p]!==exp.ep[p] || got.eo[p]!==exp.eo[A][p]) ok=false; }
      }
      if(ok) pick[A]=P;
    }
  }
  return pick;
}
{ applyFacelets, edgeTables, CAXIS, CFACE, EF };

// ---------- slice move tables (verified convention) ----------
const PARTNER = resolveConvention();          // {0:2, 1:2, 2:1}
const READ = [0,1,2].map(A=>edgeTables(A, PARTNER[A]).read);
const SLICE_TAB = (()=>{
  const solved=[]; for(let i=0;i<54;i++) solved.push(i);
  const tab={};
  for(const nm of SLICE_NAMES){
    const st=applyFacelets(solved, SLICE_FACELETS[nm]);
    const r0=READ[0](st), r1=READ[1](st), r2=READ[2](st);
    const ct=new Int8Array(6);
    for(let i=0;i<6;i++) ct[i]=CENTERS.indexOf(st[CENTERS[i]]);
    tab[nm]={ ep:r0.ep, flip:[r0.eo,r1.eo,r2.eo], ct };
  }
  return tab;
})();
function applySlice(s, nm){
  const t=SLICE_TAB[nm];
  const ep=new Int8Array(12), eo=[new Uint8Array(12),new Uint8Array(12),new Uint8Array(12)];
  for(let p=0;p<12;p++){ const q=t.ep[p]; ep[p]=s.ep[q];
    for(let a=0;a<3;a++) eo[a][p]=s.eo[a][q]^t.flip[a][p]; }
  const ct=new Int8Array(6); const src=s.ct||Int8Array.from([0,1,2,3,4,5]);
  for(let i=0;i<6;i++) ct[i]=src[t.ct[i]];
  return {ep, eo, cp:s.cp, co:s.co, ct};
}
const centersSolved = s => { const c=s.ct; if(!c) return true;
  for(let i=0;i<6;i++) if(c[i]!==i) return false; return true; };

return {SLICE_NAMES,SLICE_TAB,SLICE_FACELETS,applySlice,centersSolved,applyFacelets,edgeTables,CAXIS,CFACE,EF,PARTNER,CENTERS};
})();

const F = (()=>{
// Virtual frames: the 24 cube rotations, with their slice distance.

const FACES=['U','R','F','D','L','B'];
const AX=f=>[0,1,2,0,1,2][FACES.indexOf(f)];
// --- facelet permutation of a rotation, built from face moves + slice moves ---
const SOLVED=(()=>{const a=[];for(let i=0;i<54;i++)a.push(i);return a;})();
function seqFacelets(list){ let st=SOLVED;
  for(const m of list) st=SL.applyFacelets(st, C.SM[m]||SL.SLICE_FACELETS[m]);
  return st; }
const ROT_BASE={ x:["R","M'","L'"], y:["U","E'","D'"], z:["F","S","B'"] };

// --- state <-> facelets ---
const EF=SL.EF, CF=[[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]];
const FF=f=>Math.floor(f/9);
const eRef=(()=>{ const P=SL.PARTNER[0];        // convention of axis 0
  return EF.map(pr=> SL.CAXIS(pr[0])===P?0:(SL.CAXIS(pr[1])===P?1:(SL.CAXIS(pr[0])===0?0:1))); })();
function toFacelets(s){
  const fl=new Array(54).fill(-1);
  for(let p=0;p<12;p++){ const q=s.ep[p], o=s.eo[0][p];
    const from=[EF[q][eRef[q]], EF[q][1-eRef[q]]];
    const to  =[EF[p][eRef[p]], EF[p][1-eRef[p]]];
    if(o){ to.reverse(); }
    fl[to[0]]=from[0]; fl[to[1]]=from[1];
  }
  for(let p=0;p<8;p++){ const q=s.cp[p], r=s.co[p];
    for(let j=0;j<3;j++) fl[CF[p][(j+r)%3]] = CF[q][j];
  }
  for(const c of SL.CENTERS) fl[c]=c;
  if(s.ct) for(let i=0;i<6;i++) fl[SL.CENTERS[i]] = SL.CENTERS[s.ct[i]];
  return fl;
}
const READE=[0,1,2].map(a=>SL.edgeTables(a, SL.PARTNER[a]).read);
function fromFacelets(fl){
  const r0=READE[0](fl), r1=READE[1](fl), r2=READE[2](fl);
  const cp=new Int8Array(8), co=new Uint8Array(8);
  const homeSet=CF.map(t=>t.map(FF).slice().sort((a,b)=>a-b).join(','));
  for(let p=0;p<8;p++){
    const cols=CF[p].map(f=>FF(fl[f]));
    const piece=homeSet.indexOf(cols.slice().sort((a,b)=>a-b).join(','));
    cp[p]=piece;
    const home=CF[piece].map(FF);
    co[p]=(0-home.indexOf(cols[0])+3)%3;
  }
  const ct=new Int8Array(6);
  for(let i=0;i<6;i++) ct[i]=SL.CENTERS.indexOf(fl[SL.CENTERS[i]]);
  return {ep:r0.ep, eo:[r0.eo,r1.eo,r2.eo], cp, co, ct};
}
// --- the 24 rotations ---
const ROTS=(()=>{
  const seen=new Map(), out=[];
  const key=fl=>SL.CENTERS.map(c=>fl[c]).join(',');
  let frontier=[{fl:SOLVED, seq:[]}];
  seen.set(key(SOLVED),0); out.push({fl:SOLVED, seq:[], faces:null});
  while(frontier.length){
    const nx=[];
    for(const n of frontier) for(const g of ['x','y','z']){
      const fl=(()=>{ let st=n.fl; for(const m of ROT_BASE[g]) st=SL.applyFacelets(st, C.SM[m]||SL.SLICE_FACELETS[m]); return st; })();
      const k=key(fl);
      if(seen.has(k)) continue;
      seen.set(k,out.length); out.push({fl, seq:n.seq.concat([g])});
      nx.push({fl, seq:n.seq.concat([g])});
    }
    frontier=nx;
  }
  // face map + axis map
  for(const r of out){
    r.map={}; for(let i=0;i<6;i++) r.map[FACES[i]] = FACES[SL.CENTERS.indexOf(r.fl[SL.CENTERS[i]])];
    // r.map[f] = the face whose centre now sits at position f  (inverse view)
    r.axis={}; for(let a=0;a<3;a++){ const f=['U','R','F'][a]; r.axis[a]=AX(r.map[f]); }
  }
  return out;
})();
// slice distance of every rotation (BFS over the nine slice moves)
const ROT_DIST=(()=>{
  const key=fl=>SL.CENTERS.map(c=>fl[c]).join(',');
  const idx=new Map(); ROTS.forEach((r,i)=>idx.set(key(r.fl),i));
  const d=new Int8Array(ROTS.length).fill(-1); d[0]=0;
  let fr=[ROTS[0].fl];
  while(fr.length){ const nx=[];
    for(const fl of fr){ const i=idx.get(key(fl));
      for(const nm of SL.SLICE_NAMES){ const g=SL.applyFacelets(fl, SL.SLICE_FACELETS[nm]);
        const j=idx.get(key(g)); if(d[j]<0){ d[j]=d[i]+1; nx.push(g); } } }
    fr=nx; }
  return d;
})();
// view a state in frame r  (conjugation)
function view(s, ri){
  const fl=toFacelets(s);
  const R=ROTS[ri].fl;
  const out=new Array(54);
  for(let i=0;i<54;i++) out[R[i]] = R[fl[i]];   // conjugate
  return fromFacelets(out);
}

// physically rotate a state (one-sided; not a change of reference frame)
function rotate(s, ri){
  const fl=toFacelets(s), R=ROTS[ri].fl, out=new Array(54);
  for(let i=0;i<54;i++) out[i]=fl[R[i]];
  return fromFacelets(out);
}

return {ROTS,ROT_DIST,view,rotate,toFacelets,fromFacelets};
})();

const X = (()=>{
// Expand slice / wide moves into face moves, renaming the moves that follow.

const EXP = {
  M :{pair:["R","L'"],  rot:"x'"}, "M'":{pair:["R'","L"], rot:'x' }, M2:{pair:["R2","L2"], rot:'x2'},
  E :{pair:["U","D'"],  rot:"y'"}, "E'":{pair:["U'","D"], rot:'y' }, E2:{pair:["U2","D2"], rot:'y2'},
  S :{pair:["F'","B"],  rot:'z' }, "S'":{pair:["F","B'"], rot:"z'"}, S2:{pair:["F2","B2"], rot:'z2'},
  Uw:{pair:["D"], rot:'y' }, "Uw'":{pair:["D'"], rot:"y'"}, Uw2:{pair:["D2"], rot:'y2'},
  Dw:{pair:["U"], rot:"y'"}, "Dw'":{pair:["U'"], rot:'y' }, Dw2:{pair:["U2"], rot:'y2'},
  Rw:{pair:["L"], rot:'x' }, "Rw'":{pair:["L'"], rot:"x'"}, Rw2:{pair:["L2"], rot:'x2'},
  Lw:{pair:["R"], rot:"x'"}, "Lw'":{pair:["R'"], rot:'x' }, Lw2:{pair:["R2"], rot:'x2'},
  Fw:{pair:["B"], rot:'z' }, "Fw'":{pair:["B'"], rot:"z'"}, Fw2:{pair:["B2"], rot:'z2'},
  Bw:{pair:["F"], rot:"z'"}, "Bw'":{pair:["F'"], rot:'z' }, Bw2:{pair:["F2"], rot:'z2'},
};
// rotation index lookup by generator word
const ROTIDX={};
F.ROTS.forEach((r,i)=>ROTIDX[r.seq.join('')||'id']=i);
function rotOf(name){
  const w = {x:'x',"x'":'xxx',x2:'xx',y:'y',"y'":'yyy',y2:'yy',z:'z',"z'":'zzz',z2:'zz'}[name];
  return ROTIDX[w];
}
const IDMAP=(()=>{const m={};for(const f of ['U','R','F','D','L','B']) m[f]=f;return m;})();
function composeMap(acc, name){
  const step=F.ROTS[rotOf(name)].map, out={};
  for(const f of ['U','R','F','D','L','B']) out[f]=acc[step[f]];
  return out;
}
const rename=(m,map)=>map[m[0]]+m.slice(1);
function expandSeq(str){
  const out=[]; let acc=IDMAP;
  for(const m of str.trim().split(/\s+/)){
    if(EXP[m]){ for(const p of EXP[m].pair) out.push(rename(p,acc)); acc=composeMap(acc, EXP[m].rot); }
    else out.push(rename(m,acc));
  }
  // reduce adjacent same-face moves
  const red=[];
  for(const m of out){ const n=red.length;
    if(n && red[n-1][0]===m[0]){ const t=(C.MOVE_AMT[red[n-1]]+C.MOVE_AMT[m])%4;
      red.pop(); if(t) red.push(C.mkMove(m[0],t)); }
    else red.push(m); }
  return red;
}

return {EXP,expandSeq,composeMap};
})();

const FE = (()=>{
// Fast DR-fe predicates.  d = colour axis (CO solved), b = build-face axis.

const EF=SL.EF, FF=f=>Math.floor(f/9), AXOF=c=>[0,1,2,0,1,2][c];
// slot j -> axis of that facelet
const EAXIS = EF.map(pr=>[AXOF(FF(pr[0])), AXOF(FF(pr[1]))]);
// reference facelet index of every slot under the axis-0 convention
const P0 = SL.PARTNER[0];
const EREF = EF.map(pr => EAXIS[EF.indexOf(pr)] && (AXOF(FF(pr[0]))===P0?0:(AXOF(FF(pr[1]))===P0?1:(AXOF(FF(pr[0]))===0?0:1))));
// home index of the d-coloured sticker of every piece (-1 when the piece has none)
const DIDX = [0,1,2].map(d => EF.map((pr,q)=> AXOF(FF(pr[0]))===d?0:(AXOF(FF(pr[1]))===d?1:-1)));

// every corner's d-coloured sticker lies on a b face
function coOnFace(s, d, b){
  for(let p=0;p<8;p++){
    const j=(C.IDX[d][s.cp[p]] + s.co[p]) % 3;
    if(C.SLOT_AXES[p][j]!==b) return false;
  }
  return true;
}
// the four SLICE[d] pieces sit in SLICE[b] positions
function sliceInFace(s, d, b){
  let n=0;
  for(const p of C.SLICE[b]) if(C.IN_SLICE[d][s.ep[p]]) n++;
  return n===4;
}
// fe : d-colour edges whose d sticker is off the b faces
function feCount(s, d, b){
  let n=0;
  for(let p=0;p<12;p++){
    const q=s.ep[p], j=DIDX[d][q];
    if(j<0) continue;                                   // slice piece, carries no d colour
    const slotIdx = (j===EREF[q]) ? (s.eo[0][p]?1-EREF[p]:EREF[p])
                                  : (s.eo[0][p]?EREF[p]:1-EREF[p]);
    if(EAXIS[p][slotIdx]!==b) n++;
  }
  return n;
}
// uniform orientation of the four SLICE[d] pieces with respect to axis e
function sEO(s, d, e){
  let n=0;
  for(let p=0;p<12;p++) if(C.IN_SLICE[d][s.ep[p]]) n+=s.eo[e][p];
  return n===0?1:(n===4?-1:0);
}
// DR-fe on (colour axis d, build face b) with slice-EO axis e
function isDRfe(s, d, b, e){
  return sEO(s,d,e)!==0 && coOnFace(s,d,b) && sliceInFace(s,d,b);
}
// How many slices a DR-fe state is from a DR.  fe alone does not decide it: the slice
// pieces' orientation on the colour axis d does too (for pieces in the b slice it equals
// their orientation on b and is the opposite of the one on the third axis).
//   oriented    : own face -> DR (fe 0) or DR-2s, another face -> DR-1s (fe 4) or DR-3s
//   misoriented : own face -> DR-3s,              another face -> DR-2s
// Build-face moves keep that orientation, and so does a slice, except one on the d axis
// from another face, which flips it - hence the counts.  tseitsei's examples (DR-1s,
// DR-2s, DR-3s and DR-2s 8fe) all come out this way.
function xsType(s, d, b){
  const o = sEO(s, d, d); if(!o) return null;
  const fe = feCount(s, d, b);
  if(b === d) return o > 0 ? (fe === 0 ? 'DR' : 'DR-2s') : 'DR-3s';
  return o > 0 ? (fe === 4 ? 'DR-1s' : 'DR-3s') : 'DR-2s';
}
// classification
const PAIRS=[["U","D'"],["U'","D"],["U2","D2"],["R","L'"],["R'","L"],["R2","L2"],
             ["F","B'"],["F'","B"],["F2","B2"]];
const PAIR_NAMES=["E","E'","E2","M","M'","M2","S","S'","S2"];
function classify(s, d, e){
  // offset 0 : built on its own axis
  if(isDRfe(s,d,d,e)) return {type:xsType(s,d,d), off:0, b:d, fe:feCount(s,d,d)};
  // offset 1 : built on one of the other two faces
  for(let b=0;b<3;b++){
    if(b===d) continue;
    if(!isDRfe(s,d,b,e)) continue;
    return {type:xsType(s,d,b), off:1, b, fe:feCount(s,d,b)};
  }
  // offset 2 : two slice pairs away from a plain DR-fe
  for(let i=0;i<9;i++){
    const v=C.applySeq(s,PAIRS[i]);
    for(let b=0;b<3;b++) if(isDRfe(v,d,b,e)) return {type:'DR-2s', off:2, b, fe:feCount(v,d,b), via:PAIR_NAMES[i]};
  }
  return null;
}

return {sEO,isDRfe,xsType,feCount,coOnFace,sliceInFace,classify,PAIR_NAMES,EAXIS,EREF,DIDX};
})();

const D = (()=>{

const FACE_EDGES = { U:[0,1,2,3], D:[4,5,6,7], F:[0,4,8,9], B:[1,5,10,11],
                            L:[2,6,8,10], R:[3,7,9,11] };
// DRM in the DR-fe sense: corners whose d sticker is off the b faces,
// and d-slice pieces missing from the b slice (counted twice, as usual)
function drmFe(s,d,b){
  let c=0;
  for(let p=0;p<8;p++){ const j=(C.IDX[d][s.cp[p]]+s.co[p])%3; if(C.SLOT_AXES[p][j]!==b) c++; }
  let out=0; for(const p of C.SLICE[b]) if(!C.IN_SLICE[d][s.ep[p]]) out++;
  return {c, e:2*out};
}
// moves that keep the slice EO alive
function rzpMoves(s, d, e, eoAltering){
  const base=S.eoMoveSet(e);
  if(!eoAltering) return base;
  const extra=[];
  for(const f of ['U','D','R','L','F','B']){
    if(C.FACE_AXIS[f]!==e) continue;
    let n=0; for(const p of FACE_EDGES[f]) if(C.IN_SLICE[d][s.ep[p]]) n++;
    if(n===0||n===4){ extra.push(f); extra.push(f+"'"); }
  }
  return extra.length? base.concat(extra) : base;
}
const TRIGGERS_STD = [
  ['R'],['R L'],['R U R'],["R U' R"],['R U2 R','L F2 L'],['R U L'],["R U' L"],
  ['R U2 L','L F2 R'],['R U2 F2 R','R D2 B2 L','L B2 U2 R','L F2 D2 L'],['R U2 D L'],
  ['R L U R L',"R L U' R L"],["R U F2 D' L"],["R U L' U' R"],["R U' R' U' R"],
  ["R F2 U' R"],["F D B2 D' F"],
];
const TRIGGERS_FE = [
  ['F R F',"F' R F"],          // 3c2e
  ["R' F R F'"],               // 4c2e  sledge
  ['M F'],                     // 4c4e  (= R L' U)
  ['M U2 F'],                  // 4c4e  (= R L' B2 U)
  ["F R U' L"],                // 7c8e
  ['R F2 R U R L'],            // 7c8e
  ['R U2 R U R L'],            // 7c8e
  ['R U L2 D R L'],            // 7c8e
  ['R Uw L2 D R L'],           // 7c8e
];
const FE_DRM = ['3c2e','4c2e','4c4e','4c4e','7c8e','7c8e','7c8e','7c8e','7c8e'];
function stdDRM(){
  return TRIGGERS_STD.map(g=>{ const st=C.applySeq(C.initState(), g[0].split(' '));
    const m=C.drm(st,0); return m.c+'c'+m.e+'e'; });
}

return {FACE_EDGES,drmFe,rzpMoves,TRIGGERS_STD,TRIGGERS_FE,FE_DRM,stdDRM};
})();

const P = (()=>{

// ---------- pruning table: distance to "all d stickers on the b faces" + slice in place ----------
const COD=[0,1,2].map(d=>{ // goal co coordinate for each (d,b)
  return [0,1,2].map(b=>{
    const v=new Int8Array(8); let sum=0;
    for(let p=0;p<8;p++){ let found=-1;
      for(let k=0;k<3;k++) if(C.SLOT_AXES[p][(k+C.IDX[d][p])%3]===b) found=k;
      if(found<0) return -1; v[p]=found; sum+=found; }
    if(sum%3!==0) return -1;
    let r=0; for(let p=6;p>=0;p--) r=r*3+v[p];
    return r;
  });
});
const TAB={};
function feTable(d,b){
  const key=d+'_'+b; if(TAB[key]) return TAB[key];
  const goalCo=COD[d][b]; if(goalCo<0){ TAB[key]=null; return null; }
  const N=2187*495, tab=new Uint8Array(N).fill(255);
  const combGoal=(()=>{ // comb coordinate whose occupied set is SLICE[b]
    const s=C.initState(); const tmp={...s};
    // build directly: positions SLICE[b] hold SLICE[d] pieces
    const arr=C.SLICE[b].slice().sort((x,y)=>x-y);
    return S.combCoord({ep:(()=>{const e=new Int8Array(12); let k=0;
        const dp=C.SLICE[d], other=[...Array(12).keys()].filter(i=>!C.IN_SLICE[d][i]);
        let oi=0;
        for(let p=0;p<12;p++){ if(arr.includes(p)) e[p]=dp[k++]; else e[p]=other[oi++]; }
        return e;})()}, d);
  })();
  const start=goalCo*495+combGoal; tab[start]=0;
  const q=new Int32Array(N); let head=0,tail=0; q[tail++]=start;
  const co=S.coMoveTable(d), cb=S.cbMoveTable();
  const mvs=C.MOVES;
  const cot=mvs.map(m=>co[m]), cbt=mvs.map(m=>cb[m]);
  while(head<tail){ const s=q[head++]; const c=(s/495)|0, b2=s%495, nd=tab[s]+1;
    for(let k=0;k<18;k++){ const ns=cot[k][c]*495+cbt[k][b2]; if(tab[ns]===255){ tab[ns]=nd; q[tail++]=ns; } } }
  TAB[key]=tab; return tab;
}
const feDist=(s,d,b)=>{ const t=feTable(d,b); if(!t) return 99;
  return t[S.coCoord(s,d)*495+S.combCoord(s,d)]; };

// ---------- classification for a fixed build face ----------
// d = colour axis, e = axis the slice EO is judged on, b = face the DR-fe is built on
// (b may be e itself).  The type follows FE.xsType.
function classifyFor(s,d,e,b){
  if(!FE.isDRfe(s,d,b,e)) return null;
  return {type:FE.xsType(s,d,b), fe:FE.feCount(s,d,b), off:b===d?0:1};
}

// lower bound on the moves needed to reach any DR-fe reading (used after a NISS switch,
// where the target axes are relabelled)
function feDistAny(st){
  let m=99;
  for(let d=0;d<3;d++) for(let b=0;b<3;b++){
    if(!feTable(d,b)) continue;
    const v=feDist(st,d,b); if(v<m) m=v;
  }
  return m;
}

return {feTable,feDist,classifyFor,feDistAny};
})();

const DR = (()=>{

// ---------- node plumbing ----------
function pushMove(arr, mv){
  const n=arr.length;
  if(n && arr[n-1][0]===mv[0]){ const t=(C.MOVE_AMT[arr[n-1]]+C.MOVE_AMT[mv])%4;
    if(t===0) return null; return arr.slice(0,n-1).concat([C.mkMove(mv[0],t)]); }
  return arr.concat([mv]);
}
const tot=n=>n.nm.length+n.im.length;
const mk=(Xs,Y,nm,im,sn,si,ls)=>({X:Xs,Y,nm,im,sn,si,ls});
const gX=n=>n.X||(n.X=S.invert(n.Y));
const gY=n=>n.Y||(n.Y=S.invert(n.X));
const side=(n,s)=>s==='n'?gX(n):gY(n);
const newStep=n=>mk(n.X,n.Y,n.nm,n.im,[],[],null);
function expand(node, s, mv){
  if(s==='n'){ const nm=pushMove(node.nm,mv); if(!nm) return null;
    return mk(S.rightMul(gX(node),mv), null, nm, node.im, node.sn.concat([mv]), node.si,'n'); }
  const im=pushMove(node.im,mv); if(!im) return null;
  return mk(null, S.rightMul(gY(node),mv), node.nm, im, node.sn, node.si.concat([mv]),'i');
}
const lastFace=(n,s)=>{const a=s==='n'?n.nm:n.im; return a.length?a[a.length-1][0]:'';};
// Slice EO can only be broken by a quarter turn on the EO axis, so the trailing block of
// EO-axis moves must be clockwise quarter turns.  This only holds when the side being
// turned is the side the slice EO is judged on - with NISS slice EO the last move of the
// turned side is unconstrained.
function seoTailOK(node, chk, e){
  const a = chk==='n'? node.sn : node.si;
  if(!a.length) return true;
  let i=a.length-1;
  if(C.FACE_AXIS[a[i][0]]!==e) return false;
  while(i>=0 && C.FACE_AXIS[a[i][0]]===e){ if(C.MOVE_AMT[a[i]]!==1) return false; i--; }
  return true;
}
// The RZP-Xs class is invariant under every b-axis move and every half turn, so only a
// quarter turn off the build face can end the step.
function rzpTailOK(node, chk, b){
  const a = chk==='n'? node.sn : node.si;
  if(!a.length) return true;
  const m=a[a.length-1];
  // clockwise only: X and X' share the same class (they differ by a half turn, which
  // preserves it and is available for free at the start of the next step)
  return C.FACE_AXIS[m[0]]!==b && C.MOVE_AMT[m]===1;
}
const stepEmpty=(n,s)=>((s==='n'?n.sn:n.si).length===0);
const FOPP={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'}, FORD={U:0,D:1,R:0,L:1,F:0,B:1};
function skip(node,s,mv){ const lf=lastFace(node,s); if(!lf) return false;
  const f=mv[0]; if(f===lf) return !stepEmpty(node,s);
  if(FOPP[lf]===f && FORD[f]<FORD[lf]) return true; return false; }
const slack=(n,s)=>{const st=s==='n'?n.sn:n.si, full=s==='n'?n.nm:n.im;
  return (st.length===0&&full.length>0)?1:0;};
function stepInfo(prev,cur){ const raw=cur.sn.length+cur.si.length;
  const t=cur.nm.length+cur.im.length, p=prev.nm.length+prev.im.length;
  return {n:[...cur.sn], i:[...cur.si], raw, cancel:raw-(t-p), total:t, ls:cur.ls}; }
function fmtStep(st){ const a=[]; if(st.n.length) a.push(st.n.join(' '));
  if(st.i.length) a.push('('+st.i.join(' ')+')'); return a.join(' ')||'.'; }
const fmtCount=st=>st.cancel>0?`${st.raw}-${st.cancel}/${st.total}`:`${st.raw}/${st.total}`;

// ---------- generic step search with a state-dependent move set ----------
function search(start, o){
  const {movesOf, gate, heur, sides, nissDuring, block1Cap, limit}=o;
  let budget=o.budget;
  const out=[], seen=new Set();
  const emit=(n,g)=>{ const k=n.nm.join(' ')+'|'+n.im.join(' ');
    if(seen.has(k)) return; seen.add(k); out.push({node:n, gate:g}); };
  const g0=gate(start); if(g0){ emit(start,g0); return out; }
  const one=(node,s)=>{
    if(out.length>=limit) return;
    const g=gate(node); if(g){ emit(node,g); if(!g.cont) return; }
    const rem=budget-tot(node); if(rem<=0) return;
    if(heur){ const h=heur(node,s); if(h!==null&&h>rem+slack(node,s)) return; }
    for(const mv of movesOf(node,s)){ if(skip(node,s,mv)) continue;
      const nx=expand(node,s,mv); if(!nx||tot(nx)>budget) continue; one(nx,s); }
  };
  // iterative deepening, so that short results are never crowded out by the cap
  for(let lim=tot(start); lim<=o.budget && out.length<limit; lim++){
    budget=lim;
    for(const s of sides) one(start,s);
  }
  budget=o.budget;
  if(nissDuring) for(const s0 of sides){ const s1=s0==='n'?'i':'n';
    const blk=(node,k)=>{ if(out.length>=limit) return;
      const g=gate(node); if(g){ emit(node,g); return; }
      if(tot(node)>=budget) return;
      one(node,s1); if(k>=block1Cap) return;
      for(const mv of movesOf(node,s0)){ if(skip(node,s0,mv)) continue;
        const nx=expand(node,s0,mv); if(!nx||tot(nx)>budget) continue; blk(nx,k+1); } };
    for(const mv of movesOf(start,s0)){ if(skip(start,s0,mv)) continue;
      const nx=expand(start,s0,mv); if(!nx||tot(nx)>budget) continue; blk(nx,1); } }
  return out;
}
const ALL=()=>C.MOVES;

// keep only one of the variants that differ purely in the direction of the last move,
// preferring the clockwise one
function dedupTail(list){
  const groups=new Map(), out=[];
  const lastOf=d=>{ const a=d.step.ls==='i'?d.step.i:d.step.n; return a.length?a[a.length-1]:null; };
  list.forEach((d,idx)=>{
    const a=d.step.ls==='i'?d.step.i:d.step.n;
    if(!a.length){ groups.set('e'+idx,[d]); return; }
    const other=d.step.ls==='i'?d.step.n:d.step.i;
    const key=(d.step.ls||'n')+'|'+other.join(' ')+'|'+a.slice(0,-1).join(' ')+'|'+a[a.length-1][0]
      +'|'+d.type+'|'+d.fe+'|'+d.step.total;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(d);
  });
  for(const g of groups.values()){
    g.sort((x,y)=>{ const lx=lastOf(x), ly=lastOf(y);
      return (lx?C.MOVE_AMT[lx]:0)-(ly?C.MOVE_AMT[ly]:0); });
    out.push(g[0]);
  }
  out.sort((x,y)=>x.step.total-y.step.total||fmtStep(x.step).localeCompare(fmtStep(y.step)));
  return out;
}
// ---------- main ----------
function runDRfe(scr,o){ const it=runDRfeGen(scr,o); let r=it.next();
  while(!r.done) r=it.next(); return r.value; }
function* runDRfeGen(scr, o){
  const opt=Object.assign({ seoMax:2, rzpMax:4, dr:{['DR-1s']:10,['DR-2s']:8,['DR-3s']:6,DR:10},
    nissSEO:true, seoND:false, rzpNB:true, rzpND:false, drNB:true, drND:false,
    eoAltering:true, block1Cap:2,
    trgStd:D.TRIGGERS_STD.map(()=>true), trgFe:D.TRIGGERS_FE.map(()=>true),
    maxSEO:200, maxRZP:400, maxDR:80 }, o||{});
  const X0=C.applySeq(C.initState(), C.parseScramble(scr));
  const root=mk(X0,null,[],[],[],[],null);
  const cls=new Set();
  D.stdDRM().forEach((k,i)=>{ if(opt.trgStd[i]) cls.add(k); });
  D.FE_DRM.forEach((k,i)=>{ if(opt.trgFe[i]) cls.add(k); });
  const drBudget=Math.max(...Object.values(opt.dr));
  const results=[]; const units=[]; const seenUnit=new Set(); let unit=0;
  for(let d=0;d<3;d++) for(let e=0;e<3;e++){
    if(e===d) continue;
    for(const mov of ['n','i']) for(const chk of (opt.nissSEO?['n','i']:[mov])){
      const seoNodes=search(newStep(root), {
        movesOf:ALL, budget:opt.seoMax,
        gate:n=>{ const v=FE.sEO(side(n,chk),d,e); if(!v) return null;
                  if(mov===chk && !seoTailOK(n,chk,e)) return null;
                  return {mis:v<0}; },
        heur:null, sides:[mov], nissDuring:opt.seoND&&opt.seoMax>=2,
        block1Cap:opt.seoMax, limit:opt.maxSEO });
      for(const so of seoNodes){
        const uk=d+'_'+e+'_'+chk+'_'+so.node.nm.join(' ')+'|'+so.node.im.join(' ');
        if(seenUnit.has(uk)) continue; seenUnit.add(uk);
        units.push({d,e,chk,so});
      }
    }
  }
  const total=units.length*3; yield {done:0,total};
  {
    for(const u of units){
      const {d,e,chk,so}=u; const sn=so.node;
        const entry={kind:'sEO', d, e, mis:so.gate.mis, chk, step:stepInfo(root,sn), children:[]};
        for(let b=0;b<3;b++){
          if(!P.feTable(d,b)) continue;
          const movesOf=(n,s)=>D.rzpMoves(side(n,s), d, e, opt.eoAltering);
          const bm=D.drmFe(side(sn,chk),d,b), baseKey=bm.c+'c'+bm.e+'e';
          const rzpNodes=search(newStep(sn), {
            movesOf, budget:opt.rzpMax,
            gate:n=>{ const m=D.drmFe(side(n,chk),d,b);
              if(m.c===0&&m.e===0) return null;
              const key=m.c+'c'+m.e+'e';
              if(!cls.has(key)) return null;
              if(tot(n)>0 && key===baseKey) return null;      // the last move must change the DRM
              if(!rzpTailOK(n,chk,b)) return null;
              return {drm:m, cont:true}; },
            heur:null, sides:opt.rzpNB?['n','i']:[chk], nissDuring:opt.rzpND,
            block1Cap:opt.block1Cap, limit:opt.maxRZP });
          for(const rz of rzpNodes){
            const rn=rz.node;
            const rEntry={kind:'RZP', b, drm:rz.gate.drm, step:stepInfo(sn,rn), children:[]};
            const drNodes=search(newStep(rn), {
              movesOf, budget:drBudget,
              gate:n=>{ const c=P.classifyFor(side(n,chk),d,e,b);
                if(!c || c.type==='DR') return null;      // a plain DR belongs to EDH
                if(tot(n)>opt.dr[c.type]) return null;
                return c; },
              heur:(n,s)=>s===chk? P.feDist(side(n,chk),d,b) : P.feDistAny(side(n,s)),
              sides:opt.drNB?['n','i']:[chk], nissDuring:opt.drND,
              block1Cap:opt.block1Cap, limit:opt.maxDR });
            for(const dr of drNodes)
              rEntry.children.push({kind:'DR', ...dr.gate, step:stepInfo(rn,dr.node),
                e, b, da:d, chk, st:side(dr.node,chk),
                seoStep:entry.step, rzpStep:rEntry.step, drm:rEntry.drm, mis:entry.mis, nm:[...dr.node.nm], im:[...dr.node.im], fin:null});
            rEntry.children.sort((a,b2)=>a.step.total-b2.step.total
              || fmtStep(a.step).localeCompare(fmtStep(b2.step)));
            rEntry.children=dedupTail(rEntry.children);
            if(rEntry.children.length) entry.children.push(rEntry);
          }
          unit++; yield {done:Math.min(unit,total), total};
        }
      if(entry.children.length) results.push(entry);
    }
  }
  return results;
}

// ---------- slice fix : reach a genuine DR, then the usual optimal finish ----------
const HMOVES=[0,1,2].map(b=>{
  const qt={0:['U','D'],1:['R','L'],2:['F','B']}[b];
  const out=[]; for(const f of qt){ out.push(f, f+'2', f+"'"); }
  for(const f of ['U','R','F','D','L','B']) if(!qt.includes(f)) out.push(f+'2');
  return out;
});
const SPAIR=[["U","D'"],["U'","D"],["U2","D2"],["R","L'"],["R'","L"],["R2","L2"],
             ["F","B'"],["F'","B"],["F2","B2"]];
function fullDRaxis(s){
  for(let a=0;a<3;a++){
    if(C.badCorners(s,a)||C.badDrEdges(s,a)) continue;
    let ok=true; for(let x=0;x<3;x++){ if(x===a) continue; if(!C.eoSolved(s,x)) ok=false; }
    if(ok) return a;
  }
  return -1;
}
// enumerate sequences over the build-face domino group that use exactly one slice pair

// ---- pruning for the slice-fix setup ----
// A DR-1s becomes a genuine DR only when the four flipped edges are gathered into one
// slice layer, so the distance to that configuration is a lower bound on the setup.
const COMB_LIST=(()=>{const o=[];for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)
  for(let c=b+1;c<12;c++)for(let d=c+1;d<12;d++)o.push([a,b,c,d]);return o;})();
const COMB_ID=new Map(); COMB_LIST.forEach((c,i)=>COMB_ID.set(c.join(','),i));
const combOf=arr=>COMB_ID.get(arr.slice().sort((x,y)=>x-y).join(','));
const GATHER=[0,1,2].map(b=>{
  const H=HMOVES[b];
  const trans=H.map(m=>{ const st=C.applySeq(C.initState(),[m]); const t=new Int16Array(495);
    for(let i=0;i<495;i++){ const set=new Uint8Array(12); for(const p of COMB_LIST[i]) set[p]=1;
      const out=[]; for(let p=0;p<12;p++) if(set[st.ep[p]]) out.push(p);
      t[i]=combOf(out); }
    return t; });
  const tab=new Uint8Array(495).fill(255); const q=[];
  for(let a=0;a<3;a++){ const i=combOf(C.SLICE[a]); tab[i]=0; q.push(i); }
  for(let h=0;h<q.length;h++){ const cur=q[h];
    for(const t of trans){ const n=t[cur]; if(tab[n]===255){ tab[n]=tab[cur]+1; q.push(n); } } }
  return tab;
});
function fePieces(s, d, b){
  const out=[];
  for(let p=0;p<12;p++){
    const q=s.ep[p], j=FE.DIDX[d][q];
    if(j<0) continue;
    const idx=(j===FE.EREF[q]) ? (s.eo[0][p]?1-FE.EREF[p]:FE.EREF[p])
                               : (s.eo[0][p]?FE.EREF[p]:1-FE.EREF[p]);
    if(FE.EAXIS[p][idx]!==b) out.push(q);
  }
  return out;
}
function gatherDist(s, pieces, b){
  const pos=[]; for(let p=0;p<12;p++) if(pieces.includes(s.ep[p])) pos.push(p);
  if(pos.length!==4) return 0;
  const v=GATHER[b][combOf(pos)];
  return v===255?99:v;
}

// one-slice units.  A slice pair merged with a half turn on the same face is still a
// single slice and still costs two moves, so all four quarter-turn combinations are used.
const SUNIT=(()=>{
  const out=[];
  for(const [a,b] of [['U','D'],['R','L'],['F','B']]){
    for(const x of [a,a+"'"]) for(const y of [b,b+"'"]) out.push([x,y]);
    out.push([a+'2',b+'2']);
  }
  return out;
})();
// setup in the build-face domino group, then exactly one slice unit, ending there:
// any move after the slice would be a DR-preserving move and belongs to the finish
// The slice is always the last move of a step (the four flipped edges are gathered
// first, then sliced), and it can only work when they already sit in one slice layer.
// So: expand H-moves only, and try slices exclusively at gathered nodes.
function gatheredSlice(s, pieces){
  const pos=[]; for(let p=0;p<12;p++) if(pieces.includes(s.ep[p])) pos.push(p);
  if(pos.length!==4) return -1;
  for(let k=0;k<3;k++){ let ok=true; for(const p of pos) if(!C.IN_SLICE[k][p]) ok=false; if(ok) return k; }
  return -1;
}
function oneSliceStep(state, b, maxCost, onHit, pieces, cut){
  const H=HMOVES[b];
  const OPPF={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'};
  // with a cut (the exhaustive scans) a state met again at no lower cost is not walked
  // again: the setups commute in many ways, and the walk only depends on the state
  const memo = cut ? new Map() : null;
  const rec=(s, seq, cost, lastFace)=>{
    if(cut && cut(s, cost)) return;
    if(memo){
      const k=s.cp.join('')+s.co.join('')+s.ep.join(',')+s.eo[0].join('')+s.eo[1].join('');
      const o=memo.get(k); if(o!==undefined && o<=cost) return; memo.set(k, cost);
    }
    if(cost+2<=maxCost){
      const k = pieces? gatheredSlice(s,pieces) : -2;
      if(k!==-1){
        const from = k>=0? 5*k : 0, to = k>=0? 5*k+5 : SUNIT.length;
        for(let u=from;u<to;u++){ const p=SUNIT[u];
          if(p[0][0]===lastFace) continue;
          onHit(C.applySeq(s,p), seq.concat([p[0],p[1]]), cost+2);
        }
      }
    }
    if(cost>=maxCost-2) return;
    if(pieces){ const g=gatherDist(s,pieces,b); if(g>maxCost-cost-2) return; }
    for(const m of H){ if(m[0]===lastFace) continue;
      // opposite faces commute: one order is enough
      if(cut && OPPF[lastFace]===m[0] && m[0]<lastFace) continue;
      rec(C.applyMove(s,m), seq.concat([m]), cost+1, m[0]); }
  };
  rec(state, [], 0, '');
}
// Every slice fix in the framework (build-face domino setup, then a slice, once per
// slice the state is away), up to maxCost moves in all, with nothing kept back: each
// stage is walked in full and the next stage starts from every distinct state, once at
// its cheapest cost.  cut(state, cost) may stop a branch (a lower bound past the target).
function feScanAll(state, e, b0, type, da0, maxCost, onDR, cut){
  const seen=new Map();
  const keyOf=s=>s.cp.join('')+s.co.join('')+s.ep.join(',')+s.eo[0].join('')+s.eo[1].join('');
  // every slice still to come costs two moves: a state that is DR-ks under every reading
  // keeps 2(k-1) moves back from this stage for the slices after it
  const minRank=st=>{ let r=3; for(let e2=0;e2<3;e2++){ const c=classifyAny(st,e2); if(c && RANK[c.type]<r) r=RANK[c.type]; } return r; };
  const stage=(st, pre, cost, b, da, rank)=>{
    const pcs = rank===1? fePieces(st, da, b) : null;
    const later = rank>1? 2*(minRank(st)-1) : 0;
    oneSliceStep(st, b, maxCost-cost-Math.max(0, later), (st2, seq, c2)=>{
      const tot=cost+c2, a=fullDRaxis(st2);
      if(a>=0){ onDR(pre.concat(seq), a, tot, S.toDomino(st2,a)); return; }
      if(rank===1) return;
      const cl=classifyAny(st2,e);
      if(!cl || RANK[cl.type]>=rank) return;
      const k=keyOf(st2)+'|'+RANK[cl.type];
      const o=seen.get(k); if(o!==undefined && o<=tot) return;
      seen.set(k, tot);
      stage(st2, pre.concat(seq), tot, cl.b, cl.d, RANK[cl.type]);
    }, pcs && pcs.length===4? pcs : null, cut? (s, c)=>cut(s, cost+c) : null);
  };
  stage(state, [], 0, b0, da0, RANK[type]);
}
const RANK={DR:0,'DR-1s':1,'DR-2s':2,'DR-3s':3};
function classifyAny(s,e){                       // best available reading
  let best=null;
  for(let d=0;d<3;d++){ if(d===e) continue;
    for(let b=0;b<3;b++){ const c=P.classifyFor(s,d,e,b);
      if(c && (!best||RANK[c.type]<RANK[best.type])) best={...c,d,b}; } }
  return best;
}
// reduce a DR-fe state to a genuine DR, one slice at a time
// Explore every (H-moves + one slice) continuation up to the depth cap.  Each state that
// reaches a genuine DR is scored by (moves so far) + (lower bound on the optimal finish),
// and the best-scoring candidates are kept - the shortest slice fix is not privileged.
// Walk every (H-moves + one slice) continuation up to the depth cap and hand each
// genuine DR to the callback.  Nothing is discarded here - the caller prunes.
function feScan(state, e, b0, type, da0, stageMax, totalMax, onDR){
  let level=[{st:state, seq:[], cost:0, b:b0, da:da0, rank:RANK[type]}];
  let any=false;
  for(let stage=0; stage<3; stage++){
    const next=[]; const seen=new Set();
    for(const n of level){
      const budget=Math.min(stageMax, totalMax-n.cost);
      if(budget<2) continue;
      const pcs = n.rank===1? fePieces(n.st, n.da, n.b) : null;
      oneSliceStep(n.st, n.b, budget, (st2, seq, cost)=>{
        const a=fullDRaxis(st2);
        if(a>=0){ any=true; onDR(n.seq.concat(seq), a, n.cost+cost, S.toDomino(st2,a)); return; }
        if(any || n.rank===1) return;            // a DR-1s needs no intermediate stage
        if(next.length>3000) return;
        const cl=classifyAny(st2,e);
        if(cl && RANK[cl.type]<n.rank){
          const k=cl.type+'|'+(n.cost+cost)+'|'+seq.join(' ');
          if(!seen.has(k)){ seen.add(k);
            next.push({st:st2, seq:n.seq.concat(seq), cost:n.cost+cost, b:cl.b, da:cl.d, rank:RANK[cl.type]}); }
        }
      }, pcs && pcs.length===4? pcs : null);
    }
    if(any) return;
    next.sort((x,y)=>x.cost-y.cost||x.rank-y.rank);
    level=next.slice(0,8);
    if(!level.length) return;
  }
}
const reduceSeq=a=>{const o=[];for(const m of a){const n=o.length;
  if(n&&o[n-1][0]===m[0]){const t=(C.MOVE_AMT[o[n-1]]+C.MOVE_AMT[m])%4;o.pop();if(t)o.push(C.mkMove(m[0],t));}
  else o.push(m);} return o;};
function computeFeFinish(d, stageMax=7, slack=2, all=false){
  if(d.fin!==null) return d.fin;
  const onI = d.chk==='i';
  const A = onI? d.im : d.nm, B = onI? d.nm : d.im;
  const lin=x=>reduceSeq(onI? B.concat(C.invertSeq(x)) : x.concat(C.invertSeq(B))).length;
  // pass 1 - collect every genuine DR with its cheap lower bound
  const cand=[]; let minLen=99;
  // Thousands of different fixes reach the very same DR state; the optimal finish only
  // depends on that state, so keep one representative per (state, moves-to-DR).
  const seenDR=new Map();
  feScan(d.st, d.e, d.b, d.type, d.da||0, stageMax, stageMax*3, (seq, axis, len, dom)=>{
    if(len<minLen) minLen=len;
    if(len>minLen+slack || cand.length>4000) return;
    const a1=reduceSeq(A.concat(seq));
    const drLen=a1.length+B.length;
    const key=axis+'|'+dom.cp.join(',')+'|'+dom.ep.join(',');
    const old=seenDR.get(key);
    if(old!==undefined && old<=drLen) return;          // an equal or shorter route exists
    let lb=0; try{ lb=S.finishCoords(dom).lb; }catch(err){ lb=0; }
    seenDR.set(key, drLen);
    cand.push({seq, axis, dom, lb, a1, drLen});
  });
  // pass 2 - solve in order of (moves to DR) + (finish bound), stopping when it cannot improve.
  // The bound is loose (typically five or six under the true finish), so also cap how many
  // candidates are actually solved: they are sorted best-first, and the tail almost never
  // improves on what the head already found.
  const use=cand.filter(x=>x.seq.length<=minLen+slack)
                .sort((x,y)=>(x.drLen+x.lb)-(y.drLen+y.lb));
  let best=null, alts=[], solved=0;
  const CAP=all?120:60;
  for(const x of use){
    if(best && x.drLen+x.lb-2>best.total) break;
    if(best && solved>=CAP) break;
    // only a finish short enough to beat the current best is of any use
    const cap = best? Math.min(20, best.total-x.drLen+2) : 20;
    if(cap<x.lb) continue;
    solved++;
    const r=S.solveFinish(x.dom, all?8:1, cap);
    if(r.len<0) continue;
    for(const sol of r.sols){
      const fin=S.fromDomino(sol, x.axis);
      const total=lin(reduceSeq(x.a1.concat(fin)));
      const sub=S.htrSubset(x.dom.cp);
      const item={fix:x.seq, drLen:x.drLen, fin, finLen:r.len, total, axis:x.axis,
                  subset:sub.name, htrE:S.htrBadEdges(x.dom.ep)};
      if(!best || total<best.total){ best={ok:true, ...item, onI}; alts=[item]; }
      else if(all && total===best.total && alts.length<12) alts.push(item);
      if(!all) break;
    }
  }
  d.fin = best? {...best, alts} : {ok:false};
  return d.fin;
}
function collectFe(res){ const o=[];
  for(const s of res) for(const r of s.children) for(const d of r.children) o.push(d);
  return o; }

return {runDRfe,runDRfeGen,newStep,stepInfo,fmtStep,fmtCount,feScan,feScanAll,computeFeFinish,collectFe};
})();

const W = (()=>{
// wrong-axis EO / RZP / DR

// axis on which the d-coloured sticker of the edge at p currently lies
function stickerAxis(s, p, d){
  const q=s.ep[p], j=FE.DIDX[d][q];
  if(j<0) return -1;                                  // not a d-colour edge
  const idx=(j===FE.EREF[q]) ? (s.eo[0][p]?1-FE.EREF[p]:FE.EREF[p])
                             : (s.eo[0][p]?FE.EREF[p]:1-FE.EREF[p]);
  return FE.EAXIS[p][idx];
}
// "bad" (flipped) in torchlight's sense, judged with layer axis a:
//   in the a-slice  -> the d sticker must lie on a d face
//   otherwise       -> the d sticker must lie on an a face
function isFlipped(s, p, d, a){
  const ax=stickerAxis(s,p,d);
  if(ax<0) return false;
  return C.IN_SLICE[a][p] ? ax!==d : ax!==a;
}
function flippedCount(s, d, a){
  let n=0; for(let p=0;p<12;p++) if(isFlipped(s,p,d,a)) n++;
  return n;
}
// wrong-axis EO on colour axis d:  d-slice edges oriented on d, and exactly 4 flipped
function isWAEO(s, d){
  for(let p=0;p<12;p++) if(C.IN_SLICE[d][s.ep[p]] && s.eo[d][p]) return false;
  const o=[0,1,2].filter(a=>a!==d);
  return flippedCount(s,d,o[0])===4 && flippedCount(s,d,o[1])===4;
}
// moves that preserve wrong-axis EO: quarter turns off the d axis, half turns on it
function waMoves(d){
  const out=[];
  for(const f of ['U','D','R','L','F','B']){
    if(C.FACE_AXIS[f]===d) out.push(f+'2');
    else { out.push(f); out.push(f+'2'); out.push(f+"'"); }
  }
  return out;
}
// RZP: reduce the d-colour corner stickers onto the b faces.
//  Xc = corners whose d sticker is on b   |   Ye = 2 x (non-d-slice edges sitting in the f slice)
//  fs = how many of those edges are flipped
// The face pair we look at also fixes the slice layer:  U/D face -> E slice,
// R/L face -> M slice.  Bad edges are the ones in that slice that do not belong there.
// Xc counts the BAD corners: those whose d-coloured sticker is not on a b face.
// Ye counts the misplaced edges as usual, and fs is how many of those are flipped.
function waRZP(s, d, b){
  let good=0;
  for(let p=0;p<8;p++){ const j=(C.IDX[d][s.cp[p]]+s.co[p])%3; if(C.SLOT_AXES[p][j]===b) good++; }
  let e=0, fs=0;
  for(const p of C.SLICE[b]) if(!C.IN_SLICE[d][s.ep[p]]){ e++; if(isFlipped(s,p,d,b)) fs++; }
  return {c:8-good, e:2*e, fs};
}
const WA_TRIGGERS = [
  {seq:'Rw',    label:'Rw',      drm:'4c4e', fs:0},
  {seq:'R U L', label:'R U L',   drm:'3c2e', fs:1},
  {seq:'R U R', label:'R U R',   drm:'7c8e', fs:1},
];
function isDR(s, d){
  if(C.badCorners(s,d)||C.badDrEdges(s,d)) return false;
  for(let x=0;x<3;x++){ if(x===d) continue; if(!C.eoSolved(s,x)) return false; }
  return true;
}
function anyDR(s){ for(let d=0;d<3;d++) if(isDR(s,d)) return d; return -1; }

return {isFlipped,flippedCount,isWAEO,waMoves,waRZP,WA_TRIGGERS,isDR,anyDR};
})();

const WR = (()=>{

// distance to the DR-like configuration (d-colour corner stickers on b, d-slice edges
// inside the b slice) using only the wrong-axis EO preserving moves
// Lower bound on the moves needed to reach a position where an enabled trigger fires.
// The goal set is every (corner-orientation, slice-placement) coordinate whose DRM matches
// one of the enabled triggers, so the bound stays admissible for a setup+trigger finish.
const CL=(()=>{const o=[];for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)
  for(let c=b+1;c<12;c++)for(let d=c+1;d<12;d++)o.push([a,b,c,d]);return o;})();
const WTAB={};
// One table per (colour axis, face, trigger).  Each is a single-goal BFS over the
// (corner-orientation, slice-placement) coordinate, seeded with the exact DRM+fs that the
// trigger fires on, and the bound adds that trigger's own length.  Taking the minimum over
// the enabled triggers keeps the bound admissible while staying far tighter than one
// multi-goal table over every DRM at once.
const badOf=d=>{ const t=new Uint8Array(2187);
  for(let i=0;i<2187;i++){ const v=new Int8Array(8); let x=i,sum=0;
    for(let p=0;p<7;p++){ v[p]=x%3; x=(x-v[p])/3; sum+=v[p]; }
    v[7]=(3-sum%3)%3; t[i]=v; }
  return t; };
function coBad(d,b){                       // bad corner count for each CO coordinate
  const t=new Uint8Array(2187);
  for(let i=0;i<2187;i++){
    const v=new Int8Array(8); let x=i,sum=0;
    for(let p=0;p<7;p++){ v[p]=x%3; x=(x-v[p])/3; sum+=v[p]; }
    v[7]=(3-sum%3)%3;
    let good=0; for(let p=0;p<8;p++) if(C.SLOT_AXES[p][(v[p]+C.IDX[d][p])%3]===b) good++;
    t[i]=8-good;
  }
  return t;
}
function edgeBad(d,b){                     // Ye for each slice-placement coordinate
  const t=new Uint8Array(495);
  for(let i=0;i<495;i++){ let ov=0; for(const p of CL[i]) if(C.IN_SLICE[b][p]) ov++;
    t[i]=2*(4-ov); }
  return t;
}
function waTable(d, b, drm){
  const kk=d+'_'+b+'_'+drm;
  if(kk in WTAB) return WTAB[kk];
  const cB=coBad(d,b), eB=edgeBad(d,b);
  const N=2187*495, tab=new Uint8Array(N).fill(255);
  const q=new Int32Array(N); let h=0,t=0;
  for(let i=0;i<2187;i++){ const c=cB[i];
    for(let j=0;j<495;j++) if(c+'c'+eB[j]+'e'===drm){ const x=i*495+j; tab[x]=0; q[t++]=x; } }
  if(!t){ WTAB[kk]=null; return null; }
  const mv=W.waMoves(d), co=S.coMoveTable(d), cb=S.cbMoveTable();
  const cot=mv.map(m=>co[m]), cbt=mv.map(m=>cb[m]);
  while(h<t){ const x=q[h++], c=(x/495)|0, e=x%495, nd=tab[x]+1;
    for(let i=0;i<cot.length;i++){ const ns=cot[i][c]*495+cbt[i][e];
      if(tab[ns]===255){ tab[ns]=nd; q[t++]=ns; } } }
  WTAB[kk]=tab; return tab;
}
// Exact distance to a real DR (0c0e) using the wrong-axis EO preserving moves.  Every
// solution ends at a DR, so this is always a valid lower bound and it is far tighter than
// the trigger-DRM tables once the search gets deep.
const DTAB={};
// The DR that a wrong-axis solve reaches always sits on the colour axis d itself, so the
// goal is simply "CO solved and the d-slice edges home" in d's own coordinates.  A single
// goal makes this far tighter than the trigger-DRM tables.
function waDRTable(d){
  const k=''+d; if(k in DTAB) return DTAB[k];
  const N=2187*495, tab=new Uint8Array(N).fill(255);
  const q=new Int32Array(N); let h=0,t=0;
  const goal=S.coCoord(C.initState(),d)*495+S.combCoord(C.initState(),d);
  tab[goal]=0; q[t++]=goal;
  const mv=W.waMoves(d), co=S.coMoveTable(d), cb=S.cbMoveTable();
  const cot=mv.map(m=>co[m]), cbt=mv.map(m=>cb[m]);
  while(h<t){ const x=q[h++], c=(x/495)|0, e=x%495, nd=tab[x]+1;
    for(let i=0;i<cot.length;i++){ const ns=cot[i][c]*495+cbt[i][e];
      if(tab[ns]===255){ tab[ns]=nd; q[t++]=ns; } } }
  DTAB[k]=tab; return tab;
}
// bound = min over enabled triggers of (distance to that trigger's DRM) + (its length)
function waBound(vars, d, b){
  const seen=new Map();
  for(const v of vars){ const cur=seen.get(v.drm);
    if(cur===undefined || v.moves.length<cur) seen.set(v.drm, v.moves.length); }
  const parts=[];
  for(const [drm,len] of seen){ const tb=waTable(d,b,drm); if(tb) parts.push({tb,len}); }
  if(!parts.length) return null;
  // collapse the per-trigger tables into one, so a lookup is a single array read
  const N=2187*495, merged=new Uint8Array(N).fill(99);
  for(const p of parts){ const tb=p.tb, add=p.len;
    for(let i=0;i<N;i++){ const x=tb[i]; if(x===255) continue;
      const v=x+add; if(v<merged[i]) merged[i]=v; } }
  const dt=waDRTable(d);
  if(dt) for(let i=0;i<N;i++){ const x=dt[i];
    if(x!==255 && x>merged[i]) merged[i]=x; }
  return s=>merged[S.coCoord(s,d)*495+S.combCoord(s,d)];
}

// ---- node plumbing (single sided: wrong-axis EO is not NISS preserved) ----
function pushMove(arr, mv){
  const n=arr.length;
  if(n && arr[n-1][0]===mv[0]){ const t=(C.MOVE_AMT[arr[n-1]]+C.MOVE_AMT[mv])%4;
    if(t===0) return null; return arr.slice(0,n-1).concat([C.mkMove(mv[0],t)]); }
  return arr.concat([mv]);
}
const FOPP={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'}, FORD={U:0,D:1,R:0,L:1,F:0,B:1};
function skip(seq, stepLen, mv){
  if(!seq.length) return false;
  const lf=seq[seq.length-1][0], f=mv[0];
  if(f===lf) return stepLen>0;                       // merging only at a step boundary
  if(FOPP[lf]===f && FORD[f]<FORD[lf]) return true;
  return false;
}
const mk=(st,seq,step)=>({st,seq,step});
// The trailing block of moves on `axis` must be clockwise quarter turns.  Anything else
// either belongs to the next step's move set (so it can be deferred at no cost) or is
// recovered by the half turn that opens the next step.
function tailOK(seq, from, axis){
  if(seq.length<=from) return true;
  let i=seq.length-1;
  if(C.FACE_AXIS[seq[i][0]]!==axis) return false;
  while(i>=0 && C.FACE_AXIS[seq[i][0]]===axis){
    if(C.MOVE_AMT[seq[i]]!==1) return false;
    i--;
  }
  return true;
}
function fmtSeq(a){ return a.length? a.join(' ') : '.'; }
function cnt(step, raw, total){ const can=raw-step;
  return can>0? `${raw}-${can}/${total}` : `${raw}/${total}`; }

// ---- trigger variants: all symmetric images that fit (colour axis d, face b) ----
const VC={};
const VEC={U:[0,1,0],D:[0,-1,0],R:[1,0,0],L:[-1,0,0],F:[0,0,1],B:[0,0,-1]};
const FACEOF=v=>Object.keys(VEC).find(k=>VEC[k].every((x,i)=>x===v[i]));
const SYMS=(()=>{ const out=[], perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  for(const p of perms) for(let m=0;m<8;m++){
    const s=[(m&1)?-1:1,(m&2)?-1:1,(m&4)?-1:1];
    const sgn=(p[0]===0?(p[1]===1?1:-1):p[0]===1?(p[1]===2?1:-1):(p[1]===0?1:-1));
    const map={};
    for(const f of Object.keys(VEC)){ const v=VEC[f], r=[0,0,0];
      for(let i=0;i<3;i++) r[p[i]]=s[i]*v[i]; map[f]=FACEOF(r); }
    out.push({map, mirror:sgn*s[0]*s[1]*s[2]<0});
  } return out; })();
function waVariants(d, b, enabled){
  const key=d+'_'+b+'_'+enabled.join('');
  if(VC[key]) return VC[key];
  const seen=new Set(), out=[];
  W.WA_TRIGGERS.forEach((t,i)=>{
    if(!enabled[i]) return;
    const base=X.expandSeq(t.seq);                    // Rw -> L, etc.
    for(const sy of SYMS){
      // the reference solve has colour axis FB and face pair UD
      if(C.FACE_AXIS[sy.map['F']]!==d) continue;
      if(C.FACE_AXIS[sy.map['U']]!==b) continue;
      const mv=base.map(m=>{ let a=C.MOVE_AMT[m]; if(sy.mirror&&a!==2) a=4-a;
        return C.mkMove(sy.map[m[0]],a); });
      const k=mv.join(' ');
      if(seen.has(k)) continue; seen.add(k);
      out.push({moves:mv, gi:i, drm:t.drm, fs:t.fs, label:t.label});
    }
  });
  out.sort((x,y)=>x.moves.length-y.moves.length);
  VC[key]=out; return out;
}

// ---- main ----
function runWA(scr, o){ const it=runWAGen(scr,o); let r=it.next();
  while(!r.done) r=it.next(); return r.value; }
function* runWAGen(scrStr, opt0){
  const opt=Object.assign({eoMax:2, rzpMax:3, drMax:11,
    triggers:W.WA_TRIGGERS.map(()=>true), maxEO:200, maxRZP:400, maxDR:200}, opt0||{});
  const X0=C.applySeq(C.initState(), C.parseScramble(scrStr));
  // --- step 1: wrong-axis EO (any of the 18 moves) ---
  const eoNodes=[]; const seenEO=new Set();
  const addEO=(d, st, seq)=>{
    const k=d+'|'+seq.join(' ');
    if(seenEO.has(k)) return;
    seenEO.add(k); eoNodes.push({d, st, seq:[...seq]});
  };
  const eoRec=(st, seq)=>{
    for(let d=0;d<3;d++) if(W.isWAEO(st,d) && tailOK(seq,0,d)){
      addEO(d, st, seq);
      // the counter-clockwise twin of the ending is the same length and is also a
      // wrong-axis EO, but it reaches different RZP classes, so keep it too
      const n=seq.length;
      if(n){ const lm=seq[n-1];
        if(C.FACE_AXIS[lm[0]]===d && C.MOVE_AMT[lm]===1){
          const tw=seq.slice(0,n-1).concat([C.mkMove(lm[0],3)]);
          const st2=C.applyMove(st, C.mkMove(lm[0],2));
          if(W.isWAEO(st2,d)) addEO(d, st2, tw);
        } }
    }
    if(seq.length>=opt.eoMax) return;
    for(const mv of C.MOVES){ if(skip(seq,seq.length,mv)) continue;
      const ns=pushMove(seq,mv); if(!ns||ns.length>opt.eoMax) continue;
      eoRec(C.applyMove(st,mv), ns); }
  };
  eoRec(X0, []);
  const units=[]; for(const e of eoNodes) for(let b=0;b<3;b++) if(b!==e.d) units.push({e,b});
  yield {done:0,total:units.length||1};
  const results=[]; let u=0;
  for(const {e,b} of units){
    const d=e.d, mvSet=W.waMoves(d);
    const vars=waVariants(d,b,opt.triggers);
    if(!vars.length){ u++; yield {done:u,total:units.length}; continue; }
    const want=new Set(vars.map(v=>v.drm+'|'+v.fs));
    const base=W.waRZP(e.st,d,b), baseKey=base.c+'c'+base.e+'e';
    const bound=waBound(vars,d,b);
    if(!bound){ u++; yield {done:u,total:units.length}; continue; }

    const entry={kind:'WAEO', d, b, seq:e.seq, children:[]};
    // --- step 2: wrong-axis RZP ---
    // `step` counts the moves turned inside this step.  The first move of a step may
    // merge into the previous step's last move (B + B2 = B'); that is the same position
    // reached one move earlier, so it costs neither a move nor a step of depth.
    const rzpRec=(st, seq, step, merged)=>{
      const r=W.waRZP(st,d,b);
      const key=r.c+'c'+r.e+'e';
      const f=3-d-b;
      // Only a quarter turn off the build face can change the RZP class, so that is what
      // must end the step.  Both directions have to stay: X and X' land on the same class
      // but at different distances from a DR, so normalising to clockwise loses solutions.
      const last=seq.length? seq[seq.length-1] : null;
      const endsOK = step===0 ||
        (last && C.FACE_AXIS[last[0]]===f && C.MOVE_AMT[last]!==2);
      if(!(r.c===0&&r.e===0) && want.has(key+'|'+r.fs) && (step===0 || key!==baseKey) && endsOK){
        const rEntry={kind:'RZP', drm:r, seq:[...seq], step, children:[]};
        const ok=vars.filter(v=>v.drm===key && v.fs===r.fs);
        if(ok.length){
          let drCap=0;
          const drRec=(s2, sq, sp, dmerged)=>{
            for(const v of ok){
              let x=s2, q=sq;
              for(const m of v.moves){ const nq=pushMove(q,m); if(!nq){ q=null; break; }
                q=nq; x=C.applyMove(x,m); }
              if(!q || q.length>opt.drMax) continue;
              const lm=q[q.length-1];
              if(C.MOVE_AMT[lm]!==1) continue;
              if(W.anyDR(x)<0) continue;
              rEntry.children.push({kind:'DR', seq:[...q], raw:sp+v.moves.length,
                trigger:v.gi, label:v.label, axis:W.anyDR(x), st:x});
            }
            if(sp>=drCap || sq.length>=opt.drMax || rEntry.children.length>=opt.maxDR) return;
            if(sq.length + bound(s2) > opt.drMax) return;
            for(const mv of mvSet){ if(skip(sq,sp,mv)) continue;
              const nq=pushMove(sq,mv); if(!nq||nq.length>opt.drMax) continue;
              drRec(C.applyMove(s2,mv), nq, sp+1, dmerged); }
          };
          for(let lim=0; lim+seq.length<=opt.drMax; lim++){
            drCap=lim;
            drRec(st, seq, 0, false);
            if(rEntry.children.length) break;
          }
        }
        if(rEntry.children.length){
          const seen=new Set(); rEntry.children=rEntry.children.filter(c=>{
            const kk=c.seq.join(' '); if(seen.has(kk)) return false; seen.add(kk); return true; });
          rEntry.children.sort((a,c)=>a.seq.length-c.seq.length);
          entry.children.push(rEntry);
        }
      }
      if(seq.length>=e.seq.length+opt.rzpMax || entry.children.length>=opt.maxRZP) return;
      if(seq.length + bound(st) > opt.drMax) return;
      for(const mv of mvSet){ if(skip(seq,step,mv)) continue;
        const ns=pushMove(seq,mv); if(!ns||ns.length>e.seq.length+opt.rzpMax) continue;
        rzpRec(C.applyMove(st,mv), ns, step+1, merged); }
    };
    rzpRec(e.st, e.seq, 0, false);
    if(entry.children.length) results.push(entry);
    u++; yield {done:u,total:units.length};
  }
  results.sort((a,b2)=>a.seq.length-b2.seq.length);
  return results;
}
function collectWA(res){ const o=[];
  for(const e of res) for(const r of e.children) for(const d of r.children) o.push({e,r,d});
  return o; }
function waFinish(item){
  if(item.d.fin) return item.d.fin;
  const r=S.solveFinish(S.toDomino(item.d.st, item.d.axis), 8);
  if(r.len<0){ item.d.fin={ok:false}; return item.d.fin; }
  let best=null;
  for(const sol of r.sols){ const fin=S.fromDomino(sol, item.d.axis);
    const all=[]; for(const m of item.d.seq.concat(fin)){ const n=all.length;
      if(n&&all[n-1][0]===m[0]){ const t=(C.MOVE_AMT[all[n-1]]+C.MOVE_AMT[m])%4; all.pop(); if(t) all.push(C.mkMove(m[0],t)); }
      else all.push(m); }
    if(!best||all.length<best.total) best={ok:true, fin, finLen:r.len, total:all.length};
  }
  item.d.fin=best; return best;
}

return {runWA,runWAGen,collectWA,waFinish,fmtSeq,cnt,waVariants};
})();

const E = (()=>{

// ---------- trigger library ----------
const TRIGGERS = [
  ['R'],
  ['R L'],
  ['R U R'],
  ["R U' R"],
  ['R U2 R','L F2 L'],
  ['R U L'],
  ["R U' L"],
  ['R U2 L','L F2 R'],
  ['R U2 F2 R','R D2 B2 L','L B2 U2 R','L F2 D2 L'],
  ['R U2 D L'],
  ['R L U R L',"R L U' R L"],
  ["R U F2 D' L"],
  ["R U L' U' R"],
  ["R U' R' U' R"],
  ["R F2 U' R"],
  ["F D B2 D' F"],
];
function triggerInfo(){
  return TRIGGERS.map(g=>{
    const st=C.applySeq(C.initState(), g[0].split(' '));
    const d=C.drm(st,0);
    return {seqs:g, label:g.join(', '), drm:d, key:d.c+'c'+d.e+'e'};
  });
}
// ---- 48 cube symmetries as face relabelings ----
const VEC={U:[0,1,0],D:[0,-1,0],R:[1,0,0],L:[-1,0,0],F:[0,0,1],B:[0,0,-1]};
const FACEOF=v=>Object.keys(VEC).find(k=>VEC[k][0]===v[0]&&VEC[k][1]===v[1]&&VEC[k][2]===v[2]);
const SYMS=(()=>{
  const out=[], perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  const sgn=p=>((p[0]===0?(p[1]===1?1:-1):p[0]===1?(p[1]===2?1:-1):(p[1]===0?1:-1)));
  for(const p of perms) for(let m=0;m<8;m++){
    const s=[(m&1)?-1:1,(m&2)?-1:1,(m&4)?-1:1];
    const det=sgn(p)*s[0]*s[1]*s[2];
    const map={};
    for(const f of Object.keys(VEC)){ const v=VEC[f], r=[0,0,0];
      for(let i=0;i<3;i++) r[p[i]]=s[i]*v[i];
      map[f]=FACEOF(r); }
    out.push({map, mirror:det<0});
  }
  return out;
})();
const axImg=(map,ax)=>C.FACE_AXIS[map[['U','R','F'][ax]]];
// canonical EO axis of a trigger written for DR = UD: the axis (RL or FB) with no quarter turn
function eAxisOf(mv){
  let qtRL=false, qtFB=false;
  for(const m of mv){ if(C.MOVE_AMT[m]===2) continue;
    if(C.FACE_AXIS[m[0]]===1) qtRL=true; if(C.FACE_AXIS[m[0]]===2) qtFB=true; }
  return qtRL? 2 : 1;   // if R/L quarter turns are used, EO must be on FB
}
// all trigger variants valid for (eoAxis, drAxis); last move canonicalised to clockwise
const VCACHE={};
function variantsFor(eoAxis, drAxis){
  const key=eoAxis+'_'+drAxis; if(VCACHE[key]) return VCACHE[key];
  const f=3-eoAxis-drAxis, seen=new Set(), out=[];
  TRIGGERS.forEach((grp,gi)=>{ for(const seq of grp){
    const mv=seq.split(' '), e0=eAxisOf(mv);
    for(const sy of SYMS){
      if(axImg(sy.map,0)!==drAxis) continue;
      if(axImg(sy.map,e0)!==eoAxis) continue;
      const t=mv.map(m=>{ let a=C.MOVE_AMT[m]; if(sy.mirror&&a!==2) a=4-a; return C.mkMove(sy.map[m[0]],a); });
      const last=t[t.length-1];
      if(C.FACE_AXIS[last[0]]!==f || C.MOVE_AMT[last]===2) continue;
      if(C.FACE_AXIS[t[0][0]]!==f || C.MOVE_AMT[t[0]]===2) continue;
      // canonicalise the whole trailing run on axis f to clockwise
      let bad=false;
      for(let i=t.length-1; i>=0 && C.FACE_AXIS[t[i][0]]===f; i--){
        if(C.MOVE_AMT[t[i]]===2){ bad=true; break; }
        t[i]=C.mkMove(t[i][0],1);
      }
      if(bad) continue;
      // canonical order for adjacent commuting faces (U before D, R before L, F before B)
      for(let i=0;i<t.length-1;i++)
        if(C.FACE_AXIS[t[i][0]]===C.FACE_AXIS[t[i+1][0]] && FORD[t[i+1][0]]<FORD[t[i][0]]){
          const tmp=t[i]; t[i]=t[i+1]; t[i+1]=tmp; }
      const k=t.join(' ');
      if(seen.has(k)) continue; seen.add(k);
      out.push({moves:t, gi, key:k});
    }
  }});
  out.sort((a,b)=>a.moves.length-b.moves.length);
  VCACHE[key]=out; return out;
}

// ---------- move-list helpers ----------
function pushMove(arr, mv){
  const n=arr.length;
  if(n && arr[n-1][0]===mv[0]){
    const t=(C.MOVE_AMT[arr[n-1]]+C.MOVE_AMT[mv])%4;
    if(t===0) return null;
    return arr.slice(0,n-1).concat([C.mkMove(mv[0],t)]);
  }
  return arr.concat([mv]);
}
function reduceSeq(arr){ let o=[]; for(const m of arr){ const r=pushMove(o,m); o = r===null? o.slice(0,-1) : r; } return o; }
const totalOf = n=>n.nm.length+n.im.length;
function mkNode(X,Y,nm,im,sn,si,ls){ return {X,Y,nm,im,sn,si,ls}; }
function newStep(node){ return mkNode(node.X,node.Y,node.nm,node.im,[],[],null); }
// only the side currently being extended is materialised; the opposite side is
// inverted lazily (needed at a NISS switch and when reporting ARM).
const gX=n=>n.X||(n.X=S.invert(n.Y));
const gY=n=>n.Y||(n.Y=S.invert(n.X));
// every gate predicate (EO solved / DR / DRM counts) is invariant under inversion,
// so it may be evaluated on whichever side happens to be materialised.
const gAny=n=>n.X||n.Y;
// drop the three flip arrays once EO is finished: nothing after the EO step reads them
const stripEO=n=>{ const f=x=>x?{ep:x.ep,cp:x.cp,co:x.co,eo:null}:null;
  return mkNode(f(n.X), f(n.Y), n.nm, n.im, [], [], null); };

function expand(node, side, mv){
  if(side==='n'){
    const nm=pushMove(node.nm, mv); if(!nm) return null;
    return mkNode(S.rightMul(gX(node), mv), null, nm, node.im, node.sn.concat([mv]), node.si, 'n');
  } else {
    const im=pushMove(node.im, mv); if(!im) return null;
    return mkNode(null, S.rightMul(gY(node), mv), node.nm, im, node.sn, node.si.concat([mv]), 'i');
  }
}
const lastFace=(node,side)=>{ const a=side==='n'?node.nm:node.im; return a.length?a[a.length-1][0]:''; };
const stepEmpty=(node,side)=>((side==='n'?node.sn:node.si).length===0);
// at a step boundary the next move can merge with the previous step's last move,
// so one move of the heuristic may cost nothing
const slack=(node,side)=>{ const st=side==='n'?node.sn:node.si, full=side==='n'?node.nm:node.im;
  return (st.length===0 && full.length>0)?1:0; };
const FOPP={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'}, FORD={U:0,D:1,R:0,L:1,F:0,B:1};
function skipMove(node, side, mv){
  const lf=lastFace(node,side); if(!lf) return false;
  const f=mv[0];
  if(f===lf) return !stepEmpty(node,side);          // allow merging only at a step boundary
  if(FOPP[lf]===f && FORD[f]<FORD[lf]) return true; // canonical order for commuting faces
  return false;
}
// the trailing run of moves on `axis` at the end of each non-empty side must consist
// only of clockwise quarter turns (F B is kept; F' B / F B' / F2 B are not)
function tailOK(node, axis){
  for(const a of [node.sn, node.si]){
    if(!a.length) continue;
    let i=a.length-1;
    if(C.FACE_AXIS[a[i][0]]!==axis) return false;
    while(i>=0 && C.FACE_AXIS[a[i][0]]===axis){
      if(C.MOVE_AMT[a[i]]!==1) return false;
      i--;
    }
  }
  return true;
}

// ============ step search ============
function stepSearch(start, opt){
  const {moveSet, budget, gate, heur, sides, nissDuring, block1Cap, limit} = opt;
  const out=[], seen=new Set();
  const emit=(node,g)=>{
    const key=node.nm.join(' ')+'|'+node.im.join(' ');
    if(seen.has(key)) return; seen.add(key);
    out.push({node, gate:g});
  };
  const g0=gate(start); if(g0){ emit(start,g0); return out; }
  const oneSided=(node, side)=>{
    if(out.length>=limit) return;
    const g=gate(node); if(g){ emit(node,g); return; }
    const rem=budget-totalOf(node); if(rem<=0) return;
    const h=heur(node,side);
    if(h!==null && h>rem+slack(node,side)) return;
    for(const mv of moveSet){
      if(skipMove(node,side,mv)) continue;
      const nx=expand(node,side,mv); if(!nx) continue;
      if(totalOf(nx)>budget) continue;
      oneSided(nx, side);
    }
  };
  for(const s of sides) oneSided(start, s);
  if(nissDuring){
    for(const s0 of sides){
      const s1 = s0==='n'?'i':'n';
      const blk1=(node,k)=>{
        if(out.length>=limit) return;
        const g=gate(node); if(g){ emit(node,g); return; }
        if(totalOf(node)>=budget) return;
        oneSided(node, s1);
        if(k>=block1Cap) return;
        for(const mv of moveSet){
          if(skipMove(node,s0,mv)) continue;
          const nx=expand(node,s0,mv); if(!nx) continue;
          if(totalOf(nx)>budget) continue;
          blk1(nx,k+1);
        }
      };
      for(const mv of moveSet){
        if(skipMove(start,s0,mv)) continue;
        const nx=expand(start,s0,mv); if(!nx) continue;
        if(totalOf(nx)>budget) continue;
        blk1(nx,1);
      }
    }
  }
  return out;
}
// DR step = setup (no quarter turn on the third axis) + one complete trigger
function drStep(start, opt){
  const {setupSet, budget, drAxis, f, vars, heur, sides, nissDuring, block1Cap, limit}=opt;
  const out=[], seen=new Set();
  const tryTrig=(node, side)=>{
    for(const v of vars){
      if(totalOf(node)+v.moves.length>budget+0) { /* may still cancel */ }
      let nx=node, ok=true;
      for(const mv of v.moves){ const t=expand(nx,side,mv); if(!t){ok=false;break;} nx=t; }
      if(!ok) continue;
      if(totalOf(nx)>budget) continue;
      if(!C.isDR(gAny(nx),drAxis)) continue;
      if(!tailOK(nx,f)) continue;
      const key=nx.nm.join(' ')+'|'+nx.im.join(' ');
      if(seen.has(key)) continue; seen.add(key);
      out.push({node:nx, trigger:v.gi});
      if(out.length>=limit) return;
    }
  };
  const setup=(node, side)=>{
    if(out.length>=limit) return;
    tryTrig(node, side);
    const rem=budget-totalOf(node); if(rem<1) return;
    const h=heur(node,side); if(h!==null && h>rem+slack(node,side)) return;
    for(const mv of setupSet){
      if(skipMove(node,side,mv)) continue;
      const nx=expand(node,side,mv); if(!nx) continue;
      if(totalOf(nx)>budget) continue;
      setup(nx, side);
    }
  };
  for(const s of sides) setup(start, s);
  if(nissDuring){
    for(const s0 of sides){
      const s1=s0==='n'?'i':'n';
      const blk=(node,k)=>{
        if(out.length>=limit) return;
        setup(node, s1);
        if(k>=block1Cap || totalOf(node)>=budget) return;
        for(const mv of setupSet){
          if(skipMove(node,s0,mv)) continue;
          const nx=expand(node,s0,mv); if(!nx) continue;
          if(totalOf(nx)>budget) continue;
          blk(nx,k+1);
        }
      };
      for(const mv of setupSet){
        if(skipMove(start,s0,mv)) continue;
        const nx=expand(start,s0,mv); if(!nx) continue;
        if(totalOf(nx)>budget) continue;
        blk(nx,1);
      }
    }
  }
  return out;
}
function stepInfo(prev, cur){
  const raw = cur.sn.length + cur.si.length;
  const t   = cur.nm.length + cur.im.length;
  const p   = prev.nm.length + prev.im.length;
  return { n:[...cur.sn], i:[...cur.si], raw, cancel: raw-(t-p), total:t, ls:cur.ls };
}
function fmtStep(st){
  const parts=[];
  if(st.n.length) parts.push(st.n.join(' '));
  if(st.i.length) parts.push('('+st.i.join(' ')+')');
  return parts.join(' ') || '.';
}
function fmtCount(st){ return st.cancel>0 ? `${st.raw}-${st.cancel}/${st.total}` : `${st.raw}/${st.total}`; }
const AXK=['UD','RL','FB'];
const drs=d=>`DR-${d.c}c${d.e}e`;
const ars=a=>`AR-${a.c}c${a.e}e`;

// ============ main ============
function runEDH(scrambleStr, o){
  const it=runEDHGen(scrambleStr,o); let r=it.next();
  while(!r.done) r=it.next();
  return r.value;
}
function* runEDHGen(scrambleStr, o){
  const opt = Object.assign({
    eoMax:4, rzpMax:5, drMax:11,
    eoNiss:true, rzpNissBefore:true, rzpNiss:false, drNissBefore:true, drNiss:false,
    block1Cap:3, triggers:TRIGGERS.map(()=>true),
    maxEO:400, maxRZP:400, maxDR:80, axes:[0,1,2],
  }, o||{});
  const scr = C.parseScramble(scrambleStr);
  const X0 = C.applySeq(C.initState(), scr);
  const root = mkNode(X0, null, [], [], [], [], null);
  const tinfo=triggerInfo(); const cls=new Set();
  tinfo.forEach((t,i)=>{ if(opt.triggers[i]) cls.add(t.key); });
  const clsSig=[...cls].sort().join('|');

  // --- phase 1: EO (cheap, exactly pruned) ---
  const eoList=[];
  for(const eoAxis of opt.axes){
    const eoTab=S.eoTable(eoAxis);
    const eoNodes = stepSearch(newStep(root), {
      moveSet:C.MOVES, budget:opt.eoMax,
      gate:n=>(C.eoSolved(gAny(n),eoAxis)&&tailOK(n,eoAxis))?{}:null,
      heur:(n,side)=>eoTab[S.eoCoord(side==='n'?gX(n):gY(n), eoAxis)],
      sides:['n','i'], nissDuring:opt.eoNiss, block1Cap:opt.eoMax, limit:opt.maxEO,
    });
    for(const eo of eoNodes) eoList.push({eoAxis, enode:eo.node});
  }
  // --- phase 2: RZP + DR ---
  const results=[];
  const totalUnits=eoList.length*2; let unit=0;
  yield {done:0, total:totalUnits};
  {
    for(const {eoAxis, enode} of eoList){
      const mvSet=S.eoMoveSet(eoAxis);
      const drAxes=[0,1,2].filter(a=>a!==eoAxis);
      const entry={ kind:'EO', axis:eoAxis, step:stepInfo(root,enode),
        drms:drAxes.map(a=>({axis:a, drm:C.drm(gAny(enode),a)})), children:[] };
      results.push(entry);
      for(const drAxis of drAxes){
        const f=3-eoAxis-drAxis;
        const drTab=S.drTable(eoAxis, drAxis);
        const rzpTab=S.rzpTable(eoAxis, drAxis, cls, clsSig);
        const rzpNodes = stepSearch(stripEO(enode), {
          moveSet:mvSet, budget:opt.rzpMax,
          gate:n=>{ const s=gAny(n);
                    if(C.isDR(s,drAxis)) return null;
                    if(!tailOK(n,f)) return null;
                    const d=C.drm(s,drAxis); return cls.has(d.c+'c'+d.e+'e')?{drm:d}:null; },
          heur:(n,side)=>rzpTab[S.coCoord(side==='n'?gX(n):gY(n),drAxis)*495
                              +S.combCoord(side==='n'?gX(n):gY(n),drAxis)],
          sides:opt.rzpNissBefore?['n','i']:['n'], nissDuring:opt.rzpNiss,
          block1Cap:Math.min(opt.block1Cap,4), limit:opt.maxRZP,
        });
        for(const rz of rzpNodes){
          const rnode=rz.node;
          const rEntry={ kind:'RZP', axis:drAxis, step:stepInfo(enode,rnode),
            drm:C.drm(gAny(rnode),drAxis),
            armN:C.arm(gX(rnode),drAxis,f), armI:C.arm(gY(rnode),drAxis,f), children:[] };
          const vars=variantsFor(eoAxis,drAxis).filter(v=>opt.triggers[v.gi]);
          const drNodes = drStep(newStep(rnode), {
            setupSet:mvSet.filter(m=>!(C.FACE_AXIS[m[0]]===f && C.MOVE_AMT[m]!==2)),
            budget:opt.drMax, drAxis, f, vars,
            heur:(n,side)=>{ const s=side==='n'?gX(n):gY(n);
              return drTab[S.coCoord(s,drAxis)*495+S.combCoord(s,drAxis)]; },
            sides:opt.drNissBefore?['n','i']:['n'], nissDuring:opt.drNiss,
            block1Cap:opt.block1Cap, limit:opt.maxDR,
          });
          for(const dr of drNodes){
            const dnode=dr.node;
            const st=stepInfo(rnode,dnode);
            const tg=dr.trigger;
            const dom=S.toDomino(gX(dnode), drAxis);
            const sub=S.htrSubset(dom.cp);
            rEntry.children.push({ kind:'DR', axis:drAxis, step:st, trigger:tg,
              qt:sub.qt, subset:sub.name, htrE:S.htrBadEdges(dom.ep), htrC:sub.nc,
              dom, base:st.total, nm:[...dnode.nm], im:[...dnode.im],
              rzpStep:rEntry.step, eoStep:entry.step, eoAxis, finish:null, lb:null });
          }
          rEntry.children.sort((a,b)=>a.step.total-b.step.total||fmtStep(a.step).localeCompare(fmtStep(b.step)));
          if(rEntry.children.length) entry.children.push(rEntry);
        }
        unit++; yield {done:unit, total:totalUnits};
      }
      entry.children.sort((a,b)=>a.step.total-b.step.total);
    }
  }
  results.sort((a,b)=>a.step.total-b.step.total);
  return results;
}

function collectDRs(results){
  const a=[]; for(const e of results) for(const r of e.children) for(const d of r.children) a.push(d);
  a.forEach(finishLB);
  a.sort((x,y)=>(x.base+x.lb)-(y.base+y.lb));
  return a;
}
function computeFinish(d, all, cap){
  if(d.finish && (d.finishAll || !all)) return d.finish;
  d.finishAll = !!all;
  const r=S.solveFinish(d.dom, all?(cap||16):1);
  const sols=r.sols.map(x=>S.fromDomino(x,d.axis));
  const scored=sols.map(s=>{
    const merged=reduceSeq(d.nm.concat(s).concat(C.invertSeq(d.im)));
    return {sol:s, total:merged.length}; });
  scored.sort((a,b)=>a.total-b.total);
  d.finish={ len:r.len, sols:scored.map(x=>x.sol), totals:scored.map(x=>x.total),
             total:scored.length?scored[0].total:-1,
             cancel:scored.length? r.len-(scored[0].total-d.base):0 };
  return d.finish;
}
function finishLB(d){ if(d.lb===null) d.lb=S.finishCoords(d.dom).lb; return d.lb; }

// exact best over all found DRs, using the phase-2 pruning bound as a branch-and-bound filter.
// returns { total, list:[{d, sol, total}] } with every solution attaining the minimum.
function bestSolutions(results, cap, maxItems){
  const it=bestSolutionsGen(results,cap,maxItems); let r=it.next();
  while(!r.done) r=it.next();
  return r.value;
}
function* bestSolutionsGen(results, cap, maxItems){
  const all=[];
  for(const e of results) for(const r of e.children) for(const d of r.children) all.push(d);
  if(!all.length) return null;
  all.forEach(d=>finishLB(d));
  all.sort((a,b)=>(a.base+a.lb)-(b.base+b.lb));
  let bestTotal=Infinity, pool=[], seen=new Set();
  for(let ai=0; ai<all.length; ai++){
    const d=all[ai];
    if(d.base+d.lb-2 > bestTotal+1) break;   // the junction with the inverse side can save two
    yield {done:ai, total:all.length};
    const f=computeFinish(d, true, cap||16);
    for(let i=0;i<f.sols.length;i++){
      const t=f.totals[i];
      if(t>bestTotal+1) continue;
      const it={d, sol:f.sols[i], total:t};
      const k=keyOf(it); if(seen.has(k)) continue; seen.add(k);
      if(t<bestTotal) bestTotal=t;
      if(pool.length<600) pool.push(it);
    }
  }
  pool=pool.filter(x=>x.total<=bestTotal+1);
  let list=pool.filter(x=>x.total===bestTotal);
  const list1=pool.filter(x=>x.total===bestTotal+1);
  if(!list.length) return null;
  // shorter DR first, then fewer QT in the HTR subset, then shorter EO,
  // then computation order (Array.sort is stable)
  list.sort((a,b)=> (a.d.step.total-b.d.step.total)
                 || (a.d.qt-b.d.qt)
                 || (a.d.eoStep.total-b.d.eoStep.total));
  const ord=(a,b)=> (a.d.step.total-b.d.step.total)||(a.d.qt-b.d.qt)||(a.d.eoStep.total-b.d.eoStep.total);
  list1.sort(ord);
  return {total:bestTotal, list:list.slice(0, maxItems||50), list1:list1.slice(0, maxItems||50)};
}
function keyOf(it){ return renderBestItem(it); }
function renderBestItem(it){
  const d=it.d, L=[];
  L.push(`${fmtStep(d.eoStep)} // EO ${d.eoStep.total}`);
  const mid={ n:reduceSeq(d.rzpStep.n.concat(d.step.n)), i:reduceSeq(d.rzpStep.i.concat(d.step.i)) };
  L.push(`${fmtStep(mid)} // ${d.subset},${d.htrE}e ${d.step.total}`);
  L.push(`${it.sol.join(' ')} // finish ${it.total}`);
  return L.join('\n');
}
function renderBest(b, all){
  if(!b) return '';
  return (all? b.list : b.list.slice(0,1)).map(renderBestItem).join('\n\n');
}

return {TRIGGERS,triggerInfo,newStep,fmtStep,fmtCount,runEDH,runEDHGen,bestSolutionsGen,computeFinish,finishLB,bestSolutions,collectDRs,renderBest,renderBestItem,reduceSeq,AXK,drs,ars,variantsFor};
})();



// DR-family exhaustive search: coordinate tables + IDA* over all 18 moves, with NISS.
const box={C,S,FE,P};

const MOVES = C.MOVES, NM = MOVES.length;
const FACE = MOVES.map(m => m[0]);
const AXIS = MOVES.map(m => C.FACE_AXIS[m[0]]);
const AMT  = MOVES.map(m => C.MOVE_AMT[m]);
const OPP = {U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'};
const FACE_OF = m => m[0];
const FIDX = {U:0,D:1,R:2,L:3,F:4,B:5};

// ---- coordinates, per DR axis a ----
// eo: orientation on the axis perpendicular to a that pairs with it (11 free bits)
const eoRef = a => (a === 0 ? 2 : a === 1 ? 2 : 1);
function eoIndex(s, a){ const r = eoRef(a); let v = 0;
  for(let p = 0; p < 11; p++) v = v * 2 + s.eo[r][p]; return v; }

// second EO coordinate: the other perpendicular axis, so both are tracked
const eoRef2 = a => (a === 0 ? 1 : a === 1 ? 0 : 0);
function eoIndex2(s, a){ const r = eoRef2(a); let v = 0;
  for(let p = 0; p < 11; p++) v = v * 2 + s.eo[r][p]; return v; }

const CACHE = {};
function tables(a){
  if(CACHE[a]) return CACHE[a];
  const r = eoRef(a);
  const eoT = MOVES.map(() => new Uint16Array(2048));
  for(let i = 0; i < 2048; i++){
    const s = C.initState(); let x = i, par = 0;
    for(let p = 10; p >= 0; p--){ s.eo[r][p] = x & 1; par ^= x & 1; x >>= 1; }
    s.eo[r][11] = par;
    MOVES.forEach((m, k) => { eoT[k][i] = eoIndex(C.applyMove(s, m), a); });
  }
  const r2 = eoRef2(a);
  const eoT2 = MOVES.map(() => new Uint16Array(2048));
  for(let i = 0; i < 2048; i++){
    const s = C.initState(); let x = i, par = 0;
    for(let p = 10; p >= 0; p--){ s.eo[r2][p] = x & 1; par ^= x & 1; x >>= 1; }
    s.eo[r2][11] = par;
    MOVES.forEach((m, k) => { eoT2[k][i] = eoIndex2(C.applyMove(s, m), a); });
  }
  const coT = MOVES.map(m => S.coMoveTable(a)[m]);
  const cbT = MOVES.map(m => S.cbMoveTable()[m]);
  CACHE[a] = { eoT, eoT2, coT, cbT, r, r2 };
  return CACHE[a];
}

// multi-goal BFS on a pair of coordinates
function bfsPair(sizeA, sizeB, tA, tB, seeds){
  const N = sizeA * sizeB, tab = new Uint8Array(N).fill(255);
  const q = new Int32Array(N); let h = 0, t = 0;
  for(const g of seeds){ if(tab[g] === 255){ tab[g] = 0; q[t++] = g; } }
  while(h < t){ const x = q[h++], A = (x / sizeB) | 0, B = x % sizeB, nd = tab[x] + 1;
    for(let k = 0; k < NM; k++){ const ns = tA[k][A] * sizeB + tB[k][B];
      if(tab[ns] === 255){ tab[ns] = nd; q[t++] = ns; } } }
  return tab;
}

// A pseudo DR is one RLUD-style quadruple away from a real DR.  In coordinates the whole
// family collapses to just a couple of points, so it is an ordinary multi-goal BFS.
const FACES3 = {0:['U','D'],1:['R','L'],2:['F','B']};
function pseudoStates(a){
  const out = [];
  for(const p of [0,1,2]){ if(p === a) continue;
    for(const x of [FACES3[p][0], FACES3[p][0]+"'"])
    for(const y of [FACES3[p][1], FACES3[p][1]+"'"])
    for(const z of [FACES3[a][0], FACES3[a][0]+"'"])
    for(const w of [FACES3[a][1], FACES3[a][1]+"'"])
      out.push(C.applySeq(C.initState(), C.invertSeq([x,y,z,w]))); }
  return out;
}
function coordOf(st, a){
  const r = eoRef(a); let v = 0;
  for(let p = 0; p < 11; p++) v = v * 2 + st.eo[r][p];
  return [v, S.coCoord(st, a), S.combCoord(st, a)];
}
// Pseudo DR on axis a: corners solved, slice edges home, and BOTH perpendicular axes
// carry exactly eight flipped edges.  The eight-flip condition is a set of 495 EO
// coordinates rather than a single value, so the goal is a product set.
const FLIP8 = (() => {
  const out = [];
  for(let mask = 0; mask < 4096; mask++){
    let n = 0; for(let i = 0; i < 12; i++) if(mask >> i & 1) n++;
    if(n !== 8) continue;
    let par = 0; for(let i = 0; i < 11; i++) if(mask >> i & 1) par ^= 1;
    if(((mask >> 11) & 1) !== par) continue;
    let v = 0; for(let p = 0; p < 11; p++) v = v * 2 + ((mask >> p) & 1);
    out.push(v);
  }
  return out;
})();
// DR-Xs: X real slice moves away from a DR.  Applying inv(slice) to the DR goal through
// the move tables gives the coordinate image directly, so each X is a small goal set.
const SLICE_PAIRS = [["R","L'"],["R'","L"],["R2","L2"],["U","D'"],["U'","D"],["U2","D2"],
                     ["F'","B"],["F","B'"],["F2","B2"]];
function drXsGoal(a, k){
  const { eoT, eoT2, coT, cbT } = tables(a);
  const I = C.initState();
  let cur = new Set([[eoIndex(I,a), eoIndex2(I,a), S.coCoord(I,a), S.combCoord(I,a)].join(',')]);
  const step = set => {
    const out = new Set();
    for(const key of set){
      const [e,f,c,b] = key.split(',').map(Number);
      for(const sl of SLICE_PAIRS){
        let e2=e, f2=f, c2=c, b2=b;
        for(const m of C.invertSeq(sl)){ const i = MOVES.indexOf(m);
          e2=eoT[i][e2]; f2=eoT2[i][f2]; c2=coT[i][c2]; b2=cbT[i][b2]; }
        out.add([e2,f2,c2,b2].join(','));
      }
    }
    return out;
  };
  for(let i = 0; i < k; i++) cur = step(cur);
  return [...cur].map(x => x.split(',').map(Number));
}

// DR-0cXe: corners already oriented, X bad edges.  Both counts are functions of the CO
// and slice-placement coordinates alone (verified over 200k samples), so the goal is an
// exhaustive list of (co, comb) pairs and the EO coordinates are unconstrained.
const COMB_LIST = (() => { const o = [];
  for(let x=0;x<12;x++) for(let y=x+1;y<12;y++)
    for(let z=y+1;z<12;z++) for(let w=z+1;w<12;w++) o.push([x,y,z,w]);
  return o; })();
// DR-0cXe: reached from a DR by one of these generators, then closed under the DR moves.
// The generators come from 松木; the DRM label does not match the coordinate reading, so
// the goal is defined by the closure rather than by counting bad pieces.
const ZC_GEN = { 2: "R U2 F2 U2 R", 4: "R U2 D2 L", 8: "R U2 D2 F2 B2 R" };
const ZC_CACHE = {};
function zeroCGoal(a, edges){
  const ck = a + '|' + edges;
  if(ZC_CACHE[ck]) return ZC_CACHE[ck];
  const dm = (() => { const q = FACES3[a], o = [];
    for(const f of q) o.push(f, f + '2', f + "'");
    for(const f of ['U','R','F','D','L','B']) if(!q.includes(f)) o.push(f + '2');
    return o; })();
  // express the generator in the frame of axis a by renaming through the reference frame
  const gen = C.parseScramble(ZC_GEN[edges]);
  const g0 = a === 0 ? gen : rotGen(gen, a);
  // The generator turns one of the two other axes, so its state keeps the EO of the third
  // one.  The same generator on the other axis (F U2 D2 B next to R U2 D2 L) is just as
  // much this family, with the other EO; the closure under the DR moves never links the
  // two, so both are seeded.  The coordinate (EO on eoRef(a), CO, slice placement) still
  // tells them apart exactly: the other EO follows from it (b2 = b1 xor in-slice xor
  // slice-piece).
  const o = [0, 1, 2].filter(t => t !== a), sw = {};
  for(const f of FACES3[o[0]]) sw[f] = FACES3[o[1]][FACES3[o[0]].indexOf(f)];
  for(const f of FACES3[o[1]]) sw[f] = FACES3[o[0]][FACES3[o[1]].indexOf(f)];
  const g1 = g0.map(m => (sw[m[0]] || m[0]) + m.slice(1));
  const enc = st => coordOf(st, a).join(',');
  const seen = new Map(), queue = [];
  for(const g of [g0, g1]){ const st = C.applySeq(C.initState(), g);
    if(!seen.has(enc(st))){ seen.set(enc(st), st); queue.push(st); } }
  while(queue.length){
    const st = queue.shift();
    for(const m of dm){ const t = C.applyMove(st, m), k = enc(t);
      if(!seen.has(k)){ seen.set(k, t); queue.push(t); } }
  }
  const out = [...seen.keys()].map(x => x.split(',').map(Number));
  ZC_CACHE[ck] = out; return out;
}
// rename a UD-frame generator into the frame of axis a
// rename a UD-frame generator into the frame of axis a by swapping the two face pairs
function rotGen(seq, a){
  const map = a === 1 ? {U:'R', D:'L', R:'U', L:'D', F:'F', B:'B'}
                      : {U:'F', D:'B', F:'U', B:'D', R:'R', L:'L'};
  return seq.map(m => map[m[0]] + m.slice(1));
}

// ---- DR-fe family, judged as a predicate ----
// The corner and slice conditions pin (co, comb) to exactly one point per build face, so
// the pruning table is a single-goal BFS on that pair.  The class is then decided from the
// edge orientation, which the last move fixes - hence no need to enumerate eo goals.
const ANCHOR = {};
function anchors(a){
  if(ANCHOR[a]) return ANCHOR[a];
  const out = {};
  for(let t = 0; t < 400000 && Object.keys(out).length < 3; t++){
    let s = C.initState();
    const L = 2 + ((Math.random() * 10) | 0);
    for(let i = 0; i < L; i++) s = C.applyMove(s, MOVES[(Math.random() * NM) | 0]);
    for(let b = 0; b < 3; b++){
      if(out[b]) continue;
      if(box.FE.coOnFace(s, a, b) && box.FE.sliceInFace(s, a, b))
        out[b] = [S.coCoord(s, a), S.combCoord(s, a)];
    }
  }
  ANCHOR[a] = out; return out;
}
// Pseudo DR on colour axis a (the definition 松木 gave): the four non-a-colour edges sit
// in one layer L, every a-colour corner sticker points along L, and all eight a-colour
// edges point away from L.  Verified NISS invariant over 2000 samples.
function isPseudo(st, a){
  for(let L = 0; L < 3; L++){
    let sl = 0;
    for(const p of C.SLICE[L]) if(C.IN_SLICE[a][st.ep[p]]) sl++;
    if(sl !== 4) continue;
    let good = 0;
    for(let p = 0; p < 8; p++){
      const j = (C.IDX[a][st.cp[p]] + st.co[p]) % 3;
      if(C.SLOT_AXES[p][j] === L) good++;
    }
    if(good !== 8) continue;
    if(box.FE.feCount(st, a, L) !== 8) continue;
    // the four slice edges must agree: all flipped or none, on both perpendicular axes
    let uniform = true;
    for(const x of [0, 1, 2]){
      if(x === L) continue;
      let on = 0, tot = 0;
      for(const p of C.SLICE[L]){ tot++; if(st.eo[x][p]) on++; }
      if(on !== 0 && on !== tot){ uniform = false; break; }
    }
    if(uniform) return L;
  }
  return -1;
}

// class of a state, read on colour axis a
function feClass(st, a){
  for(let b = 0; b < 3; b++){
    if(!box.FE.coOnFace(st, a, b) || !box.FE.sliceInFace(st, a, b)) continue;
    for(let e = 0; e < 3; e++){
      if(e === a) continue;
      if(!box.FE.isDRfe(st, a, b, e)) continue;
      return box.FE.xsType(st, a, b);
    }
  }
  return null;
}

// Pseudo DR: the four non-colour edges sit in one layer L, the colour-axis corner
// stickers all point along L, the eight colour edges point away from L, and the slice
// edges are unflipped on the reference axis (L itself when L is the colour axis, the
// third axis otherwise).  Closing each layer's generator under the moves that preserve it
// - quarter turns on L plus every half turn - collapses the whole family to three
// coordinates, matching the predicate on 200k random states.
const PSEUDO_GEN = { 0: "R L F B R L", 1: "R L U D", 2: "F B U D" };
const PSEUDO_CACHE = {};
function pseudoGoal(a){
  if(PSEUDO_CACHE[a]) return PSEUDO_CACHE[a];
  const out = new Set();
  for(const L of [0, 1, 2]){
    const faces = FACES3[L], mv0 = [];
    for(const f of faces) mv0.push(f, f + '2', f + "'");
    for(const f of ['U','R','F','D','L','B']) if(!faces.includes(f)) mv0.push(f + '2');
    // the preserving group has to be rotated along with the generator, otherwise the
    // closure runs in the wrong frame and blows up
    const mv = a === 0 ? mv0 : mv0.map(m => rotGen([m], a)[0]);
    const gen = C.parseScramble(PSEUDO_GEN[L]);
    const st = C.applySeq(C.initState(), a === 0 ? gen : rotGen(gen, a));
    const enc = x => coordOf(x, a).join(',');
    const seen = new Set([enc(st)]), queue = [st];
    out.add(enc(st));
    while(queue.length){
      const cur = queue.shift();
      for(const m of mv){ const t = C.applyMove(cur, m), k = enc(t);
        if(!seen.has(k)){ seen.add(k); out.add(k); queue.push(t); } }
    }
  }
  PSEUDO_CACHE[a] = [...out].map(x => x.split(',').map(Number));
  return PSEUDO_CACHE[a];
}
function pseudoSeeds(a){
  const out = new Set();
  const r = eoRef(a);
  const enc = st => { let v = 0; for(let p = 0; p < 11; p++) v = v * 2 + st.eo[r][p];
    return [v, S.coCoord(st, a), S.combCoord(st, a)]; };
  for(const p of [0,1,2]){ if(p === a) continue;
    for(const x of [FACES3[p][0], FACES3[p][0]+"'"])
    for(const y of [FACES3[p][1], FACES3[p][1]+"'"])
    for(const z of [FACES3[a][0], FACES3[a][0]+"'"])
    for(const w of [FACES3[a][1], FACES3[a][1]+"'"]){
      const st = C.applySeq(C.initState(), C.invertSeq([x,y,z,w]));
      out.add(enc(st).join(',')); } }
  return [...out].map(k => k.split(',').map(Number));
}

// goal = 'DR' (everything solved), 'CO' (CO + slice solved, eo free), 'pseudo'
const PT = {};
// The tables depend only on the axis and the goal - the side a scan starts from does not
// change them - so one copy serves both sides.
function prune(a, goal, side){
  const key = a + '|' + goal;
  if(PT[key]) return PT[key];
  // DR-1s, DR-2s and DR-3s share their tables (the same corner/slice anchors; the class
  // is told apart by feClass at emission), so they are built once and only `want` differs
  if(goal === 'fe2s' || goal === 'fe3s'){
    const b = prune(a, 'fe1s');
    return (PT[key] = { ...b, kind: goal, want: goal === 'fe2s' ? 'DR-2s' : 'DR-3s' });
  }
  const { eoT, coT, cbT } = tables(a);
  const I = C.initState();
  const e0 = eoIndex(I, a), c0 = S.coCoord(I, a), b0 = S.combCoord(I, a);
  let s1, s2, s3;
  if(goal === 'DR'){
    s1 = [e0 * 2187 + c0]; s2 = [e0 * 495 + b0]; s3 = [c0 * 495 + b0];
  } else if(goal === 'pseudo'){
    const gs = pseudoGoal(a);
    s1 = gs.map(([e,c]) => e * 2187 + c);
    s2 = gs.map(([e,,b]) => e * 495 + b);
    s3 = gs.map(([,c,b]) => c * 495 + b);
  } else if(goal.startsWith('0c')){
    const gs = zeroCGoal(a, +goal.slice(2, -1));
    s1 = gs.map(([e,c]) => e * 2187 + c);
    s2 = gs.map(([e,,b]) => e * 495 + b);
    s3 = gs.map(([,c,b]) => c * 495 + b);
  } else if(goal === 'fe1s' || goal === 'fe2s' || goal === 'fe3s'){
    // corners and slice pin (co, comb) to one point per build face; the class itself is
    // decided from the edge orientation by feClass at emission time
    const an = anchors(a);
    s1 = []; s2 = []; s3 = [];
    for(const b of Object.keys(an)){
      const [cc, bb] = an[b];
      s3.push(cc * 495 + bb);
      for(let e = 0; e < 2048; e++){ s1.push(e * 2187 + cc); s2.push(e * 495 + bb); }
    }
  } else if(goal.startsWith('dr') && goal.endsWith('s')){
    const gs = drXsGoal(a, +goal.slice(2, -1));
    s1 = gs.map(([e,,c]) => e * 2187 + c);
    s2 = gs.map(([e,,,b]) => e * 495 + b);
    s3 = gs.map(([,,c,b]) => c * 495 + b);
  } else {                                    // CO and slice solved, eo unconstrained
    s1 = []; for(let e = 0; e < 2048; e++) s1.push(e * 2187 + c0);
    s2 = []; for(let e = 0; e < 2048; e++) s2.push(e * 495 + b0);
    s3 = [c0 * 495 + b0];
  }
  const goals = new Set();
  let flipSet = null;
  if(goal === 'DR') goals.add(e0 + ',' + c0 + ',' + b0);
  else if(goal === 'pseudo')
    for(const g of pseudoGoal(a)) goals.add(g.join(','));
  else if(goal.startsWith('dr') && goal.endsWith('s'))
    for(const g of drXsGoal(a, +goal.slice(2, -1))) goals.add(g.join(','));
  else if(goal.startsWith('0c'))
    for(const g of zeroCGoal(a, +goal.slice(2, -1))) goals.add(g.join(','));
  const p = { p1: bfsPair(2048, 2187, eoT, coT, s1),
              p2: bfsPair(2048, 495,  eoT, cbT, s2),
              p3: bfsPair(2187, 495,  coT, cbT, s3),
              goals, flipSet, co0: c0, cb0: b0, kind: goal,
              want: goal === 'fe1s' ? 'DR-1s' : goal === 'fe2s' ? 'DR-2s'
                  : goal === 'fe3s' ? 'DR-3s' : null,
              exact: goals.size > 0 };
  PT[key] = p; return p;
}
const atGoal = (p, e, c, b, e2) => {
  if(p.kind === 'pseudo') return p.goals.has(e + ',' + c + ',' + b);
  if(p.kind === 'DR') return p.goals.has(e + ',' + c + ',' + b);
  if(p.kind.startsWith('0c')) return p.goals.has(e + ',' + c + ',' + b);
  if(p.kind.startsWith('fe')) return true;      // feClass decides at emission
  return p.goals.has(e + ',' + e2 + ',' + c + ',' + b);
};
const hOf = p => (e, c, b) => {
  const x = p.p1[e * 2187 + c], y = p.p2[e * 495 + b], z = p.p3[c * 495 + b];
  return x > y ? (x > z ? x : z) : (y > z ? y : z);
};

// HTR subset is decided by the corner permutation alone, read in the frame where the
// colour-axis stickers all point one way.  For a genuine DR that frame is the DR axis and
// the answer matches the domino conversion exactly (checked on 279 results); for the other
// families the corner frame is what matters, so no domino conversion is involved.
function coFace(st, d){
  for(let b = 0; b < 3; b++){
    let n = 0;
    for(let p = 0; p < 8; p++){
      const j = (C.IDX[d][st.cp[p]] + st.co[p]) % 3;
      if(C.SLOT_AXES[p][j] === b) n++;
    }
    if(n === 8) return b;
  }
  return -1;
}
function htrOf(st, d){
  // The other DR families keep their corners oriented too, but not always with the colour
  // of the search axis (a DR-Xs built on another face, a pseudo DR), so every colour is
  // tried.  Their corner subset is the one of the DR they lead to: a slice fix, the
  // DR-0cXe generators and the pseudo DR quadruples all leave htrSubset unchanged (checked
  // on 2000 random states each, every way back to a DR giving the same subset).
  let b = coFace(st, d), col = d;
  for(let t = 0; b < 0 && t < 3; t++) if(t !== d){ b = coFace(st, t); col = t; }
  if(b < 0) return null;
  const sub = box.S.htrSubset(st.cp);
  // bad edges, counted in the same frame: the two slices other than b must keep their own
  // orbit, while pieces belonging to b's slice play the role of the E layer and are exempt
  const orb = new Int8Array(12);
  const other = [0, 1, 2].filter(x => x !== b);
  for(const p of C.SLICE[other[0]]) orb[p] = 1;
  for(const p of C.SLICE[other[1]]) orb[p] = 2;
  let e = 0;
  for(let p = 0; p < 12; p++){ if(orb[p] === 0) continue; if(orb[st.ep[p]] !== orb[p]) e++; }
  // Fold the edge count the way the notation reads it.  A state with 6 or 8 bad corners
  // is read after a U D' as 2c / 0c, and that same U D' turns e bad edges into 8-e.
  // With 4 bad corners (4a / 4b) a 6e or 8e is read as 2e / 0e.  The raw corner count is
  // the number of corners misoriented on either axis perpendicular to the DR axis.
  const rawC = C.badCorners(st, (d + 1) % 3);
  if(rawC === 6 || rawC === 8 || (rawC === 4 && e >= 6)) e = 8 - e;
  return { face: b, color: col, name: sub.name, edges: e, qt: sub.qt, nc: sub.nc };
}

// ---- search ----
// Last-move rule: only a quarter turn off the goal's "solved face" can complete the step,
// because every other move provably keeps the goal condition (verified numerically).
// For DR that face is the DR axis; for the CO-family goals it is the face CO is solved on.
// Both the final move of a side and the move just before a NISS switch must be a
// CLOCKWISE quarter turn off the DR axis.  X and X' reach the same goal here, so the
// counter-clockwise twin is redundant; refusing to even branch on it also prunes the
// search rather than just de-duplicating the output.
const canEnd = (a, k) => AXIS[k] !== a && AMT[k] === 1;
// A pseudo DR (colour a, layer L) is kept by quarter turns on axis L and by half turns,
// not by quarter turns on axis a - so its last move is a clockwise quarter turn off axis L,
// which may well be on axis a.  (Judging it by canEnd dropped every pseudo DR whose last
// move was on the colour axis.)
// A DR-Xs (colour a, build face b) is kept by quarter turns on axis b and half turns, so
// its last move is a clockwise quarter turn off axis b - on another face that may be a
// quarter turn on the colour axis itself.  (canEnd dropped those and let the b-axis
// spellings through instead.)  The move before a NISS switch is a premove of the final
// frame, kept by quarter turns on the colour axis, so canEnd stays right for it.
const feBuild = (node, a) => { for(let b = 0; b < 3; b++) if(box.FE.coOnFace(node, a, b)) return b; return a; };
const endOK = (p, a, k, node) =>
  p.kind === 'pseudo' ? AMT[k] === 1 && AXIS[k] !== isPseudo(node, a)
  : p.kind && p.kind.startsWith('fe') ? AMT[k] === 1 && AXIS[k] !== feBuild(node, a)
  : canEnd(a, k);

// ---- corner-permutation gate ------------------------------------------------------
// An HTR subset depends on nothing but the corner permutation, so a BFS over all 40320
// corner permutations gives, for any node, the fewest moves that can still land on a
// permutation in the wanted set.  A node whose distance exceeds the moves left cannot
// produce an accepted DR, so its whole subtree goes.  This is only used for the passes
// BEYOND the ordinary depth: the exhaustive search up to the slider is left untouched.
const CPF = [5040, 720, 120, 24, 6, 2, 1, 1];
function cpIndex(p){
  let r = 0;
  for(let i = 0; i < 8; i++){
    let c = 0;
    for(let j = i + 1; j < 8; j++) if(p[j] < p[i]) c++;
    r += c * CPF[i];
  }
  return r;
}
function cpFromIndex(k){
  const av = [0,1,2,3,4,5,6,7], p = [];
  for(let i = 0; i < 8; i++){ const q = Math.floor(k / CPF[i]); k %= CPF[i];
    p.push(av[q]); av.splice(q, 1); }
  return p;
}
let CPMOVE = null, CPNAME = null;
function cpMoveTable(){
  if(CPMOVE) return CPMOVE;
  const base = C.initState();
  const mp = MOVES.map(m => Array.from(C.applyMove(base, m).cp));
  const t = new Int32Array(40320 * NM), q = new Array(8);
  for(let k = 0; k < 40320; k++){
    const p = cpFromIndex(k);
    for(let m = 0; m < NM; m++){
      for(let i = 0; i < 8; i++) q[i] = p[mp[m][i]];
      t[k * NM + m] = cpIndex(q);
    }
  }
  return (CPMOVE = t);
}
function cpNames(){
  if(CPNAME) return CPNAME;
  const a = new Array(40320);
  for(let k = 0; k < 40320; k++) a[k] = S.htrSubset(Int8Array.from(cpFromIndex(k))).name;
  return (CPNAME = a);
}
const CPDIST = {};
// want: list of HTR subset names that may still be accepted
function cpGate(want){
  const key = [...want].sort().join(',');
  if(CPDIST[key]) return CPDIST[key];
  const t = cpMoveTable(), nm = cpNames(), set = new Set(want);
  const d = new Int8Array(40320).fill(99);
  let q = [];
  for(let k = 0; k < 40320; k++) if(set.has(nm[k])){ d[k] = 0; q.push(k); }
  for(let lev = 0; q.length; lev++){
    const nq = [];
    for(const k of q) for(let m = 0; m < NM; m++){
      const n = t[k * NM + m];
      if(d[n] === 99){ d[n] = lev + 1; nq.push(n); }
    }
    q = nq;
  }
  return (CPDIST[key] = d);
}

// A readable EO->RZP->DR solution has an EO on one of the two perpendicular axes finished
// inside the EO limit, and an EO-preserving trigger leaves it finished to the end.  So in
// a deep pass we may demand that one of the two EO coordinates be zero from that depth on.
// The printed EO count can sit below the depth where the coordinate clears (a same-axis
// half turn is pushed out of the stage), so the gate depth carries a slack of 2.
// This gate is for the EO->RZP->DR reading only: wrong-axis and EO-free solutions have
// their own, tighter structure and are not looked for in the gated pass.
const EO_SLACK = 2;
// The move rules look at what came just before, so a scan that continues a sequence has
// to be told how that sequence ended - otherwise it can emit R after R, or reopen an axis
// block, and produce spellings the exhaustive pass would never write.
function seedOf(seq){
  if(!seq || !seq.length) return null;
  const lf = seq[seq.length - 1][0], lax = C.FACE_AXIS[lf];
  let used = 0;
  for(let i = seq.length - 1; i >= 0 && C.FACE_AXIS[seq[i][0]] === lax; i--)
    used |= 1 << FIDX[seq[i][0]];
  return { lf, lax, used, last: seq[seq.length - 1] };
}
// ---- progress ----------------------------------------------------------------------
// A search reports how far it has got as a fraction of the whole job.  Each stage is
// given its share of the bar (prIn), and inside a stage the fraction comes from the
// first two levels of the search tree that have been walked (18 x 18 steps), so the
// bar moves steadily rather than once per axis.
let PR_FN = null, PR_B = 0, PR_S = 1;
function prSet(f){ if(PR_FN) PR_FN(PR_B + PR_S * (f < 0 ? 0 : f > 1 ? 1 : f)); }
function prIn(b, s, fn){
  const ob = PR_B, os = PR_S;
  PR_B = ob + os * b; PR_S = os * s;
  try{ return fn(); } finally{ PR_B = ob; PR_S = os; }
}
// fraction of a tree walked, from the move index at depth 0 and depth 1
const prTree = (pk, depth, k) => depth === 0 ? (k + 1) / NM : (pk[0] + (k + 1) / NM) / NM;
function prThrottle(fn){
  let last = -1, lt = 0;
  return f => { const t = Date.now();
    if(f >= 1 || (f - last >= 0.002 && t - lt >= 60)){ last = f; lt = t; fn(f); } };
}
// The moves after an EOM start (see rootsFor), as an EO-free solution writes them: EOM,
// then the RZP (EO moves of the EOM's axis, ending at most at position R counted from the
// scramble), then DR moves, then the trigger (its last tail + 1 moves on one side).  So the
// EOM axis's quarter turns come only in the trigger, the other off-axis quarter turns only
// up to R or in the trigger.  Returns -1 (not allowed), 0 (allowed), 1 (allowed, and the
// trigger starts here).  n: the moves after the start on this side, this one included;
// tq: where the trigger started (-1: not yet).  noTrig: the trigger is on the other side.
// After the RZP (no quarter turn off the DR axis allowed any more, the trigger not yet
// begun) only DR moves come, then a trigger of at most T moves.  For each pair table of
// the DR search: the fewest k DR moves to a pair within T of the DR, plus that distance -
// a lower bound on what such a node still needs (the full-move bound says much less, as
// the DR moves cannot change the corner twist or flip at all).
const DPT = {};
function drPhase(a, T){
  const key = a + '|' + T;
  if(DPT[key]) return DPT[key];
  const p = prune(a, 'DR'), { eoT, coT, cbT } = tables(a);
  const ks = []; for(let k = 0; k < NM; k++) if(AXIS[k] === a || AMT[k] === 2) ks.push(k);
  const one = (sizeA, sizeB, tA, tB, src) => {
    const N = sizeA * sizeB, d = new Uint8Array(N).fill(255);
    for(let x = 0; x < N; x++) if(src[x] <= T) d[x] = src[x];
    for(let L = 0, more = true; more && L < 40; L++){
      more = false;
      for(let x = 0; x < N; x++){
        if(d[x] !== L) continue;
        const A = (x / sizeB) | 0, B = x - A * sizeB;
        for(const k of ks){ const y = tA[k][A] * sizeB + tB[k][B];
          if(d[y] > L + 1){ d[y] = L + 1; more = true; } }
      }
      if(!more) for(let x = 0; x < N; x++) if(d[x] > L && d[x] !== 255){ more = true; break; }
    }
    return d;
  };
  const q1 = one(2048, 2187, eoT, coT, p.p1), q2 = one(2048, 495, eoT, cbT, p.p2), q3 = one(2187, 495, coT, cbT, p.p3);
  return (DPT[key] = (e, c, b) => { const x = q1[e * 2187 + c], y = q2[e * 495 + b], z = q3[c * 495 + b];
    return x > y ? (x > z ? x : z) : (y > z ? y : z); });
}
// A "lite" search (the DR steps of a DR-0cXe, which only need their moves): a hit's cube
// state is not built unless a check needs it, and no HTR label is read.
let HIT_NODE = true;
// The same shape holds after an EO start (EO -> RZP -> DR moves -> trigger) and after a
// wrong-axis EO start, whose DR-axis quarter turns are not allowed at all (hard).
function efMove(tb, tq, n, k){
  if(AMT[k] === 2) return 0;
  if(tb.hard && AXIS[k] === tb.ax) return -1;
  if(AXIS[k] === tb.a) return 0;
  if(tq >= 0) return 0;
  if(AXIS[k] !== tb.ax && tb.r + n <= tb.R) return 0;
  return tb.noTrig ? -1 : 1;
}
function scanSide(st, a, p, maxLen, onHit, gate, eoG, seed, ban, pr){
  const st0 = st;
  const pk = [0, 0];
  const { eoT, eoT2, coT, cbT } = tables(a);
  const h = hOf(p);
  const e0 = eoIndex(st, a), f0 = eoIndex2(st, a),
        c0 = S.coCoord(st, a), b0 = S.combCoord(st, a);
  const cpT = gate ? cpMoveTable() : null;
  const g0 = gate ? cpIndex(st.cp) : 0;
  const eoD = eoG ? eoG.lim + EO_SLACK - (eoG.off || 0) : -1;
  const path = [];
  // a tail ban ({ ax, tail }): ax's quarter turns are allowed, but after the first one at
  // most `tail` more moves follow (an EO-free trigger at the end)
  const tb = ban !== null && typeof ban === 'object' ? ban : null;
  if(tb) ban = null;
  let tq = -1;
  const dq = tb && tb.R < Infinity && p.kind === 'DR' ? drPhase(a, tb.tail + 1) : null;
  const dfs = (e, f, c, b, g, rem, lf, lax, used) => {
    if(rem === 0) return;
    if(tb && tq >= 0 && path.length - tq >= tb.tail) return;
    // past the RZP: DR moves, then the trigger (or, with the trigger on the other side,
    // nothing that can still make the DR)
    if(dq && tq < 0 && tb.r + path.length >= tb.R){ if(tb.noTrig || dq(e, c, b) > rem) return; }
    if(h(e, c, b) > rem) return;
    if(gate && gate[g] > rem) return;
    if(eoD >= 0 && path.length > eoD && e !== 0 && f !== 0) return;
    for(let k = 0; k < NM; k++){
      const fc = FACE[k];
      if(fc === lf) continue;
      if(OPP[lf] === fc && fc > lf) continue;
      // A quarter turn on the banned axis would undo the stage this scan continues from,
      // which also makes the staged decomposition unique: the root IS that last quarter
      // turn, so no later one may appear.
      if(ban != null && AMT[k] !== 2
         && (Array.isArray(ban) ? ban.includes(AXIS[k]) : (ban >= 0 && AXIS[k] === ban))) continue;
      const ts = tb ? efMove(tb, tq, path.length + 1, k) : 0;
      if(ts < 0) continue;
      // Each axis is turned as one contiguous block: <X><Y> and then neither X nor Y
      // again, since such a move merges into the block that just ended.  `used` records
      // the faces already turned in the current block and resets when the axis changes.
      if(AXIS[k] === lax && (used & (1 << FIDX[fc]))) continue;
      const ne = eoT[k][e], nf = eoT2[k][f], nc = coT[k][c], nb = cbT[k][b];
      const ng = gate ? cpT[g * NM + k] : 0;
      path.push(MOVES[k]);
      // Reaching the target prunes the whole subtree, whether or not this particular node
      // is emitted: the clockwise-ending rule hides X' but X' is just as much a hit, so
      // judging termination by emission alone would let its extensions through.
      let reached = false;
      if(h(ne, nc, nb) === 0 && atGoal(p, ne, nc, nb, nf)){
        const node = HIT_NODE || p.want || p.kind !== 'DR' ? C.applySeq(st0, path) : null;
        const ok = !p.want || feClass(node, a) === p.want;
        if(ok){
          reached = true;
          const n = path.length;
          // Opposite faces commute, but the move order above writes such a pair one way only
          // (R L, never L R), so a hit ending on R L is no duplicate - dropping it lost every
          // solution ending on an opposite-face pair.  Only a half turn before the final
          // move is redundant: it commutes to the end, where it keeps the target.
          const dup = n >= 2 && OPP[path[n-2][0]] === fc && AMT[MOVES.indexOf(path[n-2])] === 2;
          // with a gate on, only a DR whose corners sit in the wanted set is emitted
          if(endOK(p, a, k, node) && !dup && (!gate || gate[ng] === 0))
            onHit(path.slice(), ne, nc, nb, node);
        }
      }
      if(pr && path.length <= 2) pk[path.length - 1] = k;
      const tq0 = tq;
      if(ts > 0) tq = path.length;
      if(!reached) dfs(ne, nf, nc, nb, ng, rem - 1, fc, AXIS[k],
            AXIS[k] === lax ? (used | (1 << FIDX[fc])) : (1 << FIDX[fc]));
      tq = tq0;
      path.pop();
      if(pr && path.length <= 1) prSet(prTree(pk, path.length, k));
    }
  };
  // One depth-first pass to maxLen finds every hit once; iterative deepening would walk
  // the shallow levels again for each length and re-emit their hits.
  const sd = seed || { lf:'', lax:-1, used:0 };
  dfs(e0, f0, c0, b0, g0, maxLen, sd.lf, sd.lax, sd.used);
  if(pr) prSet(1);
}
function eoIndexOf(s, a){ return eoIndex(s, a); }


function scanFrom(st, a, p, maxLen, onHit, gate, eoG, seed, ban){
  const st0 = st;
  const { eoT, eoT2, coT, cbT } = tables(a);
  const h = hOf(p);
  const e0 = eoIndex(st, a), f0 = eoIndex2(st, a),
        c0 = S.coCoord(st, a), b0 = S.combCoord(st, a);
  const cpT = gate ? cpMoveTable() : null;
  const g0 = gate ? cpIndex(st.cp) : 0;
  const eoD = eoG ? eoG.lim + EO_SLACK - (eoG.off || 0) : -1;
  const path = [];
  // a tail ban ({ ax, tail }) as in scanSide: ax's quarter turns only in the last moves
  const tb = ban !== null && typeof ban === 'object' && !Array.isArray(ban) ? ban : null;
  if(tb) ban = null;
  let tq = -1;
  const dq = tb && tb.R < Infinity && p.kind === 'DR' ? drPhase(a, tb.tail + 1) : null;
  const dfs = (e, f, c, b, g, rem, lf, lax, used) => {
    if(rem === 0) return;
    if(tb && tq >= 0 && path.length - tq >= tb.tail) return;
    // past the RZP: DR moves, then the trigger (or, with the trigger on the other side,
    // nothing that can still make the DR)
    if(dq && tq < 0 && tb.r + path.length >= tb.R){ if(tb.noTrig || dq(e, c, b) > rem) return; }
    if(h(e, c, b) > rem) return;
    if(gate && gate[g] > rem) return;
    if(eoD >= 0 && path.length > eoD && e !== 0 && f !== 0) return;
    for(let k = 0; k < NM; k++){
      const fc = FACE[k];
      if(fc === lf) continue;
      if(OPP[lf] === fc && fc > lf) continue;
      // A quarter turn on the banned axis would undo the stage this scan continues from,
      // which also makes the staged decomposition unique: the root IS that last quarter
      // turn, so no later one may appear.
      if(ban != null && AMT[k] !== 2
         && (Array.isArray(ban) ? ban.includes(AXIS[k]) : (ban >= 0 && AXIS[k] === ban))) continue;
      const ts = tb ? efMove(tb, tq, path.length + 1, k) : 0;
      if(ts < 0) continue;
      // Each axis is turned as one contiguous block: <X><Y> and then neither X nor Y
      // again, since such a move merges into the block that just ended.  `used` records
      // the faces already turned in the current block and resets when the axis changes.
      if(AXIS[k] === lax && (used & (1 << FIDX[fc]))) continue;
      const ne = eoT[k][e], nf = eoT2[k][f], nc = coT[k][c], nb = cbT[k][b];
      const ng = gate ? cpT[g * NM + k] : 0;
      path.push(MOVES[k]);
      // Reaching the target prunes the whole subtree, whether or not this particular node
      // is emitted: the clockwise-ending rule hides X' but X' is just as much a hit, so
      // judging termination by emission alone would let its extensions through.
      let reached = false;
      if(h(ne, nc, nb) === 0 && atGoal(p, ne, nc, nb, nf)){
        const node = HIT_NODE || p.want || p.kind !== 'DR' ? C.applySeq(st0, path) : null;
        const ok = !p.want || feClass(node, a) === p.want;
        if(ok){
          reached = true;
          const n = path.length;
          // Opposite faces commute, but the move order above writes such a pair one way only
          // (R L, never L R), so a hit ending on R L is no duplicate - dropping it lost every
          // solution ending on an opposite-face pair.  Only a half turn before the final
          // move is redundant: it commutes to the end, where it keeps the target.
          const dup = n >= 2 && OPP[path[n-2][0]] === fc && AMT[MOVES.indexOf(path[n-2])] === 2;
          if(endOK(p, a, k, node) && !dup && (!gate || gate[ng] === 0))
            onHit(path.slice(), ne, nc, nb, node);
        }
      }
      const tq0 = tq;
      if(ts > 0) tq = path.length;
      if(!reached) dfs(ne, nf, nc, nb, ng, rem - 1, fc, AXIS[k],
            AXIS[k] === lax ? (used | (1 << FIDX[fc])) : (1 << FIDX[fc]));
      tq = tq0;
      path.pop();
    }
  };
  // One depth-first pass to maxLen finds every hit once; iterative deepening would walk
  // the shallow levels again for each length and re-emit their hits.
  const sd = seed || { lf:'', lax:-1, used:0 };
  dfs(e0, f0, c0, b0, g0, maxLen, sd.lf, sd.lax, sd.used);
}

// Split-NISS.  Switching replaces the state with its inverse and continues, exactly as
// nissy's dfs_niss does.  Writing A on one side then B on the other leaves the state
// inv(A)·B, whose inverse is inv(B)·A - so the written solution is  B-side ++ inv(A-side),
// i.e. the side searched *after* the switch comes first.
// preMax caps the prefix (the side written before the switch).  Every NISS solution is
// found by both directions of the switch, so the X-side scan only takes prefixes up to
// half the length and the Xi-side scan only strictly shorter ones; together they still
// cover every split exactly once, and the long-prefix trees are never walked.
function scanSwitch(X, a, p, pOther, maxLen, onHit, gate, eoG, seed, ban, seedOther, preMax, pr){
  const pk = [0, 0];
  const h = hOf(pOther);
  const hs = s => h(eoIndex(s, a), S.coCoord(s, a), S.combCoord(s, a));
  const pre = [];
  const cap = Math.min(maxLen - 1, preMax != null ? preMax : Infinity);
  // A tail ban ({ ax, tail }, an EOM start): ax's quarter turns belong to the trigger, the
  // last moves of ONE side.  So in the prefix they may only start `tail` moves before the
  // switch, and then the other side gets none (ban = ax); a prefix without them leaves
  // the tail ban to the other side.
  const tb = ban !== null && typeof ban === 'object' && !Array.isArray(ban) ? ban : null;
  if(tb) ban = null;
  let tq = -1;
  const dq = tb && tb.R < Infinity && p.kind === 'DR' ? drPhase(a, tb.tail + 1) : null;
  const rec = (st, used, lf, lax, mask) => {
    // the flipped state is only needed where a switch can happen (or for the EO gate),
    // so it is built on demand
    let flipped = null;
    const flip = () => flipped || (flipped = S.invert(st));
    // the move just before the switch may be the last move of the sequence this scan is
    // continuing, in which case it comes from the seed rather than from `pre`
    const lastMv = used > 0 ? pre[pre.length - 1] : (seed && seed.last);
    if(lastMv){
      const k = MOVES.indexOf(lastMv);
      // the layer is only known at the end, so a pseudo DR may switch after any clockwise
      // quarter turn; emit() then drops the ones whose switch move keeps the pseudo DR
      const pn = used > 0 ? pre.length : 0;
      const halfBefore = pn >= 2 && OPP[pre[pn - 2][0]] === lastMv[0] && AMT[MOVES.indexOf(pre[pn - 2])] === 2;
      if((pOther.kind === 'pseudo' ? AMT[k] === 1 : canEnd(a, k)) && !halfBefore){
        const rest = maxLen - used;
        // the prefix lives on the inverse side, the post-switch moves on the normal side:
        // inv(node) = inv(post) . X . pre,  i.e. the written solution is post ++ inv(pre)
        if(rest > 0 && hs(flip()) <= rest)
          scanFrom(flip(), a, pOther, rest,
            (post, e2, c2, b2, node) => onHit(post, pre.slice(), [e2,c2,b2], node), gate,
            eoG && { lim: eoG.lim, off: used }, seedOther, tb ? (tq >= 0 ? { ...tb, noTrig: true } : tb) : ban);
      }
    }
    if(used >= cap) return;
    // An EOM start's NISS solution has one short side: the side without the trigger ends on
    // a quarter turn off the DR axis, which can only be an RZP move, at most R - r moves in.
    // Every split is found from both directions with the shorter side as the prefix (see
    // above), so the prefix here is always that side: no trigger in it, and no prefix past
    // the RZP (DR moves after it can no longer end on a switch).
    if(tb && (tb.r + used >= tb.R || tq >= 0)) return;
    // With a prefix cap there is no distance test on the prefix itself: a longer prefix
    // changes the flipped state from the front, which no table bounds, so that cut lost
    // solutions (checked against an unpruned search); the cap keeps the tree small and
    // the inner scan, which only appends moves, prunes exactly as before.  Without a cap
    // (the non-DR families) the old heuristic cut is kept, as the walk would be too big.
    if(preMax == null){
      if(hs(flip()) > maxLen - used) return;
      if(gate && gate[cpIndex(flip().cp)] > maxLen - used) return;
    }
    // the EO is cumulative over both sides, so the prefix alone must not outrun it
    if(eoG && used > eoG.lim + EO_SLACK
       && eoIndex(flip(), a) !== 0 && eoIndex2(flip(), a) !== 0) return;
    // a child on the last prefix level is only visited to switch there, which needs a
    // clockwise quarter turn off the DR axis as its last move
    const leaf = preMax != null && used + 1 >= cap;
    for(let k = 0; k < NM; k++){
      if(leaf && !(pOther.kind === 'pseudo' ? AMT[k] === 1 : canEnd(a, k))) continue;
      const f = FACE[k];
      if(lf && f === lf) continue;
      if(lf && OPP[lf] === f && f > lf) continue;
      if(ban != null && AMT[k] !== 2
         && (Array.isArray(ban) ? ban.includes(AXIS[k]) : (ban >= 0 && AXIS[k] === ban))) continue;
      // same axis-block rule as the ordinary scan, so the prefix cannot contain a
      // reducible run such as R L' R
      if(AXIS[k] === lax && (mask & (1 << FIDX[f]))) continue;
      const ts = tb ? efMove(tb, tq, pre.length + 1, k) : 0;
      if(ts !== 0) continue;
      pre.push(MOVES[k]);
      if(pr && used <= 1) pk[used] = k;
      const tq0 = tq;
      if(ts > 0) tq = pre.length;
      rec(C.applyMove(st, MOVES[k]), used + 1, f, AXIS[k],
          AXIS[k] === lax ? (mask | (1 << FIDX[f])) : (1 << FIDX[f]));
      tq = tq0;
      pre.pop();
      if(pr && used <= 1) prSet(prTree(pk, used, k));
    }
  };
  const sd = seed || { lf:'', lax:-1, used:0 };
  rec(X, 0, sd.lf, sd.lax, sd.used);
  if(pr) prSet(1);
}

// The state a result leaves in the normal frame: inv(im) . X . nm, i.e. the scramble
// with the inverse moves as premoves followed by the normal moves.  The node a scan
// stores is this state or its inverse, depending on which side the scan started from,
// and an HTR subset is not NISS invariant (4a3 <-> 4b3, 4a4 <-> 4b4, edge counts too), so
// the label is always read from this frame - the same one the RZP class is read from.
function frameNode(X, nm, im){
  return S.compose(S.invert(C.applySeq(C.initState(), im)), C.applySeq(X, nm));
}
// the corner gate runs on whichever frame a scan is in, so it has to accept both
// members of a pair that inversion swaps
const NISS_SWAP = { '4a3':'4b3', '4b3':'4a3', '4a4':'4b4', '4b4':'4a4' };
const nissClosed = want => [...new Set(want.flatMap(n => NISS_SWAP[n] ? [n, NISS_SWAP[n]] : [n]))];

// full search over the three axes, both sides, and a single NISS switch
function search(scrStr, opt){
  const o = Object.assign({ max: 12, goal: 'DR', axes: [0,1,2], niss: true }, opt || {});
  // the scramble as text, or a cube state (the random-state scramble passes a state)
  const X = typeof scrStr === 'string' ? C.applySeq(C.initState(), C.parseScramble(scrStr)) : scrStr;
  const Xi = S.invert(X);
  const out = [], seen = new Set();
  const emit = (nm, im, a, cd, src, node) => {
    const key = a + '|' + nm.join(' ') + '|' + im.join(' ');
    if(seen.has(key)) return;
    // pseudo DR: neither side may end on a move that keeps it, or the solution is a longer
    // spelling of one that stops a move earlier.  Read on the normal-frame state (colour
    // ac, layer Lc): a normal move keeps it if it is a quarter turn on axis Lc, an inverse
    // move (a premove) if it is a quarter turn on axis ac.  Each side ends clockwise.
    if(o.goal === 'pseudo'){
      const z = frameNode(X, nm, im);
      let ac = -1, Lc = -1;
      for(const t of [0, 1, 2]){ const v = isPseudo(z, t); if(v >= 0){ ac = t; Lc = v; break; } }
      if(ac < 0) return;
      const bad = (sq, keep) => {
        if(!sq.length) return false;
        const m = sq[sq.length - 1];
        return C.MOVE_AMT[m] !== 1 || C.FACE_AXIS[m[0]] === keep;
      };
      if(bad(nm, Lc) || bad(im, ac)) return;
    }
    seen.add(key);
    const htr = node && !o.lite ? htrOf(frameNode(X, nm, im), a) : null;
    // side: 'n' and 'i' are single-sided solves, 'niss' uses both
    const side = nm.length && im.length ? 'niss' : (im.length ? 'i' : 'n');
    // the edge count belongs to a real DR; the other families get the corner subset only
    const isDRg = o.goal === 'DR';
    out.push({ axis: a, nm, im, len: nm.length + im.length, cd, src, node, side,
               htr: htr && (isDRg ? htr.name + ',' + htr.edges + 'e' : htr.name),
               subset: htr && htr.name, htrE: htr && isDRg ? htr.edges : null,
               coFace: htr && htr.face, coColor: htr && htr.color });
  };
  const gate = o.want && o.want.length ? cpGate(nissClosed(o.want)) : null;
  const eoG = o.eoGate != null ? { lim: o.eoGate, off: 0 } : null;
  // shares of one axis: the two one-sided scans are cheap, the NISS switches are not
  const SH = o.niss ? [[0, .08], [.08, .08], [.16, .44], [.6, .4]] : [[0, .5], [.5, .5]];
  o.axes.forEach((a, ai) => prIn(ai / o.axes.length, 1 / o.axes.length, () => {
    const p  = prune(a, o.goal, 'n');
    const pi = prune(a, o.goal, 'i');
    prIn(SH[0][0], SH[0][1], () => scanSide(X,  a, p,  o.max,
      (sq,_e,_c,_b,nd) => emit(sq, [], a, null, 'X',  nd), gate, eoG, null, null, true));
    prIn(SH[1][0], SH[1][1], () => scanSide(Xi, a, pi, o.max,
      (sq,_e,_c,_b,nd) => emit([], sq, a, null, 'Xi', nd), gate, eoG, null, null, true));
    if(o.niss){
      // canonical NISS reading: state = inv(im) . X . nm  (premoves, scramble, normal moves)
      // A switch started from X puts its prefix on the inverse side; started from Xi it is
      // the mirror image.  Recording the base state each node was reached from removes any
      // need to rebuild the composition later.
      // A genuine DR is the same whichever side it is read from, so each split is found
      // by one direction only (prefix caps), with no cut on the prefix.  DR-1s / 2s / 3s
      // (typed by FE.xsType) and pseudo DR are inverse-closed too (colour and build face,
      // or colour and layer, swap places), and so is DR-0cXe (checked on 9000 states), so
      // they split the same way: the old prefix cut they used instead was not admissible
      // and lost NISS solutions (found against a brute-force enumeration).
      const split = o.goal === 'DR' || o.goal === 'pseudo' || /^fe[123]s$/.test(o.goal)
                    || /^0c\de$/.test(o.goal);
      prIn(SH[2][0], SH[2][1], () => scanSwitch(X,  a, p,  pi, o.max,
        (post, pre, cd, nd) => emit(pre, post, a, cd, 'X', nd), gate, eoG,
        null, null, null, split ? o.max >> 1 : null, true));
      prIn(SH[3][0], SH[3][1], () => scanSwitch(Xi, a, pi, p,  o.max,
        (post, pre, cd, nd) => emit(post, pre, a, cd, 'Xi', nd), gate, eoG,
        null, null, null, split ? (o.max - 1) >> 1 : null, true));
    }
  }));
  out.sort((x, y) => x.len - y.len);
  return out;
}

// ---- staged deep pass -------------------------------------------------------------
// Past the exhaustive depth the whole tree is no longer walked.  Every readable solution
// opens with a stage that is itself short - an EO inside the EO limit, a wrong-axis EO, or
// an EOM for the EO-free reading - so those states are enumerated first and a DR search
// runs from each.  Many move sequences reach the same state and share every continuation,
// so the roots are grouped by state: that grouping is where the saving comes from.  The
// pass only generates candidates; verbalise still judges each one on its own, so an
// over-inclusive root set costs time and never correctness.
function stateKey(s){
  return Array.from(s.ep).join(',') + '/' + Array.from(s.cp).join(',') + '/'
       + Array.from(s.co).join('') + '/' + Array.from(s.eo[0]).join('')
       + Array.from(s.eo[1]).join('') + Array.from(s.eo[2]).join('');
}
// every sequence up to `lim` obeying the move rules, with the state it reaches
function sideWalk(st0, lim, cb){
  const cur = [];
  const rec = (st, lf, lax, used) => {
    cb(cur, st);
    if(cur.length >= lim) return;
    for(let k = 0; k < NM; k++){
      const fc = FACE[k];
      if(fc === lf) continue;
      if(OPP[lf] === fc && fc > lf) continue;
      if(AXIS[k] === lax && (used & (1 << FIDX[fc]))) continue;
      cur.push(MOVES[k]);
      rec(C.applyMove(st, MOVES[k]), fc, AXIS[k],
          AXIS[k] === lax ? (used | (1 << FIDX[fc])) : (1 << FIDX[fc]));
      cur.pop();
    }
  };
  rec(st0, '', -1, 0);
}
// Roots for DR axis `a`.  The first stage's boundary is read on each side independently -
// the last quarter turn of that stage's axis on the normal side and on the inverse side -
// so a root is a PAIR of prefixes (P on the normal side, Q on the inverse side) whose
// lengths add up to at most the stage limit.  That is what makes an EO split across a
// NISS switch a root like any other: it is not a prefix of the search order, but the node
// it stands on is still  inv(Q) . X . P , so the ordinary scans continue it unchanged.
// Each prefix has to END on a quarter turn of the banned axis (or be empty), and the
// continuation may not contain another one: together that pins the boundary exactly where
// the verbaliser reads it, and stops the same solution arriving from several roots.
const WALK = {};
function rootsFor(X, a, lims, trg){
  const pp = [0, 1, 2].filter(x => x !== a);
  const top = Math.max(lims.eo, lims.waEo, lims.efEom);
  if(top < 0) return [];
  // an EOM: one axis off the DR axis shows a label that an enabled EO-free row lists for
  // either of its two axes, read on the node or its inverse (EOM is not NISS invariant)
  const efLab = new Set(EOFREE.flatMap((r, i) => !trg || trg[i] ? [r.fb, r.rl] : []));
  const okEOM = x => st => [st, S.invert(st)].some(t => efLab.has(eomLabel(t, x, a)));
  // (banned axis, limit) for each stage this pass knows how to start from
  const stages = [];
  // With the RZP on, an EO start's moves have the RZP shape (see efMove): the RZP within
  // its limit (per step: from the EO's end), then DR moves, then a trigger of up to 5
  // moves.  The EO axis's quarter turns may only come in the trigger (an EO-breaking one,
  // F D B2 D' F); without the RZP they are not allowed at all, as before.
  const eoBan = x => lims.rzpOn ? { ax: x, tail: 4, a, R: lims.rzp, Rp: lims.rzpS } : x;
  if(lims.eo    >= 0){ stages.push([eoBan(eoRef(a)), lims.eo, st => eoIndex(st, a) === 0]);
                       stages.push([eoBan(eoRef2(a)), lims.eo, st => eoIndex2(st, a) === 0]); }
  // wrong-axis EO (not the EO of axis a): read on the node or its inverse, as the
  // verbaliser does, since it is not NISS invariant
  // (with its RZP within the limit, then DR moves, then a wrong-axis trigger of up to 3)
  if(lims.waEo  >= 0)  stages.push([lims.waRzp != null ? { ax: a, hard: true, tail: 2, a, R: lims.waRzp, Rp: lims.waRzpS } : a,
                                    lims.waEo, st => W.isWAEO(st, a) || W.isWAEO(S.invert(st), a)]);
  // EOM on axis x: like an EO it ends on x's last quarter turn, and from there on x's
  // quarter turns may only come in the trigger - the last 4 moves (a "tail" ban)
  if(lims.efEom >= 0) for(const x of pp)
    stages.push([{ ax: x, tail: 3, a, R: lims.efRz != null ? lims.efRz : Infinity }, lims.efEom, okEOM(x)]);
  if(!stages.length) return [];
  const endsOn = (seq, ban) => {
    if(!seq.length) return true;                 // boundary sits on the other side
    if(ban !== null && typeof ban === 'object') ban = ban.ax;
    if(ban < 0) return true;                     // EO-free: no axis to pin it to
    const m = seq[seq.length - 1];
    return C.FACE_AXIS[m[0]] === ban && C.MOVE_AMT[m] !== 2;
  };
  // the two sides' prefixes, enumerated once each and bucketed by length so that only
  // pairs that can fit inside the limit are ever formed
  // The inverse side starts from solved, so its walk never changes, and the normal side
  // is the same for every DR axis of one scramble: both are kept from the last call.
  const walk = (st0, b, sp) => {
    const out = []; for(let i = 0; i <= top; i++) out.push([]);
    let n0 = 0;
    sideWalk(st0, top, (s, st) => { out[s.length].push({ seq: s.slice(), st });
      if(s.length === 1) prSet(b + sp * (n0++) / NM); });
    return out;
  };
  const kX = stateKey(X) + '|' + top;
  if(!WALK.q || WALK.qTop !== top){ WALK.q = walk(C.initState(), 0.25, 0.25); WALK.qTop = top; }
  if(WALK.pKey !== kX){ WALK.p = walk(X, 0, 0.25); WALK.pKey = kX; }
  const ps = WALK.p, qs = WALK.q;
  const out = [];
  const pairs = [];
  for(let i = 0; i <= top; i++) for(let j = 0; i + j <= top; j++)
    for(const P of ps[i]) for(const Q of qs[j]) pairs.push([P, Q]);
  let iP = 0;
  for(const [P, Q] of pairs){
    if((++iP & 4095) === 0) prSet(0.5 + 0.5 * iP / pairs.length);
    const len = P.seq.length + Q.seq.length;
    let node = null;
    for(const [ban, lim, ok] of stages){
      if(len > lim) continue;
      if(!endsOn(P.seq, ban) || !endsOn(Q.seq, ban)) continue;
      if(!node) node = S.compose(S.invert(Q.st), P.st);
      if(!ok(node)) continue;
      out.push({ nm: P.seq, im: Q.seq, node, len,
                 ban: ban !== null && typeof ban === 'object'
                   ? { ...ban, r: len, R: ban.Rp != null ? len + ban.Rp : ban.R } : ban });
    }
  }
  return out;
}
function searchStaged(scrStr, opt){
  const o = Object.assign({ max: 12, goal: 'DR', axes: [0,1,2], niss: true,
                            lims: { eo:4, waEo:-1, efEom:-1 }, trg: null }, opt || {});
  const X = C.applySeq(C.initState(), C.parseScramble(scrStr));
  const out = [], seen = new Set();
  const emit = (nm, im, a, node) => {
    const key = a + '|' + nm.join(' ') + '|' + im.join(' ');
    if(seen.has(key)) return;
    seen.add(key);
    const htr = node ? htrOf(frameNode(X, nm, im), a) : null;
    const side = nm.length && im.length ? 'niss' : (im.length ? 'i' : 'n');
    const isDRg = o.goal === 'DR';
    out.push({ axis: a, nm, im, len: nm.length + im.length, cd: null, src: 'staged',
               node, side, htr: htr && (isDRg ? htr.name + ',' + htr.edges + 'e' : htr.name),
               subset: htr && htr.name, htrE: htr && isDRg ? htr.edges : null,
               coFace: htr && htr.face, coColor: htr && htr.color });
  };
  const gate = o.want && o.want.length ? cpGate(nissClosed(o.want)) : null;
  o.axes.forEach((a, ai) => prIn(ai / o.axes.length, 1 / o.axes.length, () => {
    const p = prune(a, o.goal, 'n'), pi = prune(a, o.goal, 'i');
    // roots that stand on the same node with the same tails share every continuation
    const groups = new Map();
    // most of the time of this pass goes into forming the roots
    const roots = prIn(0, 0.8, () => rootsFor(X, a, o.lims, o.trg));
    for(const r of roots){
      const sn = seedOf(r.nm), si = seedOf(r.im);
      const k = stateKey(r.node) + '|' + JSON.stringify(r.ban) + '|' + r.len + '|'
              + (sn ? sn.lf + sn.lax + sn.used : '-') + '|'
              + (si ? si.lf + si.lax + si.used : '-');
      if(!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    // progress: one step per group of roots
    const nG = groups.size; let iG = 0;
    for(const rs of groups.values()){
      prSet(0.8 + 0.2 * (iG++) / nG);
      const r0 = rs[0], budget = o.max - r0.len;
      if(budget <= 0) continue;
      const sn = seedOf(r0.nm), si = seedOf(r0.im), ban = r0.ban;
      const inv = S.invert(r0.node);
      const put = (cn, ci, nd) => {
        for(const r of rs)
          emit(cn.length ? r.nm.concat(cn) : r.nm.slice(),
               ci.length ? r.im.concat(ci) : r.im.slice(), a, nd);
      };
      // carry on, on the normal side or on the inverse side
      scanSide(r0.node, a, p,  budget, (sq,_e,_c,_b,nd) => put(sq, [], nd),
               gate, null, sn, ban);
      scanSide(inv,     a, pi, budget, (sq,_e,_c,_b,nd) => put([], sq, nd),
               gate, null, si, ban);
      // or switch once more, in either direction
      if(o.niss){
        scanSwitch(r0.node, a, p,  pi, budget,
          (post, pre, _cd, nd) => put(pre, post, nd), gate, null, sn, ban, si, budget >> 1);
        scanSwitch(inv,     a, pi, p,  budget,
          (post, pre, _cd, nd) => put(post, pre, nd), gate, null, si, ban, sn,
          (budget - 1) >> 1);
      }
    }
    prSet(1);
  }));
  out.sort((x, y) => x.len - y.len);
  return out;
}

// Read a DR solution as a sequence of named stages, judged from the move string alone.


const AX = ['UD', 'RL', 'FB'];
const axOf = m => C.FACE_AXIS[m[0]];
const isQT = m => C.MOVE_AMT[m] !== 2;

// Triggers carried over from DR finder plus: the last few moves that form the DR trigger.
const TRIGGERS = [
  ['R'], ['R L'], ['R U R'], ["R U' R"], ['R U2 R', 'L F2 L'], ['R U L'], ["R U' L"],
  ['R U2 L', 'L F2 R'], ['R U2 F2 R', 'R D2 B2 L', 'L B2 U2 R', 'L F2 D2 L'], ['R U2 D L'],
  ['R L U R L', "R L U' R L"], ["R U F2 D' L"], ["R U L' U' R"], ["R U' R' U' R"],
  ["R F2 U' R"], ['F D B2 D\' F'],
];
// Expand every trigger over the 48 cube symmetries so the tail of a solution can be
// matched directly, instead of guessing the trigger length.
const VEC = {U:[0,1,0], D:[0,-1,0], R:[1,0,0], L:[-1,0,0], F:[0,0,1], B:[0,0,-1]};
const FACE_FOR = v => Object.keys(VEC).find(k => VEC[k].every((x, i) => x === v[i]));
const SYMS = (() => {
  const out = [], perms = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  for(const p of perms) for(let m = 0; m < 8; m++){
    const sg = [(m & 1) ? -1 : 1, (m & 2) ? -1 : 1, (m & 4) ? -1 : 1];
    const det = (p[0] === 0 ? (p[1] === 1 ? 1 : -1)
              : p[0] === 1 ? (p[1] === 2 ? 1 : -1) : (p[1] === 0 ? 1 : -1))
              * sg[0] * sg[1] * sg[2];
    const map = {};
    for(const f of Object.keys(VEC)){
      const v = VEC[f], r = [0, 0, 0];
      for(let i = 0; i < 3; i++) r[p[i]] = sg[i] * v[i];
      map[f] = FACE_FOR(r);
    }
    out.push({ map, mirror: det < 0 });
  }
  return out;
})();
// DRM label of each trigger group, computed from the state it reaches
const TRIGGER_DRM = TRIGGERS.map(g => {
  const st = C.applySeq(C.initState(), g[0].split(' '));
  const m = C.drm(st, 0);
  return m.c + 'c' + m.e + 'e';
});
const TRIGGER_LABEL = TRIGGERS.map(g => g[0]);

// Expansion is cached per enabled-set so toggling triggers stays cheap.
const SET_CACHE = {};
// Opposite faces commute, so one trigger has several equally valid spellings (R D U2 L is
// R U2 D L).  The search emits whichever ordering its own move rules produce, so every
// commuted form has to be in the set or the trigger goes unrecognised.
function commutedForms(seq){
  const out = new Set([seq.join(' ')]);
  const queue = [seq];
  while(queue.length){
    const s = queue.pop();
    for(let i = 0; i + 1 < s.length; i++){
      if(OPP[s[i][0]] !== s[i + 1][0]) continue;
      const a = s.slice();
      const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t;
      const k = a.join(' ');
      if(!out.has(k)){ out.add(k); queue.push(a); }
    }
  }
  return [...out];
}
function triggerSet(enabled){
  const key = enabled ? enabled.map(x => x ? 1 : 0).join('') : 'all';
  if(SET_CACHE[key]) return SET_CACHE[key];
  const set = new Set();
  TRIGGERS.forEach((grp, gi) => {
    if(enabled && !enabled[gi]) return;
    for(const t of grp){
    const base = t.split(' ');
    for(const sy of SYMS){
      const mv = base.map(m => {
        let amt = C.MOVE_AMT[m];
        if(sy.mirror && amt !== 2) amt = 4 - amt;
        return C.mkMove(sy.map[m[0]], amt);
      });
      for(const f of commutedForms(mv)) set.add(f);
    }
    }
  });
  SET_CACHE[key] = set;
  return set;
}
const TRIGGER_SET = triggerSet(null);
const TRIGGER_LEN = [...new Set(TRIGGERS.flat().map(t => t.split(' ').length))]
  .sort((a, b) => b - a);

// The wrong-axis route uses its own, much smaller trigger table.
// EO-free triggers finish a DR straight from an EO-XsYd state, so they may turn all
// three axes.  Table from the user's own 4-move enumeration; each row carries its RZP
// class and the EO label pair the state must show just before the trigger.
const EOFREE = [
  { rzp:"0c2e 2fs 1fd", tw:"0+0", fb:"2s2d", rl:"3s1d", ev:6.48, t:["R U D' F"] },
  { rzp:"3c2e 2fd", tw:"0+3", fb:"1s3d", rl:"0s2d", ev:7.95, t:["R F R"] },
  { rzp:"2c2e 1fd", tw:"1+1", fb:"1s1d", rl:"0s2d", ev:7.96, t:["F R F' R"] },
  { rzp:"8c8e 4fd", tw:"1+7", fb:"1s7d", rl:"3s5d", ev:8.14, t:["F R B L"] },
  { rzp:"2c2e 1fs 1fd", tw:"1+1", fb:"2s2d", rl:"1s1d", ev:8.4, t:["R U R' F", "F R U' R"] },
  { rzp:"2c2e 1fs 2fd", tw:"1+1", fb:"2s2d", rl:"1s3d", ev:8.45, t:["R F U' R", "F U' R F"] },
  { rzp:"8c8e 2fd", tw:"1+7", fb:"0s4d", rl:"4s4d", ev:8.49, t:["F L U R"] },
  { rzp:"3c4e 1fs 1fd", tw:"0+3", fb:"2s2d", rl:"2s2d", ev:8.57, t:["R U F", "R U D2 F"] },
  { rzp:"8c8e 2fd", tw:"1+7", fb:"1s3d", rl:"3s5d", ev:8.61, t:["L F U R", "L U F R"] },
  { rzp:"8c8e 2fd", tw:"1+7", fb:"2s2d", rl:"2s6d", ev:8.9, t:["L U R F"] },
  { rzp:"6c6e 1fd", tw:"0+6", fb:"2s2d", rl:"1s3d", ev:9.07, t:["R U2 F"] },
  { rzp:"7c6e", tw:"2+5", fb:"2s2d", rl:"1s1d", ev:9.12, t:["R U2 R F", "R U' R F", "F R' U R", "F R' U2 R", "R F2 R B"] },
  { rzp:"4c2e 1fd", tw:"2+2", fb:"1s1d", rl:"0s2d", ev:9.22, t:["F R F R"] },
  { rzp:"6c6e 1fd", tw:"3+3", fb:"2s2d", rl:"1s3d", ev:9.54, t:["R F", "R F2 U2 F", "R U2 R2 F", "R U2 D2 F"] },
  { rzp:"8c8e 2fd", tw:"4+4", fb:"2s2d", rl:"2s6d", ev:9.57, t:["R L F", "R L U2 F"] },
  { rzp:"7c8e 2fd", tw:"2+5", fb:"1s3d", rl:"3s5d", ev:9.59, t:["R F L", "R F U' L", "R U' F L"] },
  { rzp:"5c4e 2fd", tw:"1+4", fb:"1s3d", rl:"1s3d", ev:9.6, t:["R F U R", "R F U2 R", "R U2 F R", "F R U2 F", "F U R F", "F U2 R F"] },
  { rzp:"6c8e 4fd", tw:"0+6", fb:"2s6d", rl:"2s6d", ev:9.68, t:["R F B L"] },
  { rzp:"7c6e 1fd", tw:"2+5", fb:"2s2d", rl:"1s3d", ev:9.75, t:["R U' F", "R U2 D F"] },
  { rzp:"5c4e 1fs 1fd", tw:"1+4", fb:"2s2d", rl:"2s2d", ev:9.82, t:["R F2 U F", "R U R2 F", "R U L2 F", "R B2 U F"] },
  { rzp:"5c4e 1fd", tw:"1+4", fb:"2s2d", rl:"0s2d", ev:9.82, t:["R F2 R F", "R U2 R' F", "R F' U' R"] },
  { rzp:"5c4e 1fs", tw:"1+4", fb:"1s1d", rl:"3s1d", ev:9.91, t:["R F U F"] },
  { rzp:"7c6e 2fd", tw:"2+5", fb:"0s2d", rl:"3s5d", ev:10.06, t:["R F L' F", "F R F' L"] },
  { rzp:"8c8e", tw:"4+4", fb:"2s2d", rl:"2s2d", ev:10.07, t:["R F2 R2 B"] },
  { rzp:"5c4e 1fd", tw:"1+4", fb:"1s1d", rl:"1s3d", ev:10.1, t:["R F R2 F", "F U' R' F"] },
  { rzp:"5c4e 1fs", tw:"1+4", fb:"2s2d", rl:"2s0d", ev:10.14, t:["R U R F"] },
  { rzp:"6c4e 4fd", tw:"0+6", fb:"0s4d", rl:"2s6d", ev:10.15, t:["F R L F"] },
  { rzp:"4c4e 1fd", tw:"2+2", fb:"2s2d", rl:"0s2d", ev:10.17, t:["R U' R' F"] },
  { rzp:"8c8e 2fd", tw:"4+4", fb:"0s4d", rl:"4s4d", ev:10.18, t:["F R L"] },
  { rzp:"7c8e 2fd", tw:"2+5", fb:"0s4d", rl:"4s4d", ev:10.25, t:["F R U' L"] },
  { rzp:"7c8e 1fd", tw:"2+5", fb:"2s2d", rl:"2s4d", ev:10.27, t:["R F2 L F", "R U2 L F", "R F' U L"] },
  { rzp:"6c8e 4fd", tw:"3+3", fb:"1s7d", rl:"3s5d", ev:10.28, t:["F R B' L"] },
  { rzp:"5c6e 2fd", tw:"1+4", fb:"0s2d", rl:"3s5d", ev:10.32, t:["R F L F", "F R F L"] },
  { rzp:"5c6e 1fd", tw:"1+4", fb:"2s2d", rl:"1s3d", ev:10.34, t:["R F2 U' F", "R U' R2 F", "R F2 U B", "L U R2 F"] },
  { rzp:"7c8e 1fd", tw:"2+5", fb:"1s3d", rl:"3s3d", ev:10.35, t:["F R F2 L", "R U F' L"] },
  { rzp:"7c4e 2fd", tw:"2+5", fb:"1s3d", rl:"1s3d", ev:10.39, t:["R F B2 R"] },
  { rzp:"4c4e 1fd", tw:"2+2", fb:"1s1d", rl:"1s3d", ev:10.41, t:["R F' U' F"] },
  { rzp:"6c4e 2fd", tw:"3+3", fb:"1s3d", rl:"1s3d", ev:10.45, t:["R F' U R", "R U' F R"] },
  { rzp:"6c8e 4fd", tw:"3+3", fb:"2s6d", rl:"2s6d", ev:10.56, t:["R F B' L"] },
  { rzp:"3c6e 2fd", tw:"0+3", fb:"1s3d", rl:"2s4d", ev:10.57, t:["R F B2 L"] },
  { rzp:"6c6e 1fs 2fd", tw:"3+3", fb:"2s2d", rl:"3s5d", ev:10.62, t:["R L U F", "R U L' F", "R L U' F"] },
  { rzp:"4c4e 3fd", tw:"2+2", fb:"1s3d", rl:"1s5d", ev:10.62, t:["R L F R", "R L F' R"] },
];

// every written form of a row's triggers (all orientations and mirrors, and the orders
// of commuting moves) -> the row; EOFREE_ROWS_OF keeps every row a form belongs to
const EOFREE_ROWS_OF = new Map();
const EOFREE_SET = (() => {
  const set = new Map();
  EOFREE.forEach((row, i) => { for(const t of row.t){
    const base = t.split(' ');
    for(const sy of SYMS){
      const mv = base.map(m => {
        let amt = C.MOVE_AMT[m];
        if(sy.mirror && amt !== 2) amt = 4 - amt;
        return C.mkMove(sy.map[m[0]], amt);
      });
      for(const f of commutedForms(mv)){
        set.set(f, row);
        if(!EOFREE_ROWS_OF.has(f)) EOFREE_ROWS_OF.set(f, new Set());
        EOFREE_ROWS_OF.get(f).add(i);
      }
    }
  } });
  return set;
})();
// label pair -> row indices, so a lookup does not rescan the table
const EOFREE_BY_PAIR = (() => {
  const m = new Map();
  EOFREE.forEach((r, i) => {
    for(const k of [r.fb + '|' + r.rl, r.rl + '|' + r.fb]){
      if(!m.has(k)) m.set(k, []);
      if(!m.get(k).includes(i)) m.get(k).push(i);
    }
  });
  return m;
})();
// Several rows share one EO label pair, so the DR class the cube shows at the RZP
// ('3c2e', read with C.drm) picks the row; without a class the first enabled row is used.
// only: the rows whose triggers the solution really ends with (null: any row)
function eofreeRow(a1, a2, enabled, cls, only = null){
  const hits = EOFREE_BY_PAIR.get(a1 + '|' + a2);
  if(!hits) return -1;
  for(const i of hits)
    if((!enabled || enabled[i]) && (!only || only.has(i)) && (!cls || (/fs/.test(cls) ? efFull(EOFREE[i].rzp) === cls
                                                             : EOFREE[i].rzp.split(' ')[0] === cls))) return i;
  return -1;
}
const EOFREE_LEN = [...new Set(EOFREE.flatMap(r => r.t.map(t => t.split(' ').length)))]
  .sort((a, b) => b - a);
function eofreeTail(seq, enabled){
  for(const L of EOFREE_LEN){
    if(L > seq.length) continue;
    // a form can belong to several rows: the first one turned on
    const rows = EOFREE_ROWS_OF.get(seq.slice(seq.length - L).join(' '));
    const i = rows ? [...rows].sort((u, v) => u - v).find(i => !enabled || enabled[i]) : undefined;
    if(i !== undefined) return { len: L, row: EOFREE[i] };
  }
  return null;
}
// the fs / fd counts of an EO-free RZP class: flipped slice edges in the slice, flipped
// DR-layer edges in the DR layers (an edge in its own kind of layer is flipped or not on
// either axis off d, so either one is read)
function efFsFd(st, d){
  const x = (d + 1) % 3;
  let a = 0, b = 0;
  for(let p = 0; p < 12; p++){
    if(!st.eo[x][p]) continue;
    const sp = C.IN_SLICE[d][st.ep[p]], so = C.IN_SLICE[d][p];
    if(sp && so) a++; else if(!sp && !so) b++;
  }
  return a + 'fs ' + b + 'fd';
}
// EO-XsYd read on axis x, for a DR on axis d
function eomLabel(st, x, d){
  let xs = 0, yd = 0;
  for(let p = 0; p < 12; p++){
    if(!st.eo[x][p]) continue;
    if(C.IN_SLICE[d][st.ep[p]]) xs++; else yd++;
  }
  return xs + 's' + yd + 'd';
}

const WA_TRIGGERS = [['R'], ['R U L'], ["R U' L"], ['R U R'], ["R U R'"]];
const WA_SET = (() => {
  const set = new Set();
  for(const grp of WA_TRIGGERS) for(const t of grp){
    const base = t.split(' ');
    for(const sy of SYMS){
      const mv = base.map(m => {
        let amt = C.MOVE_AMT[m];
        if(sy.mirror && amt !== 2) amt = 4 - amt;
        return C.mkMove(sy.map[m[0]], amt);
      });
      for(const f of commutedForms(mv)) set.add(f);
    }
  }
  return set;
})();
// length of a trigger sitting at the very end of `seq`, for a given expanded set
function tailLen(seq, set, lens){
  for(const L of lens){
    if(L > seq.length) continue;
    if(set.has(seq.slice(seq.length - L).join(' '))) return L;
  }
  return 0;
}
const WA_LEN = [...new Set(WA_TRIGGERS.flat().map(t => t.split(' ').length))]
  .sort((a, b) => b - a);
// length of the trigger sitting at the very end of `seq`, or 0 when there is none
function triggerTail(seq, set){
  const S2 = set || TRIGGER_SET;
  for(const L of TRIGGER_LEN){
    if(L > seq.length) continue;
    if(S2.has(seq.slice(seq.length - L).join(' '))) return L;
  }
  return 0;
}

// index (1-based count of moves) of the last quarter turn on `axis`
function lastQT(seq, axis, upto){
  for(let i = (upto === undefined ? seq.length : upto) - 1; i >= 0; i--)
    if(axOf(seq[i]) === axis && isQT(seq[i])) return i + 1;
  return -1;
}

// Stage positions for a solution written as (normal, inverse).  Each stage is found on
// both sides independently and the two cut points are added: an EO is complete once the
// last quarter turn on that axis has been played, counting both sides, and the RZP the
// same way once the trigger has been cut off the end of the side that carries it.
// A half turn on the stage's own axis sitting right before the stage's last quarter turn
// does not belong to the stage, so it is not counted - but it cannot just be left inside
// the printed segment either, or the moves shown would not actually finish the stage.
// The two are on the same axis and therefore commute, so the fix is to swap them: the
// quarter turn moves ahead of the half turns, which then open the next stage.  The
// permutation is untouched, so it is the same solution written in the order that reads
// correctly - D' R2 L becomes D' L R2, an EO of D' L with R2 left over.
function rotateStage(seq, ax, upto){
  const q = lastQT(seq, ax, upto);
  if(q <= 1) return seq;
  let p = q;
  while(p >= 2 && C.MOVE_AMT[seq[p - 2]] === 2 && C.FACE_AXIS[seq[p - 2][0]] === ax) p--;
  if(p === q) return seq;
  return seq.slice(0, p - 1)
            .concat([seq[q - 1]], seq.slice(p - 1, q - 1), seq.slice(q));
}
// spelling -> trigger groups it belongs to, for the enabled set (cached like triggerSet)
const GROUP_CACHE = {};
function triggerGroups(enabled){
  const key = enabled ? enabled.map(x => x ? 1 : 0).join('') : 'all';
  if(GROUP_CACHE[key]) return GROUP_CACHE[key];
  const map = new Map();
  TRIGGERS.forEach((grp, gi) => {
    if(enabled && !enabled[gi]) return;
    for(const t of grp){
      const base = t.split(' ');
      for(const sy of SYMS){
        const mv = base.map(m => {
          let amt = C.MOVE_AMT[m];
          if(sy.mirror && amt !== 2) amt = 4 - amt;
          return C.mkMove(sy.map[m[0]], amt);
        });
        for(const f of commutedForms(mv)){
          const g = map.get(f);
          if(!g) map.set(f, [gi]); else if(!g.includes(gi)) g.push(gi);
        }
      }
    }
  });
  GROUP_CACHE[key] = map;
  return map;
}
const WA_SPELL_LEN = (() => {
  const m = new Map();
  for(const f of WA_SET) m.set(f, f.split(' ').length);
  return m;
})();
// the three wrong-axis triggers the settings switch (FB-axis DR): R (DR-4c4e 0fs),
// R U L (DR-3c2e 1fs, with R U' L) and R U R (DR-7c8e 1fs, with R U R')
const WA_GROUPS = [{ t:'R', rzp:'DR-4c4e 0fs' }, { t:'R U L', rzp:'DR-3c2e 1fs' }, { t:'R U R', rzp:'DR-7c8e 1fs' }];
// an EO-free RZP class with both counts, zeros included ("3c2e 2fd" -> "3c2e 0fs 2fd");
// the recon leaves the zeros out unless asked
const efFull = r => { const m = /^(\S+)(?: (\d+)fs)?(?: (\d+)fd)?$/.exec(r);
  return m ? m[1] + ' ' + (m[2] || 0) + 'fs ' + (m[3] || 0) + 'fd' : r; };
// the wrong-axis RZP class each trigger group sets up to: [corners, edges, fs] as W.waRZP
// counts them (R: 4c4e 0fs, R U L: 3c2e 1fs, R U R: 7c8e 1fs)
const WA_RZP_CLS = [[4, 4, 0], [3, 2, 1], [7, 8, 1]];
const WA_GROUP_OF = (() => {
  const of = [0, 1, 1, 2, 2], m = new Map();
  WA_TRIGGERS.forEach((grp, gi) => { for(const t of grp){
    const base = t.split(' ');
    for(const sy of SYMS){
      const mv = base.map(x => { let amt = C.MOVE_AMT[x]; if(sy.mirror && amt !== 2) amt = 4 - amt;
                                 return C.mkMove(sy.map[x[0]], amt); });
      for(const f of commutedForms(mv)) m.set(f, of[gi]);
    } } });
  return m;
})();

// Stage positions for a solution written as (normal, inverse).
//
// The trigger can sit at the end of either side, and the shortest triggers (R) match any
// final quarter turn, so the side cannot be decided from the letters alone.  When the
// scramble state X0 is known, every (side, length) that spells an enabled trigger is
// tried and only the ones the cube agrees with are kept:
//   - the state right before the trigger shows that trigger's own DR class, and
//   - the RZP boundary already shows that same class, so the moves between the RZP and
//     the trigger really are the "wait" moves of the DR (U, D and half turns).
// The RZP boundary is the last quarter turn off the DR axis before the trigger: from
// there on only DR moves are played until the trigger.
// The wrong-axis route is read the same way with its own trigger table: the trigger is
// cut first, so a quarter turn on the DR axis inside the trigger (the U of R U L) no
// longer counts as part of the wrong-axis EO, and the EO boundary is accepted only when
// the cube really shows a wrong-axis EO there.
// Without X0 (unit tests) the old letter-only reading is kept.
// What the move letters alone settle, once the end state is a genuine DR on axis a (the
// search guarantees it; Z below is that state, in the DR group as a permutation):
//  - the DR class in front of a trigger T is that of T alone: the state is Z.inv(T) when T
//    ends the normal side and T.Z when it ends the inverse side, and a DR-group factor on
//    either end changes no corner orientation and no slice membership on axis a;
//  - so is the class at the RZP boundary, as only DR moves come between it and T;
//  - the EO on an axis x at its boundary (the last x quarter turn in front of T) is solved
//    exactly when T, put on the solved cube the same way, leaves it solved.
// These are read from small caches instead of composing the scramble each time.
const TRIG_CLS = new Map(), TRIG_EO = new Map();
// ---- ARM + pairs: whether an RZP is worth switching (NISS) ----------------------------
// For DR axis d and EO axis x, with t the third axis (definitions as in the "ARM/Pairs
// average optimals" sheet; the counts over every corner orientation and E-slice placement
// match the sheet exactly):
//   ARM c: corners whose d-coloured sticker is on a t face; ARM e: d-slice edges sitting
//   in the t slice (for UD DR with EO on FB: E edges in the M slice).
//   pairs: a d-slice edge in a d layer next to a misoriented corner whose d-coloured
//   sticker is on the corner's other side face (the face it does not share with the edge).
const EDGE_NAMES = ['UF','UB','UL','UR','DF','DB','DL','DR','FL','FR','BL','BR'];
const CORNER_NAMES = ['UFR','UFL','UBL','UBR','DFR','DFL','DBL','DBR'];
const LET_AX = { U:0, D:0, R:1, L:1, F:2, B:2 };
const EDGE_ADJ = EDGE_NAMES.map(e => CORNER_NAMES.map((c, k) => [...e].every(ch => c.includes(ch)) ? k : -1).filter(k => k >= 0));
function armPairs(s, d, x){
  const t = 3 - d - x, a = C.arm(s, d, t);
  let p = 0;
  for(let q = 0; q < 12; q++){
    const ax = [...EDGE_NAMES[q]].map(ch => LET_AX[ch]);
    if(!ax.includes(d) || !C.IN_SLICE[d][s.ep[q]]) continue;       // a d-slice edge in a d layer
    const side = ax.find(v => v !== d);
    for(const k of EDGE_ADJ[q]){
      const j = (C.IDX[d][s.cp[k]] + s.co[k]) % 3, f = C.SLOT_AXES[k][j];
      if(f !== d && f !== side) p++;
    }
  }
  return { c: a.c, e: a.e, p };
}
// Switch rules by DR class (blog.uesyuu.com, "ARM+Pairs"): at least `all` pairs always
// switch; with fewer pairs, only the listed ARM (c then e) switch; otherwise never.
const ARM_RULES = {
  '4c4e': { all: 3, by: { 2: ['10','11','20','21','31','32','42'], 1: ['21'], 0: ['42'] } },
  '4c2e': { all: 2, by: { 1: ['10','11','21','31','41'] } },
  '7c8e': { all: 5, by: { 4: ['21','31','43'] } },
};
// Sub-7 rate (per mille) of the DR from a state, by DR class, ARM (c, e) and pairs: the
// share of the (corner orientation, E-slice placement) states of that kind whose optimal DR
// is 6 moves or fewer.  Computed over all 2187 x 495 such states; summed over the classes
// it matches the "Sub-7" tab of the ARM/Pairs sheet (to 0.02 points in 152 of 173 cells,
// within 1.5 points everywhere).  Each entry is "c e pairs : per mille".
const SUB7_SRC = {
  '0c8e': '020:0 030:0 040:0 010:0 000:1000',
  '0c6e': '020:0 010:0 030:0 000:0',
  '0c4e': '020:222 010:500 000:667',
  '0c2e': '010:1000 000:1000',
  '2c8e': '121:0 131:0 120:0 141:0 130:0 111:0 110:0 122:0 112:0 132:0 101:0 021:0 031:0 030:0 040:0 020:0 011:0 022:0 012:0 002:0 221:0 231:0 220:0 232:0 222:0 242:0 211:0 210:0 200:0 230:0 212:0 032:0 010:0',
  '2c6e': '121:0 111:0 110:0 131:0 120:0 130:0 100:0 122:0 112:56 101:0 021:0 020:0 011:0 030:0 010:0 001:0 012:0 002:0 221:0 211:0 210:0 231:0 220:0 232:0 222:0 200:0 212:0 230:0 022:0 000:0',
  '2c4e': '121:56 111:130 110:12 100:0 120:0 112:500 101:111 020:0 011:28 010:0 001:250 000:83 002:389 221:56 211:56 210:102 200:0 220:0 222:111 212:0 012:0',
  '2c2e': '111:583 110:167 100:139 101:750 010:0 001:750 000:389 211:417 210:167 200:31 212:0 002:500',
  '2c0e': '100:1000 000:500 200:500',
  '3c8e': '222:0 232:0 231:0 221:0 233:0 223:0 242:0 212:83 211:21 220:0 210:0 201:0 122:0 131:0 132:0 121:0 141:0 130:0 112:0 111:0 120:0 123:0 113:0 102:0 322:0 332:0 321:0 333:0 343:0 311:0 310:0 300:0 022:0 031:0 040:0 021:0 012:0 030:0 013:0 003:0',
  '3c6e': '222:0 221:6 212:278 211:108 231:0 220:0 232:0 223:0 210:35 201:0 200:0 121:21 122:153 112:60 111:13 131:0 120:0 130:0 110:0 101:0 113:125 102:0 322:188 311:28 332:0 321:21 310:0 333:0 300:0 021:28 012:229 030:0 020:0 011:21 002:83 003:500',
  '3c4e': '221:14 212:403 211:191 210:79 201:46 220:0 222:222 200:19 121:37 111:83 110:5 112:306 101:76 120:19 100:28 102:333 322:111 311:83 300:0 321:222 310:0 020:0 011:139 002:667 010:0 001:278',
  '3c2e': '211:896 210:667 201:875 200:347 111:875 110:333 100:458 101:833 311:1000 300:563 310:1000 010:438 001:1000 000:1000',
  '3c0e': '200:0 100:0 300:0 000:0',
  '4c8e': '123:0 132:0 122:0 141:0 131:0 112:0 113:0 121:0 130:0 114:111 103:0 323:19 333:0 322:0 321:0 343:0 332:0 331:0 320:0 312:0 311:0 310:0 324:0 313:0 334:0 301:0 133:0 120:0 124:111 111:0 023:0 031:0 032:0 040:0 021:0 022:0 013:0 030:0 014:111 012:0 004:222 223:0 232:0 233:0 221:0 242:0 230:0 231:0 222:0 213:0 211:0 220:0 224:0 214:0 212:0 202:0 234:0 210:0 024:0 020:0 423:0 433:0 422:12 421:0 434:0 444:0 432:0 412:0 411:0 410:0 400:0 424:0 420:0',
  '4c6e': '122:36 112:67 113:172 131:0 121:2 130:0 111:16 102:42 120:0 103:139 323:219 312:33 311:0 333:153 322:63 321:16 310:0 332:52 331:0 320:0 300:0 324:750 313:153 301:0 123:139 110:0 114:667 101:0 021:0 022:56 013:0 030:0 020:0 011:0 012:19 003:611 004:722 002:500 222:22 223:121 213:198 211:28 232:17 220:0 221:3 230:0 212:83 210:8 201:0 214:423 202:17 231:0 224:346 200:0 014:167 010:0 423:10 412:56 411:0 433:306 422:23 421:0 410:0 434:667 432:0 400:0 424:0 420:0',
  '4c4e': '121:46 111:120 112:401 102:350 120:19 110:19 101:139 323:861 312:425 311:107 300:23 322:367 321:144 310:15 320:83 313:944 301:46 113:861 100:83 103:889 020:3 011:42 012:241 003:694 010:9 001:222 002:451 222:269 212:652 210:110 213:750 211:312 201:61 220:35 200:53 202:325 221:50 004:1000 000:667 423:583 412:222 411:74 400:3 422:377 421:0 410:0 424:944 420:833 214:1000',
  '4c2e': '110:28 111:292 101:438 100:69 312:625 311:323 300:14 310:97 301:146 102:667 010:28 001:611 002:722 000:500 212:500 210:46 200:46 201:275 211:325 202:556 412:500 411:250 400:0 410:0',
  '4c0e': '100:167 300:0 000:222 200:51 400:0',
  '5c8e': '224:40 233:0 223:10 242:0 232:0 222:3 213:46 212:17 231:0 221:0 214:95 203:0 234:0 225:0 211:0 220:0 424:56 433:20 434:35 423:19 422:0 435:222 444:0 432:0 413:0 412:0 421:0 411:0 401:0 410:0 124:37 132:0 133:0 123:0 141:0 131:0 122:0 114:123 113:40 121:0 130:0 115:0 112:0 104:167 324:71 333:26 334:16 322:3 323:3 343:0 331:0 332:17 321:0 312:0 313:17 311:0 320:0 325:0 314:0 302:0 523:0 534:0 522:0 545:0 533:0 512:0 511:0 500:0 335:0 310:0 230:0 215:1000 023:0 032:0 031:0 040:0 022:0 014:0 013:0 005:0',
  '5c6e': '223:58 213:248 232:0 222:12 212:132 231:0 221:4 202:52 211:52 220:0 203:250 214:476 224:167 210:0 201:111 423:61 424:403 413:56 412:28 433:150 422:52 421:9 411:0 434:194 432:56 401:14 410:0 400:0 122:28 123:83 114:444 113:150 131:14 121:0 130:0 112:83 111:28 103:142 120:0 104:444 102:56 323:103 324:369 312:20 313:78 333:226 321:7 322:38 311:7 331:56 332:57 320:14 301:0 310:0 314:222 302:0 523:0 512:0 511:0 534:333 522:0 533:0 500:0 300:0 230:0 022:0 021:0 013:42 030:0 012:42 004:750 003:250',
  '5c4e': '222:35 212:211 202:111 221:10 211:126 220:0 201:50 210:42 213:365 203:352 200:37 423:204 412:73 411:30 413:259 401:37 422:65 421:46 410:6 400:9 121:42 112:99 111:39 113:315 103:296 120:14 110:6 101:28 102:116 323:204 311:24 312:92 313:222 301:4 321:29 322:79 310:0 320:37 300:0 302:42 523:111 512:0 511:0 500:0 522:56 020:0 012:0 011:28 003:444 002:222',
  '5c2e': '211:48 201:21 210:33 200:16 202:56 412:0 411:0 400:0 401:0 410:0 111:0 110:14 101:33 102:111 100:0 311:31 312:0 300:0 301:12 310:0 512:500 511:167 500:0 302:500 212:500 010:0 002:500 001:83',
  '5c0e': '200:0 400:0 100:0 300:0 500:0 000:0',
  '6c8e': '324:93 333:13 323:33 334:35 343:0 313:13 332:0 322:0 312:0 314:35 303:0 224:18 232:0 234:50 223:11 242:0 231:0 233:16 222:0 213:148 221:0 212:0 220:0 226:0 215:184 225:87 214:120 204:51 024:56 032:0 040:0 022:0 014:0 030:0 016:0 006:0 230:0 216:0 424:51 434:19 422:15 444:0 432:0 420:0 412:0 410:0 426:0 414:75 436:0 402:0 433:8 423:71 435:79 413:25 421:0 411:0 425:152 624:56 635:83 623:0 646:0 634:0 622:0 612:0 611:0 600:0 335:77 321:0 325:0 311:0 124:37 133:0 125:333 132:0 141:0 122:0 114:222 131:0 123:33 115:0 130:0 116:0 121:0 113:0 105:0 331:0 315:154 524:37 535:48 523:33 534:0 522:0 545:0 533:0 521:0 512:0 511:0 510:0 525:333 513:0 536:333 501:0 320:0 326:0 636:0 610:0 023:0 031:0 015:83',
  '6c6e': '323:75 313:102 332:21 322:47 312:32 333:32 302:10 321:20 311:23 303:16 222:0 224:38 213:182 232:11 221:6 223:21 212:106 231:0 220:0 211:89 202:14 210:0 215:295 204:167 214:212 022:0 014:0 030:0 020:0 012:0 004:389 006:500 230:0 203:83 424:186 412:3 434:56 422:23 410:0 432:0 420:0 400:0 426:1000 414:67 402:11 423:101 413:30 433:60 421:25 411:2 401:0 624:21 612:0 635:417 623:10 611:0 634:56 622:0 600:0 324:113 310:0 314:119 301:0 122:60 114:125 131:0 123:139 115:583 130:0 120:0 112:16 104:208 121:39 113:108 105:750 111:56 103:56 331:0 320:0 524:10 512:63 535:500 523:42 511:28 534:229 522:10 510:0 533:0 521:56 500:0 525:250 513:148 501:0 315:438 325:313 425:205 216:500 636:1000 610:0 021:0 013:0 005:667',
  '6c4e': '322:6 312:33 302:6 321:12 311:7 301:0 310:0 222:15 211:8 213:202 202:11 221:0 210:4 212:63 220:0 200:0 204:139 020:0 012:19 004:361 010:0 002:83 201:21 214:208 203:167 424:139 412:12 400:0 422:40 410:0 420:0 414:125 402:15 423:111 411:4 413:61 401:0 421:35 624:222 612:19 600:0 623:111 611:0 622:0 313:118 300:0 303:37 120:0 112:47 104:444 121:0 113:204 110:0 102:33 111:26 103:100 101:0 323:37 320:0 524:167 512:21 500:0 523:44 511:13 522:22 510:0 521:0 513:130 501:0 314:333 610:0 011:0 003:306',
  '6c2e': '311:10 301:0 310:0 300:0 211:0 200:0 202:0 210:0 010:0 002:0 000:0 212:0 201:0 412:14 400:0 410:0 402:0 411:6 401:0 612:0 600:0 611:0 302:0 110:0 102:0 111:0 100:0 101:0 312:0 512:0 500:0 511:0 510:0 501:0 610:0 001:0',
  '6c0e': '300:0 200:0 000:0 400:0 600:0 100:0 500:0',
  '7c8e': '224:0 233:0 234:0 225:222 232:0 223:0 242:0 222:0 213:278 214:690 231:0 221:0 215:967 216:1000 226:1000 205:0 424:120 434:253 435:800 423:63 433:0 422:61 444:0 432:0 413:0 412:0 421:0 411:0 425:394 426:875 415:769 414:215 436:1000 403:0 624:200 635:500 623:0 646:0 634:167 622:0 612:0 611:0 625:667 613:0 636:1000 601:0 324:127 334:231 333:53 323:63 343:0 313:62 332:57 322:45 312:0 325:470 315:657 335:846 314:253 304:0 326:1000 331:0 321:0 316:1000 524:0 535:533 536:833 525:259 533:0 534:0 522:0 523:0 545:0 512:0 513:0 521:0 511:0 514:0 526:1000 502:0 124:222 132:0 133:0 123:44 141:0 131:0 115:708 114:222 122:0 125:667 116:1000 106:1000',
  '7c6e': '222:0 223:10 213:125 214:375 232:0 224:56 231:0 221:0 211:0 212:28 203:0 220:0 215:375 205:250 204:83 423:5 424:99 413:12 412:5 434:83 422:0 433:58 421:0 411:6 432:0 401:0 410:0 425:281 414:83 415:125 403:0 402:0 624:95 612:0 635:208 623:0 611:0 634:250 622:0 600:0 625:167 613:0 601:0 323:35 313:42 333:0 332:0 322:15 312:27 302:0 321:45 311:0 324:147 314:138 304:56 303:17 325:188 315:219 331:0 320:0 523:0 524:35 512:0 513:10 535:0 525:125 533:0 521:0 522:0 511:0 534:83 501:0 510:0 514:111 502:0 122:0 123:0 114:119 113:83 131:0 121:0 130:0 112:0 104:333 115:333 105:292',
  '7c4e': '221:0 211:17 212:135 213:241 203:22 222:0 220:0 210:0 201:0 202:0 204:0 423:74 412:9 411:0 413:29 401:0 422:23 421:0 410:0 400:0 414:0 402:11 403:56 624:56 612:14 600:0 623:97 611:0 622:56 613:0 601:0 322:17 312:13 302:9 321:0 311:0 301:0 310:0 313:19 303:83 323:83 314:0 320:0 523:0 511:0 512:0 513:93 501:0 524:0 521:0 522:0 510:0 500:0 502:0 121:0 112:21 111:0 113:0 103:153 120:0 102:56 104:167',
  '7c2e': '210:21 211:63 201:0 202:0 200:0 412:0 411:0 400:0 401:0 410:0 402:0 612:0 600:0 611:0 601:0 311:0 301:0 310:0 300:0 302:0 312:0 511:0 512:0 500:0 501:0 510:0 111:0 110:0 101:0 102:0',
  '7c0e': '200:0 400:0 600:0 300:0 500:0 100:0',
  '8c8e': '324:0 334:0 333:0 323:0 343:0 314:167 313:0 325:0 315:556 335:0 305:0 524:111 534:0 535:444 523:111 545:0 533:0 525:0 514:167 513:222 515:0 503:0 224:0 233:0 234:0 225:0 232:0 223:0 242:0 215:357 214:0 222:0 216:167 226:250 206:0 424:252 434:208 435:550 423:42 433:0 422:325 444:0 432:0 425:83 413:0 414:0 412:0 426:400 415:300 436:750 416:750 404:0 217:0 231:0 624:83 636:167 634:200 622:0 646:0 625:50 613:0 637:0 635:643 623:150 611:0 626:0 614:0 602:0 612:0 024:278 032:0 040:0 016:500 008:1000 420:0 428:1000 824:278 836:0 848:1000 812:0 800:0',
  '8c6e': '323:0 313:0 333:0 332:0 322:0 312:0 303:0 324:0 314:0 304:0 523:0 524:0 513:0 512:0 534:0 522:0 533:0 514:0 502:0 503:0 222:0 223:0 214:67 213:0 232:0 224:0 231:0 221:0 212:0 204:0 215:250 205:0 423:0 424:28 412:0 413:13 434:0 422:0 433:0 421:0 411:0 432:0 414:0 402:0 425:31 415:63 403:0 404:0 216:500 230:0 624:17 612:0 636:0 634:0 622:0 610:0 625:36 613:0 601:0 623:0 611:0 614:0 602:0 635:0 220:0 206:500 022:0 014:0 030:0 006:1000 410:0 420:0 426:500 416:1000 626:0 600:0 824:0 812:0 836:0 800:0',
  '8c4e': '322:0 312:0 302:0 321:0 311:0 313:0 303:0 523:0 512:0 511:0 513:0 501:0 522:0 502:0 221:0 212:0 211:0 213:0 203:0 222:0 220:0 202:0 204:0 423:0 411:0 412:0 413:33 401:0 422:12 421:0 410:0 402:0 414:167 403:0 214:0 424:0 420:0 624:0 612:0 600:0 622:0 610:0 613:0 601:0 611:0 602:0 623:0 210:0 020:0 012:0 004:667 400:0 404:0 614:0 824:222 812:0 800:0',
  '8c2e': '311:0 301:0 310:0 302:0 512:0 511:0 500:0 501:0 211:0 210:0 201:0 202:0 411:0 412:0 400:0 401:0 410:0 402:0 212:0 612:0 600:0 610:0 601:0 611:0 200:0 010:0 002:0 602:0 812:0 800:0',
  '8c0e': '300:0 500:0 200:0 400:0 600:0 000:1000 800:0',
};
const SUB7 = new Map();
for(const [cls, line] of Object.entries(SUB7_SRC))
  for(const it of line.split(' ')){ const [k, v] = it.split(':'); SUB7.set(cls + '|' + k.slice(0, 2) + '|' + k.slice(2), +v / 10); }
function sub7Of(cls, r){ return SUB7.get(cls + '|' + r.c + r.e + '|' + r.p) || 0; }
// mode 'sub7': switch when that rate is at least pct (every class);
// mode 'table': the ARM + pairs table of the three classes below
// mode 'custom': the (class, ARM, pairs) chosen by hand, as keys "4c4e|21|2"
function armSwitchOK(cls, r, mode, pct, set){
  if(mode === 'sub7') return sub7Of(cls, r) >= pct;
  if(mode === 'custom') return !!set && set.has(cls + '|' + r.c + r.e + '|' + r.p);
  const R = ARM_RULES[cls];
  if(!R) return true;                        // no rule for this class: not cut
  if(r.p >= R.all) return true;
  return (R.by[r.p] || []).includes('' + r.c + r.e);
}
function trigClass(T, side, a){
  const k = a + '|' + side + '|' + T.join(' ');
  let v = TRIG_CLS.get(k);
  if(v === undefined){
    const m = C.drm(C.applySeq(C.initState(), side ? T : C.invertSeq(T)), a);
    TRIG_CLS.set(k, v = m.c + 'c' + m.e + 'e');
  }
  return v;
}
function trigKeepsEO(T, side, x){
  const k = x + '|' + side + '|' + T.join(' ');
  let v = TRIG_EO.get(k);
  if(v === undefined) TRIG_EO.set(k, v = C.eoSolved(C.applySeq(C.initState(), side ? T : C.invertSeq(T)), x));
  return v;
}
function stages(nm, im, drAxis, trg, X0, waTrg){
  const perp = [0, 1, 2].filter(a => a !== drAxis);
  // only a half turn ON THE SAME AXIS can be pushed out of a stage (D' R2 L is a
  // four-move EO D' L plus a stray R2); rotateStage then writes it in that order
  const trim = (seq, pos, ax) => {
    let p = pos;
    while(p >= 2 && C.MOVE_AMT[seq[p - 2]] === 2 && C.FACE_AXIS[seq[p - 2][0]] === ax) p--;
    return p;
  };
  const at = (seq, ax, upto) => {
    const p = Math.max(0, lastQT(seq, ax, upto));
    return p ? trim(seq, p, ax) : 0;
  };
  const has = (ax) => lastQT(nm, ax) > 0 || lastQT(im, ax) > 0;
  const lastOffAxis = (seq, upto) => {
    for(let k = upto - 1; k >= 0; k--)
      if(C.FACE_AXIS[seq[k][0]] !== drAxis && C.MOVE_AMT[seq[k]] !== 2) return k + 1;
    return 0;
  };
  const stAt = X0 ? (i, j) =>
    S.compose(S.invert(C.applySeq(C.initState(), im.slice(0, j))),
              C.applySeq(X0, nm.slice(0, i))) : null;
  const cls = (p) => { const m = C.drm(stAt(p[0], p[1]), drAxis); return m.c + 'c' + m.e + 'e'; };

  const eo = {}, eoPos = {}, eoHas = {};
  for(const x of perp){
    eoPos[x] = [at(nm, x), at(im, x)];
    eo[x] = eoPos[x][0] + eoPos[x][1];
    eoHas[x] = has(x);
  }

  // the RZP boundary in front of a trigger cut at 'cut': the last quarter turn off the DR
  // axis before the trigger, so that only DR moves (DR-axis turns and half turns) come
  // between the RZP and the trigger.  The cube has to show the trigger's class there.
  // Without X0 the old letter reading is kept: last quarter turn on the trigger's axis.
  const rzpBefore = (cut, tax, want) => {
    if(!X0){
      const p = [Math.max(0, lastQT(nm, tax, cut[0])), Math.max(0, lastQT(im, tax, cut[1]))];
      return (p[0] + p[1] === 0) ? cut.slice() : p;
    }
    const q = [lastOffAxis(nm, cut[0]), lastOffAxis(im, cut[1])];
    return q;                               // its class is the trigger's (see trigClass)
  };

  // ---- ordinary (EDH) trigger -------------------------------------------------------
  const groups = triggerGroups(trg);
  const cands = [];
  for(const side of [0, 1]){
    const seq = side ? im : nm;
    for(const L of TRIGGER_LEN){
      if(L > seq.length) continue;
      const gs = groups.get(seq.slice(seq.length - L).join(' '));
      if(!gs) continue;
      const cut = side ? [nm.length, im.length - L] : [nm.length - L, im.length];
      const tax = C.FACE_AXIS[seq[seq.length - 1][0]];
      let want = null;
      if(X0){
        want = trigClass(seq.slice(seq.length - L), side, drAxis);
        if(!gs.some(g => TRIGGER_DRM[g] === want)) continue;
      }
      const p = rzpBefore(cut, tax, want);
      if(!p) continue;
      // the EO boundary on each perpendicular axis, read in front of the trigger: an
      // EO-breaking trigger (F D B2 D' F) turns the EO axis itself, so the EO is the
      // last quarter turn on that axis before the trigger, not the last one overall
      const eoAt = {};
      for(const x of perp) eoAt[x] = [at(nm, x, cut[0]), at(im, x, cut[1])];
      cands.push({ side, len: L, cut, rzpPos: p, rzp: p[0] + p[1], rzpAx: tax, cls: want, eoAt });
      if(!X0) break;                        // letters only: longest match on this side
    }
    if(!X0 && cands.length) break;         // letters only: normal side first
  }
  if(X0) cands.sort((u, v) => u.rzp - v.rzp || v.len - u.len);
  let rzp = -1, rzpAx = -1, rzpPos = [0, 0], trigger = 0;
  if(cands.length){
    const c = cands[0];
    rzp = c.rzp; rzpAx = c.rzpAx; rzpPos = c.rzpPos; trigger = c.len;
  } else if(X0){
    rzp = Infinity;                         // no trigger the cube agrees with: no RZP reading
  } else {
    for(const x of perp){
      const p = [at(nm, x), at(im, x)];
      const v = p[0] + p[1];
      if(v > rzp){ rzp = v; rzpAx = x; rzpPos = p; }
    }
  }

  // ---- wrong-axis ---------------------------------------------------------------
  // candidates: every wrong-axis trigger at the end of either side, plus "no trigger"
  // (only usable when the RZP stage is switched off).  The EO boundary is the last
  // quarter turn on the DR axis before the cut.
  const waOK = (p) => {
    if(!X0) return true;
    const s = stAt(p[0], p[1]);
    return W.isWAEO(s, drAxis) || W.isWAEO(S.invert(s), drAxis);
  };
  const waCands = [];
  for(const side of [0, 1]){
    const seq = side ? im : nm;
    for(const L of WA_LEN){
      if(L > seq.length || WA_SPELL_LEN.get(seq.slice(seq.length - L).join(' ')) !== L) continue;
      if(waTrg && !waTrg[WA_GROUP_OF.get(seq.slice(seq.length - L).join(' '))]) continue;
      const cut = side ? [nm.length, im.length - L] : [nm.length - L, im.length];
      const tax = C.FACE_AXIS[seq[seq.length - 1][0]];
      const grp = WA_GROUP_OF.get(seq.slice(seq.length - L).join(' '));
      let want = null, wp;
      if(X0){
        want = trigClass(seq.slice(seq.length - L), side, drAxis);
        if(want === '0c0e' || tax === drAxis) continue;
        // The wrong-axis RZP brings the DR-colour corners onto the faces of axis b, the
        // axis neither of the DR nor of the trigger's last move; the set-up to the trigger
        // turns b quarter turns and half turns only (Wrongaxis DR: <R2, L2, F, B, U2, D2>
        // for an F/B RZP).  So the RZP ends at the last quarter turn off axis b in front of
        // the trigger, and the cube there shows the trigger's wrong-axis RZP class.
        const bax = 3 - drAxis - tax;
        const offB = (q, upto) => { for(let k = upto; k > 0; k--)
          if(C.MOVE_AMT[q[k - 1]] !== 2 && C.FACE_AXIS[q[k - 1][0]] !== bax) return k; return 0; };
        wp = [offB(nm, cut[0]), offB(im, cut[1])];
      } else wp = rzpBefore(cut, tax, want);
      if(!wp) continue;
      // the wrong-axis EO: by default it ends at the last DR-axis quarter turn in front of
      // the trigger.  When the cube is not in wrong-axis EO there (it can be reached with
      // the other quarter turns, read on the other side's frame: R B // wrong-axis EO with
      // the rest on the inverse), the shortest boundary in front of the trigger where it
      // holds, and still holds where the RZP ends.
      let ep = [at(nm, drAxis, cut[0]), at(im, drAxis, cut[1])];
      if(X0 && !waOK(ep)){
        const qp = (q, upto) => { const o = [0]; for(let k = 1; k <= upto; k++) if(C.MOVE_AMT[q[k - 1]] !== 2) o.push(k); return o; };
        const cs = [];
        for(const i of qp(nm, cut[0])) for(const j of qp(im, cut[1])) cs.push([i, j]);
        cs.sort((u, v) => (u[0] + u[1]) - (v[0] + v[1]));
        ep = null;
        for(const c of cs){ if(!waOK(c)) continue;
          if(!waOK([Math.max(wp[0], c[0]), Math.max(wp[1], c[1])])) continue;
          ep = c; break; }
        if(!ep) continue;
      }
      if(!waOK(ep)) continue;
      // the RZP cannot end before the wrong-axis EO
      wp = [Math.max(wp[0], ep[0]), Math.max(wp[1], ep[1])];
      if(X0){
        const sR = stAt(wp[0], wp[1]), k = W.waRZP(side ? S.invert(sR) : sR, drAxis, 3 - drAxis - tax);
        const ex = WA_RZP_CLS[grp];
        if(!ex || k.c !== ex[0] || k.e !== ex[1] || k.fs !== ex[2]) continue;
      }
      waCands.push({ side, len: L, cut, waPos: ep, wa: ep[0] + ep[1], grp, tax,
                     wrzpPos: wp, wrzp: wp[0] + wp[1], cls: want });
      if(!X0) break;
    }
    if(!X0 && waCands.length) break;
  }
  waCands.sort((u, v) => (u.wrzp - v.wrzp) || (u.wa - v.wa));
  const waFull = [at(nm, drAxis), at(im, drAxis)];
  const waNoTrg = waOK(waFull) ? { len: 0, cut: [nm.length, im.length], waPos: waFull,
                                   wa: waFull[0] + waFull[1] } : null;
  const w0 = waCands[0];
  const waPos = w0 ? w0.waPos : waFull;
  return { eo, eoPos, eoHas,
           wa: waPos[0] + waPos[1], waPos, waHas: has(drAxis),
           waCands, waNoTrg,
           wrzp: w0 ? w0.wrzp : -1, wrzpPos: w0 ? w0.wrzpPos : [0, 0],
           rzp, rzpAx, rzpPos, cands, trigger,
           total: nm.length + im.length };
}

const LIMITS = { eo:4, rzp:5, dr:11, waEo:2, waRzp:3,
                        nissEO:true, rzpBefore:true, rzpBeforeBy:'all', rzpBeforeLen:3, rzpBeforeN:50, rzpDuring:false, triggers:null, armSw:false, armMode:'sub7', armPct:30,
                        pairEO:false, pairEOMax:4, useRZP:true,
                        eoFree:false, efEom:2, efRzp:3, efTrg:null,
                        edh:true, wrongAxis:true };

function route(nm, im, drAxis, lim, X0){
  let L = Object.assign({}, LIMITS, lim || {});
  const perp = [0, 1, 2].filter(a => a !== drAxis);
  const total = nm.length + im.length;
  if(total > L.dr) return null;
  // Move limits are either running totals (the RZP ends by move N of the whole solution)
  // or per step (the RZP itself takes at most N moves, the DR step after it at most M).
  // The RZP and the DR are switched separately (L.stepR, L.stepD; L.step sets both).
  // Per step, L.rzpS / L.waRzpS / L.efRzpS / L.drS hold the step limits and L.dr is only
  // the overall cap (the deepest search, or the HTR subset's own limit).
  const SR = !!(L.stepR || L.step), SD = !!(L.stepD || L.step);
  // wrong-axis and EO-free count their RZP on their own switches (the EDH one by default)
  const SW = L.stepW != null ? !!L.stepW : SR, SF = L.stepF != null ? !!L.stepF : SR;
  const rzpFits = (e2, mt, tot, stp, sw = SR) => sw ? mt - e2 <= stp : mt <= tot;
  const drFits = mt => !SD || total - mt <= L.drS;
  const st = stages(nm, im, drAxis, L.triggers, X0, L.waTrg);
  // "NISS EO" allows the EO stage to use both sides;  "NISS RZP" allows the RZP stage to.
  // Turning one off means that stage must live entirely on a single side.
  // A stage spans one side only when it adds moves to just one of the two.
  const oneSided = (from, to) =>
    (to[0] - from[0] === 0) || (to[1] - from[1] === 0);
  // "before step": the RZP may open on the side the EO did not finish on.
  // "during step": the RZP may itself switch sides part-way through.
  const rzpOK = (ep, mp) => {
    const dn = mp[0] - ep[0], di = mp[1] - ep[1];
    if(dn && di) return L.rzpDuring;          // uses both sides -> a switch inside the step
    if(!dn && !di) return true;               // zero-move RZP
    // which side did the EO end on?  the one that has any moves at all.  An EO that uses
    // both sides may have finished on either, so the RZP is not a switch either way.
    if(ep[0] && ep[1]) return true;
    const eoSide = ep[0] ? 'n' : ep[1] ? 'i' : null;
    const rzpSide = dn ? 'n' : 'i';
    if(eoSide && eoSide !== rzpSide) return beforeOn(L, ep[0] + ep[1], eoCnt);
    return true;
  };
  // the scramble's EOs within the EO limits, for 'before step by EO count'
  const eoCnt = () => X0 ? eoCount(X0, { kind: 'eo', max: L.eo, niss: L.nissEO, pair: L.pairEO ? L.pairEOMax : 0 }) : 0;
  // An EO that finishes on the two opposite faces of its own axis (F B, R L, U D) can be
  // given its own budget; when that option is off it just uses the ordinary EO limit.
  const pairEnd = (seq, ax) => {
    if(seq.length < 2) return false;
    const p = seq[seq.length - 2], q = seq[seq.length - 1];
    return C.FACE_AXIS[p[0]] === ax && C.FACE_AXIS[q[0]] === ax
        && OPP[p[0]] === q[0] && C.MOVE_AMT[p] !== 2 && C.MOVE_AMT[q] !== 2;
  };
  const eoBudget = (x, ep) => {
    if(!L.pairEO) return L.eo;
    const tail = ep[0] ? nm.slice(0, ep[0]) : im.slice(0, ep[1]);
    return pairEnd(tail, x) ? L.pairEOMax : L.eo;
  };
  let eoAx = null, eoAt = Infinity;
  // tie-break runs FB -> RL -> UD, so the later axis index wins an equal move count
  for(const x of [...perp].reverse())
    if(st.eoHas[x] && st.eo[x] < eoAt){ eoAt = st.eo[x]; eoAx = x; }
  // the RZP never starts before the EO ended on the same side, so clamp first and judge
  // the limit on the clamped total - otherwise the printed count can exceed the setting
  const midPos = p => [Math.max(p[0], st.rzpPos[0]), Math.max(p[1], st.rzpPos[1])];
  const midTotal = p => { const m = midPos(p); return m[0] + m[1]; };
  // every limit counts from the scramble, so the RZP bound is the cumulative move count,
  // not the number of moves spent inside the RZP stage
  // With the RZP stage switched off the solution is read as EO then DR: every DR that
  // follows an EO inside the limit counts, with no trigger or RZP position involved.
  // EO-free: the DR is built straight from an EO-XsYd state.  The trigger itself is not
  // matched as a string - a row is identified by the EO label PAIR the cube shows at the
  // RZP, which is what the table keys on.  EOM is not NISS invariant, so both sides are
  // read from the actual state rather than from the move letters.
  if(L.eoFree && X0){
    const perp2 = [0, 1, 2].filter(x => x !== drAxis);
    const total = nm.length + im.length;
    const stateAt = (i, j) =>
      S.compose(S.invert(C.applySeq(C.initState(), im.slice(0, j))),
                C.applySeq(X0, nm.slice(0, i)));
    // The trigger sits at the end; between the RZP and the trigger only DR moves may
    // appear, so the RZP is the last quarter turn off the DR axis before the trigger.
    // Try each trigger length and keep the first whose label pair names a table row - a
    // row whose triggers (one of them, as written in the table, in any orientation) are
    // the moves the side really ends with, and that is turned on in the settings.  The
    // cube alone is not enough: another ending can leave the same labels and class.
    const lastOff = (seq, upto) => {
      for(let k = upto - 1; k >= 0; k--){
        const m = seq[k];
        if(C.FACE_AXIS[m[0]] !== drAxis && C.MOVE_AMT[m] !== 2) return k + 1;
      }
      return 0;
    };
    // The trigger closes the side that is played last; either side may carry it.  The
    // labels are read on that side's own cube (the inverse side sees the inverse state),
    // since the EO label pair is not NISS invariant (the RZP class itself is).
    let found = null;
    for(let tl = 4; tl >= 1 && !found; tl--)
      for(const side of [0, 1]){
        if(found) break;
        const endN = nm.length, endI = im.length;
        if((side ? endI : endN) < tl) continue;
        const cutN = side ? endN : endN - tl, cutI = side ? endI - tl : endI;
        const only = EOFREE_ROWS_OF.get((side ? im.slice(cutI) : nm.slice(cutN)).join(' '));
        if(!only) continue;
        const pos = [lastOff(nm, cutN), lastOff(im, cutI)];
        if(pos[0] + pos[1] >= total) continue;
        const sAt = stateAt(pos[0], pos[1]), sT = side ? S.invert(sAt) : sAt;
        const lab = [eomLabel(sT, perp2[0], drAxis), eomLabel(sT, perp2[1], drAxis)];
        // the whole RZP class, fs and fd included (both NISS and axis invariant)
        const m = C.drm(sAt, drAxis);
        const ri = eofreeRow(lab[0], lab[1], L.efTrg, m.c + 'c' + m.e + 'e ' + efFsFd(sAt, drAxis), only);
        if(ri >= 0) found = { row: EOFREE[ri], pos, len: pos[0] + pos[1], side, lab };
      }
    if(found && (SF || found.len <= L.efRzp) && drFits(found.len)){
      // The EOM is the EO-XsYd of one of the two axes off the DR axis.  The moves from the
      // EOM to the RZP are that axis's EO moves, which leave its label as it is, so the EOM
      // ends - like an EO - at the last quarter turn on that axis before the RZP, on each
      // side.  Either axis can carry it (the trigger's FB-side label or its RL-side label,
      // as the table lists them); the cheaper one is taken.  The label is checked on the
      // cube at that point, read on either side's cube, and the one that matches is printed.
      const lastQ = (seq, x, upto) => {
        for(let k = upto - 1; k >= 0; k--){
          const mv = seq[k];
          if(C.FACE_AXIS[mv[0]] === x && C.MOVE_AMT[mv] !== 2) return k + 1;
        }
        return 0;
      };
      const sR = stateAt(found.pos[0], found.pos[1]);
      let ep = null, eoLab = null, eoAx = -1;
      for(let k = 0; k < 2; k++){
        const x = perp2[k];
        const q = [lastQ(nm, x, found.pos[0]), lastQ(im, x, found.pos[1])];
        const sq = stateAt(q[0], q[1]);
        // the same label at the EOM and at the RZP, on one side's cube (the trigger's
        // side first): an EO move of that axis on the other side would change it there
        let lab = null;
        for(const inv of found.side ? [true, false] : [false, true]){
          const a = eomLabel(inv ? S.invert(sq) : sq, x, drAxis);
          if(a === eomLabel(inv ? S.invert(sR) : sR, x, drAxis)){ lab = a; break; }
        }
        if(lab == null) continue;
        if(!ep || q[0] + q[1] < ep[0] + ep[1]){ ep = q; eoLab = lab; eoAx = x; }
      }
      if(ep && ep[0] + ep[1] <= L.efEom
         && (!SF || found.len - (ep[0] + ep[1]) <= L.efRzpS))
        return { kind:'EO-free', eoAxis:drAxis, eo:ep[0] + ep[1], eoPos:ep, eomLab:eoLab, eomAx:eoAx,
                 mid:found.len, midPos:found.pos,
                 st, eoFree:found.row };
    }
  }
  // Once a stage axis is picked, the solution is rewritten so that the stage really does
  // end where it is counted to end (rotateStage), and the boundaries are read again from
  // the rewritten form.  Without this the printed EO can show a stray half turn and leave
  // out the quarter turn that actually solves the EO.
  // With the scramble known an axis with no quarter turn at all is still an EO axis: the
  // EO was already there (0 moves).  Every axis is tried, cheapest EO first, ties FB -> RL
  // -> UD, and the EO boundary is checked on the cube.
  const eoOK = (v, p, x) => !X0 || C.eoSolved(
    S.compose(S.invert(C.applySeq(C.initState(), v.im.slice(0, p[1]))),
              C.applySeq(X0, v.nm.slice(0, p[0]))), x);
  const forAxis = (ax, cut) => {
    const nm2 = rotateStage(nm, ax, cut ? cut[0] : undefined);
    const im2 = rotateStage(im, ax, cut ? cut[1] : undefined);
    const st2 = (nm2 === nm && im2 === im) ? st : stages(nm2, im2, drAxis, L.triggers, X0, L.waTrg);
    return { nm: nm2, im: im2, st: st2, end: [nm2.length, im2.length] };
  };
  // the class the cube shows at a boundary (null without the scramble state)
  const clsAt = (v, p) => {
    if(!X0) return null;
    const s = S.compose(S.invert(C.applySeq(C.initState(), v.im.slice(0, p[1]))),
                        C.applySeq(X0, v.nm.slice(0, p[0])));
    const m = C.drm(s, drAxis);
    return m.c + 'c' + m.e + 'e';
  };
  // the wrong-axis candidate with the same trigger cut, read again after the rewrite
  const waAgain = (v, c) => c.len
    ? v.st.waCands.find(d => d.side === c.side && d.len === c.len) || null
    : v.st.waNoTrg;
  // EO -> AR -> DR (AR, also called JZP: from it the DR is reached with quarter turns on
  // the third axis t only, and half turns).  Read on its own (the page asks for it with the
  // other routes off): the EO ends at its axis's last quarter turn, the AR at each side's
  // last quarter turn on the DR axis (a DR-axis half turn just before it goes after it,
  // U2 D -> D U2), and the DR step after it - quarter turns on t and half turns only - lives
  // on one side.  The AR itself follows from those moves (t quarter turns and half turns
  // keep "no DR-colour sticker on a t face" and "no DR-slice edge in the t slice"); it is
  // checked on the cube anyway.  NISS: before step (the AR opens on the other side from the
  // EO) and during step (the AR uses both sides), as for the RZP.
  if(L.ar && X0){
    const lq = (seq, ax) => { for(let k = seq.length - 1; k >= 0; k--){ const m = seq[k];
        if(C.FACE_AXIS[m[0]] === ax && C.MOVE_AMT[m] !== 2) return k + 1; } return 0; };
    const arOK = (ep, mp) => {
      const dn = mp[0] - ep[0], di = mp[1] - ep[1];
      if(dn && di) return !!L.arDuring;
      if(!dn && !di) return true;
      if(ep[0] && ep[1]) return true;
      const eoSide = ep[0] ? 'n' : ep[1] ? 'i' : null, arSide = dn ? 'n' : 'i';
      return !(eoSide && eoSide !== arSide) || L.arBefore !== false;
    };
    let best = null;
    for(const x of perp){
      const v = forAxis(x), ep = v.st.eoPos[x], e2 = ep[0] + ep[1];
      if(e2 > eoBudget(x, ep) || !(L.nissEO || oneSided([0,0], ep)) || !eoOK(v, ep, x)) continue;
      const nm2 = rotateStage(v.nm, drAxis), im2 = rotateStage(v.im, drAxis);
      const ap = [Math.max(ep[0], lq(nm2, drAxis)), Math.max(ep[1], lq(im2, drAxis))], at = ap[0] + ap[1];
      if(!(L.arStep !== false ? at - e2 <= (L.arS ?? 2) : at <= (L.arMax ?? 6))) continue;
      if(!drFits(at) || !arOK(ep, ap) || !oneSided(ap, [nm2.length, im2.length])) continue;
      const sA = S.compose(S.invert(C.applySeq(C.initState(), im2.slice(0, ap[1]))), C.applySeq(X0, nm2.slice(0, ap[0])));
      const a = C.arm(sA, drAxis, 3 - drAxis - x);
      if(a.c || a.e || !C.eoSolved(sA, x)) continue;
      if(!best || e2 < best.eo || (e2 === best.eo && (at < best.mid || (at === best.mid && x > best.eoAxis))))
        best = { kind:'EO->AR', eoAxis:x, eo:e2, eoPos:ep, mid:at, midPos:ap,
                 st: (nm2 === v.nm && im2 === v.im) ? v.st : stages(nm2, im2, drAxis, L.triggers, X0, L.waTrg),
                 nm:nm2, im:im2, ar:true };
    }
    if(best) return best;
  }
  if(!L.useRZP){
    if(L.edh && X0){
      const axes = [...perp].reverse().sort((p, q) => st.eo[p] - st.eo[q]);
      for(const x of axes){
        if(st.eo[x] > eoBudget(x, st.eoPos[x])) continue;
        const v = forAxis(x), ep = v.st.eoPos[x], e2 = ep[0] + ep[1];
        // no x quarter turn follows ep, so the EO the DR ends with is already there
        if(e2 <= eoBudget(x, ep) && (L.nissEO || oneSided([0,0], ep))
           && drFits(e2))
          return { kind:'EO->DR', eoAxis:x, eo:e2, eoPos:ep,
                   mid:e2, midPos:ep, st:v.st, nm:v.nm, im:v.im, noRzp:true };
      }
    } else if(L.edh && eoAx !== null && eoAt <= eoBudget(eoAx, st.eoPos[eoAx])){
      const v = forAxis(eoAx), ep = v.st.eoPos[eoAx], e2 = ep[0] + ep[1];
      if((L.nissEO || oneSided([0,0], ep)) && drFits(e2))
        return { kind:'EO->DR', eoAxis:eoAx, eo:e2, eoPos:ep,
                 mid:e2, midPos:ep, st:v.st, nm:v.nm, im:v.im, noRzp:true };
    }
    // the RZP switch belongs to the EO branch: wrong-axis keeps its own RZP
    L = { ...L, edh: false };
  }
  if(L.edh && X0){
    // every (EO axis, trigger) pair the cube agrees with; the best reading is the shortest
    // EO, then the shortest RZP, then the axis order FB -> RL -> UD
    let best = null;
    for(const x of perp) for(const c of st.cands){
      if(c.eoAt[x][0] + c.eoAt[x][1] > L.eo && !L.pairEO) continue;
      const v = forAxis(x, c.cut);
      const c2 = v.st.cands.find(d => d.side === c.side && d.len === c.len);
      if(!c2) continue;
      const ep = c2.eoAt[x], e2 = ep[0] + ep[1];
      if(e2 > eoBudget(x, ep) || !(L.nissEO || oneSided([0,0], ep))) continue;
      const mp = [Math.max(ep[0], c2.rzpPos[0]), Math.max(ep[1], c2.rzpPos[1])];
      const mt = mp[0] + mp[1];
      if(mt < e2 || !rzpFits(e2, mt, L.rzp, L.rzpS) || !drFits(mt)
         || !rzpOK(ep, mp) || !oneSided(mp, v.end)) continue;
      // the class at the RZP boundary is the trigger's, and the EO there is settled by the
      // trigger alone (see trigClass / trigKeepsEO)
      const okEO = trigKeepsEO((c2.side ? v.im : v.nm).slice(-c2.len), c2.side, x);
      if(!okEO) continue;
      // ARM + pairs: an RZP finished on one side and turned into the DR on the other is a
      // switch; keep it only when the state on the new side passes the rule of its class
      if(L.armSw){
        const dn = mp[0] - ep[0], di = mp[1] - ep[1];
        const rzSide = dn && di ? null : dn ? 0 : di ? 1
                     : (ep[0] && !ep[1]) ? 0 : (ep[1] && !ep[0]) ? 1 : null;
        const drSide = c2.side ? 1 : 0;
        if(rzSide !== null && rzSide !== drSide){
          const sN = S.compose(S.invert(C.applySeq(C.initState(), v.im.slice(0, mp[1]))),
                               C.applySeq(X0, v.nm.slice(0, mp[0])));
          const sw = drSide ? S.invert(sN) : sN;
          if(L.armMode === 'custom' && !L.__armSet) L.__armSet = new Set(L.armSet || []);
          if(!armSwitchOK(c2.cls, armPairs(sw, drAxis, x), L.armMode || 'sub7', L.armPct != null ? L.armPct : 30, L.__armSet)) continue;
        }
      }
      const better = !best || e2 < best.eo || (e2 === best.eo && (mt < best.mid
                   || (mt === best.mid && x > best.eoAxis)));
      if(better) best = { kind:'EO->RZP', eoAxis:x, eo:e2, eoPos:ep, mid:mt, midPos:mp,
                          st:v.st, nm:v.nm, im:v.im };
    }
    if(best) return best;
  } else if(L.edh && eoAx !== null && eoAt <= eoBudget(eoAx, st.eoPos[eoAx])){
    const v = forAxis(eoAx), ep = v.st.eoPos[eoAx], e2 = ep[0] + ep[1];
    if(e2 <= eoBudget(eoAx, ep) && (L.nissEO || oneSided([0,0], ep))){
      // every trigger reading the cube agrees with, shortest RZP first
      const cs = X0 ? v.st.cands
                    : [{ rzpPos: v.st.rzpPos, cls: null }];
      for(const c of cs){
        const mp = [Math.max(ep[0], c.rzpPos[0]), Math.max(ep[1], c.rzpPos[1])];
        const mt = mp[0] + mp[1];
        // the DR stage itself never switches sides: once the RZP is settled the rest of
        // the solution has to live on one side, otherwise the RZP was not really finished
        if(mt >= e2 && rzpFits(e2, mt, L.rzp, L.rzpS) && drFits(mt)
           && rzpOK(ep, mp) && oneSided(mp, v.end)
           && (!c.cls || clsAt(v, mp) === c.cls))
          return { kind:'EO->RZP', eoAxis:eoAx, eo:e2, eoPos:ep, mid:mt, midPos:mp,
                   st:v.st, nm:v.nm, im:v.im };
      }
    }
  }
  // a wrong-axis EO of zero moves is legitimate: the scramble may already have it, in
  // which case there is simply no quarter turn on the DR axis to point at
  // with the wrong-axis RZP off: wrong-axis EO -> DR, the EO ending at the solution's last
  // quarter turn on the DR axis (no trigger), as the EO branch reads EO -> DR
  if(L.wrongAxis && L.waUseRZP === false){
    const v = forAxis(drAxis), c2 = v.st.waNoTrg;
    if(c2){
      const ep = c2.waPos, e2 = ep[0] + ep[1];
      if(e2 <= L.waEo && drFits(e2) && (L.nissEO || oneSided([0,0], ep)))
        return { kind:'wrong-axis EO->DR', eoAxis:drAxis, eo:e2, eoPos:ep,
                 mid:e2, midPos:ep, st:v.st, nm:v.nm, im:v.im, noRzp:true };
    }
  } else if(L.wrongAxis){
    for(const c of st.waCands){
      if(c.wa > L.waEo) continue;
      let v = forAxis(drAxis, c.cut), c2 = waAgain(v, c);
      if(!c2) continue;
      // half turns on the trigger's axis right before the RZP's last quarter turn belong to
      // the set-up after it (R2 F2 B -> R2 B F2): write them there and read again
      if(c2.tax != null){
        const nm2 = rotateStage(v.nm, c2.tax, c2.wrzpPos[0]), im2 = rotateStage(v.im, c2.tax, c2.wrzpPos[1]);
        if(nm2 !== v.nm || im2 !== v.im){
          const st2 = stages(nm2, im2, drAxis, L.triggers, X0, L.waTrg);
          const c3 = st2.waCands.find(d => d.side === c.side && d.len === c.len);
          if(c3){ v = { nm: nm2, im: im2, st: st2, end: [nm2.length, im2.length] }; c2 = c3; }
        }
      }
      const ep = c2.waPos, e2 = ep[0] + ep[1];
      const mp = [Math.max(ep[0], c2.wrzpPos[0]), Math.max(ep[1], c2.wrzpPos[1])];
      const mt = mp[0] + mp[1];
      if(e2 <= L.waEo && mt >= e2 && rzpFits(e2, mt, L.waRzp, L.waRzpS, SW) && drFits(mt)
         && (L.nissEO || oneSided([0,0], ep)) && rzpOK(ep, mp) && oneSided(mp, v.end)
         )
        return { kind:'wrong-axis EO->RZP', eoAxis:drAxis, eo:e2, eoPos:ep,
                 mid:mt, midPos:mp, st:v.st, nm:v.nm, im:v.im, waGrp: c2.grp };
    }
  }
  return null;
}

// optimal finish from the DR state, using the existing phase-2 solver
function finish(node, drAxis, S){
  const r = S.solveFinish(S.toDomino(node, drAxis), 1);
  if(r.len < 0) return null;
  return S.fromDomino(r.sols[0], drAxis);
}

function describe(nm, im, drAxis, lim, htr, X0){
  const r = route(nm, im, drAxis, lim, X0);
  if(!r) return null;
  // the route may have rewritten the solution so each stage ends where it is counted to
  const NM = r.nm || nm, IM = r.im || im;
  // The RZP line is named by the DR class the cube is standing in at that point, read off
  // the actual state rather than off the trigger table: it comes out the same (a trigger
  // leads from its own class to the DR) and it still has an answer when no trigger was
  // matched.  The class is NISS invariant, so the composed state is the right thing to
  // read it from.
  const drmAt = (mp) => {
    if(!X0) return null;
    const st = S.compose(S.invert(C.applySeq(C.initState(), IM.slice(0, mp[1]))),
                         C.applySeq(X0, NM.slice(0, mp[0])));
    const m = C.drm(st, drAxis);
    return 'DR-' + m.c + 'c' + m.e + 'e';
  };
  const seg = (a, b) => {
    const n = NM.slice(a[0], b[0]).join(' ');
    const i = IM.slice(a[1], b[1]).join(' ');
    return [n, i ? '(' + i + ')' : ''].filter(Boolean).join(' ') || '.';
  };
  // a later stage never starts before an earlier one ended on the same side, otherwise the
  // slices overlap and the same moves are printed twice
  const midPos = r.midPos;
  const end = [NM.length, IM.length];
  return {
    kind: r.kind, eoAxis: AX[r.eoAxis], nm: NM, im: IM,
    lines: r.eoFree
      ? [
          [seg([0,0], r.eoPos), 'EO-' + r.eomLab + (r.eomAx >= 0 ? ' (' + AX[r.eomAx] + ')' : ''), r.eo],
          [seg(r.eoPos, midPos), 'DR-' + efFull(r.eoFree.rzp), r.mid],
          [seg(midPos, end), 'DR (' + AX[drAxis] + (htr ? ', ' + htr : '') + ')', r.st.total],
        ]
      : r.ar
      ? [
          [seg([0,0], r.eoPos), 'EO (' + AX[r.eoAxis] + ')', r.eo],
          // the AR line with the DR class the cube shows there (named JZP in Settings > Names)
          [seg(r.eoPos, midPos), 'AR' + (drmAt(midPos) ? ' ' + drmAt(midPos) : ''), r.mid],
          [seg(midPos, end), 'DR (' + AX[drAxis] + (htr ? ', ' + htr : '') + ')', r.st.total],
        ]
      : r.noRzp
      ? [
          [seg([0,0], r.eoPos),
           (r.kind.startsWith('wrong') ? 'wrong-axis EO' : 'EO') + ' (' + AX[r.eoAxis] + ')', r.eo],
          [seg(r.eoPos, end), 'DR (' + AX[drAxis] + (htr ? ', ' + htr : '') + ')', r.st.total],
        ]
      : [
          [seg([0,0], r.eoPos),
           (r.kind.startsWith('wrong') ? 'wrong-axis EO' : 'EO') + ' (' + AX[r.eoAxis] + ')', r.eo],
          // a wrong-axis RZP is named by its wrong-axis class (corners on the b faces, checked
          // when the reading was made), not by the cube's DR class on the DR axis
          [seg(r.eoPos, midPos), r.waGrp != null && WA_GROUPS[r.waGrp] ? WA_GROUPS[r.waGrp].rzp
             : (drmAt(midPos) || 'RZP'), r.mid],
          [seg(midPos, end), 'DR (' + AX[drAxis] + (htr ? ', ' + htr : '') + ')', r.st.total],
        ],
  };
}
//{ AX };



const GOALS = [
  { id:'DR',    label:'DR',        def:11, max:14 },
  { id:'fe1s',  label:'DR-1s',     def:7,  max:10 },
  { id:'fe2s',  label:'DR-2s',     def:5,  max:10 },
  { id:'fe3s',  label:'DR-3s',     def:5,  max:10 },
  { id:'pseudo',label:'pseudo DR', def:9,  max:11 },
  { id:'0c2e',  label:'DR-0c2e',   def:6,  max:9 },
  { id:'0c4e',  label:'DR-0c4e',   def:6,  max:9 },
  { id:'0c8e',  label:'DR-0c8e',   def:5,  max:9 },
];

// ---- per-HTR-subset move limits ---------------------------------------------------
// A DR is only kept when its own subset allows its length.  The limit is cumulative
// from the scramble, like every other limit here.  Keys are either a bare subset name
// or a name with an edge count ('4a1,4e'), the latter overriding the former.
const SUBSETS = ['0c0','0c3','0c4','2c3','2c4','2c5',
                 '4a1','4a2','4a3','4a4','4b2','4b3','4b4','4b5'];
const SUB_EDGES = [0, 2, 4, 6, 8];
const SUB_DEF = {
  '0c0':11, '0c3':10, '0c4':10,
  '2c3':11, '2c4':10, '2c5':9,
  '4a1':11, '4a2':11, '4a3':11, '4a4':10,
  '4b2':11, '4b3':11, '4b4':10, '4b5':9,
  '4a1,4e':12,
};
const SUB_MAX = 13;                      // highest value the sliders offer
// limit that applies to one result
function subLimit(lim, name, edges){
  if(!lim || !name) return Infinity;
  const k = lim[name + ',' + edges + 'e'];
  if(k != null) return k;
  return lim[name] != null ? lim[name] : Infinity;
}
// deepest length any variant of this subset may reach, which is what the corner gate
// has to go by - the gate only sees corners, so an edge override still opens the subset
function subCeil(lim, name){
  let m = lim[name] != null ? lim[name] : -Infinity;
  for(const e of SUB_EDGES){
    const v = lim[name + ',' + e + 'e'];
    if(v != null && v > m) m = v;
  }
  return m;
}


// canonical written form:  normal moves, then the inverse side in brackets
function fmt(x){
  const n = x.nm.length ? x.nm.join(' ') : '';
  const i = x.im.length ? '(' + x.im.join(' ') + ')' : '';
  return [n, i].filter(Boolean).join(' ') || '.';
}

// Attach the stage breakdown and the optimal finish to every DR result that can be read.
// The optimal finish depends only on the DR state, not on any stage setting, so cache it
// on the node: re-reading a stored search under new limits then costs almost nothing.
// ---- pseudo DR: reading from an EO, and the shortest finish ----------------------
// A pseudo DR on colour axis a with layer L lies in  DR_a . g . G_L , where g is the layer's
// generator and G_L the group that keeps the layer (quarter turns on L, every half turn).
// So it is finished in three parts: moves of G_L, a bridge that undoes a sign pattern of g,
// and an optimal DR finish.  Every pseudo DR starts on a bridge already (the coordinate of
// the state is one of the bridge targets), and a few G_L moves in front open up other DR
// states whose finish can be shorter - that is what the first part is searched for.
//
// The search runs on the finish length: every candidate DR state is tried with a cap equal
// to the length still allowed, so the phase-2 solver never runs deeper than it has to.
// No slack is left for a cancellation between the bridge and the finish: a merged move is
// the same solution as another sign pattern of the bridge, which is enumerated anyway.
const PS_FRAME = {};
function psFrame(a, Labs){
  const key = a + '|' + Labs;
  if(PS_FRAME[key]) return PS_FRAME[key];
  // the generators are written in the UD frame and rotGen swaps UD with the colour axis,
  // so the layer index goes through the same swap
  const L = a === 0 ? Labs : (a === 1 ? [1,0,2][Labs] : [2,1,0][Labs]);
  const mv0 = [];
  for(const f of FACES3[L]) mv0.push(f, f + '2', f + "'");
  for(const f of ['U','R','F','D','L','B']) if(!FACES3[L].includes(f)) mv0.push(f + '2');
  const mv = a === 0 ? mv0 : mv0.map(m => rotGen([m], a)[0]);
  const gen = C.parseScramble(PSEUDO_GEN[L]);
  const g = a === 0 ? gen : rotGen(gen, a);
  // target coordinate -> the bridges that turn a state with that coordinate into a DR
  const target = new Map();
  for(let mask = 0; mask < (1 << g.length); mask++){
    const v = g.map((m, i) => (mask >> i & 1) ? C.invertSeq([m])[0] : m);
    const k = coordOf(C.applySeq(C.initState(), v), a).join(',');
    if(!target.has(k)) target.set(k, []);
    target.get(k).push(C.invertSeq(v));
  }
  const mvIdx = mv.map(m => MOVES.indexOf(m));
  // distance to the nearest bridge target on two coordinate pairs, under G_L only
  const { eoT, coT, cbT } = tables(a);
  const bfs = (nA, nB, tA, tB, seeds) => {
    const N = nA * nB, d = new Uint8Array(N).fill(255), q = new Int32Array(N);
    let h = 0, t = 0;
    for(const x of seeds) if(d[x] === 255){ d[x] = 0; q[t++] = x; }
    while(h < t){ const x = q[h++], A = (x / nB) | 0, B = x % nB, nd = d[x] + 1;
      for(const i of mvIdx){ const y = tA[i][A] * nB + tB[i][B];
        if(d[y] === 255){ d[y] = nd; q[t++] = y; } } }
    return d;
  };
  const tg = [...target.keys()].map(x => x.split(',').map(Number));
  const EB = bfs(2048, 495, eoT, cbT, tg.map(([e, , b]) => e * 495 + b));
  const CB = bfs(2187, 495, coT, cbT, tg.map(([, c, b]) => c * 495 + b));
  return (PS_FRAME[key] = { mvIdx, target, EB, CB });
}
const BRIDGE_ST = new Map();
function bridgeState(q){
  const k = q.join(' ');
  let v = BRIDGE_ST.get(k);
  if(!v){ v = C.applySeq(C.initState(), q); BRIDGE_ST.set(k, v); }
  return v;
}
// shortest finish from a pseudo DR state, the first part searched up to K moves.
// capF is the longest finish worth finding (a shorter route already exists otherwise).
// A pseudo DR finish is all on the normal side: the HTR ends at its last quarter turn
// (only half turns follow), for the "Split the finish at HTR" option.
function htrSplit(fin){
  let q = 0; for(let k = fin.length - 1; k >= 0; k--) if(C.MOVE_AMT[fin[k]] !== 2){ q = k + 1; break; }
  return { htrText: fin.slice(0, q).join(' ') || '.', restText: fin.slice(q).join(' ') || '.', htrMoves: q };
}
// The finish after a pseudo DR's DR, written like the other families': the same optimal
// length, with the shortest HTR counting both sides (S.htrFinish), split by finWrite.
// node: the DR state in the normal frame; nm / im: every move before the finish (the
// inverse ones as written).  Returns the texts, the line counts and the whole solution.
function psTail(node, axis, fin, nm, im, qt){
  const dom = S.toDomino(node, axis);
  let hf = null;
  try{ const r = S.htrFinish(dom, 4, 300, fin.length, S.qtCap(dom, qt));
       if(r && r.nm.length + r.im.length + r.fin.length === fin.length)
         hf = { nm: S.fromDomino(r.nm, axis), im: S.fromDomino(r.im, axis), fin: S.fromDomino(r.fin, axis) }; }catch(e){}
  if(!hf){ const sp = htrSplit(fin); hf = { nm: fin.slice(0, sp.htrMoves), im: [], fin: fin.slice(sp.htrMoves) }; }
  const fw = finWrite(hf);
  const lin = reduce(nm.concat(hf.nm, hf.fin, C.invertSeq(hf.im), C.invertSeq(im)));
  // counts with the cancellations at each joint: up to the DR, then up to the HTR
  const before = reduce(nm).length + reduce(im).length;
  // the HTR as written (each side to its last quarter turn; later half turns go to the finish)
  const atHTR = reduce(nm.concat(fw.htrN)).length + reduce(im.concat(fw.htrI)).length;
  return { lin, finText: fw.finText, htrText: fw.htrText, restText: fw.restText,
           before, htrMoves: atHTR - before };
}
function psFinish(node, a, Labs, K, capF, qt){
  const { mvIdx, target, EB, CB } = psFrame(a, Labs);
  const { eoT, coT, cbT } = tables(a);
  const [e0, c0, b0] = coordOf(node, a);
  const OPPF = { U:'D', D:'U', R:'L', L:'R', F:'B', B:'F' };
  const cand = [], seen = new Set(), path = [];
  // The full state is carried along the walk (one move per step) and each bridge is
  // applied as one precomputed permutation, instead of replaying path + bridge from the
  // start for every hit - the hits run to about a million per scramble.
  const addHit = (st, qs) => {
    for(const q of qs){
      const raw = path.length + q.length;
      if(raw > capF) continue;
      // coordinates first; the state is only built for a hit that is kept
      const br = bridgeState(q);
      const [cpi, uei, sei, lb] = S.dominoCoordsOf(st, br, a);
      if(raw + lb > capF) continue;
      const k = cpi + ',' + uei + ',' + sei + '|' + raw;
      if(seen.has(k)) continue;
      seen.add(k);
      cand.push({ p1: path.concat(q), dom: S.toDomino(S.compose(st, br), a), lb, raw });
    }
  };
  const dfs = (st, e, c, b, rem, lf) => {
    const qs = target.get(e + ',' + c + ',' + b);
    if(qs) addHit(st, qs);
    if(rem === 0 || Math.max(EB[e * 495 + b], CB[c * 495 + b]) > rem) return;
    for(const i of mvIdx){
      const f = MOVES[i][0];
      if(f === lf || (OPPF[lf] === f && f > lf)) continue;
      path.push(MOVES[i]);
      dfs(C.applyMove(st, MOVES[i]), eoT[i][e], coT[i][c], cbT[i][b], rem - 1, f);
      path.pop();
    }
  };
  dfs(node, e0, c0, b0, K, '');
  if(!cand.length) return null;
  let lo = Infinity;
  for(const x of cand) if(x.raw + x.lb < lo) lo = x.raw + x.lb;
  for(let T = lo; T <= capF; T++){
    let best = null;
    for(const x of cand){
      if(x.raw + x.lb > T) continue;
      // every candidate was already tried at each smaller T it qualified for, so only the
      // one new depth is searched (not all depths again, as a plain cap would)
      const r = S.solveFinish(x.dom, 1, T - x.raw, T - x.raw, S.qtCap(x.dom, qt));
      if(r.len < 0) continue;
      const fin = S.fromDomino(r.sols[0], a);
      if(!best || x.raw + r.len < best.len)
        best = { len: x.raw + r.len, toDR: x.p1, fin, drAxis: a };
    }
    if(best) return best;
  }
  return null;
}
// The number of first steps of one kind a scramble has within a move limit:
//   'eo'  an EO on any axis (pair: the F B budget - an EO whose deciding side, the normal
//         side if it has moves, ends on the two faces of its axis may run to it),
//   'z'   an EO-0s8d (EO axis e, slice k != e),
//   'sh'  a Shiftable EO (EO axis e, slice a != e; not an EO).
// Counted are the move sequences on the normal side (A) and the inverse side (B), the
// sides with moves each ending on a block on the EO axis with a quarter turn in it (a first
// step ends at its last quarter turn on its axis); with niss off, one side only.  Already
// there counts once.
// The cube is inv(B) + scramble + A.  With Q = inv(B) from solved and T = scramble + A, the
// edge at T-position p is Q-position j = T.ep[p], its flip T.f[p] ^ Q.f[j], its piece
// Q.ep[j]: each kind is a match of a 12-bit pattern of T (bits by j) with one of Q, so both
// sides are walked once and met on the pattern.
const EOC = new Map();
function eoCount(X0, o){
  const kind = o.kind || 'eo', E = Math.max(0, o.max | 0), niss = !!o.niss;
  const P = kind === 'eo' && o.pair ? Math.max(E, o.pair | 0) : E;
  let key = kind + '|' + E + '|' + P + '|' + niss + '|';
  for(let p = 0; p < 12; p++) key += X0.ep[p] + ',' + X0.eo[0][p] + X0.eo[1][p] + X0.eo[2][p] + ';';
  if(EOC.has(key)) return EOC.get(key);
  const MV = C.MOVES, NMV = MV.length;
  const MP = MV.map(m => Int8Array.from(C.applyMove(C.initState(), m).ep));
  const MF = MV.map(m => { const st = C.applyMove(C.initState(), m); return [0, 1, 2].map(a => Int8Array.from(st.eo[a])); });
  const INVI = MV.map(m => MV.indexOf(C.MOVE_INV[m]));
  const FC = MV.map(m => 'UDRLFB'.indexOf(m[0])), FA = MV.map(m => C.FACE_AXIS[m[0]]), QT = MV.map(m => C.MOVE_AMT[m] !== 2);
  const SL = [0, 1, 2].map(k => { let v = 0; for(let p = 0; p < 12; p++) if(C.IN_SLICE[k][p]) v |= 1 << p; return v; });
  // (EO axis, slice) pairs
  const CB = kind === 'eo' ? [[0, -1], [1, -1], [2, -1]]
           : [[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]];
  const NC = CB.length, W = 4096;
  // Q side tables: per pair, length and (eo) pair end
  const cnt = CB.map(() => Array.from({ length: P + 1 }, () => [new Int32Array(W), kind === 'eo' ? new Int32Array(W) : null]));
  const cntPos = kind === 'sh' ? CB.map(() => Array.from({ length: P + 1 }, () => new Int32Array(W))) : null;
  const W4 = []; if(kind === 'sh') for(let d = 0; d < W; d++){ let c = 0; for(let t = d; t; t &= t - 1) c++; if(c === 4) W4.push(d); }
  // depth-first walk with one state per depth: 0..11 ep, 12 + 12a + p the flip on axis a
  const stack = Array.from({ length: P + 1 }, () => new Int8Array(48));
  const walk = (s0, inv, visit) => {
    stack[0].set(s0);
    // lf / lq: the last move's face and whether it was a quarter turn; bax / bq: the axis of
    // the last block and whether it has a quarter turn; pa: the axis of a pair the
    // sequence ends on (-1 for none)
    const go = (d, lf, lq, bax, bq, pa) => {
      const T = stack[d];
      visit(T, d, bax, bq, pa);
      if(d === P) return;
      const last = d + 1 === P && P > E;      // the last length is only for pair ends
      for(let i = 0; i < NMV; i++){
        const f = FC[i];
        if(f === lf || (lf >= 0 && (lf ^ 1) === f && f > lf)) continue;
        const npa = lf >= 0 && (lf ^ 1) === f && lq && QT[i] ? FA[i] : -1;
        if(last && npa < 0) continue;
        const R = stack[d + 1];
        if(!inv){ const mp = MP[i], mf = MF[i];               // T, then the move
          for(let k = 0; k < 12; k++){ const j = mp[k]; R[k] = T[j];
            R[12 + k] = T[12 + j] ^ mf[0][k]; R[24 + k] = T[24 + j] ^ mf[1][k]; R[36 + k] = T[36 + j] ^ mf[2][k]; } }
        else { const mi = INVI[i], mp = MP[mi], mf = MF[mi];   // the inverse move, then Q
          for(let k = 0; k < 12; k++){ const j = T[k]; R[k] = mp[j];
            R[12 + k] = mf[0][j] ^ T[12 + k]; R[24 + k] = mf[1][j] ^ T[24 + k]; R[36 + k] = mf[2][j] ^ T[36 + k]; } }
        const same = FA[i] === bax;
        go(d + 1, f, QT[i], FA[i], (same ? bq : false) || QT[i], npa);
      }
    };
    go(0, -1, false, -1, false, -1);
  };
  const flat = st => { const r = new Int8Array(48);
    for(let p = 0; p < 12; p++){ r[p] = st.ep[p]; r[12 + p] = st.eo[0][p]; r[24 + p] = st.eo[1][p]; r[36 + p] = st.eo[2][p]; }
    return r; };
  const ends = (d, bax, bq, e) => d === 0 || (bax === e && bq);
  walk(flat(C.initState()), true, (Q, d, bax, bq, pr) => {
    for(let c = 0; c < NC; c++){ const [e, k] = CB[c]; if(!ends(d, bax, bq, e)) continue;
      let v = 0; const o2 = 12 + 12 * e;
      for(let j = 0; j < 12; j++) if(Q[o2 + j]) v |= 1 << j;
      if(kind === 'sh'){ let z = v; for(let j = 0; j < 12; j++) if(SL[k] >> Q[j] & 1) z ^= 1 << j;
        cnt[c][d][0][z]++; cntPos[c][d][v]++; }
      else cnt[c][d][kind === 'eo' && pr === e ? 1 : 0][v]++;
    } });
  let total = 0;
  walk(flat(X0), false, (T, d, bax, bq, pr) => {
    for(let c = 0; c < NC; c++){ const [e, k] = CB[c]; if(!ends(d, bax, bq, e)) continue;
      let u = 0; const o2 = 12 + 12 * e;
      for(let p = 0; p < 12; p++){ let b = T[o2 + p]; if(kind === 'z' && !(SL[k] >> p & 1)) b ^= 1; if(b) u |= 1 << T[p]; }
      for(let lb = 0; lb + d <= P; lb++){
        if(!niss && lb && d) break;
        const tot = lb + d, tb = cnt[c][lb];
        if(kind === 'eo'){
          if(tot <= E) total += tb[0][u] + tb[1][u];
          else if(d > 0){ if(pr === e) total += tb[0][u] + tb[1][u]; }
          else total += tb[1][u];
        } else if(tot <= E){
          if(kind === 'z') total += tb[0][u];
          else { let s = 0; for(const w of W4) s += tb[0][u ^ w]; total += s - cntPos[c][lb][u]; }
        }
      } } });
  if(EOC.size > 200) EOC.clear();
  EOC.set(key, total);
  return total;
}
// NISS before step: an RZP that starts on the other side from the one its first step (the
// EO) ended on.  Allowed always, never, or by the EO: after an EO of at most rzpBeforeLen
// moves ('len'), or while the scramble has fewer than rzpBeforeN first steps of that kind
// within the limits ('count'; count() gives the number).
function beforeOn(S, eoLen, count){
  if(S.rzpBefore === false) return false;
  const by = S.rzpBeforeBy || 'all';
  if(by === 'len') return eoLen <= (S.rzpBeforeLen != null ? S.rzpBeforeLen : 3);
  if(by === 'count') return count() < (S.rzpBeforeN != null ? S.rzpBeforeN : 50);
  return true;
}
// psFinish, kept between jobs: a finish found is the shortest one (any cap), and none found
// means none within that cap.  Working the route out again after a setting changed then
// costs little.
const PSF = { scr: null, m: new Map() };
function psFinishMemo(scramble, node, a, Lb, K, capF, qt){
  if(PSF.scr !== scramble || PSF.m.size > 20000){ PSF.scr = scramble; PSF.m.clear(); }
  const k = stateKey(node) + '|' + a + '|' + Lb + '|' + K + '|' + JSON.stringify(qt || null);
  const o = PSF.m.get(k);
  if(o){ if(o.f) return o.f.len <= capF ? o.f : null;
         if(o.cap >= capF) return null; }
  const f = psFinish(node, a, Lb, K, capF, qt);
  PSF.m.set(k, { f, cap: capF });
  return f && f.len <= capF ? f : null;
}
// The best pseudo DR route: EO on the axis the pseudo DR keeps, no quarter turn on that
// axis after the EO is done, then the shortest finish.  Only the single best is returned.
// Finishes are cached on the rows (as an exact result, or as "nothing up to this length"),
// so re-reading with other limits only computes what was never needed before.
// ---------- DR-Xs finish: slice fix to a genuine DR, then an optimal finish ----------
// The DR-Xs state is read in the normal frame (inverse moves as premoves).  The slice fix
// is the DR-fe one: setup moves in the build face's domino group, then a slice pair, once
// per slice.  It may sit on either side: on the inverse side it is found on the inverted
// state and written in parentheses.  Each genuine DR it reaches gets the same finish as
// the DR tab (an optimal finish, the shortest HTR among those, counting both sides), and
// the shortest total wins.  Cached on the row.
const FE_TYPES = { fe1s:'DR-1s', fe2s:'DR-2s', fe3s:'DR-3s' };
// ---------- reading a DR-Xs as Slice EO -> RZP-Xs -> DR-Xs ----------
// A DR-Xs (colour axis d, built on face b, slice EO judged on axis e) is read the way an
// EDH solution is: a trigger at the end of one side, the RZP-Xs before it, the slice EO
// before that.  Slice EO, RZP-Xs and DR-Xs are not NISS invariant, so the whole reading
// is done in one frame: the normal state, or the inverse state with the sides swapped
// (frame moves A after the scramble, premoves B before it).  Every boundary is checked
// on the cube in that frame:
//  - the trigger: the tail of A or B spells an enabled trigger, and the cube right before
//    it shows that trigger's RZP-Xs class (D.drmFe) on some build face b'.  A face pair
//    such as R L' moves the build face (it is a slice plus a rotation), so the class is
//    read on every face, not only on the face the DR-Xs ends on;
//  - the RZP-Xs: the last quarter turn off the b' axis before the trigger on each side,
//    showing the same class, so only moves that keep the class come between;
//  - the slice EO: the last quarter turn on the e axis before the RZP-Xs on each side
//    (a half turn on that axis right before it is moved after it, as for the EO of the
//    DR routes), or an earlier one when every later e-axis quarter turn keeps the slice
//    EO (an EO-altering RZP move), with the four d-slice edges uniform there and at the
//    RZP-Xs.
// Besides the DR triggers, the DR-Xs ones that turn the e axis are allowed (F R F, the
// sledge, B U' B' R, and the 7c8e ones); their class is read the same way.
const XS_FE_TRIGGERS = ['F R F', "F' R F", "R' F R F'", "B U' B' R", "F R U' L",
                        'R F2 R U R L', 'R U2 R U R L', 'R U L2 D R L', 'R D F2 D B F'];
const XS_FE_CLASS = XS_FE_TRIGGERS.map(t => {
  const m = D.drmFe(C.applySeq(C.initState(), C.invertSeq(t.split(' '))), 0, 0);
  return m.c + 'c' + m.e + 'e';
});
const XS_CACHE = {};
// spelling -> set of RZP-Xs classes, for the enabled DR triggers and DR-Xs triggers
function xsTriggerMap(trg, feTrg){
  const key = (trg ? trg.map(x => x ? 1 : 0).join('') : 'all') + '|'
            + (feTrg ? feTrg.map(x => x ? 1 : 0).join('') : 'all');
  if(XS_CACHE[key]) return XS_CACHE[key];
  const map = new Map();
  const add = (t, cls) => {
    const base = t.split(' ');
    for(const sy of SYMS){
      const mv = base.map(m => { let amt = C.MOVE_AMT[m];
        if(sy.mirror && amt !== 2) amt = 4 - amt; return C.mkMove(sy.map[m[0]], amt); });
      for(const f of commutedForms(mv)){
        const s = map.get(f); if(!s) map.set(f, new Set([cls])); else s.add(cls); }
    }
  };
  TRIGGERS.forEach((grp, gi) => { if(trg && !trg[gi]) return; for(const t of grp) add(t, TRIGGER_DRM[gi]); });
  XS_FE_TRIGGERS.forEach((t, i) => { if(feTrg && !feTrg[i]) return; add(t, XS_FE_CLASS[i]); });
  const lens = [...new Set([...map.keys()].map(k => k.split(' ').length))].sort((a, b) => b - a);
  return (XS_CACHE[key] = { map, lens });
}
const XS_SLICE = ['E', 'M', 'S'];
// seoNiss: the slice EO may use both sides; rzpNiss: the RZP-Xs may add moves on both
// sides; drStep: the DR-Xs limit counts the moves after the RZP-Xs (drS, by family)
const XS_DEF = { seo: 2, rzpStep: true, rzp: 4, rzpS: 2, trg: null, feTrg: null,
                 seoNiss: true, rzpNiss: false, drStep: false, drS: null,
                 seoNissLim: null, seoMisLim: null };
// the slice EO's own limit: seoNissLim replaces seo for a slice EO using both sides,
// seoMisLim for a misoriented one (4s); one that is both must keep to both
function seoFits(L, eo, ep2, mis){
  let lim = L.seo;
  const caps = [];
  if(L.seoNissLim != null && ep2[0] && ep2[1]) caps.push(L.seoNissLim);
  if(L.seoMisLim != null && mis) caps.push(L.seoMisLim);
  if(caps.length) lim = Math.min(...caps);
  return eo <= lim;
}
// pieces outside the d slice that are flipped on axis e (the Y of EO-XsYd)
function xsY(st, d, e){
  let n = 0;
  for(let p = 0; p < 12; p++) if(!C.IN_SLICE[d][st.ep[p]] && st.eo[e][p]) n++;
  return n;
}
function xsRead(x, scramble, lim){
  const L = Object.assign({}, XS_DEF, lim || {});
  const type = FE_TYPES[x.goal] || x.type;
  if(!type) return null;
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  const T = xsTriggerMap(L.trg, L.feTrg);
  let best = null;
  for(const f of ['n', 'i']){
    const Xf = f === 'n' ? X0 : S.invert(X0);
    const A0 = f === 'n' ? x.nm : x.im, B0 = f === 'n' ? x.im : x.nm;
    const memo = new Map();
    const stAt = (A, B, a, b) => {
      const k = A.join(' ') + '|' + B.join(' ') + '|' + a + ',' + b;
      let v = memo.get(k);
      if(!v){ v = S.compose(S.invert(C.applySeq(C.initState(), B.slice(0, b))), C.applySeq(Xf, A.slice(0, a)));
              memo.set(k, v); }
      return v;
    };
    const end = stAt(A0, B0, A0.length, B0.length);
    // every (d, e, b) the end state is this DR-Xs type on
    const reads = [];
    for(let d = 0; d < 3; d++) for(let e = 0; e < 3; e++){
      if(e === d) continue;
      for(let b = 0; b < 3; b++){ const c = P.classifyFor(end, d, e, b); if(c && c.type === type) reads.push({ d, e, b }); }
    }
    if(!reads.length) continue;
    const lastOff = (seq, upto, ax) => {
      for(let k = upto - 1; k >= 0; k--) if(C.MOVE_AMT[seq[k]] !== 2 && C.FACE_AXIS[seq[k][0]] !== ax) return k + 1;
      return 0;
    };
    // end positions of the quarter turns on the given axes
    const qtsOn = (seq, upto, axes) => { const o = [];
      for(let k = 0; k < upto; k++) if(C.MOVE_AMT[seq[k]] !== 2 && axes.includes(C.FACE_AXIS[seq[k][0]])) o.push(k + 1);
      return o; };
    // the slice EO boundary before rp: the latest move that can change the slice EO on each
    // side by default, an earlier one when the later ones all keep it.  After the scramble
    // only e-axis quarter turns can; before it (premoves) quarter turns on both axes other
    // than d can.  A half turn on the same axis right before the slice EO's last quarter
    // turn is written after it, so the slice EO ends on its quarter turn.
    const seoEnd = (d, e, rp) => {
      const c = 3 - d - e;
      const qa = [0].concat(qtsOn(A0, rp[0], [e])), qb = [0].concat(qtsOn(B0, rp[1], [e, c]));
      const cands = [];
      for(const i of qa) for(const j of qb) cands.push([i, j]);
      cands.sort((u, v) => (u[0] + u[1]) - (v[0] + v[1]));
      if(!L.seoNiss) for(let k = cands.length - 1; k >= 0; k--) if(cands[k][0] && cands[k][1]) cands.splice(k, 1);
      let ep = null;
      for(const [i, j] of cands){
        if(!FE.sEO(stAt(A0, B0, i, j), d, e)) continue;
        let ok = true;
        for(const k of qa) if(ok && k > i && !FE.sEO(stAt(A0, B0, k, j), d, e)) ok = false;
        for(const k of qb) if(ok && k > j && !FE.sEO(stAt(A0, B0, rp[0], k), d, e)) ok = false;
        if(ok){ ep = [i, j]; break; }
      }
      if(!ep) return null;
      const axAt = (seq, p) => C.FACE_AXIS[seq[p - 1][0]];
      const A = ep[0] ? rotateStage(A0, axAt(A0, ep[0]), ep[0]) : A0;
      const B = ep[1] ? rotateStage(B0, axAt(B0, ep[1]), ep[1]) : B0;
      const ep2 = [ep[0] ? Math.max(0, lastQT(A, axAt(A0, ep[0]), ep[0])) : 0,
                   ep[1] ? Math.max(0, lastQT(B, axAt(B0, ep[1]), ep[1])) : 0];
      return { A, B, ep2 };
    };
    // RZP-Xs off: Slice EO -> DR-Xs, the slice EO read before the whole solution
    if(L.rzpOn === false){
      for(const { d, e, b } of reads){
        const rp = [A0.length, B0.length];
        if(!FE.sEO(end, d, e)) continue;
        const se = seoEnd(d, e, rp);
        if(!se) continue;
        const { A, B, ep2 } = se, eo = ep2[0] + ep2[1];
        if(!seoFits(L, eo, ep2, FE.sEO(stAt(A, B, ep2[0], ep2[1]), d, e) < 0)) continue;
        if(!L.seoNiss && ep2[0] && ep2[1]) continue;
        if(L.drStep && L.drS && L.drS[x.goal] != null && A0.length + B0.length - eo > L.drS[x.goal]) continue;
        const sEOst = stAt(A, B, ep2[0], ep2[1]);
        const r = { f, d, e, b, A, B, ep: ep2, rp: [A.length, B.length], eo, rzp: eo, noRzp: true,
                    mis: FE.sEO(sEOst, d, e) < 0, Y: xsY(sEOst, d, e) };
        if(!best || r.eo < best.eo) best = r;
      }
      continue;
    }
    for(const { d, e, b } of reads){
      for(const side of [0, 1]){
        const seq = side ? B0 : A0;
        for(const Ln of T.lens){
          if(Ln > seq.length) continue;
          const cl = T.map.get(seq.slice(seq.length - Ln).join(' '));
          if(!cl) continue;
          const cut = side ? [A0.length, B0.length - Ln] : [A0.length - Ln, B0.length];
          for(let b2 = 0; b2 < 3; b2++){
            const m = D.drmFe(stAt(A0, B0, cut[0], cut[1]), d, b2), want = m.c + 'c' + m.e + 'e';
            if(want === '0c0e' || !cl.has(want)) continue;
            // Moves that keep the RZP-Xs class: half turns, and quarter turns on the build
            // axis after the scramble - but before it (premoves) the colour axis takes that
            // role when the build is shifted (b' != d); inverting swaps the two axes.
            const freeB = b2 === d ? b2 : d;
            const rp = [lastOff(A0, cut[0], b2), lastOff(B0, cut[1], freeB)];
            const mr = D.drmFe(stAt(A0, B0, rp[0], rp[1]), d, b2);
            if(mr.c + 'c' + mr.e + 'e' !== want) continue;
            if(!FE.sEO(stAt(A0, B0, rp[0], rp[1]), d, e)) continue;
            // the slice EO boundary: the latest move that can change the slice EO on each
            // side by default, an earlier one when the later ones all keep it.  After the
            // scramble only e-axis quarter turns can; before it (premoves) quarter turns on
            // both axes other than d can.
            const c = 3 - d - e;
            const qa = [0].concat(qtsOn(A0, rp[0], [e])), qb = [0].concat(qtsOn(B0, rp[1], [e, c]));
            const cands = [];
            for(const i of qa) for(const j of qb) cands.push([i, j]);
            cands.sort((u, v) => (u[0] + u[1]) - (v[0] + v[1]));
            if(!L.seoNiss) for(let k = cands.length - 1; k >= 0; k--) if(cands[k][0] && cands[k][1]) cands.splice(k, 1);
            let ep = null;
            for(const [i, j] of cands){
              if(!FE.sEO(stAt(A0, B0, i, j), d, e)) continue;
              let ok = true;
              for(const k of qa) if(ok && k > i && !FE.sEO(stAt(A0, B0, k, j), d, e)) ok = false;
              for(const k of qb) if(ok && k > j && !FE.sEO(stAt(A0, B0, rp[0], k), d, e)) ok = false;
              if(ok){ ep = [i, j]; break; }
            }
            if(!ep) continue;
            // a half turn on the same axis right before the slice EO's last quarter turn is
            // written after it, so the slice EO ends on its quarter turn
            const axAt = (seq, p) => C.FACE_AXIS[seq[p - 1][0]];
            const A = ep[0] ? rotateStage(A0, axAt(A0, ep[0]), ep[0]) : A0;
            const B = ep[1] ? rotateStage(B0, axAt(B0, ep[1]), ep[1]) : B0;
            const ep2 = [ep[0] ? Math.max(0, lastQT(A, axAt(A0, ep[0]), ep[0])) : 0,
                         ep[1] ? Math.max(0, lastQT(B, axAt(B0, ep[1]), ep[1])) : 0];
            const eo = ep2[0] + ep2[1], rz = rp[0] + rp[1];
            if(!seoFits(L, eo, ep2, FE.sEO(stAt(A, B, ep2[0], ep2[1]), d, e) < 0)) continue;
            if(!L.seoNiss && ep2[0] && ep2[1]) continue;
            if(L.rzpStep ? rz - eo > L.rzpS : rz > L.rzp) continue;
            if(!L.rzpNiss && rp[0] > ep2[0] && rp[1] > ep2[1]) continue;
            if(L.drStep && L.drS && L.drS[x.goal] != null
               && A0.length + B0.length - rz > L.drS[x.goal]) continue;
            const sEOst = stAt(A, B, ep2[0], ep2[1]);
            const r = { f, d, e, b, b2, freeB, A, B, ep: ep2, rp, cut, cls: want, trig: seq.slice(seq.length - Ln).join(' '),
                        trigSide: side, eo, rzp: rz, mis: FE.sEO(sEOst, d, e) < 0, Y: xsY(sEOst, d, e) };
            if(!best || r.eo < best.eo || (r.eo === best.eo && (r.rzp < best.rzp
               || (r.rzp === best.rzp && Ln > best.trig.split(' ').length)))) best = r;
          }
        }
      }
    }
  }
  if(!best) return null;
  // back to the written sides: in the inverse frame A is the inverse side
  const nm = best.f === 'n' ? best.A : best.B, im = best.f === 'n' ? best.B : best.A;
  const pos = p => best.f === 'n' ? p : [p[1], p[0]];
  const seg = (a, b) => {
    const n = nm.slice(a[0], b[0]).join(' '), i = im.slice(a[1], b[1]).join(' ');
    return [n, i ? '(' + i + ')' : ''].filter(Boolean).join(' ') || '.';
  };
  const E = pos(best.ep), R = pos(best.rp), Z = [nm.length, im.length];
  // the slice EO is written in EO-XsYd form: 0s (or 4s when misoriented) and the bad
  // DR-layer edges Y, which decide the X of the DR-Xs (see the DR-Xs laws); the last line
  // is the DR-Xs, labelled by the caller
  const seoLine = [seg([0, 0], E), 'sEO ' + (best.mis ? 4 : 0) + 's' + best.Y + 'd (' + AX[best.e] + ', '
                   + XS_SLICE[best.d] + '-slice)', best.eo];
  return { ...best, nm, im,
    lines: best.noRzp ? [seoLine, [seg(E, Z), null, nm.length + im.length]]
                      : [seoLine, [seg(E, R), 'RZP-Xs ' + best.cls, best.rzp], [seg(R, Z), null, nm.length + im.length]] };
}
function feReading(st, type){
  for(let d = 0; d < 3; d++) for(let e = 0; e < 3; e++){
    if(e === d) continue;
    for(let b = 0; b < 3; b++){
      const c = P.classifyFor(st, d, e, b);
      if(c && c.type === type) return { d, e, b };
    }
  }
  return null;
}
// most moves a side's end can lose against the finish that follows it: its last block
// on one axis, a quarter turn merging (1), a half turn cancelling (2); a block of half
// turns only could cancel on past it, so it gets no bound
function feSave(seq){
  if(!seq.length) return 0;
  const ax = C.FACE_AXIS[seq[seq.length - 1][0]]; let v = 0, qt = false;
  for(let k = seq.length - 1; k >= 0 && C.FACE_AXIS[seq[k][0]] === ax; k--){
    if(C.MOVE_AMT[seq[k]] === 2) v += 2; else { v += 1; qt = true; } }
  return qt ? v : 99;
}
// ---- the exact optimum of a DR-Xs row needs a bound on (rest of fix + finish) ----
// The fewest moves that solve the corners alone (any of the 18 moves; 40320 x 2187 =
// 88 million states, about 7 s and 88 MB, built on first use): whatever the rest of the
// fix and the finish are, together they solve the corners of the state they start from.
let CDIST = null, CPM = null, CTM = null;
const FACT8 = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function cpIdx(p){ let r = 0; for(let i = 0; i < 8; i++){ let c = 0; for(let j = i + 1; j < 8; j++) if(p[j] < p[i]) c++; r += c * FACT8[7 - i]; } return r; }
function ctIdx(o){ let r = 0; for(let i = 0; i < 7; i++) r = r * 3 + o[i]; return r; }
function buildCDist(){
  if(CDIST) return CDIST;
  const NM = MOVES.length;
  CPM = new Uint16Array(40320 * NM); CTM = new Uint16Array(2187 * NM);
  const st = C.initState();
  for(let r = 0; r < 40320; r++){
    const a = [0, 1, 2, 3, 4, 5, 6, 7], p = []; let q = r;
    for(let i = 0; i < 8; i++){ const f = FACT8[7 - i], k = Math.floor(q / f); q %= f; p.push(a.splice(k, 1)[0]); }
    const s0 = C.initState(); for(let i = 0; i < 8; i++) s0.cp[i] = p[i];
    for(let m = 0; m < NM; m++) CPM[r * NM + m] = cpIdx(C.applyMove(s0, MOVES[m]).cp);
  }
  for(let r = 0; r < 2187; r++){
    const s0 = C.initState(); let q = r, sum = 0;
    for(let i = 6; i >= 0; i--){ s0.co[i] = q % 3; q = Math.floor(q / 3); sum += s0.co[i]; }
    s0.co[7] = (3 - sum % 3) % 3;
    for(let m = 0; m < NM; m++) CTM[r * NM + m] = ctIdx(C.applyMove(s0, MOVES[m]).co);
  }
  const N = 40320 * 2187, D = new Uint8Array(N).fill(255);
  D[cpIdx(st.cp) * 2187 + ctIdx(st.co)] = 0;
  for(let d = 0, more = true; more; d++){
    more = false;
    for(let i = 0; i < N; i++){
      if(D[i] !== d) continue;
      const pp = (i / 2187) | 0, tw = i - pp * 2187;
      for(let m = 0; m < NM; m++){
        const j = CPM[pp * NM + m] * 2187 + CTM[tw * NM + m];
        if(D[j] === 255){ D[j] = d + 1; more = true; }
      }
    }
  }
  return (CDIST = D);
}
const cornerDist = st => CDIST[cpIdx(st.cp) * 2187 + ctIdx(st.co)];

// How far the slice fix may go (the DR-Xs settings):
//   { mode: 'len', len }            fixes of at most len moves
//   { mode: 'plus', plus, sep }     the shortest fix + plus; sep: each side its own shortest
//   { mode: 'none' }                no limit: the row's optimum through any fix
const FX_DEF = { mode: 'plus', plus: 2, sep: true, len: 7 };
// The slice fixes of a row and a lower bound on each one's total, cached on the row: the
// fixes are cheap next to the optimal finishes, so a caller that finishes many rows reads
// every row's bound first and finishes the hopeful ones first.  Every fix within the
// limit is enumerated (nothing is kept back), one per DR state at its shortest.
function fePool(x, scramble, goal, fx = FX_DEF){
  const fk = scramble + '|' + JSON.stringify(fx);
  if(x.__fp && x.__fp.key === fk) return x.__fp;
  return poolMemo(scramble, 'f|' + (goal || x.goal) + '|' + rowKey(x) + '|' + fk, () => fePoolMake(x, scramble, goal, fx, fk));
}
function fePoolMake(x, scramble, goal, fx, fk){
  const type = FE_TYPES[goal || x.goal];
  const X = C.applySeq(C.initState(), C.parseScramble(scramble));
  const Z = frameNode(X, x.nm, x.im);
  const sides = [];
  for(const onI of [false, true]){
    const st = onI ? S.invert(Z) : Z;
    const rd = type && feReading(st, type);
    if(rd) sides.push({ onI, st, rd });
  }
  const collect = (sd, maxCost) => {
    const cand = [], seen = new Map();
    DR.feScanAll(sd.st, sd.rd.e, sd.rd.b, type, sd.rd.d, maxCost, (seq, axis, len, dom) => {
      const key = axis + '|' + dom.cp.join(',') + '|' + dom.ep.join(',');
      const old = seen.get(key);
      if(old !== undefined && cand[old].len <= len) return;
      if(old !== undefined){ cand[old] = { seq, axis, len }; return; }
      seen.set(key, cand.length); cand.push({ seq, axis, len });
    }, () => false);
    return cand;
  };
  const FIX_TOP = 12;                     // the shortest fix is looked for this far at most
  const lists = new Map();
  if(fx.mode === 'len'){
    for(const sd of sides) lists.set(sd, collect(sd, fx.len));
  } else {
    // 'plus', and the start of 'none' (its exact pass comes in feFinish): the shortest
    // fix of each side, by depth
    const plus = fx.mode === 'plus' ? fx.plus : 2, sep = fx.mode === 'plus' ? fx.sep : true;
    const mins = new Map();
    for(const sd of sides){
      for(let L = 2; L <= FIX_TOP; L++){
        const c = collect(sd, L);
        if(c.length){ mins.set(sd, L); lists.set(sd, c); break; }
      }
    }
    const all = [...mins.values()], gmin = all.length ? Math.min(...all) : 99;
    for(const sd of sides){
      if(!mins.has(sd)) continue;
      const top = (sep ? mins.get(sd) : gmin) + plus;
      if(top < mins.get(sd)) { lists.delete(sd); continue; }   // past its own shortest
      if(top > mins.get(sd)) lists.set(sd, collect(sd, top));
    }
  }
  const pool = [];
  for(const sd of sides){
    const cand = lists.get(sd);
    if(!cand) continue;
    for(const c of cand) pool.push(feEntry(x, X, sd.onI, sd.st, c, pool.length));
  }
  pool.sort((u, v) => u.lb - v.lb || u.k - v.k);
  return (x.__fp = { key: fk, X, Z, sides, type, pool, lb: pool.length ? pool[0].lb : 99 });
}
// one fix as a finishing candidate: its DR, the moves so far and a bound on the total
function feEntry(x, X, onI, st, c, k){
  const fixSt = C.applySeq(st, c.seq);
  const drSt = onI ? S.invert(fixSt) : fixSt;
  const fixN = onI ? [] : c.seq, fixI = onI ? c.seq : [];
  const sn = reduce(x.nm.concat(fixN)), si = reduce(x.im.concat(fixI));
  const dom = S.toDomino(drSt, c.axis);
  const base = sn.length + si.length - feSave(sn) - feSave(si);
  return { onI, c, drSt, fixN, fixI, dom, base, lb: base + S.finishLB(dom), k };
}
// cap: only a total of at most cap is wanted (the caller's best so far + 1); a row that
// cannot get there gives null.  The rows that can are finished exactly as before.
function feFinish(x, scramble, goal, fx = FX_DEF, qt = null, cap = Infinity){
  if(x.__ff !== undefined) return x.__ff;
  const P0 = fePool(x, scramble, goal, fx);
  const { X } = P0;
  let best = null;
  // The finish is an optimal one, so the candidates go in order of a lower bound on their
  // total; one that cannot beat the best so far is dropped on that bound, then on its
  // exact finish length, before it is routed.
  const run = pool => { let iE = 0;
  for(const e of pool){
    prSet(iE++ / pool.length);
    const { onI, c, drSt, fixN, fixI, dom } = e;
    const qc = S.qtCap(dom, qt);
    let fl = -1;
    if(e.lb > cap) break;
    if(best && e.lb >= best.total) break;
    // only a finish that can still beat the best (and stay within the cap) is worth finding
    const top = Math.min(best ? best.total - 1 : Infinity, cap) - e.base;
    if(top < Infinity){
      fl = S.finishLen(dom, top, qc);
      if(fl < 0) continue;
    }
    {
      const r = S.htrFinish(dom, 4, 300, fl, qc);
      if(!r) continue;
      const hn = S.fromDomino(r.nm, c.axis), hi = S.fromDomino(r.im, c.axis),
            hfin = S.fromDomino(r.fin, c.axis);
      const lin = reduce(x.nm.concat(fixN, hn, hfin, C.invertSeq(hi),
                                     C.invertSeq(fixI), C.invertSeq(x.im)));
      if(best && lin.length >= best.total) continue;
      // the linear solution has to solve the scramble
      const chk = C.applySeq(X, lin);
      let ok = true;
      for(let q = 0; q < 12 && ok; q++) if(chk.ep[q] !== q || chk.eo[0][q]) ok = false;
      for(let q = 0; q < 8 && ok; q++) if(chk.cp[q] !== q || chk.co[q] !== 0) ok = false;
      if(!ok) continue;
      const drLen = reduce(x.nm.concat(fixN)).length + reduce(x.im.concat(fixI)).length;
      best = { total: lin.length, lin, onI, fix: c.seq, fix0: c.seq, drLen, axis: c.axis,
               sub: htrOf(drSt, c.axis), hf: { nm: hn, im: hi, fin: hfin, htr: r.htr } };
    }
  } };
  run(P0.pool);
  // No limit: every fix that can still beat the best (or reach the cap), whatever its
  // length.  A branch stops when even its corners cannot be solved in time: the moves so
  // far + the corner distance of the state it has reached, less what the joints can
  // cancel (the row's last block against the fix, 2 a move, at most 2 on the slice against
  // the finish (a slice move never cancels outright, or the state before it was a DR
  // already), and the other side's last block against the finish).
  if(fx.mode === 'none'){
    const T = Math.min(best ? best.total - 1 : Infinity, cap);
    if(T < Infinity){
      buildCDist();
      const blk = seq => { if(!seq.length) return 0; const ax = C.FACE_AXIS[seq[seq.length - 1][0]];
        let n = 0; for(let k = seq.length - 1; k >= 0 && C.FACE_AXIS[seq[k][0]] === ax; k--) n++; return n; };
      const extra = [];
      for(const sd of P0.sides){
        const A = sd.onI ? x.im : x.nm, B = sd.onI ? x.nm : x.im;
        const fixed = A.length + B.length - 2 * blk(A) - 2 - 2 * blk(B);
        const seen = new Map();
        DR.feScanAll(sd.st, sd.rd.e, sd.rd.b, P0.type, sd.rd.d, T - fixed, (seq, axis, len, dom) => {
          const key = axis + '|' + dom.cp.join(',') + '|' + dom.ep.join(',');
          const old = seen.get(key);
          if(old !== undefined && old <= len) return;
          seen.set(key, len);
          const e = feEntry(x, X, sd.onI, sd.st, { seq, axis, len }, extra.length);
          if(e.lb <= T) extra.push(e);
        }, (st, cost) => fixed + cost + cornerDist(st) > T);
      }
      extra.sort((u, v) => u.lb - v.lb || u.k - v.k);
      run(extra);
    }
  }
  if(best){
    // An HTR move on the side of the fix that lands on the fix's last face (F B' then F2)
    // is folded into the fix: F B' F2 is the slice F' B', the DR it reaches is just as
    // much a DR (the HTR move is a DR move), and the lines then add up move for move.
    {
      const fix = best.fix.slice(), h = best.onI ? best.hf.im : best.hf.nm;
      const opp = { U:'D', D:'U', R:'L', L:'R', F:'B', B:'F' };
      while(h.length && fix.length){
        const m = h[0], n = fix.length;
        let k = -1;
        if(fix[n - 1][0] === m[0]) k = n - 1;
        else if(n >= 2 && fix[n - 1][0] === opp[m[0]] && fix[n - 2][0] === m[0]) k = n - 2;
        if(k < 0) break;
        const t = (C.MOVE_AMT[fix[k]] + C.MOVE_AMT[m]) % 4;
        if(t) fix[k] = C.mkMove(m[0], t); else fix.splice(k, 1);
        h.shift();
      }
      if(fix.length !== best.fix.length || fix.some((m, i) => m !== best.fix[i])){
        best.fix = fix;
        const fixN = best.onI ? [] : fix, fixI = best.onI ? fix : [];
        best.drLen = reduce(x.nm.concat(fixN)).length + reduce(x.im.concat(fixI)).length;
        best.sub = htrOf(frameNode(X, x.nm.concat(fixN), x.im.concat(fixI)), best.axis);
      }
    }
    // written like the DR tab: the shorter HTR side first, the finish on the longer side;
    // with no HTR moves the finish stays on the side of the slice fix
    const par = a => a.length ? '(' + a.join(' ') + ')' : '';
    best.fixText = best.onI ? par(best.fix) : best.fix.join(' ');
    const fw = finWrite(best.hf, best.onI);
    best.finText = fw.finText; best.htrText = fw.htrText; best.restText = fw.restText; best.htrMoves = fw.htrLen;
  }
  x.__ff = best;
  delete x.__fp;
  return best;
}

// A finish kept from finishing settings at least as wide as these (fx and qt that allow
// every fix and finish these do): being optimal among more, it is optimal among these too,
// as long as these still allow it - its fix (as the pool had it, before an HTR move was
// folded in) is among these fixes, and the quarter-turn cap of its DR is the same.
function feStill(x, scramble, goal, fx, qt, qt0){
  const f = x.__ff; if(!f) return false;
  const P = fePool(x, scramble, goal, fx), fs = (f.fix0 || f.fix).join(' ');
  const e = P.pool.find(e => e.onI === f.onI && e.c.axis === f.axis && e.c.seq.join(' ') === fs);
  return !!e && S.qtCap(e.dom, qt) === S.qtCap(e.dom, qt0);
}

const PS_K = 4;
// candidates kept from the EO-first search: all of them (a cap of 3000 dropped the longer
// roots' candidates, so with EO 5 a better route could be lost; the settings' range is
// searched in full)
const PS_CAND_MAX = Infinity;
// ---- pseudo DR reached through an EO ----
// A pseudo DR (colour a, layer L) shows a normal EO on axis 3-a-L and an EO-0s8d on axis L
// when L != a; when L == a it has no normal EO, only an EO-0s8d around slice a on both
// other axes.  The route is searched in that order: every EO and EO-0s8d of up to the EO
// limit (NISS splits allowed), then the pseudo DR from it on one side without a quarter
// turn on the EO axis - so the EO flags stay as they are, exactly as in EO -> DR.
const CANON_SEQ = {};
function canonSeqs(E){
  if(CANON_SEQ[E]) return CANON_SEQ[E];
  const OPPF = { U:'D', D:'U', R:'L', L:'R', F:'B', B:'F' };
  const by = [[[]]];
  for(let n = 1; n <= E; n++){
    const out = [];
    for(const sq of by[n - 1]){
      const lf = sq.length ? sq[sq.length - 1][0] : '';
      for(const m of C.MOVES){
        const f = m[0];
        if(f === lf || (lf && OPPF[lf] === f && f > lf)) continue;
        out.push(sq.concat([m]));
      }
    }
    by.push(out);
  }
  return (CANON_SEQ[E] = by);
}
function pseudoStaged(X0, lim, stageMax, totMax){
  // separate limits for the two EOs: lim.eoN / lim.nissN (normal EO), lim.eo0 / lim.niss0
  // (EO-0s8d); 'NISS during step' off means that EO uses one side only
  const LN = psLim(lim);
  // every EO up to the EO limit (5 is the slider's top; it was cut at 4 before, so with
  // EO 5 a one-sided 5-move EO, and the opposite-face pair EOs of 5 that EO 4 gets as
  // pairs, were left out).  Sequences of up to 4 moves are listed once; those of 5 are
  // made from them as they are needed (900 000 of them would not be kept).
  const E = Math.max(LN.eoN, LN.eo0), by = canonSeqs(Math.min(E, 4)), out = [], seen = new Set();
  const TOP = psEoTop(LN);
  // the axis of a side's last move if it is a quarter turn (-1 for a half turn)
  const lastAx = sq => { const m = sq[sq.length - 1]; return C.MOVE_AMT[m] === 2 ? -1 : C.FACE_AXIS[m[0]]; };
  const fwd = by.map(Ls => Ls.map(sq => C.applySeq(X0, sq)));
  const pre = by.map(Ls => Ls.map(sq => S.invert(C.applySeq(C.initState(), sq))));
  const OPPF = { U:'D', D:'U', R:'L', L:'R', F:'B', B:'F' };
  // the sequences of one length with their states (the scramble after them, or the inverse
  // of the sequence for the inverse side); 5 moves: a 4-move one and one more move, which
  // ends the side on a quarter turn (a half turn could not end an EO)
  function* seqsOf(len, inv){
    if(len <= 4){ const L = by[len], P = inv ? pre[len] : fwd[len];
      for(let u = 0; u < L.length; u++) yield [L[u], P[u]]; return; }
    const L4 = by[4], F4 = fwd[4];
    for(let u = 0; u < L4.length; u++){
      const sq = L4[u], lf = sq[3][0];
      for(const m of C.MOVES){
        const f = m[0];
        if(f === lf || (OPPF[lf] === f && f > lf) || C.MOVE_AMT[m] === 2) continue;
        const s5 = sq.concat([m]);
        yield [s5, inv ? S.invert(C.applySeq(C.initState(), s5)) : C.applySeq(F4[u], [m])];
      }
    }
  }
  function* listOf(L, P){ for(let u = 0; u < L.length; u++) yield [L[u], P[u]]; }
  // roots by total length, so the shortest come first (0: the scramble is already there)
  // a pair-ending normal EO past the EO limit: the side the EO is judged on (normal if it
  // has moves) ends on the pair, the other side is any sequence
  const fwdP = {}, preP = {};
  const pairList = (n, inv) => { const L = pairSeqs(n), C2 = inv ? preP : fwdP;
    if(!C2[n]) C2[n] = L.map(sq => inv ? S.invert(C.applySeq(C.initState(), sq)) : C.applySeq(X0, sq));
    return [L, C2[n]]; };
  for(let n = 0; n <= TOP; n++) for(let i = 0; i <= n; i++) for(const pv of [false, true]){
    const j = n - i;
    const both = i > 0 && j > 0;
    let okN, ok0, outer, inner;
    if(!pv){
      if(i > E || j > E) continue;
      okN = i + j <= LN.eoN && (LN.nissN || !both); ok0 = i + j <= LN.eo0 && (LN.niss0 || !both);
      outer = () => seqsOf(i, false); inner = () => seqsOf(j, true);
    } else {
      if(n <= LN.eoN || n > LN.pair || (both && !LN.nissN)) continue;
      okN = true; ok0 = false;
      if(i){ if(i < 2 || j > E) continue; const [Ln, Fn] = pairList(i, false);
             outer = () => listOf(Ln, Fn); inner = () => seqsOf(j, true); }
      else { if(j < 2) continue; const [Li, Pi] = pairList(j, true);
             outer = () => seqsOf(0, false); inner = () => listOf(Li, Pi); }
    }
    if(!okN && !ok0) continue;
    for(const [nmS, Fnu] of outer()){
      const qn = i ? lastAx(nmS) : null;
      if(qn === -1) continue;
      for(const [imS, Piv] of inner()){
        const qi = j ? lastAx(imS) : null;
        if(qi === -1) continue;
        const root = S.compose(Piv, Fnu);
        // which EOs end exactly here: each used side ends on a quarter turn on the EO axis
        const kinds = [];
        for(let e = 0; e < 3; e++){
          if((qn !== null && qn !== e) || (qi !== null && qi !== e)) continue;
          if(okN && C.eoSolved(root, e)) kinds.push({ e, k: -1 });
          if(ok0) for(let k = 0; k < 3; k++) if(k !== e && eo0s8d(root, e, k)) kinds.push({ e, k });
        }
        if(!kinds.length) continue;
        const rinv = S.invert(root);
        const rem = Math.min(stageMax, totMax - i - j);
        if(rem <= 0) continue;
        for(const K of kinds){
          const targets = K.k < 0
            ? [0, 1, 2].filter(t => t !== K.e).map(a => ({ a, L: 3 - a - K.e }))
            : [{ a: 3 - K.e - K.k, L: K.e }, { a: K.k, L: K.k }];
          const ban = K.e;
          for(const T of targets){
            for(const side of [0, 1]){
              // a scramble that already sits on an EO gives thousands of roots; the
              // shortest candidates come from the shortest roots, which run first
              if(out.length >= PS_CAND_MAX) return out;
              // seen from the inverse side the colour axis and the layer swap places, so
              // that scan looks for colour L
              const sa = side ? T.L : T.a;
              scanSide(side ? rinv : root, sa, prune(sa, 'pseudo'), rem, path => {
                const nm = side ? nmS : nmS.concat(path), im = side ? imS.concat(path) : imS;
                const node = S.compose(S.invert(C.applySeq(C.initState(), im)),
                                       C.applySeq(X0, nm));
                if(isPseudo(node, T.a) !== T.L) return;
                const key = nm.join(' ') + '|' + im.join(' ');
                if(seen.has(key)) return;
                seen.add(key);
                out.push({ nm, im, node, a: T.a, Lb: T.L, xa: K.e, k: K.k, ep: [i, j],
                           eo: i + j, p: nm.length + im.length });
              }, null, null, seedOf(side ? imS : nmS), ban);
            }
          }
        }
      }
    }
  }
  return out;
}
// EO-0s8d on EO axis e around slice k: the four edges in slice k are good on axis e and
// the other eight are all bad.
function eo0s8d(st, e, k){
  for(let p = 0; p < 12; p++){
    const inK = C.IN_SLICE[k][p] ? true : false;
    if(st.eo[e][p] ? inK : !inK) return false;
  }
  return true;
}
// the pseudo route's EO limits; the old { eo, nissEO } form still works for both kinds
function psLim(lim){
  return { eoN: lim.eoN != null ? lim.eoN : lim.eo, eo0: lim.eo0 != null ? lim.eo0 : lim.eo,
           nissN: lim.nissN != null ? lim.nissN : !!lim.nissEO,
           niss0: lim.niss0 != null ? lim.niss0 : !!lim.nissEO,
           rzpOn: !!lim.rzpOn, rzp: lim.rzp != null ? lim.rzp : 5, rzpStep: !!lim.rzpStep,
           rzpS: lim.rzpS != null ? lim.rzpS : 1, rzpNiss: lim.rzpNiss !== false,
           rzpBefore: lim.rzpBefore !== false, rzpBeforeBy: lim.rzpBeforeBy, rzpBeforeLen: lim.rzpBeforeLen, rzpBeforeN: lim.rzpBeforeN,
           trg: lim.trg || null,
           // the EDH option: a normal EO ending on the two faces of its axis (F B) may
           // run to its own limit
           pair: lim.pairEO ? Math.min(5, lim.pairEOMax || 0) : 0,
           // each first step has its own RZP (and may be switched off): n = the normal EO,
           // z = EO-0s8d.  Without them both take the shared RZP settings.
           lanes: lim.lanes || null };
}
// the RZP settings that apply after a normal EO (k < 0) or an EO-0s8d
function psLane(LN, k){
  const L = LN.lanes && LN.lanes[k < 0 ? 'n' : 'z'];
  const by = S => ({ rzpBeforeBy: S.rzpBeforeBy || 'all', rzpBeforeLen: S.rzpBeforeLen, rzpBeforeN: S.rzpBeforeN });
  if(!L) return { on: true, rzpOn: LN.rzpOn, rzp: LN.rzp, rzpStep: LN.rzpStep, rzpS: LN.rzpS, rzpNiss: LN.rzpNiss,
                  rzpBefore: LN.rzpBefore !== false, ...by(LN) };
  return { on: L.on !== false, rzpOn: !!L.rzpOn, rzp: L.rzp != null ? L.rzp : 5, rzpStep: !!L.rzpStep,
           rzpS: L.rzpS != null ? L.rzpS : 1, rzpNiss: L.rzpNiss !== false, rzpBefore: L.rzpBefore !== false, ...by(L),
           ...(L.trg ? { trg: L.trg } : {}) };
}
// does seq end on two opposite-face quarter turns of axis ax (F B, R L', ...)?
function pairTail(seq, ax){
  if(seq.length < 2) return false;
  const p = seq[seq.length - 2], q = seq[seq.length - 1];
  return C.FACE_AXIS[p[0]] === ax && C.FACE_AXIS[q[0]] === ax && p[0] !== q[0]
      && C.MOVE_AMT[p] !== 2 && C.MOVE_AMT[q] !== 2;
}
// the longest EO the pseudo route starts from
function psEoTop(LN){ return Math.max(Math.max(LN.eoN, LN.eo0), LN.pair > LN.eoN ? LN.pair : 0); }
// canonical sequences of length n that end on an opposite-face quarter-turn pair
const PAIR_SEQ = {};
function pairSeqs(n){
  if(PAIR_SEQ[n]) return PAIR_SEQ[n];
  const base = canonSeqs(Math.max(0, n - 2))[n - 2], out = [];
  const PR = [['U','D'],['R','L'],['F','B']];
  for(const sq of base){
    const lf = sq.length ? sq[sq.length - 1][0] : '';
    for(const [a, b] of PR){
      if(lf && C.FACE_AXIS[lf] === C.FACE_AXIS[a]) continue;
      for(const x of ['', "'"]) for(const y of ['', "'"]) out.push(sq.concat([a + x, b + y]));
    }
  }
  return (PAIR_SEQ[n] = out);
}
// ---- pseudo DR RZP ----
// A pseudo DR is finished by the same triggers as a DR.  On the normal side the moves that
// keep a pseudo DR (colour a, layer L) are quarter turns on axis L and half turns, so a
// trigger there is read as a trigger for "DR axis L"; on the inverse side colour and layer
// swap, so it is read for axis a.  The RZP ends at the last quarter turn off that axis
// before the trigger (on the other side: off its own keep axis), exactly like the DR RZP.
// Only the DR-4c4e, DR-3c2e, DR-4c2e and DR-7c8e triggers are used, and only those the
// DR tab has switched on.
const PS_RZP_CLASSES = ['4c4e', '3c2e', '4c2e', '7c8e'];
function psTrgMask(trg){
  return TRIGGERS.map((g, i) => (!trg || !!trg[i]) && PS_RZP_CLASSES.includes(TRIGGER_DRM[i]));
}
// NISS before step: an RZP played only on the other side from the one the EO ended on is
// a switch at the step's start (an EO on both sides may have ended on either)
// (S: the RZP settings; count: the scramble's first steps of this kind within the limits)
const beforeOK = (ep, mp, S, count) => {
  const dn = mp[0] - ep[0], di = mp[1] - ep[1];
  if((dn > 0) === (di > 0)) return true;
  if(ep[0] && ep[1]) return true;
  const eoSide = ep[0] ? 'n' : ep[1] ? 'i' : null;
  if(!eoSide || eoSide === (dn > 0 ? 'n' : 'i')) return true;
  return beforeOn(S, ep[0] + ep[1], count);
};
function psRZP(c, LN, X0){
  const groups = triggerGroups(psTrgMask(LN.trg));
  const end = [c.nm.length, c.im.length];
  const keep = [c.Lb, c.a];                       // keep axis: normal side, inverse side
  const lastOff = (seq, upto, ax) => {
    for(let k = upto - 1; k >= 0; k--)
      if(C.MOVE_AMT[seq[k]] !== 2 && C.FACE_AXIS[seq[k][0]] !== ax) return k + 1;
    return 0;
  };
  let best = null;
  for(const side of [0, 1]){
    const seq = side ? c.im : c.nm;
    for(const L of TRIGGER_LEN){
      if(L > seq.length) continue;
      const tail = seq.slice(seq.length - L);
      const gs = groups.get(tail.join(' '));
      if(!gs) continue;
      const m = C.drm(C.applySeq(C.initState(), tail), keep[side]);
      const g = gs.find(x => TRIGGER_DRM[x] === m.c + 'c' + m.e + 'e');
      if(g == null) continue;
      const cut = side ? [end[0], end[1] - L] : [end[0] - L, end[1]];
      const rp = [lastOff(c.nm, cut[0], keep[0]), lastOff(c.im, cut[1], keep[1])];
      const mp = [Math.max(c.ep[0], rp[0]), Math.max(c.ep[1], rp[1])];
      const mt = mp[0] + mp[1];
      if(mp[0] > cut[0] || mp[1] > cut[1]) continue;           // EO runs into the trigger
      if(LN.rzpStep ? mt - c.eo > LN.rzpS : mt > LN.rzp) continue;
      if(!LN.rzpNiss && mp[0] - c.ep[0] > 0 && mp[1] - c.ep[1] > 0) continue;
      if(!beforeOK(c.ep, mp, LN, () => !X0 ? 0 : eoCount(X0, c.k < 0
          ? { kind: 'eo', max: LN.eoN, niss: LN.nissN, pair: LN.pair } : { kind: 'z', max: LN.eo0, niss: LN.niss0 }))) continue;
      if(mp[0] !== end[0] && mp[1] !== end[1]) continue;       // the rest on one side
      if(!best || mt < best.mt) best = { mp, mt, cls: TRIGGER_DRM[g], trig: tail.join(' ') };
    }
  }
  return best;
}
// All results, "from": which first steps each row reads through, one route at a time
// (the same readings as Best solutions, with that route alone switched on)
function drKinds(list, lim, scramble){
  if(Array.isArray(lim)){
    const out = new Map();
    for(const L of lim) for(const [x, ks] of drKinds(list, L, scramble)){
      const o = out.get(x); if(o) for(const k of ks) o.add(k); else out.set(x, new Set(ks)); }
    return out;
  }
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  const SL = lim.subLim || null, out = new Map();
  const R = [['eo', { edh: true, wrongAxis: false, eoFree: false }],
             ['wa', { edh: false, wrongAxis: true, eoFree: false }],
             ['ef', { edh: false, wrongAxis: false, eoFree: true }]];
  for(const x of list){
    const seq = x.nm.concat(x.im);
    if(!seq.length) continue;
    let L2 = lim;
    if(SL){
      const s = subLimit(SL, x.subset, x.htrE);
      const cap = s === Infinity ? lim.dr : s;
      if(x.len > cap) continue;
      L2 = Object.assign({}, lim, { dr: cap });
    }
    const ks = new Set();
    for(const [k, f] of R){
      let r = null;
      try{ r = route(x.nm, x.im, x.axis, Object.assign({}, L2, f), X0); }catch(e){}
      if(r) ks.add(k);
    }
    out.set(x, ks);
  }
  return out;
}
// pseudo DR rows: read from a normal EO ('eo') and / or an EO-0s8d ('z'), with the RZP of
// that first step when it is on (the first part of pseudoRoute, row by row)
function psKinds(list, lim, scramble){
  if(Array.isArray(lim)){
    const out = new Map();
    for(const L of lim) for(const [x, ks] of psKinds(list, L, scramble)){
      const o = out.get(x); if(o) for(const k of ks) o.add(k); else out.set(x, new Set(ks)); }
    return out;
  }
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  const LN = psLim(lim), out = new Map();
  const one = (to) => to[0] === 0 || to[1] === 0;
  for(const x of list){
    const ks = new Set();
    const node = S.compose(S.invert(C.applySeq(C.initState(), x.im)), C.applySeq(X0, x.nm));
    let a = -1, Lb = -1;
    for(const t of [0, 1, 2]){ const v = isPseudo(node, t); if(v >= 0){ a = t; Lb = v; break; } }
    if(a < 0){ out.set(x, ks); continue; }
    const opts = [];
    if(Lb !== a){ opts.push({ e: 3 - a - Lb, k: -1 }); opts.push({ e: Lb, k: 3 - a - Lb }); }
    else for(const e of [0, 1, 2]) if(e !== a) opts.push({ e, k: a });
    for(const o of opts){
      const kind = o.k < 0 ? 'eo' : 'z';
      if(ks.has(kind)) continue;
      const nm = rotateStage(x.nm, o.e), im = rotateStage(x.im, o.e);
      const ep = [Math.max(0, lastQT(nm, o.e)), Math.max(0, lastQT(im, o.e))];
      const eo = ep[0] + ep[1];
      const pairOK = o.k < 0 && LN.pair && pairTail(ep[0] ? nm.slice(0, ep[0]) : im.slice(0, ep[1]), o.e);
      if(eo > (o.k < 0 ? (pairOK ? Math.max(LN.eoN, LN.pair) : LN.eoN) : LN.eo0)) continue;
      if(!(o.k < 0 ? LN.nissN : LN.niss0) && !one(ep)) continue;
      const at = S.compose(S.invert(C.applySeq(C.initState(), im.slice(0, ep[1]))),
                           C.applySeq(X0, nm.slice(0, ep[0])));
      if(!(o.k < 0 ? C.eoSolved(at, o.e) : eo0s8d(at, o.e, o.k))) continue;
      const L = psLane(LN, o.k);
      const c = { x, nm, im, node, a, Lb, xa: o.e, k: o.k, ep, eo, p: x.nm.length + x.im.length };
      if(L.rzpOn){ let r = null; try{ r = psRZP(c, { ...LN, ...L }, X0); }catch(e){} if(!r) continue; }
      ks.add(kind);
    }
    out.set(x, ks);
  }
  return out;
}
function pseudoRoute(list, lim, scramble){
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  const LN = psLim(lim);
  const one = (from, to) => to[0] - from[0] === 0 || to[1] - from[1] === 0;
  const cands = [];
  for(const x of list){
    const node = S.compose(S.invert(C.applySeq(C.initState(), x.im)), C.applySeq(X0, x.nm));
    let a = -1, Lb = -1;
    for(const t of [0, 1, 2]){ const v = isPseudo(node, t); if(v >= 0){ a = t; Lb = v; break; } }
    if(a < 0) continue;
    // Which EO the solution passes through, read on the cube.  A pseudo DR (colour a,
    // layer L) always shows one of these at the end, and so at the end of its EO stage:
    //  - L != a: a normal EO on the third axis 3-a-L, and an EO-0s8d on axis L (the four
    //    edges of slice 3-a-L good, the other eight bad);
    //  - L == a: no normal EO at all (axis a itself keeps 2 to 6 bad edges), but an
    //    EO-0s8d on both perpendicular axes, around slice a.
    // Either EO ends at its last quarter turn on its axis e (after that the flags on axis
    // e never change again, as in EO -> DR), and the cube must show it right there: no bad
    // edge, or exactly the eight edges outside slice k bad.  Solutions whose eight bad
    // edges only line up around slice k later (2s6d at the boundary, say) do not count.
    const opts = [];
    if(Lb !== a){
      opts.push({ e: 3 - a - Lb, k: -1 });
      opts.push({ e: Lb, k: 3 - a - Lb });
    } else for(const e of [0, 1, 2]) if(e !== a) opts.push({ e, k: a });
    // every first step that reads (each has its own RZP); one per state survives below
    for(const o of opts){
      if(!psLane(LN, o.k).on) continue;
      const nm = rotateStage(x.nm, o.e), im = rotateStage(x.im, o.e);
      const ep = [Math.max(0, lastQT(nm, o.e)), Math.max(0, lastQT(im, o.e))];
      const eo = ep[0] + ep[1];
      const pairOK = o.k < 0 && LN.pair && pairTail(ep[0] ? nm.slice(0, ep[0]) : im.slice(0, ep[1]), o.e);
      if(eo > (o.k < 0 ? (pairOK ? Math.max(LN.eoN, LN.pair) : LN.eoN) : LN.eo0)) continue;
      if(!(o.k < 0 ? LN.nissN : LN.niss0) && !one([0, 0], ep)) continue;
      const at = S.compose(S.invert(C.applySeq(C.initState(), im.slice(0, ep[1]))),
                           C.applySeq(X0, nm.slice(0, ep[0])));
      if(!(o.k < 0 ? C.eoSolved(at, o.e) : eo0s8d(at, o.e, o.k))) continue;
      cands.push({ x, nm, im, node, a, Lb, xa: o.e, k: o.k, ep, eo, p: x.nm.length + x.im.length });
    }
  }
  // the EO-first search: pseudo DRs that really sit on an EO of at most the EO limit,
  // reached in up to 7 more moves
  // A root that ends on a half turn and then a quarter turn on the EO axis (U2 D) only
  // needs the quarter turn: the two commute, so it is written D U2 with the EO ending at
  // D and the U2 opening the next stage, as rotateStage does for the DR routes.
  if(!lim.noStaged) try{ for(const c of pseudoStaged(X0, lim, 7, psEoTop(LN) + 7)){
    const nm = rotateStage(c.nm, c.xa, c.ep[0]), im = rotateStage(c.im, c.xa, c.ep[1]);
    if(nm !== c.nm || im !== c.im){
      c.nm = nm; c.im = im;
      c.ep = [Math.max(0, lastQT(nm, c.xa, c.ep[0])), Math.max(0, lastQT(im, c.xa, c.ep[1]))];
      c.eo = c.ep[0] + c.ep[1];
    }
    if(psLane(LN, c.k).on) cands.push(c);
  } }
  catch(e){}
  prSet(0.3);
  // with a first step's RZP on, only its routes that end on a trigger count
  {
    const keep = [];
    for(const c of cands){
      const L = psLane(LN, c.k);
      if(!L.rzpOn){ keep.push(c); continue; }
      const r = psRZP(c, { ...LN, ...L }, X0);
      if(r){ c.rz = r; keep.push(c); }
    }
    cands.length = 0; cands.push(...keep);
  }
  // lim.span: from one RZP (the same moves up to the RZP's end, or the EO's without an RZP)
  // only the pseudo DRs up to its shortest + span
  if(lim.span != null){
    const kept = spanKeep(cands, c => { const mp = c.rz ? c.rz.mp : c.ep;
        return c.nm.slice(0, mp[0]).join(' ') + '|' + c.im.slice(0, mp[1]).join(' '); }, c => c.p, lim.span);
    cands.length = 0; cands.push(...kept);
  }
  // one per pseudo DR state (the finish depends only on it), cheapest route first
  const byNode = new Map();
  for(const c of cands){
    const key = Array.from(c.node.cp).join(',') + '|' + Array.from(c.node.co).join(',')
              + '|' + Array.from(c.node.ep).join(',') + '|' + Array.from(c.node.eo[0]).join(',');
    const o = byNode.get(key);
    const mt = x => x.rz ? x.rz.mt : 0;
    // the shortest route; then the shorter EO, a normal EO before an EO-0s8d, the shorter RZP
    if(!o || c.p < o.p || (c.p === o.p && (c.eo < o.eo || (c.eo === o.eo &&
        ((c.k < 0) !== (o.k < 0) ? c.k < 0 : mt(c) < mt(o))))))
      byNode.set(key, c);
  }
  const list2 = [...byNode.values()].sort((u, v) => u.p - v.p || u.eo - v.eo);
  // Finishing every candidate exactly takes minutes, and the best one almost always sits
  // among the shortest.  So: every candidate with a 3-move layer part while a time budget
  // lasts, then the 4-move layer part for the shortest few, each only asked to beat the
  // best so far.
  let best = null;
  // slack 1 keeps a candidate's own result when it only ties the best, for the ranking
  // The finish is counted on its own, but the whole line is what is compared: the last
  // block of each side of the route (the moves on one axis at its end) can cancel with the
  // finish, up to 2 moves for each of its moves, so a finish that much longer than
  // "best - route" can still win.
  const blk = sq => { if(!sq.length) return 0; const ax = C.FACE_AXIS[sq[sq.length - 1][0]]; let n = 0;
    for(let k = sq.length - 1; k >= 0 && C.FACE_AXIS[sq[k][0]] === ax; k--) n++; return n; };
  const tryOne = (c, K, slack = 0) => {
    const sav = c.sav ?? (c.sav = 2 * blk(c.nm) + 2 * blk(c.im));
    const capF = best ? best.total - c.p - 1 + slack + sav : 30;
    if(capF < 0) return 99;
    const f = psFinishMemo(scramble, c.node, c.a, c.Lb, K, capF, lim.qt);
    if(!f) return 99;
    const lin = reduce(c.nm.concat(f.toDR, f.fin, C.invertSeq(c.im)));
    if(!best || lin.length < best.total) best = { c, f, lin, total: lin.length };
    return lin.length;
  };
  // pass 0: a 1-move layer part for every candidate - cheap, and it gives both a good
  // bound and a ranking; pass 1: 3 moves, best-ranked first, while the time budget lasts;
  // pass 2: 4 moves for the six best-ranked
  // progress: the passes take about 0.2, 0.4 and 0.1 of the bar, by count or by budget
  // Every candidate is finished at the full layer depth: none is left out.  The 1-move
  // pass only gives a first bound and an order (good ones first make the bound tight
  // early); each candidate is then asked only to beat the best so far, which loses nothing.
  list2.forEach((c, i) => { c.est = tryOne(c, 1, 1); prSet(0.3 + 0.2 * (i + 1) / list2.length); });
  const ranked = list2.slice().sort((u, v) => u.est - v.est || u.p - v.p);
  ranked.forEach((c, i) => { tryOne(c, PS_K); prSet(0.5 + 0.5 * (i + 1) / ranked.length); });
  if(!best) return null;
  const { c, f } = best;
  const seg = (s, t) => {
    const n = c.nm.slice(s[0], t[0]).join(' ');
    const i = c.im.slice(s[1], t[1]).join(' ');
    return [n, i ? '(' + i + ')' : ''].filter(Boolean).join(' ') || '.';
  };
  const end = [c.nm.length, c.im.length];
  const drNode = C.applySeq(c.node, f.toDR);
  const h = htrOf(drNode, f.drAxis);
  const hp = htrOf(c.node, c.a);
  const pl = 'pseudo DR (' + AX[c.a] + (hp ? ', ' + hp.name : '') + ', layer ' + AX[c.Lb] + ')';
  // the DR line counts the moves it cancels with the pseudo DR (U then D' U' takes 2 off)
  const tl = psTail(drNode, f.drAxis, f.fin, c.nm.concat(f.toDR), c.im, lim.qt);
  const toDRlen = tl.before;
  return {
    kind: 'pseudo', total: tl.lin.length, lin: tl.lin, fin: f.fin,
    finText: tl.finText, htrText: tl.htrText, restText: tl.restText, htrMoves: tl.htrMoves,
    nm: c.nm, im: c.im, axis: c.a, layer: c.Lb, eoAxis: AX[c.xa], eoKind: c.k < 0 ? 'EO' : 'EO-0s8d',
    lines: [
      [seg([0, 0], c.ep), (c.k < 0 ? 'EO (' : 'EO-0s8d (') + AX[c.xa] + ')', c.eo],
      ...(c.rz ? [[seg(c.ep, c.rz.mp), 'pseudo DR-' + c.rz.cls, c.rz.mt],
                  [seg(c.rz.mp, end), pl, c.p]]
               : [[seg(c.ep, end), pl, c.p]]),
      [f.toDR.join(' ') || '.', 'DR (' + AX[f.drAxis] + (h ? ', ' + h.name + ',' + h.edges + 'e' : '')
                                 + ')', toDRlen],
    ],
  };
}

// ---- DR-0cXe reached through an EO or a Shiftable EO ----
// A DR-0cXe on axis a keeps an EO on exactly one of the two other axes, e*.  Two routes
// lead there, each an EO stage that ends at its last quarter turn on its axis e (after
// which the flags on e never change, as in EO -> DR) and then the DR-0cXe stage:
//  - EO -> DR-0cXe: e = e*, and the cube shows an EO on e at that point;
//  - Shiftable EO -> DR-0cXe (Yamamoto's EO-Shifting): e is the third axis, and at that
//    point the good slice-a edges and the bad other edges on axis e number four.  Those
//    four end up in slice a, which is what turns the EO over to e*.  The count is read on
//    pieces, so it only survives moves added on its own side: the DR-0cXe stage then stays
//    on one side, and the count is read in that side's frame.
const ZC_SET = {};
function zcMember(st, a, x){
  const k = a + '|' + x;
  if(!ZC_SET[k]) ZC_SET[k] = new Set(zeroCGoal(a, x).map(g => g.join(',')));
  return ZC_SET[k].has(coordOf(st, a).join(','));
}
// good slice-a edges + bad other edges on axis e (4 = a Shiftable EO when e is not solved)
function shiftCount(st, e, a){
  let n = 0;
  for(let p = 0; p < 12; p++){
    const sl = C.IN_SLICE[a][st.ep[p]] === 1, bad = st.eo[e][p] === 1;
    if(sl !== bad) n++;
  }
  return n;
}
// The RZP stage, read the way EDH reads it: an enabled trigger ends one side, the RZP ends
// at the last quarter turn off the DR axis in front of it, and only DR moves come between.
// Seen with the four pieces that end up in slice a counted as the slice edges (for a
// Shiftable EO: the good slice-a and the bad other edges, flipped over), the DR-0cXe is a
// DR, so the class in front of the trigger is the trigger's own, as for a DR (after a
// Shiftable EO the RZP line writes it (DR-0c4e)-4c4e; after an EO it writes the cube's own
// DR class).
function zcRZP(c, a, set, X0){
  const groups = triggerGroups(set.trg || null);
  const end = [c.nm.length, c.im.length];
  const lastOff = (seq, upto) => {
    for(let k = upto - 1; k >= 0; k--)
      if(C.MOVE_AMT[seq[k]] !== 2 && C.FACE_AXIS[seq[k][0]] !== a) return k + 1;
    return 0;
  };
  let best = null;
  for(const side of [0, 1]){
    const seq = side ? c.im : c.nm;
    for(const L of TRIGGER_LEN){
      if(L > seq.length) continue;
      const tail = seq.slice(seq.length - L);
      const gs = groups.get(tail.join(' '));
      if(!gs) continue;
      const cls = trigClass(tail, side, a);
      if(!gs.some(g => TRIGGER_DRM[g] === cls)) continue;
      const cut = side ? [end[0], end[1] - L] : [end[0] - L, end[1]];
      const rp = [lastOff(c.nm, cut[0]), lastOff(c.im, cut[1])];
      const mp = [Math.max(c.ep[0], rp[0]), Math.max(c.ep[1], rp[1])];
      const mt = mp[0] + mp[1];
      if(mp[0] > cut[0] || mp[1] > cut[1]) continue;           // the EO runs into the trigger
      if(set.rzpStep ? mt - c.eo > set.rzpS : mt > set.rzp) continue;
      if(!set.rzpNiss && mp[0] - c.ep[0] > 0 && mp[1] - c.ep[1] > 0) continue;
      if(!beforeOK(c.ep, mp, set, () => !X0 ? 0 : eoCount(X0, c.sh
          ? { kind: 'sh', max: set.shN, niss: set.shNiss } : { kind: 'eo', max: set.eoN, niss: set.nissN, pair: set.pair }))) continue;
      if(mp[0] !== end[0] && mp[1] !== end[1]) continue;       // the rest on one side
      if(!best || mt < best.mt) best = { mp, mt, cls, trig: tail.join(' ') };
    }
  }
  return best;
}
// set: { eoN, nissN, pair, shOn, shN, shNiss, eoOn, rzpOn, rzpStep, rzpS, rzp, rzpNiss, trg }
function zcRead(x, scramble, set){
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  const X = +x.goal.slice(2, -1);
  const node = frameNode(X0, x.nm, x.im);
  const a = [0, 1, 2].find(t => zcMember(node, t, X));
  if(a === undefined) return null;
  const es = [0, 1, 2].find(t => t !== a && C.eoSolved(node, t));
  if(es === undefined) return null;
  const one = ep => ep[0] === 0 || ep[1] === 0;
  // each first step has its own RZP settings (set.lanes.eo / set.lanes.sh), if given
  const laneOf = sh => (set.lanes && set.lanes[sh ? 'sh' : 'eo']) || set;
  const opts = [];
  if(set.eoOn !== false) opts.push({ e: es, sh: false });
  if(set.shOn) opts.push({ e: 3 - a - es, sh: true });
  let pick = null;
  for(const o of opts){
    const nm = rotateStage(x.nm, o.e), im = rotateStage(x.im, o.e);
    const ep = [Math.max(0, lastQT(nm, o.e)), Math.max(0, lastQT(im, o.e))];
    const eo = ep[0] + ep[1];
    const at = frameNode(X0, nm.slice(0, ep[0]), im.slice(0, ep[1]));
    if(!o.sh){
      const pairOK = set.pair && pairTail(ep[0] ? nm.slice(0, ep[0]) : im.slice(0, ep[1]), o.e);
      if(eo > (pairOK ? Math.max(set.eoN, set.pair) : set.eoN)) continue;
      if(!set.nissN && !one(ep)) continue;
      if(!C.eoSolved(at, o.e)) continue;
    } else {
      if(eo > set.shN) continue;
      if(!set.shNiss && !one(ep)) continue;
      // the DR-0cXe stage on one side only, and the count read in that side's frame
      const rn = nm.length - ep[0], ri = im.length - ep[1];
      if(rn && ri) continue;
      const fr = ri ? S.invert(at) : at;
      if(C.eoSolved(at, o.e) || shiftCount(fr, o.e, a) !== 4) continue;
      o.fr = fr;
    }
    let rz = null;
    const L = laneOf(o.sh);
    if(L.rzpOn){ rz = zcRZP({ nm, im, ep, eo, sh: o.sh }, a, { ...set, ...L }, X0); if(!rz) continue; }
    if(!pick || eo < pick.eo || (eo === pick.eo && rz && rz.mt < pick.rz.mt))
      pick = { nm, im, ep, eo, e: o.e, sh: o.sh, rz, xs: o.sh ? eomLabel(o.fr, o.e, a) : '' };   // read where it was counted
  }
  if(!pick) return null;
  const c = pick;
  const seg = (s0, t0) => {
    const n = c.nm.slice(s0[0], t0[0]).join(' ');
    const i = c.im.slice(s0[1], t0[1]).join(' ');
    return [n, i ? '(' + i + ')' : ''].filter(Boolean).join(' ') || '.';
  };
  const end = [c.nm.length, c.im.length];
  const len = x.nm.length + x.im.length;
  const hz = htrOf(node, a);
  const zl = 'DR-0c' + X + 'e (' + AX[a] + (hz ? ', ' + hz.name : '') + ')';
  // the RZP line: after a Shiftable EO the class toward the DR-0cXe that the trigger gives,
  // written (DR-0c4e)-4c4e; after a plain EO the cube's own DR class at that point (DR-4c6e)
  let rzLab = '';
  if(c.rz){
    if(c.sh) rzLab = '(DR-0c' + X + 'e)-' + c.rz.cls;
    else { const m = C.drm(frameNode(X0, c.nm.slice(0, c.rz.mp[0]), c.im.slice(0, c.rz.mp[1])), a);
           rzLab = 'DR-' + m.c + 'c' + m.e + 'e'; }
  }
  return {
    kind: c.sh ? 'shift' : 'eo', eo: c.eo, axis: a, eoAxis: c.e, total: len,
    lin: reduce(c.nm.concat(C.invertSeq(c.im))), noFin: true,
    lines: [
      [seg([0, 0], c.ep), c.sh ? 'EO-' + c.xs + ' (' + AX[c.e] + '\u2192' + AX[es] + ')'
                               : 'EO (' + AX[c.e] + ')', c.eo],
      ...(c.rz ? [[seg(c.ep, c.rz.mp), rzLab, c.rz.mt],
                  [seg(c.rz.mp, end), zl, len]]
               : [[seg(c.ep, end), zl, len]]),
    ],
  };
}

// ---- from a DR-0cXe to the end: a DR step, then the optimal finish ----
// The DR step is any DR solution of the DR-0cXe state (the DR search itself, NISS
// allowed), limited like the DR-Xs slice fix: fx = { mode:'len', len } or
// { mode:'plus', plus, sep } (the shortest DR step + plus; with sep the normal, inverse
// and NISS steps each count from their own shortest).  Within that limit the result is
// the optimum, as for a DR route: every DR step is tried, each side's last block may
// meet the finish in every way, and among equal totals the finish with the fewest
// quarter turns is taken.
const ZX_DEF = { mode: 'plus', plus: 2, sep: true, len: 6, trig: true };
// The DR-0cXe triggers: the move shapes that turn a DR-0cXe into a DR at the end of the DR
// step, for a DR on axis a (written for a UD DR; any face, any direction of the turns):
//   0c2e  R U2 F2 U2 R         a side quarter turn, a half turn of a DR face, a half turn of
//                              a face on the third axis, the same DR face, the same side face;
//                              or R U2 B2 D2 L: the opposite DR face and the opposite side face
//   0c4e  R U2 D2 L            a side quarter turn, both DR faces half, the opposite side face
//   0c8e  R U2 D2 F2 B2 R      a side quarter turn, both DR faces, both third-axis faces, the
//                              same side face
// and the same with the DR axis and the third axis swapped inside (R F2 U2 F2 R, R F2 B2 L,
// R F2 B2 U2 D2 R): they set up the same classes from a DR.
// With "Prefer triggers" on, a row's DR steps that end in its class's trigger (on either
// side) are used when there are any, and a DR-0cXe solution with a trigger is shown before
// one without, whatever the lengths.
const ZC_OPP = { U:'D', D:'U', R:'L', L:'R', F:'B', B:'F' };
function zcTrigTail(goal, seq, a){
  const ax = m => C.FACE_AXIS[m[0]], half = m => m[1] === '2', qt = m => !half(m);
  const n = seq.length, t = k => seq[n - k];
  const isSide = m => ax(m) !== a && qt(m);
  // the half turns inside may be on either axis other than the side faces' one: the DR
  // axis or the third axis (R F2 B2 L sets up the same DR-0c4e as R U2 D2 L)
  const inner = (m, q) => half(m) && ax(m) !== ax(q);
  if(goal === '0c4e' && n >= 4){
    const [q1, h1, h2, q2] = [t(4), t(3), t(2), t(1)];
    if(isSide(q1) && isSide(q2) && ZC_OPP[q1[0]] === q2[0] && inner(h1, q1) && inner(h2, q1)
       && ax(h1) === ax(h2) && h1[0] !== h2[0]) return true;
  }
  if(goal === '0c2e' && n >= 5){
    const [q1, h1, g, h2, q2] = [t(5), t(4), t(3), t(2), t(1)];
    // the same side face at both ends with the same inner face (R U2 F2 U2 R), or opposite
    // side faces with opposite inner faces (R U2 B2 D2 L)
    const ends = q1[0] === q2[0] ? h1[0] === h2[0] : ZC_OPP[q1[0]] === q2[0] && ZC_OPP[h1[0]] === h2[0];
    if(isSide(q1) && isSide(q2) && inner(h1, q1) && inner(h2, q1) && ax(h1) === ax(h2) && ends
       && inner(g, q1) && ax(g) !== ax(h1)) return true;
  }
  if(goal === '0c8e' && n >= 6){
    const [q1, a1, a2, b1, b2, q2] = [t(6), t(5), t(4), t(3), t(2), t(1)];
    if(isSide(q1) && isSide(q2) && q1[0] === q2[0] && [a1, a2, b1, b2].every(m => inner(m, q1))
       && ax(a1) === ax(a2) && a1[0] !== a2[0] && ax(b1) === ax(b2) && b1[0] !== b2[0] && ax(a1) !== ax(b1)) return true;
  }
  return false;
}
// a DR step (y.nm, y.im on axis y.axis) ending in the trigger on either side
const zcTrig = (goal, y) => zcTrigTail(goal, y.nm, y.axis) || zcTrigTail(goal, y.im, y.axis);
// the variants of a sequence's last block that differ from it by DR moves of axis dra:
// a half turn on any face of the block, or any turn when the block is on the DR axis
function blockVariants(seq, dra){
  const bl = [];
  if(seq.length){
    const ax = C.FACE_AXIS[seq[seq.length - 1][0]];
    for(let k = seq.length - 1; k >= 0 && C.FACE_AXIS[seq[k][0]] === ax; k--)
      bl.push({ k, f: seq[k][0], a: C.MOVE_AMT[seq[k]] });
  }
  const steps = bl.length && C.FACE_AXIS[bl[0].f] === dra ? [0, 1, 2, 3] : [0, 2];
  const out = [];
  // bl[0] is the last move: going from it backwards, a removal never shifts an index
  // still to be visited
  const rec = (j, s2, ed) => {
    if(j >= bl.length){ out.push({ seq: s2, ed }); return; }
    for(const d of steps){
      if(!d){ rec(j + 1, s2, ed); continue; }
      const b = bl[j], a2 = (b.a + d) % 4, s3 = s2.slice();
      if(a2) s3[b.k] = C.mkMove(b.f, a2); else s3.splice(b.k, 1);
      rec(j + 1, s3, ed.concat([{ f: b.f, a: a2 }]));
    }
  };
  rec(0, seq.slice(), []);
  return out;
}
// the printed lines with a variant applied: each changed face is the last move of that
// face on its side, in whichever line prints it; a dropped move lowers the later counts
function editLines(lines, seq, ed, inv){
  const out = seq.slice();
  for(const { f, a } of ed){
    let k = -1; for(let j = out.length - 1; j >= 0; j--) if(out[j][0] === f){ k = j; break; }
    if(k < 0) continue;
    const mv = out[k];
    if(a) out[k] = C.mkMove(f, a); else out.splice(k, 1);
    for(let li = lines.length - 1; li >= 0; li--){
      const t = lines[li][0];
      const o = t.indexOf('('), nPart = (o < 0 ? t : t.slice(0, o)).trim(),
            iPart = o < 0 ? '' : t.slice(o).replace(/[()]/g, '').trim();
      const toks = (inv ? iPart : nPart).split(' ').filter(z => z && z !== '.');
      const j = toks.lastIndexOf(mv);
      if(j < 0) continue;
      if(a) toks[j] = C.mkMove(f, a); else toks.splice(j, 1);
      const nTxt = inv ? nPart.replace(/^\.$/, '') : toks.join(' ');
      const iTxt = inv ? toks.join(' ') : iPart;
      lines[li][0] = [nTxt, iTxt ? '(' + iTxt + ')' : ''].filter(Boolean).join(' ') || '.';
      if(!a) for(let lj = li; lj < lines.length; lj++) lines[lj][2] -= 1;
      break;
    }
  }
  return out;
}
// the DR steps of a DR-0cXe row and a lower bound on each total, cached on the row
// Pools kept between jobs (a worker keeps them while it lives), so finishing again after
// a reading setting changed costs no new pool: per scramble, row and settings.
const POOLS = { scr: null, m: new Map() };
const poolMemo = (scramble, key, make) => {
  if(POOLS.scr !== scramble || POOLS.m.size > 6000){ POOLS.scr = scramble; POOLS.m.clear(); }
  let v = POOLS.m.get(key); if(v === undefined){ v = make(); POOLS.m.set(key, v); }
  return v; };
const rowKey = x => x.axis + '|' + x.nm.join(' ') + '|' + x.im.join(' ');
function zcPool(x, scramble, fx = ZX_DEF){
  const fk = scramble + '|' + JSON.stringify(fx);
  if(x.__zp && x.__zp.key === fk) return x.__zp;
  return poolMemo(scramble, 'z|' + x.goal + '|' + rowKey(x) + '|' + fk, () => zcPoolMake(x, scramble, fx, fk));
}
function zcPoolMake(x, scramble, fx, fk){
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  // the DR-0cXe state as a scramble of its own: the inverse side first, then the normal side
  const S1 = C.invertSeq(x.im).concat(C.parseScramble(scramble), x.nm).join(' ');
  const steps = L => run(S1, { goals: ['DR'], max: { DR: L }, niss: true, lite: true }).DR.list;
  const TOP = 10;
  let list = [];
  if(fx.mode === 'len') list = steps(fx.len);
  else {
    let L = 1; for(; L <= TOP; L++){ list = steps(L); if(list.length) break; }
    if(list.length){
      const mins = {}; for(const y of list) mins[y.side] = Math.min(mins[y.side] ?? 99, y.len);
      const gmin = Math.min(...Object.values(mins));
      const D = Math.min(TOP, gmin + fx.plus + (fx.sep ? 2 : 0));
      // Only as deep as the steps that are kept: each side's own shortest (within D) + plus.
      // The one-sided shortest comes from cheap one-sided searches, the NISS one from NISS
      // searches one length at a time; the list then holds every step the filter below
      // keeps, the same as a search to D would.
      let Dp = D;
      if(fx.sep){
        const steps1 = L2 => run(S1, { goals: ['DR'], max: { DR: L2 }, niss: false, lite: true }).DR.list;
        for(let L2 = gmin + 1; L2 <= D && (mins.n == null || mins.i == null); L2++)
          for(const y of steps1(L2)) mins[y.side] = Math.min(mins[y.side] ?? 99, y.len);
        for(let L2 = gmin + 1; L2 <= D && mins.niss == null; L2++)
          for(const y of steps(L2)) mins[y.side] = Math.min(mins[y.side] ?? 99, y.len);
        Dp = Math.min(D, Math.max(...['n', 'i', 'niss'].filter(t => mins[t] != null && mins[t] <= D).map(t => mins[t] + fx.plus)));
      }
      list = steps(Dp);
      const top = {}; for(const y of list) top[y.side] = Math.min(top[y.side] ?? 99, y.len);
      list = list.filter(y => y.len <= (fx.sep ? top[y.side] : gmin) + fx.plus);
    }
  }
  // prefer the DR steps that end in a trigger, when there are any
  let trig = false;
  if(fx.trig !== false && x.goal){
    const tl = list.filter(y => zcTrig(x.goal, y));
    if(tl.length){ list = tl; trig = true; }
  }
  // one entry per DR step; its last-block variants are opened only when the step can
  // still reach the target.  A variant changes at most the moves of the two last blocks,
  // so its total is at least the step's bound less twice their length.
  const blkLen = seq => { if(!seq.length) return 0; const ax = C.FACE_AXIS[seq[seq.length - 1][0]];
    let n = 0; for(let k = seq.length - 1; k >= 0 && C.FACE_AXIS[seq[k][0]] === ax; k--) n++; return n; };
  const pool = [];
  for(const y of list){
    const N = x.nm.concat(y.nm), I = x.im.concat(y.im);
    const node = frameNode(X0, N, I);
    if(!C.isDR(node, y.axis)) continue;
    const dom = S.toDomino(node, y.axis);
    const D = reduce(N).length + reduce(I).length;
    pool.push({ y, N, I, lb: D + S.finishLB(dom) - 2 * (blkLen(N) + blkLen(I)), k: pool.length });
  }
  pool.sort((u, v) => u.lb - v.lb || u.k - v.k);
  return (x.__zp = { key: fk, X0, pool, trig, lb: pool.length ? pool[0].lb : 99 });
}
// cap: only a total of at most cap is wanted; null when the row cannot get there
// ---- the optimal from one row picked in All results ----
// DR: the optimal finish (in the qt limits, then the fewest quarter turns), over every way
// the last block of each side can meet it - the same as the Best solutions' finish.
// DR-Xs: slice fix and finish (feFinish), DR-0cXe: DR and finish (zcFinish), both exact
// in their settings.  pseudo DR: the best finish with up to 4 layer moves (psFinish).
function drRowFinish(x, scramble, qt, brk = null){
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble)), a = x.axis;
  const cand = [];
  for(const vn of blockVariants(x.nm, a)) for(const vi of blockVariants(x.im, a)){
    const node = frameNode(X0, vn.seq, vi.seq);
    if(!C.isDR(node, a)) continue;
    const dom = S.toDomino(node, a), D = vn.seq.length + vi.seq.length;
    cand.push({ N: vn.seq, I: vi.seq, node, dom, D, lb: D + S.finishLB(dom) });
  }
  cand.sort((u, v) => u.lb - v.lb);
  let best = null;
  for(const e of cand){
    const top = best ? best.total : Infinity;
    if(e.lb > top) break;
    const qc = S.qtCap(e.dom, qt);
    const fl = S.finishLen(e.dom, Math.min(top - e.D + 2, 30), qc);
    if(fl < 0) continue;
    let q = S.qtLB(e.dom);
    while(q < Math.min(qc, 24) && S.finishLen(e.dom, fl, q) < 0) q++;
    const r = S.htrFinish(e.dom, 4, 300, fl, Math.min(q, qc));
    if(!r) continue;
    const hn = S.fromDomino(r.nm, a), hi = S.fromDomino(r.im, a), hfin = S.fromDomino(r.fin, a);
    const lin = reduce(e.N.concat(hn, hfin, C.invertSeq(hi), C.invertSeq(e.I)));
    const qn = S.qtOf(r.nm.concat(r.fin, C.invertSeq(r.im)));      // in the DR frame
    if(best && (lin.length > best.total || (lin.length === best.total && (qn > best.qt ||
        (qn === best.qt && r.htr >= best.htr))))) continue;
    best = { total: lin.length, lin, qt: qn, htr: r.htr, e, hf: { nm: hn, im: hi, fin: hfin } };
  }
  // DR-breaking finishes that beat the best so far (each variant of the last blocks)
  let bb = null;
  // (a tie in length goes to the one written without a cancellation at the DR joint)
  if(brk && (brk.h1 || brk.ax || brk.h2)) for(const e of cand){
    const top = bb ? bb.lin.length : (best ? best.total : 99) - 1;
    // +2: the finish may cancel into the DR's last moves (B + F B' ... is 2 moves shorter)
    const cap = top - e.D + 2;
    if(cap < 1 || e.lb - BRK_SL > top) continue;
    const r = brkFinish(X0, e.N, e.I, e.dom, a, cap, brk, 1500, S.qtCap(e.dom, qt));
    if(!r || r.lin.length > top) continue;
    const wr = e.D + r.F.length;
    if(!bb || r.lin.length < bb.lin.length || wr < bb.wr) bb = { ...r, e, wr };
  }
  if(bb){
    const e = bb.e, sub = htrOf(e.node, a);
    const seg = [e.N.join(' '), e.I.length ? '(' + e.I.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
    if(bb.alt){
      const fw = finWrite(bb.alt, !e.N.length && e.I.length > 0);
      return { total: bb.lin.length, lin: bb.lin, qt: bb.qt,
               lines: [[seg, 'DR (' + AX[a] + (sub ? ', ' + sub.name + ',' + sub.edges + 'e' : '') + ')', e.D]],
               finText: fw.finText, htrText: fw.htrText, restText: fw.restText, htrMoves: fw.htrLen };
    }
    return { total: bb.lin.length, lin: bb.lin, qt: bb.qt, brk: bb.type,
             lines: [[seg, 'DR (' + AX[a] + (sub ? ', ' + sub.name + ',' + sub.edges + 'e' : '') + ')', e.D]],
             finText: bb.F.join(' '), brkRows: brkRowsOf(bb.rows, e.D, bb.lin.length) };
  }
  if(!best) return null;
  const e = best.e, sub = htrOf(e.node, a);
  const seg = [e.N.join(' '), e.I.length ? '(' + e.I.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
  const fw = finWrite(best.hf, !e.N.length && e.I.length > 0);
  return { total: best.total, lin: best.lin, qt: best.qt,
           lines: [[seg, 'DR (' + AX[a] + (sub ? ', ' + sub.name + ',' + sub.edges + 'e' : '') + ')', e.D]],
           finText: fw.finText, htrText: fw.htrText, restText: fw.restText, htrMoves: fw.htrLen };
}
function rowFinish(x, scramble, g, o = {}){
  x = { ...x, goal: g };
  const segOf = (n, i) => [n.join(' '), i.length ? '(' + i.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
  // o.from: the first step (EO, wrong-axis EO, ...) the row is read through, as in Best
  // solutions; without it (or if it does not read) the row is written as one line
  const fr = o.from && o.from !== 'all' ? o.from : null;
  if(g === 'DR'){
    if(fr && (o.drTries || o.drLim)){
      const fl = { edh: fr === 'eo', wrongAxis: fr === 'wa', eoFree: fr === 'ef' };
      for(const L of o.drTries || [o.drLim]){
        let v = null;
        try{ v = verbalise([x], { ...L, ...fl, qt: o.qt }, scramble); }catch(e){}
        if(v && v.length) return v.slice().sort((p, q) => p.total - q.total || (p.qt || 0) - (q.qt || 0))[0];
      }
    }
    return drRowFinish(x, scramble, o.qt, o.brk);
  }
  if(/^fe/.test(g)){
    const f = feFinish(x, scramble, g, o.fx || FX_DEF, o.qt);
    if(!f) return null;
    let r = null;
    if(fr === 'seo') for(const XS of o.xsTries || [o.xsSet]){
      try{ r = xsRead(x, scramble, XS); }catch(e){}
      if(r) break;
    }
    return { total: f.total, lin: f.lin, lines: [...(r ? [...r.lines.slice(0, -1), [r.lines[r.lines.length - 1][0], o.lab, x.len]]
                                                       : [[segOf(x.nm, x.im), o.lab, x.len]]),
             [f.fixText || '.', 'slice fix \u2192 DR (' + AX[f.axis] + ', ' + f.sub.name + ',' + f.sub.edges + 'e)', f.drLen]],
             finText: f.finText, htrText: f.htrText, restText: f.restText, htrMoves: f.htrMoves };
  }
  if(/^0c/.test(g)){
    if(fr) for(const Z of o.zcTries || [o.set || {}]){
      const r = zcFinish({ ...x }, scramble, { ...Z, eoOn: fr === 'eo', shOn: fr === 'sh' },
                         o.zfx || ZX_DEF, o.qt);
      if(r) return r;
    }
    return zcFinish(x, scramble, { ...(o.set || {}), rowLab: o.lab }, o.zfx || ZX_DEF, o.qt);
  }
  if(g === 'pseudo'){
    if(fr && (o.psTries || o.psSet)) for(const P of o.psTries || [o.psSet]){
      const ln = P.lanes || {};
      const lim = { ...P, noStaged: true, qt: o.qt, span: null,
                    lanes: { n: { ...(ln.n || {}), on: fr === 'eo' }, z: { ...(ln.z || {}), on: fr === 'z' } } };
      let r = null;
      try{ r = pseudoRoute([x], lim, scramble); }catch(e){}
      if(r) return { ...r, approx: true };
    }
    const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
    const node = frameNode(X0, x.nm, x.im);
    const f = psFinish(node, x.axis, x.layer, PS_K, 30, o.qt);
    if(!f) return null;
    // the row, its DR, then the finish written as in Best solutions
    const drNode = C.applySeq(node, f.toDR), h = htrOf(drNode, f.drAxis);
    const tl = psTail(drNode, f.drAxis, f.fin, x.nm.concat(f.toDR), x.im, o.qt);
    return { total: tl.lin.length, lin: tl.lin, approx: true,
             lines: [[segOf(x.nm, x.im), o.lab, x.len],
                     [f.toDR.join(' ') || '.', 'DR (' + AX[f.drAxis] + (h ? ', ' + h.name + ',' + h.edges + 'e' : '') + ')', tl.before]],
             finText: tl.finText, htrText: tl.htrText, restText: tl.restText, htrMoves: tl.htrMoves };
  }
  return null;
}
function zcFinish(x, scramble, set, fx = ZX_DEF, qt = null, cap = Infinity){
  if(x.__zf !== undefined) return x.__zf;
  // a row picked by hand (set.rowLab) is finished from its own state, read or not
  const r0 = set && set.rowLab
    ? { lines: [[[x.nm.join(' '), x.im.length ? '(' + x.im.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.',
                 set.rowLab, x.nm.length + x.im.length]] }
    : zcRead(x, scramble, set);
  if(!r0){ delete x.__zp; return (x.__zf = null); }
  const { pool, X0, trig } = zcPool(x, scramble, fx);
  let best = null;
  const open = st => {
    const out = [];
    for(const vn of blockVariants(st.N, st.y.axis)) for(const vi of blockVariants(st.I, st.y.axis)){
      const node = frameNode(X0, vn.seq, vi.seq);
      if(!C.isDR(node, st.y.axis) || ![0, 1, 2].every(t => t === st.y.axis || C.eoSolved(node, t))) continue;
      const dom = S.toDomino(node, st.y.axis);
      const D = reduce(vn.seq).length + reduce(vi.seq).length;
      out.push({ y: st.y, N: vn.seq, I: vi.seq, en: vn.ed, ei: vi.ed, dom, D, lb: D + S.finishLB(dom) });
    }
    return out.sort((u, v) => u.lb - v.lb);
  };
  for(const st of pool){
    if(st.lb > Math.min(best ? best.total : Infinity, cap)) break;
  for(const e of open(st)){
    const top = Math.min(best ? best.total : Infinity, cap);
    if(e.lb > top) break;
    const qc = S.qtCap(e.dom, qt);
    const fl = S.finishLen(e.dom, Math.min(top - e.D + 2, 30), qc);
    if(fl < 0) continue;
    // the fewest quarter turns among the optimal finishes
    let q = S.qtLB(e.dom);
    while(q < Math.min(qc, 24) && S.finishLen(e.dom, fl, q) < 0) q++;
    const r = S.htrFinish(e.dom, 4, 300, fl, Math.min(q, qc));
    if(!r) continue;
    const a = e.y.axis;
    const hn = S.fromDomino(r.nm, a), hi = S.fromDomino(r.im, a), hfin = S.fromDomino(r.fin, a);
    const lin = reduce(e.N.concat(hn, hfin, C.invertSeq(hi), C.invertSeq(e.I)));
    if(lin.length > top) continue;
    const qn = S.qtOf(r.nm.concat(r.fin, C.invertSeq(r.im)));      // in the DR frame
    if(best && (lin.length > best.total || (lin.length === best.total && (qn > best.qt ||
        (qn === best.qt && r.htr >= best.htr))))) continue;
    best = { total: lin.length, lin, qt: qn, htr: r.htr, e, hf: { nm: hn, im: hi, fin: hfin } };
  } }
  delete x.__zp;
  if(!best) return (x.__zf = null);
  // the lines: the reading up to the DR-0cXe, the DR step, the finish
  const e = best.e, y = e.y;
  const lines = r0.lines.map(l => l.slice());
  const seg = (n, i) => [n.join(' '), i.length ? '(' + i.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
  const hz = htrOf(frameNode(X0, e.N, e.I), y.axis);
  lines.push([seg(y.nm, y.im), 'DR (' + AX[y.axis] + (hz ? ', ' + hz.name + ',' + hz.edges + 'e' : '') + ')',
              x.nm.length + x.im.length + y.nm.length + y.im.length]);
  editLines(lines, x.nm.concat(y.nm), e.en, false);
  editLines(lines, x.im.concat(y.im), e.ei, true);
  const fw = finWrite(best.hf, lines[lines.length - 1][0].startsWith('('));
  return (x.__zf = { total: best.total, lin: best.lin, qt: best.qt, lines, trig, finText: fw.finText,
                     htrText: fw.htrText, restText: fw.restText, htrMoves: fw.htrLen,
                     fin: best.hf.nm.concat(best.hf.fin, C.invertSeq(best.hf.im)) });
}

// ===== FR subsets (the article "FR subsetの定義・名前の付け方・判断方法") =====
// The corner FR subset (52) and the edge FR subset (22) of a DR state, read in the DR
// frame the way the article reads them: column cycles, then the extra checks.  Checked
// against the definition (classes under FR moves before and after, and mirror): every
// corner and edge state gets the name of its own class, and the number in the name is
// its UT count to FR.
const FRS = (() => {
  const MV = ['U', 'U2', "U'", 'D', 'D2', "D'"];
  const mc = {}, me = {};
  for(const m of MV){ const st = C.applySeq(C.initState(), [m]); mc[m] = Array.from(st.cp); me[m] = Array.from(st.ep.slice(0, 8)); }
  const postC = (p, m) => p.map((_, k) => p[mc[m][k]]), postE = (p, m) => p.map((_, k) => p[me[m][k]]);
  const ringCanon = bits => { const n = bits.length; let best = null;
    for(const b of [bits, bits.slice().reverse()]) for(let r = 0; r < n; r++){
      const t = b.slice(r).concat(b.slice(0, r)).join(''); if(best === null || t < best) best = t; }
    return best; };
  const canon = rs => rs.map(ringCanon).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).join('・');
  const cs = t => canon(t.split('・').map(r => r.split('').map(Number)));
  // column cycle: down the column to the other layer, then to where that piece's partner is
  const cyc = p => { const pos = new Array(8); p.forEach((x, k) => pos[x] = k);
    const seen = new Array(8).fill(false), rings = [];
    for(let s0 = 0; s0 < 8; s0++){ if(seen[s0]) continue; const r = []; let k = s0;
      while(!seen[k]){ seen[k] = true; r.push(k); const q = (k + 4) % 8; seen[q] = true; r.push(q); k = pos[(p[q] + 4) % 8]; }
      rings.push(r); }
    return rings; };
  // ---- corners ----
  const sigC = p => { const bad = new Set(H.badPositions(p));
    let rings = cyc(p).map(r => r.map(k => bad.has(k) ? 1 : 0));
    if(rings.flat().filter(Boolean).length > 4) rings = rings.map(r => r.map(x => 1 - x));
    return canon(rings); };
  const T = [['0c0','00・00・00・00','0c0:0'],['0c0','0000・0000','0c0:2'],['0c3','00・00・0000','0c3:7α'],['0c3','00000000','0c3:7β'],['0c4','00・000000','0c4:6'],
    ['2c3','00・001001','2c3:3α'],['2c3','00・000011','2c3:3β|2c3:3γ'],['2c3','11・000000','2c3:3δ'],['2c3','00000101','2c3:5'],
    ['2c4','00・000101','2c4:4α'],['2c4','00001001','2c4:4β|2c4:4γ'],['2c4','0000・0101','2c4:4δ'],['2c4','00000011','2c4:6α|2c4:6β'],['2c4','00・00・0011','2c4:6γ|2c4:6δ'],['2c4','00・11・0000','2c4:6ε'],
    ['2c5','00010001','2c5:5α'],['2c5','00・00・0101','2c5:5β'],['2c5','0000・0011','2c5:7α|2c5:7β'],['2c5','00・00・00・11','2c5:7γ'],
    ['4a1','01010101','4a1:1'],['4a1','00110011','4a1:3α|4a1:3β'],['4a1','00・00・1111','4a1:5'],['4a1','11・11・0000','4a1:5'],
    ['4a2','00・00・11・11','4a2:4α'],['4a2','0000・1111','4a2:4β'],['4a2','0101・0101','4a2:6α'],['4a2','0011・0011','4a2:6β|4a2:6γ'],
    ['4a3','00101101',':5α'],['4a3','00・11・0011',':5β'],['4a3','00001111',':5γ'],['4a3','0011・0101',':7'],
    ['4a4','00101011',':6α'],['4a4','00・001111',':6β'],['4a4','11・000011',':6β'],
    ['4b2','00・11・0101','4b2:2α'],['4b2','0011・0011','4b2:2β'],['4b2','00・011011','4b2:4α'],['4b2','11・001001','4b2:4α'],['4b2','00010111','4b2:4β|4b2:4γ'],
    ['4b5','00・010111','4b5:5α'],['4b5','11・000101','4b5:5α'],['4b5','00011011','4b5:5β'],['4b5','00100111','4b5:5β']];
  const TAB = new Map();
  for(const [h, t, n] of T) for(const hh of h === '4a3' ? ['4a3','4b3'] : h === '4a4' ? ['4a4','4b4'] : [h])
    TAB.set(hh + '|' + cs(t), n.startsWith(':') ? hh + n : n);
  const has = (t, list) => list.some(x => cs(x) === t);
  // NISS partners: read again after U2, or after a quarter turn (4b2: both)
  const resolve = (p, n) => {
    if(!n || !n.includes('|')) return n;
    const a = n.split('|')[0], h = a.split(':')[0];
    const u2 = sigC(postC(p, 'U2')), q = sigC(postC(p, 'U'));
    if(h === '2c3') return has(u2, ['00・000011','11・000000']) ? '2c3:3β' : '2c3:3γ';
    if(a === '2c4:4β') return has(u2, ['00001001','0000・0101','00・00・0011']) ? '2c4:4β' : '2c4:4γ';
    if(a === '2c4:6α') return has(u2, ['00000011','00・00・0011','00・11・0000']) ? '2c4:6α' : '2c4:6β';
    if(a === '2c4:6γ') return has(u2, ['00000011','00・11・0000']) ? '2c4:6γ' : '2c4:6δ';
    if(h === '2c5') return has(u2, ['00010001','00・00・0101']) ? '2c5:7α' : '2c5:7β';
    if(h === '4a1') return has(q, ['0011・0011','00・11・0101','00・00・11・11','0000・1111']) ? '4a1:3α' : '4a1:3β';
    if(h === '4a2') return has(q, ['0011・0101','00・11・0011','00・00・1111','11・11・0000']) ? '4a2:6β' : '4a2:6γ';
    if(h === '4b2'){
      if(has(u2, ['00・011011','11・001001'])) return '4b2:4β';
      if(has(u2, ['00・11・0101','0011・0011'])) return '4b2:4γ';
      return has(q, ['00000101','00110011','00・00・1111','11・11・0000']) ? '4b2:4β' : '4b2:4γ';
    }
    return n;
  };
  const corner = cp => { const p = Array.from(cp); return resolve(p, TAB.get(S.htrSubset(p).name + '|' + sigC(p))) || null; };
  // ---- edges (the U/D-layer edges) ----
  const ORB = [0,0,1,1,0,0,1,1];          // M slice (F/B columns) or S slice (L/R)
  const COL = [0,2,1,3,0,2,1,3];          // F 0, L 1, B 2, R 3: clockwise seen from U
  const edge = (ep, four) => {
    let p = Array.from(ep).slice(0, 8);
    let nb = p.filter((x, k) => ORB[x] !== ORB[k]).length;
    if(nb > 4){ if(!four) return nb + 'e'; p = postE(postE(p, 'U'), "D'"); nb = 8 - nb; }
    const bad = k => ORB[p[k]] !== ORB[k];
    const ty = k => { const d = (COL[p[k]] - COL[k] + 4) % 4; return d === 0 ? 's' : d === 2 ? 'o' : d === 1 ? 'cw' : 'ccw'; };
    const rings = cyc(p), bits = rings.map(r => r.map(k => bad(k) ? 1 : 0)), sg = canon(bits);
    const per = [0, 0, 0, 0]; for(let k = 0; k < 8; k++) if(bad(k)) per[COL[k]]++;
    const pl = nb === 0 ? '0e' : nb === 2 ? '2e' : per.every(x => x === 1) ? '4f'
             : per.filter(x => x === 2).length === 2 ? '4h' : '4g';
    const nm = t => pl + ':' + t, all = [0,1,2,3,4,5,6,7];
    const two = () => rings.filter(r => r.length === 2), lng = () => rings.find(r => r.length === 6);
    if(pl === '0e'){
      if(sg === cs('00・00・00・00')){ const t = all.map(ty); return nm(t.every(x => x === t[0]) ? '0' : '4'); }
      if(sg === cs('0000・0000')) return nm('2');
      if(sg === cs('00・00・0000')) return nm('3');
    }
    if(pl === '2e'){
      if(sg === cs('00010001')){ const g = all.filter(k => !bad(k)).map(ty); return nm(g.filter(x => x === g[0]).length === 3 ? '2α' : '3β'); }
      if(sg === cs('00・00・0101')){ const t2 = two(); return nm(ty(t2[0][0]) === ty(t2[1][0]) ? '2β' : '4'); }
      if(sg === cs('00・000101')){ const t0 = ty(two()[0][0]); return nm(lng().filter(k => !bad(k) && ty(k) === t0).length === 3 ? '3α' : '3γ'); }
    }
    if(pl === '4f'){
      if(sg === cs('01010101')){ const g = all.filter(k => !bad(k)).map(ty); return nm(g.every(x => x === g[0]) ? '1' : '3γ'); }
      if(sg === cs('0101・0101')) return nm('2');
      if(sg === cs('00101101')) return nm('3α');
      if(sg === cs('0011・0011')) return nm('3β');
    }
    if(pl === '4g'){
      if(sg === cs('00・011011')){ const t0 = ty(two()[0][0]); return nm(lng().filter(k => !bad(k)).every(k => ty(k) === t0) ? '2' : '3β'); }
      if(sg === cs('001001・11')){ const t0 = ty(two()[0][0]); return nm(lng().filter(k => bad(k)).every(k => ty(k) === t0) ? '2' : '3β'); }
      if(sg === cs('00101101')) return nm('3α');
      if(sg === cs('00・0011・11')) return nm('3γ');
    }
    if(pl === '4h'){
      if(sg === cs('00・0011・11')) return nm('3γ');
      if(sg === cs('0011・0011')) return nm('3β');
      if(sg === cs('00・00・11・11')) return nm('4');
    }
    return pl;
  };
  // "4a1:3α,4h:3β" for a DR state on axis a (null when it is not a DR there)
  const of = (node, a) => {
    if(!C.isDR(node, a)) return null;
    const d = S.toDomino(node, a), c = corner(d.cp);
    if(!c) return null;
    // 6 or 8 bad corners are read as 2 or 0 after a U D', so the edges are read after it too
    let ep = Array.from(d.ep).slice(0, 8);
    if(H.tetradN(d.cp) > 4) ep = postE(postE(ep, 'U'), "D'");
    return c + ',' + edge(ep, /^4/.test(c));
  };
  return { corner, edge, of };
})();
// the FR subset of a found DR row (kept on the row)
function frOf(x, scramble){
  if(x.__fr !== undefined) return x.__fr;
  try{ const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
       return (x.__fr = FRS.of(frameNode(X0, x.nm, x.im), x.axis)); }catch(e){ return (x.__fr = null); }
}

// ===== DR-breaking finishes =====
// A finish from a DR (UD frame) that leaves the DR on the way.  Three kinds:
//  h1 (HTR-1s):   a kernel s1 W s2 - two opposite-face quarter turns on a side axis, half
//                 turns, two more on the same axis (R L' U2 R' L) - after or before DR moves
//  ax (axis switch, "4a1,4e"): DR moves to a state that is a DR on a second axis too,
//                 then that axis's DR moves (U R2 U | F U2 R2 L2 D2 B')
//  h2 (HTR-2s):   a kernel A Z A' - two slices on two axes, one or two moves, the two slices
//                 back (R' L U' D | R | U D' R L')
// Kernels are DR elements, so "kernel then DR moves" and "DR moves then kernel" are both
// DR-move finishes of a composed state (K then D for the kernel at the end, D then K for
// the kernel at the start).  Only kernels a DR-move sequence of the same length cannot
// replace are kept, one per effect (the shortest).
const BRK = (() => {
  let KS = null, T2 = null;
  const I0 = () => C.initState();
  const stOf = seq => C.applySeq(C.initState(), seq);
  const domOf = s => ({ cp: Int8Array.from(s.cp), ep: Int8Array.from(s.ep) });
  // "a then b" for domino perms
  const cmp = (a, b) => { const cp = new Int8Array(8), ep = new Int8Array(12);
    for(let p = 0; p < 8; p++) cp[p] = a.cp[b.cp[p]];
    for(let p = 0; p < 12; p++) ep[p] = a.ep[b.ep[p]];
    return { cp, ep }; };
  const keyOf = d => d.cp.join('') + '|' + d.ep.join(',');
  const f4 = [6, 2, 1, 1];
  const rank4 = p => { let r = 0; for(let i = 0; i < 4; i++){ let c = 0; for(let j = i + 1; j < 4; j++) if(p[j] < p[i]) c++; r += c * f4[i]; } return r; };
  const idx4 = i => { const av = [0, 1, 2, 3], p = new Int8Array(4);
    for(let k = 0; k < 4; k++){ const q = (i / f4[k]) | 0; i %= f4[k]; p[k] = av.splice(q, 1)[0]; } return p; };
  const okSeq = seq => { for(let i = 1; i < seq.length; i++){
      const a = seq[i - 1][0], b = seq[i][0];
      if(a === b) return false;
      if(C.FACE_AXIS[a] === C.FACE_AXIS[b] && 'URFDLB'.indexOf(a) > 'URFDLB'.indexOf(b)) return false; }
    return true; };
  const seqs = (moves, n) => { let out = [[]];
    const all = [];
    for(let k = 0; k < n; k++){ const nx = [];
      for(const s of out) for(const m of moves){ const t = s.concat([m]); if(okSeq(t)){ nx.push(t); all.push(t); } }
      out = nx; }
    return all; };
  const Q = f => [f, f + "'"];
  const pairs = (a, b) => [[a, b], [a, b + "'"], [a + "'", b], [a + "'", b + "'"]];
  const slices = (a, b) => [[a, b + "'"], [a + "'", b]];
  const AXF = { 0: ['U', 'D'], 1: ['R', 'L'], 2: ['F', 'B'] };
  function kernels(){
    if(KS) return KS;
    const best = new Map();
    const add = (type, parts) => {
      const seq = [].concat(...parts);
      if(!okSeq(seq)) return;
      const s = stOf(seq);
      if(!C.isDR(s, 0)) return;
      const d = domOf(s), k = keyOf(d);
      const o = best.get(k);
      if(o && o.len <= seq.length) return;
      best.set(k, { type, parts, seq, len: seq.length, dom: d, qt: S.qtOf(seq) });
    };
    // h1: s1 W s2 on a side axis, W 1 to 3 half turns off that axis
    for(const ax of [1, 2]){
      const [a, b] = AXF[ax];
      const H = ['U2', 'D2', ...[1, 2].filter(t => t !== ax).flatMap(t => AXF[t].map(f => f + '2'))];
      const W = seqs(H, 3);
      for(const s1 of pairs(a, b)) for(const w of W) for(const s2 of pairs(a, b)) add('h1', [s1, w.concat(s2)]);
    }
    // h2: A Z A' with two slices on two axes, Z one or two moves
    const ALL = C.MOVES;
    const Z = seqs(ALL, 2);
    for(const x of [0, 1, 2]) for(const y of [0, 1, 2]){ if(x === y) continue;
      for(const a1 of slices(...AXF[x])) for(const a2 of slices(...AXF[y]))
        for(const b2 of slices(...AXF[y])) for(const b1 of slices(...AXF[x]))
          for(const z of Z) add('h2', [a1.concat(a2), z, b2.concat(b1)]);
    }
    // keep a kernel only if no DR-move sequence of its length (or less) does the same
    KS = [...best.values()].filter(k => S.finishLen(k.dom, k.len) < 0);
    KS.sort((u, v) => u.len - v.len);
    return KS;
  }
  // ---- axis switch: DR moves to a DR on a second axis b, then b's DR moves ----
  function tab2(){
    if(T2) return T2;
    const F = S.buildFinish();
    const DMV = ['U','U2',"U'",'D','D2',"D'",'R2','L2','F2','B2'];
    const ueM = DMV.map(m => stOf([m]).ep.slice(0, 8));
    const layer = f => { const e = stOf([f]).ep; const r = new Set(); for(let p = 0; p < 12; p++) if(e[p] !== p) r.add(p); return r; };
    // the 70 ways to place four marked pieces on the eight U/D-layer positions
    const M2I = new Int16Array(256).fill(-1), I2M = [];
    for(let m = 0; m < 256; m++){ let c = 0; for(let k = 0; k < 8; k++) if(m >> k & 1) c++; if(c === 4){ M2I[m] = I2M.length; I2M.push(m); } }
    const MM = ueM.map(pm => { const t = new Int16Array(70);
      for(let i = 0; i < 70; i++){ const m = I2M[i]; let r = 0; for(let p = 0; p < 8; p++) if(m >> pm[p] & 1) r |= 1 << p; t[i] = M2I[r]; }
      return t; });
    // the goal: an HTR (corners in the half-turn group, M edges on M, S on S)
    const g96 = new Uint8Array(40320);
    { const hm = ['U2','D2','R2','L2','F2','B2'], q = [I0()]; g96[0] = 1;
      for(let i = 0; i < q.length; i++) for(const m of hm){ const s2 = C.applyMove(q[i], m), k = H.permIndex(s2.cp);
        if(!g96[k]){ g96[k] = 1; q.push(s2); } } }
    const L1 = layer('F'), L2 = layer('B');
    let tm = 0; for(let p = 0; p < 8; p++) if(!L1.has(p) && !L2.has(p)) tm |= 1 << p;
    const tgt = M2I[tm];
    const dist = new Uint8Array(40320 * 70).fill(255);
    const q = new Int32Array(40320 * 70); let h = 0, t = 0;
    for(let c = 0; c < 40320; c++) if(g96[c]){ dist[c * 70 + tgt] = 0; q[t++] = c * 70 + tgt; }
    while(h < t){ const s2 = q[h++], c = (s2 / 70) | 0, m = s2 % 70, nd = dist[s2] + 1;
      for(let k = 0; k < 10; k++){ const ns = F.CP[k][c] * 70 + MM[k][m]; if(dist[ns] === 255){ dist[ns] = nd; q[t++] = ns; } } }
    const per = { tm, dist, g96 };
    return (T2 = { F, DMV, MM, M2I, per });
  }
  const maskOf = (ep, tm) => { let r = 0; for(let p = 0; p < 8; p++) if(tm >> ep[p] & 1) r |= 1 << p; return r; };
  // the shortest axis-switch finish of at most `cap` moves, or null
  function axisSwitch(D, cap, budget, qcap = Infinity){
    const T = tab2(), F = T.F, P = T.per, dist = P.dist;
    const ue0 = new Int8Array(8); for(let i = 0; i < 8; i++) ue0[i] = D.ep[i];
    const se0 = new Int8Array(4); for(let i = 0; i < 4; i++) se0[i] = D.ep[8 + i] - 8;
    let best = null, B = cap, nodes = 0, done = true;
    const path = [];
    const maxNodes = Infinity;   // no cut: every axis-switch finish within the cap is searched
    // DR moves to an HTR (counted at the move that enters it: half turns after that stay
    // in the HTR and belong to the finish), then a DR finish on axis RL or FB
    const run = (a, u, s, m, dep, lf, inH) => {
      if(++nodes > maxNodes) throw 'time';
      const h = dist[a * 70 + m];
      // a finish on the second axis only helps if it is shorter than the DR-move finish
      // from the same HTR, and no such finish has fewer than 5 moves
      if(dep + h + 5 > B) return;
      if(h === 0 && !inH && (qcap === Infinity || S.qtOf(path.slice(0, dep)) <= qcap)){
        const cp = H.indexPerm(a), ue = H.indexPerm(u), se = idx4(s);
        const ep = new Int8Array(12); for(let i = 0; i < 8; i++) ep[i] = ue[i]; for(let i = 0; i < 4; i++) ep[8 + i] = se[i] + 8;
        for(const b of [1, 2]){
          const db = S.toDomino({ cp, ep }, b);
          if(dep + Math.max(5, S.finishLB(db)) > B) continue;
          const L = S.finishLen(db, B - dep);
          if(L > 0){ best = { b, P: path.slice(0, dep), db, L, len: dep + L }; B = dep + L - 1; }
        }
      }
      for(let k = 0; k < 10; k++){
        const mv = T.DMV[k], f = mv[0];
        if(f === lf) continue;
        if(lf && C.FACE_AXIS[f] === C.FACE_AXIS[lf] && 'URFDLB'.indexOf(lf) > 'URFDLB'.indexOf(f)) continue;
        if(h === 0 && mv[1] === '2') continue;            // stays in the HTR
        path[dep] = mv;
        run(F.CP[k][a], F.UE[k][u], F.SE[k][s], T.MM[k][m], dep + 1, f, h === 0);
      }
    };
    try{ run(H.permIndex(D.cp), H.permIndex(ue0), rank4(se0), T.M2I[maskOf(D.ep, P.tm)], 0, '', false); }
    catch(e){ if(e !== 'time') throw e; done = false; }
    if(!best) return done ? null : { timeout: true };
    const R = S.fromDomino(S.solveFinish(best.db, 1, best.L, best.L).sols[0], best.b);
    // the switch: the moves up to the first quarter turn of axis b (half turns before it
    // keep both DRs)
    const j = R.findIndex(m => C.FACE_AXIS[m[0]] === best.b && m[1] !== '2');
    return { type: 'ax', len: best.len, P: best.P, x: R.slice(0, j + 1), R: R.slice(j + 1), b: best.b, timeout: !done };
  }
  // is a UD-frame domino state an HTR?
  let G96 = null;
  function isHTR(d){
    if(!G96){ G96 = new Set(); const hm = ['U2','D2','R2','L2','F2','B2'];
      const q = [I0()]; G96.add(H.permIndex(q[0].cp));
      for(let i = 0; i < q.length; i++) for(const m of hm){ const s = C.applyMove(q[i], m), k = H.permIndex(s.cp); if(!G96.has(k)){ G96.add(k); q.push(s); } } }
    if(!G96.has(H.permIndex(d.cp))) return false;
    const T = tab2();
    return maskOf(d.ep, T.per.tm) === T.per.tm;
  }
  // the shortest DR-breaking finish of the kinds in `on` ({h1, ax, h2}) of at most cap
  // moves, for a UD-frame DR state D.  Returns the finish in parts (UD frame).
  // qcap: the most quarter turns, counted as the qt limits count them in the UD frame (U, D;
  // a U D' slice is 0; quarter turns of the side faces - R L', a second axis's F B - are
  // not counted)
  function find(D, cap, on, budget = 3000, qcap = Infinity){
    let best = null, B = cap;
    if(on.h1 || on.h2){
      for(const K of kernels()){
        if(K.len > B) break;
        if(!on[K.type]) continue;
        for(const end of [true, false]){
          const X = end ? cmp(K.dom, D) : cmp(D, K.dom);
          const rem = B - K.len, qc = qcap - K.qt;
          if(qc < 0 || S.finishLB(X) > rem) continue;
          const L = S.finishLen(X, rem, qc);
          if(L < 0) continue;
          best = { type: K.type, K, end, X, L, qc, len: K.len + L }; B = best.len - 1;
        }
      }
    }
    let ax = null;
    if(on.ax && B >= 2){ ax = axisSwitch(D, B, budget, qcap); if(ax && ax.timeout && !ax.len) ax = null; }
    if(ax) return ax;
    if(!best) return null;
    const P = best.L ? S.solveFinish(best.X, 1, best.L, best.L, best.qc).sols[0] : [];
    return { type: best.type, len: best.len, P, parts: best.K.parts, end: best.end };
  }
  // the finish as rows [moves, label] in the UD frame, in the order they are played
  function rows(r, D){
    const out = [];
    if(r.type === 'ax'){
      if(r.P.length){ const d = r.P.reduce((s, m) => cmp(s, domOf(stOf([m]))), D);
        out.push([r.P, isHTR(d) ? 'HTR' : 'setup']); }
      out.push([r.x, 'axis switch'], [r.R, 'finish']);
      return out;
    }
    const kp = r.type === 'h1' ? [[r.parts[0], 'HTR-1s'], [r.parts[1], 'finish']]
                               : [[r.parts[0], 'DR-2s'], [r.parts[1], 'HTR-2s'], [r.parts[2], 'finish']];
    if(r.end){
      if(r.P.length){ const d = r.P.reduce((s, m) => cmp(s, domOf(stOf([m]))), D);
        out.push([r.P, isHTR(d) ? 'HTR' : 'setup']); }
      out.push(...kp);
    } else {
      // the kernel first: its last part no longer ends the solve
      out.push(...kp.slice(0, -1), [kp[kp.length - 1][0], 'DR'], [r.P, 'finish']);
    }
    return out;
  }
  return { kernels, find, rows, tab2, isHTR };
})();
// a DR-breaking finish for a DR twin (normal-side nm2, inverse im2, DR axis ax, the
// UD-frame state dom), as an exact() result, if it beats `cap` moves of finish
const BRK_SL = 2;
function brkFinish(X0, nm2, im2, dom, ax, cap, on, budget = 1500, qcap = Infinity){
  if(!on || cap < 1) return null;
  const r = BRK.find(dom, cap, on, budget, qcap);
  if(!r || r.timeout && !r.len) return null;
  const rowsU = BRK.rows(r, dom);
  const qt = S.qtOf([].concat(...rowsU.map(z => z[0])));
  if(qt > qcap) return null;
  const rows = rowsU.map(([mv, lab]) => [S.fromDomino(mv, ax), lab]);
  const F = [].concat(...rows.map(z => z[0]));
  // the axis switch row is named by the DR it makes, as the DR lines are
  const k = rows.findIndex(z => z[1] === 'axis switch');
  // (an empty switch row - the HTR already reached - has no move to name the axis by)
  if(k >= 0 && rows[k][0].length){
    const pre = [].concat(...rows.slice(0, k + 1).map(z => z[0]));
    const xm = rows[k][0];
    const b = C.FACE_AXIS[xm[xm.length - 1][0]];
    const node = frameNode(X0, nm2.concat(pre), im2);
    const sub = C.isDR(node, b) ? htrOf(node, b) : null;
    rows[k][1] = 'DR (' + AX[b] + (sub ? ', ' + sub.name + ',' + sub.edges + 'e' : '') + ')';
  }
  const lin = reduce(nm2.concat(F, C.invertSeq(im2)));
  const st = C.applySeq(X0, lin);
  for(let q = 0; q < 12; q++) if(st.ep[q] !== q || st.eo[0][q]) return null;
  for(let q = 0; q < 8; q++) if(st.cp[q] !== q || st.co[q] !== 0) return null;
  // The same moves are often an ordinary HTR + finish when read on one side: DR moves up
  // to an HTR, then the rest (F B' L2 F' B ... on the normal side is (F2 D2 L2 U') HTR,
  // (L2 U2 L2 B' F L2 B F') finish on the inverse).  Then it is written that way and is
  // not a DR-breaking solution; the side with the shorter HTR is used.
  // (read on whole cubes in the real axis; the HTR test takes the DR-frame form)
  const node0 = frameNode(X0, nm2, im2);
  const drMove = m => C.FACE_AXIS[m[0]] === ax || C.MOVE_AMT[m] === 2;
  const htrAt = (s0, seq) => { let t = s0; if(BRK.isHTR(S.toDomino(t, ax))) return 0;
    for(let k = 0; k < seq.length; k++){ if(!drMove(seq[k])) return -1;
      t = C.applyMove(t, seq[k]); if(BRK.isHTR(S.toDomino(t, ax))) return k + 1; }
    return -1; };
  const G = C.invertSeq(F);
  const kN = htrAt(node0, F), kI = htrAt(S.invert(node0), G);
  let alt = null;
  if(kN >= 0 && (kI < 0 || kN <= kI))
    alt = { nm: F.slice(0, kN), im: [], fin: F.slice(kN), htr: kN };
  else if(kI >= 0)
    alt = { nm: [], im: G.slice(0, kI), fin: C.invertSeq(G.slice(kI)), htr: kI };
  return { F, rows, lin, type: r.type, qt, alt };
}
// the rows of a DR-breaking finish with running counts from n0; the last one carries the total
// (written as one finish line: the steps inside a breaking finish are not named)
function brkRowsOf(rows, n0, total){
  const mv = rows.flatMap(([m]) => m);
  return [[mv.join(' ') || '.', 'finish', total]];
}
// "U (R F')" lines -> "normal|inverse" moves before the last line (a reading's first steps)
function prefixKey(lines){ const n = [], i = [];
  for(const [t] of lines){ let inv = false;
    for(const tok of String(t).replace(/[()]/g, m => ' ' + m + ' ').split(/\s+/)){
      if(!tok || tok === '.') continue;
      if(tok === '(') inv = true; else if(tok === ')') inv = false; else (inv ? i : n).push(tok); } }
  return n.join(' ') + '|' + i.join(' '); }
// keep, of the rows read from one RZP (the same key), those up to that key's shortest + span
function spanKeep(items, keyOf, lenOf, span){
  if(span == null) return items;
  const min = new Map(), ks = items.map(keyOf);
  items.forEach((e, j) => min.set(ks[j], Math.min(min.get(ks[j]) ?? 99, lenOf(e))));
  return items.filter((e, j) => lenOf(e) <= min.get(ks[j]) + span);
}
function verbalise(list, lim, scramble){
  const X0 = C.applySeq(C.initState(), C.parseScramble(scramble));
  const out = [];
  // With per-subset limits on, the DR bound is the one the result's own subset carries,
  // so a 12-move 4a1,4e survives while a 12-move 4b5 does not.  The limit object is
  // rebuilt once per distinct bound rather than per result.
  const SL = lim.subLim || null;
  const limFor = {};
  const seenTxt = new Set();
  const pend = [];
  for(const x of list){
    const seq = x.nm.concat(x.im);
    if(!seq.length) continue;
    let L2 = lim;
    if(SL){
      // the subset's own limit replaces the DR slider, which from here on only sets how
      // deep the exhaustive pass went
      const s = subLimit(SL, x.subset, x.htrE);
      const cap = s === Infinity ? lim.dr : s;
      if(x.len > cap) continue;
      L2 = limFor[cap] || (limFor[cap] = Object.assign({}, lim, { dr: cap }));
    }
    const d0 = describe(x.nm, x.im, x.axis, L2, x.htr, X0);
    if(!d0) continue;
    pend.push({ x, d0, L2 });
  }
  // lim.span: of the DRs read from one RZP (the same moves on each side before the DR
  // line, in the same route), keep only those up to the shortest + span moves
  if(lim.span != null && pend.length){
    // the moves of each side before the DR line (moves in brackets are inverse moves)
    const sides = lines => { const n = [], i = [];
      for(const [t] of lines){ let inv = false;
        for(const tok of String(t).replace(/[()]/g, m => ' ' + m + ' ').split(/\s+/)){
          if(!tok || tok === '.') continue;
          if(tok === '(') inv = true; else if(tok === ')') inv = false; else (inv ? i : n).push(tok); } }
      return n.join(' ') + '|' + i.join(' '); };
    const grp = k => k.startsWith('wrong-axis') ? 'wa' : k === 'EO-free' ? 'ef' : k === 'EO->AR' ? 'ar' : 'edh';
    const keyOf = e => grp(e.d0.kind) + '|' + e.x.axis + '|' + sides(e.d0.lines.slice(0, -1));
    const min = new Map();
    for(const e of pend){ e.rk = keyOf(e); min.set(e.rk, Math.min(min.get(e.rk) ?? 99, e.x.len)); }
    for(let j = pend.length - 1; j >= 0; j--) if(pend[j].x.len > min.get(pend[j].rk) + lim.span) pend.splice(j, 1);
  }
  // The finish of each row is an optimal DR finish (the shortest HTR among those), which
  // takes a search per row.  Only a route's best and best+1 are shown, so the rows go in
  // order of a lower bound on their total, and a row whose bound is past the best total
  // found so far plus one cannot be shown and is not finished at all.
  // The search writes every side's last quarter turn clockwise, but X and X' finish the
  // same DR (they differ by X2, a DR move), and a half-turn relabelling changes none of
  // the stage labels, so both twins of each side are tried; the shorter whole solution,
  // then the shorter HTR, wins.  Only the printed letter changes.
  // A side's last block of moves on one axis can meet the finish: a finish opening with
  // X2 turns that block's X into X' (or cancels an X2 in it), and two opposite faces
  // (R L') can both do so.  Every such variant of the block finishes the same DR up to a
  // DR move, keeps every stage label (the change is a half turn on a face of the last
  // block, which keeps every class), and is at most as long, so all of them are tried:
  // the least "DR + optimal finish" over the variants is the row's optimum in the
  // settings, and the exact finishes then only pick among those.
  const blockOf = seq => {
    const r = []; if(!seq.length) return r;
    const ax = C.FACE_AXIS[seq[seq.length - 1][0]];
    for(let k = seq.length - 1; k >= 0 && C.FACE_AXIS[seq[k][0]] === ax; k--)
      r.push({ k, f: seq[k][0], a: C.MOVE_AMT[seq[k]] });
    return r;
  };
  // every way to add a half turn to some faces of the last block (amount 0 drops the move)
  const variantsOf = seq => {
    const bl = blockOf(seq), out = [];
    for(let m = 0; m < (1 << bl.length); m++){
      const ed = [], s2 = seq.slice();
      for(let j = bl.length - 1; j >= 0; j--){
        if(!(m >> j & 1)) continue;
        const b = bl[j], a2 = (b.a + 2) % 4;
        ed.push({ f: b.f, a: a2 });
        if(a2) s2[b.k] = C.mkMove(b.f, a2); else s2.splice(b.k, 1);
      }
      out.push({ seq: s2, ed });
    }
    return out;
  };
  // the finishes depend on the qt limits, so the cached twins carry their key
  const qtKey = JSON.stringify(lim.qt || null);
  const twinsOf = x => {
    if(x.__tw && x.__twK === qtKey) return x.__tw;
    const tw = [];
    for(const vn of variantsOf(x.nm)) for(const vi of variantsOf(x.im)){
      const nm2 = vn.seq, im2 = vi.seq;
      const node = S.compose(S.invert(C.applySeq(C.initState(), im2)), C.applySeq(X0, nm2));
      if(!C.isDR(node, x.axis)) continue;
      const dom = S.toDomino(node, x.axis);
      tw.push({ en: vn.ed, ei: vi.ed, nm2, im2, dom, qc: S.qtCap(dom, lim.qt),
                flips: vn.ed.length + vi.ed.length,
                lb: nm2.length + im2.length + S.finishLB(dom), v: undefined });
    }
    tw.lbMin = tw.reduce((m, t) => Math.min(m, t.lb), Infinity);
    x.__twK = qtKey;
    return (x.__tw = tw);
  };
  const exact = (x, t) => {
    if(t.v !== undefined) return t.v;
    // among the optimal finishes, the fewest quarter turns (counted as the qt limits
    // count them): the least q whose capped optimum is still the optimum
    let q = S.qtLB(t.dom);
    const qMax = Math.min(t.qc, 24);
    while(q < qMax && S.finishLen(t.dom, t.fl, q) < 0) q++;
    const r = S.htrFinish(t.dom, 4, 300, t.fl, Math.min(q, t.qc));
    if(!r) return (t.v = null);
    const hf = { nm: S.fromDomino(r.nm, x.axis), im: S.fromDomino(r.im, x.axis),
                 fin: S.fromDomino(r.fin, x.axis), htr: r.htr };
    // the whole solution as one line, with the cancellations at the DR / finish joints
    const tot = reduce(t.nm2.concat(hf.nm, hf.fin, C.invertSeq(hf.im), C.invertSeq(t.im2))).length;
    const qt = S.qtOf(r.nm.concat(r.fin, C.invertSeq(r.im)));      // in the DR frame
    return (t.v = { en: t.en, ei: t.ei, hf, tot, qt, flips: t.flips, lin: {} });
  };
  const grpOf = k => k.startsWith('wrong-axis') ? 'wa' : k === 'EO-free' ? 'ef' : k === 'EO->AR' ? 'ar' : 'edh';
  // A twin that changes letters at the end of a side may change the trigger written there
  // (B D2 F -> B D2 F', or D R -> D R': a trigger not turned on in the settings).  Such a
  // twin keeps its moves (the same solution, the same count), but its changed letters are
  // not written into the stages: the stages print the row's own moves - the trigger as
  // read - and the half turns open the finish on that side, cancelling into the trigger's
  // last move.  A twin whose written solution still reads in the same route under the
  // same settings is written with its letters changed, as before.
  // Per side: the changed letters of a side are moved into the finish only when the
  // written solution does not read otherwise; the fewest sides moved (normal side first).
  // Moving both always reads (the row's own reading).  Returns 0 (none), 1 (normal side),
  // 2 (inverse side) or 3 (both).
  const twToFin = (e, t) => {
    if(!t.en.length && !t.ei.length) return 0;
    const m = e.tf || (e.tf = new Map());
    if(!m.has(t)){
      const reads = (nm, im) => { const d = describe(nm, im, e.x.axis, e.L2 || lim, e.x.htr, X0);
                                  return !!d && grpOf(d.kind) === grpOf(e.d0.kind); };
      let mode = 3;
      for(const k of [0, 1, 2]){
        if((k & 1) && !t.en.length) continue;
        if((k & 2) && !t.ei.length) continue;
        if(reads(k & 1 ? e.x.nm : t.nm2, k & 2 ? e.x.im : t.im2)){ mode = k; break; }
      }
      m.set(t, mode);
    }
    return m.get(t);
  };
  const nMoved = k => (k & 1) + (k >> 1 & 1);
  // DR-breaking finishes can beat the DR-move bound, so with them on, rows up to BRK_SL
  // moves past what can show are still looked at
  const BON = lim.brk && (lim.brk.h1 || lim.brk.ax || lim.brk.h2) ? lim.brk : null;
  const BSL = 0;
  const D = t => t.nm2.length + t.im2.length;
  const loT = t => D(t) + t.fl;
  // pass 1: rows by their cheap bound; the exact finish length of every twin that can
  // still matter, which bounds each route's best total from above as it goes
  const up = {};
  for(const e of pend) e.tw = twinsOf(e.x);
  pend.sort((u, v) => u.tw.lbMin - v.tw.lbMin);
  const live = [];
  for(const e of pend){
    const g = e.g = grpOf(e.d0.kind), Bu = up[g] ?? Infinity;
    if(!lim.allFinish && e.tw.lbMin - BSL > Bu + 1) continue;
    let lo = Infinity, hi = Infinity;
    for(const t of e.tw){
      if(!lim.allFinish && t.lb - BSL > Bu + 1) continue;
      // the finish is only looked for as deep as can still reach the best + 1; a miss is
      // remembered with its depth, so a later, deeper need searches again
      const cap = lim.allFinish || Bu === Infinity ? 20 : Bu + 1 + BSL - D(t);
      if(t.fl === undefined || (t.fl < 0 && t.flCap < cap)){ t.fl = S.finishLen(t.dom, cap, t.qc); t.flCap = cap; }
      if(t.fl < 0) continue;
      lo = Math.min(lo, loT(t)); hi = Math.min(hi, D(t) + t.fl);
    }
    if(lo === Infinity) continue;
    e.lo = lo; e.hi = hi; live.push(e);
    if(hi < Bu) up[g] = hi;
  }
  // pass 2: rows by their exact lower bound; route only the twins that can reach the
  // row's best, and only rows that can reach the route's best + 1
  live.sort((u, v) => u.lo - v.lo || u.hi - v.hi);
  const bestOf = {};
  for(const e of live){
    const B = Math.min(bestOf[e.g] ?? Infinity, up[e.g] ?? Infinity);
    if(!lim.allFinish && e.lo - BSL > B + 1) continue;
    const vs = [];
    for(const t of e.tw){
      if(t.fl === undefined || t.fl < 0 || (!lim.allFinish && loT(t) - BSL > e.hi)) continue;
      if(loT(t) <= e.hi){ const v = exact(e.x, t); if(v) vs.push({ ...v, toFin: twToFin(e, t) }); }
    }
    // ties: fewer quarter turns in the finish, the shorter HTR, the finish that needs no
    // cancellation, then fewer changed letters
    const fLen = v => v.hf.nm.length + v.hf.im.length + v.hf.fin.length;
    vs.sort((u, v) => u.tot - v.tot || (u.wx || 0) - (v.wx || 0) || u.qt - v.qt || nMoved(u.toFin) - nMoved(v.toFin)
                   || u.hf.htr - v.hf.htr || fLen(u) - fLen(v) || u.flips - v.flips);
    if(!vs.length) continue;
    const n0 = out.length;
    const tot = emitOne(e.x, e.d0, vs[0]);
    if(tot != null && tot < (bestOf[e.g] ?? Infinity)) bestOf[e.g] = tot;
    e.done = tot;
    if(out.length > n0) e.idx = n0;
  }
  // pass 3, DR-breaking: with each route's best known, every twin that a breaking finish
  // could bring to the best + 1 (and below the row's own finish) is searched once, with
  // that as the cap
  if(BON) for(const e of pend){
    if(!e.g) e.g = grpOf(e.d0.kind);
    const B = lim.allFinish ? Infinity : bestOf[e.g] ?? up[e.g] ?? Infinity;
    if(e.tw.lbMin - BRK_SL > B + 1) continue;
    let bv = null;
    for(const t of e.tw){
      // the twin's DR-move finish (or its bound when it was never needed): a breaking one
      // saves at most BRK_SL moves on the rows looked at
      const lo = t.fl !== undefined && t.fl >= 0 ? D(t) + t.fl : t.lb;
      if(lo - BRK_SL > B + 1) continue;
      const lim2 = Math.min(e.done != null ? e.done - 1 : Infinity, B + 1);
      // +2 on the finish's own length: it may cancel into the DR's last moves, so the
      // total (checked below) is what has to fit
      const cap = Math.min(t.fl !== undefined && t.fl >= 0 ? t.fl + 1 : 22, lim2 - D(t) + 2, 22);
      if(cap < 5) continue;
      if(twToFin(e, t)) continue;            // (a breaking finish is written as it is found)
      const b = brkFinish(X0, t.nm2, t.im2, t.dom, e.x.axis, cap, BON, 1500, t.qc);
      if(!b || b.lin.length > lim2) continue;
      const v = { en: t.en, ei: t.ei, tot: b.lin.length, qt: b.qt, flips: t.flips, lin: {},
                  wx: D(t) + b.F.length - b.lin.length,
                  hf: b.alt ? b.alt : { nm: b.F, im: [], fin: [], htr: 0, brk: b } };
      if(!bv || v.tot < bv.tot || (v.tot === bv.tot && v.wx < bv.wx)) bv = v;
    }
    // a row that pass 2 left unfinished may still have a DR-move finish as short as the
    // breaking one: that one is written instead (a breaking finish only where it is shorter)
    if(bv && e.done == null){
      let alt = null;
      for(const t of e.tw){
        const cap = Math.min(20, bv.tot + 2 - D(t));   // +2: a cancellation at the joint
        if(cap < 0) continue;
        if(t.fl === undefined || (t.fl < 0 && t.flCap < cap)){ t.fl = S.finishLen(t.dom, cap, t.qc); t.flCap = cap; }
        if(t.fl < 0 || D(t) + t.fl > bv.tot + 2) continue;
        const v0 = exact(e.x, t), v = v0 && { ...v0, toFin: twToFin(e, t) };
        if(v && v.tot <= bv.tot && (!alt || v.tot < alt.tot || (v.tot === alt.tot && v.qt < alt.qt))) alt = v;
      }
      if(alt) bv = alt;
    }
    if(bv && (e.done == null || bv.tot < e.done)){
      const n0 = out.length;
      const tot = emitOne(e.x, e.d0, bv);
      // the row's longer finish from pass 2 gives way to this one
      if(out.length > n0 && e.idx != null) out[e.idx] = null;
      if(tot != null && tot < (bestOf[e.g] ?? Infinity)) bestOf[e.g] = tot;
    }
  }
  function emitOne(x, d0, V){
    // apply the chosen variant to the printed reading: each changed face is the last move
    // of that face on its side (the stage rewrite never moves it past another face), in the
    // sequence and in the line that prints it; a dropped half turn also lowers the counts
    // of that line and the ones after it
    const lines = d0.lines.map(l => l.slice());
    const editIn = (seq, ed, inv) => {
      const out = seq.slice();
      for(const { f, a } of ed){
        let k = -1; for(let j = out.length - 1; j >= 0; j--) if(out[j][0] === f){ k = j; break; }
        if(k < 0) continue;
        const mv = out[k];
        if(a) out[k] = C.mkMove(f, a); else out.splice(k, 1);
        for(let li = lines.length - 1; li >= 0; li--){
          const t = lines[li][0];
          const o = t.indexOf('('), nPart = (o < 0 ? t : t.slice(0, o)).trim(),
                iPart = o < 0 ? '' : t.slice(o).replace(/[()]/g, '').trim();
          const toks = (inv ? iPart : nPart).split(' ').filter(z => z && z !== '.');
          const j = toks.lastIndexOf(mv);
          if(j < 0) continue;
          if(a) toks[j] = C.mkMove(f, a); else toks.splice(j, 1);
          const nTxt = inv ? nPart.replace(/^\.$/, '') : toks.join(' ');
          const iTxt = inv ? toks.join(' ') : iPart;
          lines[li][0] = [nTxt, iTxt ? '(' + iTxt + ')' : ''].filter(Boolean).join(' ') || '.';
          if(!a) for(let lj = li; lj < lines.length; lj++) lines[lj][2] -= 1;
          break;
        }
      }
      return out;
    };
    const d = { ...d0, lines };
    // (toFin: the stages keep the row's own letters, and each changed face's half turn
    // opens the finish on its side instead - the same moves, see twToFin)
    const mvN = !!(V.toFin & 1), mvI = !!(V.toFin & 2);
    const dn = V.en.length && !mvN ? editIn(d0.nm, V.en, false) : d0.nm;
    const di = V.ei.length && !mvI ? editIn(d0.im, V.ei, true) : d0.im;
    const half = ed => ed.map(({ f }) => C.mkMove(f, 2));
    const hf = V.toFin ? { ...V.hf, nm: (mvN ? half(V.en) : []).concat(V.hf.nm),
                                    im: (mvI ? half(V.ei) : []).concat(V.hf.im) } : V.hf;
    // linear solution: DR normal moves, HTR normal moves, the finish, then the inverse
    // side read backwards (HTR inverse moves first, DR inverse moves last)
    const fin = hf.nm.concat(hf.fin, C.invertSeq(hf.im));
    const lk = dn.join(' ') + '|' + di.join(' ');
    if(V.lin[lk] === undefined){
      const r = reduce(dn.concat(fin, C.invertSeq(di)));
      const st = C.applySeq(X0, r);
      let ok = true;
      for(let q = 0; q < 12 && ok; q++) if(st.ep[q] !== q || st.eo[0][q]) ok = false;
      for(let q = 0; q < 8 && ok; q++) if(st.cp[q] !== q || st.co[q] !== 0) ok = false;
      V.lin[lk] = ok ? r : null;
    }
    const lin = V.lin[lk];
    if(!lin) return;
    // Written order: the shorter side of the HTR first, then the longer side, and the
    // finish continues on the longer side so the line reads straight on.  A tie goes to
    // the normal side; with no HTR moves at all the finish stays on the side the DR
    // stage ended on.
    const drInv = d.lines[d.lines.length - 1][0].startsWith('(');
    const fw = hf.brk ? { finText: hf.nm.join(' ') || '.', htrText: '', restText: '', htrLen: 0 }
                      : finWrite(hf, drInv), finText = fw.finText;
    // two search rows can print the very same reading (the same moves found from both
    // ends); show it once
    const key = d.lines.map(l => l[0]).join('|') + '|' + finText;
    if(seenTxt.has(key)) return;
    seenTxt.add(key);
    // the HTR line's moves, with what cancels into the DR line's last moves taken off (a
    // twin whose half turn opens the finish, see twToFin), as psTail counts them
    const htrAdd = hf.brk ? fw.htrLen
      : reduce(dn.concat(fw.htrN || [])).length + reduce(di.concat(fw.htrI || [])).length
        - reduce(dn).length - reduce(di).length;
    out.push({ ...x, nm: dn, im: di, seq: dn.concat(di), lines: d.lines, kind: d.kind,
               fin, finText, htrText: fw.htrText, restText: fw.restText, htrMoves: htrAdd,
               htrLen: hf.htr, total: lin.length, lin,
               ...(hf.brk ? { brk: hf.brk.type,
                              brkRows: brkRowsOf(hf.brk.rows, d.lines[d.lines.length - 1][2], lin.length) } : {}) });
    return lin.length;
  }
  const kept = out.filter(Boolean);
  kept.sort((a, b) => a.total - b.total);
  return kept;
}
// Cancel adjacent moves, looking past the opposite face: B and B2 merge even with an F2
// between them, since opposite faces commute.  Repeat until nothing more collapses.
// How a finish is written.  The HTR on each side ends at that side's last quarter turn;
// the side with the longer HTR carries the finish (a tie: the normal side, or dflt when
// there are no HTR moves at all).  Half turns after the other side's last quarter turn
// are not worth a switch, so they move to the end of the finish side: the linear
// solution stays the same (N + fin + inv(I) = N + fin + inv(T) + inv(I') for I = I' T).
// htrText / restText split the finish at the HTR for the recon option.
function finWrite(hf, dflt){
  const lastQ = a => { for(let k = a.length - 1; k >= 0; k--) if(C.MOVE_AMT[a[k]] !== 2) return k + 1; return 0; };
  const qn = lastQ(hf.nm), qi = lastQ(hf.im);
  const n = hf.nm.slice(0, qn), tn = hf.nm.slice(qn), i = hf.im.slice(0, qi), ti = hf.im.slice(qi);
  const onInv = i.length > n.length || (!i.length && !n.length && !!dflt);
  const par = a => a.length ? '(' + a.join(' ') + ')' : '';
  const j = a => a.filter(Boolean).join(' ');
  let finText, htrText, restText;
  if(!onInv){
    const rest = reduce(tn.concat(hf.fin, C.invertSeq(ti)));
    finText = j([par(i), n.concat(rest).join(' ')]); htrText = j([par(i), n.join(' ')]); restText = rest.join(' ');
  } else {
    const rest = reduce(ti.concat(C.invertSeq(hf.fin), C.invertSeq(tn)));
    finText = j([n.join(' '), par(i.concat(rest))]); htrText = j([n.join(' '), par(i)]); restText = par(rest);
  }
  return { finText: finText || '.', htrText: htrText || '.', restText: restText || '.', htrLen: n.length + i.length,
           htrN: n, htrI: i };
}
function reduce(a){
  let o = a.slice(), again = true;
  while(again){
    again = false;
    for(let i = 0; i < o.length && !again; i++){
      for(let j = i + 1; j < o.length; j++){
        const f = o[i][0], g = o[j][0];
        if(g === f){
          const t = (C.MOVE_AMT[o[i]] + C.MOVE_AMT[o[j]]) % 4;
          const rest = o.slice(0, i).concat(o.slice(i + 1, j), o.slice(j + 1));
          o = t ? rest.slice(0, i).concat([C.mkMove(f, t)], rest.slice(i)) : rest;
          again = true; break;
        }
        if(OPP[f] !== g) break;          // a different axis blocks the merge
      }
    }
  }
  return o;
}

// ---- random-state scramble in the WCA FMC form: R' U' F <random state> R' U' F ----------
// A state is drawn uniformly (any corner and edge permutation of the same parity, any
// orientations with the right sums) and solved in two phases: a DR from the search, then the
// optimal finish in DR moves.  The middle part is the inverse of that solution, worked out
// for the state between the two R' U' F, so the whole scramble reaches the drawn state.  Its
// first move is not on the F/B axis (it would cancel or commute with the F before it) and its
// last move not on the R/L axis (the R' after it).
let EO_REL = null;        // EO_REL[a][piece*12+slot]: the axis-a flag minus the UD-axis flag
function eoRel(){
  if(EO_REL) return EO_REL;
  const T = [null, new Int8Array(144).fill(-1), new Int8Array(144).fill(-1)];
  let st = C.initState();
  for(let k = 0; k < 4000; k++){
    st = C.applyMove(st, C.MOVES[(Math.random() * C.MOVES.length) | 0]);
    for(let p = 0; p < 12; p++) for(const a of [1, 2]) T[a][st.ep[p] * 12 + p] = st.eo[a][p] ^ st.eo[0][p];
  }
  return EO_REL = T;
}
function randomState(rnd){
  const perm = n => { const a = [...Array(n).keys()];
    for(let i = n - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const par = a => { let c = 0; for(let i = 0; i < a.length; i++) for(let j = i + 1; j < a.length; j++) if(a[i] > a[j]) c ^= 1; return c; };
  const cp = perm(8), ep = perm(12);
  if(par(cp) !== par(ep)) [ep[0], ep[1]] = [ep[1], ep[0]];
  const co = new Uint8Array(8); let cs = 0;
  for(let i = 0; i < 7; i++){ co[i] = Math.floor(rnd() * 3); cs += co[i]; } co[7] = (3 - cs % 3) % 3;
  const T = eoRel(), eo = [new Uint8Array(12), new Uint8Array(12), new Uint8Array(12)]; let es = 0;
  for(let i = 0; i < 11; i++){ eo[0][i] = rnd() < 0.5 ? 1 : 0; es ^= eo[0][i]; } eo[0][11] = es;
  for(let p = 0; p < 12; p++) for(const a of [1, 2]) eo[a][p] = eo[0][p] ^ T[a][ep[p] * 12 + p];
  return { ep: Int8Array.from(ep), eo, cp: Int8Array.from(cp), co };
}
const FMC_PAD = ["R'", "U'", 'F'];
function cancelSeq(a){                     // merge neighbouring turns of one face
  const o = [];
  const amt = m => m.length === 1 ? 1 : m[1] === '2' ? 2 : 3;
  for(const m of a){ const t = o[o.length - 1];
    if(t && t[0] === m[0]){ const n = (amt(t) + amt(m)) % 4; o.pop(); if(n) o.push(m[0] + ['', '', '2', "'"][n]); }
    else o.push(m); }
  return o;
}
// A small two-phase solver of its own (Kociemba's method), so a scramble needs only small
// tables (about half a second to build) and not the DR search's.  Phase 1 reaches the
// domino group <U, D, R2, L2, F2, B2> (corners oriented, F/B-axis EO, E-slice edges in the
// E slice); phase 2 solves inside it.  Each phase has two pruning tables of about a
// million entries.
let TP = null;
function tpTables(){
  if(TP) return TP;
  const MV = C.MOVES, NM = MV.length;
  const P2 = ['U', "U'", 'U2', 'D', "D'", 'D2', 'R2', 'L2', 'F2', 'B2'].map(m => MV.indexOf(m));
  const fact = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
  const permIdx = (a, n) => { let r = 0; for(let i = 0; i < n; i++){ let c = 0;
    for(let j = i + 1; j < n; j++) if(a[j] < a[i]) c++; r += c * fact[n - 1 - i]; } return r; };
  const permAt = (r, n) => { const pool = [...Array(n).keys()], a = [];
    for(let i = 0; i < n; i++){ const f = fact[n - 1 - i], k = Math.floor(r / f); r %= f; a.push(pool.splice(k, 1)[0]); } return a; };
  // slice: the 4 slots that hold E-slice edges (pieces 8-11), as one of 495 combinations
  const combs = [], cIdx = new Map();
  for(let m = 0; m < 4096; m++){ let c = 0; for(let i = 0; i < 12; i++) c += (m >> i) & 1;
    if(c === 4){ cIdx.set(m, combs.length); combs.push(m); } }
  // phase 1 move tables
  const twM = new Uint16Array(2187 * NM), flM = new Uint16Array(2048 * NM), slM = new Uint16Array(495 * NM);
  const twDec = t => { const a = []; let s2 = 0; for(let i = 0; i < 7; i++){ a.push(t % 3); s2 += t % 3; t = Math.floor(t / 3); } a.push((3 - s2 % 3) % 3); return a; };
  const twEnc = a => { let t = 0; for(let i = 6; i >= 0; i--) t = t * 3 + a[i]; return t; };
  const flDec = f => { const a = []; let s2 = 0; for(let i = 0; i < 11; i++){ a.push(f & 1); s2 ^= f & 1; f >>= 1; } a.push(s2); return a; };
  const flEnc = a => { let f = 0; for(let i = 10; i >= 0; i--) f = f * 2 + a[i]; return f; };
  MV.forEach((m, k) => {
    const cs = C.CPERM[m], ct = C.CTW[m], es = C.EPERM[m], ef = C.EFLIP[m][2];
    for(let t = 0; t < 2187; t++){ const a = twDec(t), b = []; for(let p = 0; p < 8; p++) b.push((a[cs[p]] + ct[p]) % 3); twM[t * NM + k] = twEnc(b); }
    for(let f = 0; f < 2048; f++){ const a = flDec(f), b = []; for(let p = 0; p < 12; p++) b.push(a[es[p]] ^ ef[p]); flM[f * NM + k] = flEnc(b); }
    for(let c = 0; c < 495; c++){ const mm = combs[c]; let n = 0; for(let p = 0; p < 12; p++) if((mm >> es[p]) & 1) n |= 1 << p; slM[c * NM + k] = cIdx.get(n); }
  });
  const slGoal = cIdx.get(0xF00);
  const bfs = (na, nb, mA, mB, moves, startA, startB) => {
    const T = new Int8Array(na * nb).fill(-1); let fr = [startA * nb + startB]; T[fr[0]] = 0;
    for(let d = 0; fr.length; d++){ const nf = [];
      for(const x of fr){ const ia = Math.floor(x / nb), ib = x % nb;
        for(const k of moves){ const y = mA[ia * NM + k] * nb + mB[ib * NM + k]; if(T[y] < 0){ T[y] = d + 1; nf.push(y); } } }
      fr = nf; }
    return T; };
  const all = [...Array(NM).keys()];
  const twSl = bfs(2187, 495, twM, slM, all, 0, slGoal), flSl = bfs(2048, 495, flM, slM, all, 0, slGoal);
  // phase 2: corner permutation, the 8 U/D-layer edges, the 4 E-slice edges (24)
  const cpM = new Uint16Array(40320 * NM), epM = new Uint16Array(40320 * NM), spM = new Uint8Array(24 * NM);
  for(const k of P2){ const m = MV[k], cs = C.CPERM[m], es = C.EPERM[m];
    for(let r = 0; r < 40320; r++){ const a = permAt(r, 8);
      cpM[r * NM + k] = permIdx(cs.map(q => a[q]), 8);
      epM[r * NM + k] = permIdx([...Array(8).keys()].map(p => a[es[p]]), 8); }
    for(let r = 0; r < 24; r++){ const a = permAt(r, 4); spM[r * NM + k] = permIdx([8, 9, 10, 11].map(p => a[es[p] - 8]), 4); } }
  const cpSp = bfs(40320, 24, cpM, spM, P2, 0, 0), epSp = bfs(40320, 24, epM, spM, P2, 0, 0);
  return TP = { MV, NM, P2, twM, flM, slM, slGoal, twSl, flSl, cpM, epM, spM, cpSp, epSp, permIdx, cIdx };
}
// solve a state; `ok(sol)` vets a whole solution; stops at `want` moves or after `ms`
function twoPhase(st, ok, want, ms){
  const T = tpTables(), { MV, NM, P2 } = T, t0 = Date.now();
  const AXF = MV.map(m => C.FACE_AXIS[m[0]]), FACE = MV.map(m => m[0]);
  const tw0 = (() => { let t = 0; for(let i = 6; i >= 0; i--) t = t * 3 + st.co[i]; return t; })();
  const fl0 = (() => { let f = 0; for(let i = 10; i >= 0; i--) f = f * 2 + st.eo[2][i]; return f; })();
  const sl0 = (() => { let m = 0; for(let p = 0; p < 12; p++) if(st.ep[p] >= 8) m |= 1 << p; return T.cIdx.get(m); })();
  let best = null;
  const p1 = [], p2 = [];
  // the same face twice, or an opposite face after its partner in the "wrong" order, is redundant
  const skip = (prev, k) => prev >= 0 && (FACE[prev] === FACE[k] || (AXF[prev] === AXF[k] && 'DLB'.includes(FACE[prev])));
  const phase2 = (cp, ep, sp, rem, prev) => {
    if(cp === 0 && ep === 0 && sp === 0){
      const sol = p1.concat(p2).map(k => MV[k]);
      if(ok(sol) && (!best || sol.length < best.length)) best = sol;
      return true; }
    if(rem === 0 || Math.max(T.cpSp[cp * 24 + sp], T.epSp[ep * 24 + sp]) > rem) return false;
    for(const k of P2){ if(skip(prev, k)) continue;
      p2.push(k);
      const r = phase2(T.cpM[cp * NM + k], T.epM[ep * NM + k], T.spM[sp * NM + k], rem - 1, k);
      p2.pop(); if(r && best && best.length <= want) return true; }
    return false; };
  const stop = () => best && (best.length <= want || Date.now() - t0 > ms);
  const phase1 = (tw, fl, sl, rem, prev) => {
    if(stop()) return;
    if(rem === 0){
      if(tw || fl || sl !== T.slGoal) return;
      // a phase-1 path ending in a phase-2 move would be found shorter; skip it
      if(prev >= 0 && P2.includes(prev) && p1.length) return;
      const s2 = C.applySeq(st, p1.map(k => MV[k]));
      const cp = T.permIdx(s2.cp, 8), ep = T.permIdx(Array.from(s2.ep).slice(0, 8), 8),
            sp = T.permIdx(Array.from(s2.ep).slice(8).map(x => x - 8), 4);
      // phase 2 is kept short (12): a long one is slow to rule out, and another phase-1
      // path nearly always gives a shorter whole
      const cap = Math.min(12, (best ? best.length - 1 : 24) - p1.length);
      for(let d = 0; d <= cap && !stop(); d++) if(phase2(cp, ep, sp, d, prev)) break;
      return; }
    if(Math.max(T.twSl[tw * 495 + sl], T.flSl[fl * 495 + sl]) > rem) return;
    for(let k = 0; k < NM; k++){ if(skip(prev, k)) continue;
      p1.push(k); phase1(T.twM[tw * NM + k], T.flM[fl * NM + k], T.slM[sl * NM + k], rem - 1, k); p1.pop();
      if(stop()) return; } };
  for(let d = 0; d <= 12 && !stop(); d++) phase1(tw0, fl0, sl0, d, -1);
  return best;
}
function randomScramble(opt){
  // random numbers from the browser's cryptographic source where there is one
  const cr = typeof crypto !== 'undefined' && crypto.getRandomValues
    ? () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 : Math.random;
  const o = Object.assign({ rnd: cr, ms: 600, want: 21 }, opt || {});
  const X = randomState(o.rnd);
  const Pi = C.applySeq(C.initState(), C.invertSeq(FMC_PAD));
  const M = S.compose(S.compose(Pi, X), Pi);          // the state the middle part makes
  // the middle part is the inverse of the solution: its first move (the solution's last)
  // off the F/B axis, its last move (the solution's first) off the R/L axis
  const ok = sol => sol.length && C.FACE_AXIS[sol[0][0]] !== C.FACE_AXIS.R
                    && C.FACE_AXIS[sol[sol.length - 1][0]] !== C.FACE_AXIS.F;
  const sol = twoPhase(M, ok, o.want, o.ms);
  if(!sol) return null;
  return FMC_PAD.concat(C.invertSeq(sol), FMC_PAD).join(' ');
}
function run(scramble, opts){
  const o = Object.assign({ goals:['DR'], max:{}, niss:true, axes:[0,1,2],
                            subLim:null, lims:{ eo:4, waEo:-1, efEom:-1 }, trg:null },
                          opts||{});
  const out = {};
  // progress goes to o.onFrac (0..1 over the whole call), at most every 60 ms
  const prOld = PR_FN;
  if(o.onFrac){ PR_FN = prThrottle(o.onFrac); PR_B = 0; PR_S = 1; }
  try{
  o.goals.forEach((g, gi) => prIn(gi / o.goals.length, 1 / o.goals.length, () => {
    const lim = o.max[g] ?? (GOALS.find(x=>x.id===g)?.def ?? 8);
    const t = Date.now();
    // A subset whose limit runs past the slider needs its own, deeper pass.  Going one
    // length at a time keeps the corner gate as tight as it can be: at each depth only
    // the subsets still allowed there seed the BFS.
    let deep = 0;
    if(g === 'DR' && o.subLim)
      for(const n of SUBSETS) deep = Math.max(deep, subCeil(o.subLim, n));
    const ds = [];
    for(let d = lim + 1; d <= Math.min(deep, SUB_MAX); d++)
      if(SUBSETS.some(n => subCeil(o.subLim, n) >= d)) ds.push(d);
    // the exhaustive pass takes about 60% of the time when deeper passes follow
    const s0 = ds.length ? 0.6 : 1;
    const r = prIn(0, s0, () => {
      const h0 = HIT_NODE; if(o.lite) HIT_NODE = false;
      try{ return search(scramble, { max:lim, goal:g, niss:o.niss, axes:o.axes, lite:!!o.lite }); }
      finally{ HIT_NODE = h0; } });
    ds.forEach((d, di) => prIn(s0 + (1 - s0) * di / ds.length, (1 - s0) / ds.length, () => {
      const want = SUBSETS.filter(n => subCeil(o.subLim, n) >= d);
      const extra = searchStaged(scramble, { max:d, goal:g, niss:o.niss, axes:o.axes,
                                             want, lims:o.lims, trg:o.trg });
      for(const x of extra) if(x.len === d) r.push(x);
    }));
    // A pseudo DR row found from the inverse side carries the inverse state's colour axis
    // and layer, which inversion swaps.  Label it from the normal-frame state instead.
    if(g === 'pseudo'){
      const X = C.applySeq(C.initState(), C.parseScramble(scramble));
      for(const x of r){
        const nd = frameNode(X, x.nm, x.im);
        for(const t of [0, 1, 2]){
          const v = isPseudo(nd, t);
          if(v >= 0){ x.axis = t; x.layer = v; x.coFace = null;
                      const h = htrOf(nd, t);
                      x.htr = (h ? h.name + ', ' : '') + 'layer ' + AX[v];
                      x.subset = h ? h.name : null; x.htrE = null; break; }
        }
      }
    }
    r.sort((x, y) => x.len - y.len);
    out[g] = { ms: Date.now()-t, max: Math.max(lim, Math.min(deep, SUB_MAX)), list: r };
    prSet(1);
  }));
  }finally{ if(o.onFrac){ PR_FN = prOld; PR_B = 0; PR_S = 1; } }
  return out;
}
//{ AX, LIMITS };


  const G = typeof self!=='undefined' ? self : (typeof window!=='undefined' ? window : null);
  if(G) G.__DRCORE={eoCount:(scr,o)=>eoCount(C.applySeq(C.initState(),C.parseScramble(scr)),o),facelets:t=>C.faceletsOf(C.parseScramble(t)),frOf,FRS,randomScramble,randomState,armPairs,armSwitchOK,sub7Of,SUB7,ARM_RULES,run,fmt,AX,GOALS,WA_GROUPS,verbalise,feFinish,xsRead,XS_FE_TRIGGERS,XS_FE_CLASS,XS_DEF,LIMITS,TRIGGER_LABEL,TRIGGER_DRM,EOFREE,eofreeTail,eomLabel,
    SUBSETS,SUB_EDGES,SUB_DEF,SUB_MAX,subLimit,subCeil,pseudoRoute,zcRead,drKinds,psKinds,prefixKey,spanKeep,fePool,feStill,FX_DEF,buildCDist,zcPool,zcFinish,ZX_DEF,rowFinish,
    // the finish tables the page itself reads the DR rows with (about a second to build)
    warmFinish:()=>{ try{ S.htrFinish(S.toDomino(C.initState(), 0)); }catch(e){} },
    // the qt bounds (about 1.3 s), built apart so the page does not stall twice as long
    warmQt:()=>{ try{ S.finishLen(S.toDomino(C.initState(), 0), 20, 0); }catch(e){} },
    // run fn with its progress (0..1) going to cb
    withProg:(fn, cb)=>{ const old = PR_FN; PR_FN = prThrottle(cb); PR_B = 0; PR_S = 1;
      try{ return fn(); } finally{ PR_FN = old; PR_B = 0; PR_S = 1; } }};
}
__drEngine();

// ==== background search ====
// The searches take seconds, so they run in a Web Worker built from the engine's own
// source; the page keeps answering clicks meanwhile.  Every job also has a main-thread
// version, used whenever a worker cannot be started or fails, so nothing depends on it.
function __drWorkerMain(){
  const A = self.__DRCORE;
  self.onmessage = (ev) => {
    const { id, op, a } = ev.data;
    try{
      self.postMessage({ id, ok:true, out: __drJob(A, op, a,
        (label, frac) => self.postMessage({ id, progress: label, frac })) });
    }catch(e){ self.postMessage({ id, ok:false, err: String((e && e.message) || e) }); }
  };
}
// one unit of search work; runs the same way in the worker and on the page
// prog(label, frac): a new status line (or null to keep it) and how far the job is (0..1)
function __drJob(A, op, a, prog){
  // build one family's pruning tables ahead of time (a one-move search does just that)
  if(op === 'warm'){ A.run('', { goals:[a.g], max:{[a.g]:1}, niss:false }); return null; }
  const frac = (b, s) => f => prog(null, b + s * f);
  if(op === 'rowFin') return A.rowFinish(a.x, a.scr, a.g, a);
  if(op === 'scramble') return A.randomScramble({});
  if(op === 'feFin'){
    // DR-Xs: slice fix and finish for the shortest rows of each family, cached on them;
    // progress counts rows over all the families
    // with the Slice EO -> RZP-Xs reading on, only the rows it reads are finished
    // each row's ways in (Slice EO, CO): Best solutions shows each one's best on its own,
    // so each keeps its own bound below
    const gs = Object.keys(a.lists);
    const pick = {};
    for(const g of gs){
      const L = a.lists[g], ix = [];
      for(let i = 0; i < L.length && ix.length < a.max; i++){
        const co = a.xs && a.xs.co;
        const ln = [];
        if(a.xs && (a.xs.on || (co && co.on))){ let r = null;
          if(a.xs.on){ try{ r = A.xsRead({ ...L[i], goal: g }, a.scr, a.xs); }catch(e){} }
          if(r) ln.push('s');
          if(co && co.on && __coLib().coRead(L[i].nm, L[i].im, co)) ln.push('c');
          if(!ln.length) continue; }
        else ln.push('s');
        ix.push([i, ln]);
      }
      pick[g] = ix;
    }
    // Only the best total and the ones a move longer are shown, so the rows are finished
    // hopeful ones first and each only within the best so far + 1.  First every row's slice
    // fixes and their lower bound (cheap), then the rows in order of that bound; a row that
    // cannot reach the cap is dropped.  The rows that can are finished exactly as before,
    // so the best and +1 lists come out the same (checked on 3 scrambles, 194 rows).
    const rows = [];
    for(const g of gs) for(const [i, ln] of pick[g]) rows.push({ g, x: a.lists[g][i], ln });
    const N = Math.max(1, rows.length);
    prog('finishing DR-Xs \u2014 slice fixes', 0);
    const fx = a.fx || A.FX_DEF;
    rows.forEach((r, j) => {
      try{ r.ord = A.fePool(r.x, a.scr, r.g, fx).lb; }catch(e){ r.ord = 99; }
      // with no limit a longer fix may beat the pool's bound: it orders the rows but
      // never drops one (each row's own exact pass prunes against the cap instead)
      r.lb = fx.mode === 'none' ? 0 : r.ord;
      prog(null, 0.25 * (j + 1) / N);
    });
    rows.sort((u, v) => u.ord - v.ord);
    // A finish made with other finishing settings (x.__ffK) comes only when those were at
    // least as wide as these (a narrower slice fix or qt limit now; the page sees to that).
    // One these settings still allow stays as it is (optimal among more, so among these);
    // any other only tells that the row needs at least as many moves as it did.
    if(a.key){
      const picked = new Map(rows.map(r => [r.x, r.g]));
      for(const g of gs) for(const x of a.lists[g]){
        if(x.__ffK === undefined || x.__ffK === a.key || !x.__ff) continue;
        let q0 = null; try{ q0 = JSON.parse(x.__ffK)[0]; }catch(e){}
        if(picked.has(x) && A.feStill(x, a.scr, picked.get(x), fx, a.qt, q0)) continue;
        const opt = x.__ffCap == null || x.__ff.total <= x.__ffCap;
        x.__ffCap = opt ? x.__ff.total - 1 : x.__ffCap;
        delete x.__ff;
      }
    }
    // Each way in needs its own best and every row of it up to that best + 1.  A finish
    // found within its cap (x.__ffCap) is the row's optimum; one found above it is only a
    // finish (the optimum is somewhere above the cap), and none at all means the row needs
    // more than the cap.  First every row is finished within the best of both ways + 1 (as
    // one bound, the quickest); then each way in looks again at its rows that are not known
    // up to its own best + 1.
    const best = { s: Infinity, c: Infinity };
    // finishes kept from the last time (the same finishing settings) bound each way's best
    // from the start, so a change of reading (often a narrower one) finishes only the rows
    // the new best + 1 needs, not every row again with no bound
    for(const r of rows) if(r.x.__ff) for(const l of r.ln) best[l] = Math.min(best[l], r.x.__ff.total);
    const known = x => x.__ff && (x.__ffCap == null || x.__ff.total <= x.__ffCap) ? Infinity
                     : x.__ffCap != null ? x.__ffCap : -1;
    const fin = (r, cap, fr0, fr1) => {
      const x = r.x;
      if(known(x) >= cap) return;
      if(r.lb > cap){ if(x.__ff === undefined) x.__ff = null; x.__ffCap = Math.max(known(x), r.lb - 1); return; }
      delete x.__ff;
      let f = null;
      try{ f = A.withProg(() => A.feFinish(x, a.scr, r.g, fx, a.qt, cap), q => prog(null, fr0 + (fr1 - fr0) * q)); }
      catch(e){ x.__ff = null; }
      x.__ffCap = cap;
      if(f) for(const l of r.ln) if(f.total < best[l]) best[l] = f.total;
    };
    rows.forEach((r, j) => {
      if(j % 5 === 0) prog('finishing DR-Xs \u2014 ' + j + ' / ' + rows.length, 0.25 + 0.7 * j / N);
      fin(r, Math.min(best.s, best.c) + 1, 0.25 + 0.7 * j / N, 0.25 + 0.7 * (j + 1) / N);
    });
    // each way in: its rows not yet known up to its own best + 1
    for(const l of ['s', 'c']){
      const L = rows.filter(r => r.ln.includes(l));
      for(let k = 0; k < L.length; k++){
        if(known(L[k].x) >= best[l] + 1) continue;
        prog('finishing DR-Xs \u2014 checking', 0.95 + 0.05 * k / L.length);
        fin(L[k], best[l] + 1, 0.95, 0.95);
      }
    }
    for(const r of rows){ delete r.x.__fp; if(r.x.__ff === undefined) r.x.__ff = null; }
    // every row now holds what is known of it under these settings
    if(a.key) for(const g of gs) for(const x of a.lists[g]) x.__ffK = a.key;
    prog(null, 1);
    return a.lists;
  }
  if(op === 'zcFin'){
    // DR-0cXe: the DR step and the optimal finish, for the rows the route reads, hopeful
    // ones first and each only within the best so far + 1 (as for DR-Xs).  Each way in (EO,
    // Shiftable EO) is read and finished on its own with its own bounds, as Best solutions
    // shows each one's best; a row's result is { lanes: true, e: ..., s: ... }.
    const fx = a.fx || A.ZX_DEF, rows = [];
    const lanes = [['e', { ...a.set, shOn: false }], ['s', { ...a.set, eoOn: false }]]
      .filter(([l]) => l === 'e' ? a.set.eoOn !== false : !!a.set.shOn);
    for(const g of Object.keys(a.lists)){
      let n = 0;
      for(const x of a.lists[g]){
        if(x.len > a.lim[g] || n >= a.max) continue;
        let any = false;
        for(const [l, st] of lanes){
          const xg = { ...x, goal: g, __zf: undefined };
          let r = null; try{ r = A.zcRead(xg, a.scr, st); }catch(e){}
          if(!r) continue;
          any = true; rows.push({ x, xg, r, l, st });
        }
        if(any) n++;
      }
    }
    const out = new Map();
    const put = (x, l, f) => { const o = out.get(x) || (x.__zf && x.__zf.lanes ? { ...x.__zf } : { lanes: true });
      o[l] = f; out.set(x, o); };
    // from one RZP only up to its shortest + span (the rest are not finished or shown)
    if(a.set && a.set.span != null){
      const kept = new Set(A.spanKeep(rows, e => e.l + '|' + e.xg.goal + '|' + A.prefixKey(e.r.lines.slice(0, -1)),
                                      e => e.x.len, a.set.span));
      for(const e of rows) if(!kept.has(e)) put(e.x, e.l, null);
      rows.splice(0, rows.length, ...rows.filter(e => kept.has(e)));
    }
    const N = Math.max(1, rows.length);
    // one DR-step pool per row, shared by its ways in
    const pools = new Map();
    rows.forEach((r, j) => {
      if(j % 5 === 0) prog('finishing DR-0cXe — DR steps ' + j + ' / ' + rows.length, 0.4 * j / N);
      try{ let P = pools.get(r.x); if(!P){ P = A.zcPool(r.xg, a.scr, fx); pools.set(r.x, P); } else r.xg.__zp = P;
           r.ord = P.lb; r.trig = P.trig; }catch(e){ r.ord = 99; r.trig = false; }
    });
    // rows with a trigger first (they are shown first), each group with its own bound
    rows.sort((u, v) => (v.trig - u.trig) || u.ord - v.ord);
    const best = { e: Infinity, s: Infinity }, bestT = { e: Infinity, s: Infinity };
    rows.forEach((r, j) => {
      if(j % 5 === 0) prog('finishing DR-0cXe — ' + j + ' / ' + rows.length, 0.4 + 0.6 * j / N);
      const prev = r.x.__zf && r.x.__zf.lanes ? r.x.__zf[r.l] : undefined;   // kept from an earlier search
      let f = prev !== undefined ? prev : null;
      // a row without a trigger only matters while no trigger solution was found
      const bd = r.trig ? bestT[r.l] : (bestT[r.l] < Infinity ? -1 : best[r.l]);
      if(prev === undefined && r.ord <= bd + 1){
        if(!r.xg.__zp && pools.get(r.x)) r.xg.__zp = pools.get(r.x);
        try{ f = A.zcFinish(r.xg, a.scr, r.st, fx, a.qt, bd + 1); }catch(e){ f = null; }
      }
      put(r.x, r.l, f);
      if(f && f.total < best[r.l]) best[r.l] = f.total;
      if(f && f.trig && f.total < bestT[r.l]) bestT[r.l] = f.total;
    });
    for(const [x, o] of out) x.__zf = o;
    prog(null, 1);
    return a.lists;
  }
  if(op === 'DR') return A.run(a.scr, { ...a.opt, onFrac: frac(0, 1) }).DR.list;
  // pseudo DR: each way in (EO, EO-0s8d) on its own, as Best solutions shows each one's
  // best: { key, val: { n: route, z: route } }
  function psRoutes(list, ps, scr, f0){
    try{ const Ls = ps.lanes || {}, val = {};
         const ways = ['n', 'z'].filter(k => Ls[k] ? Ls[k].on !== false : k === 'n');
         ways.forEach((k, i) => {
           const only = { ...ps, lanes: Object.fromEntries(['n', 'z'].map(m => [m, { ...(Ls[m] || {}), on: m === k }])) };
           val[k] = A.withProg(() => A.pseudoRoute(list, only, scr), frac(f0 + (1 - f0) * i / ways.length, (1 - f0) / ways.length));
         });
         return { key: JSON.stringify(ps), val }; }
    catch(e){ return null; }
  }
  // the pseudo DR route again, for new settings, from the rows already found (no search of
  // the family; the short pass from the EOs runs again, it takes well under a second)
  if(op === 'psRoute'){ prog('finishing pseudo DR', 0); return psRoutes(a.list, a.ps, a.scr, 0); }
  // the finishing work after the search gets its share of the bar
  const sh = a.g === 'pseudo' ? 0.55 : a.feMax ? 0.4 : 1;
  const r = A.run(a.scr, { ...a.opt, onFrac: frac(0, sh) })[a.g];
  if(a.g === 'pseudo'){
    prog('finishing pseudo DR from EO', sh);
    r.route = psRoutes(r.list, a.ps, a.scr, sh);
  }
  if(a.feMax){
    // DR-Xs: slice fix and finish for the shortest rows, cached on them
    const n = Math.min(r.list.length, a.feMax);
    for(let i = 0; i < n; i++){
      prog(i % 5 === 0 ? 'finishing ' + a.label + ' \u2014 ' + i + ' / ' + n : null, sh + (1 - sh) * i / n);
      try{ A.feFinish(r.list[i], a.scr, a.g, a.fx || A.FX_DEF, a.qt); }catch(e){ r.list[i].__ff = null; }
    }
  }
  prog(null, 1);
  return r;
}
let __W = null, __Wbroken = false, __Wseq = 0;
const __Wpend = new Map();
// The pruning tables take a few seconds per family the first time.  Once the page is up,
// the worker builds them one family at a time while nothing else is queued, so the first
// search does not pay for them.  A search started meanwhile waits for at most the one
// family being built.
// [family, lane]: each lane's worker builds the tables its own jobs use
const WARM_ALL = [['DR', 'dr'], ['fe1s', 'xs'], ['pseudo', 'ps'], ['0c2e', 'zc'], ['0c4e', 'zc']];   // fe2s, fe3s share fe1s's tables
const __warmQ = WARM_ALL.slice();
// Random scrambles come from a worker of their own, so a search or the table building in
// the main worker never holds them up.  It starts building its tables when the page opens
// and keeps three scrambles made ahead; a press of Random takes one at once and the worker
// makes the next.
let __SW = null, __SWbroken = false, __SWseq = 0;
const __SWpend = new Map(), __scrQ = [];
// the scrambles made ahead are also kept in the browser, so on the next visit the first
// press of Random is answered at once (each one is used only once)
const SCRQ_KEY = 'drfp-scrq';
const scrQSave = () => { try{ localStorage.setItem(SCRQ_KEY, JSON.stringify(__scrQ)); }catch(e){} };
try{ const q = JSON.parse(localStorage.getItem(SCRQ_KEY) || '[]');
     if(Array.isArray(q)) for(const t of q) if(typeof t === 'string' && /^R' U' F .+ R' U' F$/.test(t)) __scrQ.push(t); }catch(e){}
let __scrFilling = null;
function scrWorker(){
  if(__SW || __SWbroken) return __SW;
  try{
    const src = __drEngine.toString() + '\n__drEngine();\n' + __coLib.toString() + '\n' + __drJob.toString()
              + '\n(' + __drWorkerMain.toString() + ')();';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type:'text/javascript' })));
    w.onmessage = ev => { const m = ev.data, p = __SWpend.get(m.id);
      if(!p || 'progress' in m || 'frac' in m) return;
      __SWpend.delete(m.id); if(m.ok) p.res(m.out); else p.rej(new Error('scramble')); };
    w.onerror = ev => { if(ev && ev.preventDefault) ev.preventDefault();
      __SWbroken = true; __SW = null; try{ w.terminate(); }catch(e){}
      const ps = [...__SWpend.values()]; __SWpend.clear(); for(const p of ps) p.rej(new Error('scramble')); };
    __SW = w;
  }catch(e){ __SWbroken = true; __SW = null; }
  return __SW;
}
function scrMake(){
  const w = scrWorker();
  if(!w) return callEngine('scramble', {});        // no second worker: the main one, or the page
  return new Promise((res, rej) => { const id = ++__SWseq; __SWpend.set(id, { res, rej });
    w.postMessage({ id, op:'scramble', a:{} }); });
}
// keep three made ahead (one job at a time)
function scrFill(){
  if(__scrFilling || __scrQ.length >= 3) return __scrFilling;
  __scrFilling = scrMake().then(t => { __scrFilling = null; if(t){ __scrQ.push(t); scrQSave(); } scrFill(); return t; },
                                e => { __scrFilling = null; throw e; });
  return __scrFilling;
}
let __warmOn = false;
function engineWarm(){
  if(__warmOn) return;
  __warmOn = true;
  // one queue per worker, run side by side; a worker with a job in hand is left alone
  const next = l => {
    if(__Wbroken) return;
    const k = __warmQ.findIndex(([, kind]) => laneOf(kind) === l);
    if(k < 0) return;
    if([...__Wpend.values()].some(p => p.w === __Ws[l])){ setTimeout(() => next(l), 500); return; }
    const [g] = __warmQ.splice(k, 1)[0];
    callEngine('warm', { g }, null, null, l).then(() => next(l), () => next(l));
  };
  const lanes = () => [...new Set(Object.values(LANE_MAP[__Wn]))];
  // the scramble worker goes first (its tables are small), so Random is ready within about
  // a second; the search tables are built after that, without the two competing for the CPU
  let started = false;
  const start = () => { if(started) return; started = true;
    for(const l of lanes()) if(engineWorker(l)) setTimeout(() => next(l), 50); };
  try{ const f = scrFill(); if(f) f.then(start, start); else start(); }catch(e){ start(); }
  setTimeout(start, 4000);
}
// Search workers.  The jobs fall into four lanes - DR, DR-Xs, pseudo DR, DR-0cXe - that
// do not wait for each other, so each lane can have a worker of its own and run on its
// own core.  A worker only builds the tables of its own lanes.  Smaller devices fold the
// lanes onto fewer workers (one worker: everything in order, as before).
const __Wn = (() => { try{
  const c = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
  const m = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 8;
  return Math.max(1, Math.min(4, c - 1, m < 4 ? 2 : 4)); }catch(e){ return 1; } })();
// lanes onto workers, balanced on the time each lane takes (DR-Xs and DR-0cXe the most)
const LANE_MAP = { 1:{ dr:0, xs:0, ps:0, zc:0 }, 2:{ dr:0, zc:0, xs:1, ps:1 },
                   3:{ dr:0, ps:0, xs:1, zc:2 }, 4:{ dr:0, xs:1, ps:2, zc:3 } };
const laneOf = kind => LANE_MAP[__Wn][kind] || 0;
const __Ws = [];
function engineWorker(l = 0){
  if(__Wbroken) return null;
  if(__Ws[l]) return __Ws[l];
  try{
    const src = __drEngine.toString() + '\n__drEngine();\n' + __coLib.toString() + '\n' + __drJob.toString()
              + '\n(' + __drWorkerMain.toString() + ')();';
    const url = URL.createObjectURL(new Blob([src], { type:'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = ev => {
      const m = ev.data, p = __Wpend.get(m.id);
      if(!p) return;
      if('progress' in m || 'frac' in m){
        if(m.progress != null && p.onProg) p.onProg(m.progress);
        if(m.frac != null && p.onFrac) p.onFrac(m.frac);
        return; }
      __Wpend.delete(m.id);
      if(m.ok) p.res(m.out); else p.fallback();      // retried on the page
    };
    // a worker that cannot even load (blocked, or the source does not stand alone) is
    // given up for good, and whatever it held is redone on the page
    w.onerror = ev => {
      if(ev && ev.preventDefault) ev.preventDefault();
      __Wbroken = true;
      for(let k = 0; k < __Ws.length; k++) if(__Ws[k] === w) __Ws[k] = null;
      try{ w.terminate(); }catch(e){}
      const ps = [...__Wpend.entries()].filter(([, p]) => p.w === w);
      for(const [id, p] of ps){ __Wpend.delete(id); p.fallback(); }
    };
    __Ws[l] = w; if(l === 0) __W = w;
  }catch(e){ __Wbroken = true; }
  return __Ws[l] || null;
}
// Stop: the workers are thrown away mid-job (their tables go with them and are rebuilt on
// the next search) and every job they held ends with STOPPED.  On the page (no worker) a
// job cannot be cut short; the search then stops before the next job.
const STOPPED = '__stopped';
function stopEngine(){
  for(let k = 0; k < __Ws.length; k++){ const w = __Ws[k]; if(!w) continue; __Ws[k] = null; try{ w.terminate(); }catch(e){} }
  __W = null;
  const ps = [...__Wpend.values()]; __Wpend.clear();
  for(const p of ps) p.rej && p.rej(new Error(STOPPED));
  // the tables are built again, lane by lane, while nothing else runs
  __warmOn = false; __warmQ.length = 0; __warmQ.push(...WARM_ALL); setTimeout(engineWarm, 1500);
}
function callEngine(op, a, onProg, onFrac, lane = 0){
  const A = typeof window!=='undefined' ? window.__DRCORE : null;
  // warming up is only worth it off the page; on the page it would just block it
  const local = op === 'warm' ? () => Promise.resolve(null)
                              : () => new Promise((res, rej) => setTimeout(() => {
    try{ res(__drJob(A, op, a, (l, f) => { if(l != null && onProg) onProg(l);
                                           if(f != null && onFrac) onFrac(f); })); }catch(e){ rej(e); }
  }, 20));
  const w = engineWorker(lane);
  if(!w) return local();
  return new Promise((res, rej) => {
    const id = ++__Wseq;
    __Wpend.set(id, { res, rej, onProg, onFrac, w, fallback: () => local().then(res, rej) });
    try{ w.postMessage({ id, op, a }); }
    catch(e){ __Wpend.delete(id); local().then(res, rej); }
  });
}

const AX = ['UD','RL','FB'];
const LABEL = { DR:'DR', fe1s:'DR-1s', fe2s:'DR-2s', fe3s:'DR-3s', pseudo:'pseudo DR',
                '0c2e':'DR-0c2e', '0c4e':'DR-0c4e', '0c8e':'DR-0c8e' };
const CAP   = { DR:14, fe1s:10, fe2s:10, fe3s:10, pseudo:11, '0c2e':9, '0c4e':9, '0c8e':9 };
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap');
  .wrap{--bg:#15171c;--panel:#1c1f26;--sunk:#111318;--line:#2a2e38;--line2:#3a3f4c;
    --txt:#f0f2f6;--mut:#aeb5c3;--dim:#828a9b;
    --eo:#76b4ff;--rzp:#f0995b;--dr:#6fc884;--htr:#cbb042;--fin:#df92d8;--err:#ff8a80;
    --mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace;
    background:var(--bg);color:var(--txt);min-height:100vh;width:100%;
    padding:1.4rem 1.5rem 3rem;
    font-family:"IBM Plex Sans","Helvetica Neue",Helvetica,Arial,sans-serif;
    font-size:14px;line-height:1.55;-webkit-font-smoothing:antialiased}
  .wrap,.wrap *,.wrap *::before,.wrap *::after{box-sizing:border-box}
  /* no blue flash where a tap lands on a phone (the pressed state shows it instead) */
  .wrap,.wrap *{-webkit-tap-highlight-color:transparent}
  :where(.wrap) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
  .wrap :focus-visible{outline:2px solid var(--txt);outline-offset:2px;border-radius:4px}
  .shell{max-width:1240px;margin:0 auto}
  /* Object size: the content and the dialogs scale, the page background stays full size */
  .shell, .modal-bg{zoom:var(--z,1)}
  .wrap.sz-s{font-size:13px} .wrap.sz-l{font-size:16px}
  .wrap.light{--bg:#f4f5f7;--panel:#ffffff;--sunk:#f7f8fa;--line:#dfe2e8;--line2:#c3c8d1;
    --txt:#14171d;--mut:#4a505d;--dim:#6f7684;--eo:#2e69b2;--rzp:#a05000;--dr:#1d7d3e;--htr:#816600;
    --fin:#914a8c;--err:#c62828}
  .wrap .top-set{margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:2.1rem;height:2.1rem;padding:0;line-height:0;
    border:0;background:none;color:var(--mut);border-radius:6px}
  .wrap .top-set:hover{color:var(--txt)}
  .wrap .top-set:focus-visible{outline:2px solid var(--txt);outline-offset:2px}

  /* top: title, then the scramble with its Search button and progress */
  .top{display:flex;align-items:center;gap:.9rem;margin-bottom:.9rem}
  .top h1{font-size:1.75rem;font-weight:700;margin:0;letter-spacing:-.015em;line-height:1.15}
  .top p{margin:0;color:var(--mut);font-size:.85rem}
  .scr{margin-bottom:1.3rem}
  .scr-box{position:relative;display:flex;align-items:stretch;background:var(--sunk);
    border:1px solid var(--line);border-radius:10px;overflow:hidden}
  .scr-box:focus-within{border-color:var(--line2)}
  .scr-box input{flex:1;min-width:0;background:transparent;border:0;outline:0;
    padding:.85rem 1rem;color:var(--txt);font-family:var(--mono);font-size:.95rem;
    letter-spacing:.01em}
  .scr-box input::placeholder{color:var(--dim)}
  .go{margin:.35rem;padding:0 1.3rem;border-radius:7px;background:var(--txt);
    color:var(--bg);font-weight:600;white-space:nowrap}
  .go:hover:not(:disabled){opacity:.88}
  /* quiet text buttons under the scramble, away from Search: Random scramble, then the history */
  /* Random scramble and Past scrambles: outlined buttons with an icon under the bar, apart from
     the filled Search button */
  .scr-ln{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.7rem}
  .rnd-t{display:inline-flex;align-items:center;gap:.45rem;padding:.42rem .8rem .42rem .65rem;
    border:1px solid var(--line2);border-radius:7px;background:var(--panel);color:var(--txt);
    font-size:.84rem;font-weight:500;white-space:nowrap}
  .rnd-t svg{flex:none;color:var(--mut)}
  .rnd-t .n{color:var(--dim);font-weight:400;font-variant-numeric:tabular-nums}
  .rnd-t:hover:not(:disabled){border-color:var(--txt)}
  .rnd-t:hover:not(:disabled) svg{color:var(--txt)}
  .rnd-t:focus-visible{outline:2px solid var(--txt);outline-offset:2px}
  .rnd-t:disabled{opacity:.5;cursor:default}
  .hist{list-style:none;margin:0;padding:0}
  .hist li{display:flex;align-items:flex-start;gap:.4rem;border-bottom:1px solid var(--line)}
  .hist li:last-child{border-bottom:0}
  .hist .hs{flex:1;min-width:0;text-align:left;background:none;padding:.55rem .3rem;color:var(--txt);border-radius:6px}
  .hist .hs:hover{background:var(--sunk)}
  .hist .hs code{display:block;font-family:var(--mono);font-size:.85rem;white-space:normal;word-break:break-word;line-height:1.45}
  .hist .hs small{display:block;color:var(--dim);font-size:.74rem;margin-top:.15rem}
  .hist .hs.cur code{font-weight:700}
  .hist .hx{background:none;color:var(--dim);font-size:1.1rem;line-height:1;padding:.55rem .4rem}
  .hist .hx:hover{color:var(--txt)}
  .hist-e{color:var(--mut);font-size:.85rem;margin:0}
  .go:disabled{opacity:.5;cursor:default}
  .go.stop{background:transparent;color:var(--txt);box-shadow:inset 0 0 0 1px var(--line2)}
  .prog{position:absolute;left:0;bottom:0;height:2px;background:var(--dr);
    transition:width .12s linear}
  .scr-st{display:flex;justify-content:space-between;gap:1rem;min-height:1.3rem;
    margin-top:.35rem;font-size:.8rem;color:var(--mut)}
  .scr-st .pc{font-family:var(--mono);color:var(--txt)}
  .scr-st .err{color:var(--err)}
  .scr-net{margin-top:.5rem}
  .net{display:block}
  .net .net-bg{fill:var(--net-bg, #0d0d0d)}
  .net-prev{margin:.4rem 0 .2rem}
  .swr{display:inline-flex;gap:.35rem;flex-wrap:wrap;justify-content:flex-end}
  .sw-c{width:1.45rem;height:1.45rem;border-radius:5px;border:1px solid var(--line2,#555);background:var(--sc);padding:0;cursor:pointer}
  .sw-c.on{outline:2px solid var(--txt);outline-offset:2px}
  .sw-c:focus-visible{outline:2px solid var(--txt);outline-offset:2px}

  /* two columns: settings on the left, results on the right */
  .main{display:grid;grid-template-columns:minmax(0,370px) minmax(0,1fr);gap:1.4rem;
    align-items:start}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;
    padding:.9rem .95rem 1rem}
  .set{align-self:start}
  .set-ft{display:flex;justify-content:flex-end;gap:.6rem;margin-top:.9rem}
  .link{color:var(--mut);font-size:.8rem}
  .link:hover{color:var(--txt)}

  /* segmented control */
  .seg{display:flex;background:var(--sunk);border:1px solid var(--line);border-radius:8px;
    padding:2px;gap:2px}
  .seg button{flex:1;padding:.4rem .5rem;border-radius:6px;font-size:.82rem;
    color:var(--mut);white-space:nowrap}
  .seg button:hover{color:var(--txt)}
  .seg button.on{background:var(--line);color:var(--txt);font-weight:600}
  .seg.sm button{padding:.22rem .45rem;font-size:.76rem}
  .seg.inline{display:inline-flex}

  /* switch */
  .sw{position:relative;width:30px;height:17px;border-radius:999px;background:var(--sunk);
    box-shadow:inset 0 0 0 1px var(--line2);flex:none;transition:background .15s}
  .sw span{position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;
    background:var(--mut);transition:transform .15s,background .15s}
  .sw.on{background:var(--txt)}
  .sw.on span{transform:translateX(13px);background:var(--bg)}
  .dim-t{opacity:.4}
  .pref-home{display:flex;flex-direction:column;gap:.5rem}
  .pref-go{display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;column-gap:1rem;
    text-align:left;padding:.8rem 1rem;border-radius:10px;background:var(--sunk);border:1px solid var(--line);color:var(--txt)}
  .pref-go:hover{border-color:var(--line2)}
  .pref-go .pg-n{font-weight:600}
  .pref-go .pg-d{grid-row:2;color:var(--mut);font-size:.85em;margin-top:.15rem}
  .pref-go .pg-c{grid-row:1 / span 2;grid-column:2;align-self:center;font-size:1.4rem;color:var(--mut)}
  .pref-crumb{display:inline-flex;align-items:center;gap:.6rem;font-weight:600}
  .pref-back{padding:.2rem .5rem}
  .arm-t{border-collapse:collapse;margin:.6rem 0 .4rem;font-size:.9em}
  .arm-t th,.arm-t td{padding:.25rem .6rem;border-bottom:1px solid var(--line, rgba(128,128,128,.25));text-align:left;vertical-align:top}
  .arm-t th{color:var(--mut);font-weight:500}
  .arm-t.dimmed,.dimmed{opacity:.45}
  .arm-h{margin:1rem 0 .5rem;font-size:.95em}
  .arm-c{display:inline-block;margin:0 .7rem .15rem 0;white-space:nowrap}
  .arm-b{background:none;border:1px solid var(--line2,#555);border-radius:6px;padding:.1rem .4rem;color:inherit;font:inherit;cursor:grab;touch-action:none}
  .arm-b.drag{position:relative;z-index:5;cursor:grabbing;opacity:.85}
  .arm-t td.arm-over{background:color-mix(in srgb, var(--rzp) 16%, transparent)}
  .arm-b:hover{border-color:var(--txt)}
  .arm-c i{font-style:normal;color:var(--mut);font-size:.9em}
  .arm-t td:first-child{width:3rem}
  .arm-t td[data-thr]{height:2.3rem}
  .modal-body .note{color:var(--mut);font-size:.85em;margin:.2rem 0 0}
  .chk-l{display:inline-flex;align-items:center;gap:.45rem}
  .stg-q,.br-q{display:inline-flex;align-items:center;margin:0 .4rem}
  .stg-hd .stg-q{margin-right:auto}
  .br-hd.hq .br-tg{flex:0 1 auto}
  .br-hd.hq .br-q{margin:0 auto 0 0}
  .qm{width:.75rem;height:.75rem;border-radius:50%;border:1px solid var(--dim);background:none;color:var(--dim);opacity:.6;
      font:600 .5rem/1 inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
  .qm.on{opacity:1;color:var(--mut);border-color:var(--mut)}
  .qm:focus-visible{outline:2px solid var(--eo);outline-offset:2px}
  .tip{position:fixed;z-index:1000;transform:translateY(-100%);max-width:min(330px,calc(100vw - 16px));
       background:#3d3d3f;color:#fff;border-radius:9px;padding:.7rem .9rem;font-size:.92rem;line-height:1.45;
       box-shadow:0 6px 18px rgba(0,0,0,.35);pointer-events:none}
  .tip.below{transform:none}
  .tip p{margin:0 0 .45rem}
  .tip .tip-eg{color:#fff;font:.88em/1.5 'IBM Plex Mono',ui-monospace,monospace;white-space:pre-wrap}
  .chk{display:flex;align-items:center;justify-content:space-between;gap:.6rem;
    font-size:.82rem;color:var(--mut);padding:.3rem 0;min-height:2rem}

  /* a route: header with its switch, then its stages on a rail */
  .route{border-top:1px solid var(--line);padding:.7rem 0 .2rem}
  .route:first-of-type{border-top:0}
  .route-hd{display:flex;align-items:center;gap:.6rem}
  .route-tg{flex:1;display:flex;align-items:baseline;gap:.5rem;text-align:left;min-width:0}
  .route-t{flex:1;margin:0;font-weight:600;font-size:.92rem;white-space:nowrap}
  .route-f{color:var(--dim);font-size:.78rem;white-space:nowrap;overflow:hidden;
    text-overflow:ellipsis}
  .car{display:inline-flex;align-items:center;justify-content:center;flex:none;width:1.25rem;height:1.25rem;
    border-radius:5px;color:var(--mut);align-self:center}
  .car.open{transform:rotate(90deg)}
  .acc{display:grid;grid-template-rows:0fr;transition:grid-template-rows .24s ease}
  .acc.open{grid-template-rows:1fr}
  .acc-in{min-height:0;overflow:hidden}
  @media (prefers-reduced-motion: reduce){ .acc{transition:none} }
  button:hover > .car{background:var(--line);color:var(--txt)}
  @media (prefers-reduced-motion: reduce){ .car{transition:none} }
  .route.off .rail{opacity:.5}
  .rail{position:relative;margin:.7rem 0 .3rem;padding-left:1.3rem}
  .rail::before{content:"";position:absolute;left:5px;top:.6rem;bottom:1rem;width:1px;
    background:#4a5060}
  .stg{position:relative;padding-bottom:.85rem}
  .stg:last-child{padding-bottom:.2rem}
  .stg-hd{display:flex;align-items:center;gap:.55rem;margin-bottom:.35rem}
  .stg-dot{position:absolute;left:calc(-1.3rem + 1px);top:.42rem;width:9px;height:9px;
    border-radius:50%;background:var(--c);box-shadow:0 0 0 3px var(--panel)}
  .stg-name{font-weight:600;font-size:.86rem;color:var(--c)}
  .stg-hd .sw{margin-left:auto}
  .stg.off .stg-body{opacity:.45}
  .stg-body > * + *{margin-top:.45rem}
  .alt > * + *{margin-top:.45rem}
  .alt-name{font-weight:600;font-size:.86rem;color:var(--c)}
  .stg-body > .alt-or{margin-top:.4rem}
  .stg-body > .alt-or + .alt{margin-top:.2rem}
  .alt-or{text-align:center;color:var(--dim);font-size:.74rem}
  /* ways into a route: each hangs off the route's line on a short line of its own
     (├─), with its own stages; the route's line runs on to the stages they share */
  .br-lbl{font-size:.74rem;color:var(--dim);margin:0 0 .3rem}
  .br{position:relative;margin:0 0 .55rem}
  .br-hd{position:relative;display:flex;align-items:center;gap:.5rem}
  /* a way's open / closed mark sits on the route's line, where the stage dots are */
  .br-hd .car{position:absolute;left:calc(-1.3rem + 5.5px - .625rem);top:50%;margin-top:-.625rem;
    background:var(--panel)}
  .br-hd button:hover > .car{background:var(--line)}
  .br-tg{flex:1;display:flex;align-items:center;gap:.4rem;min-width:0;text-align:left;padding:.15rem 0}
  .br-txt{display:flex;flex-direction:column;min-width:0;gap:.05rem}
  .br-l1{display:flex;align-items:baseline;gap:.45rem;min-width:0}
  .br-n{font-weight:600;font-size:.86rem;color:var(--txt);white-space:nowrap}
  .br-tag{font-size:.72rem;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .br-s{font-size:.74rem;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .br.off .br-tg, .br.off .br-rail{opacity:.45}
  /* a way's stages sit on the route's own line, with the stages they lead to */
  .br-rail{position:relative;margin:.5rem 0 0}
  /* the fold clips its content: reach left over the route's line so the dots show */
  .br .acc-in{margin-left:-1.3rem;padding-left:1.3rem}
  .br-rail .stg:last-child{padding-bottom:.35rem}
  .alt-hd{display:flex;align-items:center;gap:.55rem}
  .alt-hd .sw{margin-left:auto}
  .alt.off > :not(.alt-hd){opacity:.45}
  .note{color:var(--mut);font-size:.78rem;margin:0}

  /* move-count meter: one cell per move */
  .mtr-hd{display:flex;justify-content:flex-end;align-items:baseline;font-size:.78rem;
    color:var(--mut);margin-bottom:.25rem}
  .watrg code{font-family:var(--mono);margin-right:.5em;color:var(--txt)}
  .mtr-v{font-family:var(--mono);font-weight:600;font-size:.9rem;color:var(--c)}
  .mtr{display:flex;gap:2px;height:14px;cursor:pointer;touch-action:none;border-radius:3px}
  .mtr .z{flex:0 0 8px;border-radius:2px;background:var(--line)}
  .mtr .z.f{background:var(--c);opacity:.45}
  .mtr .c{flex:1;border-radius:2px;background:var(--line)}
  .mtr .c.f{background:var(--c)}
  .mtr .c.k5{box-shadow:inset -1px 0 0 0 var(--bg)}
  .mtr:hover .c:not(.f){background:var(--line2)}

  .opener{display:flex;align-items:center;gap:.5rem;width:100%;padding:.4rem .6rem;
    border-radius:7px;border:1px solid var(--line);font-size:.8rem;text-align:left}
  .opener:hover{border-color:var(--line2)}
  .opener .cnt{color:var(--mut);font-family:var(--mono);font-size:.76rem}
  .opener .cnt .cnt-s{font-family:"IBM Plex Sans",system-ui,sans-serif;font-size:.8rem}
  .opener .chev{margin-left:auto;color:var(--dim)}

  .fam{border-top:1px solid var(--line);padding:.75rem 0 .2rem;--c:var(--dr)}
  .fam:first-of-type{border-top:0}
  .fam-hd{display:flex;align-items:center;justify-content:space-between;
    font-weight:600;font-size:.9rem;margin-bottom:.45rem}
  .fam.off .mtr-hd,.fam.off .mtr{opacity:.45}

  /* results */
  .res-bar{display:flex;align-items:center;gap:.8rem;margin-bottom:.9rem;flex-wrap:wrap}
  .res-bar .seg{min-width:260px}
  .rcard{margin-bottom:1rem}
  /* Best solutions in two columns when there is room (the page widens for it): down the
     left column first, broken where the halves are about even */
  .wrap.best2 .shell{max-width:1880px}
  .bgrid{container-type:inline-size}
  .bfam{display:contents}
  @container (min-width:900px){
    .bgrid.two .bgrid-in{column-count:2;column-gap:1.4rem}
    .bgrid.two .rcard, .bgrid.two .empty{break-inside:avoid}
  }
  .rcard-hd{display:flex;align-items:baseline;gap:.7rem;margin-bottom:.15rem}
  .rcard-hd h2{font-size:.98rem;font-weight:600;margin:0}
  .best{font-family:var(--mono);font-size:.9rem;color:var(--txt)}
  .best b{font-size:1.15rem}
  .stat{color:var(--mut);font-size:.8rem;margin:0 0 .7rem}
  .empty{display:flex;align-items:baseline;gap:.7rem;padding:.65rem .95rem;
    border:1px dashed var(--line);border-radius:10px;margin-bottom:.7rem;font-size:.84rem}
  .empty b{font-weight:600}
  .empty span{color:var(--mut)}

  /* one solution: stage lines on a rail, then the whole solution with a copy button */
  .sol{background:var(--sunk);border:1px solid var(--line);border-radius:9px;
    padding:.7rem .85rem .6rem;margin-top:.55rem}
  .sol-top{display:flex;align-items:flex-start;gap:.8rem}
  .rc{flex:1;min-width:0;font-family:var(--mono);font-size:.84rem;line-height:1.75}
  .rl{position:relative;padding-left:1.1rem;white-space:pre-wrap;overflow-wrap:anywhere}
  .rl::before{content:"";position:absolute;left:2px;top:.62em;width:7px;height:7px;
    border-radius:50%;background:var(--c)}
  .rl.lk::after{content:"";position:absolute;left:5px;bottom:calc(100% - .55em);height:1.1em;
    width:1px;background:var(--line2)}
  .rl.blank::before,.rl.whole::before,.rl.blank::after,.rl.whole::after{display:none}
  .rl.whole{color:var(--mut)}
  .rmk{color:var(--dim)}
  .rcm{color:var(--c)}
  .ghost.done{color:var(--dr);border-color:var(--dr)}
  .sol-lin{display:flex;align-items:center;gap:.7rem;margin-top:.55rem;padding-top:.55rem;
    border-top:1px solid var(--line)}
  .sol-lin code{flex:1;font-family:var(--mono);font-size:.8rem;color:var(--mut);
    overflow-wrap:anywhere}
  .ghost{padding:.2rem .6rem;border:1px solid var(--line);border-radius:6px;
    font-size:.74rem;color:var(--mut);white-space:nowrap}
  .ghost:hover{color:var(--txt);border-color:var(--line2)}
  .fold{display:flex;align-items:center;gap:.3rem;color:var(--mut);font-size:.8rem;
    margin-top:.6rem}
  .fold:hover{color:var(--txt)}

  /* list view */
  .ctrl{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 1rem;margin-bottom:.8rem}
  .ctrl > span{display:flex;align-items:center;gap:.4rem;font-size:.76rem;color:var(--mut)}
  .tbl{border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--sunk)}
  .tr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto) 3rem 4.3rem;gap:.9rem;
    padding:.35rem .85rem;align-items:baseline;border-top:1px solid var(--line)}
  .tr:first-child{border-top:0}
  .tr.pick{cursor:pointer}
  .tr.pick:hover{background:var(--line)}
  .tr.pick:focus-visible{outline:2px solid var(--eo);outline-offset:-2px}
  .tr.sel{background:var(--line)}
  .tr-fin{padding:.6rem .7rem .8rem;border-top:1px solid var(--line);background:var(--panel)}
  .ltab{margin-bottom:.9rem}
  /* a setting that only matters with another one: always shown, greyed out and inert when off */
  .dis{opacity:.4;pointer-events:none;user-select:none}
  .dimmed{opacity:.4}
  .stack{display:flex;flex-direction:column;gap:inherit}
  .stg-body .stack{gap:.45rem}
  .sub-set{margin-left:1.1rem}
  .pref h4{margin:1rem 0 .35rem;font-size:.8rem;font-weight:600;color:var(--mut)}
  /* Settings: each group of settings in its own panel */
  .psec{border:1px solid var(--line);border-radius:10px;padding:.55rem .8rem .6rem;margin:0 0 .75rem;background:var(--sunk)}
  .pref .psec > h4{margin:0 0 .35rem;font-size:.78rem;color:var(--txt)}
  .psec-b{display:flex;flex-direction:column;gap:.15rem}
  .psec .fam-ex{margin:.35rem 0 0;line-height:1.7}
  .psec .seg:not(.inline){margin:.15rem 0 .2rem}
  .prow.col{flex-direction:column;align-items:stretch;gap:.3rem}
  .prow.col .seg{flex-wrap:wrap}
  /* the recon preview stays in view above the Recon settings */
  .prev-wrap{position:sticky;top:-1rem;z-index:2;margin:-1rem -1rem .8rem;padding:.7rem 1rem .75rem;
    background:var(--panel);border-bottom:1px solid var(--line)}
  .prev-hd{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;margin-bottom:.4rem}
  .prev-t{font-size:.72rem;color:var(--mut)}
  .prev-hd .seg{flex-wrap:wrap}
  .prev-hd .seg button{padding:.25rem .45rem;font-size:.74rem}
  .modal-body .prev-wrap pre.prev{margin:0;max-height:11rem;overflow:auto;font-size:.8rem;white-space:pre}
  .fmt-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.4rem;margin:.3rem 0 .6rem}
  .fmt{padding:.45rem .6rem;border:1px solid var(--line);border-radius:7px;background:var(--sunk);
    color:var(--mut);text-align:left}
  .fmt code{font-family:var(--mono);font-size:.86rem}
  .fmt.on{border-color:var(--eo);color:var(--txt)}
  .fmt:focus-visible{outline:2px solid var(--eo);outline-offset:1px}
  .pin.wide{width:12rem}
  .pre-bt{display:flex;gap:.4rem}
  .det section{padding:.2rem 0 1rem}
  .det section + section{border-top:1px solid var(--line);padding-top:1rem}
  .det .dsec-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:.6rem}
  .det .dsec-hd h3{margin:0}
  .list-hd{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}
  .csv-bt{display:flex;gap:.4rem}
  .fam-ex{margin:.2rem 0 .4rem 1.1rem;color:var(--mut)}
  .fam-ex code{font-family:var(--mono);font-size:.84rem}
  .ask{width:min(26rem,calc(100% - 2rem));padding:1.1rem 1.2rem 1rem;border:1px solid var(--line2);
    border-radius:10px;background:var(--panel);font-size:.9rem;line-height:1.5}
  .ask p{margin:0 0 1rem}
  .ask-bt{display:flex;justify-content:flex-end;align-items:center;gap:.6rem}
  .ask-set{margin-right:auto;display:inline-flex;align-items:center;justify-content:center;width:2rem;height:2rem;
    padding:0;border:0;background:none;color:var(--mut);border-radius:6px;line-height:0}
  .ask-set:hover{color:var(--txt)}
  .ask-set:focus-visible{outline:2px solid var(--txt);outline-offset:2px}
  .modal-bg.mid{align-items:center}
  .go.small{margin:0;padding:.35rem 1rem}
  .mq{display:flex;align-items:center;gap:.5rem;margin-bottom:.6rem;background:var(--sunk);
    border:1px solid var(--line);border-radius:8px;padding:0 .7rem}
  .mq:focus-within{border-color:var(--line2)}
  .mq input{flex:1;min-width:0;background:transparent;border:0;outline:0;padding:.5rem 0;
    color:var(--txt);font-family:var(--mono);font-size:.86rem}
  .mq input::placeholder{color:var(--dim)}
  .mq button{color:var(--mut);font-size:.8rem;padding:.2rem .3rem}
  .tr.th{font-size:.74rem;color:var(--dim);background:var(--panel)}
  .tr code{font-family:var(--mono);font-size:.82rem;overflow-wrap:anywhere}
  .tr .ty{font-size:.78rem;color:var(--mut);white-space:nowrap}
  .tr .ty .frs{display:block;font-family:var(--mono);font-size:.72rem;opacity:.85}
  .tr .n{font-family:var(--mono);font-size:.82rem;text-align:right}
  .tr .sd{font-size:.76rem;color:var(--mut)}
  .tr .sub{grid-column:1 / -1;display:grid;grid-template-columns:minmax(0,1fr) auto;
    gap:.1rem .9rem;padding-left:1rem;font-size:.78rem;color:var(--mut)}
  .tr .sub code{font-size:.78rem;color:var(--txt)}
  .more{display:inline-block;margin-top:.7rem;color:var(--mut);font-size:.8rem}
  .more:hover{color:var(--txt)}

  /* dialogs */
  .modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:50;display:flex;
    align-items:flex-start;justify-content:center;padding:2.5rem 1rem}
  .modal{background:var(--panel);border:1px solid var(--line);border-radius:12px;width:100%;
    max-width:700px;max-height:calc(100vh - 5rem);display:flex;flex-direction:column;
    box-shadow:0 24px 70px rgba(0,0,0,.55)}
  .modal-hd{display:flex;align-items:center;gap:.5rem;padding:.8rem 1rem;
    border-bottom:1px solid var(--line);font-weight:600;font-size:.95rem}
  .modal-hd > span:first-child, .modal-hd > .mback + span{margin-right:auto}
  .mclose{font-size:1.35rem;line-height:1;color:var(--mut);padding:0 .3rem}
  .modal-body{padding:1rem;overflow-y:auto}
  .modal-body pre{background:var(--sunk);border:1px solid var(--line);border-radius:8px;
    padding:.7rem .8rem;font-family:var(--mono);font-size:.78rem;line-height:1.7;
    margin:0 0 .8rem;overflow-x:auto}
  .trg{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:.35rem}
  .chip:disabled{opacity:.3;cursor:default}
  .chip{display:flex;align-items:center;gap:.5rem;padding:.4rem .65rem;border-radius:7px;
    border:1px solid var(--line);font-size:.8rem;color:var(--mut);text-align:left}
  .chip.on{border-color:var(--line2);background:var(--line);color:var(--txt)}
  .chip .mv{font-family:var(--mono)}
  .chip .k{margin-left:auto;font-size:.74rem;font-family:var(--mono);color:var(--rzp)}
  .chip:not(.on) .k{color:var(--dim)}
  .subgrid{display:flex;flex-direction:column;gap:.25rem}
  .dsec-hd{display:flex;align-items:center;justify-content:space-between;gap:.8rem;font-weight:600;font-size:.86rem;margin:.2rem 0 .55rem}
  .dsec-hd ~ .dsec-hd{margin-top:1.3rem;padding-top:1rem;border-top:1px solid var(--line)}
  .subgrid.dimmed{opacity:.4}
  .zrow{display:flex;align-items:center;gap:.6rem}
  .zrow input[type=range]{width:11rem;accent-color:var(--txt)}
  .zval{font-family:var(--mono);font-size:.8rem;min-width:3.2em;text-align:right;color:var(--mut)}
  .modal-hd .mback{font-size:1.1rem;line-height:1;padding:.1rem .5rem;margin-right:.2rem}
  .modal-body > .opener-sw + .opener-sw, .modal-body > .opener + .opener, .modal-body > .opener-sw + .opener{margin-top:.5rem}
  .qtgrid{display:flex;flex-direction:column;gap:.35rem}
  .qtsub{display:flex;align-items:center;justify-content:space-between;gap:.8rem}
  .qtsub .sname{font-family:var(--mono);font-size:.82rem;white-space:nowrap}
  .qtsub .qtmin{color:var(--dim);font-size:.72rem;margin-left:.5rem}
  .subrow{display:grid;grid-template-columns:3.4rem repeat(6,1fr);gap:.3rem;align-items:center}
  .subrow.hd{font-size:.72rem;color:var(--dim);padding-bottom:.15rem}
  .subrow.hd span{text-align:center}
  .subrow.hd span:first-child{text-align:left}
  .subrow .sname{font-family:var(--mono);font-size:.8rem}
  .subrow input{width:100%;min-width:0;padding:.22rem .1rem;text-align:center;
    font-family:var(--mono);font-size:.78rem;border-radius:5px;border:1px solid var(--line);
    background:var(--sunk);color:var(--txt)}
  .subrow input::placeholder{color:var(--dim)}

  @media (max-width:1000px){
    .wrap:not(.side) .main{grid-template-columns:minmax(0,1fr)}
  }
  .wrap.stack .main{grid-template-columns:minmax(0,1fr)}
  .wrap.stack .set{max-width:640px}
  .opener-sw{display:flex;align-items:center;gap:.6rem}
  .opener-sw .opener{flex:1;min-width:0}
  .opener-sw.off .opener .cnt{color:var(--dim)}
  .pref h3{font-size:.85rem;font-weight:600;margin:1.1rem 0 .5rem;color:var(--txt)}
  .pref h3:first-child{margin-top:0}
  .nis{display:flex;flex-direction:column}
  .nis-sec{margin:.7rem 0 .3rem;border-top:1px solid var(--line)}
  .nis-by{padding-left:.9rem;border-left:2px solid var(--line);margin:.05rem 0 .2rem}
  .nis-n{display:inline-flex;align-items:center;gap:.5rem}
  .nis-c{font-family:var(--mono);font-size:.75rem;color:var(--dim);min-width:4.5em}
  .prow{display:flex;align-items:center;justify-content:space-between;gap:.8rem;
    font-size:.82rem;color:var(--mut);padding:.2rem 0;flex-wrap:wrap}
  .pin{width:4.5rem;padding:.25rem .45rem;border-radius:6px;border:1px solid var(--line);
    background:var(--sunk);color:var(--txt);font-family:var(--mono);font-size:.82rem;text-align:center}
  .modal-body pre.prev{margin-top:.7rem;white-space:pre-wrap;word-break:break-word}
  @media (max-width:560px){
    .wrap{padding:.9rem 1rem 2rem;font-size:13px}
    .top{flex-direction:column;gap:.1rem}
    /* the scramble on its own line, Search full width below it */
    .scr-box{flex-direction:column}
    .scr-box .go{margin:0 .45rem .45rem;padding:.6rem}
    .scr-box input,.mq input{font-size:16px}
    .tr{grid-template-columns:minmax(0,1fr) 2.6rem}
    .tr .ty{grid-column:1;white-space:normal}
    .tr .sd{display:none}
    .tr.th{display:none}
    .empty{flex-direction:column;gap:.1rem}
    .res-bar .seg{min-width:0;flex:1}
    .modal-bg{padding:1rem .6rem}
    .modal{max-height:calc(100vh - 2rem)}
    /* the copy buttons go under the text, so the recon and the solution keep the full width */
    .sol-top{flex-direction:column;gap:.45rem}
    .sol-top .cp{align-self:flex-end}
    .sol-lin{flex-direction:column;align-items:stretch;gap:.45rem}
    .sol-lin .ghost{align-self:flex-end}
  }
  @media (prefers-reduced-motion:reduce){
    .wrap *{transition:none!important}
  }
`;

// ---- small controls, kept outside the main component so React keeps them mounted ----
const STAGE_C = { eo:'var(--eo)', rzp:'var(--rzp)', dr:'var(--dr)', htr:'var(--htr)', fin:'var(--fin)' };
// which stage a solution line belongs to, from its label
function stageOf(lab){
  if(lab == null) return 'dr';
  if(lab === 'CO') return 'eo';
  if(/^pseudo DR-\d+c\d+e/.test(lab)) return 'rzp';
  if(/^finish/.test(lab)) return 'fin';
  if(/^HTR/.test(lab)) return 'htr';
  if(/^(wrong-axis EO|EOM|EO\b|EO-0s8d|EO-\ds\dd|sEO|mis-sEO)/.test(lab)) return 'eo';
  if(/^DR-0c\d+e \((UD|RL|FB)[,)]/.test(lab)) return 'dr';      // a DR-0cXe route's goal
  if(/^\(DR-0c\d+e\)-/.test(lab)) return 'rzp';
  if(/^slice fix/.test(lab)) return 'dr';
  if(/^DR-\d+c\d+e/.test(lab) || /^RZP/.test(lab)) return 'rzp';
  if(/^(AR|JZP)\b(?!-)/.test(lab)) return 'rzp';
  return 'dr';
}
function Switch({ on, onChange, label }){
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label}
            className={'sw' + (on ? ' on' : '')}
            onClick={e => { e.stopPropagation(); e.preventDefault(); onChange(!on); }}><span/></button>
  );
}
// Other names for the families, chosen in Settings: every place that shows the name (tabs,
// headings, recon, All results, CSV, notes) goes through nmT.  The labels used inside the
// program keep the standard names.
const NAME_OPTS = {
  xs: ['DR-Xs', 'DR-fe'],
  ps: ['pseudo DR', 'DR-RLUD', 'DR-2s 8fe'],
  ar: ['AR', 'JZP'],
};
let NAMES = { xs: 'DR-Xs', ps: 'pseudo DR', ar: 'AR' };
function nmT(t){
  if(typeof t !== 'string') return t;
  if(NAMES.xs !== 'DR-Xs') t = t.replace(/DR-Xs/g, NAMES.xs);
  if(NAMES.ps !== 'pseudo DR') t = t.replace(/[Pp]seudo DR/g, NAMES.ps);
  // the AR route and stage (not ARM, nor the AR-2c1e classes of ARM + pairs)
  if(NAMES.ar !== 'AR') t = t.replace(/\bAR\b(?![-\w])/g, NAMES.ar);
  return t;
}
function Check({ on, onChange, children, aria, help }){
  return (
    <div className="chk">            {/* only the switch itself toggles */}
      <span className="chk-l"><span>{nmT(children)}</span>{help && <Help k={help} name={aria || children}/>}</span>
      <Switch on={on} onChange={onChange} label={aria || children}/>
    </div>
  );
}
// (?) help: a short note, and an example where one helps, shown when the (?) is clicked
const HELP = {
  eo: ['EO of the edges on one axis. Max moves is the EO step; pseudo DR and DR-0cXe use the same one unless their "Same as DR" is off.'],
  nissEO: ['Allow the EO to use both sides (normal and inverse).'],
  askRe: ["After a change of settings that the results do not cover (a deeper limit, or a family not searched yet), a box asks whether to search those parts again. Off: nothing is asked and nothing is searched; the results stay as they are, marked \"Settings changed since the search.\""],
  limPlus: ["Raises the top of every step's move limit by one (not Finish). Searches with the higher limits can take much longer. When it is turned off, the limits above the old tops come back down."],
  armPct: ["Looks at the ARM and the number of pairs, and switches only when the chance of a DR in 6 moves or fewer after the switch is at least this much. You can also make your own rule by choosing ARM + pairs yourself (custom)."],
  rzpBy: ["Decides NISS before step by the EO. By EO length: only after an EO of at most this many moves. By EO count: only while the scramble has fewer EOs than this within the EO settings (max moves, NISS EO, F B option; for Shiftable EO and EO-0s8d, those steps instead). 'Now' is the count for the scramble in the box."],
  rzpDuring: ['Allow the RZP itself to use both sides.'],
  cancelN: ['When a line writes more moves than it adds, because moves cancel into it, the count shows both: 8-1 is 8 moves written, 1 cancelled.', "U' L2 D' L B L2 D' L // DR 4b2 2e (8-1/11)"],
  mq: ["Shows the solutions that contain these moves in a row, as written: R U F does not match R U F' or R U2 F. Without ( ) the moves are looked for on both the normal and the inverse side; in ( ) only on the inverse side. R U (F) looks for R U on the normal side and F on the inverse side."],
  sameEoAr: ["On: the AR route uses the EO branch's (EDH) EO settings - max moves, NISS EO, FB-type EO - and changing them here changes EDH too. Off: the AR route has its own."],
  arNiss: ["EO -> AR -> DR. The AR (also called JZP) is a state from which the DR is reached with quarter turns on the third axis (R and L for EO on FB and DR on UD) and half turns only. The AR step ends at the last quarter turn on the DR axis; the DR step after it uses one side. Before step: the AR may open on the side the EO did not end on. During step: the AR may use both sides."],
  armSw: ["A switch (the RZP finished on one side, the trigger and the DR on the other) is kept only when the state after the switch meets the ARM + pairs rule of its class (blog.uesyuu.com). Applies to the EO branch."],
  zcTrig: ["Prefer DR steps that end in a DR-0cXe trigger (any face, any direction), even when a solution without one is shorter.", "0c2e: R U2 F2 U2 R, R D2 F2 D2 R, R U2 B2 D2 L, R D2 B2 U2 L (and R F2 U2 F2 R ...)\n0c4e: R U2 D2 L, R F2 B2 L\n0c8e: R U2 D2 F2 B2 R, R F2 B2 U2 D2 R"],
  eoDet: ["FB-type EO: set a separate move limit for EOs that end with opposite quarter turns (F B and the like)."],
  rzp: ['From the end of the EO to the trigger. "whole solution" limits the moves up to the end of the RZP, "per step" only the RZP\'s own moves.'],
  rzpBefore: ['Allow the RZP to start on the other side from the one the EO ended on.'],
  during: ['Allow the moves of this step to be split between the normal and inverse sides.'],
  wa: ['Start from an EO on another axis than the DR\'s (wrong-axis EO); a wrong-axis trigger (R, R U L, R U R) then makes the DR.'],
  ef: ['Start from an EOM (an edge state that no axis has oriented); the RZP ends with an EO-free trigger, which makes the EO and the DR together.'],
  eom: ['The moves until the EOM, an EO-XsYd that one of the selected EO-free triggers can finish.'],
  dr: ['Max moves of the DR, whole solution. Details: HTR subset limits, DR-breaking finishes and From one RZP.'],
  fin: ['Max moves: the longest whole solution shown in Best solutions, shared by every DR family. Details > QT limits: the quarter turns allowed in the finish, per HTR subset (min qt = the fewest that subset can have).'],
  sub: ["Set the move limit to keep for each HTR subset."],
  brk: ["Search for finishes after the DR that break the DR."],
  span: ["Among the DR variations found from the same RZP, keep only those up to the shortest DR from it + n moves. At +1, a +2 variation is not kept.",
         'shortest +1: from an RZP with a 9-move DR, an 11-move DR is not used'],
  seo: ['Start from a slice EO, then RZP-Xs and a trigger make the DR-Xs (as EO → RZP → DR).'],
  seoNiss: ['Allow the slice EO to use both sides.'],
  seoNissLim: ['A slice EO with moves on both sides uses this limit instead of Max moves. If it is also misoriented, it must keep to both own limits.'],
  seoMisLim: ['A misoriented slice EO (EO-4sYd) uses this limit instead of Max moves. If it also uses NISS, it must keep to both own limits.'],
  rzpXs: ['From the end of the slice EO to the trigger of the DR-Xs.'],
  co: ['Read the DR-Xs as CO first: take the slices out of its moves, and the rest orients the corners. Max moves counts that CO, both sides together.',
       "R' U' B // CO\ninsert\nR' U' R L' D // DR-1s"],
  coNiss: ['Allow the CO to have moves on both sides.'],
  drxs: ['DR-1s / 2s / 3s: the corners are in a DR, and the edges are 1, 2 or 3 slices away from it.'],
  fix: ['A slice (R L\') with setup moves for each slice, to get a real DR. Limit it by moves, or by moves over the shortest fix.'],
  perSide: ["Off: take the shortest move count to a DR over the normal and inverse sides together, and use up to that + n. On: try the shortest + n separately on the normal side and the inverse side."],
  sh: ['An EO on one axis whose 4 slice edges, once in the slice, give the EO of another axis (EO-Shifting).'],
  zc: ['DR-0cXe: the corners are in a DR and the edges are not; a move sequence like R U2 D2 L with DR moves makes it from a DR.'],
  zcDr: ['The moves from the DR-0cXe to a real DR.'],
  eo0: ['EO-0s8d: the 4 edges of one slice are good and the other 8 bad. A pseudo DR has an EO or an EO-0s8d.'],
  ps: ['pseudo DR: a DR whose corner colour and layer are on different axes; up to 4 layer moves (R L U D type) make it a DR.'],
  from: ["Show only the {fam} found from the {eo} within the settings."],
  fromRzp: ["Show only the {fam} found from an RZP within the settings."],
  empty: ["What to write when a step has 0 moves."],
  htrLine: ["Write the finish in two lines: up to HTR, and the rest. Off: the part after the DR is one line."],
  zeroF: ["Also write the fs / fd counts of EO-free RZP labels when they are 0.", 'DR-6c6e 0fs 1fd'],
  cf: ["color: the axis of the colour the corners are oriented to. face: the axis of the faces that colour points to. NISS swaps them."],
  fixName: ["Start the slice fix line with \"slice fix\".", 'slice fix, 4b2,2e'],
  best2: ['On a wide screen, Best solutions is laid out in two columns, and the page widens to make room.'],
  frShow: ['In All results (DR), the FR subset pair of each DR under its type, e.g. 4a1:3α,4h:3β.'],
  solLine: ['The line under each solution: the whole solution on one line and its Copy solution button. Off: the cards end with the recon (Copy recon stays). Also for the solutions opened from All results.'],
  others: ["Under each best solution, the other solutions of the same length (+2 at 22) and one move longer (5 at 23). Off: only the best one."],
  comma: ["Put a comma between the parts of every comment. Off: a space.", 'DR, 4a1,4e, FB\nDR 4a1,4e FB'],
  rzpOwn: ["Write the RZP on a line of its own. Off: the RZP moves open the DR line."],
  rzpComma: ["When the RZP moves open the DR line, put a comma after them.", "U R, F2 L2 U' R // DR 2c3 4e"],
  sameEo: ["Use the EO settings of DR (Max moves, NISS EO, pairs). Off: this family has EO settings of its own."],
  h1: ["Search for finishes after the DR like R L' U2 R L'.", "U D R2 U // HTR\nR' L // HTR-1s\nU2 R' L // finish"],
  ax: ["Search for finishes after the DR like F U2 R2 L2 D2 B.", "U R2 U // HTR\nF // DR (FB, 4a1,4e)\nU2 R2 L2 D2 B' // finish"],
  h2: ["Search for finishes after the DR like R L' U D' L U' D R' L.", "R' L U' D // DR-2s\nR // HTR-2s\nU D' R L' // finish"],
};
// the same notes in Japanese (Settings > Display > (?) language); the examples stay as they are
const HELP_JA = {
  eo: 'ある1つの軸についてのエッジの向き。Max moves は EO の段階の手数です。pseudo DR と DR-0cXe も、「Same as DR」をオフにしない限り同じ設定を使います。',
  nissEO: 'EO で両側（normal と inverse）の手を使ってよいことにします。',
  askRe: "設定を変えて、いまの結果がその設定の分を含まなくなったとき（手数を深くした、まだ探していないファミリーを ON にした など）、その部分をもう一度探すかを聞きます。OFF にすると聞かず、探し直しもしません。結果はそのまま残り、「Settings changed since the search.」と出ます。",
  limPlus: "Finish 以外のすべての step で、手数の上限を1つ上げます。上限を上げた探索はかなり遅くなることがあります。OFF に戻すと、元の上限を超えた値は上限まで下がります。",
  armPct: "ARMとpair数を調べ、スイッチした後に6手以内で DR になる確率が、この値以上のときだけスイッチします。ARM+pairを自分で選んで基準を作ることもできます（custom）。",
  rzpBy: "NISS before step を EO で決めます。EO length：EO がこの手数以下のときだけ使います。EO count：EO の設定（手数・NISS EO・F B）の範囲にある EO がこの数より少ないときだけ使います（Shiftable EO・EO-0s8d はそれぞれの数）。Now は入力中のスクランブルでの数です。",
  rzpDuring: 'RZP の中で両側の手を使ってよいことにします。',
  cancelN: '打ち消しがあって、書いた手数がその行で増えた手数より多いときに、両方を書きます。8-1 は、8手書いて1手打ち消したことを表します。',
  mq: '入力した手が、書いたとおりに続けて含まれる解を出します。R U F では R U F\' や R U2 F は出ません。( ) を付けなければ normal 側と inverse 側の両方を、( ) を付けると inverse 側だけを探します。R U (F) は normal 側の R U と inverse 側の F です。',
  sameEoAr: "ON のとき、AR の EO は EO の枝（EDH）と同じ設定（手数、NISS EO、FB型 EO）を使い、ここで変えると EDH も変わります。OFF にすると AR だけの設定になります。",
  arNiss: "EO → AR → DR です。AR（JZP とも呼びます）は、第3の軸（FB 軸の EO・UD 軸の DR なら R と L）の1/4回転と半回転だけで DR にできる状態です。AR の段階は DR 軸の最後の1/4回転までで、その後の DR の段階は片側だけです。before step: EO が終わった側と反対の側で AR を始めてもよい。during step: AR の途中で両側を使ってもよい。",
  armSw: "スイッチ（RZP を片側で終え、トリガーと DR を反対側で行う読み）は、スイッチ後の状態がそのクラスの ARM + pairs の基準を満たすときだけ残します（blog.uesyuu.com）。EO の枝に効きます。",
  zcTrig: "DR-0cXe のトリガー（どの面・どの向きでも。R U2 D2 L と R F2 B2 L のように、中の半回転は DR 軸でも第3軸でもよい）で終わる DR の解を、トリガーのない解より短くなくても優先します。",
  eoDet: "FB型の EO: 対面のQT（F Bなど）で終わるEOの手数の上限を別に設定できます。",
  rzp: 'EO の終わりからトリガーまで。whole solution は RZP の終わりまでの解全体の手数、per step は RZP だけの手数を制限します。',
  rzpBefore: 'EO が終わった側と反対の側から RZP を始めてよいことにします。',
  during: 'この段階の手を normal 側と inverse 側に分けてよいことにします。',
  wa: 'DR と別の軸の EO（wrong-axis EO）から始め、wrong-axis のトリガー（R、R U L、R U R）で DR にします。',
  ef: 'EOM（どの軸の EO も揃っていないエッジの状態）から始め、RZP の最後の EO-free トリガーで EO と DR を同時に作ります。',
  eom: 'EOM（選んだ EO-free トリガーで仕上げられる EO-XsYd）までの手数。',
  dr: 'DR の解全体の手数の上限。Details に HTR subset limits、DR-breaking、From one RZP があります。',
  fin: 'Max moves: Best solutions に出す解全体の最大手数（DR類で共通）。Details の QT limits: 仕上げで使ってよい1/4回転の数を HTR subset ごとに決めます（min qt はその subset の最少）。',
  sub: "HTR subset ごとに採用する手数の上限を設定できます。",
  brk: "DR-breakingなDR後の解答を探します。",
  span: "同じ RZP から見つかる DR バリエーションのうち、そこからの最短の DR + n 手までだけを採用します。+1で設定されているとき、+2手バリエーションは採用しません。",
  seo: 'Slice EO から始め、RZP-Xs とトリガーで DR-Xs にします（EO → RZP → DR と同じ形）。',
  seoNiss: 'Slice EO で両側の手を使ってよいことにします。',
  seoNissLim: '両側に手のある Slice EO は、Max moves の代わりにこの上限を使います。misoriented でもあるときは、両方の上限を守ります。',
  seoMisLim: 'misoriented Slice EO（EO-4sYd）は、Max moves の代わりにこの上限を使います。NISS でもあるときは、両方の上限を守ります。',
  rzpXs: 'Slice EO の終わりから DR-Xs のトリガーまで。',
  co: 'DR-Xs を CO first で読みます。手順からスライスを消すと、残りがコーナーの向きを揃える手順（CO）になります。Max moves はその CO の両側の合計の手数です。',
  coNiss: 'CO の手が両側にあってよいことにします。',
  drxs: 'DR-1s / 2s / 3s: コーナーは DR で、エッジが DR からスライス1〜3つ分ずれた状態。',
  fix: 'スライスごとに、セットアップの手とスライス（R L\'）で本当の DR にします。手数で制限するか、最短の slice fix からの差で制限します。',
  perSide: "OFFならnormal/inverse両方のうち、DRにできる最短手数+n手でDRにします。ONのときは normal 側と inverse 側で別々に最短+n手を試します。",
  sh: 'ある軸の EO で、4本のエッジをスライスに入れると別の軸の EO になるもの（EO-Shifting）。',
  zc: 'DR-0cXe: コーナーは DR で、エッジは DR でない状態。DR から R U2 D2 L のような手順と DR の手で作れます。',
  zcDr: 'DR-0cXe から本当の DR までの手数。',
  eo0: 'EO-0s8d: 1つのスライスの4本が good で、残りの8本が bad の状態。pseudo DR は EO か EO-0s8d を持ちます。',
  ps: 'pseudo DR: コーナーの色と層が別の軸にある DR。層の手（R L U D 型）4手以内で DR になります。',
  from: "設定範囲の{eo}から見つかる{fam}だけを出します。",
  fromRzp: "設定範囲の RZP から見つかる{fam}だけを出します。",
  empty: "0手のときに書く文字。",
  htrLine: "仕上げを HTR までと、その後の2行に分けて書きます。OFFならDR後は1行です。",
  zeroF: "EO-free RZP のfs/fdラベルが0のときも書きます。",
  cf: "color: コーナーが揃っている色の軸。face: その色が向いている面の軸。NISS で入れ替わります。",
  fixName: "slice fix の行の先頭に「slice fix」と書きます。",
  best2: '広い画面では Best solutions を2列に並べます。そのぶんページの幅も広げます。',
  frShow: 'All results（DR）の各行の type の下に、FR subset の組（例 4a1:3α,4h:3β）を出します。',
  solLine: '各解の下の行（1行にした解と Copy solution のボタン）を出すかどうかです。OFF にすると、カードは recon の行で終わります（Copy recon は残ります）。All results の行から開いた解も同じです。',
  others: "最良の解の下に、同じ手数のほかの解（+2 at 22）と、1手長い解（5 at 23）を出します。オフにすると最良の1つだけを出します。",
  comma: "すべてのコメントで、区切りにコンマを入れます。オフにすると空白で区切ります。",
  rzpOwn: "RZP を1行で書きます。オフにすると RZP の手を DR の行の先頭に書きます。",
  rzpComma: "RZP の手を DR の行の先頭に書くとき、RZP の後ろにコンマを入れます。",
  sameEo: "DR と同じ EO の設定（Max moves・NISS EO・pairs）を使います。オフにすると、このファミリーだけの EO の設定になります。",
  h1: "R L' U2 R L'のようなDR後の解答を探します。",
  ax: "F U2 R2 L2 D2 BのようなDR後の解答を探します。",
  h2: "R L' U D' L U' D R' LのようなDR後の解答を探します。",
};
// (?) on or off, and its language: set from the settings on every render, like NAMES
let HELP_CFG = { on: true, lang: 'en' };
// Settings > Search "one more move on every step": added to each step slider's top (not Finish)
let LIM_PLUS = 0;
// The note opens on a click and closes on a second click, a click anywhere else, scrolling
// or Escape.  It has fixed coordinates, so a dialog's scrolling box does not clip it.
function Help({ k, name, vars }){   // vars: words put in for {name} in the note
  const [tip, setTip] = useState(null), btn = useRef(null);
  const h = HELP[k];
  const show = () => { const r = btn.current.getBoundingClientRect(), below = r.top < 190;
    setTip({ x: Math.max(8, Math.min(r.left - 12, window.innerWidth - 340)), y: below ? r.bottom + 8 : r.top - 8, below }); };
  useEffect(() => { if(!tip) return;
    const off = () => setTip(null);
    const down = e => { if(!btn.current || !btn.current.contains(e.target)) setTip(null); };
    const key = e => { if(e.key === 'Escape'){ e.stopPropagation(); setTip(null); } };
    window.addEventListener('scroll', off, true); window.addEventListener('resize', off);
    document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('scroll', off, true); window.removeEventListener('resize', off);
      document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true); }; }, [tip]);
  const id = 'tip-' + k;
  if(!h || !HELP_CFG.on) return null;
  let txt = HELP_CFG.lang === 'ja' && HELP_JA[k] ? HELP_JA[k] : h[0];
  if(vars) for(const [a, b] of Object.entries(vars)) txt = txt.split('{' + a + '}').join(b);
  return (<>
    <button type="button" ref={btn} className={'qm' + (tip ? ' on' : '')} aria-label={'About ' + (name || k)}
            aria-describedby={tip ? id : undefined} aria-expanded={!!tip}
            onClick={e=>{ e.stopPropagation(); e.preventDefault(); if(tip) setTip(null); else show(); }}>?</button>
    {tip && (
      <div id={id} role="tooltip" className={'tip' + (tip.below ? ' below' : '')} style={{ left: tip.x, top: tip.y }}>
        <p>{nmT(txt)}</p>{h[1] && <div className="tip-eg">{nmT(h[1])}</div>}
      </div>)}
  </>);
}
const BRK_OPTS = [['h1', 'HTR-1s'], ['ax', '4a1,4e'], ['h2', 'HTR-2s']];
function BrkOpts({ t, setT, off }){   // off: dimmed, but the notes still open
  return BRK_OPTS.map(([k, name]) => (
    <div className="chk" key={k}>
      <span className="chk-l"><span className={off ? 'dim-t' : ''}>{name}</span><Help k={k} name={name}/></span>
      <span className={off ? 'dis' : ''}><Switch on={t[k]} onChange={v=>setT(o=>({ ...o, [k]: v }))} label={name}/></span>
    </div>));
}
function Seg({ value, options, onChange, small, inline, raw }){   // raw: labels as given (no renaming)
  return (
    <div className={'seg' + (small ? ' sm' : '') + (inline ? ' inline' : '')} role="radiogroup">
      {options.map(([k, l]) => (
        <button type="button" key={k} role="radio" aria-checked={value === k}
                className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{raw ? l : nmT(l)}</button>))}
    </div>
  );
}
const CountSwitch = ({ step, onSet }) => (
  <Seg small value={step ? 's' : 'w'} onChange={k => onSet(k === 's')}
       options={[['w', 'whole solution'], ['s', 'per step']]}/>
);
// A foldable body that opens and closes smoothly (its height eases between 0 and its
// content's); closed, it stays in the page but cannot be reached.
const Fold = ({ open, children }) => (
  <div className={'acc' + (open ? ' open' : '')} inert={open ? undefined : ''} aria-hidden={!open}>
    <div className="acc-in">{children}</div>
  </div>
);
// The open / closed mark of a foldable header: a chevron that turns down when open.
const Car = ({ open }) => (
  <span className={'car' + (open ? ' open' : '')} aria-hidden="true">
    <svg viewBox="0 0 16 16" width="14" height="14"><path d="M6 3.5 10.5 8 6 12.5" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
  </span>
);
// The RZP settings of one way into a route (each first step has its own).
const RZP_DEF = { on: true, step: true, max: 5, s: 1, niss: false, before: true, by: 'all', byLen: 3, byN: 50 };
// trgDef: the default trigger set (each way in keeps its own; null = the default)
function useRzp(d = RZP_DEF, trgDef = null){
  const [on, setOn] = useState(d.on), [step, setStep] = useState(d.step);
  const [max, setMax] = useState(d.max), [s, setS] = useState(d.s), [niss, setNiss] = useState(d.niss);
  const [before, setBefore] = useState(d.before !== false);
  // before step by the EO: 'all' (always), 'len' (EO of at most byLen), 'count' (fewer EOs than byN)
  const [by, setBy] = useState(d.by || 'all'), [byLen, setByLen] = useState(d.byLen ?? 3), [byN, setByN] = useState(d.byN ?? 50);
  const [trg, setTrg] = useState(null);
  const trgE = trg || (trgDef ? trgDef() : null);
  return { on, setOn, step, setStep, max, setMax, s, setS, niss, setNiss, before, setBefore, by, setBy, byLen, setByLen, byN, setByN, trgE, setTrg,
           reset(){ setOn(d.on); setStep(d.step); setMax(d.max); setS(d.s); setNiss(d.niss); setBefore(d.before !== false);
                    setBy(d.by || 'all'); setByLen(d.byLen ?? 3); setByN(d.byN ?? 50); setTrg(null); },
           snap(){ return { on, step, max, s, niss, before, by, byLen, byN, trg }; },
           load(v){ if(!v) return; if('on' in v) setOn(v.on); if('step' in v) setStep(v.step); if('max' in v) setMax(v.max);
                    if('s' in v) setS(v.s); if('niss' in v) setNiss(v.niss); if('before' in v) setBefore(v.before);
                    if('by' in v) setBy(v.by); if('byLen' in v) setByLen(v.byLen); if('byN' in v) setByN(v.byN);
                    if('trg' in v) setTrg(v.trg); },
           plain(){ return { rzpOn: on, rzpStep: step, rzp: max, rzpS: s, rzpNiss: niss, rzpBefore: before,
                             rzpBeforeBy: by, rzpBeforeLen: byLen, rzpBeforeN: byN, trg: trgE }; } };
}
// The NISS row of an RZP stage, at a glance: "before, during", "before EO \u2264 3", ...
const nissSum = (before, by, len, n, during, arm) => {
  const p = [];
  if(before) p.push(by === 'len' ? 'before EO \u2264 ' + len : by === 'count' ? 'before < ' + n + ' EOs' : 'before');
  if(during) p.push('during');
  if(arm) p.push('ARM + pairs');
  return p.length ? <span className="cnt-s">{p.join(', ')}</span> : 'off';
};
// "max 4 · RZP +1": a way in, at a glance
const laneSum = (eo, r) => 'max ' + eo + (r.on ? ' \u00b7 RZP ' + (r.step ? '+' + r.s : r.max) : ' \u00b7 no RZP');
// The NISS settings of an RZP (in its NISS dialog): before step (always, or by the EO) and
// during step.  cnt: the scramble's EO count.
function NissBox({ before, setBefore, by, setBy, len, setLen, n, setN, during, setDuring, cnt, children }){
  return (
    <div className="nis">
      <Check on={before} onChange={setBefore} help="rzpBefore">before step</Check>
      <div className={'nis-by' + (before ? '' : ' dis')}>
        <div className="prow"><span className="chk-l"><span>Decide</span><Help k="rzpBy" name="before step by the EO"/></span>
          <Seg small value={by} onChange={setBy} options={[['all','always'],['len','EO length'],['count','EO count']]}/></div>
        {by === 'len' && <div className="prow"><span>EO at most</span>
          <Seg small raw value={len} onChange={setLen} options={[0, 1, 2, 3, 4, 5].map(k => [k, String(k)])}/></div>}
        {by === 'count' && <div className="prow"><span>Fewer EOs than</span>
          <span className="nis-n"><input type="number" className="pin" min={1} max={9999} value={n} aria-label="EO count limit"
                 onChange={e => { const v = Math.round(+e.target.value); if(e.target.value !== '' && v >= 1) setN(Math.min(9999, v)); }}/>
            <span className="nis-c">{cnt == null ? '' : 'now ' + cnt}</span></span></div>}
      </div>
      <Check on={during} onChange={setDuring} help="rzpDuring">during step</Check>
      {children}
    </div>
  );
}
function RzpStage({ r, eoTop, off, onTrg, onNiss, wMax = 7, sMax = 2 }){
  // switching whole solution <-> per step keeps the same limit where it can
  const toStep = v => {
    if(v === r.step) return;
    if(v) r.setS(Math.max(0, Math.min(sMax, r.max - eoTop))); else r.setMax(Math.min(wMax, eoTop + r.s));
    r.setStep(v);
  };
  return (
    <Stage k="rzp" name="RZP" off={off || !r.on} right={<Switch on={r.on} onChange={r.setOn} label="RZP"/>}>
      <div className={'stack' + (r.on ? '' : ' dis')}>
        <CountSwitch step={r.step} onSet={toStep}/>
        {r.step
          ? <Slider label="Moves in step" value={r.s} max={sMax} color="var(--rzp)" plus onChange={r.setS}/>
          : <Slider label="Max moves" value={r.max} max={wMax} color="var(--rzp)" onChange={r.setMax}/>}
        {onTrg && r.trgE && <Opener label="Triggers" count={r.trgE.filter(Boolean).length + '/' + r.trgE.length} onClick={onTrg}/>}
        {onNiss && <Opener label="NISS" count={nissSum(r.before, r.by, r.byLen, r.byN, r.niss)} onClick={onNiss}/>}
      </div>
    </Stage>
  );
}
// One of the ways into a route.  All of them hang off the route's line, each on its own
// short line with its own stages, and the route's line runs on past them to the stages
// they share: "start from one of these, then go on below".
function Branch({ name, path, tag, on, setOn, sum, open, onOpen, children, help }){
  return (
    <div className={'br' + (on ? '' : ' off')}>
      <div className={'br-hd' + (help ? ' hq' : '')}>
        <button type="button" className="br-tg" onClick={onOpen} aria-expanded={open}>
          <Car open={open}/>
          <span className="br-txt">
            <span className="br-l1"><span className="br-n">{nmT(path || name)}</span>
              {tag && <span className="br-tag">{tag}</span>}</span>
          </span>
        </button>
        {help && <span className="br-q"><Help k={help} name={name}/></span>}
        <Switch on={on} onChange={setOn} label={name}/>
      </div>
      <Fold open={open}><div className="br-rail">{children}</div></Fold>
    </div>
  );
}
// A move limit as a row of cells, one per move: click or drag to set it, arrow keys step it.
// The narrow cell at the left is 0.
function Slider({ label, value, max: max0, onChange, color, plus, min = 0, show, fixed }){
  const max = max0 + (fixed ? 0 : LIM_PLUS);
  const ref = useRef(null), drag = useRef(false);
  // the top went down (the +1 setting turned off): bring the value down with it
  useEffect(() => { if(value > max) onChange(max); }, [max]);
  const at = e => {
    const r = ref.current.getBoundingClientRect();
    const x = e.clientX - r.left, z = min > 0 ? 0 : 10;
    if(x < z) return 0;
    return Math.max(1, Math.min(max, Math.ceil((x - z) / Math.max(1, r.width - z) * max)));
  };
  const set = v => { v = Math.max(min, v); if(v !== value) onChange(v); };
  const cells = [];
  for(let k = 1; k <= max; k++)
    cells.push(<span key={k} className={'c' + (k <= value ? ' f' : '') + (k % 5 === 0 && k < max ? ' k5' : '')}/>);
  return (
    <div style={{ '--c': color }}>
      <div className="mtr-hd"><span className="mtr-v">{(() => { const t = show ? show(value) : plus ? '+' + value : value; return t === '\u221e' ? <span style={{ fontSize: '1.6em', lineHeight: 0, verticalAlign: '-0.08em' }}>{t}</span> : t; })()}</span></div>
      <div ref={ref} className="mtr" role="slider" tabIndex={0} aria-label={label}
           aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
           aria-valuetext={show ? String(show(value)) : undefined}
           onPointerDown={e => { drag.current = true; try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(_){}
                                 set(at(e)); }}
           onPointerMove={e => { if(drag.current) set(at(e)); }}
           onPointerUp={() => { drag.current = false; }}
           onPointerCancel={() => { drag.current = false; }}
           onKeyDown={e => {
             const d = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1 }[e.key];
             if(d){ e.preventDefault(); set(Math.max(0, Math.min(max, value + d))); }
             else if(e.key === 'Home'){ e.preventDefault(); set(0); }
             else if(e.key === 'End'){ e.preventDefault(); set(max); }
           }}>
        {min === 0 && <span className={'z' + (value === 0 ? ' f' : '')}/>}{cells}
      </div>
    </div>
  );
}
function Stage({ k, name, right, off, children, help }){
  return (
    <div className={'stg' + (off ? ' off' : '')} style={{ '--c': STAGE_C[k] }}>
      <div className="stg-hd"><span className="stg-dot"/><span className="stg-name">{nmT(name)}</span>
        {help && <span className="stg-q"><Help k={help} name={name}/></span>}{right}</div>
      <div className="stg-body">{children}</div>
    </div>
  );
}
function Route({ title, flow, on, onToggle, open, onOpen, children }){
  return (
    <section className={'route' + (on ? '' : ' off')}>
      {/* always open, with no heading: the family tab above already names it */}
      <div className="rail" aria-label={title}>{children}</div>
    </section>
  );
}
function Opener({ label, count, onClick, sw }){
  const b = (
    <button type="button" className="opener" onClick={onClick}>
      <span>{label}</span><span className="cnt">{count}</span><span className="chev">&rsaquo;</span>
    </button>
  );
  if(!sw) return b;
  return <div className={'opener-sw' + (sw.on ? '' : ' off')}>{b}<Switch on={sw.on} onChange={sw.onChange} label={label}/></div>;
}
// General settings: how a recon is written, how the page looks, how much DR-Xs finishing
// a search does.  Kept in the browser between visits.
const PREF_VER = 6;
const PREF_DEF = { ver: PREF_VER, scrLine:false, nameXs:'DR-Xs', namePs:'pseudo DR', nameAr:'AR', helpOn:true, helpLang:'en', limPlus:false, askRe:true, efDeep:false, mark:'//', count:'both', paren:true, htrLine:true, fixName:false, empty:'.', zeroF:false,
                   finLab:'finish', rzpLab:'rzp', shLab:'xs', drNoE:false, lower:false, cancelN:false, markSp:true,
                   famSub:true, famCF:false, xsStyle:'name',
                   axEO:'off', axWA:'off', ax08:'off', axSEO:'off', axSH:'off', axEOM:'off', seoSlice:true, shAxW:'both',
                   seoName:'Slice EO', misName:'misoriented Slice EO', seoXsYd:true,
                   drWord:'space', drAx:false, rzpOwn:false, rzpComma:false, comma:true,
                   net:false, others:true, best2:false, solLine:true, frShow:false, faceCol:{ U:'white', D:'yellow', F:'green', B:'blue', R:'red', L:'orange' },
                   align:false, full:false, fullCount:true,
                   theme:'dark', size:'m', zoom:1, layout:'auto', feMax:120, zcMax:120,
                   maxSolF:{ dr:24, xs:24, ps:24, zc:24 } };
// The Settings pages (home: one button each) and the settings each page's Default resets
const PREF_PAGES = [['Names', 'Other names for DR-Xs, pseudo DR, Slice EO and misoriented Slice EO'],
                    ['Recon', 'How the recon is written: comments, move counts, lines, labels, layout'],
                    ['Display', 'Theme and sizes, Best solutions, (?) notes, cube net'],
                    ['Search', 'Step limits +1, asking to search again after a change']];
const PREF_KEYS = {
  Names: ['nameXs', 'namePs', 'nameAr', 'seoName', 'misName'],
  Recon: ['mark', 'markSp', 'comma', 'lower', 'count', 'paren', 'cancelN', 'empty', 'rzpOwn', 'rzpComma', 'rzpLab', 'htrLine',
          'finLab', 'axEO', 'axWA', 'ax08', 'axSEO', 'axSH', 'axEOM', 'seoSlice', 'shAxW', 'seoXsYd', 'shLab', 'zeroF', 'drWord', 'drAx', 'drNoE', 'fixName', 'famSub',
          'famCF', 'xsStyle', 'scrLine', 'align', 'full', 'fullCount'],
  Display: ['theme', 'size', 'zoom', 'layout', 'others', 'best2', 'solLine', 'frShow', 'helpOn', 'helpLang', 'net', 'faceCol'],
  Search: ['limPlus', 'askRe'] };
// Recon samples for the Settings preview: one per kind of solution, each with the lines
// the Recon settings act on (an RZP, a cancellation, an HTR split, a Slice EO, a Shiftable
// EO, an EO-free RZP...), so every setting shows what it changes.  Lines are written as
// the search gives them: [moves, label, count so far].
const RECON_SAMPLES = [
  ['edh', 'EO', { lines: [["U (B' R U')", 'EO (UD)', 4], ["B'", 'DR-4c4e', 5], ["(D2 L D2 B2 L' F)", 'DR (RL, 4b2,2e)', 11]],
    htrText: "(L) R' D2 L' U2 F2 R", restText: 'F2 D2 B2 R2', htrMoves: 7, total: 22 }],
  ['wa', 'wrong-axis', { lines: [['R B', 'wrong-axis EO (UD)', 2], ['.', 'DR-4c4e 0fs', 2], ["(L2 B2 R2 F' D2 B' U2 L)", 'DR (UD, 2c4,2e)', 10]],
    htrText: "(U') U2 F2 U' F2 U' F2 R2 U", restText: 'F2 U2 L2', htrMoves: 9, total: 22 }],
  ['xs', 'DR-Xs', { lines: [['R', 'sEO 0s6d (FB, E-slice)', 1], ['.', 'RZP-Xs 4c4e', 1],
      ['(U2 D F2 D2 F2 R)', 'DR-1s (FB, 2c5, layer UD)', 7], ["(F2 U2 R2 B' D2 F' R L')", 'slice fix \u2192 DR (UD, 2c3,2e)', 15]],
    htrText: "U B2 R2 U B2 U'", restText: 'B2', htrMoves: 6, total: 22 }],
  ['ps', 'pseudo DR', { lines: [['(L2 D)', 'EO-0s8d (FB)', 2], ['.', 'pseudo DR-4c4e', 2],
      ["L U2 B2 R2 B' R B' L", 'pseudo DR (RL, 4b4, layer FB)', 10], ["L' R' B' F'", 'DR (FB, 4b4,4e)', 12]],
    finText: "(L' U2 L D2 R2 B2 R' D2 L)", total: 21 }],
  ['sh', 'Shiftable EO', { lines: [['.', 'EO-2s2d (RL\u2192FB)', 0], ['.', '(DR-0c4e)-3c2e', 0],
      ['F2 U2 B U B', 'DR-0c4e (UD, 4b2)', 5], ["(U B2 R' F2 B2 L')", 'DR (UD, 2c3,2e)', 11]],
    htrText: "(U' B2 L2 U R2 F2 U')", restText: '(F2 D2 B2 F2)', htrMoves: 7, total: 21 }],
  ['ef', 'EO-free', { lines: [['.', 'EO-2s2d (FB)', 0], ["L'", 'DR-6c6e 0fs 1fd', 1], ["(F2 L2 F2 U2 D' L2 F2 R)", 'DR (UD, 2c5,2e)', 9]],
    htrText: "F U2 B (U2 B' R2 B D2 B')", restText: '(R2 D2 F2 D2)', htrMoves: 9, total: 22 }],
];
// a sample as a recon: its one-line solution (normal moves, then the inverse moves undone,
// same-face turns merged) for "Add the whole solution"
function reconSample(id){
  const e = RECON_SAMPLES.find(x => x[0] === id) || RECON_SAMPLES[0], q = { ...e[2], fin: [] };
  const N = [], I = [];
  for(const t of [...q.lines.map(l => l[0]), q.htrText || q.finText || '', q.restText || '']){ const [n, i] = mvSides(t || '.'); N.push(...n); I.push(...i); }
  const amt = m => m.length === 1 ? 1 : m[1] === '2' ? 2 : 3, mk = (f, a) => a === 1 ? f : a === 2 ? f + '2' : f + "'";
  const lin = [];
  for(const m of [...N, ...I.slice().reverse().map(m => mk(m[0], 4 - amt(m) === 4 ? 2 : (4 - amt(m)) % 4 || 2))]){
    const t = lin[lin.length - 1];
    if(t && t[0] === m[0]){ const a = (amt(t) + amt(m)) % 4; lin.pop(); if(a) lin.push(mk(m[0], a)); } else lin.push(m);
  }
  return { ...q, lin };
}
// The preview: the recon of a sample as the settings write it
function ReconPreview({ id, f }){
  return <pre className="prev">{reconText(reconSample(id), f)}</pre>;
}
// a group of settings on a Settings page
// Is the finishing setting b at most as wide as a (every slice fix or DR step b allows, a
// allows too)?  'none' is no limit; 'plus' counts from each side's own shortest (sep) or
// from the shorter side's, which is never more.
const fxNarrower = (a, b) => !!a && !!b && (a.mode === 'none' || (a.mode === b.mode &&
  (b.mode === 'len' ? b.len <= a.len : b.mode === 'plus' ? b.plus <= a.plus && (a.sep || !b.sep) : false)));
// ... and the qt limits b (by HTR subset: min qt, min qt + 2, no limit; null: none)
const QT_RANK = v => v === 'min' ? 0 : v === 'p2' ? 1 : 2;
const qtNarrower = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])]
  .every(k => QT_RANK((b || {})[k]) <= QT_RANK((a || {})[k]));
// The Settings gear (the header button, and the way from a question to its setting)
const GearIcon = ({ size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
  </svg>
);
const PSec = ({ title, children }) => (
  <section className="psec"><h4>{title}</h4><div className="psec-b">{children}</div></section>
);
// A recon as written by the settings: one entry per stage line and the finish, with the
// moves padded when the comments are lined up, then the whole solution if asked for.
// The separator between the parts of a comment ("DR, 4a1,4e, FB"): a comma, or a space
// when commas are turned off.  One setting for every recon line.
const sepOf = f => f.comma === false ? ' ' : ', ';
// the DR line's label: "DR", the HTR subset, or both (f.drWord: dr / sub / both), and the
// axis after them if f.drAx: DR, 4a1,4e, FB / 4a1,4e / DR, FB
const DR_LAB = /^((?:slice fix \u2192 )?DR) \((UD|RL|FB)(?:, ([^)]*))?\)$/;
// a DR-Xs slice fix line is written "slice fix" + the DR label, or the DR label alone
// f.drWord 'space' writes "DR 4b2 2e" (DR, the subset and its edges, spaces between);
// f.drNoE leaves the edge count out (DR 4b2)
function drLabel(lab, f = PREF_DEF){
  const m = DR_LAB.exec(lab);
  if(!m) return null;
  const w = f.drWord || 'space', P = [];
  let sub = m[3];
  if(sub && f.drNoE) sub = sub.split(',')[0];
  if(m[1] !== 'DR' && f.fixName === true) P.push('slice fix');
  if(w === 'space'){
    P.push('DR'); if(sub) P.push(sub.replace(/,/g, ' ')); if(f.drAx) P.push(m[2]);
    return P.join(' ');
  }
  if(w !== 'sub' || !sub) P.push('DR');
  if(w !== 'dr' && sub) P.push(sub);
  if(f.drAx) P.push(m[2]);
  return P.join(sepOf(f));
}
// the goal line of DR-Xs, pseudo DR and DR-0cXe, from "pseudo DR (FB, 4b2, layer UD)" (the
// colour axis, the corner subset, the face the colour points to; DR-0cXe has an axis only).
// f.famSub writes the subset, f.famCF the colour and face (the axis for DR-0cXe), each after
// the separator; f.xsStyle 'short' writes a DR-Xs as "4b2-1s".  inv: the step to the goal was
// played on the inverse, where colour and face trade places, so they are written as the
// solver sees them.
const FAM_LAB = /^(DR-[123]s|pseudo DR|DR-0c\d+e) \((UD|RL|FB)(?:, ([0-9][a-z][0-9]*))?(?:, layer (UD|RL|FB))?\)$/;
function famLabel(lab, f = PREF_DEF, inv = false){
  const m = FAM_LAB.exec(lab);
  if(!m) return null;
  let [, n, ax, sub, face] = m;
  const parts = [];
  if(f.famSub !== false && sub){
    if(f.xsStyle === 'short' && /^DR-[123]s$/.test(n)) n = sub + n.slice(2);
    else parts.push(sub);
  }
  if(f.famCF){
    if(face){ if(inv) [ax, face] = [face, ax]; parts.push(ax + '-color', face + '-face'); }
    else parts.push(ax + '-axis');
  }
  return [n, ...parts].join(sepOf(f));
}
// the slice EO's name (sEO 0s2d / a misoriented one, 4s) and the EO axis of an EO line
// ("EO (UD)", "EO-0s8d (FB)", "sEO 0s2d (FB, E-slice)", "EO-2s2d (FB→RL)")
// The slice EO is written by its name and its EO-XsYd (f.seoXsYd): Slice EO, EO-0s4d
function eoLabel(lab, f = PREF_DEF){
  let L = lab;
  const sm = /^sEO (\d)s(\d+d)(.*)$/.exec(L);
  if(sm){
    const mis = sm[1] === '4';
    const nm = (mis ? f.misName : f.seoName) || (mis ? 'misoriented Slice EO' : 'Slice EO');
    L = nm + (f.seoXsYd !== false ? sepOf(f) + 'EO-' + sm[1] + 's' + sm[2] : '') + sm[3];
  }
  const m = /^(.*EO[^()]*?) \(([^()]*)\)$/.exec(L);
  if(!m) return L.trim();
  let base = m[1].trim();
  const parts = m[2].split(', ');
  // a Shiftable EO (EO-2s2d, the EO moving from one axis to another): written as
  // EO-2s2d (f.shLab 'xs'), Shiftable EO, or Shiftable EO (EO-2s2d)
  if(/^EO-\ds\dd$/.test(base) && /\u2192/.test(parts[0]))
    base = f.shLab === 'name' ? 'Shiftable EO' : f.shLab === 'both' ? 'Shiftable EO (' + base + ')' : base;
  if(!/^(UD|RL|FB)(→(UD|RL|FB))?$/.test(parts[0])) return L.trim();
  // the axis, set for each kind of EO line on its own (EO_AX_ROWS): off, UD, UD-axis or (UD)
  const kind = sm ? 'axSEO' : /^wrong-axis EO$/.test(base) ? 'axWA' : /^EO-0s8d$/.test(m[1].trim()) ? 'ax08'
             : /\u2192/.test(parts[0]) ? 'axSH' : /^EO-\ds\dd$/.test(m[1].trim()) ? 'axEOM' : 'axEO';
  const how = f[kind] || (f.eoAx === true ? (f.eoAxA ? 'axis' : 'ax') : 'off');
  if(how === 'off') return base;
  let ax = parts[0];
  // a Shiftable EO's axes: from -> to (f.shAxW 'both'), the one it starts on, or the one it ends on
  if(kind === 'axSH' && f.shAxW && f.shAxW !== 'both'){ const [a0, a1] = ax.split('\u2192'); ax = f.shAxW === 'from' ? a0 : a1; }
  if(how === 'axis') ax += '-axis';
  // a slice EO's slice (E-slice) after the axis, unless left out
  const P = [ax, ...(kind === 'axSEO' && f.seoSlice === false ? [] : parts.slice(1))];
  return how === 'paren' ? base + ' (' + P.join(sepOf(f)) + ')' : [base, ...P].join(sepOf(f));
}
// the EO lines whose axis is set on its own, and the sample each shows on
const EO_AX_ROWS = [['axEO', 'EO', 'EO (UD)', 'edh'], ['axWA', 'wrong-axis EO', 'wrong-axis EO (UD)', 'wa'],
                    ['ax08', 'EO-0s8d', 'EO-0s8d (FB)', 'ps'], ['axSEO', 'Slice EO', 'sEO 0s6d (FB, E-slice)', 'xs'],
                    ['axSH', 'Shiftable EO', 'EO-2s2d (RL\u2192FB)', 'sh'], ['axEOM', 'EOM (EO-free)', 'EO-2s2d (FB)', 'ef']];
// a stage line "U (R F')" as its normal and inverse moves
const mvSides = t => { const n = (t.match(/^[^()]*/) || [''])[0].trim(), i = (t.match(/\(([^()]*)\)/) || [, ''])[1].trim();
  const tk = x => x && x !== '.' ? x.split(/\s+/) : []; return [tk(n), tk(i)]; };
// the RZP moves written in front of the DR moves, with a comma where the RZP ends if asked
function joinRzp(a, b, comma){
  const [an, ai] = mvSides(a), [bn, bi] = mvSides(b);
  const N = an.slice(), I = ai.slice();
  if(comma){
    let put = false;
    if(an.length && bn.length){ N[N.length - 1] += ','; put = true; }
    if(ai.length && bi.length){ I[I.length - 1] += ','; put = true; }
    if(!put && an.length) N[N.length - 1] += ',';
    else if(!put && ai.length) I[I.length - 1] += ',';
  }
  N.push(...bn); I.push(...bi);
  return [N.join(' '), I.length ? '(' + I.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
}
// CO first: a move sequence with the slices taken out.  Two neighbouring turns of opposite
// faces become a slice and one face turn (D U' = [E'] and a y', R2 L = [M2] L'), the cube
// rotation that comes with the slice relabels every later move, and the slice is dropped:
// the corners are the same up to that rotation, so the result is a CO sequence for the
// same corners (the colour may now point at another face).  A 180-degree slice is taken
// when there is a choice, then the one that leaves R, F or U.  Same-face turns are merged
// and half turns at the end are dropped (they keep the CO).
function __coLib(){
const CO_CYC = { U: 'FLBR', D: 'FRBL', R: 'FUBD', L: 'FDBU', F: 'URDL', B: 'ULDR' };
const CO_OPP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
const coAmt = m => m.length === 1 ? 1 : m[1] === '2' ? 2 : 3;
const coMv = (f, a) => { a = ((a % 4) + 4) % 4; return a === 0 ? null : f + (a === 1 ? '' : a === 2 ? '2' : "'"); };
// the face that a rotation in face r's direction, q quarter turns, brings onto face x
const coRel = (x, r, q) => { const c = CO_CYC[r], i = c.indexOf(x);
  if(i < 0) return x; return c[(((i - q) % 4) + 4) % 4]; };
function coReduce(seq){
  let s = seq.slice();
  const merge = () => { const o = [];
    for(const m of s){ const t = o[o.length - 1];
      if(t && t[0] === m[0]){ const n = coMv(m[0], coAmt(t) + coAmt(m)); o.pop(); if(n) o.push(n); }
      else o.push(m); }
    s = o; };
  merge();
  for(let guard = 0; guard < 60; guard++){
    const i = s.findIndex((m, k) => k + 1 < s.length && CO_OPP[m[0]] === s[k + 1][0]);
    if(i < 0) break;
    const A = s[i][0], a = coAmt(s[i]), B = s[i + 1][0], b = coAmt(s[i + 1]);
    // keep B: rotation in A's direction a times, slice -a; keep A: rotation in B's direction b times, slice -b
    const opt = [{ keep: B, r: A, q: a, sl: (4 - a) % 4 }, { keep: A, r: B, q: b, sl: (4 - b) % 4 }];
    opt.sort((u, v) => (v.sl === 2) - (u.sl === 2) || ('URF'.includes(v.keep) ? 1 : 0) - ('URF'.includes(u.keep) ? 1 : 0));
    const o = opt[0], rest = coMv(o.keep, a + b);
    const after = s.slice(i + 2).map(m => coRel(m[0], o.r, o.q) + m.slice(1));
    s = s.slice(0, i).concat(rest ? [rest] : [], after);
    merge();
  }
  while(s.length && s[s.length - 1][1] === '2') s.pop();
  return s;
}
  // a DR-Xs row read as CO first: the CO each side reduces to, within the CO settings
  // (max moves, both sides only with NISS CO); null when it does not fit
  function coRead(nm, im, co){
    if(!co || !co.on) return null;
    const cn = coReduce(nm), ci = coReduce(im);
    if(cn.length + ci.length > co.max) return null;
    if(!co.niss && cn.length && ci.length) return null;
    return { cn, ci };
  }
  return { coReduce, coRead };
}
const { coReduce, coRead } = __coLib();
// an RZP line's label (not a DR-0cXe goal line, "DR-0c4e (UD, 4b2)", which starts the same way)
const isRzpLab = lab => !FAM_LAB.test(lab) && /^(DR-\d+c\d+e|pseudo DR-\d+c\d+e|RZP|\(DR-0c\d+e\)-)/.test(lab);
function reconParts(q, f = PREF_DEF){
  let rows = q.lines.slice();
  if(!q.noFin){
    // the finish in one line, or split at the HTR (the HTR count is the line before it
    // plus the HTR moves); a DR-breaking finish is written in its own steps
    if(q.brkRows) rows.push(...q.brkRows);
    else if(f.htrLine && q.htrText && q.restText && q.restText !== '.'){
      const prevN = rows.length ? rows[rows.length - 1][2] : 0;
      rows.push([q.htrText, 'HTR', prevN + (q.htrMoves || 0)], [q.restText, 'finish', q.total]);
    } else rows.push([q.finText || q.fin.join(' '), 'finish', q.total]);
  }
  // DR-Xs as CO first: the steps up to the DR-Xs become the CO they reduce to, "insert",
  // and the DR-Xs itself
  if(q.coFirst){
    const k = rows.findIndex(r => /^DR-[123]s /.test(r[1]));
    if(k >= 0){
      const N = [], I = [];
      for(let j = 0; j <= k; j++){ const [n, i] = mvSides(rows[j][0]); N.push(...n); I.push(...i); }
      const cn = coReduce(N), ci = coReduce(I);
      const co = [cn.join(' '), ci.length ? '(' + ci.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
      const dx = [N.join(' '), I.length ? '(' + I.join(' ') + ')' : ''].filter(Boolean).join(' ') || '.';
      // (the DR-Xs line writes every move again, so its count gets no "8-3")
      rows = [[co, 'CO', cn.length + ci.length], ['insert', null, null], [dx, rows[k][1], rows[k][2], true], ...rows.slice(k + 1)];
    }
  }
  // EO-free RZP classes: 0fs / 0fd only when asked
  if(!f.zeroF) rows = rows.map((r, k) => k && /^(EOM|EO-\ds\dd)/.test(rows[k - 1][1]) && /^DR-/.test(r[1])
                                        ? [r[0], r[1].replace(/ 0f[sd]/g, ''), r[2]] : r);
  // a step of no moves: the mark (default "."), or nothing; the very first step is written
  // on the side the solution goes on with, so (.) when that is the inverse
  const em = f.empty == null ? '.' : f.empty;
  rows = rows.map((r, k) => {
    if(r[0] !== '.') return r;
    let t = em;
    if(k === 0 && em){
      const nx = rows.slice(1).find(x => x[0] !== '.');
      if(nx){ const [nn, ni] = mvSides(nx[0]); if(!nn.length && ni.length) t = '(' + em + ')'; }
    }
    return [t, r[1], r[2]];
  });
  // without an RZP line the RZP moves open the DR line (the search still went through it)
  // (the comma after the RZP is its own setting, f.rzpComma, apart from the commas in the comments)
  const rzpMode = f.rzpOwn === false ? (f.rzpComma ? 'comma' : 'merge') : 'line';
  if(rzpMode !== 'line'){
    const out = [];
    for(let k = 0; k < rows.length; k++){
      const r = rows[k], nx = rows[k + 1];
      if(isRzpLab(r[1]) && nx && nx[1] !== 'finish' && !/^slice fix/.test(nx[1])){
        out.push([joinRzp(r[0], nx[0], rzpMode === 'comma'), nx[1], nx[2]]); k++;
      } else out.push(r);
    }
    rows = out;
  }
  // an RZP on its own line: its class (DR-4c4e), "RZP", or "RZP 4c4e" (f.rzpLab)
  if(rzpMode === 'line' && f.rzpLab && f.rzpLab !== 'cls')
    rows = rows.map(r => {
      if(!r[1] || !isRzpLab(r[1])) return r;
      if(/^RZP-Xs/.test(r[1])) return f.rzpLab === 'rzp' ? [r[0], 'RZP-Xs', r[2]] : r;
      if(f.rzpLab === 'rzp') return [r[0], 'RZP', r[2]];
      return [r[0], 'RZP ' + r[1].replace(/^(pseudo )?DR-/, '').replace(/^\(DR-/, '('), r[2]];
    });
  let prev = 0;
  // which side a line was played on: its own moves, or the line before for an empty one
  const invAt = k => { for(let j = k; j >= 0; j--){ const [n, i] = mvSides(rows[j][0]);
      if(n.length || i.length) return i.length > n.length; } return false; };
  const parts = rows.map(([mv, lab, n, whole], k) => {
    if(lab == null) return { mv, com: '', stage: 'dr', bare: true };       // "insert"
    const st = n - prev; prev = n;
    const dl = drLabel(lab, f), fl = famLabel(lab, f, invAt(k));
    let L = lab === 'finish' ? (f.finLab || 'finish') : dl != null ? dl : fl != null ? fl : eoLabel(lab, f);
    L = nmT(L);
    if(f.lower) L = L.toLowerCase();
    // a line that writes more moves than it adds (moves cancel into it): "8-1" (f.cancelN)
    const [wn, wi] = mvSides(String(mv).replace(/,/g, ' ')), wr = wn.length + wi.length;
    const sc = f.cancelN && !whole && wr > st ? wr + '-' + (wr - st) : '' + st;
    const cn = f.count === 'total' ? '' + n : f.count === 'step' ? sc
             : f.count === 'both' ? sc + '/' + n : '';
    const c = cn ? ' ' + (f.paren ? '(' + cn + ')' : cn) : '';
    return { mv, com: L + c, stage: stageOf(lab) };
  });
  const w = f.align ? Math.max(...parts.filter(p => !p.bare).map(p => p.mv.length)) : 0;
  for(const p of parts) p.mvP = f.align ? p.mv.padEnd(w) : p.mv;
  const mark = f.mark || '//', msp = f.markSp === false ? '' : ' ';   // "// EO" or "//EO"
  const full = f.full ? q.lin.join(' ') + (f.fullCount ? ' (' + q.total + ')' : '') : null;
  const scrL = f.scrLine && f.scr ? f.scr.trim() : null;    // the scramble above the copied recon, if asked
  return { parts, mark, msp, full, scrL };
}
// the same recon as plain text, for the clipboard
function reconText(q, f = PREF_DEF){
  const { parts, mark, msp, full, scrL } = reconParts(q, f);
  const out = parts.map(p => p.bare ? p.mv : (p.mvP.trim() ? p.mvP + ' ' : p.mvP) + mark + msp + p.com);
  if(scrL) out.unshift(scrL, '');
  if(full != null) out.push('', full);
  return out.join('\n');
}
// Copying a selection from a card gives plain text: the colours and the stage dots stay
// on the page.
const plainCopy = e => {
  const t = (window.getSelection && window.getSelection().toString()) || '';
  if(!t) return;
  e.clipboardData.setData('text/plain', t);
  e.preventDefault();
};
// Copy to the clipboard.  Where the page sits in a frame that blocks the clipboard API (the
// call fails, or never settles), the text is copied through a hidden text box instead, so the
// clipboard never keeps what an earlier button put there.
function copyText(txt){
  const viaBox = () => {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select(); try{ ta.setSelectionRange(0, txt.length); }catch(e){}
    try{ document.execCommand('copy'); }catch(e){}
    document.body.removeChild(ta);
  };
  // the hidden box first: it works inside the click itself, where frames allow it
  viaBox();
  try{ if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {}); }catch(e){}
}
// The six standard cube colours, and the cube net: U above F, then L F R B, then D below F
// (each face as seen from outside, the U face's top row at the back).  fl: the face whose
// colour each sticker shows (engine order U R F D L B); col: the colour of each face.
const CUBE_COL = { white:'#f2f2f2', yellow:'#ffd400', green:'#08a045', blue:'#1a5fd0', red:'#d11f2e', orange:'#ff7d0f' };
const NET_POS = { U:[1,0], L:[0,1], F:[1,1], R:[2,1], B:[3,1], D:[1,2] };
function CubeNet({ fl, col }){
  if(!fl) return null;
  const C0 = col || PREF_DEF.faceCol, ORD = 'URFDLB', s = 11, g = 3, fw = 3 * s;
  const hex = fi => CUBE_COL[C0[ORD[fi]]] || '#888';
  const W = 4 * fw + 3 * g, H = 3 * fw + 2 * g;
  return (
    <svg className="net" viewBox={'-1 -1 ' + (W + 2) + ' ' + (H + 2)} width={W + 2} height={H + 2} role="img"
         aria-label="Cube net of the scramble">
      {ORD.split('').map((f, fi) => { const [cx, cy] = NET_POS[f], x0 = cx * (fw + g), y0 = cy * (fw + g);
        return (<g key={f}>
          <rect x={x0 - 1} y={y0 - 1} width={fw + 2} height={fw + 2} rx={2.5} className="net-bg"/>
          {Array.from({ length: 9 }, (_, k) => (
            <rect key={k} x={x0 + (k % 3) * s + 0.6} y={y0 + Math.floor(k / 3) * s + 0.6}
                  width={s - 1.2} height={s - 1.2} rx={1.6} fill={hex(fl[fi * 9 + k])}/>))}
        </g>); })}
    </svg>);
}
// copied: which of this card's buttons was just used ('recon' or 'sol'), or null
function SolCard({ q, onCopy, copied, pref }){
  // the scramble line goes only into Copy recon (reconText), not onto the card
  const { parts, mark, msp, full } = reconParts(q, pref);
  return (
    <div className="sol" onCopy={plainCopy}>
      <div className="sol-top">
        <div className="rc">
          {parts.map((p, i) => (
            <div key={i} className={'rl' + (i ? ' lk' : '')} style={{ '--c': STAGE_C[p.stage] }}>
              {p.bare ? <span className="rmv">{p.mv}</span>
                : <><span className="rmv">{p.mvP}</span>{' '}<span className="rmk">{mark}</span>{msp}
                    <span className="rcm">{p.com}</span></>}
            </div>))}
          {full != null && <><div className="rl blank">{' '}</div>
            <div className="rl whole"><span className="rmv">{full}</span></div></>}
        </div>
        <button type="button" className={'ghost cp' + (copied === 'recon' ? ' done' : '')}
                onClick={() => onCopy('recon')}>{copied === 'recon' ? 'Copied' : 'Copy recon'}</button>
      </div>
      {/* the one-line solution and its Copy button (Settings > Display > Solution line) */}
      {pref.solLine !== false && <div className="sol-lin">
        <code>{full == null ? q.lin.join(' ') : ''}</code>
        <button type="button" className={'ghost' + (copied === 'sol' ? ' done' : '')}
                onClick={() => onCopy('sol')}>{copied === 'sol' ? 'Copied' : 'Copy solution'}</button>
      </div>}
    </div>
  );
}

export default function DRFinderPlus(){
  const A = typeof window!=='undefined' ? window.__DRCORE : null;
  const TRG    = A ? A.TRIGGER_LABEL : [];
  const TRGDRM = A ? A.TRIGGER_DRM   : [];

  const [scr,setScr]=useState('');
  const [stab,setStab]=useState('DR');   // which family the settings panel edits
  const [ltab,setLtab]=useState('DR');   // which family All results shows (own tabs, apart from the settings)
  const [tab,setTab]=useState('opt');    // which list the output shows
  const [busy,setBusy]=useState(''); const [err,setErr]=useState('');
  useEffect(() => { try{ engineWarm(); }catch(e){}
    // The page reads the DR rows itself, with finish tables that take about a second to
    // build.  Built during a search they would freeze the progress bar, so they are built
    // once, shortly after the page opens.
    const t = setTimeout(() => { try{ if(A && A.warmFinish) A.warmFinish(); }catch(e){} }, 1200);
    const t2 = setTimeout(() => { try{ if(A && A.warmQt) A.warmQt(); }catch(e){} }, 3500);
    return () => { clearTimeout(t); clearTimeout(t2); }; }, []);

  // stage limits for the DR breakdown
  const [eoMax,setEoMax]=useState(4), [rzpMax,setRzpMax]=useState(5), [drMax,setDrMax]=useState(11);
  const [waEo,setWaEo]=useState(1),   [waRzp,setWaRzp]=useState(3);
  const [nissEO,setNissEO]=useState(true);
  const [rzpBefore,setRzpBefore]=useState(true), [rzpDuring,setRzpDuring]=useState(false);
  const [rzpBy,setRzpBy]=useState('all'), [rzpByLen,setRzpByLen]=useState(3), [rzpByN,setRzpByN]=useState(50);
  // RZP details: cut the switches (NISS from the RZP to the DR) that fail the ARM + pairs rule
  const [armSw,setArmSw]=useState(false), [openRzpD,setOpenRzpD]=useState(false);
  const [armMode,setArmMode]=useState('sub7'), [armPct,setArmPct]=useState(30);
  const [armCls,setArmCls]=useState('4c4e');
  // the custom rule: for each "class|ARM", the fewest pairs at which it switches (it switches
  // at that many pairs or more), or -1 for never.  The search takes it as the keys
  // "class|ARM|pairs" that switch.
  const [armThr,setArmThr]=useState({});
  // the thresholds that follow a rule: the fewest pairs from which every (ARM, pairs) of
  // the table, up to the most pairs, passes it
  const thrOf = pass => { if(!A) return {};
    const by = {};
    for(const [k] of A.SUB7){ const [cls, arm, pr] = k.split('|'); (by[cls + '|' + arm] = by[cls + '|' + arm] || []).push(+pr); }
    const o = {};
    for(const [ka, ps] of Object.entries(by)){ ps.sort((x, y) => y - x);
      let n = -1; for(const p of ps){ if(pass(ka + '|' + p)) n = p; else break; }
      o[ka] = n; }
    return o; };
  // the custom rule's default (nothing set yet): the sub-7 rate rule at 30 %
  const armThr30 = useMemo(() => !A ? {} : thrOf(k => { const [cls, arm, pr] = k.split('|');
    return A.armSwitchOK(cls, { c: +arm[0], e: +arm[1], p: +pr }, 'sub7', 30); }), [A]);
  const armThrE = Object.keys(armThr).length ? armThr : armThr30;
  const armSet = useMemo(() => { const o = [];
    for(const [k, n] of Object.entries(armThrE)) if(n >= 0) for(let p = n; p <= 12; p++) o.push(k + '|' + p);
    return o; }, [armThrE]);
  // a custom-rule chip being dragged: its key, where it started, how far it has moved, the row under it
  const [armDrag,setArmDrag]=useState(null);
  // default trigger set: every group up to and including 'R U2 F2 R'
  const TRG_DEF = () => { const i = TRG.indexOf('R U2 F2 R');
    return TRG.map((_,k)=> i<0 ? true : k<=i); };
  const [trg,setTrg]=useState(TRG_DEF);
  const [openTrg,setOpenTrg]=useState(false), [openNiss,setOpenNiss]=useState(null);
  const [copied,setCopied]=useState(false);
  const [cpKey,setCpKey]=useState(null);   // which solution's Copy was just pressed
  const [subOn,setSubOn]=useState(true);    // HTR subset limits on, or the DR limit alone
  // DR-breaking finishes after a DR (the DR tab): off by default; which kinds
  const BRK_DEF = { h1: true, ax: false, h2: false };
  const [brkOn,setBrkOn]=useState(false), [brkT,setBrkT]=useState(BRK_DEF), [openBrk,setOpenBrk]=useState(false);
  const brkE = brkOn && (brkT.h1 || brkT.ax || brkT.h2) ? brkT : null;
  // DRs read from one RZP (the same first steps): only those up to that RZP's shortest + span
  const [spanOn,setSpanOn]=useState(false), [span,setSpan]=useState(1), [openSpan,setOpenSpan]=useState(false);
  const [openDrD,setOpenDrD]=useState(false);   // the DR stage's details: subset limits, DR-breaking, one RZP
  const spanE = spanOn ? span : null;
  // the same for DR-Xs (one RZP-Xs), pseudo DR and DR-0cXe (one RZP)
  const FSPAN_DEF = { xs: { on: false, n: 1 }, ps: { on: false, n: 1 }, zc: { on: false, n: 1 } };
  const [fspan,setFspan]=useState(FSPAN_DEF);
  const spanOfF = f => f === 'dr' ? spanE : (fspan[f].on ? fspan[f].n : null);
  const spanGet = f => f === 'dr' ? { on: spanOn, n: span } : fspan[f];
  const spanSet = (f, v) => { if(f === 'dr'){ if(v.on !== undefined) setSpanOn(v.on); if(v.n !== undefined) setSpan(v.n); }
                              else setFspan(o => ({ ...o, [f]: { ...o[f], ...v } })); };
  // the same "Details" row as the DR stage of the DR tab (no switch on the row itself)
  const spanOpener = f => (
    <Opener label="Details" onClick={()=>setOpenSpan(f)}
            count={spanGet(f).on ? <span className="cnt-s">{'from one RZP +' + spanGet(f).n}</span> : 'default'}/>);
  // quarter turns allowed in every finish after a DR, by corner subset: 'min' (the lower
  // bound only), 'p2' (bound + 2) or 'any'
  // 0c0 and 4a1 by bad edges, as their lower bound depends on them; with the bound shown
  const QT_SUBS = ['0c0,0e','0c0,2-8e','0c3','0c4','2c3','2c4','2c5',
                   '4a1,4e','4a1,0-2e','4a2','4a3','4a4','4b2','4b3','4b4','4b5'];
  const QT_NAME = { '0c0,2-8e': '0c0,2e\u20138e', '4a1,0-2e': '4a1,0e/2e' };
  const qtMin = n => n === '0c0,0e' ? 0 : n.startsWith('0c0') ? 2 : n === '4a1,4e' ? 1 : n.startsWith('4a1') ? 3 : +n[2];
  const QT_DEF = () => Object.fromEntries(QT_SUBS.map(n => [n, 'min']));
  // the qt limits are shared by every DR family: all four always hold the same table
  // (kept per family so the finishes still read their own; qtFam only says which tab
  // opened the dialog)
  const QT_FAMS = ['dr', 'xs', 'ps', 'zc'];
  const QT_ALL_DEF = () => Object.fromEntries(QT_FAMS.map(f => [f, QT_DEF()]));
  const qtSame = t => Object.fromEntries(QT_FAMS.map(f => [f, { ...QT_DEF(), ...t }]));
  const [qtSubF,setQtSubF]=useState(QT_ALL_DEF);
  const [qtFam,setQtFam]=useState('dr');
  const qtSub = qtSubF[qtFam];
  const setQtSub = v => setQtSubF(o => qtSame(typeof v === 'function' ? v(o[qtFam]) : v));
  // a saved table from before (one per family): the DR tab's one for all
  const setQtSubAll = v => setQtSubF(v && typeof v === 'object' ? qtSame(v.dr || v[QT_FAMS.find(f => v[f])] || {}) : QT_ALL_DEF());
  const QT_OPT = [['min','min qt'],['p2','min qt +2'],['any','no limit']];
  const qtValsOf = f => [...new Set(QT_SUBS.map(n => qtSubF[f][n]))];
  const qtEOf = f => qtValsOf(f).some(v => v !== 'any') ? qtSubF[f] : null;
  const qtCountOf = f => { const v = qtValsOf(f);
    return v.length === 1 ? (QT_OPT.find(o=>o[0]===v[0])||[,''])[1] : 'mixed'; };
  const qtVals = qtValsOf(qtFam);
  const qtAll = qtVals.length === 1 ? qtVals[0] : null;
  const qtE = qtEOf('dr'), qtXs = qtEOf('xs'), qtPs = qtEOf('ps'), qtZc = qtEOf('zc');
  const qtCount = qtCountOf('dr');
  // 0c0 and 4a1's other edge counts stay just under them
  const QT_ROWS = [['0c0,0e'],['0c0,2-8e'],['4a1,4e'],['4a1,0-2e'],['4a2'],['4b2'],['0c3'],['4a3','4b3'],['2c3'],
                   ['0c4'],['4a4','4b4'],['2c4'],['4b5'],['2c5']];
  const [openPref,setOpenPref]=useState(false);
  const [prefPage,setPrefPage]=useState(null);   // null: the Settings home, or one group
  const [prevS,setPrevS]=useState('edh');         // the Recon preview's sample
  // a Recon setting: when it changes nothing on the sample in the preview, the first sample
  // it does change comes up, so every change shows
  const setR = o => {
    const X = "R' U' F ... R' U' F", f0 = { ...pref, scr: X }, f1 = { ...pref, ...o, scr: X };
    const shows = id => { const q = reconSample(id); return reconText(q, f0) !== reconText(q, f1); };
    if(!shows(prevS)){ const hit = RECON_SAMPLES.map(x => x[0]).find(shows); if(hit) setPrevS(hit); }
    setPref(o);
  };
  const [pref,setPrefRaw]=useState(() => {
    try{ const v = JSON.parse(localStorage.getItem('drfp-settings') || 'null');
         if(v && typeof v === 'object'){
           // saved before these settings changed: the RZP line choice moves to two switches,
           // and the finish split / "slice fix" take their new defaults
           if(!v.ver || v.ver < PREF_VER){
             if(v.rzpLine){ v.rzpOwn = v.rzpLine === 'line'; v.rzpComma = v.rzpLine === 'comma'; }
             if(!v.ver || v.ver < 2){ delete v.htrLine; delete v.fixName; }
             // the misoriented slice EO's default name became the full one
             // version 6: the colour and face are off by default (the saved value goes back to it)
             if(!v.ver || v.ver < 6){ delete v.famCF; if(v.comma === false) delete v.comma; }
             if(!v.ver || v.ver < 4){ if(v.misName === 'misoriented sEO') v.misName = 'misoriented Slice EO'; }
             // version 5: one comma setting for every line, the DR label as two choices, no
             // "other" names
             if(!v.ver || v.ver < 5){
               if(v.drLabel){ v.drWord = v.drLabel === 'bare' ? 'sub' : 'both'; v.drAx = v.drLabel === 'axis'; }
               if(v.seoName === 'other') v.seoName = 'Slice EO';
               if(v.misName === 'other') v.misName = 'misoriented Slice EO';
               for(const k of ['drLabel', 'famParen', 'eoAxP', 'rzpComma', 'seoOther', 'misOther']) delete v[k]; }
             // (version 3's own clean-up: later versions keep these choices)
             if(!v.ver || v.ver < 3){ delete v.rzpLine; delete v.label; delete v.famLabel;
                                      delete v.seoName; delete v.eoAx; delete v.eoAxF; }
             v.ver = PREF_VER;
           }
           if(!('rzpComma' in v) && v.rzpOwn === false) v.rzpComma = v.comma !== false;
           if(v.eoAx === true && !('axEO' in v))
             for(const [k] of EO_AX_ROWS) v[k] = v.eoAxA ? 'axis' : 'ax';
           delete v.eoAx; delete v.eoAxA;
           return { ...PREF_DEF, ...v }; } }catch(e){}
    return { ...PREF_DEF };
  });
  // the family names chosen in Settings, for nmT (set on every render, before the children)
  NAMES = { xs: NAME_OPTS.xs.includes(pref.nameXs) ? pref.nameXs : 'DR-Xs',
            ps: NAME_OPTS.ps.includes(pref.namePs) ? pref.namePs : 'pseudo DR',
            ar: NAME_OPTS.ar.includes(pref.nameAr) ? pref.nameAr : 'AR' };
  HELP_CFG = { on: pref.helpOn !== false, lang: pref.helpLang === 'ja' ? 'ja' : 'en' };
  LIM_PLUS = pref.limPlus ? 1 : 0;
  const P1 = LIM_PLUS;
  const setPref = patch => setPrefRaw(o => { const n = { ...o, ...patch };
    try{ localStorage.setItem('drfp-settings', JSON.stringify(n)); }catch(e){} return n; });
  // the EO-free table comes from the engine; declare it before anything reads it
  const EF = A ? A.EOFREE : [];
  const [useRZP,setUseRZP]=useState(true);
  // How the RZP and the DR limits count, each on its own: 'total' = moves of the whole
  // solution so far (as before), 'step' = moves inside that step only, from 0.  Switching
  // converts the current limit, so EO 4 / RZP 5 becomes EO 4 / RZP +1.  The wrong-axis
  // and EO-free RZPs follow the RZP switch.
  const [stepR,setStepR]=useState(true), [stepD,setStepD]=useState(false);
  // pseudo DR route: the EO it passes through, normal EO or EO-0s8d, each with its own
  // move limit and NISS-during-step switch
  // the normal EO is the EDH one (its limit, NISS and F B option); EO-0s8d has its own
  const [psEo0,setPsEo0]=useState(1), [psNiss0,setPsNiss0]=useState(false);
  // DR-0cXe routes: EO -> DR-0cXe (the EO settings are the EDH ones) and Shiftable EO -> DR-0cXe
  const [zcOnR,setZcOnR]=useState(true), [openZc,setOpenZc]=useState(true);
  const [zcEoOn,setZcEoOn]=useState(true), [zcShOn,setZcShOn]=useState(true);
  const [zcSh,setZcSh]=useState(1), [zcShNiss,setZcShNiss]=useState(false);
  // DR-0cXe: two ways in (EO, Shiftable EO), each with its own RZP
  const zcRE = useRzp(RZP_DEF, TRG_DEF), zcRS = useRzp(RZP_DEF, TRG_DEF);
  const [zcOpenE,setZcOpenE]=useState(true), [zcOpenS,setZcOpenS]=useState(true);
  // the DR step after a DR-0cXe: at most n moves, or the shortest + n
  const [zcDrMode,setZcDrMode]=useState('plus'), [zcDrLen,setZcDrLen]=useState(6);
  const [zcDrPlus,setZcDrPlus]=useState(2), [zcDrSep,setZcDrSep]=useState(true);
  const [zcDrTrig,setZcDrTrig]=useState(true);     // prefer DR steps that end in a DR-0cXe trigger
  const zcFx = { mode: zcDrMode, len: zcDrLen, plus: zcDrPlus, sep: zcDrSep, trig: zcDrTrig };
  const [openPs,setOpenPs]=useState(true);
  // pseudo DR: two ways in (EO, EO-0s8d), each with its own switch and RZP
  const psRN = useRzp(RZP_DEF, TRG_DEF), psRZ = useRzp(RZP_DEF, TRG_DEF);
  const [psLaneN,setPsLaneN]=useState(true), [psLaneZ,setPsLaneZ]=useState(true);
  const [psOpenN,setPsOpenN]=useState(true), [psOpenZ,setPsOpenZ]=useState(true);
  // DR-Xs read as Slice EO -> RZP-Xs -> DR-Xs
  const [xsOnR,setXsOnR]=useState(true), [openXs,setOpenXs]=useState(true), [openXsT,setOpenXsT]=useState(false);
  // DR-Xs read as CO first (CO -> insert -> DR-Xs): the second way in, under Slice EO
  const [xsCoOn,setXsCoOn]=useState(true), [xsCoMax,setXsCoMax]=useState(4), [xsCoNiss,setXsCoNiss]=useState(true);
  const [xsOpenS,setXsOpenS]=useState(true), [xsOpenC,setXsOpenC]=useState(true);
  // how far the slice fix may go: 'len' (at most n moves) or 'plus' (the shortest + n,
  // each side its own shortest when xsFixSep)
  const [xsFixMode,setXsFixMode]=useState('plus'), [xsFixLen,setXsFixLen]=useState(7);
  const [xsFixPlus,setXsFixPlus]=useState(2), [xsFixSep,setXsFixSep]=useState(true);
  const xsFx = { mode: xsFixMode, len: xsFixLen, plus: xsFixPlus, sep: xsFixSep };
  const [xsSeo,setXsSeo]=useState(1), [xsRzpStep,setXsRzpStep]=useState(true);
  // the RZP-Xs and wrong-axis RZP stages can be switched off (Slice EO -> DR-Xs,
  // wrong-axis EO -> DR), as the EO branch's RZP
  const [xsRzpOn,setXsRzpOn]=useState(true), [waRzpOn,setWaRzpOn]=useState(true);
  const [xsRzp,setXsRzp]=useState(2), [xsRzpS,setXsRzpS]=useState(1);
  const [xsTrg,setXsTrg]=useState(null), [xsFeTrg,setXsFeTrg]=useState(null);
  // NISS in the slice EO and inside the RZP-Xs step; the DR-Xs limits counted on the whole
  // solution or after the RZP-Xs (per family)
  const [xsSeoNiss,setXsSeoNiss]=useState(true), [xsRzpNiss,setXsRzpNiss]=useState(false);
  // Slice EO details: their own move limits for a NISS slice EO and a misoriented one
  const [xsSnOn,setXsSnOn]=useState(false), [xsSn,setXsSn]=useState(1);
  const [xsSmOn,setXsSmOn]=useState(false), [xsSm,setXsSm]=useState(1);
  const [openSeo,setOpenSeo]=useState(false);
  // DR-Xs counts the whole solution only (the per-step choice was taken out)
  const xsDrStep = false, setXsDrStep = () => {};
  const [xsDrS,setXsDrS]=useState({ fe1s:6, fe2s:3, fe3s:3 });
  const [rzpS,setRzpS]=useState(1), [drS,setDrS]=useState(6);
  const [waRzpS,setWaRzpS]=useState(1), [efRzpS,setEfRzpS]=useState(1);
  // wrong-axis and EO-free count their RZP on their own switches
  const [stepW,setStepW]=useState(true), [stepF,setStepF]=useState(true);
  const [waTrg,setWaTrg]=useState([true, true, true]);
  const WAG = A ? A.WA_GROUPS : [];
  const [openWaT,setOpenWaT]=useState(false);
  const [eoFree,setEoFree]=useState(true);
  const [edh,setEdh]=useState(true), [wrongAxis,setWrongAxis]=useState(true);
  // EO -> AR -> DR: its AR step (per step +0..3, whole 0..7) and NISS (before / during step)
  const [arOn,setArOn]=useState(true), [openAr,setOpenAr]=useState(false);
  const [arStep,setArStep]=useState(true), [arS,setArS]=useState(2), [arMax,setArMax]=useState(6);
  const [arBefore,setArBefore]=useState(true), [arDuring,setArDuring]=useState(false);
  const [openC,setOpenC]=useState(false), [openEF,setOpenEF]=useState(false), [openDRr,setOpenDRr]=useState(true);
  // per-HTR-subset move limits; keys are a subset name or a name with an edge count
  const [subLim,setSubLim]=useState(()=>A ? {...A.SUB_DEF} : {});
  const SUBS = A ? A.SUBSETS : [], SUB_E = A ? A.SUB_EDGES : [];
  // rows of the subset tables: by lower-bound qt, within one qt 0c, 4a, 4b, 2c; 4a3/4b3 and
  // 4a4/4b4 swap under NISS, so they share a row (a value set there goes to both)
  const SUB_ROWS = [['0c0'],['4a1'],['4a2'],['4b2'],['0c3'],['4a3','4b3'],['2c3'],
                    ['0c4'],['4a4','4b4'],['2c4'],['4b5'],['2c5']].filter(ks => ks.every(k => SUBS.includes(k)));
  const SUB_ORD = ['0c0','4a1','4a2','4b2','0c3','4a3','4b3','2c3','0c4','4a4','4b4','2c4','4b5','2c5'];
  const [dview,setDview]=useState(null);             // DR details: null, 'sub' or 'qt'
  const subCount = !subOn ? 'off' : SUBS.length ? (() => { const vs = SUBS.map(n=>A.subCeil(subLim,n));
                                                  return Math.min(...vs)+'–'+Math.max(...vs); })() : '—';
  const [openSub,setOpenSub]=useState(false);
  const [efEom,setEfEomRaw]=useState(1), [efRzp,setEfRzpRaw]=useState(2);
  // the EO-free triggers run by expected length; on by default down to the R F row
  const EF_DEF = () => { const i = EF.findIndex(r => r.t.includes('R F'));
    return EF.map((_, k) => i < 0 ? true : k <= i); };
  const [efTrg,setEfTrg]=useState(EF_DEF);
  const setEfEom = v => { setEfEomRaw(v); if(!stepF && efRzp < v) setEfRzpRaw(v); };
  const setEfRzp = v => { setEfRzpRaw(v); if(efEom > v) setEfEomRaw(v); };
  const [pct,setPct]=useState(0);
  const [openA,setOpenA]=useState(true), [openB,setOpenB]=useState(false);
  const [openEO,setOpenEO]=useState(false);   // false, or whose EO details: 'dr', 'ps', 'zc'
  // pseudo DR's and DR-0cXe's normal EO have their own settings (EDH's are the DR tab's)
  const [pairEO,setPairEO]=useState(true), [pairEOMax,setPairEOMax]=useState(5);
  // the EO (max moves, NISS EO, FB-type EO) is one setting for every DR family: pseudo DR and
  // DR-0cXe use the DR tab's, and changing it on any tab changes it on all of them
  const eoS = { max: eoMax, setMax: v => setEO(v), niss: nissEO, setNiss: setNissEO,
                pair: pairEO, setPair: setPairEO, pairMax: pairEOMax, setPairMax: setPairEOMax };
  // pseudo DR and DR-0cXe use the DR tab's EO ("Same as DR", the default) or their own
  const useOwnEo = () => {
    const [same, setSameRaw] = useState(true);
    const [o, setO] = useState({ max: 4, niss: true, pair: true, pairMax: 5 });
    return { same, o, setO, setSame: v => { if(!v) setO({ max: eoMax, niss: nissEO, pair: pairEO, pairMax: pairEOMax }); setSameRaw(v); } };
  };
  const psEoX = useOwnEo(), zcEoX = useOwnEo(), arEoX = useOwnEo();     // (AR: "Same as EDH")
  const eoOf = X => X.same ? eoS : { max: X.o.max, setMax: v => X.setO(o => ({ ...o, max: v })),
    niss: X.o.niss, setNiss: v => X.setO(o => ({ ...o, niss: v })), pair: X.o.pair, setPair: v => X.setO(o => ({ ...o, pair: v })),
    pairMax: X.o.pairMax, setPairMax: v => X.setO(o => ({ ...o, pairMax: v })) };
  const psE = eoOf(psEoX), zcE = eoOf(zcEoX), arE = eoOf(arEoX);

  // the other families
  const [on,setOn]=useState({fe1s:true, fe2s:true, fe3s:false, pseudo:true,
                             '0c2e':true, '0c4e':true, '0c8e':false});
  // no switch of its own: pseudo DR is searched while one of its ways in is on, and the
  // DR-0cXe routes are read while one of theirs is (with both off, its plain states show)
  useEffect(() => { const v = psLaneN || psLaneZ; setOn(o => o.pseudo === v ? o : { ...o, pseudo: v }); }, [psLaneN, psLaneZ]);
  useEffect(() => { setZcOnR(zcEoOn || zcShOn); }, [zcEoOn, zcShOn]);
  const [lim,setLim]=useState({fe1s:8, fe2s:6, fe3s:5, pseudo:10,
                               '0c2e':6, '0c4e':6, '0c8e':5});
  // the "+1 on every step" setting turned off: bring every step limit back under its top,
  // also on the tabs that are not shown (their sliders are not there to do it)
  useEffect(() => { if(P1) return;
    const c = (set, m) => set(v => Math.min(v, m));
    c(setEoMax, 5); c(setRzpS, 2); c(setRzpMax, 7); c(setDrMax, 13);
    c(setWaEo, 2); c(setWaRzpS, 2); c(setWaRzp, 4); c(setEfEomRaw, 2); c(setEfRzpS, 2); c(setEfRzpRaw, 4);
    c(setXsSeo, 2); c(setXsRzpS, 2); c(setXsRzp, 4); c(setXsCoMax, 5); c(setXsFixLen, 7); c(setXsFixPlus, 2);
    c(setArS, 3); c(setArMax, 7); c(setZcSh, 2); c(setZcDrLen, 8); c(setZcDrPlus, 2); c(setPsEo0, 2); c(setPairEOMax, 5);
    for(const X of [psEoX, zcEoX]) X.setO(o => ({ ...o, max: Math.min(o.max, 5), pairMax: Math.min(o.pairMax, 5) }));
    for(const [r, w] of [[zcRE, 7], [zcRS, 4], [psRN, 7], [psRZ, 4]]){ c(r.setS, 2); c(r.setMax, w); }
    setLim(o => Object.fromEntries(Object.entries(o).map(([g, v]) => [g, CAP[g] != null ? Math.min(v, CAP[g]) : v])));
  }, [P1]);

  const [res,setRes]=useState(null), [raw,setRaw]=useState(null);
  // the scramble the stored results belong to, so a new one can clear them
  const [resScr,setResScr]=useState('');
  // the same scramble, spaces aside: the results still belong to the box
  const normScr = t => (t || '').trim().replace(/\s+/g, ' ');
  const sameScr = !!resScr && normScr(resScr) === normScr(scr);
  const prefR = { ...pref, scr: resScr };   // the recon settings, with the scramble of the results
  const [openOpt,setOpenOpt]=useState({}), [openPlus,setOpenPlus]=useState({});
  const [sort,setSort]=useState('len'), [side,setSide]=useState('all'), [axf,setAxf]=useState('all');
  const [colf,setColf]=useState('all'), [facef,setFacef]=useState('all');   // DR-Xs / pseudo DR: colour and face
  useEffect(() => { try{
    const bg = pref.theme === 'light' ? '#f4f5f7' : '#15171c';
    document.documentElement.style.background = bg; document.body.style.background = bg;
  }catch(e){} }, [pref.theme]);
  const [lenfOf,setLenfOf]=useState({});
  const [subfOf,setSubfOf]=useState({});        // All results: one HTR subset only, per family
  const [edgefOf,setEdgefOf]=useState({});      // ... and, within it, one bad-edge count        // All results: one move count only, per family
  const [show,setShow]=useState({});

  const subLimE = subOn ? subLim : null;
  const resetAll = () => {
    setBrkOn(false); setBrkT(BRK_DEF); setSpanOn(false); setSpan(1); setFspan(FSPAN_DEF);
    setXsSeoNiss(true); setXsRzpNiss(false); setXsRzpOn(true); setWaRzpOn(true); setXsDrStep(false); setXsDrS({ fe1s:6, fe2s:3, fe3s:3 });
    setXsOnR(true); setXsSeo(1); setXsRzpStep(true); setXsRzp(2); setXsRzpS(1); setXsTrg(null); setXsFeTrg(null);
    setXsFixMode('plus'); setXsFixLen(7); setXsFixPlus(2); setXsFixSep(true);
    setSubOn(true); if(A) setSubLim({...A.SUB_DEF}); setQtSubF(QT_ALL_DEF());
    setEoMax(4); setRzpMax(5); setDrMax(11); setWaEo(1); setWaRzp(3);
    setStepR(true); setStepD(false); setRzpS(1); setDrS(6); setWaRzpS(1); setEfRzpS(1);
    setStepW(true); setStepF(true); setWaTrg([true, true, true]);
    setArOn(true); setArStep(true); setArS(2); setArMax(6); setArBefore(true); setArDuring(false);
    setPsEo0(1); setPsNiss0(false);
    setZcOnR(true); setZcEoOn(true); setZcShOn(true); setZcSh(1); setZcShNiss(false);
    zcRE.reset(); zcRS.reset(); setZcOpenE(true); setZcOpenS(true);
    setZcDrMode('plus'); setZcDrLen(6); setZcDrPlus(2); setZcDrSep(true);
    psRN.reset(); psRZ.reset(); setPsLaneN(true); setPsLaneZ(true); setPsOpenN(true); setPsOpenZ(true);
    psEoX.setSame(true); zcEoX.setSame(true); arEoX.setSame(true);
    setNissEO(true); setRzpBefore(true); setRzpDuring(false); setRzpBy('all'); setRzpByLen(3); setRzpByN(50);
    setPairEO(true); setPairEOMax(5); setTrg(TRG_DEF()); setUseRZP(true); setEoFree(true); setEdh(true); setWrongAxis(true); setEfEomRaw(1); setEfRzpRaw(2); setEfTrg(EF_DEF());
    setOn({fe1s:true, fe2s:true, fe3s:false, pseudo:true,
           '0c2e':true, '0c4e':true, '0c8e':false});
    setLim({fe1s:8, fe2s:6, fe3s:5, pseudo:10, '0c2e':6, '0c4e':6, '0c8e':5});
  };
  // ---- the search settings (the left panel), kept in the browser and in named presets ----
  const SV = {
    eoMax:[eoMax,setEoMax], rzpMax:[rzpMax,setRzpMax], drMax:[drMax,setDrMax], waEo:[waEo,setWaEo], waRzp:[waRzp,setWaRzp],
    nissEO:[nissEO,setNissEO], rzpBefore:[rzpBefore,setRzpBefore], rzpDuring:[rzpDuring,setRzpDuring], trg:[trg,setTrg],
    rzpBy:[rzpBy,setRzpBy], rzpByLen:[rzpByLen,setRzpByLen], rzpByN:[rzpByN,setRzpByN],
    armSw:[armSw,setArmSw], armMode:[armMode,setArmMode], armPct:[armPct,setArmPct], armThr:[armThr,setArmThr],
    subOn:[subOn,setSubOn], brkOn:[brkOn,setBrkOn], brkT:[brkT,setBrkT], spanOn:[spanOn,setSpanOn], span:[span,setSpan],
    fspan:[fspan,setFspan], qtSubF:[qtSubF,setQtSubAll], useRZP:[useRZP,setUseRZP], stepR:[stepR,setStepR],
    psEo0:[psEo0,setPsEo0], psNiss0:[psNiss0,setPsNiss0], zcOnR:[zcOnR,setZcOnR], zcEoOn:[zcEoOn,setZcEoOn],
    zcShOn:[zcShOn,setZcShOn], zcSh:[zcSh,setZcSh], zcShNiss:[zcShNiss,setZcShNiss], zcDrMode:[zcDrMode,setZcDrMode],
    zcDrLen:[zcDrLen,setZcDrLen], zcDrPlus:[zcDrPlus,setZcDrPlus], zcDrSep:[zcDrSep,setZcDrSep], zcDrTrig:[zcDrTrig,setZcDrTrig],
    psLaneN:[psLaneN,setPsLaneN], psLaneZ:[psLaneZ,setPsLaneZ], xsOnR:[xsOnR,setXsOnR], xsCoOn:[xsCoOn,setXsCoOn],
    xsCoMax:[xsCoMax,setXsCoMax], xsCoNiss:[xsCoNiss,setXsCoNiss], xsFixMode:[xsFixMode,setXsFixMode],
    xsFixLen:[xsFixLen,setXsFixLen], xsFixPlus:[xsFixPlus,setXsFixPlus], xsFixSep:[xsFixSep,setXsFixSep], xsSeo:[xsSeo,setXsSeo],
    xsRzpStep:[xsRzpStep,setXsRzpStep], xsRzp:[xsRzp,setXsRzp], xsRzpS:[xsRzpS,setXsRzpS], xsTrg:[xsTrg,setXsTrg],
    xsFeTrg:[xsFeTrg,setXsFeTrg], xsSeoNiss:[xsSeoNiss,setXsSeoNiss], xsRzpNiss:[xsRzpNiss,setXsRzpNiss], xsSnOn:[xsSnOn,setXsSnOn], xsSn:[xsSn,setXsSn],
    xsSmOn:[xsSmOn,setXsSmOn], xsSm:[xsSm,setXsSm],
    xsRzpOn:[xsRzpOn,setXsRzpOn], waRzpOn:[waRzpOn,setWaRzpOn],
    xsDrStep:[xsDrStep,setXsDrStep], xsDrS:[xsDrS,setXsDrS], rzpS:[rzpS,setRzpS], waRzpS:[waRzpS,setWaRzpS],
    efRzpS:[efRzpS,setEfRzpS], stepW:[stepW,setStepW], stepF:[stepF,setStepF], waTrg:[waTrg,setWaTrg],
    eoFree:[eoFree,setEoFree], edh:[edh,setEdh], arOn:[arOn,setArOn], arStep:[arStep,setArStep], arS:[arS,setArS],
    arMax:[arMax,setArMax], arBefore:[arBefore,setArBefore], arDuring:[arDuring,setArDuring], wrongAxis:[wrongAxis,setWrongAxis], subLim:[subLim,setSubLim],
    efEom:[efEom,setEfEomRaw], efRzp:[efRzp,setEfRzpRaw], efTrg:[efTrg,setEfTrg], pairEO:[pairEO,setPairEO],
    pairEOMax:[pairEOMax,setPairEOMax], on:[on,setOn], lim:[lim,setLim],
    psEoSame:[psEoX.same,psEoX.setSame], psEoOwn:[psEoX.o,psEoX.setO], zcEoSame:[zcEoX.same,zcEoX.setSame], zcEoOwn:[zcEoX.o,zcEoX.setO],
    arEoSame:[arEoX.same,arEoX.setSame], arEoOwn:[arEoX.o,arEoX.setO] };
  const SH = { zcRE, zcRS, psRN, psRZ };
  const snapNow = () => { const o = {};
    for(const [k, [v]] of Object.entries(SV)) o[k] = v;
    for(const [k, h] of Object.entries(SH)) o['h_' + k] = h.snap();
    return o; };
  const loadSnap = v => { if(!v || typeof v !== 'object') return;
    // a custom rule kept before the thresholds (a list of keys): read as thresholds
    if(Array.isArray(v.armSet) && !v.armThr && v.armSet.length){ const S = new Set(v.armSet); v = { ...v, armThr: thrOf(k => S.has(k)) }; }
    for(const [k, [, set]] of Object.entries(SV)) if(k in v && v[k] !== undefined) set(v[k]);
    for(const [k, h] of Object.entries(SH)) if(v['h_' + k]) h.load(v['h_' + k]); };
  const snapJ = JSON.stringify(snapNow());
  const loadedRef = useRef(false);
  useEffect(() => {                                     // once: the settings of the last visit
    try{ loadSnap(JSON.parse(localStorage.getItem('drfp-search') || 'null')); }catch(e){}
    loadedRef.current = true; }, []);
  useEffect(() => { if(!loadedRef.current) return;
    try{ localStorage.setItem('drfp-search', snapJ); }catch(e){} }, [snapJ]);
  const [presets,setPresets]=useState(() => { try{ return JSON.parse(localStorage.getItem('drfp-presets') || '{}') || {}; }catch(e){ return {}; } });
  const savePresets = p => { setPresets(p); try{ localStorage.setItem('drfp-presets', JSON.stringify(p)); }catch(e){} };
  const [openPre,setOpenPre]=useState(false), [preName,setPreName]=useState('');
  const cl = (v, m) => Math.max(0, Math.min(m, v));
  // where the RZP ends at the latest, counted on the whole solution
  const rzpEnd = useRZP ? (stepR ? eoMax + rzpS : rzpMax) : eoMax;
  const toStepR = on => {
    if(on === stepR) return;
    if(on) setRzpS(cl(rzpMax - eoMax, 2 + P1)); else setRzpMax(Math.min(7 + P1, eoMax + rzpS));
    setStepR(on);
  };
  const toStepW = on => { if(on === stepW) return;
    if(on) setWaRzpS(cl(waRzp - waEo, 2 + P1)); else setWaRzp(Math.min(4 + P1, waEo + waRzpS));
    setStepW(on); };
  const toStepAr = on => { if(on === arStep) return;
    if(on) setArS(cl(arMax - arE.max, 3 + P1)); else setArMax(Math.min(7 + P1, arE.max + arS));
    setArStep(on); };
  const toStepF = on => { if(on === stepF) return;
    if(on) setEfRzpS(cl(efRzp - efEom, 2 + P1)); else setEfRzpRaw(Math.min(4 + P1, efEom + efRzpS));
    setStepF(on); };
  const toStepD = on => {
    if(on === stepD) return;
    if(on) setDrS(cl(drMax - rzpEnd, 10));
    else setDrMax(Math.min(14, rzpEnd + drS));
    setStepD(on);
  };
  const setEO  = v => { setEoMax(v);
                        if(!stepR && rzpMax < v) setRzpMax(v);
                        if(!stepD && drMax < v) setDrMax(v); };
  const setRZP = v => { setRzpMax(v); if(eoMax > v) setEoMax(v); if(!stepD && drMax < v) setDrMax(v); };
  const setDR  = v => { setDrMax(v);
                        if(!stepR && rzpMax > v){ setRzpMax(v); if(eoMax > v) setEoMax(v); }
                        else if(eoMax > v) setEoMax(v); };
  const setWaEOv  = v => { setWaEo(v);  if(!stepW && waRzp < v) setWaRzp(v); };
  const setWaRZPv = v => { setWaRzp(v); if(waEo > v) setWaEo(v); };

  // The deepest DR the enabled routes can use.  With the DR counted per step it is where
  // the RZP can end at the latest plus the DR step, over the routes that are on (capped
  // at 14, the deepest exhaustive search offered).
  const drDepth = !stepD ? drMax : Math.min(14, Math.max(
    edh ? rzpEnd + drS : 0,
    wrongAxis ? (!waRzpOn ? waEo : stepW ? waEo + waRzpS : waRzp) + drS : 0,
    eoFree ? (stepF ? efEom + efRzpS : efRzp) + drS : 0, 1));
  const xsTrgE = xsTrg || TRG_DEF(), xsFeE = xsFeTrg || (A ? A.XS_FE_TRIGGERS.map(() => true) : []);
  const xsDrPer = xsDrStep && xsOnR;
  const xsSet = { on: xsOnR, rzpOn: xsRzpOn, seo: xsSeo, rzpStep: xsRzpStep, rzp: xsRzp, rzpS: xsRzpS, trg: xsTrgE, feTrg: xsFeE,
                  seoNiss: xsSeoNiss, rzpNiss: xsRzpNiss,
                  seoNissLim: xsSeoNiss && xsSnOn ? xsSn : null, seoMisLim: xsSmOn ? xsSm : null, drStep: xsDrPer, drS: xsDrPer ? xsDrS : null,
                  co: { on: xsCoOn, max: xsCoMax, niss: xsCoNiss } };
  const xsAnyR = xsOnR || xsCoOn;
  const coOf = x => coRead(x.nm, x.im, xsSet.co);
  // the latest the RZP-Xs can end, and the DR-Xs limits as searched (per step: that plus
  // the step, up to the family's cap)
  const xsRzEnd = !xsRzpOn ? xsSeo : xsRzpStep ? xsSeo + xsRzpS : xsRzp;
  const limE = xsDrPer ? { ...lim, ...Object.fromEntries(['fe1s','fe2s','fe3s']
                   .map(g => [g, Math.min(CAP[g], xsRzEnd + xsDrS[g])])) } : lim;
  const toXsDrStep = v => { if(v === xsDrStep) return;
    if(v) setXsDrS(Object.fromEntries(['fe1s','fe2s','fe3s'].map(g => [g, Math.max(0, Math.min(9, lim[g] - xsRzEnd))])));
    else setLim(o => ({ ...o, ...Object.fromEntries(['fe1s','fe2s','fe3s'].map(g => [g, Math.min(CAP[g], xsRzEnd + xsDrS[g])])) }));
    setXsDrStep(v); };
  const xsKey = JSON.stringify(xsSet);
  // per-step and whole-solution RZP-Xs limits follow each other like the DR tab's
  const toXsStep = on => { if(on === xsRzpStep) return;
    if(on) setXsRzpS(Math.max(0, Math.min(2 + P1, xsRzp - xsSeo))); else setXsRzp(Math.min(4 + P1, xsSeo + xsRzpS));
    setXsRzpStep(on); };
  const zcSet = { eoN: zcE.max, nissN: zcE.niss, pair: zcE.pair ? Math.min(5, zcE.pairMax) : 0,
                  eoOn: zcEoOn, shOn: zcShOn, shN: zcSh, shNiss: zcShNiss,
                  ...zcRE.plain(),
                  lanes: { eo: zcRE.plain(), sh: zcRS.plain() }, span: spanOfF('zc') };
  const zcKey = JSON.stringify(zcSet);
  const psSet = { eoN: psE.max, eo0: psEo0, nissN: psE.niss, niss0: psNiss0, pairEO: psE.pair, pairEOMax: psE.pairMax,
                  ...psRN.plain(), trg: psRN.plain().trg, qt: qtPs,
                  lanes: { n: { on: psLaneN, ...psRN.plain() }, z: { on: psLaneZ, ...psRZ.plain() } }, span: spanOfF('ps') };
  // Search runs everything that is switched on, whichever settings tab is open: the DR
  // routes (one DR search covers EDH, wrong-axis and EO-free), DR-Xs, pseudo DR and
  // DR-0cXe.  Each result is shown as soon as it is in.
  // What the DR search covered: the depth, the HTR subset limits, NISS, and the stages
  // the deeper pass (subset limits past the depth) starts from.  A later setting that
  // needs more than this asks for a new search.
  const drNiss = nissEO || rzpBefore || rzpDuring;
  // the number of EOs (or the first steps of a way in) the scramble in the box has within
  // the given limits, shown next to 'before step by EO count' (memoised in the engine)
  const cntOf = o => { if(!A || !A.eoCount || !scr.trim()) return null;
    try{ return A.eoCount(scr, o); }catch(e){ return null; } };
  // (the EO-free EOM is a start too, so EO-free solutions past the depth are found)
  const drLims = { eo: eoMax, waEo: wrongAxis ? waEo : -1, efEom: eoFree ? efEom : -1,
                   efRz: eoFree ? (stepF ? efEom + efRzpS : efRzp) : -1,
                   rzpOn: edh && useRZP, rzp: rzpMax, rzpS: stepR ? rzpS : null,
                   waRzp: wrongAxis && waRzpOn ? waRzp : null, waRzpS: stepW && waRzpOn ? waRzpS : null };
  const drCover = { d: drDepth, sub: subLimE, niss: drNiss, lims: drLims };
  const drStale = (() => {
    const c = raw && raw.cover; if(!c) return false;
    const ceil = L => L ? Math.max(...Object.values(L)) : 0;
    if(drDepth > c.d || (drNiss && !c.niss)) return true;
    // the deeper pass ran up to the old subset limits
    const deepNow = subLimE ? Math.max(drDepth, ceil(subLimE)) : drDepth;
    if(subLimE) for(const [n, v] of Object.entries(subLimE)) if(v > c.d && v > ((c.sub || {})[n] ?? c.d)) return true;
    if(deepNow > c.d && (drLims.eo > c.lims.eo || drLims.waEo > c.lims.waEo)) return true;
    return false;
  })();
  // a family searched less deep than its limit now asks for
  const deeper = g => !!res && on[g] && res['__d_' + g] != null && limE[g] > res['__d_' + g];
  const stopRef = useRef(false);
  // the time left, from the time so far and the share done (the bar's weights are rough,
  // so this is an estimate); shown once there is enough to go on
  const t0Ref = useRef(0), etaRef = useRef(null);
  const etaText = () => {
    const E = etaRef.current, el = (Date.now() - t0Ref.current) / 1000;
    if(!E || !t0Ref.current || el < 1.5) return '';
    // the job running now: its expected time less what it has used (or, once it is
    // past that, what its share done says), then the jobs still to come
    const j = E.jobs[E.i], est = E.estOf(j), used = (Date.now() - E.t) / 1000;
    // a job running past its usual time: go by its share done, and if it reports none,
    // say so rather than guess
    let cur = est - used;
    if(E.f > 0.05) cur = Math.max(cur, used * (1 - E.f) / E.f);
    if(cur <= 0) return '';
    // the time left is no longer shown (asked to remove it); the estimate is kept for later
    return '';
  };
  // a random-state scramble in the WCA FMC form, put in the scramble box
  const [rndBusy,setRndBusy]=useState(false);
  // Past scrambles: every scramble searched, newest first (the same scramble moves back to the top).
  const HIST_KEY = 'drfp-scrhist', HIST_MAX = 300;
  const [hist,setHist]=useState(() => { try{ const v = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    return Array.isArray(v) ? v.filter(x => x && typeof x.s === 'string') : []; }catch(e){ return []; } });
  const [openHist,setOpenHist]=useState(false);
  const histSet = f => setHist(h => { const n = f(h); try{ localStorage.setItem(HIST_KEY, JSON.stringify(n)); }catch(e){} return n; });
  const histAdd = t => { const k = t.trim().replace(/\s+/g, ' '); if(!k) return;
    histSet(h => [{ s: k, t: Date.now() }, ...h.filter(x => x.s !== k)].slice(0, HIST_MAX)); };
  const histTime = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'), now = new Date();
    return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '-' : '') +
      z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
  const randomScr = () => {
    if(__scrQ.length){ setScr(__scrQ.shift()); scrQSave(); scrFill(); return; }
    setRndBusy(true);
    const wait = () => (scrFill() || Promise.resolve()).then(() => {
      if(__scrQ.length){ setScr(__scrQ.shift()); scrQSave(); scrFill(); } });
    wait().catch(() => scrMake().then(t => t && setScr(t))).catch(() => {}).finally(() => setRndBusy(false));
  };
  const stop = () => { stopRef.current = true; stopEngine(); };
  // Each search has a number; results reach the page only from the latest one, so a search
  // still running when the scramble changes cannot put its results back (see below)
  const genRef = useRef(0);
  // only: { dr, xs, ps, zc } - search again just those parts, for the scramble of the
  // results now shown, keeping the rest (the settings changed after the search)
  // only: the parts to search again (after the dialog); only.fin: finish again only, with
  // no search (a reading or finishing setting changed - done on its own, see below)
  const go = async (only = null) => {
    const fin = only && only.fin;
    setErr(''); if(!fin){ setOpenOpt({}); setOpenPlus({}); setShow({}); }
    if(!A){ setErr('engine not loaded'); return; }
    const part = !!only;
    const scr0 = part ? resScr : scr;
    if(!scr0.trim()){ setErr('Enter a scramble.'); return; }
    if(!part) histAdd(scr0);
    const useNiss = drNiss;
    const gen = ++genRef.current, live = () => genRef.current === gen;
    if(part){ if(only.dr) setRaw(null); }
    else { setRes(null); setRaw(null); setResScr(scr); }
    const out = part ? { ...(res || {}) } : {};
    // Work already done is carried over to the rows a new search finds again (the same moves
    // on the same axis): the readings and finishes of the DR rows (kept per qt setting), and
    // the DR-Xs / DR-0cXe finishes while their finishing settings are unchanged.
    const rk = x => x.axis + '|' + x.nm.join(' ') + '|' + x.im.join(' ');
    const carry = (oldL, newL, keys) => {
      if(!oldL) return;
      const m = new Map(); for(const x of oldL) m.set(rk(x), x);
      for(const x of newL){ const o = m.get(rk(x)); if(!o) continue;
        for(const k of keys) if(o[k] !== undefined) x[k] = o[k]; }
    };
    const xsKeep = part && res && res.__xsQt === JSON.stringify([qtXs, xsFx]);
    // What each DR-Xs row knows of its finish goes along when it still holds: the finish of
    // these very finishing settings (kept per setting on the row, __ffBy, so going back to
    // a setting costs nothing), the last one's when the setting is the same, or one from
    // wider settings (a narrower slice fix or qt limit now), which the worker checks.  Only
    // a finish from other, not wider, settings is dropped.
    const xsFK = JSON.stringify([qtXs, xsFx]);
    const xsNar = new Map();
    const xsWider = k => { if(!xsNar.has(k)){ let v = false;
        try{ const [q, f] = JSON.parse(k); v = fxNarrower(f, xsFx) && qtNarrower(q, qtXs); }catch(e){}
        xsNar.set(k, v); } return xsNar.get(k); };
    const xsRow = ({ __ffBy, __fp, ...x }) => {
      const c = __ffBy && __ffBy[xsFK];
      if(c) return { ...x, __ff: c.ff, __ffCap: c.cap, __ffK: xsFK };
      if(x.__ff === undefined && x.__ffCap === undefined) return x;
      const k = x.__ffK !== undefined ? x.__ffK : res && res.__xsQt;    // (rows from before the tag)
      if(k === xsFK || (k && xsWider(k))) return { ...x, __ffK: k };
      const { __ff, __ffCap, __ffK, ...y } = x; return y;
    };
    const zcKeep = part && res && res.__zcK === JSON.stringify([zcSet, zcFx, qtZc]);
    // a DR-0cXe row's finishes are kept per setting too (__zfBy): going back to a setting
    // takes them as they were
    const zcFK = JSON.stringify([zcSet, zcFx, qtZc]);
    const zcRow = ({ __zfBy, ...x }) => {
      if(__zfBy && __zfBy[zcFK] !== undefined) return { ...x, __zf: __zfBy[zcFK] };
      if(zcKeep) return x;
      const { __zf, __zp, ...y } = x; return y;
    };
    const oldRaw = part ? raw : null;
    // like DR: a family is searched only when one of its ways in (its EO-like steps) is on
    const XS = fin ? (fin.xs ? ['fe1s','fe2s','fe3s'].filter(g => out[g]) : [])
      : ['fe1s','fe2s','fe3s'].filter(g => on[g] && (xsOnR || xsCoOn) && (!part || out[g] || only.xs));
    const ZC = fin ? (fin.zc ? ['0c2e','0c4e','0c8e'].filter(g => out[g]) : [])
      : ['0c2e','0c4e','0c8e'].filter(g => on[g] && zcOnR && (!part || out[g] || only.zc));
    const doDR = !fin && (edh || wrongAxis || eoFree) && (!part || only.dr);
    // the jobs in order, each with a rough weight (its share of the time) for the bar
    const jobs = [];
    if(fin){
      if(XS.length) jobs.push({ k:'feFin', w:4 });
      if(fin.ps && out.pseudo){
        // a setting met before (since this pseudo DR search) takes its route as it was
        const hit = out.pseudo.routeBy && out.pseudo.routeBy[JSON.stringify(psSet)];
        if(hit){ out.pseudo = { ...out.pseudo, route: hit }; if(live()) setRes({ ...out }); }
        else jobs.push({ k:'psRoute', w:1 });
      }
      if(ZC.length) jobs.push({ k:'zcFin', w:2 });
      if(!jobs.length) return;
    } else {
    if(doDR) for(const ax of [0, 1, 2]) jobs.push({ k:'DR', ax, w:3 });
    for(const g of XS) if(!part || deeper(g) || !out[g]) jobs.push({ k:'fam', g, w:.5 });
    if(XS.length && (!part || only.xs)) jobs.push({ k:'feFin', w:4 });
    if(on.pseudo && (!part || only.ps)) jobs.push({ k:'fam', g:'pseudo', w:3 });
    for(const g of ZC) if(!part || deeper(g) || !out[g]) jobs.push({ k:'fam', g, w:.5 });
    if(ZC.length && zcOnR && (!part || only.zc)) jobs.push({ k:'zcFin', w:2 });
    }
    if(!jobs.length){ setErr('Nothing is switched on.'); return; }
    const W = jobs.reduce((t, j) => t + j.w, 0);
    t0Ref.current = Date.now();
    let doneW = 0;
    const fail = e => { if(String(e && e.message) !== STOPPED) setErr(String(e.message||e));
                        setBusy(''); setPct(0); };
    const parts = [];
    stopRef.current = false;
    // the time left: each job's time from the last searches (kept in the browser), or
    // from the bar's rough weights before there is one
    const jk = j => j.k + (j.g || '') + (j.ax != null ? j.ax : '');
    let jobT = {}; try{ jobT = JSON.parse(localStorage.getItem('drfp-jobt') || '{}') || {}; }catch(e){}
    const estOf = j => jobT[jk(j)] != null ? jobT[jk(j)] : j.w * 2;
    etaRef.current = { jobs, i: 0, f: 0, t: Date.now(), estOf };
    // DR comes first: its three axes run before anything else starts, so the DR results are
    // out as soon as they can be (the other lanes would otherwise share the device with it).
    // After that the jobs run lane by lane (see laneOf): the lanes side by side, each one's
    // jobs in order (a family's finishing after its search); the bar adds up every job's share
    const kindOf = j => j.k === 'DR' ? 'dr' : (j.k === 'feFin' || XS.includes(j.g)) ? 'xs'
                      : (j.k === 'zcFin' || ZC.includes(j.g)) ? 'zc' : 'ps';
    const fr = jobs.map(() => 0);
    const bar = () => setPct(Math.min(100, jobs.reduce((t, j, i) => t + j.w * fr[i], 0) * 100 / W));
    const laneJobs = new Map(), drList = [];
    jobs.forEach((j, ji) => { if(j.k === 'DR'){ drList.push([ji, j]); return; }
      const l = laneOf(kindOf(j)); if(!laneJobs.has(l)) laneJobs.set(l, []); laneJobs.get(l).push([ji, j]); });
    let failed = false;
    const runLane = async ([L, list]) => {
      const call = (op, a, onP, onF) => callEngine(op, a, onP, onF, L);
      for(const [ji, j] of list){
        if(stopRef.current || failed) return;
        const tj = Date.now();
        const inJob = f => { fr[ji] = f; bar(); };
        inJob(0);
        try{
          if(j.k === 'DR'){
            setBusy('searching DR — ' + AX[j.ax] + ' axis');
            await new Promise(r => setTimeout(r, 20));
            parts.push(...await call('DR', { scr: scr0, opt:{ goals:['DR'], max:{DR:drDepth},
                                    niss:useNiss, axes:[j.ax], subLim:subLimE,
                                    lims:drLims, trg: eoFree ? efTrg : null } }, null, inJob));
            parts.sort((x, y) => x.len - y.len);
            if(oldRaw) carry(oldRaw.list, parts, ['__tw', '__twK']);
            // the raw DR list is kept; the breakdown is recomputed from it whenever a stage
            // setting changes, so tweaking limits never costs another search.  It is handed
            // over once, after the last axis: each hand-over reads the whole list again on the
            // page, which held the page for seconds on scrambles with very many DRs
            if(!(jobs[ji + 1] && jobs[ji + 1].k === 'DR')){
              if(live()) setRaw({ list: parts.slice(), scramble: scr0, cover: drCover }); parts.__set = true; }
          } else if(j.k === 'fam'){
            setBusy('searching ' + LABEL[j.g]);
            await new Promise(r => setTimeout(r, 20));
            out[j.g] = await call('family', { scr: scr0, g:j.g, label:LABEL[j.g],
                                       opt:{ goals:[j.g], max:{[j.g]:limE[j.g]}, niss:true },
                                       ps:psSet, feMax: 0 },
                                     l => { setBusy(l); }, inJob);
            out['__d_' + j.g] = limE[j.g];                    // how deep this family was searched
            // the pseudo DR route of this search, kept by its setting (a new search starts over)
            if(j.g === 'pseudo' && out.pseudo && out.pseudo.route && out.pseudo.route.key)
              out.pseudo = { ...out.pseudo, routeBy: { [out.pseudo.route.key]: out.pseudo.route } };
            if(part && res && res[j.g]){
              if(XS.includes(j.g)) carry(res[j.g].list, out[j.g].list, ['__ff', '__ffCap', '__ffK', '__ffBy']);
              if(ZC.includes(j.g)) carry(res[j.g].list, out[j.g].list, ['__zf', '__zp', '__zfBy']);
            }
            if(live()) setRes({...out});
          } else if(j.k === 'psRoute'){
            setBusy('finishing pseudo DR');
            const route = await call('psRoute', { scr: scr0, list: out.pseudo.list, ps: psSet },
                                     l => { setBusy(l); }, inJob);
            out.pseudo = { ...out.pseudo, route,
                           routeBy: { ...(out.pseudo.routeBy || {}), ...(route && route.key ? { [route.key]: route } : {}) } };
            if(live()) setRes({...out});
          } else if(j.k === 'zcFin'){
            setBusy('finishing DR-0cXe');
            const fin = await call('zcFin', { scr: scr0, max: Infinity, set: zcSet, fx: zcFx, qt: qtZc,
                                       lim: Object.fromEntries(ZC.map(g => [g, lim[g]])),
                                       // a finish kept from the last time would be reused as it is
                                       lists: Object.fromEntries(ZC.map(g => [g, out[g].list.map(zcRow)])) },
                                     l => { setBusy(l); }, inJob);
            for(const g of ZC){ const old = out[g].list;
              out[g] = { ...out[g], list: fin[g].map((x, i) => x.__zf === undefined ? x
                : { ...x, __zfBy: { ...((old[i] && old[i].__zfBy) || {}), [zcFK]: x.__zf } }) }; }
            out.__zcK = JSON.stringify([zcSet, zcFx, qtZc]);
            if(live()) setRes({...out});
          } else {
            // slice fix and finish for the shortest FE_FIN_MAX rows of each DR-Xs family
            setBusy('finishing DR-Xs');
            const fin = await call('feFin', { scr: scr0, max: FE_FIN_MAX, xs: xsSet, qt: qtXs, fx: xsFx, key: xsFK,
                                       lists: Object.fromEntries(XS.map(g => [g, out[g].list.map(xsRow)])) },
                                     l => { setBusy(l); }, inJob);
            // the rows come back in order; each keeps what it knows under these settings
            for(const g of XS){ const old = out[g].list;
              out[g] = { ...out[g], list: fin[g].map((x, i) => (x.__ff === undefined && x.__ffCap === undefined) ? x
                : { ...x, __ffBy: { ...((old[i] && old[i].__ffBy) || {}), [xsFK]: { ff: x.__ff, cap: x.__ffCap } } }) }; }
            out.__xsQt = JSON.stringify([qtXs, xsFx]);
            out.__xsK = JSON.stringify([xsSet, qtXs, xsFx]);
            out.__xsCo = JSON.stringify({ ...xsSet.co, all: !xsSet.on && !xsSet.co.on });
            if(live()) setRes({...out});
          }
        }catch(e){ if(!failed){ failed = true; fail(e); } return; }
        fr[ji] = 1; bar();
        { const sec = (Date.now() - tj) / 1000, k = jk(j);
          jobT[k] = jobT[k] != null ? 0.5 * jobT[k] + 0.5 * sec : sec;
          try{ localStorage.setItem('drfp-jobt', JSON.stringify(jobT)); }catch(e){} }
      }
    };
    if(drList.length) await runLane([laneOf('dr'), drList]);
    if(!stopRef.current && !failed) await Promise.all([...laneJobs.entries()].map(runLane));
    if(stopRef.current){
      // stopped between the DR axes: what was found so far is still shown
      if(live() && parts.length && !parts.__set) setRaw({ list: parts.slice(), scramble: scr0, cover: drCover });
      setBusy(''); setPct(0); return; }
    if(failed) return;
    setPct(100);
    setBusy(''); setPct(0);
  };

  // ---- list rendering, shared by the four family tabs ----
  const SIDE_LABEL = { n:'normal', i:'inverse', niss:'NISS' };
  const FE_FIN_MAX = Infinity;     // every DR-Xs row is finished (rows that cannot reach the best + 1 are skipped exactly)
  // the Slice EO -> RZP-Xs reading of every DR-Xs row, for the current settings
  const xsReads = useMemo(() => {
    const m = new Map();
    if(!A || !res || !xsOnR) return m;      // Slice EO readings only (CO is read per row)
    for(const g of ['fe1s', 'fe2s', 'fe3s']){
      if(!res[g]) continue;
      for(const x of res[g].list){ let r = null;
        try{ r = A.xsRead({ ...x, goal: g }, resScr, xsSet); }catch(e){}
        m.set(x, r); }
    }
    return m;
  }, [res, A, resScr, xsKey]);
  const isXsG = g => g === 'fe1s' || g === 'fe2s' || g === 'fe3s';
  // a DR-Xs or pseudo DR row's colour and face, as the solver sees them (traded on the
  // inverse: a row played on the inverse, or mostly so); null for the other families
  const cfOf = x => {
    if(!isXsG(x.goal) && x.goal !== 'pseudo') return null;
    let c = x.goal === 'pseudo' ? x.axis : (x.coColor != null ? x.coColor : x.axis);
    let fa = x.goal === 'pseudo' ? x.layer : x.coFace;
    if(fa == null) return null;
    if(x.side === 'i' || (x.side === 'niss' && x.im.length > x.nm.length)) [c, fa] = [fa, c];
    return [c, fa];
  };
  // plain: every row within the limits (the All results list), not only the readable ones
  const listOf = (goals, plain, anyLen) => {
    const lenf = lenfOf[goals.join()] ?? 'all';
    if(!res && !raw) return [];
    let all = [];
    for(const g of goals){
      if(g !== 'DR' && !on[g]) continue;                 // family switched off
      const src2 = g === 'DR' ? (raw && { list: raw.list }) : (res && res[g]);
      if(!src2) continue;
      // a stored search may be deeper than the slider now reads, so filter on display.
      // For DR the bound is the row's own HTR subset limit, which may run past the slider.
      const cap = g === 'DR' ? null : limE[g];
      all = all.concat(src2.list
        .filter(x => cap != null ? x.len <= cap
                                 : x.len <= (A && subOn ? A.subLimit(subLim, x.subset, x.htrE) : drDepth))
        // DR-Xs: only the rows that read as Slice EO -> RZP-Xs -> DR-Xs (when that is on)
        .filter(x => plain || !isXsG(g) || !xsAnyR || (xsOnR && xsReads.get(x)) || coOf(x))
        .map(x=>{ const xr = !plain && isXsG(g) && xsOnR ? xsReads.get(x) : null;
                  return {...x, goal:g, __xr: xr, __co: !plain && isXsG(g) && !xr ? coOf(x) : null}; }));
    }
    if(side !== 'all') all = all.filter(x=>x.side===side);
    const cfF = goals.some(g => isXsG(g) || g === 'pseudo');
    if(!cfF && axf !== 'all')  all = all.filter(x=>AX[x.coFace!=null?x.coFace:x.axis]===axf);
    if(cfF && colf !== 'all')  all = all.filter(x=>{ const cf = cfOf(x); return cf && AX[cf[0]] === colf; });
    if(cfF && facef !== 'all') all = all.filter(x=>{ const cf = cfOf(x); return cf && AX[cf[1]] === facef; });
    if(plain && !anyLen && lenf !== 'all') all = all.filter(x=>x.len===lenf);
    const subf = subfOf[goals.join()] ?? 'all';
    if(plain && !anyLen && subf !== 'all') all = all.filter(x=>x.subset===subf);
    const edgef = subf === 'all' ? 'all' : edgefOf[goals.join()] ?? 'all';
    if(plain && !anyLen && edgef !== 'all') all = all.filter(x=>x.htrE===edgef);
    // HTR subset order: the subset tables' order (by lower-bound qt), then fewer bad edges
    const subKey = x => { const i = SUB_ORD.indexOf(x.subset); return (i < 0 ? 99 : i) * 20 + (x.htrE || 0); };
    const key = { len:x=>x.len, axis:x=>x.coFace!=null?x.coFace:x.axis,
                  side:x=>({n:0,i:1,niss:2})[x.side], sub:subKey }[sort];
    return all.sort((a,b)=>key(a)-key(b) || a.len-b.len);
  };
  const Controls = ({ lens, fam, subs = [], edgesOf = {} }) => {
    const lenf = lenfOf[fam] ?? 'all', setLenf = v => setLenfOf(o => ({ ...o, [fam]: v }));
    const subf = subfOf[fam] ?? 'all', setSubf = v => { setSubfOf(o => ({ ...o, [fam]: v })); setEdgefOf(o => ({ ...o, [fam]: 'all' })); };
    const edgef = edgefOf[fam] ?? 'all', setEdgef = v => setEdgefOf(o => ({ ...o, [fam]: v }));
    const eOpts = subf === 'all' ? [] : [...(edgesOf[subf] || [])].sort((a, b) => a - b);
    const subOpts = [...new Set(subs.concat(subf === 'all' ? [] : [subf]))]
      .sort((a, b) => (SUB_ORD.indexOf(a) + 99) % 99 - (SUB_ORD.indexOf(b) + 99) % 99);
    return (
    <div className="ctrl">
      <span>moves <Seg small inline value={lenf} onChange={setLenf}
                       options={[['all','all'], ...[...new Set(lens.concat(lenf === 'all' ? [] : [lenf]))]
                                   .sort((a,b)=>a-b).map(n=>[n, String(n)])]}/></span>
      <span>sort <Seg small inline value={sort} onChange={setSort}
                      options={[['len','moves'],['axis','axis'],['side','side'],['sub','HTR subset']]}/></span>
      {subOpts.length > 0 && <span>HTR subset <Seg small inline value={subf} onChange={setSubf}
                      options={[['all','all'], ...subOpts.map(n => [n, n])]}/></span>}
      {eOpts.length > 1 && <span>bad edges <Seg small inline value={edgef} onChange={setEdgef}
                      options={[['all','all'], ...eOpts.map(n => [n, n + 'e'])]}/></span>}
      {/fe|pseudo/.test(fam)
        ? <><span>color <Seg small inline value={colf} onChange={setColf}
                            options={[['all','all'],['UD','UD'],['RL','RL'],['FB','FB']]}/></span>
            <span>face <Seg small inline value={facef} onChange={setFacef}
                            options={[['all','all'],['UD','UD'],['RL','RL'],['FB','FB']]}/></span></>
        : <span>axis <Seg small inline value={axf} onChange={setAxf}
                          options={[['all','all'],['UD','UD'],['RL','RL'],['FB','FB']]}/></span>}
      <span>side <Seg small inline value={side} onChange={setSide}
                      options={[['all','all'],['n','normal'],['i','inverse'],['niss','NISS']]}/></span>
    </div>
  ); };
  // All results: a picked row is finished from its own state (in a worker job), and the
  // optimal from there shows under it; the results are kept per row and settings
  const [pick,setPick]=useState(null);
  const [rowRes,setRowRes]=useState({});
  // All results: search by moves. Turn marks are read as ' / 2 (’ ` ´ count as '),
  // a move without a turn mark matches any turn of that face (R matches R, R', R2)
  const [mq,setMq]=useState('');
  // All results as CSV: the rows now listed (after the filters), one per line
  const [csvDone,setCsvDone]=useState('');
  const csvOf = rows => {
    const q = v => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const head = ['solution', 'type', 'moves', 'side', 'scramble'];
    return [head.join(','), ...rows.map(x => [A.fmt(x), typeOf(x), x.len, SIDE_LABEL[x.side] || x.side, resScr].map(q).join(','))].join('\n');
  };
  // All results: only the rows a first step reads through (EO, wrong-axis EO, ...), read
  // with that route alone switched on and the rest of the settings as they are
  const [fromOf,setFromOf]=useState({});
  // the DR reading settings (as Best solutions reads them), for the from filter and the recon
  const drLimR = { eo:eoMax, rzp:rzpMax, dr:drDepth, waEo, waRzp,
    stepR, stepD, rzpS, drS, waRzpS, efRzpS, stepW, stepF, waTrg, waUseRZP: waRzpOn,
    nissEO, rzpBefore, rzpBeforeBy: rzpBy, rzpBeforeLen: rzpByLen, rzpBeforeN: rzpByN,
    rzpDuring, triggers:trg, pairEO, pairEOMax, useRZP, armSw, armMode, armPct, armSet,
    efEom, efRzp, efTrg, subLim:subLimE, qt: qtE, brk: brkE };
  const FROM_OPTS = {
    DR: [['all','all'],['eo','EO'],['wa','wrong-axis EO'],['ef','EO-free']],
    Xs: [['all','all'],['seo','slice EO'],['co','CO']],
    ps: [['all','all'],['eo','EO'],['z','EO-0s8d']],
    zc: [['all','all'],['eo','EO'],['sh','Shiftable EO']] };
  const fromNow = fromOf[ltab] || 'all';
  // the words in the "from" notes: the family listed, and the EO chosen (or EO-like steps)
  const fromVars = (() => { const ja = HELP_CFG.lang === 'ja';
    const fam = nmT({ DR:'DR', Xs:'DR-Xs', ps:'pseudo DR', zc:'DR-0cXe' }[ltab]);
    const opt = (FROM_OPTS[ltab] || []).find(([k]) => k === fromNow);
    const eo = fromNow === 'all' || !opt ? (ja ? 'EO類' : 'EO-like steps') : opt[1];
    return { fam, eo }; })();
  // "from" reads every first step within its own (EO) settings: the RZP as set, then the
  // RZP opened up (any length, NISS, every trigger), then no RZP at all
  const ALLT = n => Array.from({ length: n }, () => true);
  const drOpen = { ...drLimR, armSw: false, rzp: 20, rzpS: 20, stepR: false, waRzp: 20, waRzpS: 20, stepW: false,
                   efRzp: 20, efRzpS: 20, stepF: false, rzpBefore: true, rzpBeforeBy: 'all', rzpDuring: true,
                   triggers: ALLT(TRG.length), waTrg: ALLT(3), efTrg: ALLT(EF.length), waUseRZP: true };
  const drTries = [drLimR, drOpen, { ...drOpen, useRZP: false, waUseRZP: false }];
  const xsTries = [xsSet, { ...xsSet, rzpOn: true, rzpStep: false, rzp: 20, rzpNiss: true, drStep: false,
                            trg: ALLT(TRG.length), feTrg: ALLT(A ? A.XS_FE_TRIGGERS.length : 0) },
                   { ...xsSet, rzpOn: false, drStep: false }];
  const laneOpen = L => ({ ...L, rzpStep: false, rzp: 20, rzpNiss: true, rzpBefore: true, rzpBeforeBy: 'all', trg: ALLT(TRG.length) });
  const psOpenR = { ...psSet, rzpStep: false, rzp: 20, rzpNiss: true, trg: ALLT(TRG.length),
                    lanes: { n: laneOpen(psSet.lanes.n), z: laneOpen(psSet.lanes.z) } };
  const psTries = [psSet, psOpenR, { ...psOpenR, rzpOn: false, lanes: { n: { ...psOpenR.lanes.n, rzpOn: false }, z: { ...psOpenR.lanes.z, rzpOn: false } } }];
  const zcOpenR = { ...zcSet, rzpStep: false, rzp: 20, rzpNiss: true, trg: ALLT(TRG.length),
                    lanes: { eo: laneOpen(zcSet.lanes.eo), sh: laneOpen(zcSet.lanes.sh) } };
  const zcTries = [zcSet, zcOpenR, { ...zcOpenR, rzpOn: false, lanes: { eo: { ...zcOpenR.lanes.eo, rzpOn: false }, sh: { ...zcOpenR.lanes.sh, rzpOn: false } } }];
  // "from RZP" (its own switch, apart from the EO kinds): only the rows that read through an
  // RZP within the RZP settings (the settings as they are, the first of the tries)
  const [rzpFOf,setRzpFOf]=useState({});
  const rzpNow = !!rzpFOf[ltab];
  const kindsOf = tries => {
    const m = new Map(), key = (g, x) => g + '|' + A.fmt(x);
    try{
      if(ltab === 'DR' && raw){
        const km = A.drKinds(raw.list, tries.dr, raw.scramble);
        for(const [x, ks] of km) m.set(key('DR', x), ks);
      } else if(ltab === 'Xs' && res){
        for(const g of ['fe1s','fe2s','fe3s']) if(res[g]) for(const x of res[g].list){
          let r = null;
          for(const XS of tries.xs){ try{ r = A.xsRead({ ...x, goal: g }, resScr, XS); }catch(e){} if(r) break; }
          const ks = new Set(r ? ['seo'] : []);
          // CO first: within the CO moves and NISS, whether or not the CO way in is on
          if(coRead(x.nm, x.im, { ...xsSet.co, on: true })) ks.add('co');
          m.set(key(g, x), ks);
        }
      } else if(ltab === 'ps' && res && res.pseudo){
        for(const [x, ks] of A.psKinds(res.pseudo.list, tries.ps, resScr)) m.set(key('pseudo', x), ks);
      } else if(ltab === 'zc' && res){
        for(const g of ['0c2e','0c4e','0c8e']) if(res[g]) for(const x of res[g].list){
          const ks = new Set(), xg = { ...x, goal: g };
          for(const Z of tries.zc){
            try{ if(A.zcRead(xg, resScr, { ...Z, eoOn: true, shOn: false })) ks.add('eo'); }catch(e){}
            try{ if(A.zcRead(xg, resScr, { ...Z, eoOn: false, shOn: true })) ks.add('sh'); }catch(e){}
          }
          m.set(key(g, x), ks);
        }
      }
    }catch(e){}
    return m;
  };
  const fromKinds = useMemo(() => {
    if((fromNow === 'all' && !rzpNow) || !A || (!res && !raw)) return null;
    return {
      loose: fromNow !== 'all' && !rzpNow ? kindsOf({ dr: drTries, xs: xsTries, ps: psTries, zc: zcTries }) : null,
      strict: rzpNow ? kindsOf({ dr: [drLimR], xs: [xsSet], ps: [psSet], zc: [zcSet] }) : null };
  }, [fromNow, rzpNow, ltab, A, res, raw, resScr, JSON.stringify(qtE), eoMax, rzpMax, drDepth, waEo, waRzp,
      stepR, stepD, rzpS, drS, waRzpS, efRzpS, stepW, stepF, waTrg, waRzpOn, nissEO, rzpBefore, rzpBy, rzpByLen, rzpByN, rzpDuring, trg, armSw, armMode, armPct, armSet, armSet,
      pairEO, pairEOMax, useRZP, efEom, efRzp, efTrg, subLimE, xsKey, zcKey, JSON.stringify(psSet)]);
  const kindsAt = x => { if(!fromKinds) return null;
    return (fromKinds.strict || fromKinds.loose).get(x.goal + '|' + A.fmt(x)) || new Set(); };
  const fromOK = x => {
    const ks = kindsAt(x);
    if(!ks) return true;
    return fromNow === 'all' ? ks.size > 0 : ks.has(fromNow);
  };
  // the first step a picked row's recon is written from
  const fromOfRow = x => { if(fromNow !== 'all') return fromNow;
    const ks = rzpNow ? kindsAt(x) : null; return ks && ks.size ? [...ks][0] : 'all'; };
  // The move search.  Moves are matched as written: R is R only (not R' or R2).  Without
  // ( ) the moves are looked for on either side, each side on its own; moves in ( ) are
  // looked for on the inverse side only, and then the moves outside ( ) on the normal side.
  const qMoves = t => (String(t).match(/[UDRLFB][2'’‘`´]*/gi) || []).map(m =>
    m[0].toUpperCase() + (m.includes('2') ? '2' : /['’‘`´]/.test(m) ? "'" : ''));
  const parseQ = q => {
    const t = String(q).split('//')[0], runs = [];
    const re = /\(([^()]*)\)?|([^()]+)/g; let m;
    while((m = re.exec(t))){
      const inv = m[0][0] === '(', mv = qMoves(inv ? m[1] : m[2]);
      if(mv.length) runs.push({ inv, mv });
    }
    return runs;
  };
  const hasRun = (seq, mv) => {
    for(let i = 0; i + mv.length <= seq.length; i++)
      if(mv.every((w, j) => seq[i + j] === w)) return true;
    return false;
  };
  const mqRuns = parseQ(mq);
  const matchMoves = (x, runs) => {
    if(!runs.length) return true;
    if(!runs.some(r => r.inv)) return runs.every(r => hasRun(x.nm, r.mv) || hasRun(x.im, r.mv));
    return runs.every(r => hasRun(r.inv ? x.im : x.nm, r.mv));
  };
  const famOf = g => g === 'DR' ? 'dr' : /^fe/.test(g) ? 'xs' : g === 'pseudo' ? 'ps' : 'zc';
  // a family row's label: "DR-1s (RL, 4a3, layer UD)" - the corner colour, the subset and
  // the face the colour points to (pseudo DR rows carry "4b2, layer UD" in htr already)
  const famRowLab = x => /^fe/.test(x.goal)
    ? LABEL[x.goal] + ' (' + AX[x.coColor != null ? x.coColor : x.axis] + (x.htr ? ', ' + x.htr : '')
      + (x.coFace != null ? ', layer ' + AX[x.coFace] : '') + ')'
    : LABEL[x.goal] + ' (' + AX[x.coFace != null ? x.coFace : x.axis] + (x.htr ? ', ' + x.htr : '') + ')';
  // the All results type column: DR-Xs and pseudo DR always with colour and face, as the
  // solver sees them (traded on the inverse: a row played on the inverse, or mostly so)
  const typeOf = x => nmT(typeOf0(x));
  const typeOf0 = x => {
    if(!/^fe/.test(x.goal) && x.goal !== 'pseudo')
      return LABEL[x.goal] + ' ' + AX[x.coFace != null ? x.coFace : x.axis] + (x.htr ? ' ' + x.htr : '');
    const cf = cfOf(x);
    if(!cf) return LABEL[x.goal] + ' ' + AX[x.coColor != null ? x.coColor : x.axis] + (x.subset ? ' ' + x.subset : '');
    return LABEL[x.goal] + (x.subset ? ' ' + x.subset : '') + ' ' + AX[cf[0]] + '-color ' + AX[cf[1]] + '-face';
  };
  const rowLab = x => famRowLab(x);
  const rowKey = x => {
    const f = famOf(x.goal);
    return [resScr, x.goal, A.fmt(x), JSON.stringify(qtEOf(f)),
            f === 'xs' ? JSON.stringify(xsFx) : f === 'zc' ? JSON.stringify([zcSet, zcFx]) : JSON.stringify(brkE),
            fromNow, rzpNow ? 'rzp' : '', fromNow === 'all' && !rzpNow ? '' : f === 'dr' ? JSON.stringify(drLimR) : f === 'xs' ? xsKey
              : f === 'ps' ? JSON.stringify(psSet) : ''].join('|');
  };
  const pickRow = x => {
    const k = rowKey(x);
    if(pick === k){ setPick(null); return; }
    setPick(k);
    if(rowRes[k] !== undefined) return;
    setRowRes(o => ({ ...o, [k]: 'busy' }));
    const { __ff, __fp, __zf, __zp, __xr, __tw, ...xc } = x;
    callEngine('rowFin', { x: xc, scr: resScr, g: x.goal, qt: qtEOf(famOf(x.goal)), fx: xsFx,
                           set: zcSet, zfx: zcFx, lab: rowLab(x),
                           from: fromOfRow(x), drLim: drLimR, xsSet, psSet,
                           drTries: rzpNow ? [drLimR] : drTries, xsTries: rzpNow ? [xsSet] : xsTries,
                           psTries: rzpNow ? [psSet] : psTries, zcTries: rzpNow ? [zcSet] : zcTries,
                           brk: famOf(x.goal) === 'dr' ? brkE : null })
      .then(r => setRowRes(o => ({ ...o, [k]: r || null })))
      .catch(() => setRowRes(o => { const n = { ...o }; delete n[k]; return n; }));
  };
  // called as a function, not as <List/>: a component made anew on every render would be
  // mounted afresh each time, and the search box would lose its focus after every letter
  const List = ({goals,name}) => {
    const rows = listOf(goals, true).filter(x => matchMoves(x, mqRuns) && fromOK(x));
    const every = listOf(goals, true, true);
    const lens = [...new Set(every.map(x=>x.len))];
    const subs = [...new Set(every.map(x=>x.subset).filter(Boolean))];
    const edgesOf = {}; for(const x of every) if(x.subset && x.htrE != null) (edgesOf[x.subset] = edgesOf[x.subset] || new Set()).add(x.htrE);
    const n = show[name] || 40;
    // has this family been searched for the scramble now in the box?
    const searched = sameScr && goals.some(g =>
      g === 'DR' ? !!raw : !!(res && res[g]));
    return (
      <div>
        <Controls lens={lens} subs={subs} edgesOf={edgesOf} fam={goals.join()}/>
        <div className="ctrl"><span>from <Help k="from" name="from" vars={fromVars}/> <Seg small inline value={fromNow}
          onChange={v => setFromOf(o => ({ ...o, [ltab]: v }))} options={FROM_OPTS[ltab]}/></span></div>
        <div className="ctrl"><span>from RZP <Help k="fromRzp" name="from RZP" vars={fromVars}/> <Seg small inline value={rzpNow ? 'on' : 'off'}
          onChange={v => setRzpFOf(o => ({ ...o, [ltab]: v === 'on' }))}
          options={[['off','off'],['on','within the RZP settings']]}/></span></div>
        <div className="mq">
          <input type="text" value={mq} onChange={e=>setMq(e.target.value)} spellCheck={false}
                 aria-label="Search by moves" placeholder="R' U' F"/>
          {mq && <button type="button" onClick={()=>setMq('')} aria-label="Clear search">Clear</button>}
          <Help k="mq" name="Search by moves"/>
        </div>
        <div className="list-hd">
          <p className="stat">{rows.length} results{mq ? ' for "' + mq + '"' : ''}</p>
          <span className="csv-bt">
            <button type="button" className="ghost" disabled={!rows.length} onClick={()=>{
              try{ copyText(csvOf(rows)); setCsvDone('copy'); setTimeout(()=>setCsvDone(''), 1200); }catch(e){} }}>
              {csvDone === 'copy' ? 'Copied' : 'Copy CSV'}</button>
            <button type="button" className="ghost" disabled={!rows.length} onClick={()=>{
              const blob = new Blob([csvOf(rows)], { type: 'text/csv' });
              const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
              a.download = (name + ' results.csv').replace(/[^A-Za-z0-9 ._-]/g, ''); a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000); }}>Download CSV</button>
          </span>
        </div>
        {rows.length===0
          ? <div className="empty"><span>{searched ? 'No results' : 'Not searched'}</span></div>
          : <>
              <div className="tbl">
                <div className="tr th"><span>solution</span><span>type</span>
                  <span style={{textAlign:'right'}}>moves</span><span>side</span></div>
                {rows.slice(0,n).map((x,i)=>{ const k = rowKey(x), sel = pick === k, rr0 = rowRes[k],
                  rr = rr0 && typeof rr0 === 'object' && fromOfRow(x) === 'co' ? { ...rr0, coFirst: true } : rr0;
                  return (<Fragment key={i}>
                    <div className={'tr pick' + (sel ? ' sel' : '')} role="button" tabIndex={0} aria-expanded={sel}
                         onClick={()=>pickRow(x)} onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); pickRow(x); } }}>
                      <code>{A.fmt(x)}</code>
                      <span className="ty">{typeOf(x)}{pref.frShow && x.goal === 'DR' && A.frOf
                        && (() => { const fr = A.frOf(x, resScr); return fr ? <span className="frs">{fr}</span> : null; })()}</span>
                      <span className="n">{x.len}</span>
                      <span className="sd">{SIDE_LABEL[x.side]}</span>
                    </div>
                    {sel && <div className="tr-fin">
                      {rr === 'busy' || rr === undefined ? <p className="stat">Finding the optimal\u2026</p>
                       : rr ? <SolCard pref={prefR} q={rr} onCopy={kd => copyQ('row:' + k, rr, kd)} copied={cpOf('row:' + k)}/>
                       : <p className="stat">No finish found</p>}
                    </div>}
                  </Fragment>); })}
              </div>
              {rows.length>n &&
                <button type="button" className="more" onClick={()=>setShow({...show,[name]:n+100})}>
                  +{Math.min(100,rows.length-n)}</button>}
            </>}
      </div>
    );
  };

  // recompute the readable solutions from the stored search whenever the stage settings
  // change - no re-search, just a re-reading
  // only a stage setting or a new search changes the reading, so switching tabs (also
  // while a search runs) reuses it
  const verb = useMemo(() => {
    if(!raw || !A) return null;
    try{
      return A.verbalise(raw.list, { eo:eoMax, rzp:rzpMax, dr:drDepth, waEo, waRzp,
                                     stepR, stepD, rzpS, drS, waRzpS, efRzpS, stepW, stepF, waTrg, waUseRZP: waRzpOn,
                                     nissEO, rzpBefore, rzpBeforeBy: rzpBy, rzpBeforeLen: rzpByLen, rzpBeforeN: rzpByN,
                                     rzpDuring, triggers:trg, armSw, armMode, armPct, armSet,
                                     pairEO, pairEOMax, useRZP, eoFree,
                                     efEom, efRzp, efTrg, subLim:subLimE,
                                     edh, wrongAxis, qt: qtE, brk: brkE, span: spanE }, raw.scramble);
    }catch(e){ return []; }
  }, [raw, A, JSON.stringify(qtE), eoMax, rzpMax, drDepth, waEo, waRzp, stepR, stepD, rzpS, drS, waRzpS, efRzpS, stepW, stepF, waTrg, waRzpOn,
      nissEO, rzpBefore, rzpBy, rzpByLen, rzpByN, rzpDuring, trg, armSw, armMode, armPct, armSet,
      pairEO, pairEOMax, useRZP, eoFree, efEom, efRzp, efTrg, subLimE, edh, wrongAxis, JSON.stringify(brkE), spanE]);
  // EO -> AR -> DR, read on its own (the other routes off), so its best is its own even
  // where a solution also reads as EDH
  const verbAr = useMemo(() => {
    if(!raw || !A || !arOn) return null;
    try{
      return A.verbalise(raw.list, { eo:arE.max, rzp:rzpMax, dr:drDepth, waEo, waRzp,
                                     stepR, stepD, rzpS, drS, waRzpS, efRzpS, stepW, stepF, waTrg, waUseRZP: waRzpOn,
                                     nissEO: arE.niss, rzpBefore, rzpDuring, triggers:trg, pairEO: arE.pair, pairEOMax: arE.pairMax, useRZP,
                                     eoFree: false, edh: false, wrongAxis: false,
                                     ar: true, arStep, arS, arMax, arBefore, arDuring,
                                     efEom, efRzp, efTrg, subLim:subLimE, qt: qtE, brk: brkE, span: spanE }, raw.scramble);
    }catch(e){ return []; }
  }, [raw, A, arOn, JSON.stringify(qtE), arE.max, rzpMax, drDepth, stepD, drS, arE.niss, arE.pair, arE.pairMax, subLimE,
      arStep, arS, arMax, arBefore, arDuring, JSON.stringify(brkE), spanE]);
  // the best pseudo DR reached from an EO, with its shortest finish; only the best is
  // shown, since the finish search is bounded by it and a +1 list would not be complete
  // worked out with the search (it takes a few seconds), for the EO settings of that search
  const psR = res && res.pseudo && res.pseudo.route;
  // one best per way in (n: EO, z: EO-0s8d); a result from before the split is the EO one
  const psBy = !psR || !psR.val ? {} : psR.val.lines ? { n: psR.val } : psR.val;
  const psRoute = psBy.n || psBy.z || null;
  const psStale = !!psR && psR.key !== JSON.stringify(psSet);
  const xsCoWas = res && res.__xsCo ? JSON.parse(res.__xsCo) : null;
  const xsCoStale = !!xsCoWas && !xsCoWas.all && xsCoOn
    && (!xsCoWas.on || xsCoMax > xsCoWas.max || (xsCoNiss && !xsCoWas.niss));
  const xsStale = !!res && ((res.__xsQt !== undefined && res.__xsQt !== JSON.stringify([qtXs, xsFx])) || xsCoStale);
  const zcStale = !!res && res.__zcK !== undefined && res.__zcK !== JSON.stringify([zcSet, zcFx, qtZc]);
  // results that the settings now ask more of than the search gave: offer to search those
  // parts again (once per change of settings, unless declined)
  const XSG = ['fe1s','fe2s','fe3s'], ZCG = ['0c2e','0c4e','0c8e'];
  // a family left out of the last search (its ways in were all off) and switched on since
  // (the results may hold only the DR rows, in raw, when no other family was searched)
  const notRun = g => !!resScr && (!!res || !!raw) && on[g] && !(res && res['__d_' + g] != null);
  // the dialog asks only for what needs a search (deeper, or a family not searched yet);
  // a reading or finishing setting is dealt with on its own below
  const staleOf = { dr: drStale, xs: XSG.some(deeper) || ((xsOnR || xsCoOn) && XSG.some(notRun)),
                    ps: deeper('pseudo') || notRun('pseudo'),
                    zc: ZCG.some(deeper) || (zcOnR && ZCG.some(notRun)) };
  const staleKey = JSON.stringify(staleOf) + '|' + resScr;
  const [noRe,setNoRe]=useState(null);
  // A new scramble clears every result (all families, All results, opened rows); a search
  // still running is stopped, and its results are no longer taken.  Only spaces differ: kept.
  useEffect(() => {
    if(!resScr || sameScr) return;
    genRef.current++;
    if(busy) stop();
    setRes(null); setRaw(null); setResScr('');
    setPick(null); setRowRes({}); setNoRe(null);
    setOpenOpt({}); setOpenPlus({}); setShow({}); setErr('');
  }, [scr]);
  // the per-result note stays only as a reminder after "No" (the dialog asks first)
  // with the question turned off (Settings > Search), the results stay and carry the note
  const askOn = pref.askRe !== false;
  const staleNote = noRe === staleKey || (!askOn && Object.values(staleOf).some(Boolean));
  const askNow = askOn && !busy && sameScr && Object.values(staleOf).some(Boolean) && noRe !== staleKey;
  // shown once the settings have rested a moment, so moving a slider is not interrupted
  const setKey = askNow ? staleKey + '|' + JSON.stringify([drCover, limE, qtXs, xsFx, psSet, zcSet, qtZc]) : '';
  const [askK,setAskK]=useState('');
  useEffect(() => { if(!setKey){ setAskK(''); return; }
    const t = setTimeout(() => setAskK(setKey), 800); return () => clearTimeout(t); }, [setKey]);
  const askRe = askNow && askK === setKey;
  // A reading or finishing setting changed: the rows found stay as they are (the search
  // covered the settings), and only the finishing work runs again, on its own, once the
  // settings rest - the rows already finished are reused (a finish kept with the bound it
  // was worked out to), so mostly only the rows newly in play are finished.
  const xsFinK = JSON.stringify([xsSet, qtXs, xsFx]), zcFinK = JSON.stringify([zcSet, zcFx, qtZc]);
  const xsRefin = !!res && res.__xsK !== undefined && res.__xsK !== xsFinK && !staleOf.xs && (xsOnR || xsCoOn);
  const zcRefin = !!res && res.__zcK !== undefined && res.__zcK !== zcFinK && !staleOf.zc && zcOnR;
  const psRefin = psStale && !staleOf.ps && on.pseudo && !!(res && res.pseudo);
  const refinKey = !busy && sameScr && (xsRefin || zcRefin || psRefin)
    ? JSON.stringify([xsRefin && xsFinK, zcRefin && zcFinK, psRefin && JSON.stringify(psSet)]) : '';
  useEffect(() => { if(!refinKey) return;
    const t = setTimeout(() => go({ fin: { xs: xsRefin, zc: zcRefin, ps: psRefin } }), 700);
    return () => clearTimeout(t); }, [refinKey]);
  // each route gets its own best, so turning one on never hides another's shortest
  const ROUTES = [
    { id:'edh',  name:'EDH',            on:edh,
      pick:q => q.kind==='EO->RZP' || q.kind==='EO->DR' },
    { id:'ar',   name:'AR',             on:arOn, own:true,
      pick:q => q.kind==='EO->AR' },
    { id:'wa',   name:'wrong-axis DR',  on:wrongAxis,
      pick:q => q.kind.startsWith('wrong-axis') },
    { id:'ef',   name:'EO-free',        on:eoFree,
      pick:q => q.kind==='EO-free' },
  ];
  // DR-Xs in the optimal tab: every DR-Xs result whose slice fix and finish were worked
  // out, written as stages like the other routes, best total first
  const XS_GOALS = ['fe1s', 'fe2s', 'fe3s'];
  const xsOn = XS_GOALS.some(g => on[g]);
  const xsSearched = sameScr && XS_GOALS.some(g => on[g] && res && res[g]);
  // the finishes come in one job after the searches; until then a row has no __ff at all
  const xsFinished = xsSearched && XS_GOALS.some(g => on[g] && res[g] && res[g].list.some(x => x.__ff !== undefined));
  // DR-0cXe has no finish here, so its best is the shortest state
  const ZC_GOALS = ['0c2e', '0c4e', '0c8e'];
  const zcOn = ZC_GOALS.some(g => on[g]);
  const zcSearched = sameScr && ZC_GOALS.some(g => on[g] && res && res[g]);
  const zcDone = sameScr && ZC_GOALS.every(g => !on[g] || (res && res[g]));
  // with the route on, the EO / Shiftable EO -> DR-0cXe reading of each row, best first
  // the stickers of the scramble typed in, for the cube net
  const netFl = useMemo(() => { try{ return A && pref.net ? A.facelets(scr) : null; }catch(e){ return null; } }, [A, scr, pref.net]);
  // each way in (EO, Shiftable EO) on its own: { e: group, s: group }
  const zcRoute = useMemo(() => {
    if(!A || !res || !zcOnR || !sameScr) return null;
    const out = {};
    // only the rows with a finish (DR step + optimal finish): none until the finishing has
    // run.  It has run once the result carries its settings (__zcK), even when no row could
    // be read (then: No solution, not "Not finished")
    const fin = res.__zcK !== undefined
             || ZC_GOALS.some(g => on[g] && res[g] && res[g].list.some(x => x.__zf !== undefined));
    out.__fin = fin;
    for(const [l, st] of [['e', { ...zcSet, shOn: false }], ['s', { ...zcSet, eoOn: false }]]){
      if(l === 'e' ? !zcEoOn : !zcShOn) continue;
      const all = [];
      for(const g of ZC_GOALS){
        if(!on[g] || !res[g]) continue;
        for(const x of res[g].list){
          if(x.len > lim[g]) continue;
          let r = null;
          try{ r = A.zcRead({ ...x, goal: g }, resScr, st); }catch(e){}
          if(!r) continue;
          const f = fin && x.__zf && x.__zf.lanes ? x.__zf[l] : null;
          if(f) all.push({ ...f, eo: r.eo, kind: r.kind });
        }
      }
      // with "Prefer triggers", the solutions whose DR step ends in a trigger come first
      const hasT = zcDrTrig && all.some(q => q.trig);
      const use = hasT ? all.filter(q => q.trig) : all;
      use.sort((u, v) => u.total - v.total || u.eo - v.eo);
      const b = use.length ? use[0].total : 0;
      out[l] = { all: use, best: b, opt: use.filter(q => q.total === b), plus: use.filter(q => q.total === b + 1) };
    }
    return out;
  }, [res, A, resScr, scr, zcOnR, zcKey, on, lim, zcDrTrig, zcEoOn, zcShOn]);
  // the DR search goes one axis at a time; while it runs the DR lists are partial
  const drPartial = !!busy && busy.startsWith('searching DR \u2014');
  // each way in on its own: s (Slice EO -> RZP-Xs) and c (CO first)
  const xsBy = (() => {
    const xsRows = xsSearched && A ? listOf(XS_GOALS) : [];
    const grp = all => { all.sort((u, v) => u.total - v.total);
      const b = all.length ? all[0].total : 0;
      return { all, best: b, opt: all.filter(q => q.total === b), plus: all.filter(q => q.total === b + 1) }; };
    const fixLine = f => [f.fixText || '.', 'slice fix \u2192 DR (' + AX[f.axis] + ', '
                             + f.sub.name + ',' + f.sub.edges + 'e)', f.drLen];
    const finOf = f => ({ finText: f.finText, htrText: f.htrText, restText: f.restText, htrMoves: f.htrMoves,
                          fin: f.lin, lin: f.lin, total: f.total });
    const out = {};
    if(xsOnR){
      // from one RZP-Xs: only the rows up to its shortest + span (rows read through it)
      const xsSp = spanOfF('xs');
      const rows = xsRows.filter(x => x.__xr);
      const use = xsSp == null ? rows : A.spanKeep(rows, x => A.prefixKey(x.__xr.lines.slice(0, -1)), x => x.len, xsSp);
      out.s = grp(use.filter(x => x.__ff).map(x => { const r = x.__xr, f = x.__ff, k = r.lines.length - 1;
        return { lines: [...r.lines.slice(0, k), [r.lines[k][0], famRowLab(x), x.len], fixLine(f)], ...finOf(f) }; }));
    }
    if(xsCoOn)
      out.c = grp(xsRows.filter(x => x.__ff && coOf(x)).map(x => { const f = x.__ff;
        return { coFirst: true, lines: [[A.fmt(x), famRowLab(x), x.len], fixLine(f)], ...finOf(f) }; }));
    return out;
  })();
  const xs = xsBy.s && xsBy.s.all.length ? xsBy.s : xsBy.c || xsBy.s || { all: [], best: 0, opt: [], plus: [] };
  const groups = ROUTES.filter(r => r.on).map(r => {
    const src = r.own ? verbAr : verb;
    const all = src ? src.filter(r.pick) : [];
    const b = all.length ? all[0].total : 0;
    return { ...r, all, best:b,
             opt: all.filter(q=>q.total===b), plus: all.filter(q=>q.total===b+1) };
  });

  const FAMS = [['DR','DR'],['Xs','DR-Xs'],['ps','pseudo DR'],['zc','DR-0cXe']];
  // kind 'recon': the stage lines as "moves // label count"; 'sol': the one-line solution
  const copyQ = (key, q, kind) => {
    const txt = kind === 'sol' ? q.lin.join(' ') : reconText(q, prefR);
    copyText(txt);
    const k2 = key + '|' + kind;
    setCpKey(k2); setTimeout(() => setCpKey(k => k === k2 ? null : k), 1500);
  };
  const cpOf = key => cpKey && cpKey.startsWith(key + '|') ? cpKey.slice(key.length + 1) : null;
  // one route's best solutions: the first one shown, the rest of the best and the +1
  // ones behind folds
  // the Finish limit (0: no limit), one for every DR family: longer solutions stay out of
  // Best solutions.  It is kept under the DR key; the other keys follow it.
  const capOf = () => { const m = pref.maxSolF || PREF_DEF.maxSolF; return m.dr || 0; };
  const capG = (g, cap) => !cap || !g ? g : { ...g, opt: g.best <= cap ? g.opt : [], plus: g.best + 1 <= cap ? g.plus : [] };
  const overMsg = cap => 'No solution within ' + cap;
  const Best = ({ id, name, g: g0, stale }) => { const cap = capOf(id), g = capG(g0, cap); return cap && g0.best > cap
    ? <Empty name={name} msg={overMsg(cap)}/> : (
    <section className="rcard">
      <div className="rcard-hd"><h2>{nmT(name)}</h2>
        <span className="best"><b>{g.best}</b> moves</span></div>
      {stale && <p className="stat">Settings changed since the search.</p>}
      <SolCard pref={prefR} q={g.opt[0]} onCopy={k => copyQ(id + ':0', g.opt[0], k)} copied={cpOf(id + ':0')}/>
      {pref.others !== false && g.opt.length > 1 && (
        <button type="button" className="fold" onClick={() => setOpenOpt({ ...openOpt, [id]: !openOpt[id] })}>
          <Car open={openOpt[id]}/>
          +{g.opt.length - 1} at {g.best}</button>)}
      {pref.others !== false && openOpt[id] && g.opt.slice(1).map((q, i) => (
        <SolCard pref={prefR} key={i} q={q} onCopy={k => copyQ(id + ':o' + i, q, k)} copied={cpOf(id + ':o' + i)}/>))}
      {pref.others !== false && g.plus.length > 0 && (
        <button type="button" className="fold" onClick={() => setOpenPlus({ ...openPlus, [id]: !openPlus[id] })}>
          <Car open={openPlus[id]}/>
          {g.plus.length} at {g.best + 1}</button>)}
      {pref.others !== false && openPlus[id] && g.plus.map((q, i) => (
        <SolCard pref={prefR} key={i} q={q} onCopy={k => copyQ(id + ':p' + i, q, k)} copied={cpOf(id + ':p' + i)}/>))}
    </section>
  ); };
  // the EO details dialog edits the EO of the family it was opened from
  const eoD = openEO === 'ps' ? psE : openEO === 'zc' ? zcE : openEO === 'ar' ? arE
            : { pair: pairEO, setPair: setPairEO, pairMax: pairEOMax, setPairMax: setPairEOMax };
  // the trigger dialog: the DR tab's set or one RZP lane's own
  const TRG_T = { dr: { trg, set: setTrg, name: 'DR triggers' },
                  psn: { trg: psRN.trgE, set: psRN.setTrg, name: 'pseudo DR (EO): triggers', ps: true },
                  psz: { trg: psRZ.trgE, set: psRZ.setTrg, name: 'pseudo DR (EO-0s8d): triggers', ps: true },
                  zce: { trg: zcRE.trgE, set: zcRE.setTrg, name: 'DR-0cXe (EO): triggers' },
                  zcs: { trg: zcRS.trgE, set: zcRS.setTrg, name: 'DR-0cXe (Shiftable EO): triggers' } };
  const tD = TRG_T[openTrg] || TRG_T.dr;
  // the NISS dialog of one RZP lane, with the scramble's count of its first steps
  const NISS_T = { psn: { r: psRN, name: 'pseudo DR (EO): NISS', o: { kind: 'eo', max: psE.max, niss: psE.niss, pair: psE.pair ? Math.min(5, psE.pairMax) : 0 } },
                   psz: { r: psRZ, name: 'pseudo DR (EO-0s8d): NISS', o: { kind: 'z', max: psEo0, niss: psNiss0 } },
                   zce: { r: zcRE, name: 'DR-0cXe (EO): NISS', o: { kind: 'eo', max: zcE.max, niss: zcE.niss, pair: zcE.pair ? Math.min(5, zcE.pairMax) : 0 } },
                   zcs: { r: zcRS, name: 'DR-0cXe (Shiftable EO): NISS', o: { kind: 'sh', max: zcSh, niss: zcShNiss } } };
  const nD = NISS_T[openNiss];
  const PS_CLS = ['4c4e', '3c2e', '4c2e', '7c8e'];   // the classes the pseudo DR RZP reads
  // the longest solution shown in Best solutions, the same for every family
  const finStage = f => { const m = pref.maxSolF || PREF_DEF.maxSolF, cur = m.dr || 0;
    return (
    <Stage k="fin" name="Finish">
      {/* cells 1-6 are 20-25 moves, the last one no limit */}
      <Slider label="Max moves" min={1} max={7} fixed color="var(--fin)"
              value={cur ? cur - 19 : 7}
              show={v => v >= 7 ? '\u221e' : v + 19}
              onChange={v => { const c = v >= 7 ? 0 : v + 19;
                               setPref({ maxSolF: { dr: c, xs: c, ps: c, zc: c } }); }}/>
      <Opener label="Details" count={'QT ' + qtCountOf(f)}
              onClick={()=>{ setQtFam(f); setDview('fin'); setOpenSub(true); }}/>
    </Stage>); };
  const Empty = ({ name, msg }) => (<div className="empty"><b>{nmT(name)}</b><span>{nmT(msg)}</span></div>);

  return (
    <div className={'wrap' + (pref.theme === 'light' ? ' light' : '') + ' sz-' + pref.size
                    + (pref.layout === 'stack' ? ' stack' : pref.layout === 'side' ? ' side' : '') + (pref.best2 ? ' best2' : '')}
         style={{ '--z': pref.zoom || 1 }}>
      <style>{CSS}</style>
      <div className="shell">

      <header className="top">
        <h1>DR finder Plus</h1>
        <button type="button" className="top-set" onClick={()=>{ setPrefPage(null); setOpenPref(true); }} aria-label="Settings" title="Settings">
          <GearIcon/>
        </button>
      </header>

      <div className="scr">
        <div className="scr-box">
          <input type="text" value={scr} onChange={e=>setScr(e.target.value)} spellCheck={false}
                 aria-label="Scramble" placeholder="Scramble"
                 onKeyDown={e => { if(e.key === 'Enter' && !busy) go(); }}/>
          <button type="button" className={'go' + (busy ? ' stop' : '')} onClick={busy ? stop : () => go()}>
            {busy ? 'Stop' : 'Search'}</button>
          {busy && <div className="prog" style={{width:pct+'%'}}/>}
        </div>
        {/* Random scramble and the history: quiet text buttons under the bar, away from Search */}
        <div className="scr-ln">
          <button type="button" className="rnd-t" disabled={!!busy || rndBusy} onClick={randomScr}
                  title="Random-state scramble (WCA FMC form)">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/>
              <circle cx="8.5" cy="8.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor" stroke="none"/>
              <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>
              <circle cx="8.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>
            </svg>
            {rndBusy ? 'Random scramble \u2026' : 'Random scramble'}</button>
          <button type="button" className="rnd-t" onClick={()=>setOpenHist(true)} title="Scrambles searched before">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/>
            </svg>
            Past scrambles{hist.length > 0 && <span className="n">{hist.length}</span>}</button>
        </div>
        <div className="scr-st">
          {err ? <span className="err">{err}</span>
               : busy ? <><span>{nmT(busy)}</span><span className="pc">{Math.floor(pct)}%{etaText()}</span></>
               : null}
        </div>
        {pref.net && A && <div className="scr-net"><CubeNet fl={netFl} col={pref.faceCol}/></div>}
      </div>

      <div className="main">
      <aside className="panel set">
        <Seg value={stab} onChange={setStab} options={FAMS}/>

        {stab==='DR' && <>
        <Route title="DR" flow="EO / wrong-axis EO / EOM → RZP → DR" on={edh || wrongAxis || eoFree}
               open={openDRr} onOpen={()=>setOpenDRr(v=>!v)}>
          <Branch name="EO" on={edh} setOn={setEdh}
                  open={openA} onOpen={()=>setOpenA(v=>!v)}>
            <Stage k="eo" name="EO">
              <Slider label="Max moves" value={eoMax} max={5} color="var(--eo)" onChange={setEO}/>
              <Check on={nissEO} onChange={setNissEO}>NISS EO</Check>
              <Opener label="Details" count={pairEO ? <span className="cnt-s">FB {pairEOMax}</span> : 'default'} onClick={()=>setOpenEO('dr')}/>
            </Stage>
            <Stage k="rzp" name="RZP" off={!useRZP}
                   right={<Switch on={useRZP} onChange={setUseRZP} label="RZP"/>}>
              <div className={'stack' + (useRZP ? '' : ' dis')}>
                <CountSwitch step={stepR} onSet={toStepR}/>
                {stepR
                  ? <Slider label="Moves in step" value={rzpS} max={2} color="var(--rzp)" plus onChange={setRzpS}/>
                  : <Slider label="Max moves" value={rzpMax} max={7} color="var(--rzp)" onChange={setRZP}/>}
                <Opener label="Triggers" count={trg.filter(Boolean).length+'/'+trg.length} onClick={()=>setOpenTrg('dr')}/>
                <Opener label="NISS" count={nissSum(rzpBefore, rzpBy, rzpByLen, rzpByN, rzpDuring, armSw)} onClick={()=>setOpenRzpD(true)}/>
              </div>
            </Stage>
          </Branch>
          <Branch name="AR" on={arOn} setOn={setArOn}
                  open={openAr} onOpen={()=>setOpenAr(v=>!v)}>
            {/* the EO: the EO branch's (EDH) settings, or its own */}
            <Stage k="eo" name="EO">
              <Check on={arEoX.same} onChange={arEoX.setSame} help="sameEoAr">Same as EDH</Check>
              <Slider label="Max moves" value={arE.max} max={5} color="var(--eo)" onChange={arE.setMax}/>
              <Check on={arE.niss} onChange={arE.setNiss}>NISS EO</Check>
              <Opener label="Details" count={arE.pair ? <span className="cnt-s">FB {arE.pairMax}</span> : 'default'} onClick={()=>setOpenEO('ar')}/>
            </Stage>
            <Stage k="rzp" name="AR">
              <CountSwitch step={arStep} onSet={toStepAr}/>
              {arStep
                ? <Slider label="Moves in step" value={arS} max={3} color="var(--rzp)" plus onChange={setArS}/>
                : <Slider label="Max moves" value={arMax} max={7} color="var(--rzp)" onChange={setArMax}/>}
              <Check on={arBefore} onChange={setArBefore} help="arNiss">NISS before step</Check>
              <Check on={arDuring} onChange={setArDuring}>NISS during step</Check>
            </Stage>
          </Branch>
          <Branch name="wrong-axis" on={wrongAxis} setOn={setWrongAxis}
                  open={openB} onOpen={()=>setOpenB(v=>!v)}>
            <Stage k="eo" name="wrong-axis EO">
              <Slider label="Max moves" value={waEo} max={2} color="var(--eo)" onChange={setWaEOv}/>
            </Stage>
            <Stage k="rzp" name="RZP" off={!waRzpOn} right={<Switch on={waRzpOn} onChange={setWaRzpOn} label="wrong-axis RZP"/>}>
              <div className={'stack' + (waRzpOn ? '' : ' dis')}>
              <CountSwitch step={stepW} onSet={toStepW}/>
              {stepW
                ? <Slider label="Moves in step" value={waRzpS} max={2} color="var(--rzp)" plus onChange={setWaRzpS}/>
                : <Slider label="Max moves" value={waRzp} max={4} color="var(--rzp)" onChange={setWaRZPv}/>}
              <Opener label="Triggers" count={waTrg.filter(Boolean).length + '/' + waTrg.length} onClick={()=>setOpenWaT(true)}/>
              </div>
            </Stage>
          </Branch>
          <Branch name="EO-free" on={eoFree} setOn={setEoFree}
                  open={openC} onOpen={()=>setOpenC(v=>!v)}>
            <Stage k="eo" name="EOM">
              <Slider label="Max moves" value={efEom} max={2} color="var(--eo)" onChange={setEfEom}/>
            </Stage>
            <Stage k="rzp" name="RZP">
              <CountSwitch step={stepF} onSet={toStepF}/>
              {stepF
                ? <Slider label="Moves in step" value={efRzpS} max={2} color="var(--rzp)" plus onChange={setEfRzpS}/>
                : <Slider label="Max moves" value={efRzp} max={4} color="var(--rzp)" onChange={setEfRzp}/>}
              <Opener label="Triggers" count={efTrg.filter(Boolean).length+'/'+efTrg.length} onClick={()=>setOpenEF(true)}/>
            </Stage>
          </Branch>
          <Stage k="dr" name="DR">
            <Slider label="Max moves" value={drMax} max={13} color="var(--dr)" onChange={setDR}/>
            <Opener label="Details" count={[subOn && 'subset limits', brkOn && 'DR-breaking', spanOn && 'RZP +' + span]
                      .filter(Boolean).join(', ') || 'off'} onClick={()=>setOpenDrD(true)}/>
          </Stage>
          {finStage('dr')}
        </Route>
        </>}

        {stab==='Xs' && (
        <Route title="DR-Xs" flow="Slice EO → RZP-Xs → DR-Xs" on={on.fe1s || on.fe2s || on.fe3s}
               open={openXs} onOpen={()=>setOpenXs(v=>!v)}>
          <Branch name="Slice EO" on={xsOnR} setOn={setXsOnR}
                  open={xsOpenS} onOpen={()=>setXsOpenS(v=>!v)}>
          <Stage k="eo" name="Slice EO">
            <Slider label="Max moves" value={xsSeo} max={2} color="var(--eo)" onChange={setXsSeo}/>
            <Opener label="Details" onClick={()=>setOpenSeo(true)}
                    count={<span className="cnt-s">{[xsSeoNiss ? 'NISS' : 'no NISS',
                      xsSeoNiss && xsSnOn ? 'NISS ' + xsSn : null, xsSmOn ? 'mis ' + xsSm : null].filter(Boolean).join(', ')}</span>}/>
          </Stage>
          <Stage k="rzp" name="RZP-Xs" off={!xsRzpOn} right={<Switch on={xsRzpOn} onChange={setXsRzpOn} label="RZP-Xs"/>}>
            <div className={'stack' + (xsRzpOn ? '' : ' dis')}>
            <CountSwitch step={xsRzpStep} onSet={toXsStep}/>
            {xsRzpStep
              ? <Slider label="Moves in step" value={xsRzpS} max={2} color="var(--rzp)" plus onChange={setXsRzpS}/>
              : <Slider label="Max moves" value={xsRzp} max={4} color="var(--rzp)" onChange={setXsRzp}/>}
            <div className={xsOnR ? '' : 'dis'}><Check on={xsRzpNiss} onChange={setXsRzpNiss}>NISS during step</Check></div>
            <Opener label="Triggers" onClick={()=>setOpenXsT(true)}
                    count={(xsTrgE.filter(Boolean).length + xsFeE.filter(Boolean).length) + '/' + (xsTrgE.length + xsFeE.length)}/>
            </div>
          </Stage>
          </Branch>
          <Branch name="CO" on={xsCoOn} setOn={setXsCoOn}
                  open={xsOpenC} onOpen={()=>setXsOpenC(v=>!v)}>
          <Stage k="eo" name="CO">
            <Slider label="Max moves" value={xsCoMax} max={5} color="var(--eo)" onChange={setXsCoMax}/>
            <Check on={xsCoNiss} onChange={setXsCoNiss}>NISS CO</Check>
          </Stage>
          </Branch>
          <Stage k="dr" name="DR-Xs">
            {['fe1s','fe2s','fe3s'].map(g=>(
              <div key={g} className={'fam'+(on[g]?'':' off')}>
                <div className="fam-hd"><span>{LABEL[g]}</span>
                  <Switch on={on[g]} onChange={v=>setOn({...on,[g]:v})} label={LABEL[g]}/></div>
                {xsDrPer
                  ? <Slider label="Moves in step" value={xsDrS[g]} max={9} color="var(--dr)" plus
                            onChange={v=>setXsDrS(o=>({...o,[g]:v}))}/>
                  : <Slider label="Max moves" value={lim[g]} max={CAP[g]} color="var(--dr)"
                            onChange={v=>setLim({...lim,[g]:v})}/>}
              </div>))}
            <div className={xsOnR ? '' : 'dis'}>{spanOpener('xs')}</div>
          </Stage>
          <Stage k="dr" name="Slice fix">
            <Seg small value={xsFixMode} onChange={setXsFixMode}
                 options={[['len','max moves'],['plus','shortest +n']]}/>
            {xsFixMode === 'len'
              ? <Slider label="Max moves" value={xsFixLen} max={7} color="var(--dr)" onChange={v=>setXsFixLen(Math.max(3, v))}/>
              : <>
                  <Slider label="Moves over the shortest" value={xsFixPlus} max={2} color="var(--dr)" plus onChange={setXsFixPlus}/>
                  <Check on={xsFixSep} onChange={setXsFixSep} help="perSide">Shortest per side (NISS)</Check>
                </>}
          </Stage>
          {finStage('xs')}
        </Route>)}

        {stab==='zc' && (
        <Route title="DR-0cXe" flow="EO / Shiftable EO → RZP → DR-0cXe" on={on["0c2e"] || on["0c4e"] || on["0c8e"]}
               open={openZc} onOpen={()=>setOpenZc(v=>!v)}>
          <Branch name="EO" on={zcEoOn} setOn={setZcEoOn}
                  open={zcOpenE} onOpen={()=>setZcOpenE(v=>!v)}>
            <Stage k="eo" name="EO">
              <Check on={zcEoX.same} onChange={zcEoX.setSame} help="sameEo">Same as DR</Check>
              <Slider label="Max moves" value={zcE.max} max={5} color="var(--eo)" onChange={zcE.setMax}/>
              <Check on={zcE.niss} onChange={zcE.setNiss}>NISS EO</Check>
              <Opener label="Details" count={zcE.pair ? <span className="cnt-s">FB {zcE.pairMax}</span> : 'default'} onClick={()=>setOpenEO('zc')}/>
            </Stage>
            <RzpStage r={zcRE} eoTop={zcE.max} onTrg={()=>setOpenTrg('zce')} onNiss={()=>setOpenNiss('zce')}/>
          </Branch>
          <Branch name="Shiftable EO" on={zcShOn} setOn={setZcShOn}
                  open={zcOpenS} onOpen={()=>setZcOpenS(v=>!v)}>
            <Stage k="eo" name="Shiftable EO">
              <Slider label="Max moves" value={zcSh} max={2} color="var(--eo)" onChange={setZcSh}/>
              <Check on={zcShNiss} onChange={setZcShNiss}>NISS during step</Check>
            </Stage>
            <RzpStage r={zcRS} eoTop={zcSh} wMax={4} onTrg={()=>setOpenTrg('zcs')} onNiss={()=>setOpenNiss('zcs')}/>
          </Branch>
          <Stage k="dr" name="DR-0cXe">
            {['0c2e','0c4e','0c8e'].map(g=>(
              <div key={g} className={'fam'+(on[g]?'':' off')}>
                <div className="fam-hd"><span>{LABEL[g]}</span>
                  <Switch on={on[g]} onChange={v=>setOn({...on,[g]:v})} label={LABEL[g]}/></div>
                <Slider label="Max moves" value={lim[g]} max={CAP[g]} color="var(--dr)"
                        onChange={v=>setLim({...lim,[g]:v})}/>
              </div>))}
            <div className={zcOnR ? '' : 'dis'}>{spanOpener('zc')}</div>
          </Stage>
          <Stage k="dr" name="DR">
            <Seg small value={zcDrMode} onChange={setZcDrMode}
                 options={[['len','max moves'],['plus','shortest +n']]}/>
            {zcDrMode === 'len'
              ? <Slider label="Max moves" value={zcDrLen} max={8} color="var(--dr)" onChange={v=>setZcDrLen(Math.max(1, v))}/>
              : <>
                  <Slider label="Moves over the shortest" value={zcDrPlus} max={2} color="var(--dr)" plus onChange={setZcDrPlus}/>
                  <Check on={zcDrSep} onChange={setZcDrSep} help="perSide">Shortest per side (NISS)</Check>
                  <Check on={zcDrTrig} onChange={setZcDrTrig} help="zcTrig">Prefer triggers</Check>
                </>}
          </Stage>
          {finStage('zc')}
        </Route>)}

        {stab==='ps' && (
        <Route title="pseudo DR" flow="EO or EO-0s8d → RZP → pseudo DR" on={on.pseudo}
               open={openPs} onOpen={()=>setOpenPs(v=>!v)}>
          <Branch name="EO" on={psLaneN} setOn={setPsLaneN}
                  open={psOpenN} onOpen={()=>setPsOpenN(v=>!v)}>
            <Stage k="eo" name="EO">
              <Check on={psEoX.same} onChange={psEoX.setSame} help="sameEo">Same as DR</Check>
              <Slider label="Max moves" value={psE.max} max={5} color="var(--eo)" onChange={psE.setMax}/>
              <Check on={psE.niss} onChange={psE.setNiss}>NISS EO</Check>
              <Opener label="Details" count={psE.pair ? <span className="cnt-s">FB {psE.pairMax}</span> : 'default'} onClick={()=>setOpenEO('ps')}/>
            </Stage>
            <RzpStage r={psRN} eoTop={psE.max} onTrg={()=>setOpenTrg('psn')} onNiss={()=>setOpenNiss('psn')}/>
          </Branch>
          <Branch name="EO-0s8d" on={psLaneZ} setOn={setPsLaneZ}
                  open={psOpenZ} onOpen={()=>setPsOpenZ(v=>!v)}>
            <Stage k="eo" name="EO-0s8d">
              <Slider label="Max moves" value={psEo0} max={2} color="var(--eo)" onChange={setPsEo0}/>
              <Check on={psNiss0} onChange={setPsNiss0}>NISS during step</Check>
            </Stage>
            <RzpStage r={psRZ} eoTop={psEo0} wMax={4} onTrg={()=>setOpenTrg('psz')} onNiss={()=>setOpenNiss('psz')}/>
          </Branch>
          <Stage k="dr" name="pseudo DR">
            <Slider label="Max moves" value={lim.pseudo} max={CAP.pseudo} color="var(--dr)"
                    onChange={v=>setLim({...lim, pseudo:v})}/>
            {spanOpener('ps')}
          </Stage>
          {finStage('ps')}
        </Route>)}

        <div className="set-ft">
          <button type="button" className="ghost" onClick={()=>setOpenPre(true)}>Presets</button>
          <button type="button" className="ghost" onClick={resetAll}>Reset defaults</button>
        </div>
      </aside>

      <main>
        <div className="res-bar">
          <Seg value={tab==='opt'?'opt':'list'} onChange={setTab}
               options={[['opt','Best solutions'],['list','All results']]}/>
          {tab==='opt' && raw && <span className="note">{raw.list.length.toLocaleString()} DR states searched</span>}
        </div>
        {askRe && !openPref && (
          <div className="modal-bg mid" onClick={()=>setNoRe(staleKey)}>
            <div className="ask" role="alertdialog" aria-label="Search again" onClick={e=>e.stopPropagation()}>
              <p>Some results are from the old settings ({Object.entries(staleOf).filter(([, v]) => v)
                .map(([k]) => nmT(({ dr:'DR', xs:'DR-Xs', ps:'pseudo DR', zc:'DR-0cXe' })[k])).join(', ')}).
                Search them again?</p>
              <div className="ask-bt">
                {/* to the setting that turns this question off (Settings > Search) */}
                <button type="button" className="ask-set" aria-label="Settings: Ask to search again"
                        title="Settings: Ask to search again" onClick={()=>{ setPrefPage('Search'); setOpenPref(true); }}><GearIcon size={18}/></button>
                <button type="button" className="ghost" onClick={()=>setNoRe(staleKey)}>No</button>
                <button type="button" className="go small" autoFocus onClick={()=>go(staleOf)}>Yes</button>
              </div>
            </div>
          </div>)}

        {tab==='opt' && <div className={'bgrid' + (pref.best2 ? ' two' : '')}><div className="bgrid-in">
          {/* two columns run top to bottom (EDH, wrong-axis DR, EO-free, ...), the break where
              the two halves are about the same height */}
          <div className="bfam">
          {groups.map(g => g.all.length
            ? <Best key={g.id} id={g.id} name={g.name} g={g} stale={drStale && staleNote}/>
            : <Empty key={g.id} name={g.name}
                     msg={busy && (!raw || raw.list.length === 0 || drPartial) ? 'Searching\u2026'
                          : raw ? (drStale && staleNote ? 'Settings changed since the search.' : 'No solution') : 'Not searched'}/>)}
          </div>

          {/* each family's ways in on their own, like DR's routes */}
          <div className="bfam">
          {xsOn && [['s', xsOnR, 'DR-Xs'], ['c', xsCoOn, 'CO first']].map(([l, o, nm]) => o && (
            xsBy[l] && xsBy[l].all.length
            ? <Best key={l} id={'xs' + l} name={nm} g={xsBy[l]} stale={xsStale && staleNote}/>
            : <Empty key={l} name={nm} msg={busy && !xsFinished ? 'Searching\u2026'
                                      : !xsSearched ? 'Not searched' : 'No solution'}/>))}
          </div>

          <div className="bfam">
          {on.pseudo && [['n', psLaneN, 'pseudo DR'], ['z', psLaneZ, 'EO-0s8d']].map(([l, o, nm]) => {
            if(!o) return null;
            const q = psBy[l];
            return q && !(capOf('ps') && q.total > capOf('ps'))
            ? <section className="rcard" key={l}>
                <div className="rcard-hd"><h2>{nmT(nm)}</h2>
                  <span className="best"><b>{q.total}</b> moves</span></div>
                {psStale && staleNote && <p className="stat">Settings changed since the search.</p>}
                <SolCard pref={prefR} q={q} onCopy={k => copyQ('ps' + l, q, k)} copied={cpOf('ps' + l)}/>
              </section>
            : <Empty key={l} name={nm} msg={!(res && res.pseudo) ? (busy ? 'Searching\u2026' : 'Not searched')
                                          : q ? overMsg(capOf('ps')) : 'No solution'}/>; })}
          </div>

          <div className="bfam">
          {zcOn && zcOnR && [['e', zcEoOn, 'DR-0cXe'], ['s', zcShOn, 'Shiftable EO']].map(([l, o, nm]) => o && (
            zcRoute && zcRoute[l] && zcRoute[l].all.length
            ? <Best key={l} id={'zc' + l} name={nm} g={zcRoute[l]} stale={zcStale && staleNote}/>
            : <Empty key={l} name={nm} msg={busy && (!zcDone || !(zcRoute && zcRoute.__fin)) ? 'Searching\u2026' : !zcSearched ? 'Not searched'
                                           : !(zcRoute && zcRoute.__fin) ? 'Not finished' : 'No solution'}/>))}
          </div>
        </div></div>}

        {tab!=='opt' && <div className="ltab"><Seg value={ltab} onChange={setLtab} options={FAMS}/></div>}
        {tab!=='opt' && ltab==='DR' && List({ goals: ['DR'], name: 'DR' })}
        {tab!=='opt' && ltab==='Xs' && List({ goals: ['fe1s','fe2s','fe3s'], name: 'DR-Xs' })}
        {tab!=='opt' && ltab==='ps' && List({ goals: ['pseudo'], name: 'pseudo DR' })}
        {tab!=='opt' && ltab==='zc' && List({ goals: ['0c2e','0c4e','0c8e'], name: 'DR-0cXe' })}
      </main>
      </div>
      </div>

      {openPref && (
      <div className="modal-bg" onClick={()=>setOpenPref(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            {prefPage != null
              ? <span className="pref-crumb"><button type="button" className="ghost pref-back" onClick={()=>setPrefPage(null)}>&lsaquo; Settings</button>{prefPage}</span>
              : <span>Settings</span>}
            <button type="button" className="ghost" onClick={()=>setPref(prefPage && PREF_KEYS[prefPage]
              ? Object.fromEntries(PREF_KEYS[prefPage].map(k => [k, PREF_DEF[k]])) : { ...PREF_DEF })}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenPref(false)}>&times;</button>
          </div>
          <div className="modal-body pref">
            {prefPage == null && (<div className="pref-home">
              {PREF_PAGES.map(([k, d]) => (
                <button type="button" key={k} className="pref-go" onClick={()=>setPrefPage(k)}>
                  <span className="pg-n">{k}</span><span className="pg-d">{nmT(d)}</span><span className="pg-c" aria-hidden="true">&rsaquo;</span></button>))}
            </div>)}
            {prefPage === 'Names' && (<>
            <PSec title="Families">
              <div className="prow col"><span>DR-Xs</span>
                <Seg small raw value={NAMES.xs} onChange={v=>setPref({ nameXs: v })}
                     options={NAME_OPTS.xs.map(n => [n, n])}/></div>
              <div className="prow col"><span>pseudo DR</span>
                <Seg small raw value={NAMES.ps} onChange={v=>setPref({ namePs: v })}
                     options={NAME_OPTS.ps.map(n => [n, n])}/></div>
              <div className="prow col"><span>AR (EO → AR → DR)</span>
                <Seg small raw value={NAMES.ar} onChange={v=>setPref({ nameAr: v })}
                     options={NAME_OPTS.ar.map(n => [n, n])}/></div>
            </PSec>
            <PSec title="Slice EO">
              <div className="prow col"><span>Slice EO</span>
                <Seg small raw value={pref.seoName} onChange={v=>setPref({ seoName: v })}
                     options={[['Slice EO','Slice EO'],['sEO','sEO']]}/></div>
              <div className="prow col"><span>misoriented Slice EO</span>
                <Seg small raw value={pref.misName} onChange={v=>setPref({ misName: v })}
                     options={[['misoriented Slice EO','misoriented Slice EO'],['misoriented sEO','misoriented sEO'],
                               ['mis-sEO','mis-sEO']]}/></div>
            </PSec>
            </>)}
            {prefPage === 'Recon' && (<>
            {/* the recon of a sample as the settings write it, kept in view while they change;
                the lines a change touched light up */}
            <div className="prev-wrap">
              <div className="prev-hd"><span className="prev-t">Preview</span>
                <Seg small raw inline value={prevS} onChange={setPrevS}
                     options={RECON_SAMPLES.map(([k, n]) => [k, nmT(n)])}/></div>
              <ReconPreview id={prevS} f={{ ...prefR, scr: "R' U' F ... R' U' F" }}/></div>

            <PSec title="Comments">
              <div className="prow"><span>Comment mark</span>
                <input type="text" className="pin" value={pref.mark} maxLength={4} aria-label="Comment mark"
                       onChange={e=>setR({ mark: e.target.value })}/></div>
              <Check on={pref.markSp !== false} onChange={v=>setR({ markSp: v })}>Space after the mark</Check>
              <Check on={pref.comma !== false} onChange={v=>setR({ comma: v })} help="comma">Commas between the parts</Check>
              <Check on={!!pref.lower} onChange={v=>setR({ lower: v })}>Lower-case labels</Check>
            </PSec>

            <PSec title="Move count">
              <Seg small value={pref.count} onChange={v=>setR({ count: v })}
                   options={[['total','total'],['step','step'],['both','step/total'],['none','off']]}/>
              <div className={'sub-set' + (pref.count === 'none' ? ' dis' : '')}>
                <Check on={pref.paren} onChange={v=>setR({ paren: v })}>Count in ( )</Check>
                <div className={pref.count === 'total' ? 'dis' : ''}>
                  <Check on={!!pref.cancelN} onChange={v=>setR({ cancelN: v }, prevS === 'sh' ? null : 'ps')} help="cancelN">Cancellations as 8-1</Check></div></div>
            </PSec>

            <PSec title="Lines">
              <div className="prow"><span className="chk-l"><span>Empty step</span><Help k="empty" name="Empty step"/></span>
                <input type="text" className="pin" value={pref.empty == null ? '.' : pref.empty} maxLength={4}
                       aria-label="Empty step" onChange={e=>setR({ empty: e.target.value })}/></div>
              <Check on={pref.rzpOwn !== false} onChange={v=>setR({ rzpOwn: v })} help="rzpOwn">RZP on its own line</Check>
              <div className={'sub-set' + (pref.rzpOwn !== false ? ' dis' : '')}>
                <Check on={!!pref.rzpComma} onChange={v=>setR({ rzpComma: v })} help="rzpComma">Comma after the RZP</Check></div>
              <div className={'sub-set prow' + (pref.rzpOwn !== false ? '' : ' dis')}><span>Named</span>
                <Seg small raw inline value={pref.rzpLab || 'rzp'} onChange={v=>setR({ rzpLab: v })}
                     options={[['cls','DR-4c4e'],['rzp','RZP'],['rzpcls','RZP 4c4e']]}/></div>
              <Check on={pref.htrLine} onChange={v=>setR({ htrLine: v })} help="htrLine">Split the finish at HTR</Check>
              <div className="prow"><span>Last line</span>
                <Seg small raw inline value={pref.finLab === 'solved' ? 'solved' : 'finish'} onChange={v=>setR({ finLab: v })}
                     options={[['finish','finish'],['solved','solved']]}/></div>
            </PSec>

            <PSec title="EO axes">
              {EO_AX_ROWS.map(([k, name, lab, smp]) => {
                const ax = /\u2192/.test(lab) ? 'RL\u2192FB' : /\((\w+)/.exec(lab)[1];
                return (<div className="prow col" key={k}><span>{name}</span>
                  <Seg small raw value={pref[k] || 'off'} onChange={v=>setR({ [k]: v }, prevS === smp ? null : smp)}
                       options={[['off','off'],['ax',ax],['axis',ax + '-axis'],['paren','(' + ax + ')']]}/>
                  {k === 'axSEO' && <div className={'sub-set' + (pref.axSEO && pref.axSEO !== 'off' ? '' : ' dis')}>
                    <Check on={pref.seoSlice !== false} onChange={v=>setR({ seoSlice: v }, 'xs')}>Write the slice (E-slice)</Check></div>}
                  {k === 'axSH' && <div className={'sub-set prow' + (pref.axSH && pref.axSH !== 'off' ? '' : ' dis')}><span>Axes</span>
                    <Seg small raw inline value={pref.shAxW || 'both'} onChange={v=>setR({ shAxW: v }, 'sh')}
                         options={[['both','RL\u2192FB'],['from','RL'],['to','FB']]}/></div>}
                </div>); })}
            </PSec>

            <PSec title="EO lines">
              <Check on={pref.seoXsYd !== false} onChange={v=>setR({ seoXsYd: v }, 'xs')}>Slice EO: write the EO-XsYd</Check>
              <div className="prow col"><span>Shiftable EO</span>
                <Seg small raw value={pref.shLab || 'xs'} onChange={v=>setR({ shLab: v }, 'sh')}
                     options={[['xs','EO-XsXd'],['name','Shiftable EO'],['both','Shiftable EO (EO-XsXd)']]}/></div>
              <div className={pref.rzpOwn !== false && pref.rzpLab !== 'rzp' ? '' : 'dis'}
                   title="Shows on an RZP line of its own, named by its class">
                <Check on={pref.zeroF} onChange={v=>setR({ zeroF: v }, 'ef')} help="zeroF">EO-free: write 0fs / 0fd</Check></div>
              <p className="fam-ex"><code>{eoLabel('EO (UD)', pref)}</code><br/><code>{eoLabel('sEO 0s4d (FB, E-slice)', pref)}</code><br/><code>{eoLabel('EO-2s2d (RL\u2192FB)', pref)}</code></p>
            </PSec>

            <PSec title="DR lines">
              <Seg small value={pref.drWord || 'space'} onChange={v=>setR({ drWord: v })}
                   options={[['space','DR 4b2 2e'],['dr','DR'],['sub','HTR subset'],['both','both']]}/>
              <Check on={!!pref.drAx} onChange={v=>setR({ drAx: v })}>Write the DR axis</Check>
              <Check on={!!pref.drNoE} onChange={v=>setR({ drNoE: v })}>Leave out the edges</Check>
              <Check on={pref.fixName === true} onChange={v=>setR({ fixName: v }, 'xs')} help="fixName">DR-Xs: write "slice fix"</Check>
              <p className="fam-ex"><code>{drLabel('DR (FB, 4a1,4e)', pref)}</code></p>
            </PSec>

            <PSec title={nmT('DR-Xs, pseudo DR and DR-0cXe lines')}>
              <Check on={pref.famSub !== false} onChange={v=>setR({ famSub: v }, prevS === 'ps' || prevS === 'sh' ? null : 'xs')}>Write the HTR subset</Check>
              <Check on={!!pref.famCF} onChange={v=>setR({ famCF: v }, prevS === 'ps' || prevS === 'sh' ? null : 'xs')} help="cf">Write the color and face</Check>
              <div className={'prow' + (pref.famSub === false ? ' dis' : '')}><span>{nmT('DR-Xs')}</span>
                <Seg small inline value={pref.xsStyle === 'short' ? 'short' : 'name'} onChange={v=>setR({ xsStyle: v }, 'xs')}
                     options={[['name','DR-1s' + sepOf(pref) + '4b2'],['short','4b2-1s']]}/></div>
              <p className="fam-ex"><code>{famLabel('DR-1s (FB, 4b2, layer UD)', pref)}</code><br/>
                <code>{famLabel('pseudo DR (FB, 4b2, layer UD)', pref)}</code></p>
            </PSec>

            <PSec title="Layout">
              <Check on={!!pref.scrLine} onChange={v=>setR({ scrLine: v })}>Scramble in Copy recon</Check>
              <Check on={pref.align} onChange={v=>setR({ align: v })}>Line up the comments</Check>
              <Check on={pref.full} onChange={v=>setR({ full: v })}>Add the whole solution</Check>
              <div className={'sub-set' + (pref.full ? '' : ' dis')}>
                <Check on={pref.fullCount} onChange={v=>setR({ fullCount: v })}>with its move count</Check></div>
            </PSec>
            </>)}
            {prefPage === 'Display' && (<>
            <PSec title="Appearance">
              <div className="prow"><span>Theme</span>
                <Seg small inline value={pref.theme} onChange={v=>setPref({ theme: v })}
                     options={[['dark','dark'],['light','light']]}/></div>
              <div className="prow"><span>Text size</span>
                <Seg small inline value={pref.size} onChange={v=>setPref({ size: v })}
                     options={[['s','small'],['m','normal'],['l','large']]}/></div>
              <div className="prow"><span>Object size</span>
                <span className="zrow">
                  <input type="range" min={70} max={150} step={1} aria-label="Object size"
                         value={Math.round((pref.zoom || 1) * 100)}
                         onChange={e=>setPref({ zoom: +e.target.value / 100 })}/>
                  <span className="zval">{Math.round((pref.zoom || 1) * 100)}%</span>
                  <button type="button" className="ghost" onClick={()=>setPref({ zoom: 1 })}>Default</button>
                </span></div>
              <div className="prow"><span>Layout</span>
                <Seg small inline value={pref.layout} onChange={v=>setPref({ layout: v })}
                     options={[['auto','auto'],['side','side by side'],['stack','one column']]}/></div>
            </PSec>
            <PSec title="Best solutions">
              <Check on={pref.others !== false} onChange={v=>setPref({ others: v })} help="others">Show the other solutions</Check>
              <Check on={!!pref.best2} onChange={v=>setPref({ best2: v })} help="best2">Two columns on wide screens</Check>
              <Check on={pref.solLine !== false} onChange={v=>setPref({ solLine: v })} help="solLine">Solution line and Copy solution</Check>
              <Check on={!!pref.frShow} onChange={v=>setPref({ frShow: v })} help="frShow">FR subsets in All results</Check>
            </PSec>
            <PSec title="(?) notes">
              <Check on={pref.helpOn !== false} onChange={v=>setPref({ helpOn: v })}>Show (?) notes</Check>
              <div className={'prow' + (pref.helpOn !== false ? '' : ' dis')}><span>Language</span>
                <Seg small raw inline value={pref.helpLang === 'ja' ? 'ja' : 'en'} onChange={v=>setPref({ helpLang: v })}
                     options={[['en','English'],['ja','日本語']]}/></div>
            </PSec>
            <PSec title="Cube net">
              <Check on={!!pref.net} onChange={v=>setPref({ net: v })}>Show the cube net</Check>
              <div className="prow"><span>Colours</span>
                <button type="button" className="ghost" onClick={()=>setPref({ faceCol: { ...PREF_DEF.faceCol } })}>Default</button></div>
              {'UFRLBD'.split('').map(fc => {
                const cur = (pref.faceCol || PREF_DEF.faceCol)[fc];
                return (<div className="prow" key={fc}><span>{fc}</span>
                  <span className="swr" role="radiogroup" aria-label={fc + ' face colour'}>
                    {Object.keys(CUBE_COL).map(c => (
                      <button type="button" key={c} role="radio" aria-checked={cur === c} aria-label={c}
                              title={c} className={'sw-c' + (cur === c ? ' on' : '')} style={{ '--sc': CUBE_COL[c] }}
                              onClick={()=>setPref({ faceCol: { ...(pref.faceCol || PREF_DEF.faceCol), [fc]: c } })}/>))}
                  </span></div>); })}
              <div className="net-prev"><CubeNet fl={A ? A.facelets('') : null} col={pref.faceCol}/></div>
            </PSec>
            </>)}
            {prefPage === 'Search' && (<>
            <PSec title="Step limits">
              <Check on={!!pref.limPlus} onChange={v=>setPref({ limPlus: v })} help="limPlus">One more move on every step limit</Check>
            </PSec>
            <PSec title="After a change">
              <Check on={pref.askRe !== false} onChange={v=>setPref({ askRe: v })} help="askRe">Ask to search again</Check>
            </PSec>
            </>)}
          </div>
        </div>
      </div>)}

      {openXsT && (
      <div className="modal-bg" onClick={()=>setOpenXsT(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>{nmT('DR-Xs triggers')}</span>
            <button type="button" className="ghost" onClick={()=>{setXsTrg(TRG.map(()=>true)); setXsFeTrg(A.XS_FE_TRIGGERS.map(()=>true));}}>All</button>
            <button type="button" className="ghost" onClick={()=>{setXsTrg(TRG.map(()=>false)); setXsFeTrg(A.XS_FE_TRIGGERS.map(()=>false));}}>None</button>
            <button type="button" className="ghost" onClick={()=>{setXsTrg(null); setXsFeTrg(null);}}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenXsT(false)}>&times;</button>
          </div>
          <div className="modal-body pref">
            <h3>DR triggers</h3>
            <div className="trg">
              {TRG.map((t,i)=>(
                <button type="button" key={i} className={'chip'+(xsTrgE[i]?' on':'')} aria-pressed={!!xsTrgE[i]}
                      onClick={()=>{const a=[...xsTrgE];a[i]=!a[i];setXsTrg(a);}}>
                  <span className="mv">{t}</span><span className="k">{TRGDRM[i]}</span>
                </button>))}
            </div>
            <h3>{nmT('DR-Xs triggers')}</h3>
            <div className="trg">
              {A && A.XS_FE_TRIGGERS.map((t,i)=>(
                <button type="button" key={i} className={'chip'+(xsFeE[i]?' on':'')} aria-pressed={!!xsFeE[i]}
                      onClick={()=>{const a=[...xsFeE];a[i]=!a[i];setXsFeTrg(a);}}>
                  <span className="mv">{t}</span><span className="k">{A.XS_FE_CLASS[i]}</span>
                </button>))}
            </div>
          </div>
        </div>
      </div>)}

      {openHist && (
      <div className="modal-bg" onClick={()=>setOpenHist(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>Past scrambles</span>
            {hist.length > 0 && <button type="button" className="ghost" onClick={()=>{
              if(window.confirm('Remove all ' + hist.length + ' past scrambles?')) histSet(() => []); }}>Clear all</button>}
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenHist(false)}>&times;</button>
          </div>
          <div className="modal-body">
            {hist.length ? (
            <ul className="hist">
              {hist.map(x => (
              <li key={x.s}>
                <button type="button" className={'hs' + (x.s === scr.trim().replace(/\s+/g, ' ') ? ' cur' : '')}
                        onClick={()=>{ setScr(x.s); setOpenHist(false); }} title="Put this scramble in the box">
                  <code>{x.s}</code><small>{histTime(x.t)}</small>
                </button>
                <button type="button" className="hx" aria-label="Remove" title="Remove"
                        onClick={()=>histSet(h => h.filter(y => y.s !== x.s))}>&times;</button>
              </li>))}
            </ul>)
            : <p className="hist-e">No scrambles yet. Each scramble you search is kept here.</p>}
          </div>
        </div>
      </div>)}

      {openEO && (
      <div className="modal-bg" onClick={()=>setOpenEO(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>{nmT({ dr:'EO details', ps:'pseudo DR: EO details', zc:'DR-0cXe: EO details' }[openEO])}</span>
            <button type="button" className="ghost" onClick={()=>{eoD.setPair(true);eoD.setPairMax(5);}}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenEO(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <Check on={eoD.pair} onChange={eoD.setPair} help="eoDet">FB-type EO</Check>
            {eoD.pair && <Slider label="Max moves" value={eoD.pairMax} max={5}
                               color="var(--eo)" onChange={eoD.setPairMax}/>}
          </div>
        </div>
      </div>)}

      {openRzpD && (
      <div className="modal-bg" onClick={()=>setOpenRzpD(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>DR: NISS</span>
            <button type="button" className="ghost" onClick={()=>{ setRzpBefore(true); setRzpBy('all'); setRzpByLen(3); setRzpByN(50); setRzpDuring(false);
              setArmSw(false); setArmMode('sub7'); setArmPct(30); setArmThr({}); }}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenRzpD(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <NissBox before={rzpBefore} setBefore={setRzpBefore} by={rzpBy} setBy={setRzpBy} len={rzpByLen} setLen={setRzpByLen}
                     n={rzpByN} setN={setRzpByN} during={rzpDuring} setDuring={setRzpDuring}
                     cnt={rzpBy === 'count' ? cntOf({ kind: 'eo', max: eoMax, niss: nissEO, pair: pairEO ? pairEOMax : 0 }) : null}/>
            <div className="nis-sec"/>
            <Check on={armSw} onChange={setArmSw} help="armSw">Switch by ARM + pairs</Check>
            <div className={'prow' + (armSw ? '' : ' dis')}><span>Rule</span>
              <Seg small value={armMode} options={[['sub7','sub-7 rate'],['table','table'],['custom','custom']]}
                   onChange={m => { if(m === 'custom' && !Object.keys(armThr).length && A)
                       setArmThr(armThr30);          // the custom rule starts from sub-7 rate 30 %
                     setArmMode(m); }}/></div>
            <div className={'prow' + (armSw && armMode === 'sub7' ? '' : ' dis')}><span className="chk-l"><span>Sub-7 at least</span><Help k="armPct" name="Sub-7 at least"/></span>
              <span className="zrow">
                <input type="range" min={0} max={100} step={5} aria-label="Sub-7 at least"
                       value={armPct} onChange={e=>setArmPct(+e.target.value)}/>
                <span className="zval">{armPct}%</span>
              </span></div>
            {(() => {
              // the classes of the selected DR triggers, in the order of the trigger list
              const classes = [...new Set(TRGDRM.filter((c, i) => trg[i]))];
              const cls = classes.includes(armCls) ? armCls : classes[0];
              const arName = k => 'AR-' + k[0] + 'c' + k[1] + 'e';
              // every (ARM, pairs) of this class that can occur, with its sub-7 rate
              const cells = A ? [...A.SUB7].filter(([k]) => k.startsWith(cls + '|'))
                .map(([k, v]) => { const [, arm, pr] = k.split('|'); return { arm, p: +pr, v }; }) : [];
              const pairs = [...new Set(cells.map(c => c.p))].sort((x, y) => y - x);
              const custom = armMode === 'custom';
              const passes = c => armMode === 'sub7' ? c.v >= armPct
                : (() => { const R = A && A.ARM_RULES[cls]; if(!R) return true;
                           return c.p >= R.all || (R.by[c.p] || []).includes(c.arm); })();
              const rate = (arm, p) => { const c = cells.find(x => x.arm === arm && x.p === p); return c ? c.v : null; };
              // custom: each ARM sits in the row of its threshold (it switches at that many pairs
              // or more), or in "never" below 0 pairs; it is dragged to another row to change it
              const arms = [...new Set(cells.map(c => c.arm))]
                .sort((x, y) => Math.max(...cells.filter(c => c.arm === y).map(c => c.v)) - Math.max(...cells.filter(c => c.arm === x).map(c => c.v)));
              const thr = arm => { const n = armThrE[cls + '|' + arm]; return n == null ? -1 : n; };
              const rows = [...pairs, -1];
              const setThr = (arm, n) => setArmThr(o => ({ ...(Object.keys(o).length ? o : armThr30), [cls + '|' + arm]: n }));
              // the row under the pointer (the dragged chip itself sits under it, so look through it)
              const rowAt = e => { const td = document.elementsFromPoint(e.clientX, e.clientY)
                  .find(el => el.matches && el.matches('td[data-thr]'));
                return td ? +td.dataset.thr : null; };
              const chip = (arm, at) => { const k = cls + '|' + arm, d = armDrag && armDrag.k === k ? armDrag : null;
                const v = at >= 0 ? rate(arm, at) : null;
                return <button type="button" key={arm} className={'arm-c arm-b' + (d && d.moved ? ' drag' : '')}
                  aria-label={arName(arm) + (at >= 0 ? ', switches at ' + at + ' pairs or more' : ', never switches') + '. Arrow keys move it.'}
                  style={d && d.moved ? { transform: 'translate(' + d.dx + 'px,' + d.dy + 'px)' } : undefined}
                  onKeyDown={e => { const r = rows.indexOf(at);
                    if(e.key === 'ArrowUp' && r > 0){ e.preventDefault(); setThr(arm, rows[r - 1]); }
                    if(e.key === 'ArrowDown' && r < rows.length - 1){ e.preventDefault(); setThr(arm, rows[r + 1]); } }}
                  onPointerDown={e => { if(e.button) return; try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(_){}
                    setArmDrag({ k, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false, over: at }); }}
                  onPointerMove={e => { if(!d) return; const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
                    setArmDrag({ ...d, dx, dy, moved: d.moved || Math.hypot(dx, dy) > 5, over: rowAt(e) }); }}
                  onPointerUp={e => { if(!d) return; const to = d.moved ? rowAt(e) : null;
                    setArmDrag(null); if(to != null && to !== at) setThr(arm, to); }}
                  onPointerCancel={() => setArmDrag(null)}>{arName(arm)}{v != null && <> <i>{v.toFixed(1)}%</i></>}</button>; };
              return (<div className={armSw ? '' : 'dimmed'}>
                <h3 className="arm-h">Switch rule {armMode === 'sub7' ? 'at sub-7 \u2265 ' + armPct + '%' : custom ? '(custom: drag an ARM to the fewest pairs it switches at)' : 'by the table'}</h3>
                {classes.length > 1 && <Seg small raw value={cls} onChange={setArmCls}
                                            options={classes.map(c => [c, 'DR-' + c])}/>}
                {custom ? (
                <table className="arm-t">
                  <thead><tr><th>pairs</th><th>switches at this many pairs or more</th></tr></thead>
                  <tbody>{rows.map(pr => (
                    <tr key={pr}><td>{pr >= 0 ? pr : 'never'}</td>
                      <td data-thr={pr} className={armDrag && armDrag.moved && armDrag.k.startsWith(cls + '|') && armDrag.over === pr ? 'arm-over' : ''}>
                        {arms.filter(a => thr(a) === pr).map(a => chip(a, pr))}</td></tr>))}</tbody>
                </table>) : (
                <table className="arm-t">
                  <thead><tr><th>pairs</th><th>switch</th><th>do not switch</th></tr></thead>
                  <tbody>{pairs.map(pr => {
                    const row = cells.filter(c => c.p === pr).sort((x, y) => y.v - x.v);
                    const yes = row.filter(passes), no = row.filter(c => !passes(c));
                    const list = l => l.map(c => <span className="arm-c" key={c.arm}>{arName(c.arm)} <i>{c.v.toFixed(1)}%</i></span>);
                    return (<tr key={pr}><td>{pr}</td>
                      <td>{!no.length ? <b>always</b> : !yes.length ? <b>never</b> : list(yes)}</td>
                      <td>{no.length && yes.length ? list(no) : ''}</td></tr>);
                  })}</tbody>
                </table>)}
                <p className="note">DR-{cls} after the switch. AR-XcYe: X corners whose DR-colour sticker faces the third axis, Y DR-slice edges in the third axis's slice. % is the chance of a DR in 6 moves or fewer.{armMode === 'table' && !(A && A.ARM_RULES[cls]) ? ' The table has no rule for this class, so it is not cut.' : ''}</p>
              </div>);
            })()}
          </div>
        </div>
      </div>)}

      {openSub && (
      <div className="modal-bg" onClick={()=>{ setOpenSub(false); setDview(null); }}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>{dview === 'sub' ? 'HTR subset limits'
                   : dview === 'qt' ? 'HTR subset QT limits'
                   : dview === 'fin' ? nmT({ dr:'', xs:'DR-Xs: ', ps:'pseudo DR: ', zc:'DR-0cXe: ' }[qtFam]) + 'Finish details'
                   : 'DR details'}</span>
            <button type="button" className="ghost" onClick={()=>{
              if(!dview || dview === 'sub'){ setSubOn(true); setSubLim({...A.SUB_DEF}); }
              if(dview !== 'sub') setQtSub(QT_DEF()); }}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>{ setOpenSub(false); setDview(null); }}>&times;</button>
          </div>
          <div className="modal-body">
            {!dview && <>
              <Opener label="HTR subset limits" onClick={()=>setDview('sub')} sw={{ on: subOn, onChange: setSubOn }} count={subCount}/>
              <Opener label="HTR subset QT limits" onClick={()=>setDview('qt')} count={qtCount}/>
            </>}
            {dview === 'fin' && <>
              <Opener label="QT limits" onClick={()=>setDview('qt')} count={qtCountOf(qtFam)}/>
            </>}
            {dview === 'sub' && <>
            <div className="dsec-hd"><span>on</span><Switch on={subOn} onChange={setSubOn} label="HTR subset limits"/></div>
            <div className={'subgrid' + (subOn ? '' : ' dimmed')}>
              <div className="subrow hd">
                <span>subset</span><span>all</span>
                {SUB_E.map(e=>(<span key={e}>{e}e</span>))}
              </div>
              {SUB_ROWS.map(ks=>{ const n = ks[0];
                const put = (k0, v) => setSubLim(o=>{ const q={...o};
                  for(const m of ks){ const k = m + k0; if(v==null) delete q[k]; else q[k]=v; } return q; });
                return (
                <div className="subrow" key={n}>
                  <span className="sname">{ks.join('/')}</span>
                  <input type="number" min={4} max={A.SUB_MAX} value={subLim[n] ?? ''}
                         onChange={ev=>put('', ev.target.value === '' ? null : +ev.target.value)}/>
                  {SUB_E.map(e=>{
                    const k = n + ',' + e + 'e';
                    return (<input key={e} type="number" min={4} max={A.SUB_MAX}
                      placeholder={String(subLim[n] ?? '')} value={subLim[k] ?? ''}
                      onChange={ev=>put(',' + e + 'e', ev.target.value === '' ? null : +ev.target.value)}/>);
                  })}
                </div>); })}
            </div></>}
            {dview === 'qt' && <>
            <div className="dsec-hd"><span>all</span>
              <Seg small value={qtAll} onChange={v=>setQtSub(Object.fromEntries(QT_SUBS.map(n=>[n, v])))} options={QT_OPT}/></div>
            <div className="qtgrid">
              {QT_ROWS.map(ks=>(
                <div className="qtsub" key={ks[0]}>
                  <span className="sname">{ks.map(k=>QT_NAME[k] || k).join('/')}<span className="qtmin">min {qtMin(ks[0])}</span></span>
                  <Seg small value={qtSub[ks[0]]} onChange={v=>setQtSub(o=>{ const q={...o}; for(const k of ks) q[k]=v; return q; })} options={QT_OPT}/>
                </div>))}
            </div></>}
          </div>
        </div>
      </div>)}

      {openDrD && (
      <div className="modal-bg" onClick={()=>setOpenDrD(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>DR details</span>
            <button type="button" className="ghost" onClick={()=>{ setSubOn(true); if(A) setSubLim({...A.SUB_DEF});
              setBrkOn(false); setBrkT(BRK_DEF); setSpanOn(false); setSpan(1); }}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenDrD(false)}>&times;</button>
          </div>
          <div className="modal-body pref det">
            <section>
              <div className="dsec-hd"><h3 className="chk-l">HTR subset limits<Help k="sub" name="HTR subset limits"/></h3><Switch on={subOn} onChange={setSubOn} label="HTR subset limits"/></div>
              <div className={'prow' + (subOn ? '' : ' dis')}><span className="cnt-s">{subCount}</span>
                <button type="button" className="ghost" onClick={()=>{ setOpenDrD(false); setQtFam('dr'); setDview('sub'); setOpenSub(true); }}>
                  Edit the limits</button></div>
            </section>
            <section>
              <div className="dsec-hd"><h3 className="chk-l">DR-breaking<Help k="brk" name="DR-breaking"/></h3><Switch on={brkOn} onChange={setBrkOn} label="DR-breaking"/></div>
              <div>
                <BrkOpts t={brkT} setT={setBrkT} off={!brkOn}/>
              </div>
            </section>
            <section>
              <div className="dsec-hd"><h3 className="chk-l">From one RZP<Help k="span" name="From one RZP"/></h3><Switch on={spanOn} onChange={setSpanOn} label="From one RZP"/></div>
              <div className={spanOn ? '' : 'dis'}>
                <Seg value={span} onChange={setSpan} options={[0, 1, 2].map(n => [n, 'shortest +' + n])}/>
              </div>
            </section>
          </div>
        </div>
      </div>)}

      {openPre && (
      <div className="modal-bg" onClick={()=>setOpenPre(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>Presets</span>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenPre(false)}>&times;</button>
          </div>
          <div className="modal-body pref">
            <div className="prow"><input type="text" className="pin wide" value={preName} placeholder="name"
                     aria-label="Preset name" onChange={e=>setPreName(e.target.value)}/>
              <button type="button" className="ghost" disabled={!preName.trim()}
                      onClick={()=>{ savePresets({ ...presets, [preName.trim()]: snapNow() }); setPreName(''); }}>
                Save the current settings</button></div>
            {Object.keys(presets).length === 0 && <p className="stat">No presets yet.</p>}
            {Object.keys(presets).sort().map(n => (
              <div className="prow" key={n}><span>{n}</span>
                <span className="pre-bt">
                  <button type="button" className="ghost" onClick={()=>{ loadSnap(presets[n]); setOpenPre(false); }}>Load</button>
                  <button type="button" className="ghost" onClick={()=>{ savePresets({ ...presets, [n]: snapNow() }); }}>Overwrite</button>
                  <button type="button" className="ghost" onClick={()=>{ const p = { ...presets }; delete p[n]; savePresets(p); }}>Delete</button>
                </span></div>))}
          </div>
        </div>
      </div>)}

      {openSeo && (
      <div className="modal-bg" onClick={()=>setOpenSeo(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>Slice EO details</span>
            <button type="button" className="ghost" onClick={()=>{ setXsSeoNiss(true); setXsSnOn(false); setXsSn(1); setXsSmOn(false); setXsSm(1); }}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenSeo(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <div className="dsec-hd"><h3 className="chk-l">NISS slice EO</h3>
              <Switch on={xsSeoNiss} onChange={setXsSeoNiss} label="NISS slice EO"/></div>
            <div className={'dsec-hd' + (xsSeoNiss ? '' : ' dis')}><h3 className="chk-l">Own limit for NISS slice EO<Help k="seoNissLim" name="Own limit for NISS slice EO"/></h3>
              <Switch on={xsSnOn} onChange={setXsSnOn} label="Own limit for NISS slice EO"/></div>
            <div className={xsSeoNiss && xsSnOn ? '' : 'dis'}>
              <Slider label="Max moves" value={xsSn} max={2} color="var(--eo)" onChange={setXsSn} fixed/>
            </div>
            <div className="dsec-hd"><h3 className="chk-l">Own limit for misoriented slice EO<Help k="seoMisLim" name="Own limit for misoriented slice EO"/></h3>
              <Switch on={xsSmOn} onChange={setXsSmOn} label="Own limit for misoriented slice EO"/></div>
            <div className={xsSmOn ? '' : 'dis'}>
              <Slider label="Max moves" value={xsSm} max={2} color="var(--eo)" onChange={setXsSm} fixed/>
            </div>
          </div>
        </div>
      </div>)}

      {openSpan && (
      <div className="modal-bg" onClick={()=>setOpenSpan(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>{nmT(({ dr:'DR', xs:'DR-Xs', ps:'pseudo DR', zc:'DR-0cXe' })[openSpan])} details</span>
            <button type="button" className="ghost" onClick={()=>spanSet(openSpan, { on: false, n: 1 })}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenSpan(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <div className="dsec-hd"><h3 className="chk-l">From one {openSpan === 'xs' ? 'RZP-Xs' : 'RZP'}<Help k="span" name="From one RZP"/></h3>
              <Switch on={spanGet(openSpan).on} onChange={v=>spanSet(openSpan, { on: v })} label="From one RZP"/></div>
            <div className={spanGet(openSpan).on ? '' : 'dis'}>
              <Seg value={spanGet(openSpan).n} onChange={v=>spanSet(openSpan, { n: v })} options={[0, 1, 2, 3].map(n => [n, 'shortest +' + n])}/>
            </div>
          </div>
        </div>
      </div>)}

      {openBrk && (
      <div className="modal-bg" onClick={()=>setOpenBrk(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>DR-breaking</span>
            <button type="button" className="ghost" onClick={()=>{ setBrkOn(true); setBrkT(BRK_DEF); }}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenBrk(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <div className="dsec-hd"><span>on</span><Switch on={brkOn} onChange={setBrkOn} label="DR-breaking"/></div>
            <div>
              <BrkOpts t={brkT} setT={setBrkT} off={!brkOn}/>
            </div>
          </div>
        </div>
      </div>)}

      {openEF && (
      <div className="modal-bg" onClick={()=>setOpenEF(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>EO-free triggers</span>
            <button type="button" className="ghost" onClick={()=>setEfTrg(EF.map(()=>true))}>All</button>
            <button type="button" className="ghost" onClick={()=>setEfTrg(EF_DEF())}>Default</button>
            <button type="button" className="ghost" onClick={()=>setEfTrg(EF.map(()=>false))}>None</button>
            <button type="button" className="ghost" onClick={()=>{
              const txt = EF.map((r,i)=> efTrg[i]
                ? r.t.join(', ')+'\t'+r.rzp+'\t'+r.fb+' / '+r.rl : null)
                .filter(Boolean).join('\n');
              try{ copyText(txt); }catch(e){}
            }}>Copy</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenEF(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <div className="trg">
              {EF.map((r,i)=>(
                <button type="button" key={i} className={'chip'+(efTrg[i]?' on':'')} aria-pressed={!!efTrg[i]}
                      onClick={()=>{const a=[...efTrg];a[i]=!a[i];setEfTrg(a);}}>
                  <span className="mv">{r.t[0]}</span>
                  <span className="k">{r.rzp}</span>
                </button>))}
            </div>
          </div>
        </div>
      </div>)}

      {openWaT && (
      <div className="modal-bg" onClick={()=>setOpenWaT(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>wrong-axis triggers</span>
            <button type="button" className="ghost" onClick={()=>setWaTrg(WAG.map(()=>true))}>All</button>
            <button type="button" className="ghost" onClick={()=>setWaTrg(WAG.map(()=>false))}>None</button>
            <button type="button" className="ghost" onClick={()=>setWaTrg(WAG.map(()=>true))}>Default</button>
            <button type="button" className="ghost" onClick={()=>{
              const txt = WAG.map((g,i)=> waTrg[i] ? g.t+'\t'+g.rzp : null).filter(Boolean).join('\n');
              try{ copyText(txt); setCopied(true);
                   setTimeout(()=>setCopied(false),1200); }catch(e){}
            }}>{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenWaT(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <div className="trg">
              {WAG.map((g,i)=>(
                <button type="button" key={i} className={'chip'+(waTrg[i]?' on':'')} aria-pressed={!!waTrg[i]}
                      onClick={()=>{const a=[...waTrg];a[i]=!a[i];setWaTrg(a);}}>
                  <span className="mv">{g.t}</span><span className="k">{g.rzp}</span>
                </button>))}
            </div>
          </div>
        </div>
      </div>)}

      {nD && (
      <div className="modal-bg" onClick={()=>setOpenNiss(null)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>{nmT(nD.name)}</span>
            <button type="button" className="ghost" onClick={()=>{ const r = nD.r; r.setBefore(RZP_DEF.before); r.setBy(RZP_DEF.by);
              r.setByLen(RZP_DEF.byLen); r.setByN(RZP_DEF.byN); r.setNiss(RZP_DEF.niss); }}>Default</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenNiss(null)}>&times;</button>
          </div>
          <div className="modal-body">
            <NissBox before={nD.r.before} setBefore={nD.r.setBefore} by={nD.r.by} setBy={nD.r.setBy} len={nD.r.byLen} setLen={nD.r.setByLen}
                     n={nD.r.byN} setN={nD.r.setByN} during={nD.r.niss} setDuring={nD.r.setNiss}
                     cnt={nD.r.by === 'count' ? cntOf(nD.o) : null}/>
          </div>
        </div>
      </div>)}

      {openTrg && (
      <div className="modal-bg" onClick={()=>setOpenTrg(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-hd">
            <span>{tD.name}</span>
            <button type="button" className="ghost" onClick={()=>tD.set(TRG.map(()=>true))}>All</button>
            <button type="button" className="ghost" onClick={()=>tD.set(TRG.map(()=>false))}>None</button>
            <button type="button" className="ghost" onClick={()=>tD.set(TRG_DEF())}>Default</button>
            <button type="button" className="ghost" onClick={()=>{
              const txt = TRG.map((t,i)=> tD.trg[i] ? t+'\t'+TRGDRM[i] : null)
                .filter(Boolean).join('\n');
              try{ copyText(txt); setCopied(true);
                   setTimeout(()=>setCopied(false),1200); }catch(e){}
            }}>{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" className="mclose" aria-label="Close" onClick={()=>setOpenTrg(false)}>&times;</button>
          </div>
          <div className="modal-body">
            <div className="trg">
              {TRG.map((t,i)=>(
                <button type="button" key={i} className={'chip'+(tD.trg[i]?' on':'')} aria-pressed={!!tD.trg[i]}
                      disabled={tD.ps && !PS_CLS.includes(TRGDRM[i])}
                      onClick={()=>{const a=[...tD.trg];a[i]=!a[i];tD.set(a);}}>
                  <span className="mv">{t}</span><span className="k">{TRGDRM[i]}</span>
                </button>))}
            </div>
          </div>
        </div>
      </div>)}
    </div>
  );
}
