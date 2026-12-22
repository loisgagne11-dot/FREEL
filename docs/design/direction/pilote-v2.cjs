// Dessin (pas de code applicatif) : la page réelle, dont seul le contenu est remplacé.
// node pilote-v2.cjs [dossier de sortie] ; jeu d'essai, données factices.
const {chromium}=require('playwright');const fs=require('fs');const {spawn}=require('child_process');
const app=require('path').resolve(__dirname,'../../../app'),out=process.argv[2]||require('path').join(__dirname,'captures');
const N='\u202f',e=s=>s.replace(/(\d) (?=\d{3})/g,'$1'+N)+N+'€';
const css=`
.v{--g2:#a9bd9d}.v *{box-sizing:border-box}.v a{color:inherit;text-decoration:none}.v p,.v h1,.v h2,.v h3{margin:0}
.v-top{display:flex;justify-content:space-between;align-items:center;margin:4px 0 22px}.v-top h1{font-size:24px;letter-spacing:-.02em}.v-top p{font-size:13.5px;color:var(--muted);margin-top:6px}
.v-pill{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border:1px solid var(--line-2);border-radius:99px;font-size:13.5px;font-weight:600;white-space:nowrap}
.v-pill.go{border:1.5px solid var(--green);color:var(--green)}
.v-cols{display:grid;grid-template-columns:1fr 1fr;gap:20px}.v-col{display:flex;flex-direction:column;gap:20px;min-width:0}.v-col>:last-child{flex:1;display:flex;flex-direction:column}.v-col>:last-child .v-l{flex:1}
.v-c{background:linear-gradient(180deg,var(--card-a),var(--card-b));border:1px solid var(--line);border-radius:22px;box-shadow:var(--sh-2);padding:20px 24px;min-width:0}
.v-h{display:flex;align-items:center;justify-content:space-between;min-height:32px;margin-bottom:6px}.v-h h2{font-size:16.5px;font-weight:650;letter-spacing:-.01em}.v-h a{color:var(--green);font-size:14px;font-weight:600}
.v-i{display:inline-grid;place-items:center;width:18px;height:18px;border:1px solid var(--line-2);border-radius:50%;font:italic 600 10.5px/1 serif;color:var(--muted);margin-left:7px;vertical-align:1px}
.v-big{display:flex;align-items:center;justify-content:space-between;gap:16px}.v-big b{font-size:64px;line-height:1.05;font-weight:700;letter-spacing:-.045em;color:var(--green);white-space:nowrap}.v-big b small{font-size:.52em;margin-left:6px;letter-spacing:0}.v-big b.att{color:var(--text)}
.v-sub{font-size:14.5px;color:var(--muted);margin:6px 0 18px!important}.v-sub b{color:var(--text);font-weight:600}
.v-acc{display:flex;gap:3px;font-size:12.5px;color:var(--muted);margin-bottom:6px}.v-acc span{white-space:nowrap}.v-acc span:first-child{border-bottom:1.5px solid var(--green);padding-bottom:4px;color:var(--text);font-weight:600}
.v-b{display:flex;gap:3px;height:16px}.v-b i{border-radius:5px;min-width:4px}
.v-n{display:flex;gap:3px;margin-top:7px;font-size:12px;line-height:1.4;color:var(--muted)}.v-n span{white-space:nowrap;min-width:0}.v-n span:last-child{letter-spacing:-.02em}.v-n b{display:block;font-size:13px;color:var(--text);font-weight:600}
.toi{background:var(--green)}.pay{background:var(--g2)}.avo{background:repeating-linear-gradient(135deg,var(--bar-soft) 0 4px,#e6e7d9 4px 8px)}.urs{background:var(--c-urssaf)}.tva{background:var(--c-tva)}.imp{background:var(--c-impot)}.sof{background:var(--bar-soft)}
.v-l{display:flex;align-items:center;gap:12px;min-height:52px;padding:7px 0;border-top:1px solid var(--line)}.v-l .t{flex:1;min-width:0;font-weight:500;font-size:14.5px;line-height:1.3}.v-l small{display:block;font-size:13px;font-weight:400;color:var(--muted);margin-top:2px}.v-l .m{font-family:var(--mono);font-size:15px;font-weight:600;white-space:nowrap}.v-l .g{color:var(--green);font-size:14px;font-weight:600;white-space:nowrap;min-width:92px;text-align:right}.v-l .f{color:var(--muted-2);font-size:17px}
.v .v-g{display:flex;align-items:baseline;gap:8px;margin:18px 0 7px;font-size:13.5px;font-weight:650}.v .v-g:first-of-type{margin-top:4px}.v-g i{font-style:normal;font-weight:500;color:var(--muted)}.v-g a{margin-left:auto;color:var(--green);font-size:14px}
.ko{color:var(--red)!important}.at{color:var(--amber)!important}.ok{color:var(--green)!important}
.v-q{display:flex;gap:10px;justify-content:space-between;padding:6px 0;font-size:14px;color:var(--muted)}.v-q b{font-weight:500;color:var(--text);margin-right:6px}.v-q span:last-child{font-family:var(--mono);color:var(--text);white-space:nowrap}
.v-mid{display:flex;align-items:baseline;gap:12px;margin-bottom:14px;flex-wrap:wrap}.v-mid b{font-size:32px;letter-spacing:-.035em;color:var(--green);white-space:nowrap}.v-mid span{font-size:13.5px;color:var(--muted)}
.v-s{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:4px 0 8px}.v-s span{display:grid;place-items:center;height:38px;border-radius:10px;background:var(--k1);font-size:13px;font-weight:600;color:var(--chip-ok)}.v-s .p{opacity:.5}.v-s .n{outline:2px solid var(--green)}.v-s .x{background:repeating-linear-gradient(135deg,var(--tint-2) 0 5px,transparent 5px 10px);border:1px solid var(--line);color:var(--muted)}
.v-an{margin-top:20px}.v-3{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:28px}.v-3>div+div{border-left:1px solid var(--line);padding-left:28px}.v-3 span{font-size:13.5px;color:var(--muted)}.v-3 .k{display:block;font-size:25px;letter-spacing:-.03em;font-weight:700;margin:2px 0;color:var(--text)}
.v-se{position:relative;display:flex;gap:3px;height:10px;margin:8px 0 6px}.v-se i{border-radius:5px}.v-se .r{border:1.5px dashed var(--muted-2);background:none}
.v-leg{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;color:var(--muted)}.v-leg b{color:var(--text)}
.t .v-c{padding:14px 18px;border-radius:20px}.t .v-c+.v-c{margin-top:14px}.t .v-top{margin:0 0 14px}.t .v-top h1{font-size:21px}.t .v-big b{font-size:50px}.t .v-sub{margin:4px 0 14px!important}.t .v-l{min-height:50px}.t .v-l .g{min-width:0}.v.t .v-g{margin:8px 0 4px}.t .v-n b{font-size:12.5px}.t .v-n,.t .v-acc{font-size:11.5px}`;
const seg=(l,k)=>l.map(x=>`<${k?'span':'i'} ${k?'':`class="${x[0]}"`} style="flex:${x[1]} 1 0">${k?`<b>${x[2]}</b>${x[3]}`:''}</${k?'span':'i'}>`).join('');
const barre=l=>`<div class="v-b">${seg(l)}</div><div class="v-n">${seg(l,1)}</div>`;
const I='<span class="v-i">i</span>',l=(t,s,m,g)=>`<a class="v-l"><span class="t">${t}${s?`<small>${s}</small>`:''}</span>${m?`<span class="m">${m}</span>`:''}${g?`<span class="g">${g} ›</span>`:'<span class="f">›</span>'}</a>`;
const prov=[['urs',1858,'21 %','URSSAF'],['tva',1440,'17 %','TVA'],['imp',1020,'12 %','impôt']];
const facture={
 recue:t=>`<section class="v-c"><div class="v-h"><h2>Encore à te verser${I}</h2>${t?'':'<a>Le détail ›</a>'}</div>
 <div class="v-big"><b>421<small>€</small></b><a class="v-pill go">Me verser${t?'':' '+e('421')}</a></div>
 <p class="v-sub">sur <b>${e('8 640')}</b> reçus le 26 novembre${t?' ›':' · Agence Démo Conseil'}</p>
 <div class="v-acc"><span style="flex:4322 1 0">50 % à toi${t?'':' · '+e('4 322')}</span><span style="flex:4318 1 0;text-align:right">50 % à garder${t?'':' · '+e('4 318')}</span></div>
 ${barre([['pay',3000,e('3 000'),'déjà versé'],['avo',901,e('901'),t?'avoir':'avoir'],['toi',421,'',''],...prov.map(p=>[p[0],p[1],t?p[2]:e(({1858:'1 858',1440:'1 440',1020:'1 020'})[p[1]]),t?p[3]:p[3]+' '+p[2]])])}${t?'':'<div style="height:14px"></div>'+l('Prochain paiement attendu','Agence Démo Conseil, le 31 décembre',e('8 640'))}
 </section>`,
 attendue:t=>`<section class="v-c"><div class="v-h"><h2>À toi au prochain paiement${I}</h2></div>
 <div class="v-big"><b class="att"><small style="margin:0 4px 0 0">≈</small>4${N}322<small>€</small></b></div>
 <p class="v-sub">sur <b>${e('8 640')}</b> attendus le <b>31 décembre</b>${t?'':' · Agence Démo Conseil'}</p>
 ${barre([['toi',4322,'50 %','à toi'],...prov])}
 <div style="height:14px"></div>
 ${t?'':l('Paiement suivant','Société Démo Direct, le 9 janvier',e('2 160'))}
 ${l('Pas encore versé de novembre',t?'':'toujours à toi, sur ton compte',e('421'),t?'':'Me verser')}
 </section>`};
const D={
 recue:{h:'Bonjour, cinq choses à faire.',d:'Lundi 30 novembre 2026',
  dec:l('CFE 2026'+I,'avant le 15 décembre',e('214'),'Payer'),fin:'',nf:2,
  nq:2,q:[['Bistrot Demo','Un repas ?','−46,80 €'],['Assurance Demo','C’est quoi ?','−42,00 €']],plus:'',
  c:{s:'34 845',p:'21 095',b:[13750,9815,7926,3354],pc:['39 %','28 %','23 %','10 %'],imp:'9 815',ni:'+'+e('657')+' en novembre',j:'mars 2028'},
  sem:[['lun. 30','n'],['mar. 1',''],['mer. 2',''],['jeu. 3',''],['ven. 4','x']],cra:'novembre',
  suite:l('Clôturer novembre','jusqu’au 5 décembre','0 sur 4'),
  b:'44 538',bf:'48 400',an:'30 novembre 2025'},
 attendue:{h:'Bonjour, six choses à faire.',d:'Mardi 15 décembre 2026',
  dec:l('CFE 2026'+I,'déjà prélevée ? une ligne du même montant est sur ton relevé',e('214'),'Vérifier'),fin:l('Avant le 31 décembre','quatre points à vérifier','','Voir'),nf:3,
  nq:4,q:[['Dgfip Impot Demo','L’impôt du 15 décembre ?','−150,00 €'],['Bistrot Demo','Un repas ?','−46,80 €']],plus:' et 2 autres',
  c:{s:'34 695',p:'20 945',b:[13750,9665,7926,3354],pc:['40 %','28 %','23 %','10 %'],imp:'9 665',ni:'part de décembre déjà payée',j:'avril 2028'},
  sem:[['lun. 14','p'],['mar. 15','n'],['mer. 16',''],['jeu. 17',''],['ven. 18','x']],cra:'décembre',suite:'',
  b:'44 324',bf:'48 500',an:'15 décembre 2025'}};
const seuil=`<div class="v-se"><i class="toi" style="flex:72480"></i><i class="sof" style="flex:7200"></i><i class="r" style="flex:3920"></i></div>`;
const page=(k,t)=>{const x=D[k],c=x.c;
 const retard=l('Déclarer l’URSSAF T3',t?e('4 598')+' · limite le 31 octobre':'limite le 31 octobre',t?'':e('4 598'),'Déclarer')+l('2 factures sans TVA'+(t?'':I),'TVA due depuis juin','','Corriger');
 const top=`<div class="v-top"><div><h1>${x.h}</h1><p>${x.d}</p></div>${t?'':'<a class="v-pill">Synthèse de l’année</a>'}</div>`;
 if(t)return `<div class="v t">${top}${facture[k](1)}
 <section class="v-c"><div class="v-h" style="margin-bottom:0"><h2>À faire</h2><a>Échéances</a></div><h3 class="v-g ko">▲ En retard <i>2</i></h3>${retard}
 ${l('<span class="at">◇ À faire</span>',k==='recue'?'CFE, plateforme agréée':'CFE, plateforme agréée, fin d’année',String(x.nf))}
 ${l('<span class="at">◇ À trancher</span>',`${x.nq} questions sur ton relevé`,'','Répondre')}</section>
 <section class="v-c" style="padding-top:4px;padding-bottom:4px">${l('Ton compte','à toi · <span class="ok">● sécurité tenue</span>',e('13 750')).replace('v-l"','v-l" style="border:0"')}
 ${l('Cette semaine','Client Final Démo · vendredi libre','4 jours')}
 ${l('Ton année',`après impôt · <span class="ok">● sous le seuil de CA</span>`,e(x.b))}</section></div>`;
 return `<div class="v">${top}<div class="v-cols"><div class="v-col">${facture[k](0)}
 <section class="v-c"><div class="v-h"><h2>Ton compte${I}</h2><a>Trésorerie</a></div>
 <div class="v-mid"><b>${e('13 750')}</b><span>à toi, sur ${e(c.s)} en banque</span><span class="ok" style="margin-left:auto;font-weight:600">● sécurité tenue</span></div>
 ${barre([['toi',c.b[0],c.pc[0],'à toi'],['imp',c.b[1],c.pc[1],'impôt'],['urs',c.b[2],c.pc[2],'URSSAF'],['tva',c.b[3],c.pc[3],'TVA, CFE']])}<div style="height:12px"></div>
 ${l('Impôt 2026 provisionné',c.ni,e(c.imp))}${l(`Te verser ${e('3 000')} par mois`,`argent jusqu’en ≈ ${c.j}`,'<span class="ok">● oui</span>')}</section></div>
 <div class="v-col"><section class="v-c"><div class="v-h"><h2>À faire</h2><a>Échéances</a></div>
 <h3 class="v-g ko">▲ En retard <i>2</i></h3>${retard}
 <h3 class="v-g at">◇ À faire <i>${x.nf}</i></h3>${x.dec}${l('Plateforme agréée'+I,'obligatoire depuis le 1ᵉʳ septembre','','Choisir')}${x.fin}
 <h3 class="v-g at">◇ À trancher sur ton relevé <i>${x.nq}</i><a>Répondre ›</a></h3><div style="border-top:1px solid var(--line);padding-top:4px">${x.q.map(q=>`<div class="v-q"><span><b>${q[0]}</b>${q[1]}</span><span>${q[2]}</span></div>`).join('')}${x.plus?`<div class="v-q">${x.plus}</div>`:''}</div></section>
 <section class="v-c"><div class="v-h"><h2>Cette semaine</h2><a>Planning</a></div>
 <div class="v-s">${x.sem.map(s=>`<span class="${s[1]}">${s[0]}</span>`).join('')}</div><p style="font-size:13.5px;color:var(--muted);margin-bottom:12px"><b style="color:var(--text)">4 jours</b> · Client Final Démo · vendredi libre</p>
 ${l(`CRA de ${x.cra}`,'','','Générer')}${x.suite}</section></div></div>
 <section class="v-c v-an"><div class="v-h"><h2>Ton année 2026</h2><a>Analyse</a></div><div class="v-3">
 <div><span>Bénéfice après impôt</span><b class="k ok">${e(x.b)}</b><span>≈ ${e(x.bf)} au 31 décembre</span></div>
 <div><span>Chiffre d’affaires encaissé, HT</span><b class="k">${e('72 480')}</b><span>+${e('48 720')} par rapport au ${x.an}</span></div>
 <div><div class="v-leg"><span>Seuil de CA, ${e('83 600')}</span><span class="ok" style="font-weight:600">● pas de dépassement prévu</span></div>${seuil}
 <div class="v-leg"><span><b>87 %</b> encaissé</span><span><b>95 %</b> prévu au 31 décembre</span><span>marge <b>${e('3 920')}</b></span></div></div></div></section></div>`};
(async()=>{const s=spawn('npx',['vite','preview','--port','4197','--strictPort'],{cwd:app,detached:true,stdio:'ignore'});
for(let i=0;i<40;i++){try{await fetch('http://localhost:4197/');break}catch{await new Promise(r=>setTimeout(r,250))}}
const jeu=JSON.parse(fs.readFileSync(app+'/src/test/jeu-d-essai.json'));const b=await chromium.launch();
await Promise.all([['recue',1440],['recue',390],['attendue',1440],['attendue',390]].map(async([k,w])=>{
const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2,reducedMotion:'reduce'});
await c.addInitScript(j=>{localStorage.setItem('freel-v111-theme','calme');localStorage.setItem('freel.faits.v1',JSON.stringify(j))},jeu);
const p=await c.newPage();await p.clock.install({time:new Date((k==='recue'?'2026-11-30':'2026-12-15')+'T09:00:00Z')});
await p.goto('http://localhost:4197/#/pilote');await p.waitForTimeout(900);await p.clock.runFor(3000);await p.waitForTimeout(500);
const r=await p.evaluate(([css,h])=>{const st=document.createElement('style');st.textContent=css;document.head.append(st);
 const m=document.querySelector('main');const h1=m.querySelector('h1').getBoundingClientRect();const cs=getComputedStyle(m);
 const cl=document.createElement('div');cl.innerHTML=h;let hote=m.querySelector('h1');while(hote.parentElement!==m&&!hote.parentElement.querySelector('section'))hote=hote.parentElement;hote=hote.parentElement;
 hote.replaceChildren(cl.firstElementChild);return [h1.x,cs.padding,hote.tagName,hote.className]},[css,page(k,w<700)]);
await p.waitForTimeout(200);
const H=await p.evaluate(()=>{const v=document.querySelector('.v').getBoundingClientRect();return Math.ceil(v.bottom+scrollY)});
const over=await p.evaluate(()=>[...document.querySelectorAll('.v *')].filter(x=>x.scrollWidth>x.clientWidth+1&&x.clientWidth>0).map(x=>x.className+':'+x.textContent.slice(0,25)));
await p.setViewportSize({width:w,height:H+(w<700?84:28)});await p.waitForTimeout(200);
await p.screenshot({path:`${out}/${k}-${w}.png`});console.log(k,w,H,r,over);}));
await b.close();process.kill(-s.pid)})();
