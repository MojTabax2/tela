const K=0.9,S0=5,LAMBDA=0.85,KAPPA=0.85,ALPHA=0.4;
const p=s=>1/(1+Math.exp(-K*(s-S0)));
const hop=(uv,vu)=> (uv!=null&&vu!=null)? Math.pow(uv,ALPHA)*Math.pow(vu,1-ALPHA) : (uv??vu)*KAPPA;
const path=(hops)=>{let P=1;hops.forEach((h,i)=>{P*=p(hop(...h)); if(i>0)P*=LAMBDA;});return P;};
const fmt=x=>(x*100).toFixed(1)+'%';
console.log('p(s):',[0.5,1,2,3,4,5,6,7,8,9,10].map(s=>s+'→'+fmt(p(s))).join('  '));
// Scenario: you, Mom, Cousin are users (symmetric ratings); Tom is NOT a user (only in-ratings known)
console.log('A direct you→Tom (3, one-sided)          ', fmt(path([[3,null]])));
console.log('B you→Cousin(1/1)→Tom(9 one-sided)       ', fmt(path([[1,1],[9,null]])));
console.log('C you→Mom(10/10)→Cousin(7/7)→Tom(9)      ', fmt(path([[10,10],[7,7],[9,null]])));
console.log('C\' same but Mom↔Cousin only 3            ', fmt(path([[10,10],[3,3],[9,null]])));
console.log('D you→Cousin where cousin rates YOU 7 (you rate him 1)', fmt(path([[1,7],[9,null]])));
console.log('E you→Priya(7/6)→Agent(8/8)→Tom(8)       ', fmt(path([[7,6],[8,8],[8,null]])));
console.log('F 6-hop all 9s                           ', fmt(path([[9,9],[9,9],[9,9],[9,9],[9,9],[9,null]])));

// ── Demo story: reaching Sergey Brin (public entity, not a user → last hop one-sided) ──
// Hop = [r(asker→receiver), r(receiver→asker)]; null = unknown.
console.log('\nDemo story — routes from you to Sergey Brin (shortest distance must be ≥ 4)');
const story = {
  'Linus Engelbart (hackathon friend) → Grace Lamport (early Google eng + angel) → Dennis Shannon (her old tech lead, Sergey\'s old friend)': [[9,9],[8.5,8],[9,8.5],[9,null]],
  'Mom → Margaret Cerf (her college friend) → Alan Kleinrock (her son, Googler) → Barbara Thompson (his director)': [[10,10],[7,7],[9,9],[8,7],[8,null]],
  'Radia Knuth (coworker) → Whitfield Allen (her VC partner) → Judea Minsky (Stanford prof)': [[7,6],[8,7],[7,7],[6,null]],
  'Shafi Conway (met once at NeurIPS) → Grace → Dennis': [[3,2],[8,7],[9,8.5],[9,null]],
  'Ilya Hassabis (LinkedIn 0.5) → Tim Pearl → Barbara Thompson': [[0.5,null],[7,7],[7,6],[8,null]],
};
const res = Object.entries(story).map(([k,h])=>[k,h.length,path(h)]).sort((a,b)=>b[2]-a[2]);
for (const [k,n,P] of res) console.log(`  ${fmt(P).padStart(6)}  ${n} hops  via ${k}`);
const top3 = res.slice(0,3).map(r=>r[2]);
console.log('  overall reach (top 3, approx):', fmt(1 - top3.reduce((q,P)=>q*(1-P),1)));
