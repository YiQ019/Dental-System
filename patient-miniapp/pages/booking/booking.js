const { request } = require('../../utils/api');
Page({
  data: { clinics: [], treatments: [], slots: [], selectedSlot: null, form: { name: '', phone: '', birthDate: '', email: '', address: '', emergencyName: '', emergencyPhone: '', allergies: '', note: '' } },
  async onLoad() { try { const [clinics,treatments]=await Promise.all([request('/clinics'),request('/treatments')]); const d=new Date();d.setDate(d.getDate()+1);this.setData({clinics,treatments,date:d.toISOString().slice(0,10),clinicId:clinics[0]?.id,treatmentId:treatments[0]?.id});await this.loadSlots(); } catch(e) { wx.showToast({title:e.message,icon:'none'}); } },
  input(e) { this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value}); },
  chooseClinic(e) { this.setData({clinicIndex:e.detail.value,clinicId:this.data.clinics[e.detail.value].id,selectedSlot:null});this.loadSlots(); },
  chooseTreatment(e) { this.setData({treatmentIndex:e.detail.value,treatmentId:this.data.treatments[e.detail.value].id,selectedSlot:null});this.loadSlots(); },
  chooseDate(e) { this.setData({date:e.detail.value,selectedSlot:null});this.loadSlots(); },
  async loadSlots() { try { const slots=await request(`/availability?clinicId=${this.data.clinicId}&date=${this.data.date}&treatmentId=${this.data.treatmentId}`);this.setData({slots}); } catch(e) { wx.showToast({title:e.message,icon:'none'}); } },
  selectSlot(e) { this.setData({selectedSlot:this.data.slots[e.currentTarget.dataset.index]}); },
  async submit() {
    const f=this.data.form,s=this.data.selectedSlot;
    if(!f.name||!f.phone||!f.birthDate||!f.address||!f.emergencyName||!f.emergencyPhone||!s) return wx.showToast({title:'请补全资料并选择时段',icon:'none'});
    try {
      const patients=await request('/patients'); let patient=patients.find(p=>p.phone===f.phone);
      const patientData={...f,allergies:f.allergies.split(/[,，]/).map(x=>x.trim()).filter(Boolean)};delete patientData.note;
      patient=patient?await request(`/patients/${patient.id}`,'PATCH',patientData):await request('/patients','POST',patientData);
      const created=await request('/appointments','POST',{patientId:patient.id,clinicId:this.data.clinicId,dentistId:s.dentistId,date:this.data.date,time:s.time,requestedTreatments:[this.data.treatmentId],note:f.note,source:'小程序'});
      getApp().globalData.patient=patient;wx.setStorageSync('patient',patient);wx.showModal({title:'预约成功',content:`预约编号 ${created.id}`,showCancel:false,success:()=>wx.switchTab({url:'/pages/appointments/appointments'})});
    } catch(e) { wx.showToast({title:e.message,icon:'none'}); }
  }
});
