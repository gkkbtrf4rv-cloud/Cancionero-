/* Optional home-screen icon instructions; this never installs or removes an app. */
(() => {
  const host = document.querySelector('#vista-lista');
  if (!host) return;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  const month=Number(parts.month),day=Number(parts.day),year=Number(parts.year);
  const holiday=month===12 || month===1 && day<=6;
  const returning=month===1 && day>=7;
  if (!holiday && !returning) return;
  const season=month===12?year:year-1;
  const key=`cancionero_icon_help_${season}_${holiday?'holiday':'return'}`;
  let dismissed=false;
  try {dismissed=localStorage.getItem(key)==='done';} catch {}
  const card=document.createElement('section');card.className='app-icon-help';card.setAttribute('aria-label',holiday?'Icono navideño opcional':'Volver al icono habitual');
  const top=document.createElement('div');top.className='app-icon-help-top';
  const icon=document.createElement('img');icon.src=holiday?'/assets/christmas-icon-180.png':'/assets/app-icon-original-180.png';icon.alt=holiday?'Escudo con gorrito navideño':'Escudo habitual de la Tuna';icon.width=64;icon.height=64;
  const intro=document.createElement('div');const title=document.createElement('h3');title.textContent=holiday?'Un icono navideño para tu celular':'Volvamos al icono de siempre';
  const text=document.createElement('p');text.textContent=holiday?'Es opcional. Si te gusta, puedes añadir el acceso con el escudo navideño.':'Si usaste el icono navideño, aquí tienes cómo volver al escudo habitual.';
  intro.append(title,text);top.append(icon,intro);
  const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=holiday?'Cómo poner el nuevo icono':'Cómo volver al icono habitual';details.append(summary);
  const iphone=document.createElement('p');iphone.textContent='iPhone: abre cancionero-ten.vercel.app en Safari → Compartir → Añadir a pantalla de inicio → Añadir. El acceso nuevo usará el icono disponible ahora.';
  const android=document.createElement('p');android.textContent='Android: abre el Cancionero en Chrome → menú ⋮ → Instalar aplicación o Añadir a pantalla de inicio. Si ya está instalado, el cambio del icono lo gestiona Chrome y puede tardar; no hace falta borrar tus datos.';
  const note=document.createElement('p');note.textContent='Comprueba el nuevo acceso antes de quitar el anterior. Puede pedirte iniciar sesión de nuevo. Si ya tienes el icono que quieres, no necesitas hacer nada.';
  details.append(iphone,android,note);
  const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Ya está / Ocultar aviso';dismiss.addEventListener('click',()=>{try{localStorage.setItem(key,'done');}catch{}card.remove();});
  card.append(top,details,dismiss);
  if(!dismissed)host.prepend(card);
  const settings=document.querySelector('#settingsPanel');
  if(settings){
    const reopen=document.createElement('button');reopen.type='button';reopen.className='account-btn';
    reopen.textContent=holiday?'Icono navideño · Instrucciones':'Volver al icono habitual';
    reopen.addEventListener('click',()=>{
      settings.classList.remove('open');
      document.querySelector('[data-premium-nav="home"]')?.click();
      host.prepend(card);details.open=true;
      requestAnimationFrame(()=>card.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
    });
    settings.append(reopen);
  }
})();
