const DATA_VERSION = 2;

App({
  onLaunch() {
    this.initStorage();
  },

  initStorage() {
    try {
      const ver = wx.getStorageSync('dataVersion') || 0;
      if (ver < DATA_VERSION) {
        // 版本升级，清除旧数据避免残留
        wx.setStorageSync('foods', []);
        wx.setStorageSync('favorites', []);
        wx.setStorageSync('history', []);
        wx.setStorageSync('dataVersion', DATA_VERSION);
      }

      if (!wx.getStorageSync('foods')) {
        wx.setStorageSync('foods', []);
      }
      if (!wx.getStorageSync('favorites')) {
        wx.setStorageSync('favorites', []);
      }
      if (!wx.getStorageSync('history')) {
        wx.setStorageSync('history', []);
      }
      if (!wx.getStorageSync('schoolConfig')) {
        wx.setStorageSync('schoolConfig', {
          name: '华侨大学厦门校区',
          lng: 118.086863,
          lat: 24.605983,
          radius: 3000
        });
      }
    } catch (e) {
      console.error('Storage init failed:', e);
    }
  },

  globalData: {
    userInfo: null,
    selectedMealType: '',
    selectedBudget: '',
    currentResult: null
  }
});
