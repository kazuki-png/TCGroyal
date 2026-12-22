'use strict'
const get=id=>document.getElementById(id)
const modal=get('detail')
const date=value=>new Date(value).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
const names={pending:'未対応',done:'対応済み',clarify:'要確認'}
let data,active,visible=[],group='',filter='all',frame=0,previous=false
const drafts=new Map()

function element(tag,label,className){
  const node=document.createElement(tag)
  node.textContent=label
  if(className)node.className=className
  return node
}
function action(label,fn,selected){
  const button=element('button',label)
  button.type='button'
  button.onclick=fn
  if(selected!==undefined)button.setAttribute('aria-pressed',String(selected))
  return button
}
function notes(row){return data.requests.filter(item=>item.screen===row.id)}
function suggestion(row){return data.findings[row.id]||data.findings[row.group]}
function high(row){return suggestion(row)?.startsWith('優先　')}
function matches(row,key){
  if(key==='all')return true
  if(key==='high')return high(row)
  if(key==='changed')return !!row.previous
  return notes(row).some(item=>item.state===key)
}
function imageUrl(hash){return '?image='+hash}
function card(row){
  const info=notes(row)
  const pending=info.filter(item=>item.state==='pending').length
  const button=action('',()=>{location.hash=row.id})
  button.className='card'
  const capture=element('div','','capture')
  const img=document.createElement('img')
  img.loading='lazy'
  img.alt=row.title
  img.src=imageUrl(row.frames[0])
  capture.append(img)
  if(row.frames.length>1)capture.append(element('span',row.frames.length+'枚','pages'))
  const caption=element('div','','caption')
  const head=element('div','','flex')
  head.append(element('small',row.group))
  if(pending)head.append(element('span','未対応 '+pending,'tag pending'))
  else if(info.length)head.append(element('span',names[info[0].state],'tag'))
  else if(high(row))head.append(element('span','優先','tag high'))
  else if(row.previous)head.append(element('span','更新あり','tag'))
  caption.append(head,element('h3',row.title),element('p',suggestion(row)?.replace(/^優先　/,'')||''),element('span',info.length?'依頼を確認　'+info.length+'件':'詳細・修正依頼　→','link'))
  button.append(capture,caption)
  return button
}
function render(){
  const all=data.screens
  const categories=['',...new Set(all.map(row=>row.group))]
  get('groups').replaceChildren(...categories.map(name=>new Option(name||'すべての画面',name,false,name===group)))
  get('categories').replaceChildren(...categories.map(name=>{
    const pick=action(name||'すべての画面',()=>{group=name;render();window.scrollTo(0,0)},name===group)
    pick.append(element('span',all.filter(row=>!name||row.group===name).length))
    return pick
  }))
  const needle=get('query').value.trim().toLowerCase()
  const pool=all.filter(row=>(!group||row.group===group)&&[row.title,row.group,suggestion(row),...notes(row).map(n=>n.message)].join(' ').toLowerCase().includes(needle))
  const filters={all:'すべて',high:'優先',...names,changed:'更新あり'}
  get('filters').replaceChildren(...Object.entries(filters).map(([key,label])=>{
    const n=pool.filter(row=>matches(row,key)).length
    return action(label+' '+n,()=>{filter=key;render()},filter===key)
  }))
  visible=pool.filter(row=>matches(row,filter))
  get('gallery').replaceChildren(...visible.map(card))
  get('count').textContent=visible.length+'画面'
  get('message').hidden=visible.length>0
  get('message').textContent='条件に合う画面はありません。'
}
function historyList(){
  const history=notes(active).map(item=>{
    const a=document.createElement('article')
    const line=element('div','','bar')
    const original=action('依頼時の画像 ↗',()=>window.open(imageUrl(item.frame),'_blank','noopener,noreferrer'))
    line.append(element('span',names[item.state],'tag '+item.state),element('time',date(item.createdAt)),original)
    a.append(line,element('p',item.message))
    if(item.comment)a.append(element('small',date(item.updatedAt)+'　'+item.comment))
    return a
  })
  get('history').replaceChildren(...history)
}
function drawFrame(){
  const frames=previous?active.previous:active.frames
  frame=Math.min(frame,frames.length-1)
  const img=get('preview')
  img.src=imageUrl(frames[frame])
  img.alt=active.title+' '+(frame+1)+'枚目'
  img.classList.remove('zoom')
  get('position').textContent=(previous?'変更前　':'')+(frame+1)+' / '+frames.length
  get('up').disabled=frame===0
  get('down').disabled=frame===frames.length-1
  get('compare').hidden=!active.previous
  get('compare').textContent=previous?'最新の画像に戻る':'変更前を見る'
  get('send').disabled=previous
  get('status').textContent=previous?'依頼は最新の画面から送信できます。':''
  document.querySelector('.viewer').scrollTop=0
}
function openHash(){
  if(!data)return
  const row=data.screens.find(item=>item.id===location.hash.slice(1))
  if(!row){modal.close();return}
  active=row
  const index=visible.indexOf(row)
  frame=0
  previous=false
  get('title').textContent=row.title
  get('group').textContent=row.group
  get('note').value=drafts.get(row.id)||''
  get('prev').disabled=index<=0
  get('next').disabled=index<0||index>=visible.length-1
  get('finding').textContent=suggestion(row)||'気になる箇所があれば、下の欄にお書きください。'
  historyList()
  drawFrame()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
  document.querySelector('.editor').scrollTop=0
}
function jump(by){
  const next=visible[visible.indexOf(active)+by]
  if(next){
    history.replaceState(null,'','#'+next.id)
    openHash()
  }
}
get('prev').onclick=()=>jump(-1)
get('next').onclick=()=>jump(1)
get('up').onclick=()=>{frame--;drawFrame()}
get('down').onclick=()=>{frame++;drawFrame()}
get('compare').onclick=()=>{previous=!previous;drawFrame()}
get('preview').onclick=()=>get('preview').classList.toggle('zoom')
get('close').onclick=()=>modal.close()
modal.onclose=()=>history.replaceState(null,'',location.pathname)
get('note').oninput=()=>drafts.set(active.id,get('note').value)
document.querySelector('form').onsubmit=async event=>{
  event.preventDefault()
  const message=get('note').value.trim()
  if(!message||previous||get('send').disabled)return
  const row=active
  const body={screen:row.id,frame:row.frames[frame],message}
  get('send').disabled=true
  get('status').textContent='保存しています…'
  try{
    const response=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!response.ok)throw Error()
    data.requests.unshift(await response.json())
    if(drafts.get(row.id)?.trim()===message)drafts.delete(row.id)
    render()
    if(row===active){
      historyList()
      get('note').value=drafts.get(row.id)||''
      get('status').textContent='修正依頼を受け付けました。'
    }
  }catch{
    if(row===active)get('status').textContent='依頼を保存できませんでした。画面を更新して再度お試しください。'
  }finally{if(row===active)get('send').disabled=previous}
}
get('groups').onchange=e=>{group=e.target.value;render()}
get('query').oninput=()=>render()
window.onhashchange=openHash
async function load(){
  get('reload').disabled=true
  try{
    const response=await fetch('?view=data',{cache:'no-store'})
    if(!response.ok)throw Error()
    data=await response.json()
    get('stamp').textContent=date(data.capturedAt)+' 撮影'
    get('device').textContent='ブラウザ版　'+data.viewport.width+' × '+data.viewport.height+' px　／　'+data.screens.flatMap(s=>s.frames).length+'枚。画面内の取引・個人情報はすべてテスト用です。'
    render()
    openHash()
  }catch{
    get('message').hidden=false
    get('message').textContent='画像一覧を読み込めませんでした。更新をお試しください。'
  }finally{get('reload').disabled=false}
}
get('reload').onclick=load
load()
