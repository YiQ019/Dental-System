const API = '/api';
const state = { view: 'overview', cache: {} };
const labels = { overview: '运营总览', appointments: '预约与就诊', patients: '患者档案', clinics: '诊所管理', dentists: '牙医与资质', treatments: '治疗项目', performance: '季度绩效' };
const $ = s => document.querySelector(s);
const money = n => `¥${Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
const dateLabel = d => d ? d.replaceAll('-', '.') : '—';
const localDate = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const statusLabel = { confirmed: '已预约', 'checked-in': '已签到', completed: '已完成', cancelled: '已取消', rescheduled: '已改期', 'no-show': '未到诊' };
async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, { headers: { 'Content-Type': 'application/json' }, ...options });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || '请求失败');
  return data;
}
function showToast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2300); }
function badge(status) { return `<span class="badge ${status}">${statusLabel[status] || status}</span>`; }
function clinicName(id) { return (state.cache.clinics || []).find(x => x.id === id)?.name || id; }
function dentistName(id) { return (state.cache.dentists || []).find(x => x.id === id)?.name || id; }
function patientName(id) { return (state.cache.patients || []).find(x => x.id === id)?.name || id; }
function treatmentName(id) { return (state.cache.treatments || []).find(x => x.id === id)?.name || id; }
async function prime() {
  const [clinics, dentists, patients, treatments] = await Promise.all(['clinics','dentists','patients','treatments'].map(x => api(`/${x}`)));
  Object.assign(state.cache, { clinics, dentists, patients, treatments });
}
function section(title, subtitle, actions = '') { return `<div class="section-title"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="toolbar">${actions}</div></div>`; }
function table(headers, rows) { return `<div class="panel"><div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}" class="empty">暂无记录</td></tr>`}</tbody></table></div></div>`; }
async function render() {
  $('#page-heading').textContent = labels[state.view];
  $('#content').innerHTML = '<div class="empty">正在载入数据…</div>';
  try {
    await prime();
    const viewFn = ({ overview, appointments, patients, clinics, dentists, treatments, performance })[state.view];
    $('#content').innerHTML = await viewFn();
    bindView();
  } catch (e) { $('#content').innerHTML = `<div class="panel empty">${e.message}。请确认服务端已启动。</div>`; }
}
async function overview() {
  const [o, appointments, performance] = await Promise.all([api('/overview'), api('/appointments'), api('/performance')]);
  const today = localDate();
  const todays = appointments.filter(a => a.date === today).sort((a,b) => a.time.localeCompare(b.time));
  const totalRevenue = performance.reduce((n, x) => n + x.revenue, 0);
  const max = Math.max(1, ...performance.map(x => x.revenue));
  const rows = todays.map(a => `<tr><td><div class="primary-text">${a.time} · ${patientName(a.patientId)}</div><div class="subtext">${a.id}</div></td><td>${clinicName(a.clinicId)}</td><td>${dentistName(a.dentistId)}</td><td>${(a.requestedTreatments || []).map(treatmentName).join('、') || '待确认'}</td><td>${badge(a.status)}</td><td><div class="inline-actions"><button class="text-button" data-action="checkin" data-id="${a.id}">签到</button><button class="text-button" data-action="complete" data-id="${a.id}">完成就诊</button></div></td></tr>`).join('');
  return `${section('运营总览','全连锁预约、服务与经营数据')}
    <div class="metric-grid"><div class="metric"><div class="metric-label">诊所数</div><div class="metric-value">${o.clinicCount}</div><div class="metric-note">纳入统一运营</div></div><div class="metric"><div class="metric-label">牙医数</div><div class="metric-value">${o.dentistCount}</div><div class="metric-note">多诊所排班</div></div><div class="metric"><div class="metric-label">患者档案</div><div class="metric-value">${o.patientCount}</div><div class="metric-note">跨诊所共享</div></div><div class="metric"><div class="metric-label">本季已记录收入</div><div class="metric-value">${money(totalRevenue)}</div><div class="metric-note">按已完成治疗行汇总</div></div></div>
    <div class="panel"><div class="panel-head"><strong>牙医季度收入</strong><span>按实际完成治疗汇总</span></div><div class="chart-area"><div><div class="bars">${performance.map(p => `<div class="bar-item"><div class="bar-value">${money(p.revenue)}</div><div class="bar" style="height:${Math.max(5, p.revenue/max*74)}%"></div><div class="bar-label">${p.dentistName}</div></div>`).join('')}</div><div class="legend-row"><span><i class="legend-dot"></i>治疗收入</span></div></div><div class="summary-list"><div class="summary-row"><span>今日预约</span><b>${todays.length} 人</b></div><div class="summary-row"><span>待接诊</span><b>${todays.filter(a=>['confirmed','checked-in'].includes(a.status)).length} 人</b></div><div class="summary-row"><span>已取消预约</span><b>${appointments.filter(a=>a.status==='cancelled').length} 次</b></div><div class="summary-row"><span>激励池预估</span><b>${money(performance.reduce((s,p)=>s+p.incentivePool,0))}</b></div></div></div></div>
    <div class="panel"><div class="panel-head"><strong>今日接诊安排</strong><span>${dateLabel(today)}</span></div>${table(['时间 / 患者','诊所','牙医','预约需求','状态','操作'],rows)}</div>`;
}
async function appointments() {
  const rows = (await api('/appointments')).sort((a,b) => (b.date+b.time).localeCompare(a.date+a.time)).map(a => `<tr><td><div class="primary-text">${dateLabel(a.date)} ${a.time}</div><div class="subtext">${a.id} · ${a.source || '系统'}</div></td><td><div class="primary-text">${patientName(a.patientId)}</div><div class="subtext">${(state.cache.patients.find(p=>p.id===a.patientId)?.allergies||[]).join('、') || '无已知过敏'}</div></td><td>${clinicName(a.clinicId)}</td><td>${dentistName(a.dentistId)}</td><td>${(a.requestedTreatments||[]).map(treatmentName).join('、')}</td><td>${badge(a.status)}</td><td><div class="inline-actions"><button class="text-button" data-action="checkin" data-id="${a.id}">签到</button><button class="text-button" data-action="complete" data-id="${a.id}">录治疗/结账</button><button class="text-button red" data-action="cancel" data-id="${a.id}">取消</button></div></td></tr>`).join('');
  return `${section('预约与就诊','预约来源、到诊状态、治疗记录及结算', '<button class="button primary" data-action="new-appointment">＋ 新建预约</button>')}
    <div class="filter-row"><input class="input search" id="appt-search" placeholder="搜索患者、预约编号或牙医"><select class="select" id="appt-status"><option value="">全部状态</option><option value="confirmed">已预约</option><option value="checked-in">已签到</option><option value="completed">已完成</option><option value="cancelled">已取消</option><option value="no-show">未到诊</option></select><input class="input" type="date" id="appt-date"></div>
    <div id="appointments-table">${table(['预约时间','患者 / 过敏提示','诊所','牙医','预约需求','状态','操作'],rows)}</div>`;
}
async function patients() {
  const patients = await api('/patients');
  const rows = patients.map(p => `<tr><td><div class="primary-text">${p.name}</div><div class="subtext">${p.id} · ${p.birthDate || '出生日期未录'}</div></td><td>${p.phone}</td><td>${p.email || '—'}</td><td>${p.allergies?.length ? p.allergies.map(x=>`<span class="badge no-show">${x}</span>`).join(' ') : '无已知过敏'}</td><td>${p.emergencyName || '—'} ${p.emergencyPhone ? `· ${p.emergencyPhone}` : ''}</td><td>${p.address || '—'}</td><td><button class="text-button" data-action="edit-patient" data-id="${p.id}">编辑</button></td></tr>`).join('');
  return `${section('患者档案','统一管理患者联系信息、紧急联系人和过敏史','<button class="button primary" data-action="new-patient">＋ 新增患者</button>')}<div class="filter-row"><input class="input search" id="patient-search" placeholder="搜索姓名、手机号或患者编号"><span class="small-stat"><b>${patients.length}</b>份档案</span></div><div id="patients-table">${table(['患者','电话','邮箱','已知过敏','紧急联系人','账单地址','操作'],rows)}</div>`;
}
async function clinics() {
  const items = await api('/clinics');
  const rows = items.map(c=>`<tr><td><div class="primary-text">${c.name}</div><div class="subtext">${c.id}</div></td><td>${c.address}</td><td>${c.manager}</td><td>${c.phone}</td><td>${c.area} m²</td><td>${(state.cache.dentists.filter(d=>d.clinics.includes(c.id))).length} 位</td><td><button class="text-button" data-action="edit-clinic" data-id="${c.id}">编辑</button></td></tr>`).join('');
  return `${section('诊所管理','维护门店信息与跨店排班范围','<button class="button primary" data-action="new-clinic">＋ 新增诊所</button>')}${table(['诊所','地址','负责人','电话','面积','可排班牙医','操作'],rows)}`;
}
async function dentists() {
  const items = await api('/dentists');
  const rows = items.map(d=>`<tr><td><div class="primary-text">${d.name}</div><div class="subtext">${d.id}</div></td><td>${d.phone}</td><td>${d.email}</td><td>${d.qualifications.join('、')}</td><td>${d.clinics.map(clinicName).join('、')}</td><td>${d.active ? '<span class="badge confirmed">在职</span>' : '<span class="badge">停用</span>'}</td><td><button class="text-button" data-action="edit-dentist" data-id="${d.id}">编辑</button></td></tr>`).join('');
  return `${section('牙医与资质','维护牙医资料、专业资质及可服务诊所','<button class="button primary" data-action="new-dentist">＋ 新增牙医</button>')}${table(['牙医','电话','邮箱','资质','服务诊所','状态','操作'],rows)}`;
}
async function treatments() {
  const items = await api('/treatments');
  const rows = items.map(t=>`<tr><td><div class="primary-text">${t.name}</div><div class="subtext">${t.id}</div></td><td>${money(t.unitPrice)}</td><td>${t.qualification || '无指定资质'}</td><td><button class="text-button" data-action="edit-treatment" data-id="${t.id}">编辑</button></td></tr>`).join('');
  return `${section('治疗项目','管理标准治疗目录及预约参考单价','<button class="button primary" data-action="new-treatment">＋ 新增项目</button>')}${table(['项目','参考单价','预约资质要求','操作'],rows)}`;
}
async function performance() {
  const rows = (await api('/performance?quarter=2026-Q3')).map(p=>`<tr><td><div class="primary-text">${p.dentistName}</div><div class="subtext">${p.dentistId}</div></td><td>${money(p.revenue)}</td><td>${money(p.supplyCost)}</td><td>${money(p.operatingExpense)}</td><td class="primary-text">${money(p.netProfit)}</td><td>${money(p.incentivePool)}</td></tr>`).join('');
  return `${section('季度绩效','收入、耗材成本和运营费用按牙医汇总')}
    <div class="filter-row"><select class="select"><option>2026 年第 3 季度</option><option>2026 年第 2 季度</option><option>2026 年第 1 季度</option></select><span class="small-stat">激励池比例 <b>10%</b></span></div>
    <div class="panel"><div class="panel-head"><strong>牙医季度经营表现</strong><span>激励池暂按 max(净利润, 0) × 10% 估算</span></div>${table(['牙医','收入','医疗用品成本','运营费用','净利润','激励池估算'],rows)}</div>
    <div class="panel"><div class="panel-head"><strong>口径说明</strong></div><div style="padding:15px 17px;color:#687874;font-size:12px;line-height:1.8">当前演示版按就诊日期和已完成治疗行统计收入。运营费用录入为季度模拟数据；正式上线前需由 ADC 确认收入确认时点、牙医直接成本与公共费用的分摊规则，以及净利润为负时的激励处理方式。</div></div>`;
}
function bindView() {
  document.querySelectorAll('[data-action]').forEach(btn => btn.addEventListener('click', () => act(btn.dataset.action, btn.dataset.id)));
  const search = $('#appt-search'); if(search) search.addEventListener('input', filterAppointments);
  const status = $('#appt-status'); if(status) status.addEventListener('change', filterAppointments);
  const date = $('#appt-date'); if(date) date.addEventListener('change', filterAppointments);
  const psearch = $('#patient-search'); if(psearch) psearch.addEventListener('input', filterPatients);
}
async function filterAppointments() {
  const q=$('#appt-search').value.toLowerCase(), st=$('#appt-status').value, dt=$('#appt-date').value;
  const items=(await api('/appointments')).filter(a => (!st||a.status===st)&&(!dt||a.date===dt)&&(`${patientName(a.patientId)} ${a.id} ${dentistName(a.dentistId)}`.toLowerCase().includes(q)));
  $('#appointments-table').innerHTML=table(['预约时间','患者 / 过敏提示','诊所','牙医','预约需求','状态','操作'],items.map(a=>`<tr><td>${dateLabel(a.date)} ${a.time}<div class="subtext">${a.id}</div></td><td>${patientName(a.patientId)}<div class="subtext">${(state.cache.patients.find(p=>p.id===a.patientId)?.allergies||[]).join('、')||'无已知过敏'}</div></td><td>${clinicName(a.clinicId)}</td><td>${dentistName(a.dentistId)}</td><td>${(a.requestedTreatments||[]).map(treatmentName).join('、')}</td><td>${badge(a.status)}</td><td><div class="inline-actions"><button class="text-button" data-action="checkin" data-id="${a.id}">签到</button><button class="text-button" data-action="complete" data-id="${a.id}">录治疗/结账</button><button class="text-button red" data-action="cancel" data-id="${a.id}">取消</button></div></td></tr>`).join('')); bindView();
}
async function filterPatients() {
  const q=$('#patient-search').value.toLowerCase();
  const items=(await api('/patients')).filter(p=>`${p.name} ${p.phone} ${p.id}`.toLowerCase().includes(q));
  $('#patients-table').innerHTML=table(['患者','电话','邮箱','已知过敏','紧急联系人','账单地址','操作'],items.map(p=>`<tr><td>${p.name}<div class="subtext">${p.id}</div></td><td>${p.phone}</td><td>${p.email||'—'}</td><td>${p.allergies?.join('、')||'无已知过敏'}</td><td>${p.emergencyName||'—'} ${p.emergencyPhone||''}</td><td>${p.address||'—'}</td><td><button class="text-button" data-action="edit-patient" data-id="${p.id}">编辑</button></td></tr>`).join('')); bindView();
}
function openModal(title, fields, existing, onSave) {
  $('#modal-title').textContent=title;
  $('#modal-body').innerHTML=fields.map(f=>{
    const value=existing?.[f.name]; const opts=f.options;
    if(f.type==='textarea') return `<div class="field ${f.full?'full':''}"><label>${f.label}</label><textarea name="${f.name}" ${f.required?'required':''}>${value||''}</textarea></div>`;
    if(f.type==='select') return `<div class="field ${f.full?'full':''}"><label>${f.label}</label><select name="${f.name}" ${f.required?'required':''}>${opts.map(([k,v])=>`<option value="${k}" ${value===k?'selected':''}>${v}</option>`).join('')}</select></div>`;
    return `<div class="field ${f.full?'full':''}"><label>${f.label}</label><input name="${f.name}" type="${f.type||'text'}" value="${Array.isArray(value)?value.join(', '):value||''}" ${f.required?'required':''} ${f.min?'min="'+f.min+'"':''}></div>`;
  }).join('');
  const dialog=$('#modal');
  $('#modal-submit').onclick=async e=>{e.preventDefault();const fd=new FormData($('#modal-body').closest('form'));let data=Object.fromEntries(fields.map(f=>[f.name,fd.get(f.name)])); for(const f of fields) if(f.type==='tags') data[f.name]=String(data[f.name]||'').split(/[,，]/).map(x=>x.trim()).filter(Boolean); try{await onSave(data);dialog.close();await render();showToast('已保存');}catch(err){showToast(err.message);} };
  dialog.showModal();
}
async function act(action,id) {
  try {
    if(action==='checkin') { await api(`/appointments/${id}`,{method:'PATCH',body:JSON.stringify({status:'checked-in'})}); showToast('已签到'); return render(); }
    if(action==='cancel') { if(!confirm('确认取消该预约？')) return; await api(`/appointments/${id}`,{method:'PATCH',body:JSON.stringify({status:'cancelled'})}); showToast('预约已取消'); return render(); }
    if(action==='complete') {
      const a=await api(`/appointments/${id}`);
      const treatmentOptions=state.cache.treatments.map(t=>[t.id,t.name]);
      openModal('记录实际治疗并结账',[{name:'treatmentId',label:'治疗项目',type:'select',options:treatmentOptions,required:true},{name:'units',label:'标准单位数量',type:'number',required:true,min:'1'},{name:'unitPrice',label:'当次单位价格',type:'number',required:true,min:'0'},{name:'clinicalNote',label:'就诊备注',type:'textarea',full:true}],null,async d=>{const line={treatmentId:d.treatmentId,units:Number(d.units),unitPrice:Number(d.unitPrice)}; const lines=[...(a.actualTreatments||[]),line]; await api(`/appointments/${id}`,{method:'PATCH',body:JSON.stringify({status:'completed',attended:true,actualTreatments:lines,clinicalNote:d.clinicalNote})}); const total=lines.reduce((s,x)=>s+x.units*x.unitPrice,0); const invoices=await api('/invoices'); if(!invoices.some(i=>i.appointmentId===id)) await api('/invoices',{method:'POST',body:JSON.stringify({appointmentId:id,patientId:a.patientId,lines,total})}); }); return;
    }
    if(action==='new-appointment') return appointmentModal();
    if(action==='new-patient'||action==='edit-patient') {const old=state.cache.patients.find(x=>x.id===id); return openModal(old?'编辑患者档案':'新增患者',[{name:'name',label:'姓名',required:true},{name:'birthDate',label:'出生日期',type:'date'},{name:'phone',label:'手机号',required:true},{name:'email',label:'电子邮箱'},{name:'address',label:'账单地址',full:true},{name:'emergencyName',label:'紧急联系人'},{name:'emergencyPhone',label:'紧急联系人电话'},{name:'allergies',label:'已知过敏（逗号分隔）',type:'tags',full:true}],old,async d=>{if(old) await api(`/patients/${id}`,{method:'PATCH',body:JSON.stringify(d)}); else await api('/patients',{method:'POST',body:JSON.stringify({...d,allergies:d.allergies})});}); }
    if(action==='new-clinic'||action==='edit-clinic') {const old=state.cache.clinics.find(x=>x.id===id); return openModal(old?'编辑诊所':'新增诊所',[{name:'id',label:'诊所编号',required:true},{name:'name',label:'诊所名称',required:true},{name:'address',label:'邮政地址',full:true},{name:'manager',label:'负责人'},{name:'phone',label:'电话'},{name:'area',label:'面积（平方米）',type:'number'}],old,async d=>{d.area=Number(d.area); if(old) await api(`/clinics/${id}`,{method:'PATCH',body:JSON.stringify(d)}); else await api('/clinics',{method:'POST',body:JSON.stringify(d)});}); }
    if(action==='new-dentist'||action==='edit-dentist') {const old=state.cache.dentists.find(x=>x.id===id); return openModal(old?'编辑牙医':'新增牙医',[{name:'id',label:'员工编号',required:true},{name:'name',label:'姓名',required:true},{name:'phone',label:'电话'},{name:'email',label:'邮箱'},{name:'qualifications',label:'资质（逗号分隔）',type:'tags',full:true},{name:'clinics',label:'服务诊所编号（逗号分隔）',type:'tags',full:true}],old,async d=>{d.active=true; if(old) await api(`/dentists/${id}`,{method:'PATCH',body:JSON.stringify(d)}); else await api('/dentists',{method:'POST',body:JSON.stringify(d)});}); }
    if(action==='new-treatment'||action==='edit-treatment') {const old=state.cache.treatments.find(x=>x.id===id); return openModal(old?'编辑治疗项目':'新增治疗项目',[{name:'id',label:'项目编号',required:true},{name:'name',label:'项目名称',required:true},{name:'unitPrice',label:'参考单价',type:'number'},{name:'qualification',label:'所需牙医资质'}],old,async d=>{d.unitPrice=Number(d.unitPrice); if(old) await api(`/treatments/${id}`,{method:'PATCH',body:JSON.stringify(d)}); else await api('/treatments',{method:'POST',body:JSON.stringify(d)});}); }
  } catch(e) { showToast(e.message); }
}
function appointmentModal() {
  const date=new Date(); date.setDate(date.getDate()+1); const dateStr=date.toISOString().slice(0,10);
  openModal('人工登记预约',[{name:'patientId',label:'患者',type:'select',options:state.cache.patients.map(p=>[p.id,`${p.name} · ${p.phone}`]),required:true},{name:'clinicId',label:'诊所',type:'select',options:state.cache.clinics.map(c=>[c.id,c.name]),required:true},{name:'dentistId',label:'牙医',type:'select',options:state.cache.dentists.map(d=>[d.id,d.name]),required:true},{name:'date',label:'日期',type:'date',required:true},{name:'time',label:'时间',type:'time',required:true},{name:'requestedTreatments',label:'预约治疗项目编号（逗号分隔）',type:'tags',full:true},{name:'note',label:'备注',type:'textarea',full:true}],{date:dateStr},async d=>{d.requestedTreatments=String(d.requestedTreatments||'').split(/[,，]/).map(x=>x.trim()).filter(Boolean);d.source='电话';await api('/appointments',{method:'POST',body:JSON.stringify(d)});});
}
$('#navigation').addEventListener('click',e=>{const btn=e.target.closest('[data-view]');if(!btn)return;document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x===btn));state.view=btn.dataset.view;render();});
render();
