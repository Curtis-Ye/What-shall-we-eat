/**
 * 推荐引擎 — 核心算法
 *
 * 策略：
 * 1. 严格匹配：过滤出符合 mealType + priceRange 的候选项
 * 2. 加权随机：价格接近预算中位数 + 距离近 + 热度高 → 权重高
 * 3. 降级匹配：若无完全匹配 → 放宽价格条件 → 放宽餐别
 * 4. 返回结果 + 匹配类型标记（exact / relaxed_price / relaxed_all）
 */

const { getBudgetMidpoint } = require('../utils/util');

/**
 * 主推荐函数
 * @param {string} mealType - 餐别: breakfast/lunch/dinner
 * @param {string} priceRange - 预算区间: 0-10/10-20/20-30/30+
 * @param {Array} allFoods - 全部餐饮数据
 * @returns {{ food: object|null, matchType: string, reason: string }}
 */
function recommend(mealType, priceRange, allFoods) {
  // 1. 严格匹配
  let candidates = allFoods.filter(f =>
    f.mealType === mealType &&
    f.priceRange === priceRange &&
    f.isOpen
  );

  let matchType = 'exact';
  let extraHint = '';

  // 2. 降级匹配：放宽价格
  if (candidates.length === 0) {
    const adjacentRanges = getAdjacentRanges(priceRange);
    candidates = allFoods.filter(f =>
      f.mealType === mealType &&
      adjacentRanges.includes(f.priceRange) &&
      f.isOpen
    );
    if (candidates.length > 0) {
      matchType = 'relaxed_price';
      extraHint = '已为你放宽价格条件，看看附近价位的好选择';
    }
  }

  // 3. 降级匹配：放宽餐别和价格
  if (candidates.length === 0) {
    candidates = allFoods.filter(f =>
      f.isOpen
    );
    if (candidates.length > 0) {
      matchType = 'relaxed_all';
      extraHint = '当前条件暂无结果，已为你放宽全部条件，试试这个吧';
    }
  }

  // 4. 完全无结果
  if (candidates.length === 0) {
    return { food: null, matchType: 'none', reason: '暂无可推荐项，请检查数据' };
  }

  // 5. 加权随机选择
  const budgetMid = getBudgetMidpoint(priceRange);
  const scored = candidates.map(food => {
    let score = 0;

    // 价格接近度（价格越接近预算中位数分越高）
    const priceDiff = Math.abs(food.price - budgetMid);
    const priceScore = Math.max(0, 100 - priceDiff * 5);

    // 距离分（距离越近分越高）
    const distanceScore = Math.max(0, 100 - food.distance / 5);

    // 热度分（0-100）
    const popularityScore = food.popularity;

    // 加权总分
    score = priceScore * 0.35 + distanceScore * 0.35 + popularityScore * 0.30;

    return { food, score };
  });

  // 按分数降序排列，从前 N 个中随机选择（保证多样性）
  scored.sort((a, b) => b.score - a.score);
  const topN = Math.min(5, scored.length);
  const pick = scored[Math.floor(Math.random() * topN)];

  // 6. 构建推荐理由
  const reason = buildReason(pick.food, matchType, extraHint);

  return {
    food: pick.food,
    matchType,
    reason
  };
}

/** 获取相邻价位区间（用于降级匹配） */
function getAdjacentRanges(range) {
  const order = ['0-10', '10-20', '20-30', '30+'];
  const idx = order.indexOf(range);
  if (idx === -1) return order;
  const result = [];
  if (idx > 0) result.push(order[idx - 1]);
  if (idx < order.length - 1) result.push(order[idx + 1]);
  // 也包含自身，以防万一
  result.push(range);
  return result;
}

/** 构建推荐理由文案 */
function buildReason(food, matchType, extraHint) {
  const parts = [];

  if (matchType === 'exact') {
    parts.push('完全符合你的偏好');
  } else if (matchType === 'relaxed_price') {
    parts.push('价格接近你的预算');
  } else if (matchType === 'relaxed_all') {
    parts.push('综合推荐');
  }

  if (food.distance <= 100) {
    parts.push('距离很近');
  } else if (food.distance <= 300) {
    parts.push('步行可达');
  }

  if (food.popularity >= 90) {
    parts.push('人气超高');
  } else if (food.popularity >= 80) {
    parts.push('口碑不错');
  }

  if (food.reason) {
    parts.push(food.reason);
  }

  const reason = parts.join(' · ');
  return extraHint ? `${extraHint}\n${reason}` : reason;
}

module.exports = { recommend };
