const $=s=>document.querySelector(s);
const state={
  key:localStorage.getItem('ys_key')||'',
  channels:JSON.parse(localStorage.getItem('ys_channels')||'[]'),
  items:[],
  tab:'videos',
  searchQuery:'',
  searchTokens:{},
  searching:false
};
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save(){localStorage.setItem('ys_key',state.key);localStorage.setItem('ys_channels',JSON.stringify(state.channels))}
function notice(msg){$('#setupNotice').textContent=msg;$('#setupNotice').classList.remove('hidden')}
function hideNotice(){$('#setupNotice').classList.add('hidden')}
async function api(path,params={}){if(!state.key)throw Error('Add your YouTube Data API key in Settings first.');let u=new URL('https://www.googleapis.com/youtube/v3/'+path);Object.entries({...params,key:state.key}).forEach(([k,v])=>u.searchParams.set(k,v));let r=await fetch(u);let j=await r.json();if(!r.ok)throw Error(j.error?.message||'YouTube API request failed');return j}
async function resolveChannel(input){let v=input.trim();if(v.startsWith('UC')&&v.length>20){let d=await api('channels',{part:'snippet,contentDetails',id:v});return d.items?.[0]}let handle=v.replace(/^@/,'');let d=await api('channels',{part:'snippet,contentDetails',forHandle:handle});return d.items?.[0]}
async function addChannel(){let input=$('#channelInput').value.trim();if(!input)return;let btn=$('#addChannel');btn.disabled=true;btn.textContent='Adding…';try{let c=await resolveChannel(input);if(!c)throw Error('Channel not found. Try its @handle or channel ID.');if(state.channels.some(x=>x.id===c.id))throw Error('This channel is already approved.');state.channels.push({id:c.id,name:c.snippet.title,uploads:c.contentDetails.relatedPlaylists.uploads});save();$('#channelInput').value='';renderChannels();await loadFeed()}catch(e){notice(e.message)}finally{btn.disabled=false;btn.textContent='Add channel'}}
async function loadFeed(){if(!state.channels.length){state.items=[];render();return}if(!state.key){notice('Add your YouTube Data API key in Settings to load content.');render();return}notice('Loading approved-channel content…');let all=[];try{for(const c of state.channels){let p=await api('playlistItems',{part:'snippet,contentDetails',playlistId:c.uploads,maxResults:35});let ids=(p.items||[]).map(x=>x.contentDetails.videoId).filter(Boolean);if(ids.length){let v=await api('videos',{part:'snippet,contentDetails,liveStreamingDetails',id:ids.join(',')});all.push(...(v.items||[]).map(x=>({...x,_channel:c.name,_channelId:c.id})))}
let live=await api('search',{part:'snippet',channelId:c.id,type:'video',eventType:'live',maxResults:15});let liveIds=(live.items||[]).map(x=>x.id.videoId).filter(Boolean);if(liveIds.length){let lv=await api('videos',{part:'snippet,contentDetails,liveStreamingDetails',id:liveIds.join(',')});for(let x of lv.items||[])if(!all.some(y=>y.id===x.id))all.push({...x,_channel:c.name,_channelId:c.id,_live:true})}}
state.items=all;hideNotice();render()}catch(e){notice(e.message);render()}}


async function searchApprovedVideos(loadMore=false){
  const q=$('#search').value.trim();
  if(!q)return;

  if(!state.channels.length){
    notice('Approve channels first.');
    return;
  }

  if(!state.key){
    notice('Add your API key in Settings.');
    return;
  }

  if(state.searching)return;

  if(!loadMore){
    state.searchQuery=q;
    state.searchTokens={};
    state.items=[];
  }

  state.searching=true;
  notice('Searching all approved channels…');

  try{
    for(const c of state.channels){
      const token=state.searchTokens[c.id];

      if(token===null)continue;

      const params={
        part:'snippet',
        channelId:c.id,
        type:'video',
        q:state.searchQuery,
        maxResults:25,
        order:'relevance'
      };

      if(token)params.pageToken=token;

      const s=await api('search',params);
      state.searchTokens[c.id]=s.nextPageToken||null;

      const ids=(s.items||[])
        .map(x=>x.id?.videoId)
        .filter(Boolean);

      if(!ids.length)continue;

      const v=await api('videos',{
        part:'snippet,contentDetails,liveStreamingDetails',
        id:ids.join(',')
      });

      state.items.push(...(v.items||[]).map(x=>({
        ...x,
        _channel:c.name,
        _channelId:c.id
      })));
    }

    hideNotice();
  }catch(e){
    notice(e.message);
  }finally{
    state.searching=false;
    render();
  }
}

  const q=$('#search').value.trim();
  if(!q)return;

  if(!state.channels.length){
    notice('Approve channels first.');
    return;
  }

  if(!state.key){
    notice('Add your API key in Settings.');
    return;
  }

  if(state.searching)return;

  if(!loadMore){
    state.searchQuery=q;
    state.searchTokens={};
    state.items=[];
  }

  state.searching=true;
  notice('Searching approved channels…');

  let added=0;

  try{
    for(const c of state.channels){
      if(added>=25)break;

      const token=state.searchTokens[c.id];

      if(token===null)continue;

      const params={
        part:'snippet',
        channelId:c.id,
        type:'video',
        q:state.searchQuery,
        maxResults:25-added,
        order:'relevance'
      };

      if(token)params.pageToken=token;

      const s=await api('search',params);
      state.searchTokens[c.id]=s.nextPageToken||null;

      const ids=(s.items||[])
        .map(x=>x.id?.videoId)
        .filter(Boolean);

      if(!ids.length)continue;

      const v=await api('videos',{
        part:'snippet,contentDetails,liveStreamingDetails',
        id:ids.join(',')
      });

      const items=(v.items||[]).map(x=>({
        ...x,
        _channel:c.name,
        _channelId:c.id
      }));

      state.items.push(...items);
      added+=items.length;
    }

    hideNotice();
  }catch(e){
    notice(e.message);
  }finally{
    state.searching=false;
    render();
  }
}
function kind(item){if(item._live||item.snippet.liveBroadcastContent==='live')return'live';let d=item.contentDetails?.duration||'';let m=d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);let sec=m?(+(m[1]||0)*3600+ +(m[2]||0)*60+ +(m[3]||0)):999999;return sec<=180?'shorts':'videos'}

async function searchApprovedVideos(){
  const q=$('#search').value.trim();
  if(!q){await loadFeed();return}
  if(!state.channels.length){
    notice('Approve channels first.');
    return;
  }
  if(!state.key){
    notice('Add your YouTube API key in Settings.');
    return;
  }

  notice('Searching approved channels…');
  let found=[];

  try{
    for(const c of state.channels){
      const s=await api('search',{
        part:'snippet',
        channelId:c.id,
        type:'video',
        q:q,
        maxResults:25,
        order:'relevance'
      });

      const ids=(s.items||[])
        .map(x=>x.id?.videoId)
        .filter(Boolean);

      if(!ids.length)continue;

      const v=await api('videos',{
        part:'snippet,contentDetails,liveStreamingDetails',
        id:ids.join(',')

function render(){
  if(state.tab==='channels'){
    renderChannels();
    return;
  }

  let q=($('#search').value||'').toLowerCase();

  let list=state.items.filter(x=>
    kind(x)===state.tab &&
    (`${x.snippet.title} ${x._channel}`)
      .toLowerCase().includes(q)
  );

  let html=list.length
    ? '<div class="grid">'+list.map(x=>{
        let t=x.snippet.thumbnails?.medium?.url||
              x.snippet.thumbnails?.default?.url||'';

        return `<article class="video" data-id="${esc(x.id)}">
          <img class="thumb" src="${esc(t)}" loading="lazy">
          <div class="videoInfo">
            <div class="videoTitle">${esc(x.snippet.title)}</div>
            <div class="channel">${esc(x._channel)}</div>
            <div class="meta">${kind(x)==='live'?'● LIVE':kind(x)==='shorts'?'SHORT VIDEO':'VIDEO'}</div>
          </div>
        </article>`;
      }).join('')+'</div>'
    : '<div class="empty">No matching content found.</div>';

  const hasMore=Object.values(state.searchTokens).some(Boolean);

  if(state.searchQuery && hasMore){
    html+='<button id="loadMore" class="primary">Load More Videos</button>';
  }

  $('#content').innerHTML=html;

  document.querySelectorAll('.video').forEach(el=>{
    el.onclick=()=>play(el.dataset.id);
  });

  if($('#loadMore')){
    $('#loadMore').onclick=()=>searchApprovedVideos(true);
  }
}
      
function renderChannels(){let html=`<div class="addBox"><h3>Approve a channel</h3><div class="row"><input id="channelInput" placeholder="@channelhandle or UC… channel ID"><button class="primary" id="addChannel">Add</button></div><p class="hint">Use a YouTube @handle or channel ID. Only channels listed here are included in your feed.</p></div>`;html+=state.channels.length?state.channels.map(c=>`<div class="channelRow"><div class="name"><b>${esc(c.name)}</b><small>${esc(c.id)}</small></div><button data-remove="${esc(c.id)}">Remove</button></div>`).join(''):'<div class="empty">No approved channels yet.</div>';$('#content').innerHTML=html;$('#addChannel').onclick=addChannel;document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{state.channels=state.channels.filter(c=>c.id!==b.dataset.remove);save();loadFeed();renderChannels()})}
function play(id){let x=state.items.find(v=>v.id===id);$('#playingTitle').textContent=x?.snippet.title||'Now playing';$('#player').src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?autoplay=1&playsinline=1&rel=0';$('#playerModal').classList.remove('hidden')}
function closePlayer(){$('#player').src='';$('#playerModal').classList.add('hidden')}
function setTab(tab){state.tab=tab;document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('#toolbar').classList.toggle('hidden',tab==='channels');render()}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
$('#settingsBtn').onclick=()=>{$('#apiKey').value=state.key;$('#settingsModal').classList.remove('hidden')};
$('#closeSettings').onclick=()=>$('#settingsModal').classList.add('hidden');
$('#saveSettings').onclick=()=>{state.key=$('#apiKey').value.trim();save();$('#settingsModal').classList.add('hidden');loadFeed()};
$('#closePlayer').onclick=closePlayer;
$('#refresh').onclick=loadFeed;
$('#search').oninput=()=>{
  if(!$('#search').value.trim())loadFeed();
  else render();
};
$('#search').onkeydown=e=>{
  if(e.key==='Enter')searchApprovedVideos(false)};
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
if(!state.key)notice('First, add your YouTube Data API key using ⚙ Settings.');if(state.channels.length)loadFeed();else render();
