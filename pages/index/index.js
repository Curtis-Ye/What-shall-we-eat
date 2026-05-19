const app = getApp();
const dataService = require('../../services/data');
const storage = require('../../utils/storage');

Page({
  data: {
    mealType: '',
    priceRange: '',
    canSubmit: false,
    schoolName: '',
    totalFoods: 0
  },

  onLoad() {
    const { selectedMealType, selectedBudget } = app.globalData;
    if (selectedMealType || selectedBudget) {
      this.setData({
        mealType: selectedMealType || '',
        priceRange: selectedBudget || ''
      });
    }
  },

  onShow() {
    const school = storage.getSchoolConfig();
    const foods = dataService.getAllFoods();
    // 统计当前学校的数据（与推荐引擎一致）
    const schoolFoods = school ? foods.filter(f => f.schoolName === school.name) : foods;
    this.setData({
      schoolName: school ? school.name : '未设置学校',
      totalFoods: schoolFoods.length
    });
  },

  onMealChange(e) {
    const mealType = e.detail.value;
    this.setData({ mealType });
    this.checkCanSubmit();
  },

  onBudgetChange(e) {
    const priceRange = e.detail.value;
    this.setData({ priceRange });
    this.checkCanSubmit();
  },

  checkCanSubmit() {
    this.setData({
      canSubmit: !!(this.data.mealType && this.data.priceRange)
    });
  },

  onRecommend() {
    if (!this.data.canSubmit) return;

    const { mealType, priceRange } = this.data;

    // 保存选择到全局
    app.globalData.selectedMealType = mealType;
    app.globalData.selectedBudget = priceRange;

    // 执行推荐
    const result = dataService.getRecommendation(mealType, priceRange);

    // 保存推荐结果到全局（供结果页使用）
    app.globalData.currentResult = {
      ...result,
      mealType,
      priceRange,
      timestamp: Date.now()
    };

    // 保存到历史记录
    if (result.food) {
      dataService.addToHistory({
        food: result.food,
        mealType,
        priceRange,
        matchType: result.matchType,
        reason: result.reason
      });
    }

    // 跳转到结果页
    wx.navigateTo({
      url: '/pages/result/result'
    });
  },

  onShareAppMessage() {
    return {
      title: '今天吃什么？让「吃什么」帮你决定！',
      path: '/pages/index/index'
    };
  }
});
