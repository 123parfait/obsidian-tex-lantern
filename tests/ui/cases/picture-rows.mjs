// Pictures side by side (src/extras/image-rows): drag one next to another, the line between them, menus, reading, print.
import { start } from "../kit.mjs";
const { page: g, eq, finish } = await start("rows", { width: 900, height: 1000, scale: 1 });
const L=(f,...a)=>g.evaluate(f,...a),wait=ms=>new Promise(r=>setTimeout(r,ms)),text=()=>L(()=>lab.text()),make=async t=>{await L(t=>lab.make(t),t);await wait(200)};
const box=(sel,i=0)=>L((s,i)=>{const r=document.querySelectorAll(s)[i].getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}},sel,i);
const drag=async(a,to,shot)=>{await g.mouse.move(a.x,a.y);await g.mouse.down();await g.mouse.move(a.x+12,a.y+8,{steps:3});await g.mouse.move(to.x-5,to.y,{steps:4});await g.mouse.move(to.x,to.y,{steps:2});await wait(200);const bar=await L(()=>document.querySelector('.tl-ir-bar')?.textContent??null);if(shot)await g.shot(shot.replace('.png',''));await g.mouse.up();await wait(350);return bar};
const mid=(r,fx=.5,fy=.5)=>({x:r.x+r.w*fx,y:r.y+r.h*fy});
const A='![[chart-a.png]]',B='![[chart-b.png]]',C='![[chart-c.png]]';
await make(`T\n\n${A}\n${B}\n\nend`);
eq('below → right: bar',await drag(mid(await box('.image-embed img',1)),mid(await box('.image-embed img',0),.9),'1-drag.png'),'并排放这里');
eq('below → right: text',await text(),`T\n\n![[chart-a.png|${345}]] ![[chart-b.png|345]]\n\nend`);
eq('native drag ended',await L(()=>window.__native),'ended');
await g.shot("2-row");
let r0=await box('.tl-ir-item',0),r1=await box('.tl-ir-item',1);eq('same height, fills the line',[Math.abs(r0.h-r1.h)<1.5,Math.round(r1.x+r1.w-r0.x)>=695],[true,true]);
await wait(300);eq('nothing left of the bar or drag',await L(()=>[document.querySelectorAll('.tl-ir-bar,.tl-ir-ghost,.tl-ir-held,.tl-ir-dragging,.tl-ir-holding').length]),[0]);
await L(()=>lab.view.focus());await g.keyboard.down('Control');await g.keyboard.press('z');await g.keyboard.up('Control');await wait(200);
eq('one undo',await text(),`T\n\n${A}\n${B}\n\nend`);
// seam
await make(`![[chart-a.png|345]] ![[chart-b.png|345]]\n\nend`);
let s=mid(await box('.tl-ir-seam'));await g.mouse.move(s.x,s.y);await g.mouse.down();await g.mouse.move(s.x+100,s.y,{steps:5});await g.shot("3-seam");await g.mouse.up();await wait(100);
let w=(await text()).match(/\|(\d+)/g).map(x=>+x.slice(1));eq('seam: widths',[Math.abs(w[0]-445)<4,Math.abs(w[1]-245)<4],[true,true]);
let i0=await box('.tl-ir-item',0);eq('seam: drawn as written',Math.abs(i0.w-w[0])<4,true);
s=mid(await box('.tl-ir-seam'));await g.mouse.click(s.x,s.y,{count:2});await wait(150);
eq('seam: double click evens out',await text(),`![[chart-a.png|345]] ![[chart-b.png|345]]\n\nend`);
s=mid(await box('.tl-ir-seam'));await g.mouse.move(s.x,s.y);await g.mouse.down();await g.mouse.move(s.x+60,s.y,{steps:3});await g.keyboard.press('Escape');await g.mouse.up();await wait(350);
eq('seam: Esc puts it back',[await text(),Math.round((await box('.tl-ir-item',0)).w)],[`![[chart-a.png|345]] ![[chart-b.png|345]]\n\nend`,345]);
// third picture into a row, out of a row, reorder
await make(`${A} ${B}\n\nmiddle\n\n${C}\n\nend`);
let t=await box('.tl-ir-item',0);eq('third: in the middle',await drag(mid(await box('.image-embed img')),{x:t.x+t.w+3,y:t.y+t.h/2}),'并排放这里');
let v=await text();eq('third: order',v.replace(/\|\d+/g,''),`${A} ${C} ${B}\n\nmiddle\n\nend`);
let hs=await L(()=>[...document.querySelectorAll('.tl-ir-item')].map(e=>e.getBoundingClientRect().height));eq('third: equal heights',Math.max(...hs)-Math.min(...hs)<2,true);await g.shot("4-three");
eq('reorder inside a row',[await drag(mid(await box('.tl-ir-item',0)),mid(await box('.tl-ir-item',2),.8)),(await text()).replace(/\|\d+/g,'')],['并排放这里',`${C} ${B} ${A}\n\nmiddle\n\nend`]);
t=await box('.tl-ir-row');eq('out of a row',[await drag(mid(await box('.tl-ir-item',1)),{x:t.x+200,y:t.y+t.h-6},'5-out.png'),(await text()).replace(/\|\d+/g,'')],['单独一行',`${C} ${A}\n\n${B}\n\nmiddle\n\nend`]);
// onto text: nothing
v=await text();t=await box('.cm-line',0);await make(`${A} ${B}\n\nmiddle text\n\nend`);const tl=await L(()=>{const e=[...document.querySelectorAll('.cm-line')].find(x=>x.textContent.includes('middle')).getBoundingClientRect();return{x:e.x+40,y:e.y+8}});
eq('row picture onto text: no bar, no change',[await drag(mid(await box('.tl-ir-item',0)),tl),await text()],[null,`${A} ${B}\n\nmiddle text\n\nend`]);
// full
await make(`${A} ${B} ${C} ${A}\n\n${B}\n\nend`);t=await box('.tl-ir-row');eq('full row says so',[await drag(mid(await box('.image-embed img')),{x:t.x+t.w-20,y:t.y+t.h/2},'6-full.png'),await text()],['一行最多 4 张',`${A} ${B} ${C} ${A}\n\n${B}\n\nend`]);
// keys, text, command
await make(`top\n${A} ${B}\nend`);await L(()=>lab.cur(0));await L(()=>lab.view.focus());await g.keyboard.press('ArrowDown');await wait(100);eq('arrow down opens the text',await L(()=>[lab.view.state.doc.lineAt(lab.head()).number,document.querySelectorAll('.tl-ir').length]),[2,0]);
await g.keyboard.press('ArrowDown');await wait(100);eq('arrow down again leaves it',await L(()=>[lab.view.state.doc.lineAt(lab.head()).number,document.querySelectorAll('.tl-ir').length]),[3,1]);
await g.keyboard.press('ArrowUp');await wait(80);eq('arrow up opens it',await L(()=>lab.view.state.doc.lineAt(lab.head()).number),2);
await L(()=>lab.cur(0));await wait(50);await g.hover('.tl-ir');await g.click('.tl-ir-edit');await wait(80);eq('</> goes to the text',await L(()=>[lab.view.state.doc.lineAt(lab.head()).number,document.querySelectorAll('.tl-ir').length]),[2,0]);
await make(`${A}\n\n${B}\n\n${C}\n`);eq('command: beside the one above, twice',[await L(()=>lab.run('picture-beside-previous')),(await text()).replace(/\|\d+/g,''),await wait(100),await L(()=>lab.run('picture-beside-previous')),(await text()).replace(/\|\d+/g,''),await L(()=>document.querySelectorAll('.tl-ir').length)],[true,`${A}\n\n${B} ${C}\n`,null,true,`${A} ${B}\n\n${C}\n`,1]);
eq('command: one per line',[await make(`${A} ${B}\n`),await L(()=>lab.run('pictures-one-per-line')),await text()],[null,true,`${A}\n\n${B}\n`]);
eq('command: nothing to do on text',[await make(`x\n\ny`),await L(()=>lab.run('picture-beside-previous'))],[null,false]);
// menu, enlarge
await make(`![[chart-a.png|345]] ![[missing.png|345]]\n\nend`);await g.shot("7-missing");
await make(`${A} ${B}\n\nend`);let m=mid(await box('.tl-ir-item',1));await g.mouse.click(m.x,m.y);eq('click marks',await L(()=>[document.querySelectorAll('.is-picked').length,document.querySelectorAll('.tl-ir').length]),[1,1]);
await g.mouse.click(m.x,m.y,{count:2});await wait(100);eq('double click enlarges',await L(()=>document.querySelectorAll('.tl-ir-large img').length),1);await L(()=>window.__modals.at(-1).close());
await g.mouse.click(m.x,m.y,{button:'right'});await wait(100);await g.shot("8-menu");await g.keyboard.press('Escape');await wait(50);
// typing elsewhere keeps the DOM; switch
await make(`${A} ${B}\n\nend`);await L(()=>{document.querySelector('.tl-ir').__same=1;lab.view.dispatch({changes:{from:lab.view.state.doc.length,insert:' typed'}})});eq('typing keeps the row',await L(()=>document.querySelector('.tl-ir').__same),1);
await L(()=>lab.toggle(false));eq('off: no row',await L(()=>document.querySelectorAll('.tl-ir').length),0);await L(()=>lab.toggle(true));await wait(150);eq('on again',await L(()=>document.querySelectorAll('.tl-ir').length),1);
// narrow
await L(()=>{document.getElementById('ed').style.width='380px'});await make(`${A} ${B}\n\nend`);t=[await box('.tl-ir-item',0),await box('.tl-ir-item',1)];eq('narrow: one under the other',t[1].y>=t[0].y+t[0].h,true);await L(()=>{document.getElementById('ed').style.width='900px'});
// dark, reading, pdf
await L(()=>document.body.classList.add('dark'));await make(`T\n\n${A} ${B}\n\nend`);await g.shot("9-dark");await L(()=>document.body.classList.remove('dark'));
await L(()=>{document.getElementById('ed').style.display='none';const e=(n,w)=>`<span class="internal-embed" src="${n}" alt="${n}" ${w?`width="${w}"`:''}></span>`;
 lab.read(`<p>Text</p><p>${e('chart-a.png',400)} ${e('chart-b.png',290)}</p><p>${e('chart-a.png')} ${e('chart-c.png')}</p><p>${e('chart-a.png',200)}<br>\n${e('chart-b.png',200)}</p><p>words ${e('chart-a.png',50)} ${e('chart-b.png',50)}</p>`);
 document.querySelectorAll('#read .internal-embed').forEach(s=>{s.classList.add('image-embed','is-loaded');const i=s.appendChild(document.createElement('img'));i.src=s.getAttribute('src');const w=s.getAttribute('width');if(w)i.setAttribute('width',w)})});await wait(300);
const rr=await L(()=>[...document.querySelectorAll('#read .tl-ir-row')].map(r=>[...r.children].map(c=>{const b=c.getBoundingClientRect();return[Math.round(b.width),Math.round(b.height)]})));
eq('reading: two rows, shares as written, equal heights without numbers',[rr.length,rr[0]?.map(x=>x[0]),Math.abs(rr[1]?.[0][1]-rr[1]?.[1][1])<2],[2,[400,290],true]);
await g.shot("10-reading");await g.emulateMediaType('print');eq('print: rows are there, side by side',await L(()=>{const r=[...document.querySelectorAll('#read .tl-ir-item')].map(e=>e.getBoundingClientRect());return[r.length,r[0].width>100&&Math.abs(r[0].top-r[1].top)<1]}),[4,true]);await g.emulateMediaType(null);
await L(()=>{document.getElementById('read').style.width='360px'});await wait(50);t=[await box('#read .tl-ir-item',0),await box('#read .tl-ir-item',1)];eq('reading narrow: one under the other',t[1].y>=t[0].y+t[0].h-1,true);
// last line of the note, and a row first in the note
await L(()=>{document.getElementById('ed').style.display=''});await make(`a\n${A} ${B}`);await L(()=>lab.cur(0));await L(()=>lab.view.focus());await g.keyboard.press('ArrowDown');await wait(80);eq('row on the last line: reached',await L(()=>lab.view.state.doc.lineAt(lab.head()).number),2);
await make(`${A} ${B}\nb`);await L(()=>lab.view.focus());await g.keyboard.press('ArrowUp');await wait(80);eq('row on the first line: reached',await L(()=>lab.view.state.doc.lineAt(lab.head()).number),1);
// Movement: things slide from where they were, the picture in the hand follows and lands, a miss flies home
const sample=(ms=420)=>L(ms=>new Promise(done=>{const t0=performance.now(),out=[];const f=()=>{const r=s=>{const e=document.querySelector(s)?.getBoundingClientRect();return e?[Math.round(e.x),Math.round(e.y),Math.round(e.width)]:null};const end=[...document.querySelectorAll('.cm-line')].find(l=>l.textContent==='end');out.push({t:performance.now()-t0,held:r('.tl-ir-held img'),b:r('.tl-ir-item:nth-child(2)'),end:Math.round(end.getBoundingClientRect().y),n:document.getAnimations().length});performance.now()-t0<ms?requestAnimationFrame(f):done(out)};f()}),ms);
const between=(list,a,b)=>list.filter(v=>v>Math.min(a,b)+2&&v<Math.max(a,b)-2).length;
await make(`T\n\n${A}\n\n${B}\n\nend`);let from=mid(await box('.image-embed img',1)),to=mid(await box('.image-embed img',0),.9),big=(await box('.image-embed img',1)).w;
await g.mouse.move(from.x,from.y);await g.mouse.down();await g.mouse.move(from.x+12,from.y+8,{steps:3});await wait(250);let h=await box('.tl-ir-held img');
eq('in the hand: smaller, under the pointer',[h.w<big*.7,h.x<from.x+12&&h.x+h.w>from.x+12,h.y<from.y+8&&h.y+h.h>from.y+8],[true,true,true]);
await g.mouse.move(to.x,to.y,{steps:8});await wait(100);await g.shot('11-hand');h=await box('.tl-ir-held img');eq('in the hand: follows',[h.x<to.x&&h.x+h.w>to.x,h.y<to.y&&h.y+h.h>to.y],[true,true]);
let film=sample(700);await g.mouse.up();film=await film;let ys=film.map(f=>f.end),ws=film.map(f=>f.held?.[2]).filter(Boolean);
eq('drop: the text below slides up, never back',[between(ys,ys[0],ys.at(-1))>=3,ys.every((y,i)=>!i||y<=ys[i-1]+1)],[true,true]);
eq('drop: the picture grows into its place',[between(ws,ws[0],ws.at(-1))>=3,film.at(-1).held,film.at(-1).b[2]],[true,null,345]);
eq('nothing runs afterwards',film.at(-1).n,0);
await L(()=>lab.view.focus());film=sample();await g.keyboard.down('Control');await g.keyboard.press('z');await g.keyboard.up('Control');ys=(await film).map(f=>f.end);eq('undo slides too',between(ys,ys[0],ys.at(-1))>=3,true);
await make(`${A} ${B}\n\nmiddle text\n\nend`);from=mid(await box('.tl-ir-item',1));await g.mouse.move(from.x,from.y);await g.mouse.down();await g.mouse.move(from.x+30,from.y+30,{steps:3});await g.mouse.move(from.x-100,850,{steps:4});await wait(150);
film=sample(600);await g.mouse.up();film=await film;ys=film.map(f=>f.held?.[1]).filter(v=>v!=null);eq('let go over nothing: flies home',[between(ys,ys[0],ys.at(-1))>=3,film.at(-1).held,await text()],[true,null,`${A} ${B}\n\nmiddle text\n\nend`]);
await make(`![[chart-a.png|445]] ![[chart-b.png|245]]\n\nend`);s=mid(await box('.tl-ir-seam'));film=sample();await g.mouse.click(s.x,s.y,{count:2});ws=(await film).map(f=>f.b[2]);eq('equal heights: slides',between(ws,245,345)>=3,true);
await make(`${A} ${B}\n\nend`);film=sample(200);await L(()=>{for(let i=0;i<5;i++)lab.view.dispatch({changes:{from:0,insert:'\n'},userEvent:'input'})});eq('writing: nothing moves by itself',(await film).every(f=>f.n===0),true);
// asked for less movement: at once, and without a picture in the hand
await g.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);await make(`T\n\n${A}\n${B}\n\nend`);from=mid(await box('.image-embed img',1));to=mid(await box('.image-embed img',0),.9);
await g.mouse.move(from.x,from.y);await g.mouse.down();await g.mouse.move(to.x,to.y,{steps:6});const quiet=await L(()=>document.querySelectorAll('.tl-ir-held').length);film=sample(500);await g.mouse.up();film=await film;eq('less movement: at once',[quiet,film.every(f=>f.n===0),(await text()).includes('|345')],[0,true,true]);await g.emulateMediaFeatures([]);
await finish();
