function buildReportCharts(q, from, to, visits, invoices, appointments, clinicId, cancellation) {
  const withinScope = x => !clinicId || x.clinicId === clinicId;
  const selectedVisits = (visits || []).filter(x => withinScope(x) && x.visitDate.slice(0, 4) + '-Q' + (Math.floor((Number(x.visitDate.slice(5, 7)) - 1) / 3) + 1) === q);
  const invoiceByVisit = new Map(invoices.map(x => [x.visitId, x]));
  const monthly = Array.from({length: 3}, (_, i) => {
    const month = q.slice(0, 4) + '-' + String((Number(q.slice(-1)) - 1) * 3 + i + 1).padStart(2, '0');
    const inMonth = selectedVisits.filter(x => x.visitDate.startsWith(month));
    return {month, visits: inMonth.length, revenue: inMonth.reduce((sum, x) => sum + (invoiceByVisit.get(x.id)?.total || 0), 0)};
  });
  const filtered = (appointments || []).filter(x => withinScope(x) && x.date >= from && x.date <= to && x.confirmedAt && !String(x.cancelReason || '').startsWith('改期至 '));
  const appointmentStatus = {
    attended: appointments ? filtered.filter(x => x.attended).length : null,
    patientCancelled: cancellation.patientCancelled,
    clinicCancelled: cancellation.clinicCancelled,
    noShow: cancellation.noShow,
    upcoming: appointments ? filtered.filter(x => ['confirmed', 'checked-in'].includes(x.status) && !x.attended).length : null
  };
  return {monthly, appointmentStatus, visitsAvailable: !!visits, appointmentsAvailable: !!appointments, totalConfirmed: cancellation.denominator};
}

function renderReportCharts(perf, charts) {
  const rows = perf.rows || [];
  const months = charts.monthly || [];
  const maxRevenue = Math.max(1, ...months.map(x => x.revenue));
  const monthBars = charts.visitsAvailable ? months.map(x => '<div class="report-month"><div class="report-bar-stage"><div class="report-bar" style="height:' + Math.max(x.revenue ? 9 : 0, x.revenue / maxRevenue * 100) + '%" title="' + esc(x.month + ' 收入 ' + money(x.revenue)) + '"></div></div><strong>' + esc(money(x.revenue)) + '</strong><span>' + esc(x.month.slice(5)) + '月</span><small>' + x.visits + ' 次就诊</small></div>').join('') : '<div class="report-empty">当前角色暂无就诊明细权限，无法按月拆分收入</div>';
  const maxDentist = Math.max(1, ...rows.map(x => Math.max(x.revenue, x.supplyCost + x.operatingExpense)));
  const doctorBars = rows.length ? rows.map(x => '<div class="report-doctor"><div class="report-doctor-label"><strong>' + esc(x.dentistName) + '</strong><span>' + esc(money(x.netProfit)) + ' 净利润</span></div><div class="report-paired"><div class="report-track"><i class="report-revenue" style="width:' + (Math.max(0, x.revenue) / maxDentist * 100) + '%"></i></div><div class="report-track"><i class="report-cost" style="width:' + ((x.supplyCost + x.operatingExpense) / maxDentist * 100) + '%"></i></div></div></div>').join('') : '<div class="report-empty">所选季度暂无牙医经营数据</div>';
  const status = charts.appointmentStatus || {};
  const parts = [
    ['已到诊', status.attended || 0, '#218c80'],
    ['其他已确认预约', Math.max(0, charts.totalConfirmed - (status.attended || 0) - status.patientCancelled - status.clinicCancelled - status.noShow), '#68bdad'],
    ['患者取消', status.patientCancelled || 0, '#e3a44c'],
    ['诊所取消', status.clinicCancelled || 0, '#d98575'],
    ['未到诊', status.noShow || 0, '#8699a8']
  ];
  const total = charts.totalConfirmed;
  let at = 0;
  const stops = parts.filter(x => x[1]).map(x => {const start = at; at += x[1] / total * 100; return x[2] + ' ' + start + '% ' + at + '%'});
  const donut = total ? '<div class="report-donut" style="background:conic-gradient(' + stops.join(',') + ')"><div><strong>' + total + '</strong><span>已确认预约</span></div></div>' : '<div class="report-donut empty-donut"><div><strong>0</strong><span>暂无预约</span></div></div>';
  const legend = parts.map(x => '<span><i style="background:' + x[2] + '"></i>' + x[0] + ' <b>' + x[1] + '</b></span>').join('');
  return '<div class="report-chart-grid"><section class="card report-chart-card"><div class="card-head"><div><h2>季度收入趋势</h2><p>按就诊日期归月，收入取当前结算单金额</p></div></div><div class="report-chart-body"><div class="report-months">' + monthBars + '</div></div></section><section class="card report-chart-card"><div class="card-head"><div><h2>牙医收入与费用对比</h2><p>青色为收入，橙色为用品成本和运营费用之和</p></div></div><div class="report-chart-body">' + doctorBars + '<div class="report-key"><span><i class="revenue"></i>收入</span><span><i class="cost"></i>费用</span></div></div></section><section class="card report-chart-card report-wide"><div class="card-head"><div><h2>预约结果构成</h2><p>按照上方统计起止日期与已确认预约口径</p></div></div><div class="report-chart-body report-outcome">' + donut + '<div class="report-status-legend">' + legend + '</div></div></section></div>';
}
