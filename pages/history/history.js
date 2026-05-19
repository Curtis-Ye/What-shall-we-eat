const dataService = require('../../services/data');
const { mealTypeMap, budgetLabelMap, formatTime, formatDistance, mealIconMap } = require('../../utils/util');

Page({
  data: {
    history: [],
    isEmpty: true
  },

  onShow() {
    this.loadHistory();
  },

  loadHistory() {
    const history = dataService.getHistory();
    const enriched = history.map(item => ({
      ...item,
      mealLabel: mealTypeMap[item.mealType] || '',
      budgetLabel: budgetLabelMap[item.priceRange] || '',
      mealIcon: mealIconMap[item.mealType] || '',
      timeText: formatTime(item.searchedAt),
      distanceText: item.food ? formatDistance(item.food.distance) : ''
    }));

    this.setData({
      history: enriched,
      isEmpty: enriched.length === 0
    });
  },

  onClearAll() {
    if (this.data.isEmpty) return;
    wx.showModal({
      title: '清空历史',
      content: '确定要清空所有历史记录吗？',
      confirmColor: '#FF6B35',
      success: (res) => {
        if (res.confirm) {
          dataService.clearHistory();
          this.loadHistory();
          wx.showToast({ title: '已清空', icon: 'none' });
        }
      }
    });
  },

  onTapItem(e) {
    const { item } = e.currentTarget.dataset;
    // 可以扩展为跳详情
    wx.showActionSheet({
      itemList: ['再来一次相同推荐', '收藏这个'],
      success: (res) => {
        if (res.tapIndex === 0) {
          const app = getApp();
          app.globalData.selectedMealType = item.mealType;
          app.globalData.selectedBudget = item.priceRange;
          app.globalData.currentResult = {
            ...dataService.getRecommendation(item.mealType, item.priceRange),
            mealType: item.mealType,
            priceRange: item.priceRange,
            timestamp: Date.now()
          };
          wx.navigateTo({ url: '/pages/result/result' });
        } else if (res.tapIndex === 1 && item.food) {
          dataService.addToFavorites(item.food);
          wx.showToast({ title: '已收藏', icon: 'none' });
        }
      }
    });
  }
});
