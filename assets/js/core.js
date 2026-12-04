(function(){
  const cfg = window.PORTFOLIO_CONFIG || {};
  const placeholder = !cfg.supabaseUrl || cfg.supabaseUrl.includes('YOUR_') || !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes('YOUR_');
  let sb = null;
  if (!placeholder && window.supabase?.createClient) {
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }
  window.PortfolioCore = {
    cfg,
    revision: null,
    supabase: sb,
    configured: !placeholder,
    clone(obj){ return JSON.parse(JSON.stringify(obj)); },
    async loadContent(){
      const readCache=key=>{try{const value=JSON.parse(localStorage.getItem(key));return value?.profile?value:null}catch{return null}};
      const local=readCache('portfolio_content_preview');
      const cached=readCache('portfolio_content_last_good');
      if (!sb) return this.normalizeContent(local || cached || window.DEFAULT_CONTENT);
      try {
        const { data, error } = await sb.from('portfolio_content').select('content,updated_at').eq('id', cfg.contentRowId || 1).maybeSingle().abortSignal(AbortSignal.timeout(5000));
        if (error) throw error;
        if (data?.content?.profile) {this.revision=data.updated_at;try{localStorage.setItem('portfolio_content_last_good',JSON.stringify(data.content))}catch{}return this.normalizeContent(data.content);}
      } catch (e) { console.warn('Remote portfolio load failed, using fallback.', e); }
      return this.normalizeContent(cached || local || window.DEFAULT_CONTENT);
    },
    async saveContent(content){
      content = this.normalizeContent(content);
      if (!sb) {
        localStorage.setItem('portfolio_content_preview', JSON.stringify(content));
        return {localOnly:true};
      }
      if (!this.revision) throw new Error('Live content could not be verified. Reload before publishing. Your draft is kept in this browser.');
      const updatedAt = new Date().toISOString();
      const {data,error} = await sb.from('portfolio_content')
        .update({content,updated_at:updatedAt}).eq('id',cfg.contentRowId || 1)
        .eq('updated_at',this.revision).select('updated_at');
      if (error) throw error;
      if (!data?.length) throw new Error('The portfolio changed in another session. Export your draft, reload and review the latest content before publishing.');
      this.revision = data[0].updated_at;
      try { localStorage.setItem('portfolio_content_last_good',JSON.stringify(content)); } catch {}
      return {localOnly:false};
    },
    clearLocal(){ localStorage.removeItem('portfolio_content_preview'); },
    slug(s){ return (s||'file').toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,''); },
    eventStatus(value){
      const status = String(value || '').trim().toLowerCase();
      if (this.isClosed(status)) return 'Completed';
      if (['active','ongoing','in progress'].includes(status)) return 'Active';
      if (['upcoming','planned','preparing'].includes(status)) return 'Upcoming';
      return '';
    },
    eventDate(event){
      if (/^\d{4}-\d{2}-\d{2}$/.test(event.startDate || '')) return event.startDate;
      const match = String(event.dateLabel || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
      if (!match) return '';
      const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
      const month = months.indexOf(match[2].slice(0,3).toLowerCase()) + 1;
      return month ? match[3] + '-' + String(month).padStart(2,'0') + '-' + match[1].padStart(2,'0') : '';
    },
    normalizeContent(source){
      const content = this.clone(source);
      const legacyHeadline = 'F&B Operations & Cafe Management Professional';
      if(content.profile.headline === legacyHeadline) content.profile.headline = 'Café Management | Team Leadership | F&B Operations';
      const legacyCopy={"F&B Operations & Cafe Management Professional":"Café Management | Team Leadership | F&B Operations","Hands-on leadership across people, purchasing, inventory, events, sales, specialty coffee and smart digital operations.":"I coordinate people, suppliers and daily service so café operations run consistently. My UAE experience includes team supervision, purchasing, inventory control, event delivery and support for new outlet openings.","UAE hospitality professional with a management mindset and floor-level operational strength. At Goya Cafe, I progressed from Head Barista into cafe management by taking ownership across team scheduling, purchasing, supplier coordination, monthly inventory, Foodics, delivery platforms, events, sales support and day-to-day outlet operations.":"I am a UAE-based hospitality professional who progressed from Head Barista into café management at Goya Cafe. I bring hands-on experience in shift planning, team coaching, supplier coordination, inventory control and daily outlet operations. My work also includes large event activations and support for four outlet openings. I combine service-floor knowledge with business studies and practical digital systems to keep operations organised and accountable."};
      for(const key of ['headline','subheadline','summary']) { if(legacyCopy[content.profile[key]]) content.profile[key]=legacyCopy[content.profile[key]]; }
      content.events = content.events || [];
      if (!content.eventSchemaVersion && content.campaign?.name) {
        const campaign = content.campaign;
        const exists = content.events.some(event => event.name?.trim().toLowerCase() === campaign.name.trim().toLowerCase());
        if (!exists) content.events.push({id:'legacy-campaign',name:campaign.name,location:campaign.concept,dateLabel:campaign.start,
          duration:campaign.duration,status:campaign.status,image:campaign.image,summary:campaign.summary,featured:true});
      }
      content.eventSchemaVersion = 1;
      content.events = content.events.map((event,index) => {
        const item = {...event,id:event.id || 'event-' + this.slug(event.name) + '-' + index};
        item.startDate = this.eventDate(item);
        item.status = this.eventStatus(item.status) || (item.startDate > new Date().toISOString().slice(0,10) ? 'Upcoming' : this.eventStatus(item.scale)) || 'Completed';
        if (this.eventStatus(item.scale)) item.scale = '';
        if (item.name === 'Summer House' && item.status === 'Completed' && item.summary?.startsWith('A current seasonal outlet campaign with strong customer response.')) {
          item.summary = 'Managed a seasonal outlet campaign, covering staffing, stock, service readiness and day-to-day execution.';
        }
        return item;
      });
      content.profile.ownership = content.profile.ownership ?? "I approach hospitality management with an ownership mindset, taking responsibility for the team, daily operations and the business resources entrusted to me. I stay actively involved, manage competing priorities and follow through on the details that keep service running. I value honesty, loyalty and clear communication, raising concerns early and working consistently to earn the owner’s trust.";
      content.portal.impact = content.portal.impact ?? "Based on my experience using the system, routine administrative work takes approximately 80% less time.";
      content.portal.workflow = content.portal.workflow ?? 'Team ordering, attendance, supplier-grouped purchasing, inventory counts, production, wastage and operational records in one custom workspace.';
      return content;
    },
    sortedEvents(content){
      return [...content.events].sort((a,b) => (b.startDate || '').localeCompare(a.startDate || ''));
    },
    localized(record,locale){ return {...record,...(record.translations?.[locale] || {})}; },
    isClosed(status){ return /^(closed|completed|ended|finished|inactive|archived)$/i.test(String(status || '').trim()); },
    async prepareUpload(file){
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) return file;
      const image = await createImageBitmap(file);
      try {
        const ratio = Math.min(1, 1920 / Math.max(image.width, image.height));
        if (ratio === 1 && file.size <= 2 * 1024 * 1024) return file;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));
        if (!blob) throw new Error('Could not prepare this image. Please try a JPG or PNG.');
        return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', {type:'image/webp'});
      } finally { image.close(); }
    },
    async uploadFile(file){
      if (!sb) throw new Error('Supabase is not configured.');
      file = await this.prepareUpload(file);
      if (file.size > 6 * 1024 * 1024) throw new Error('Please choose a file smaller than 6 MB.');
      const {data:sessionData, error:sessionError} = await sb.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error('Your session has expired. Sign in again before uploading.');
      const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
      const base = this.slug(file.name.replace(/\.[^.]+$/,'')) || 'upload';
      const path = `uploads/${Date.now()}-${base}.${ext}`;
      let result;
      try {
        result = await sb.storage.from(cfg.mediaBucket || 'portfolio-media').upload(path, file, { cacheControl:'3600', upsert:false, contentType:file.type });
      } catch (error) {
        throw new Error('Upload could not reach Supabase Storage. Check your connection and try again. Your existing photo is unchanged.');
      }
      if (result.error) {
        const detail = result.error.message || 'Unknown storage error';
        throw new Error(/fetch|network/i.test(detail) ? 'Upload could not reach Supabase Storage. Check your connection and try again.' : 'Upload failed: ' + detail);
      }
      const { data } = sb.storage.from(cfg.mediaBucket || 'portfolio-media').getPublicUrl(path);
      return data.publicUrl;
    }
  };
})();
