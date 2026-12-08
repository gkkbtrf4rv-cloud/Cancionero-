import {readFileSync} from 'node:fs';
const original = JSON.parse(readFileSync(new URL('./app-manifest-base.json', import.meta.url), 'utf8'));
export function christmasSeason(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:'America/Mexico_City',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(date).map(p=>[p.type,p.value]));
  const month=Number(parts.month), day=Number(parts.day), year=Number(parts.year);
  return month===12 ? year : month===1 && day<=6 ? year-1 : null;
}
export function appManifest(date = new Date()) {
  const season = christmasSeason(date);
  return {...original, id:'/', icons: season===null ? original.icons.map(icon=>({...icon})) : [192,512].map(size=>({src:`/assets/christmas-icon-${size}.png?season=${season}`,sizes:`${size}x${size}`,type:'image/png',purpose:'any'}))};
}
export function allowIconRequest(req,res) {
  if(req.method==='GET'||req.method==='HEAD')return true;
  res.setHeader('Allow','GET, HEAD');res.statusCode=405;res.end();return false;
}
const iconFiles={
 holiday:new URL('../assets/christmas-icon-180.png',import.meta.url),
 original:new URL('../assets/app-icon-original-180.png',import.meta.url)
};
const iconBuffers=new Map();
export function handleAppBranding(req,res) {
  const asset=req.query?.asset;
  if(!['app-manifest','app-icon'].includes(asset))return false;
  if(!allowIconRequest(req,res))return true;
  res.setHeader('Cache-Control','public, max-age=1800, must-revalidate');
  res.statusCode=200;
  if(asset==='app-manifest'){
    res.setHeader('Content-Type','application/manifest+json; charset=utf-8');
    res.end(req.method==='HEAD'?undefined:JSON.stringify(appManifest()));
  }else{
    const key=christmasSeason()===null?'original':'holiday';
    if(!iconBuffers.has(key))iconBuffers.set(key,readFileSync(iconFiles[key]));
    const icon=iconBuffers.get(key);
    res.setHeader('Content-Type','image/png');res.setHeader('Content-Length',String(icon.length));
    res.end(req.method==='HEAD'?undefined:icon);
  }
  return true;
}
