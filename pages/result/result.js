const app = getApp();
const dataService = require('../../services/data');
const storage = require('../../utils/storage');
const { budgetLabelMap, mealTypeMap } = require('../../utils/util');

Page({
  data: {
    food: null,
    matchType: '',
    reason: '',
    mealType: '',
    priceRange: '',
    mealLabel: '',
    budgetLabel: '',
    schoolName: '',
    favorited: false,
    loading: false
  },

  onLoad() {
    const result = app.globalData.currentResult;
    if (!result || !result.food) {
      wx.showToast({ title: '暂无结果，请返回重试', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
      return;
    }

    const favorited = dataService.isFavorited(result.food.id);

    const school = storage.getSchoolConfig();
    this.setData({
      food: result.food,
      matchType: result.matchType,
      reason: result.reason,
      mealType: result.mealType,
      priceRange: result.priceRange,
      mealLabel: mealTypeMap[result.mealType] || '',
      budgetLabel: budgetLabelMap[result.priceRange] || '',
      schoolName: school ? school.name : '',
      favorited
    });
  },

  /** 再来一个 */
  onReroll() {
    if (this.data.loading) return;
    this.setData({ loading: true });

    const { mealType, priceRange } = this.data;
    const result = dataService.getRecommendation(mealType, priceRange);

    if (!result.food) {
      wx.showToast({ title: '暂无更多推荐', icon: 'none' });
      this.setData({ loading: false });
      return;
    }

    const favorited = dataService.isFavorited(result.food.id);

    this.setData({
      food: result.food,
      matchType: result.matchType,
      reason: result.reason,
      favorited,
      loading: false
    });

    // 保存历史
    dataService.addToHistory({
      food: result.food,
      mealType,
      priceRange,
      matchType: result.matchType,
      reason: result.reason
    });
  },

  /** 收藏/取消收藏 */
  onFavorite(e) {
    const { food } = e.detail;
    if (this.data.favorited) {
      dataService.removeFromFavorites(food.id);
      wx.showToast({ title: '已取消收藏', icon: 'none' });
      this.setData({ favorited: false });
    } else {
      dataService.addToFavorites(food);
      wx.showToast({ title: '收藏成功 ❤️', icon: 'none' });
      this.setData({ favorited: true });
    }
  },

  /** 分享 */
  onShare(e) {
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline']
    });
  },

  onShareAppMessage() {
    const { food } = this.data;
    return {
      title: `今天吃「${food.foodName}」吧！${food.price}元，${food.restaurantName}`,
      path: '/pages/index/index',
      imageUrl: ''
    };
  }
});
