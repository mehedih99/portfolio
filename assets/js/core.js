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
    supabase: sb,
    configured: !placeholder,
    clone(obj){ return JSON.parse(JSON.stringify(obj)); },
    async loadContent(){
      const readCache=key=>{try{const value=JSON.parse(localStorage.getItem(key));return value?.profile?value:null}catch{return null}};
      const local=readCache('portfolio_content_preview');
      const cached=readCache('portfolio_content_last_good');
      if (!sb) return local || cached || this.clone(window.DEFAULT_CONTENT);
      try {
        const { data, error } = await sb.from('portfolio_content').select('content').eq('id', cfg.contentRowId || 1).maybeSingle().abortSignal(AbortSignal.timeout(5000));
        if (error) throw error;
        if (data?.content?.profile) {try{localStorage.setItem('portfolio_content_last_good',JSON.stringify(data.content))}catch{}return data.content;}
      } catch (e) { console.warn('Remote portfolio load failed, using fallback.', e); }
      return cached || local || this.clone(window.DEFAULT_CONTENT);
    },
    async saveContent(content){
      localStorage.setItem('portfolio_content_preview', JSON.stringify(content));
      if (!sb) return { localOnly:true };
      const payload = { id: cfg.contentRowId || 1, content, updated_at: new Date().toISOString() };
      const { error } = await sb.from('portfolio_content').upsert(payload, { onConflict:'id' });
      if (error) throw error;
      try { localStorage.setItem('portfolio_content_last_good', JSON.stringify(content)); } catch {}
      return { localOnly:false };
    },
    clearLocal(){ localStorage.removeItem('portfolio_content_preview'); },
    slug(s){ return (s||'file').toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,''); },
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
