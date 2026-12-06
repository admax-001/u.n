'use strict';

(() => {
  if (!document.body.classList.contains('admin-page')) return;
  const resources=['pages','comments','assets','readers','projects'];
  const route=location.pathname.split('/').filter(Boolean).at(-1);
  const resource=route==='media'?'assets':route;
  if(!resources.includes(resource)) return;
  const main=document.querySelector('.admin-main'); if(!main) return;
  main.querySelector('.admin-unavailable')?.remove();
  document.querySelector('.admin-crud-panel')?.remove();
  const labels={pages:'页面',comments:'评论',assets:'媒体库',readers:'读者',projects:'项目'};
  const panel=document.createElement('section'); panel.className='admin-crud-panel';
  panel.innerHTML=`<header class="admin-crud-head"><div><h2>${labels[resource]}管理</h2><span class="admin-crud-status" id="manage-status">读取中…</span></div>${resource==='readers'?'':'<button type="button" class="admin-crud-button primary" id="manage-create">新增</button>'}</header><div class="admin-crud-tabs" id="comment-filters"></div><div id="manage-form-host"></div><div class="admin-crud-list" id="manage-list"></div>`;
  main.append(panel);
  const status=panel.querySelector('#manage-status'), list=panel.querySelector('#manage-list'), formHost=panel.querySelector('#manage-form-host');
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const config={
    pages:{fields:[['slug','Slug'],['title','标题'],['summary','摘要'],['content','Markdown 正文','textarea'],['draft','草稿','boolean'],['sortOrder','排序','number']]},
    comments:{fields:[['postSlug','文章 Slug'],['author','作者'],['body','评论内容','textarea'],['status','状态','status']]},
    assets:{fields:[['name','名称'],['url','第三方 HTTPS 媒体 URL'],['mimeType','MIME 类型'],['sizeBytes','大小（字节）','number'],['altText','替代文本']]},
    projects:{fields:[['slug','Slug'],['name','项目名称'],['description','项目说明','textarea'],['postSlugs','关联文章 Slug（逗号分隔）'],['sortOrder','排序','number'],['enabled','启用','boolean']]},
  };
  let commentStatus='', editingId=null;
  async function api(url,options={}){
    const response=await fetch(url,{credentials:'same-origin',cache:'no-store',...options,headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{})}});
    const payload=await response.json().catch(()=>null);
    if(!response.ok||payload?.code!==0) throw new Error(payload?.message||`请求失败 (${response.status})`);
    return payload.data;
  }
  const endpoint=`/api/v1/admin/manage/${resource}`;
  function display(item){
    if(resource==='pages') return `${item.slug} · ${item.draft?'草稿':'已发布'} · ${item.summary||''}`;
    if(resource==='comments') return `${item.postSlug||'未关联文章'} · ${item.author||'匿名'} · ${item.status}`;
    if(resource==='assets') return `${item.url} · ${item.mimeType} · ${item.sizeBytes} B`;
    if(resource==='projects') return `${item.slug} · ${item.enabled?'启用':'停用'} · ${(item.postSlugs||[]).join(', ')}`;
    return `${item.date} · 最近访问 ${item.lastSeen}`;
  }
  function openForm(item={}){
    editingId=item.id||null;
    const fields=config[resource].fields.map(([name,title,type])=>{
      const value=item[name];
      if(type==='textarea') return `<label class="wide">${title}<textarea name="${name}" ${['content','body'].includes(name)?'required':''}>${esc(value||'')}</textarea></label>`;
      if(type==='boolean') return `<label>${title}<select name="${name}"><option value="true" ${value?'selected':''}>是</option><option value="false" ${value===false?'selected':''}>否</option></select></label>`;
      if(type==='status') return `<label>${title}<select name="status">${['pending','approved','spam','trash'].map(v=>`<option value="${v}" ${value===v?'selected':''}>${v}</option>`).join('')}</select></label>`;
      const shown=name==='postSlugs'?(value||[]).join(', '):value??'';
      return `<label>${title}<input name="${name}" type="${type||'text'}" value="${esc(shown)}" ${['slug','title','name','url'].includes(name)?'required':''} ${name==='url'?'pattern="https://.+"':''}></label>`;
    }).join('');
    formHost.innerHTML=`<form class="admin-crud-form" id="manage-form">${fields}<p class="wide">媒体元数据只保存 URL，不上传或复制远程文件；URL 必须使用 HTTPS。</p><div class="actions"><button class="admin-crud-button primary" type="submit">保存</button><button class="admin-crud-button" type="button" id="manage-cancel">取消</button></div></form>`;
    const form=formHost.querySelector('form');
    form.addEventListener('submit',async event=>{
      event.preventDefault(); const raw=Object.fromEntries(new FormData(form)), body={};
      for(const [name,,type] of config[resource].fields){
        if(!(name in raw)) continue;
        if(type==='boolean') body[name]=raw[name]==='true';
        else if(type==='number') body[name]=Number(raw[name]||0);
        else if(name==='postSlugs') body[name]=raw[name].split(',').map(s=>s.trim()).filter(Boolean);
        else body[name]=raw[name];
      }
      try{await api(`${endpoint}${editingId?`/${editingId}`:''}`,{method:editingId?'PATCH':'POST',body:JSON.stringify(body)});formHost.replaceChildren();await load();}
      catch(error){status.textContent=error.message||'保存失败';status.classList.add('admin-crud-error');}
    });
    form.querySelector('#manage-cancel').addEventListener('click',()=>{formHost.replaceChildren();editingId=null;});
  }
  async function load(){
    status.textContent='读取中…';status.classList.remove('admin-crud-error');list.replaceChildren();
    try{
      const query=resource==='comments'&&commentStatus?`?status=${encodeURIComponent(commentStatus)}&page_size=100`:'?page_size=100';
      const data=await api(endpoint+query), items=data.items||[];
      list.innerHTML=items.map(item=>`<article class="admin-crud-row"><div><strong>${esc(resource==='readers'?item.visitor:resource==='comments'?item.author||'匿名评论':item.title||item.name)}</strong><small>${esc(display(item))}</small></div><div class="admin-crud-actions">${resource==='readers'?'':`<button class="admin-crud-button" type="button" data-edit="${item.id}">编辑</button>`}<button class="admin-crud-button danger" type="button" data-delete="${item.id}">删除</button></div></article>`).join('')||'<p class="admin-crud-message">暂无记录。</p>';
      list.querySelectorAll('[data-edit]').forEach(button=>button.addEventListener('click',async()=>{try{openForm(await api(`${endpoint}/${button.dataset.edit}`));}catch(error){status.textContent=error.message;status.classList.add('admin-crud-error');}}));
      list.querySelectorAll('[data-delete]').forEach(button=>button.addEventListener('click',async()=>{
        const item=items.find(row=>String(row.id)===button.dataset.delete), displayName=item?.visitor||item?.title||item?.name||item?.author||item?.slug||item?.url;
        if(!confirm(`确定删除${displayName?`「${displayName}」`:'此记录'}？此操作无法撤销。`)) return;
        try{await api(`${endpoint}/${button.dataset.delete}`,{method:'DELETE'});await load();}catch(error){status.textContent=error.message||'删除失败';status.classList.add('admin-crud-error');}
      }));
      status.textContent=`${data.total} 条记录`;
    }catch(error){status.textContent=error.message||'读取失败';status.classList.add('admin-crud-error');}
  }
  if(resource==='comments'){
    const filters=panel.querySelector('#comment-filters');
    filters.innerHTML=[['','全部'],['pending','待审核'],['approved','已通过'],['spam','垃圾评论'],['trash','回收站']].map(([value,label])=>`<button type="button" class="admin-crud-button ${value===commentStatus?'primary':''}" data-status="${value}">${label}</button>`).join('');
    filters.querySelectorAll('[data-status]').forEach(button=>button.addEventListener('click',()=>{commentStatus=button.dataset.status;load();}));
  }
  panel.querySelector('#manage-create')?.addEventListener('click',()=>openForm());
  load();
})();
