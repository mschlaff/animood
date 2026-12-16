import { seriesKey as k, isRejected, blockedSeries, personalize } from '../../src/lib/taste.js';
let bad=0; const eq=(a,b,m)=>{ if(a!==b){bad++;console.log('FAIL',m,JSON.stringify(a),'!=',JSON.stringify(b))} };
for (const t of ['Gintama','Gintama°','Gintama.','Gintama: Enchousen','Gintama Season 4','Gintama: Silver Soul Arc','Gintama: The Movie: The Final Chapter','Gintama The Movie','Gintama (2015)','GINTAMA 2nd Season']) eq(k(t),'gintama',t);
eq(k('銀魂'),'銀魂','jp'); eq(k('銀魂：シルバーソウル編'),'銀魂','jp colon');
eq(k('Re:Zero kara Hajimeru Isekai Seikatsu'),'re zero kara hajimeru isekai seikatsu','Re:Zero not cut');
eq(k('Mob Psycho 100 II'),'mob psycho 100','mob'); eq(k('86'),'86','86'); eq(k('Hunter x Hunter (2011)'),'hunter x hunter','hxh');
eq(k('Attack on Titan Final Season'),'attack on titan','aot'); eq(k('Naruto: Shippuuden'),'naruto','naruto');
const fb={1:{id:1,title:'Gintama Season 4',alt:'銀魂',v:-1}};
const R=(t,alt)=>isRejected({id:99,title:t,japaneseTitle:alt},fb);
for (const t of ['Gintama','Gintama°','Gintama: Enchousen','Gintama the Movie: The Very Final','Gintama: Shirogane no Tamashii-hen']) eq(R(t),true,'rejects '+t);
eq(R('Gintama Another',null),true,'prefix words'); eq(R('Other',  '銀魂 完結篇'),true,'jp variant');
for (const t of ['Naruto','Gin no Saji','Gintoki Show','One Piece','Silver Spoon']) eq(R(t),false,'keeps '+t);
eq(isRejected({id:1,title:'X'},fb),true,'direct id');
// short keys must not over-match
const fb2={5:{id:5,title:'Free!',v:-1}}; eq(isRejected({id:2,title:'Free Time Show'},fb2),false,'short key guarded');
const fb3={6:{id:6,title:'One Outs',v:-1}}; eq(isRejected({id:3,title:'One Piece'},fb3),false,'one outs vs one piece');
// seeds don't block series; likes don't block
const fb4={7:{id:7,title:'Gintama',v:-1,seed:true},8:{id:8,title:'Bleach',v:1}}; eq(blockedSeries(fb4).length,0,'seed/like no block');
const out=personalize([{id:1,title:'Gintama'},{id:2,title:'Gintama°'},{id:3,title:'Bleach'}],fb,[],12); eq(out.map(a=>a.id).join(),'3','personalize filters series');
console.log(bad?'FAILED':'all passed');
