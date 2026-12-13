// Proof of concept, not production code: move a PptxGenJS deck into a user template.
// Picks a layout by the boxes it contains, drops the template's own slides and notes,
// and binds our title and bullets to the template's placeholders.
// node pptx-template.cjs template.pptx out.pptx   (needs jszip, pptxgenjs, @xmldom/xmldom)
const JSZip=require('jszip'),P=require('pptxgenjs'),fs=require('fs'),{DOMParser,XMLSerializer}=require('@xmldom/xmldom');
const EMU=914400,parse=s=>new DOMParser().parseFromString(s,'text/xml'),ser=d=>new XMLSerializer().serializeToString(d);
const all=(n,t)=>Array.from(n.getElementsByTagName(t));
const box=sp=>{const o=all(sp,'a:off')[0],e=all(sp,'a:ext').find(x=>x.getAttribute('cx'));return o&&e?{x:+o.getAttribute('x')/EMU,y:+o.getAttribute('y')/EMU,w:+e.getAttribute('cx')/EMU,h:+e.getAttribute('cy')/EMU}:null};
const phs=d=>all(d,'p:sp').map(sp=>{const ph=all(sp,'p:ph')[0];return ph&&{type:ph.getAttribute('type')||'obj',idx:ph.getAttribute('idx')||'',box:box(sp)}}).filter(Boolean);
(async()=>{
 const [,,tpl,out]=process.argv; const T=await JSZip.loadAsync(fs.readFileSync(tpl)); const rd=async p=>T.file(p).async('string');
 let pres=parse(await rd('ppt/presentation.xml')),prel=parse(await rd('ppt/_rels/presentation.xml.rels')),ct=parse(await rd('[Content_Types].xml'));
 const sz=all(pres,'p:sldSz')[0],W=+sz.getAttribute('cx')/EMU,H=+sz.getAttribute('cy')/EMU;
 // choose a layout by placeholder structure, never by name
 const cands=[];
 for(const f of Object.keys(T.files).filter(f=>/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(f))){
  const d=parse(await rd(f)),r=parse(await rd(f.replace('slideLayouts/','slideLayouts/_rels/')+'.rels'));
  const mf='ppt/slideMasters/'+all(r,'Relationship').map(x=>x.getAttribute('Target')).find(t=>/slideMaster/.test(t)).split('/').pop(); const mp=phs(parse(await rd(mf)));
  const p=phs(d).map(x=>({...x,box:x.box||(mp.find(m=>m.type===x.type||(x.type==='obj'&&m.type==='body'))||{}).box}));
  const title=p.find(x=>x.type==='title'),content=p.filter(x=>(x.type==='obj'||x.type==='body')&&x.box).sort((a,b)=>a.box.x-b.box.x);
  if(title&&title.box) cands.push({f,name:all(d,'p:cSld')[0].getAttribute('name'),title,content});
 }
 const L=cands.find(c=>c.content.length===2&&c.content[1].box.x>c.content[0].box.x+c.content[0].box.w*.8)||cands.find(c=>c.content.length===0)||cands[0];
 console.log('slide',W.toFixed(2),'x',H.toFixed(2),'layout:',L.name,'| content boxes',L.content.length);
 const t=L.title.box,two=L.content.length===2,area={x:t.x,y:t.y+t.h+.2,w:t.w,h:H-t.y-t.h-.8};
 // visual gets most of the width
 const reg=two?{x:t.x,y:L.content[0].box.y,w:t.w,h:L.content[0].box.h}:area, B={x:reg.x,y:reg.y,w:reg.w*.28,h:reg.h},V={x:reg.x+reg.w*.31,y:reg.y,w:reg.w*.69,h:reg.h};
 const p=new P(); p.defineLayout({name:'T',width:W,height:H}); p.layout='T'; const C=p.SchemeColor;
 const bl=a=>a.map((x,i)=>({text:x,options:{bullet:true,breakLine:i<a.length-1}}));
 const tl=(s,n)=>{const x0=V.x+.1,w=V.w-.2,rows=n===1?1:8,rh=n===1?.7:(V.h-1.1)/rows,y0=n===1?V.y+V.h*.3:V.y+.35;
  for(let i=0;i<rows;i++){const off=n===1?0:i*w*.035,ww=n===1?w:w*.72; s.addShape('rect',{x:x0+off,y:y0+i*rh,w:ww,h:rh*.72,fill:{color:C.background2},line:{color:C.text2,width:.75}}); s.addShape('rect',{x:x0+off+ww*.95,y:y0+i*rh,w:ww*.05,h:rh*.72,fill:{color:C.accent2}});}
  s.addText(n===1?'320 ns round trip':'20 reads overlapping (8 drawn)',{x:x0,y:V.y+V.h-.65,w:w*.6,h:.4,fontSize:14,color:C.text1,isTextBox:true,margin:0});
  s.addText(n===1?'16 ns of data':'a burst lands every 16 ns',{x:x0+w*.6,y:V.y+V.h-.65,w:w*.4,h:.4,fontSize:14,color:C.accent2,align:'right',isTextBox:true,margin:0});};
 const mk=(title,b,vis,notes,hidden)=>{const s=p.addSlide(); if(hidden)s.hidden=true; s.addText(title,{objectName:'LE_TITLE',x:t.x,y:t.y,w:t.w,h:t.h}); s.addText(bl(b),{objectName:'LE_BODY',...B}); vis&&vis(s); s.addNotes(notes);};
 mk('How much of a 16 GB/s link does this kernel get?',['One read at a time','256 bytes per read','320 ns round trip'],s=>tl(s,1),'ASK\nWho says more than half? Give them ten seconds.\nNEXT\nSo what would fill the gap?');
 mk('Bandwidth is bytes in flight divided by latency',['One read in flight: 0.8 GB/s','Twenty fill the link'],s=>tl(s,20),'SAY\nWe asked again before the answer came back.');
 mk('Sixteen reads in flight is all one NMU allows',['16 reads of 256 bytes','Ceiling: 12.8 GB/s'],s=>s.addChart(p.ChartType.bar,[{name:'GB/s',labels:['1','8','16'],values:[.8,6.4,12.8]}],{...V,chartColors:[C.accent1]}),'WATCH FOR\nThen raise the QoS bandwidth.');
 mk('FAQ: why not raise the QoS setting?',['It orders traffic on shared links'],null,'Answer.',true);
 const D=await JSZip.loadAsync(await p.write({outputType:'nodebuffer'}));
 // strip template slides and their notes
 const kill=f=>/^ppt\/(slides|notesSlides)\//.test(f); Object.keys(T.files).filter(kill).forEach(f=>T.remove(f));
 all(ct,'Override').filter(o=>kill(o.getAttribute('PartName').slice(1))).forEach(o=>o.parentNode.removeChild(o));
 all(ct,'Override').filter(o=>o.getAttribute('PartName')==='/ppt/presentation.xml').forEach(o=>o.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'));
 all(prel,'Relationship').filter(r=>/\/slide$/.test(r.getAttribute('Type'))).forEach(r=>r.parentNode.removeChild(r));
 all(pres,'p:sldIdLst').forEach(n=>n.parentNode.removeChild(n)); all(pres,'p:ext').filter(e=>/521415D9|section/i.test(e.getAttribute('uri')+ser(e).slice(0,400))).forEach(e=>e.parentNode.removeChild(e)); all(pres,'p:custShowLst').forEach(n=>n.parentNode.removeChild(n));
 const addCT=(n,c)=>{const o=ct.createElementNS(ct.documentElement.namespaceURI,'Override');o.setAttribute('PartName','/'+n);o.setAttribute('ContentType',c);ct.documentElement.appendChild(o)};
 const addRel=(id,type,target)=>{const r=prel.createElementNS(prel.documentElement.namespaceURI,'Relationship');r.setAttribute('Id',id);r.setAttribute('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/'+type);r.setAttribute('Target',target);prel.documentElement.appendChild(r)};
 const dct=parse(await D.file('[Content_Types].xml').async('string')),ctype=n=>(all(dct,'Override').find(o=>o.getAttribute('PartName')==='/'+n)||{getAttribute:()=>null}).getAttribute('ContentType');
 const pns=pres.documentElement.namespaceURI,rns='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 if(!Object.keys(T.files).some(f=>/notesMasters\/notesMaster\d+\.xml$/.test(f))){
  T.file('ppt/notesMasters/notesMaster1.xml',await D.file('ppt/notesMasters/notesMaster1.xml').async('string'));
  T.file('ppt/theme/themeLE.xml',await D.file('ppt/theme/theme1.xml').async('string'));
  T.file('ppt/notesMasters/_rels/notesMaster1.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/themeLE.xml"/></Relationships>');
  addCT('ppt/notesMasters/notesMaster1.xml','application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml'); addCT('ppt/theme/themeLE.xml','application/vnd.openxmlformats-officedocument.theme+xml');
  addRel('rIdLEnm','notesMaster','notesMasters/notesMaster1.xml'); const l=pres.createElementNS(pns,'p:notesMasterIdLst'),i=pres.createElementNS(pns,'p:notesMasterId');i.setAttributeNS(rns,'r:id','rIdLEnm');l.appendChild(i);const m=all(pres,'p:sldMasterIdLst')[0];m.parentNode.insertBefore(l,m.nextSibling);
 }
 const nm=Object.keys(T.files).find(f=>/notesMasters\/notesMaster\d+\.xml$/.test(f)).split('/').pop();
 const lst=pres.createElementNS(pns,'p:sldIdLst'); const after=all(pres,'p:notesMasterIdLst')[0]; after.parentNode.insertBefore(lst,after.nextSibling);
 for(const e of all(ct,'Default'))e.getAttribute('Extension'); const defs=new Set(all(ct,'Default').map(e=>e.getAttribute('Extension'))); for(const e of all(dct,'Default')) if(!defs.has(e.getAttribute('Extension'))) ct.documentElement.insertBefore(ct.importNode(e,true),ct.documentElement.firstChild);
 const N=Object.keys(D.files).filter(f=>/^ppt\/slides\/slide\d+\.xml$/.test(f)).length;
 for(const f of Object.keys(D.files).filter(f=>!D.files[f].dir&&/^ppt\/(charts|embeddings|media)\//.test(f))){const g=f.replace(/([^/]+)$/,'LE_$1'); let b=await D.file(f).async(/\.(xml|rels)$/.test(f)?'string':'nodebuffer'); if(/\.rels$/.test(f))b=b.replace(/(Target="[^"]*\/)([^"/]+")/g,'$1LE_$2'); T.file(g,b); const c=ctype(f); c&&addCT(g,c);}
 for(let i=1;i<=N;i++){
  const d=parse(await D.file(`ppt/slides/slide${i}.xml`).async('string'));
  for(const sp of all(d,'p:sp')){const c=all(sp,'p:cNvPr')[0],nme=c.getAttribute('name'); if(!/^LE_(TITLE|BODY)/.test(nme))continue; const isT=/TITLE/.test(nme); if(!isT&&!two){c.setAttribute('name','Bullets');continue;}
   const nv=all(sp,'p:nvPr')[0]; while(nv.firstChild)nv.removeChild(nv.firstChild); const ph=d.createElementNS(pns,'p:ph'); if(isT)ph.setAttribute('type','title'); else {if(L.content[0].type==='body')ph.setAttribute('type','body'); ph.setAttribute('idx',L.content[0].idx);} nv.appendChild(ph); c.setAttribute('name',isT?'Title':'Bullets');
   const cn=all(sp,'p:cNvSpPr')[0]; cn.removeAttribute('txBox'); const pr=all(sp,'p:spPr')[0]; if(isT){while(pr.firstChild)pr.removeChild(pr.firstChild);} else Array.from(pr.childNodes).filter(x=>x.nodeName!=='a:xfrm').forEach(x=>pr.removeChild(x));
   const bp=all(sp,'a:bodyPr')[0]; Array.from(bp.attributes).forEach(a=>bp.removeAttribute(a.name)); while(bp.firstChild)bp.removeChild(bp.firstChild); bp.appendChild(d.createElementNS('http://schemas.openxmlformats.org/drawingml/2006/main','a:normAutofit'));
   for(const r of [...all(sp,'a:rPr'),...all(sp,'a:endParaRPr')]){r.removeAttribute('sz');while(r.firstChild)r.removeChild(r.firstChild);} for(const q of all(sp,'a:pPr')){Array.from(q.attributes).forEach(a=>q.removeAttribute(a.name));while(q.firstChild)q.removeChild(q.firstChild);}
  }
  T.file(`ppt/slides/slide${i}.xml`,ser(d));
  let r=await D.file(`ppt/slides/_rels/slide${i}.xml.rels`).async('string'); r=r.replace(/slideLayouts\/slideLayout\d+\.xml/,'slideLayouts/'+L.f.split('/').pop()).replace(/((?:\.\.|\/ppt)\/(?:charts|media|embeddings)\/)([^"]+)/g,'$1LE_$2'); T.file(`ppt/slides/_rels/slide${i}.xml.rels`,r);
  // notes: one paragraph per line
  const n=parse(await D.file(`ppt/notesSlides/notesSlide${i}.xml`).async('string')); for(const q of all(n,'a:p')){const x=all(q,'a:t')[0]; if(!x||!/\n/.test(x.textContent))continue; for(const line of x.textContent.split(/\r?\n/)){const k=q.cloneNode(true); all(k,'a:t')[0].textContent=line; q.parentNode.insertBefore(k,q);} q.parentNode.removeChild(q);}
  T.file(`ppt/notesSlides/notesSlide${i}.xml`,ser(n)); T.file(`ppt/notesSlides/_rels/notesSlide${i}.xml.rels`,(await D.file(`ppt/notesSlides/_rels/notesSlide${i}.xml.rels`).async('string')).replace(/notesMaster\d+\.xml/,nm));
  addCT(`ppt/slides/slide${i}.xml`,'application/vnd.openxmlformats-officedocument.presentationml.slide+xml'); addCT(`ppt/notesSlides/notesSlide${i}.xml`,'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml'); addRel('rIdLE'+i,'slide',`slides/slide${i}.xml`);
  const e=pres.createElementNS(pns,'p:sldId'); e.setAttribute('id',String(256+i)); e.setAttributeNS(rns,'r:id','rIdLE'+i); lst.appendChild(e);
 }
 T.file('ppt/presentation.xml',ser(pres));T.file('ppt/_rels/presentation.xml.rels',ser(prel));T.file('[Content_Types].xml',ser(ct)); for(const n of Object.keys(T.files)) if(T.files[n].dir) delete T.files[n]; fs.writeFileSync(out,await T.generateAsync({type:'nodebuffer',compression:'DEFLATE'})); console.log('wrote',out);
})().catch(e=>{console.error(e);process.exit(1)});
