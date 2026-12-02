(() => {
  'use strict';
  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const story = document.querySelector('.scale-story');
  const studio = document.getElementById('quote-studio');
  let pending = false;
  const clamp = (n) => Math.min(1, Math.max(0, n));
  function frame() {
    pending = false;
    const reduced = root.dataset.motion === 'reduced';
    root.classList.toggle('is-scrolled', scrollY > 100);
    if(studio){const r=studio.getBoundingClientRect();root.classList.toggle('in-studio',r.top<innerHeight*.55 && r.bottom>innerHeight*.5);}
    if (hero) {
      const r = hero.getBoundingClientRect();
      if (r.bottom > 0) {
        hero.style.setProperty('--photo-y', `${reduced ? 0 : Math.min(-r.top, innerHeight) * .22}px`);
        hero.style.setProperty('--text-y', `${reduced ? 0 : Math.min(-r.top, innerHeight) * .07}px`);
      }
    }
    if (story) {
      const r = story.getBoundingClientRect();
      story.style.setProperty('--story-p', reduced ? '1' : clamp((innerHeight * .05 - r.top) / Math.max(1, r.height - innerHeight * .95)));
    }
  }
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', schedule, { passive:true });
  window.addEventListener('resize', schedule, { passive:true });
  new MutationObserver(schedule).observe(root, { attributes:true, attributeFilter:['data-motion'] });
  frame();

  const heroCaptions = ['A little more space. A whole new chapter.', 'Natural materials. A considered welcome.', 'Traditional craft. An extraordinary detail.'];
  new MutationObserver(() => { const images=[...document.querySelectorAll('.hero-image')]; const active=images.findIndex(i=>i.classList.contains('is-active')); document.querySelector('.hero-caption').textContent=heroCaptions[Math.max(0,active)]; }).observe(document.querySelector('.hero-images'), {subtree:true,attributes:true,attributeFilter:['class']});

  const photos = [
    ['extension.webp','GJL brick extension with glazed doors'],
    ['buttressed-garden-wall.webp','Brick garden boundary with buttresses'],
    ['brick-wall-corner.webp','Precisely finished brick corner'],
    ['dressed-ragstone-wall.webp','Dressed Kentish ragstone wall'],
    ['twisted-brick-pillars.webp','Decorative twisted brick piers'],
    ['listed-facade.webp','Repointed listed brick facade'],
    ['parapet-restoration.webp','Traditional parapet restoration'],
    ['conservatory.webp','Conservatory and alterations']
  ];
  const photo = document.getElementById('service-photo');
  const tabs = [...document.querySelectorAll('.service-node')];
  let imageRevision = 0;
  function updateServiceImage() {
    const index = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
    const [src, alt] = photos[Math.max(0,index)];
    const revision = ++imageRevision;
    const next = new Image();
    next.onload = () => {
      if (revision !== imageRevision) return;
      photo.src = next.src; photo.alt = alt;
      if (root.dataset.motion !== 'reduced') photo.animate([{opacity:.2,transform:'scale(1.06)'},{opacity:1,transform:'scale(1)'}], {duration:650,easing:'ease-out'});
    };
    next.src = `assets/${src}`;
  }
  if (photo) new MutationObserver(updateServiceImage).observe(document.querySelector('.service-rotor'), {subtree:true,attributes:true,attributeFilter:['aria-selected']});

  const dialogImage = document.getElementById('dialog-image');
  let start;
  dialogImage?.addEventListener('touchstart', e => { start = {x:e.changedTouches[0].clientX,y:e.changedTouches[0].clientY}; }, {passive:true});
  dialogImage?.addEventListener('touchend', e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX-start.x, dy=e.changedTouches[0].clientY-start.y;
    if (Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.5) document.getElementById(dx<0?'dialog-next':'dialog-prev').click();
    start=null;
  }, {passive:true});

  const form = document.getElementById('quick-enquiry');
  let enquiry = '';
  form?.addEventListener('submit', e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const d = new FormData(form);
    enquiry = `Hi Gary,\n\nI’d like to discuss this project: ${d.get('service').toLowerCase()}.\n\n${d.get('description')}\n\nLocation: ${d.get('location')}\nName: ${d.get('name')}\nEmail: ${d.get('email')}\nPhone: ${d.get('phone') || 'Not provided'}\n\nThanks,\n${d.get('name')}`;
    document.getElementById('enquiry-email').href = `mailto:gary@gjlbrickwork.com?subject=${encodeURIComponent('Project enquiry: '+d.get('service'))}&body=${encodeURIComponent(enquiry)}`;
    document.getElementById('enquiry-result').hidden = false;
  });
  form?.addEventListener('input', () => { document.getElementById('enquiry-result').hidden = true; });
  document.getElementById('enquiry-download')?.addEventListener('click', () => {
    if (!enquiry) return;
    const url = URL.createObjectURL(new Blob([enquiry],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a'); link.href=url; link.download='GJL-project-enquiry.txt'; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
})();
