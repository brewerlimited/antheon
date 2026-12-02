class GJLProjectStudio extends HTMLElement {
  connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.setAttribute('aria-label','Interactive 3D project builder');
    const syncMotion=()=>this.setAttribute('data-motion',document.documentElement.dataset.motion||'full');
    syncMotion();
    this.motionObserver=new MutationObserver(syncMotion);
    this.motionObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
    this.nearObserver=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){this.nearObserver.disconnect();this.load();}
    },{rootMargin:'650px 0px'});
    this.nearObserver.observe(this);
  }
  selectService(id){
    if(typeof id!=='string'||!id)return;
    if(this.controller){this.controller.selectService(id);return;}
    this.pendingService=id;
    this.load();
  }
  async load(){
    if(this.loading)return;
    this.loading=true;
    try{
      const base=new URL('./',import.meta.url);
      const [template,css,app]=await Promise.all([
        fetch(new URL('template.html',base)).then(r=>{if(!r.ok)throw Error('Template unavailable');return r.text();}),
        fetch(new URL('studio.css',base)).then(r=>{if(!r.ok)throw Error('Styles unavailable');return r.text();}),
        import('./studio-app.js')
      ]);
      const root=this.shadowRoot||this.attachShadow({mode:'open'});
      root.innerHTML=`<style>${css}</style>${template}`;
      this.controller=app.mountStudio(root);
      if(this.pendingService){this.controller.selectService(this.pendingService);this.pendingService=null;}
      this.textContent='';
      this.setAttribute('data-ready','true');
      if(location.hash==='#quote-studio')requestAnimationFrame(()=>alignQuote(false));
      this.visibleObserver=new IntersectionObserver(entries=>this.controller?.setVisible(entries[0].isIntersecting),{threshold:0});
      this.visibleObserver.observe(this);
    }catch(error){
      const fallback=this.shadowRoot||this;
      this.controller?.dispose();
      fallback.innerHTML='<div class="quote-loading quote-load-error"><p>The project builder couldn’t load.</p><button type="button">Try again</button><a href="tel:+447713490385">Or call Gary on 07713 490385</a></div>';
      fallback.querySelector('button').onclick=()=>{this.loading=false;this.load();};
      console.warn('GJL project builder could not load',error);
    }
  }
  disconnectedCallback(){this.nearObserver?.disconnect();this.visibleObserver?.disconnect();this.motionObserver?.disconnect();this.controller?.dispose();}
}
customElements.define('gjl-project-studio',GJLProjectStudio);

function alignQuote(smooth=true){const target=document.getElementById('quote-studio');if(!target)return;const header=document.querySelector('.floating-header');const gap=(header?.getBoundingClientRect().bottom||92)+17;const top=target.getBoundingClientRect().top+window.scrollY-gap;window.scrollTo({top:Math.max(0,top),behavior:smooth&&document.documentElement.dataset.motion!=='reduced'?'smooth':'instant'});target.focus({preventScroll:true});}
document.querySelectorAll('a[href="#quote-studio"]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();if(link.dataset.quoteService)document.querySelector('gjl-project-studio')?.selectService(link.dataset.quoteService);if(location.hash!=='#quote-studio')history.pushState(null,'','#quote-studio');alignQuote();}));
