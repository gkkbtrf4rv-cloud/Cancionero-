import { handleAppBranding } from '../lib/app-branding.js';
import { handleAttendance } from '../lib/attendance.js';
import crypto from 'crypto';
import { Readable } from 'node:stream';
import { getSessionUser } from '../lib/auth.js';
import { handleProfiles } from '../lib/member-profiles.js';
import { kv } from '@vercel/kv';
import { getAllSongs, saveAllSongs, saveSongCover, deleteSongCover, getSongCoverBlob } from '../lib/song-store.js';
import { cleanEvent, getEvents, saveEvents, getEvent, getEventSummaries, getComments, addComment, getPhotoIndex, addPhoto, getPhotoPage, deleteOwnPhoto, deleteEventData, saveEventCover, deleteEventCover, getPrivateBlob, getPhotoMeta } from '../lib/event-store.js';
import { handleLibraryUpload } from '../lib/library-upload.js';
import { handleLibraryAction } from '../lib/library-actions.js';
import { getPermission, permissionMetadata, getPermissionBlob, handlePermissionAdmin } from '../lib/permission-store.js';
import { handleMemberLibrary, handleMemberBook } from '../lib/library-member.js';

function adminOk(password) { return Boolean(process.env.ADMIN_PASSWORD) && password === process.env.ADMIN_PASSWORD; }
function keepSpacing(value='', max=500) { return String(value ?? '').replace(/\r/g,'').slice(0,max); }
function cleanLine(line = {}) { return { acordes: keepSpacing(line.acordes, 180), texto: keepSpacing(line.texto, 500) }; }
function cleanSong(song = {}, id = '') {
  const titulo = String(song.titulo || '').trim().slice(0, 120);
  const musica = String(song.musica || '').trim().slice(0, 800);
  const estrofas = Array.isArray(song.estrofas) ? song.estrofas.slice(0,80).map(st=>Array.isArray(st)?st.slice(0,40).map(cleanLine).filter(x=>x.acordes.trim()||x.texto.trim()):[]).filter(st=>st.length) : [];
  return { id:id||String(song.id||`admin-${Date.now()}`), titulo, musica, estrofas, origin:String(song.origin||'admin')==='original'?'original':'admin', coverPathname:String(song.coverPathname||'').slice(0,260), coverUpdatedAt:String(song.coverUpdatedAt||'').slice(0,50) };
}
function mergedVersion(songs, events) { return crypto.createHash('sha256').update(JSON.stringify({songs,events})).digest('hex').slice(0,16); }
function safeText(v='',max=600){return String(v??'').trim().slice(0,max);}

async function requireApproved(req,res){
  const session=await getSessionUser(req);
  if(!session){res.status(401).json({error:'Inicia sesión para continuar.'});return null;}
  if(session.user.approved!==true){res.status(403).json({error:'Tu cuenta no tiene acceso autorizado.'});return null;}
  return session;
}

export default async function handler(req, res) {
  if (handleAppBranding(req, res)) return;
  try {
    if (req.method === 'POST') {
      const action=req.body?.action;
      if (typeof action === 'string' && action.startsWith('profile-')) {
        return await handleProfiles(req, res, {store: kv, getSession: getSessionUser, adminPassword: process.env.ADMIN_PASSWORD});
      }
      if(String(action||'').startsWith('attendance-')) return await handleAttendance(req,res);
      const adminActions=new Set(['permission-admin','permission-upload','set-popup','clear-popup','get-popup-admin','list-songs','list-custom-songs','save-song','save-custom-song','delete-song','delete-custom-song','get-song-cover-admin','list-events-admin','save-event','delete-event','library-list','library-upload','library-delete','library-upload-start','library-upload-finish','library-upload-abort','list','upload','delete']);
      if(adminActions.has(action)){
        if(!adminOk(req.body?.password)) return res.status(401).json({error:'Contraseña incorrecta'});
        if(action==='permission-admin' || action==='permission-upload') return handlePermissionAdmin(req,res);
        if(['list','upload','delete'].includes(action)){req.body.action='library-'+action;return handleLibraryAction(req,res);}
        if(['library-upload-start','library-upload-finish','library-upload-abort'].includes(action)) return await handleLibraryUpload(req,res);
        if(action.startsWith('library-')) return handleLibraryAction(req,res);
        if(action==='set-popup'){
          const imageData=String(req.body?.imageData||''),title=safeText(req.body?.title,80),body=safeText(req.body?.body,300);
          if(!imageData.startsWith('data:image/')) return res.status(400).json({error:'Selecciona una imagen válida.'});
          if(imageData.length>1_250_000) return res.status(413).json({error:'La imagen sigue siendo demasiado pesada. Usa una foto más pequeña.'});
          const popup={id:`popup-${Date.now()}`,imageData,title,body,active:true,createdAt:new Date().toISOString()}; await kv.set('app:popup',popup); return res.status(200).json({ok:true,popup:{...popup,imageData:undefined}});
        }
        if(action==='clear-popup'){await kv.del('app:popup');return res.status(200).json({ok:true});}
        if(action==='get-popup-admin'){return res.status(200).json({ok:true,popup:(await kv.get('app:popup'))||null});}
        if(action==='list-songs'||action==='list-custom-songs'){const songs=await getAllSongs();return res.status(200).json({ok:true,songs,total:songs.length});}
        if(action==='get-song-cover-admin'){
          const songId=String(req.body?.songId||'').trim();const songs=await getAllSongs();const song=songs.find(x=>x.id===songId);
          if(!song?.coverPathname)return res.status(200).json({ok:true,imageData:null});
          const result=await getSongCoverBlob(song.coverPathname);if(!result||result.statusCode!==200||!result.stream)return res.status(200).json({ok:true,imageData:null});
          const chunks=[];for await(const chunk of Readable.fromWeb(result.stream))chunks.push(Buffer.from(chunk));
          const contentType=result.blob?.contentType||'image/jpeg';return res.status(200).json({ok:true,imageData:`data:${contentType};base64,${Buffer.concat(chunks).toString('base64')}`});
        }
        if(action==='save-song'||action==='save-custom-song'){
          const songs=await getAllSongs(),incomingId=String(req.body?.song?.id||'').trim(),existing=incomingId?songs.find(s=>s.id===incomingId):null;
          let song=cleanSong({...req.body?.song,origin:existing?.origin||'admin',coverPathname:existing?.coverPathname||'',coverUpdatedAt:existing?.coverUpdatedAt||''},incomingId||`admin-${Date.now()}`);
          if(!song.titulo)return res.status(400).json({error:'Escribe el título de la canción.'}); if(!song.estrofas.length)return res.status(400).json({error:'Agrega al menos una línea de letra o acordes.'});
          const coverImageData=String(req.body?.song?.coverImageData||'');
          if(coverImageData){if(!coverImageData.startsWith('data:image/jpeg'))return res.status(400).json({error:'La portada debe enviarse como JPEG.'});if(coverImageData.length>1050000)return res.status(413).json({error:'La portada sigue siendo demasiado pesada.'});const cover=await saveSongCover(song.id,coverImageData,existing?.coverPathname||'');song={...song,coverPathname:cover.pathname,coverUpdatedAt:cover.updatedAt};}
          else if(req.body?.song?.removeCover===true && existing?.coverPathname){await deleteSongCover(existing.coverPathname);song={...song,coverPathname:'',coverUpdatedAt:new Date().toISOString()};}
          const idx=songs.findIndex(s=>s.id===song.id);if(idx>=0)songs[idx]=song;else songs.push(song);const saved=await saveAllSongs(songs);return res.status(200).json({ok:true,song,total:saved.length});
        }
        if(action==='delete-song'||action==='delete-custom-song'){const id=String(req.body?.id||'').trim(),songs=await getAllSongs(),found=songs.find(s=>s.id===id),next=songs.filter(s=>s.id!==id);if(next.length===songs.length)return res.status(404).json({error:'Canción no encontrada.'});if(found?.coverPathname)await deleteSongCover(found.coverPathname);await saveAllSongs(next);return res.status(200).json({ok:true,total:next.length});}
        if(action==='list-events-admin'){
          const events=await getEventSummaries({includeHidden:true});
          const eventsWithCover=await Promise.all(events.map(async e=>{
            if(!e.coverPathname) return {...e,coverImageData:null};
            try{
              const result=await getPrivateBlob(e.coverPathname);
              if(!result || result.statusCode!==200 || !result.stream) return {...e,coverImageData:null};
              const chunks=[];
              for await (const chunk of Readable.fromWeb(result.stream)) chunks.push(Buffer.from(chunk));
              const contentType=result.blob?.contentType||'image/jpeg';
              return {...e,coverImageData:`data:${contentType};base64,${Buffer.concat(chunks).toString('base64')}`};
            }catch(err){console.error('No se pudo cargar portada para Admin:',err);return {...e,coverImageData:null};}
          }));
          return res.status(200).json({ok:true,events:eventsWithCover});
        }
        if(action==='save-event'){
          const events=await getEvents();const incomingId=safeText(req.body?.event?.id,90);const existing=incomingId?events.find(e=>e.id===incomingId):null;let event=cleanEvent(req.body?.event||{},existing);
          if(!event.title)return res.status(400).json({error:'Escribe el nombre del evento.'}); if(!event.date)return res.status(400).json({error:'Selecciona fecha y hora.'});
          const coverImageData=String(req.body?.event?.coverImageData||'');
          if(coverImageData){
            if(!coverImageData.startsWith('data:image/jpeg'))return res.status(400).json({error:'La portada debe enviarse como JPEG.'});
            if(coverImageData.length>1050000)return res.status(413).json({error:'La portada sigue siendo demasiado pesada.'});
            const cover=await saveEventCover(event.id,coverImageData,existing?.coverPathname||'');
            event={...event,coverPathname:cover.pathname,coverUpdatedAt:cover.updatedAt};
          }else if(req.body?.event?.removeCover===true && existing?.coverPathname){
            await deleteEventCover(existing.coverPathname);event={...event,coverPathname:'',coverUpdatedAt:new Date().toISOString()};
          }
          const idx=events.findIndex(e=>e.id===event.id);if(idx>=0)events[idx]=event;else events.push(event);await saveEvents(events);return res.status(200).json({ok:true,event});
        }
        if(action==='delete-event'){const id=safeText(req.body?.id,90),events=await getEvents(),existing=events.find(e=>e.id===id),next=events.filter(e=>e.id!==id);if(next.length===events.length)return res.status(404).json({error:'Evento no encontrado.'});await deleteEventData(id,existing);await saveEvents(next);return res.status(200).json({ok:true});}
      }

      if(['library-search','library-open','ai-ask'].includes(action)) return await handleMemberLibrary(req,res);

      // Acciones de integrantes autorizados para eventos.
      const session=await requireApproved(req,res); if(!session)return;
      const eventId=safeText(req.body?.eventId,90); const event=await getEvent(eventId);
      if(!event || event.visible===false)return res.status(404).json({error:'Evento no encontrado.'});
      if(action==='event-detail'){
        const [comments,index,summaries]=await Promise.all([getComments(eventId),getPhotoIndex(eventId),getEventSummaries()]);
        const mine=index.filter(p=>p.userId===session.userId).length;
        const clientEvent=summaries.find(e=>e.id===eventId)||event;
        return res.status(200).json({ok:true,event:clientEvent,comments,photoCount:index.length,myPhotoCount:mine});
      }
      if(action==='event-photos'){
        const offset=Math.max(0,Number(req.body?.offset)||0);const page=await getPhotoPage(eventId,offset,12);return res.status(200).json({ok:true,...page});
      }
      if(action==='add-event-comment'){
        if(event.commentsEnabled===false)return res.status(403).json({error:'Los comentarios están desactivados para este evento.'});
        const text=safeText(req.body?.text,600);if(!text)return res.status(400).json({error:'Escribe un comentario.'});
        const comment={id:`comment-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,userId:session.userId,mote:safeText(session.user.mote,80),text,createdAt:new Date().toISOString()};await addComment(eventId,comment);return res.status(200).json({ok:true,comment});
      }
      if(action==='upload-event-photo'){
        if(event.photosEnabled===false)return res.status(403).json({error:'El álbum está desactivado para este evento.'});
        const index=await getPhotoIndex(eventId),mine=index.filter(p=>p.userId===session.userId);if(mine.length>=event.maxPhotosPerUser)return res.status(409).json({error:`Ya subiste el máximo de ${event.maxPhotosPerUser} fotos para este evento.`});
        const imageData=String(req.body?.imageData||'');if(!imageData.startsWith('data:image/jpeg'))return res.status(400).json({error:'La foto debe enviarse como JPEG.'});if(imageData.length>520000)return res.status(413).json({error:'La foto es demasiado pesada. Intenta con otra.'});
        const meta={id:`photo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,userId:session.userId,mote:safeText(session.user.mote,80),caption:safeText(req.body?.caption,160),createdAt:new Date().toISOString()};const savedPhoto=await addPhoto(eventId,meta,imageData);return res.status(200).json({ok:true,photo:{...savedPhoto,blobUrl:undefined,pathname:undefined},myPhotoCount:mine.length+1});
      }
      if(action==='delete-event-photo'){
        const photoId=safeText(req.body?.photoId,100);const ok=await deleteOwnPhoto(eventId,photoId,session.userId);if(!ok)return res.status(404).json({error:'No se encontró esa foto o no te pertenece.'});return res.status(200).json({ok:true});
      }
      return res.status(400).json({error:'Acción no válida.'});
    }

    if(req.method!=='GET')return res.status(405).json({error:'Método no permitido'});
    if(req.query?.asset==='book') return await handleMemberBook(req,res);
    if(req.query?.action==='library-catalog') return await handleMemberLibrary(req,res);
    const session=await requireApproved(req,res);if(!session)return;

    // v30: las imágenes privadas se sirven por esta misma función autenticada.
    // Esto evita depender de URLs firmadas en el navegador y mantiene las fotos privadas.
    const asset=safeText(req.query?.asset,20);
    if(asset==='permission'){
      const doc=await getPermission();
      if(!doc || (req.query?.v && req.query.v!==doc.version)) return res.status(404).json({error:'Permiso no disponible. Actualiza el Cancionero.'});
      const result=await getPermissionBlob(doc);
      if(!result || result.statusCode!==200 || !result.stream) return res.status(404).end('Not found');
      res.setHeader('Content-Type',doc.mimeType);
      res.setHeader('Content-Disposition','inline');
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Cache-Control','private, no-store');
      Readable.fromWeb(result.stream).pipe(res);
      return;
    }
    if(req.query?.action==='permission'){
      res.setHeader('Cache-Control','no-store');
      return res.status(200).json({ok:true,permission:permissionMetadata(await getPermission())});
    }
    if(asset==='cover' || asset==='photo' || asset==='song-cover'){
      let pathname='';
      if(asset==='song-cover'){
        const songId=safeText(req.query?.songId,120);const songs=await getAllSongs();const song=songs.find(s=>s.id===songId);pathname=song?.coverPathname||'';
      }else{
        const eventId=safeText(req.query?.eventId,90); const event=await getEvent(eventId);
        if(!event || event.visible===false)return res.status(404).end('Not found');
        if(asset==='cover') pathname=event.coverPathname||'';
        else {const photoId=safeText(req.query?.photoId,100); const meta=await getPhotoMeta(eventId,photoId);pathname=(meta?.storage==='vercel-blob-private' && meta?.pathname)?meta.pathname:'';}
      }
      if(!pathname)return res.status(404).end('Not found');
      const result=await getPrivateBlob(pathname);
      if(!result || result.statusCode!==200 || !result.stream)return res.status(404).end('Not found');
      res.setHeader('Content-Type',result.blob?.contentType||'image/jpeg');
      res.setHeader('X-Content-Type-Options','nosniff');
      if(result.blob?.etag) res.setHeader('ETag',result.blob.etag);
      res.setHeader('Cache-Control','private, max-age=31536000, immutable');
      Readable.fromWeb(result.stream).pipe(res);
      return;
    }

    const [popup,canciones,eventos,permissionDoc]=await Promise.all([kv.get('app:popup'),getAllSongs(),getEventSummaries(),getPermission()]);
    const version=mergedVersion(canciones,eventos.map(({commentCount,photoCount,...e})=>e));
    res.setHeader('Cache-Control','no-store');
    const cancionesClient=canciones.map(({coverPathname,...song})=>({...song,coverImageUrl:coverPathname?`/api/cancionero?asset=song-cover&songId=${encodeURIComponent(song.id)}&v=${encodeURIComponent(song.coverUpdatedAt||'1')}`:null}));
    return res.status(200).json({ok:true,version,canciones:cancionesClient,eventos,permission:permissionMetadata(permissionDoc),popup:popup?.active?popup:null});
  } catch(err){console.error('Error en cancionero:',err);if(res.headersSent){res.destroy();return;}if(err?.message==='BLOB_UPLOAD_FAILED')return res.status(500).json({error:'No se pudo guardar la foto en Vercel Blob. Revisa que el Blob Store privado esté conectado a este proyecto.'});return res.status(500).json({error:'No se pudo procesar la solicitud.'});}
}
