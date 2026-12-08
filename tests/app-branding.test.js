import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appManifest,christmasSeason,handleAppBranding} from '../lib/app-branding.js';
const manifestHandler=(req,res)=>handleAppBranding({...req,query:{asset:'app-manifest'}},res);
const iconHandler=(req,res)=>handleAppBranding({...req,query:{asset:'app-icon'}},res);
const date=text=>new Date(text);
test('season follows Mexico City calendar and restores original icons after January 6',()=>{
 assert.equal(christmasSeason(date('2026-12-01T05:59:59Z')),null);
 assert.equal(christmasSeason(date('2026-12-01T06:00:00Z')),2026);
 assert.equal(christmasSeason(date('2027-01-07T05:59:59Z')),2026);
 assert.equal(christmasSeason(date('2027-01-07T06:00:00Z')),null);
 const original=JSON.parse(readFileSync(new URL('../lib/app-manifest-base.json',import.meta.url),'utf8'));
 assert.deepEqual(appManifest(date('2027-02-01T12:00:00Z')).icons,original.icons);
 const festive=appManifest(date('2026-12-08T12:00:00Z'));
 assert.equal(festive.id,'/');assert.equal(festive.start_url,original.start_url);assert.equal(festive.name,original.name);
 assert.equal(festive.icons.length,2);assert(festive.icons.every(i=>i.src.includes('season=2026')&&i.purpose==='any'));
 assert(appManifest(date('2027-12-08T12:00:00Z')).icons[0].src.includes('season=2027'));
});
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;}};}
test('public manifest and PNG handlers support GET/HEAD and reject writes',()=>{
 for(const handler of [manifestHandler,iconHandler]){
  const get=response();handler({method:'GET'},get);assert.equal(get.statusCode,200);assert(get.body);
  const head=response();handler({method:'HEAD'},head);assert.equal(head.statusCode,200);assert.equal(head.body,undefined);
  const post=response();handler({method:'POST'},post);assert.equal(post.statusCode,405);assert.equal(post.headers.Allow,'GET, HEAD');
 }
 assert.equal(handleAppBranding({method:'GET',query:{asset:'book'}},response()),false);
 const png=response();iconHandler({method:'GET'},png);assert.equal(png.headers['Content-Type'],'image/png');assert.equal(png.body.readUInt32BE(16),180);assert.equal(png.body.readUInt32BE(20),180);
});
test('seasonal install assets have the declared sizes; original assets remain separate',()=>{
 for(const size of [180,192,512]){
  const png=readFileSync(new URL(`../assets/christmas-icon-${size}.png`,import.meta.url));assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 assert(config.rewrites.some(r=>r.source==='/manifest.json'&&r.destination==='/api/cancionero?asset=app-manifest'));
 assert(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes("url.pathname === '/manifest.json'"));
});
