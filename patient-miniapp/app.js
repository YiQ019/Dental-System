App({
  globalData: { apiBase: 'https://andrews-dental-chain.online/api', patient: null, token: null },
  onLaunch() { this.globalData.token = wx.getStorageSync('adcPatientToken') || null; this.globalData.patient = wx.getStorageSync('adcPatient') || null; },
  setSession(data) { this.globalData.token=data.token; this.globalData.patient=data.patient; wx.setStorageSync('adcPatientToken',data.token); wx.setStorageSync('adcPatient',data.patient); },
  clearSession() { this.globalData.token=null; this.globalData.patient=null; wx.removeStorageSync('adcPatientToken'); wx.removeStorageSync('adcPatient'); }
});
