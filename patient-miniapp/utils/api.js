const request = (path, method = 'GET', data = {}) => new Promise((resolve, reject) => {
  const base = getApp().globalData.apiBase;
  wx.request({ url: `${base}${path}`, method, data, header: { 'content-type': 'application/json' }, success: r => r.statusCode < 400 ? resolve(r.data) : reject(new Error(r.data?.error || '请求失败')), fail: reject });
});
module.exports = { request };
