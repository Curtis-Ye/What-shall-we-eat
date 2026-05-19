const dataService = require('../../services/data');

Page({
  data: {
    favorites: [],
    isEmpty: true
  },

  onShow() {
    this.loadFavorites();
  },

  loadFavorites() {
    const favorites = dataService.getFavorites();
    this.setData({
      favorites,
      isEmpty: favorites.length === 0
    });
  },

  onRemoveFavorite(e) {
    const { food } = e.detail;
    wx.showModal({
      title: '取消收藏',
      content: `确定取消收藏「${food.foodName}」吗？`,
      confirmColor: '#FF6B35',
      success: (res) => {
        if (res.confirm) {
          dataService.removeFromFavorites(food.id);
          wx.showToast({ title: '已取消收藏', icon: 'none' });
          this.loadFavorites();
        }
      }
    });
  },

  onClearAll() {
    if (this.data.isEmpty) return;
    wx.showModal({
      title: '清空收藏',
      content: '确定要清空所有收藏吗？',
      confirmColor: '#FF6B35',
      success: (res) => {
        if (res.confirm) {
          const favorites = dataService.getFavorites();
          favorites.forEach(f => dataService.removeFromFavorites(f.id));
          this.loadFavorites();
          wx.showToast({ title: '已清空', icon: 'none' });
        }
      }
    });
  }
});
