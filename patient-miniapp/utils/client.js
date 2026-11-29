function request(path,method='GET',data={}){return new Promise((resolve,reject)=>{const app=getApp();wx.request({url:app.globalData.apiBase+path,method,data,header:{'content-type':'application/json',...(app.globalData.token?{Authorization:'Bearer '+app.globalData.token}:{})},success:r=>{if(r.statusCode===401&&path!=='/patient/login'){app.clearSession();wx.navigateTo({url:'/pages/login/login'});}r.statusCode<400?resolve(r.data):reject(new Error(r.data&&r.data.error||'请求失败'));},fail:()=>reject(new Error('连接失败：请启动服务端并检查 API 地址'))});});}
function requireLogin(){if(!getApp().globalData.token){wx.navigateTo({url:'/pages/login/login'});return false;}return true;}
function error(e){wx.showToast({title:e.message||'操作失败',icon:'none',duration:2500});}
module.exports={request,requireLogin,error};
