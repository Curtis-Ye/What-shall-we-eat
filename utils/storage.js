/**
 * 本地存储工具 — 封装 wx.getStorageSync/setStorageSync
 * 后续迁移至云开发时，只需替换此文件的实现即可
 */

const KEYS = {
  FOODS: 'foods',
  FAVORITES: 'favorites',
  HISTORY: 'history',
  SCHOOL: 'schoolConfig'
};

/** 获取所有餐饮数据 */
function getFoods() {
  try {
    return wx.getStorageSync(KEYS.FOODS) || [];
  } catch (e) {
    console.error('getFoods error:', e);
    return [];
  }
}

/** 保存餐饮数据（全量覆盖） */
function setFoods(foods) {
  try {
    wx.setStorageSync(KEYS.FOODS, foods);
    return true;
  } catch (e) {
    console.error('setFoods error:', e);
    return false;
  }
}

/** 添加一条餐饮数据 */
function addFood(food) {
  const foods = getFoods();
  foods.push(food);
  return setFoods(foods);
}

/** 更新一条餐饮数据 */
function updateFood(id, updates) {
  const foods = getFoods();
  const idx = foods.findIndex(f => f.id === id);
  if (idx === -1) return false;
  foods[idx] = { ...foods[idx], ...updates };
  return setFoods(foods);
}

/** 删除一条餐饮数据 */
function deleteFood(id) {
  const foods = getFoods();
  const filtered = foods.filter(f => f.id !== id);
  return setFoods(filtered);
}

/** 获取收藏列表 */
function getFavorites() {
  try {
    return wx.getStorageSync(KEYS.FAVORITES) || [];
  } catch (e) {
    return [];
  }
}

/** 添加收藏 */
function addFavorite(food) {
  const favs = getFavorites();
  if (favs.find(f => f.id === food.id)) return true;
  favs.unshift({ ...food, favoritedAt: Date.now() });
  try {
    wx.setStorageSync(KEYS.FAVORITES, favs);
    return true;
  } catch (e) {
    return false;
  }
}

/** 取消收藏 */
function removeFavorite(id) {
  const favs = getFavorites().filter(f => f.id !== id);
  try {
    wx.setStorageSync(KEYS.FAVORITES, favs);
    return true;
  } catch (e) {
    return false;
  }
}

/** 判断是否已收藏 */
function isFavorited(id) {
  return getFavorites().some(f => f.id === id);
}

/** 获取历史记录 */
function getHistory() {
  try {
    return wx.getStorageSync(KEYS.HISTORY) || [];
  } catch (e) {
    return [];
  }
}

/** 添加历史记录 */
function addHistory(record) {
  const list = getHistory();
  list.unshift({
    ...record,
    searchedAt: Date.now()
  });
  // 最多保留 100 条
  const trimmed = list.slice(0, 100);
  try {
    wx.setStorageSync(KEYS.HISTORY, trimmed);
    return true;
  } catch (e) {
    return false;
  }
}

/** 清空历史记录 */
function clearHistory() {
  try {
    wx.setStorageSync(KEYS.HISTORY, []);
    return true;
  } catch (e) {
    return false;
  }
}

/** 获取学校配置 */
function getSchoolConfig() {
  try {
    return wx.getStorageSync(KEYS.SCHOOL) || null;
  } catch (e) {
    return null;
  }
}

/** 保存学校配置 */
function setSchoolConfig(config) {
  try {
    wx.setStorageSync(KEYS.SCHOOL, config);
    return true;
  } catch (e) {
    return false;
  }
}

/** 检查是否已配置学校 */
function hasSchoolConfig() {
  const cfg = getSchoolConfig();
  return !!(cfg && cfg.lng && cfg.lat);
}

module.exports = {
  getFoods,
  setFoods,
  addFood,
  updateFood,
  deleteFood,
  getFavorites,
  addFavorite,
  removeFavorite,
  isFavorited,
  getHistory,
  addHistory,
  clearHistory,
  getSchoolConfig,
  setSchoolConfig,
  hasSchoolConfig
};
