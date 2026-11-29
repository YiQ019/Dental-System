// 排班周视图：重复排班显示为可接诊时段，预约显示为独立卡片。
const calSlotHeight = 54;
const calStartHour = 8;
const calEndHour = 19;
const calWeekNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

function calDateKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
function calMonday(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return monday;
}
function calAddDays(date, days) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}
function calMinutes(time) {
  const [h, m] = String(time || '00:00').split(':').map(Number);
  return h * 60 + m;
}
function calPosition(time) {
  return (calMinutes(time) - calStartHour * 60) / 30 * calSlotHeight;
}
function calOptions(items, selected, label) {
  return '<option value="">' + label + '</option>' + items.map(x => '<option value="' + esc(x.id) + '"' + (selected === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');
}
function renderScheduleCalendar() {
  const f = state.filters;
  const monday = f.scheduleWeekStart ? calMonday(new Date(f.scheduleWeekStart + 'T12:00:00')) : calMonday(new Date());
  const days = Array.from({length: 7}, (_, i) => calAddDays(monday, i));
  const today = calDateKey(new Date());
  const clinicId = f.scheduleClinicId || '';
  const dentistId = f.scheduleDentistId || '';
  const clinics = (state.data.clinics || []).filter(x => x.active !== false);
  const dentists = (state.data.dentists || []).filter(x => x.active !== false && (!clinicId || x.clinicIds?.includes(clinicId)));
  const shifts = (state.data.schedules || []).filter(x => x.active !== false && (!clinicId || x.clinicId === clinicId) && (!dentistId || x.dentistId === dentistId));
  const appointments = (state.data.appointments || []).filter(x => x.status !== 'cancelled' && (!clinicId || x.clinicId === clinicId) && (!dentistId || x.dentistId === dentistId));
  const end = days[6];
  const rangeLabel = monday.getFullYear() + '年' + (monday.getMonth() + 1) + '月' + monday.getDate() + '日—' + (end.getMonth() + 1) + '月' + end.getDate() + '日';
  const height = (calEndHour - calStartHour) * 2 * calSlotHeight;
  const hourLabels = Array.from({length: calEndHour - calStartHour + 1}, (_, i) => '<span class="cal-time-label" style="top:' + (i * 2 * calSlotHeight) + 'px">' + String(calStartHour + i).padStart(2, '0') + ':00</span>').join('');
  const headers = days.map((date, i) => {
    const key = calDateKey(date);
    const count = appointments.filter(x => x.date === key).length;
    return '<div class="cal-day-head ' + (key === today ? 'is-today' : '') + '"><span>' + calWeekNames[i] + '</span><strong>' + (date.getMonth() + 1) + '/' + date.getDate() + '</strong><small>' + count + '项预约</small></div>';
  }).join('');
  const columns = days.map((date, i) => {
    const key = calDateKey(date);
    const dayShifts = shifts.filter(x => Number(x.weekday) === date.getDay());
    const dayAppointments = appointments.filter(x => x.date === key && calMinutes(x.time) >= calStartHour * 60 && calMinutes(x.time) < calEndHour * 60).sort((a, b) => a.time.localeCompare(b.time));
    const bands = dayShifts.map(x => {
      const start = Math.max(0, calPosition(x.startTime));
      const finish = Math.min(height, calPosition(x.endTime));
      if (finish <= start) return '';
      return '<div class="cal-shift" style="top:' + start + 'px;height:' + (finish - start) + 'px" title="' + esc(dname(x.dentistId) + ' · ' + cname(x.clinicId) + ' · ' + x.startTime + '–' + x.endTime) + '"></div>';
    }).join('');
    const cards = dayAppointments.map(x => {
      const same = dayAppointments.filter(y => y.time === x.time);
      const lane = same.findIndex(y => y.id === x.id);
      const treatment = (x.requestedTreatments || []).map(tname).join('、') || '预约咨询';
      const detail = [pname(x.patientId), x.time, cname(x.clinicId), dname(x.dentistId), treatment, statuses[x.status] || x.status].join(' · ');
      return '<button type="button" class="cal-appointment status-' + esc(x.status) + '" style="top:' + (calPosition(x.time) + 2) + 'px;left:calc(' + lane + ' * 100% / ' + same.length + ' + 2px);width:calc(100% / ' + same.length + ' - 4px)" data-cal-appointment="' + esc(x.id) + '" title="' + esc(detail) + '"><span class="cal-card-top"><b>' + esc(pname(x.patientId)) + '</b><em>' + esc(x.time) + '</em></span><span class="cal-card-bottom">' + esc(dname(x.dentistId) + ' · ' + treatment) + '</span></button>';
    }).join('');
    return '<div class="cal-day ' + (key === today ? 'is-today ' : '') + (i >= 5 ? 'is-weekend' : '') + '" style="height:' + height + 'px" aria-label="' + esc(key) + '">' + bands + cards + '</div>';
  }).join('');
  return '<section class="card schedule-calendar"><div class="cal-title-row"><div><div class="cal-eyebrow">WEEKLY CALENDAR</div><h2>周排班与预约日历</h2><p>浅色区域表示牙医可接诊时段；彩色卡片表示患者预约。每个时间格为 30 分钟。</p></div><div class="cal-nav"><button type="button" data-cal-nav="prev" aria-label="上一周">‹</button><button type="button" data-cal-nav="today">本周</button><button type="button" data-cal-nav="next" aria-label="下一周">›</button></div></div><div class="cal-filter-row"><label>诊所 <select class="field-control" id="cal-clinic">' + calOptions(clinics, clinicId, '全部诊所') + '</select></label><label>牙医 <select class="field-control" id="cal-dentist">' + calOptions(dentists, dentistId, '全部牙医') + '</select></label><strong class="cal-range">' + rangeLabel + '</strong></div><div class="cal-scroll"><div class="cal-grid-head"><div class="cal-corner">时间</div>' + headers + '</div><div class="cal-grid-body"><div class="cal-time-rail" style="height:' + height + 'px">' + hourLabels + '</div>' + columns + '</div></div><div class="cal-legend"><span><i class="cal-dot shift"></i>可接诊</span><span><i class="cal-dot pending"></i>待确认</span><span><i class="cal-dot confirmed"></i>已确认</span><span><i class="cal-dot checked-in"></i>已签到</span><span><i class="cal-dot completed"></i>已完成</span></div></section>';
}

document.addEventListener('click', event => {
  if (event.target.closest('[data-cal-jump]')) {
    document.querySelector('.schedule-calendar')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    return;
  }
  const navButton = event.target.closest('[data-cal-nav]');
  if (navButton) {
    const current = state.filters.scheduleWeekStart ? calMonday(new Date(state.filters.scheduleWeekStart + 'T12:00:00')) : calMonday(new Date());
    state.filters.scheduleWeekStart = navButton.dataset.calNav === 'today' ? calDateKey(calMonday(new Date())) : calDateKey(calAddDays(current, navButton.dataset.calNav === 'prev' ? -7 : 7));
    render();
    return;
  }
  const card = event.target.closest('[data-cal-appointment]');
  if (card) {
    const appointment = (state.data.appointments || []).find(x => x.id === card.dataset.calAppointment);
    if (!appointment) return;
    const details = [appointment.date + ' ' + appointment.time, cname(appointment.clinicId), dname(appointment.dentistId), (appointment.requestedTreatments || []).map(tname).join('、') || '预约咨询', statuses[appointment.status] || appointment.status];
    toast(pname(appointment.patientId) + ' · ' + details.join(' · '));
  }
});
document.addEventListener('change', event => {
  if (event.target.id === 'cal-clinic') {
    state.filters.scheduleClinicId = event.target.value;
    state.filters.scheduleDentistId = '';
    render();
  } else if (event.target.id === 'cal-dentist') {
    state.filters.scheduleDentistId = event.target.value;
    render();
  }
});
