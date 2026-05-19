/**
 * 通用工具函数
 */

/** 生成唯一ID */
function generateId(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** 格式化时间 */
function formatTime(date) {
  const d = new Date(date);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 餐别中文映射 */
const mealTypeMap = {
  'breakfast': '早餐',
  'lunch': '午餐',
  'dinner': '晚餐'
};

/** 餐别图标映射 */
const mealIconMap = {
  'breakfast': '🌅',
  'lunch': '☀️',
  'dinner': '🌙'
};

/** 预算区间中文映射 */
const budgetLabelMap = {
  '0-10': '10元以下',
  '10-20': '10-20元',
  '20-30': '20-30元',
  '30+': '30元以上'
};

/** 距离格式化 */
function formatDistance(meters) {
  if (meters < 1000) {
    return `${meters}m`;
  }
  return `${(meters / 1000).toFixed(1)}km`;
}

/** 获取预算区间的中位数 */
function getBudgetMidpoint(range) {
  const map = {
    '0-10': 6,
    '10-20': 15,
    '20-30': 25,
    '30+': 35
  };
  return map[range] || 15;
}

module.exports = {
  generateId,
  formatTime,
  mealTypeMap,
  mealIconMap,
  budgetLabelMap,
  formatDistance,
  getBudgetMidpoint
};
