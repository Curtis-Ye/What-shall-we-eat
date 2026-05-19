/**
 * 数据服务层 — 封装数据获取和操作逻辑
 * 当前使用本地存储，后续可切换为云开发数据库
 */

const storage = require('../utils/storage');
const { recommend } = require('./recommend');
const { generateId } = require('../utils/util');
const { runSync } = require('./sync');

/**
 * 获取当前学校的餐饮数据（用于推荐）
 */
function getSchoolFoods() {
  const school = storage.getSchoolConfig();
  if (!school || !school.name) return storage.getFoods();
  return storage.getFoods().filter(f => f.schoolName === school.name);
}

/**
 * 获取推荐结果（仅限当前学校）
 */
function getRecommendation(mealType, priceRange) {
  const foods = getSchoolFoods();
  return recommend(mealType, priceRange, foods);
}

/**
 * 获取全部餐饮数据（管理页用，跨学校）
 */
function getAllFoods() {
  return storage.getFoods();
}

/**
 * 添加餐饮数据（手动录入，受保护不被同步覆盖）
 */
function addFood(food) {
  const newFood = {
    ...food,
    id: generateId('f_'),
    sourceType: 'manual',
    createdAt: new Date().toISOString()
  };
  return storage.addFood(newFood);
}

/**
 * 更新餐饮数据
 */
function updateFood(id, updates) {
  return storage.updateFood(id, updates);
}

/**
 * 删除餐饮数据
 */
function deleteFood(id) {
  return storage.deleteFood(id);
}

/**
 * 执行高德同步（从周边POI → 规则增强 → 入库）
 * @returns {Promise<{ added, total, message }>}
 */
async function syncFromAmap() {
  try {
    const result = await runSync();
    return { ...result, success: true };
  } catch (e) {
    console.error('同步失败:', e);
    return { success: false, message: e.message || '同步失败，请检查网络' };
  }
}

/**
 * 获取数据统计
 */
function getStats() {
  const foods = storage.getFoods();
  const manual = foods.filter(f => f.sourceType === 'manual').length;
  const synced = foods.filter(f => f.sourceType === 'amap').length;
  return { total: foods.length, manual, synced };
}

/**
 * 清空同步数据（保留手动数据）
 */
function clearSyncedData() {
  const foods = storage.getFoods();
  const manualOnly = foods.filter(f => f.sourceType === 'manual');
  storage.setFoods(manualOnly);
  return manualOnly.length;
}

// ========== 收藏 / 历史 ==========

function addToFavorites(food) {
  return storage.addFavorite(food);
}

function removeFromFavorites(id) {
  return storage.removeFavorite(id);
}

function getFavorites() {
  return storage.getFavorites();
}

function isFavorited(id) {
  return storage.isFavorited(id);
}

function addToHistory(record) {
  return storage.addHistory(record);
}

function getHistory() {
  return storage.getHistory();
}

function clearHistory() {
  return storage.clearHistory();
}

module.exports = {
  getRecommendation,
  getAllFoods,
  addFood,
  updateFood,
  deleteFood,
  syncFromAmap,
  getStats,
  clearSyncedData,
  addToFavorites,
  removeFromFavorites,
  getFavorites,
  isFavorited,
  addToHistory,
  getHistory,
  clearHistory
};
