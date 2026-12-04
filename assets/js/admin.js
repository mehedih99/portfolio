(async function(){
  const core=window.PortfolioCore, sb=core.supabase, cfg=core.cfg;
  const $=s=>document.querySelector(s); const editor=$('#editor');
  let dirty=false; let busy=false;
  let state=await core.loadContent(); let activeTab='dashboard'; let demo=!core.configured;
  const esc=s=>String(s??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
  const pathParts=p=>p.split('.').map(x=>/^\d+$/.test(x)?Number(x):x);
  function getPath(p){let x=state; for(const k of pathParts(p)) x=x?.[k]; return x}
  function setPath(p,v){const a=pathParts(p); let x=state; a.slice(0,-1).forEach(k=>x=x[k]??={}); x[a[a.length-1]]=v;rememberDraft()}
  function rememberDraft(){
    dirty=true;
    if(demo)return;
    try{localStorage.setItem('portfolio_admin_draft',JSON.stringify({content:state,revision:core.revision,savedAt:Date.now()}));}catch{flash('Browser draft storage is full. Export a backup before leaving.');}
  }
  function saved(){dirty=false;try{localStorage.removeItem('portfolio_admin_draft')}catch{}}
  window.addEventListener('beforeunload',event=>{if(dirty || busy){event.preventDefault();event.returnValue='';}});
  function selectField(label,path,values){
    return '<div class="field"><label>'+esc(label)+'</label><select data-path="'+path+'">'+values.map(value=>'<option value="'+esc(value)+'" '+(getPath(path)===value?'selected':'')+'>'+esc(value)+'</option>').join('')+'</select></div>';
  }
  function translationFields(event,index){
    return ['de','ar'].map(locale=>'<details class="event-translation"><summary>'+({de:'German',ar:'Arabic'}[locale])+' text (optional)</summary>'+['name','location','summary','focus'].map(key=>field(key,'events.'+index+'.translations.'+locale+'.'+key,key==='summary'?'textarea':'text')).join('')+'</details>').join('');
  }
  function flash(msg){const f=$('#flash');f.textContent=msg;f.classList.add('show');setTimeout(()=>f.classList.remove('show'),2200)}
  function field(label,path,type='text',opts={}){const val=getPath(path)??''; if(type==='textarea')return `<div class="field"><label>${esc(label)}</label><textarea data-path="${path}" ${opts.rows?`rows="${opts.rows}"`:''}>${esc(val)}</textarea>${opts.help?`<div class="help">${esc(opts.help)}</div>`:''}</div>`; return `<div class="field"><label>${esc(label)}</label><input data-path="${path}" type="${type}" value="${esc(val)}" ${opts.placeholder?`placeholder="${esc(opts.placeholder)}"`:''}>${opts.help?`<div class="help">${esc(opts.help)}</div>`:''}</div>`}
  function arrayField(label,path,help='One item per line'){const val=(getPath(path)||[]).join('\n');return `<div class="field"><label>${esc(label)}</label><textarea data-arraypath="${path}">${esc(val)}</textarea><div class="help">${esc(help)}</div></div>`}
  function imageField(label,path){const val=getPath(path)||'';return `<div class="field"><label>${esc(label)}</label><div class="media-row"><img src="${esc(val)}" onerror="this.style.opacity=.2"><input data-path="${path}" value="${esc(val)}" placeholder="Image URL or assets/images/file.webp"><button class="btn sm upload-btn" data-upload-path="${path}">Upload</button></div></div>`}
  function head(title,sub){return `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div></div>`}
  function bind(){
    editor.querySelectorAll('[data-path]').forEach(el=>el.addEventListener('input',()=>setPath(el.dataset.path,el.type==='checkbox'?el.checked:el.value)));
    editor.querySelectorAll('[data-arraypath]').forEach(el=>el.addEventListener('input',()=>setPath(el.dataset.arraypath,el.value.split(/\n|,/).map(s=>s.trim()).filter(Boolean))));
    editor.querySelectorAll('[data-upload-path]').forEach(btn=>btn.addEventListener('click',()=>uploadFor(btn.dataset.uploadPath)));
    editor.querySelectorAll('[data-action]').forEach(btn=>btn.addEventListener('click',()=>handleAction(btn.dataset.action,btn.dataset.index)));
  }
  async function uploadFor(path){
    if(demo){flash('Sign in to upload media.');return}
    if(!core.configured){flash('Configure Supabase first for live media uploads.');return}
    const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif,image/avif';input.onchange=async()=>{const file=input.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){alert('Choose an image file.');return;}btnBusy(true);try{const url=await core.uploadFile(file);setPath(path,url);render();flash('Upload complete. Click Save & Publish to show it on your website.');}catch(e){alert(e.message)}finally{btnBusy(false)}};input.click();
  }
  function btnBusy(on){busy=on;document.querySelectorAll('#sideNav button,#editor button,#saveBtn,#pdfBtn,#logoutBtn').forEach(button=>button.disabled=on || (demo && ['saveBtn','pdfBtn'].includes(button.id)));}
  function handleAction(action,index){const i=Number(index);
    if(action==='addStat')state.stats.push({value:'1+',label:'New metric'});
    if(action==='delStat')state.stats.splice(i,1);
    if(action==='addCareer')state.career.push({period:'',title:'New role',company:'',location:'',summary:'',image:'',tags:[]});
    if(action==='delCareer')state.career.splice(i,1);
    if(action==='addEvent')state.events.unshift({id:crypto.randomUUID(),name:'New Event',location:'',startDate:new Date().toISOString().slice(0,10),dateLabel:'',status:'Upcoming',duration:'',scale:'',summary:'',image:'',featured:true,spotlight:true});
    if(action==='delEvent')state.events.splice(i,1);
    if(action==='toggleFeatured'){state.events[i].spotlight=!(state.events[i].spotlight ?? state.events[i].featured);state.events[i].featured=state.events[i].spotlight;}
    if(action==='addPOS')state.systems.pos.push({name:'New System',level:'Hands-on'});
    if(action==='delPOS')state.systems.pos.splice(i,1);
    if(action==='addDigital')state.digitalSkills.push({name:'New Skill',level:'Working knowledge'});
    if(action==='delDigital')state.digitalSkills.splice(i,1);
    if(action==='addSlide')state.portal.slides.push({title:'New Portal View',subtitle:'',type:'mock'});
    if(action==='delSlide')state.portal.slides.splice(i,1);
    if(action==='addEdu')state.education.push({title:'New Credential',institution:'',detail:'',image:''});
    if(action==='delEdu')state.education.splice(i,1);
    if(action==='addGallery')state.gallery.push({src:'',caption:'New gallery image'});
    if(action==='delGallery')state.gallery.splice(i,1);
    render();
  }
  function dashboard(){
    const featured=state.events.filter(e=>e.featured).length; return head('Dashboard','Your portfolio at a glance.')+`<div class="dash-grid"><div class="kpi"><strong>${state.career.length}</strong><span>Career entries</span></div><div class="kpi"><strong>${state.stats.find(x=>x.label.includes('Events'))?.value||'10+'}</strong><span>Events managed</span></div><div class="kpi"><strong>${featured}</strong><span>Featured events</span></div><div class="kpi"><strong>${state.gallery.length}</strong><span>Gallery items</span></div></div><div class="card" style="margin-top:16px"><h3>Quick checklist</h3><div class="mini-list"><div class="mini-item"><span>Public website preview</span><a class="btn sm" href="index.html" target="_blank">Open</a></div><div class="mini-item"><span>Backend status</span><b>${core.configured?'Supabase configured':'Local demo / setup required'}</b></div><div class="mini-item"><span>Portal screenshot slider</span><b>${state.portal.slides.filter(x=>x.src).length} uploaded image(s)</b></div><div class="mini-item"><span>Future updates</span><b>Use this Admin Panel</b></div></div></div>`;
  }
  function profile(){return head('Profile','Edit the home page, contact details and hero images.')+`<div class="card"><h3>Identity</h3><div class="grid2">${field('Name','profile.name')}${field('Headline','profile.headline')}${field('Location','profile.location')}${field('Email','profile.email','email')}${field('Phone','profile.phone')}${field('LinkedIn URL','profile.linkedin','url')}</div><div style="margin-top:14px">${field('Eyebrow','profile.eyebrow')}</div><div style="margin-top:14px">${field('Hero subheadline','profile.subheadline','textarea')}</div><div style="margin-top:14px">${field('Executive summary','profile.summary','textarea')}${field('Ownership mindset','profile.ownership','textarea')}</div></div><div class="card"><h3>Images</h3>${imageField('Profile photo','profile.photo')}<div class="grid3" style="margin-top:14px">${(state.profile.heroImages||[]).map((_,i)=>imageField(`Hero image ${i+1}`,`profile.heroImages.${i}`)).join('')}</div></div><div class="card"><h3>Mobility & Languages</h3>${arrayField('Mobility lines','profile.mobility')}<div class="grid3" style="margin-top:14px">${state.profile.languages.map((x,i)=>`${field(`Language ${i+1}`,`profile.languages.${i}.name`)}${field('Level',`profile.languages.${i}.level`)}`).join('')}</div></div>`}
  function stats(){return head('Stats','Update the KPI cards shown near the top of the website.')+`<div class="repeater">${state.stats.map((s,i)=>`<div class="row-card"><div class="row-head"><b>Metric ${i+1}</b><button class="btn sm danger" data-action="delStat" data-index="${i}">Delete</button></div><div class="grid2">${field('Value',`stats.${i}.value`)}${field('Label',`stats.${i}.label`)}</div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addStat">+ Add metric</button></div>`}
  function career(){return head('Career','Add, edit or remove career timeline entries.')+`<div class="repeater">${state.career.map((x,i)=>`<div class="row-card"><div class="row-head"><b>${esc(x.company||'Career entry')}</b><button class="btn sm danger" data-action="delCareer" data-index="${i}">Delete</button></div><div class="grid3">${field('Period',`career.${i}.period`)}${field('Title',`career.${i}.title`)}${field('Company',`career.${i}.company`)}${field('Location',`career.${i}.location`)}</div><div style="margin-top:12px">${field('Summary',`career.${i}.summary`,'textarea')}</div><div style="margin-top:12px">${imageField('Image',`career.${i}.image`)}</div><div style="margin-top:12px">${arrayField('Tags',`career.${i}.tags`)}</div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addCareer">+ Add career entry</button></div>`}
  function operations(){return head('Operations','Edit management responsibilities, suppliers and outlet-opening experience.')+`<div class="card"><h3>Management scope</h3>${arrayField('Responsibilities','management.responsibilities')}<div style="margin-top:14px">${field('Outlet opening summary','management.outletOpening','textarea')}</div></div><div class="card"><h3>Supplier network</h3>${arrayField('Suppliers','suppliers','One supplier per line or comma-separated.')}</div>`}
  function events(){
    return head('Events & campaigns','Newest projects appear first on the website and in the PDF. Choose up to three highlights for the homepage slides.')+
    '<div class="section-tools"><button class="btn" data-action="addEvent">Add event or campaign</button></div><div class="repeater">'+core.sortedEvents(state).map(event=>{
      const i=state.events.findIndex(item=>item.id===event.id);
      return '<div class="row-card"><div class="row-head"><h3>'+esc(event.name)+'</h3><div class="inline"><button class="btn sm" data-action="toggleFeatured" data-index="'+i+'">'+((event.spotlight ?? event.featured)?'Remove from homepage slides':'Show in homepage slides')+'</button><button class="btn sm danger" data-action="delEvent" data-index="'+i+'">Delete</button></div></div><div class="grid3">'+
      field('Event / campaign name','events.'+i+'.name')+field('Location / concept','events.'+i+'.location')+
      field('Start date (controls sorting)','events.'+i+'.startDate','date')+field('Display date (optional)','events.'+i+'.dateLabel')+
      selectField('Status','events.'+i+'.status',['Upcoming','Active','Completed'])+field('Duration','events.'+i+'.duration')+
      field('Team / kiosks / operational scale','events.'+i+'.scale')+'</div>'+field('Summary and responsibilities','events.'+i+'.summary','textarea',{help:'Start with a short summary. Use new lines for detailed responsibilities.'})+
      field('Management focus','events.'+i+'.focus')+imageField('Event photo','events.'+i+'.image')+translationFields(event,i)+'</div>';
    }).join('')+'</div>';
  }
  function systems(){return head('POS, Systems & Digital Skills','Keep skill levels accurate and recruiter-friendly.')+`<div class="card"><h3>POS & Business Systems</h3><div class="repeater">${state.systems.pos.map((x,i)=>`<div class="row-card"><div class="grid2">${field('System',`systems.pos.${i}.name`)}${field('Level',`systems.pos.${i}.level`)}</div><div class="section-tools"><button class="btn sm danger" data-action="delPOS" data-index="${i}">Delete</button></div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addPOS">+ Add system</button></div></div><div class="grid2"><div class="card"><h3>Delivery platforms</h3>${arrayField('Platforms','systems.delivery')}</div><div class="card"><h3>Cashiering</h3>${arrayField('Cashiering capabilities','systems.cashiering')}</div></div><div class="card"><h3>Computer & Digital Skills</h3><div class="repeater">${state.digitalSkills.map((x,i)=>`<div class="row-card"><div class="grid2">${field('Skill',`digitalSkills.${i}.name`)}${field('Level',`digitalSkills.${i}.level`)}</div><div class="section-tools"><button class="btn sm danger" data-action="delDigital" data-index="${i}">Delete</button></div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addDigital">+ Add skill</button></div></div>`}
  function coffee(){return head('Coffee & Beverage Expertise','Edit technical beverage skills without making them the main management identity.')+`<div class="card">${field('Section summary','coffee.summary','textarea')}<div style="margin-top:14px">${arrayField('Capabilities','coffee.capabilities')}</div></div><div class="grid2"><div class="card"><h3>Espresso machines</h3>${arrayField('Machines','coffee.machines')}</div><div class="card"><h3>Manual brewing</h3>${arrayField('Methods','coffee.brewing')}</div></div>`}
  function portal(){return head('Smart Operations Portal','Edit the case study and upload real portal screenshots into the website slider.')+`<div class="card"><div class="grid2">${field('Portal name','portal.name')}${field('Case-study title','portal.title')}</div><div style="margin-top:14px">${field('Summary','portal.summary','textarea')}${field('Time saving and evidence basis','portal.impact','textarea')}${field('Operational workflows','portal.workflow','textarea')}</div><div style="margin-top:14px">${arrayField('Features','portal.features','One feature per line. Use “Title — description” for best display.')}</div></div><div class="card"><h3>Portal slider</h3><div class="notice">Upload real portal screenshots to demonstrate your work. Empty slides are shown as clearly labelled workflow illustrations.</div><div class="repeater">${state.portal.slides.map((x,i)=>`<div class="row-card"><div class="row-head"><b>Slide ${i+1}</b><button class="btn sm danger" data-action="delSlide" data-index="${i}">Delete</button></div><div class="grid2">${field('Title',`portal.slides.${i}.title`)}${field('Subtitle',`portal.slides.${i}.subtitle`)}</div><div style="margin-top:12px">${imageField('Screenshot URL (optional)',`portal.slides.${i}.src`)}</div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addSlide">+ Add slide</button></div></div>`}
  function credentials(){return head('Education & Credentials','Manage public proof images. Redact sensitive IDs before publishing.')+`<div class="repeater">${state.education.map((x,i)=>`<div class="row-card"><div class="row-head"><b>${esc(x.title)}</b><button class="btn sm danger" data-action="delEdu" data-index="${i}">Delete</button></div><div class="grid3">${field('Title',`education.${i}.title`)}${field('Institution',`education.${i}.institution`)}${field('Detail',`education.${i}.detail`)}</div><div style="margin-top:12px">${imageField('Proof image',`education.${i}.image`)}</div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addEdu">+ Add credential</button></div>`}
  function gallery(){return head('Gallery','Use a curated set of strong professional photos rather than every photo.')+`<div class="repeater">${state.gallery.map((x,i)=>`<div class="row-card"><div class="row-head"><b>${esc(x.caption)}</b><button class="btn sm danger" data-action="delGallery" data-index="${i}">Delete</button></div>${imageField('Image',`gallery.${i}.src`)}<div style="margin-top:12px">${field('Caption',`gallery.${i}.caption`)}</div></div>`).join('')}</div><div class="section-tools"><button class="btn" data-action="addGallery">+ Add gallery image</button></div>`}
  function settings(){return head('Settings & Backup','Export, import, restore defaults and review one-time deployment setup.')+`<div class="card"><h3>SEO</h3>${field('Browser / search title','seo.title')}<div style="margin-top:12px">${field('Search description','seo.description','textarea')}</div></div><div class="card"><h3>Backup & restore</h3><div class="inline"><button class="btn" id="exportBtn">Export JSON Backup</button><button class="btn" id="importBtn">Import JSON Backup</button><button class="btn danger" id="resetBtn">Restore Built-in Defaults</button></div><p class="help">Export a backup before major edits. Restore Built-in Defaults returns to the version delivered in this package.</p></div><div class="card"><h3>One-time live setup</h3><div class="codebox">1. Create a new Supabase project.\n2. Run supabase_schema.sql in SQL Editor.\n3. Create the admin user: ${esc(cfg.ownerEmail||'mehedi.src@gmail.com')}\n4. Open setup-config.html, paste Project URL + anon key, and download config.js.\n5. Replace assets/js/config.js in GitHub.\n6. Host with Cloudflare Pages.\n7. Future updates: open /admin.html and edit here — no coding.</div></div>`}
  function render(){const map={dashboard,profile,stats,career,operations,events,systems,coffee,portal,credentials,gallery,settings}; editor.innerHTML=map[activeTab]();bind(); if(activeTab==='settings')bindSettings();}
  function bindSettings(){
    $('#exportBtn')?.addEventListener('click',()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='mehedi-portfolio-backup.json';a.click();URL.revokeObjectURL(a.href)});
    $('#importBtn')?.addEventListener('click',()=>$('#importFile').click());
    $('#resetBtn')?.addEventListener('click',()=>{if(confirm('Restore the built-in portfolio content?')){state=core.normalizeContent(window.DEFAULT_CONTENT);rememberDraft();render();flash('Defaults restored locally — click Save & Publish.')}});
  }
  $('#importFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{const imported=JSON.parse(await f.text());if(!imported.profile || !Array.isArray(imported.events) || !imported.portal)throw new Error('Invalid backup');state=core.normalizeContent(imported);rememberDraft();render();flash('Backup imported — click Save & Publish.')}catch{alert('Invalid JSON backup.')}});
  $('#sideNav').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b)return;activeTab=b.dataset.tab;document.querySelectorAll('#sideNav button').forEach(x=>x.classList.toggle('active',x===b));render()});
  $('#saveBtn').addEventListener('click',async()=>{btnBusy(true);try{const r=await core.saveContent(state);saved();flash(r.localOnly?'Saved in this browser (local preview).':'Saved & published successfully.');setStatus();}catch(e){rememberDraft();alert('Save failed: '+e.message)}finally{btnBusy(false)}});
  $('#pdfBtn')?.addEventListener('click',async()=>{
    if(busy)return;btnBusy(true);
    const pdfWindow=window.open('about:blank','_blank');
    try{
      const r=await core.saveContent(state);
      flash(r.localOnly?'Latest changes saved locally. Preparing PDF…':'Latest changes saved & published. Preparing PDF…');
      const url='pdf.html?download=1&t='+Date.now();
      if(pdfWindow){pdfWindow.location.href=url;}else{location.href=url;}
      setStatus();
    }catch(e){
      if(pdfWindow) pdfWindow.close();
      alert('Could not prepare latest PDF: '+e.message);
    }
  });
  $('#logoutBtn').addEventListener('click',async()=>{if(sb)await sb.auth.signOut();location.reload()});
  function setStatus(){if(demo){$('#statusDot').classList.remove('ok');$('#statusText').textContent='Demo workspace · not signed in';$('#saveBtn').disabled=true;$('#pdfBtn').disabled=true;$('#setupNotice').innerHTML='<div class="notice">Explore the editor in demo mode. Sign in to publish changes, upload media or generate a new PDF.</div>';return}const dot=$('#statusDot'),text=$('#statusText'); if(core.configured){dot.classList.add('ok');text.textContent='Supabase configured • Signed in';$('#setupNotice').innerHTML='';}else{dot.classList.remove('ok');text.textContent='Local demo mode • Supabase not configured';$('#setupNotice').innerHTML='<div class="notice">The website is fully usable with built-in content, but edits are only visible on this browser until Supabase is connected. Open <b>setup-config.html</b> and follow the included guide for the one-time live setup.</div>';}}
  async function showApp(){
    document.querySelector('.login-wrap').classList.add('hidden');setStatus();render();
    if(demo)return;
    try{
      const draft=JSON.parse(localStorage.getItem('portfolio_admin_draft'));
      if(draft?.content?.profile){
        const notice=document.createElement('div');notice.className='notice';
        notice.textContent='An unpublished browser draft is available. ';
        const restore=document.createElement('button');restore.className='btn sm';restore.textContent='Recover draft';
        restore.onclick=()=>{state=core.normalizeContent(draft.content);core.revision=draft.revision;dirty=true;render();notice.remove();flash('Draft recovered. Review it before publishing.');};
        const discard=document.createElement('button');discard.className='btn sm';discard.textContent='Discard draft';discard.onclick=()=>{saved();notice.remove();};
        notice.append(restore,discard);$('#setupNotice').append(notice);
      }
    }catch{}
  }
  $('#demoBtn').addEventListener('click',()=>{demo=true;showApp()});
  $('#loginBtn').addEventListener('click',async()=>{
    if(!sb){$('#loginMessage').textContent='Supabase is not configured yet. Use Local Demo Mode or complete setup first.';return}
    const email=$('#loginEmail').value.trim(),password=$('#loginPassword').value; $('#loginBtn').disabled=true;
    const {error}=await sb.auth.signInWithPassword({email,password}); $('#loginBtn').disabled=false;
    if(error){$('#loginMessage').textContent=error.message;return} state=await core.loadContent();showApp();
  });
  if(sb){const {data}=await sb.auth.getSession();if(data.session){demo=false;showApp()}else{$('#loginWrap').classList.remove('hidden')}}else{$('#loginWrap').classList.remove('hidden');$('#loginMessage').textContent='Supabase is not configured yet. You can use Local Demo Mode now.'}
})();
