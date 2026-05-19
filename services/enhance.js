/**
 * 规则引擎 — 将高德 POI 原始数据补全为完整餐饮记录
 *
 * 策略优先级:
 *   1. 高德返回的 cost/type 字段
 *   2. 店名关键词匹配
 *   3. 餐饮类型分类规则
 *   4. 默认兜底值
 */

// ======================== 词库定义 ========================

/** 餐别关键词 → 可服务的餐别列表（一个店可以服务多个餐别） */
const MEAL_KEYWORDS = {
  breakfast: [
    '早餐', '早龙', '粥', '豆浆', '油条', '包子', '馒头', '面线糊', '花生汤',
    '早茶', '肠粉', '煎饼', '粢饭', '豆花', '蛋饼', '三明治', '面包', '烘焙',
    '糕点', '馒头', '烧饼', '馄饨', '扁食', '小笼', '蒸饺'
  ],
  lunch: [
    '快餐', '套餐', '便当', '食堂', '餐厅', '排档', '大排档', '小吃',
    '牛肉面', '拉面', '盖浇', '盖码', '木桶', '拌面', '炒饭', '卤肉',
    '卤味', '麻辣烫', '冒菜', '米线', '米粉', '酸辣粉', '抄手',
    '水饺', '饺子', '煲仔', '铁板', '石锅', '干锅', '烤鱼', '酸菜鱼'
  ],
  dinner: [
    '火锅', '烧烤', '烤肉', '串串', '大排档', '排档', '海鲜', '料理',
    '私房菜', '湘菜', '川菜', '粤菜', '闽菜', '日料', '韩式', '泰国',
    '牛排', '西餐', '披萨', '汉堡', '炸鸡', '烤鱼', '酸菜鱼', '龙虾',
    '酒吧', '小酒馆', '轻食', '沙拉', '螺蛳粉', '冬粉鸭'
  ]
};

/** 店名/类型 → 推断人均价格 (保守估算) */
const PRICE_INFERENCE = [
  // 高消费
  { keywords: ['火锅', '海底捞', '烤肉', '日料', '料理', '私房', '海鲜', '牛排', '自助', '酸菜鱼', '烤鱼'], price: 50, range: '30+' },
  // 中等消费
  { keywords: ['湘菜', '川菜', '粤菜', '闽菜', '排档', '大排档', '西餐', '披萨', '烧烤', '串串', '韩国'], price: 25, range: '20-30' },
  // 平价
  { keywords: ['麻辣烫', '冒菜', '麻辣香锅', '米线', '煲仔', '铁板', '石锅', '螺蛳粉', '沙茶面', '冬粉鸭', '卤面'], price: 18, range: '10-20' },
  { keywords: ['快餐', '小吃', '拉面', '牛肉面', '盖浇', '盖码', '拌面', '水饺', '饺子', '卤味', '炒饭', '食堂', '套餐'], price: 14, range: '10-20' },
  // 超低价
  { keywords: ['豆浆', '包子', '油条', '馒头', '粥', '面线糊', '花生汤', '煎饼', '沙县', '扁食'], price: 8, range: '0-10' }
];

/** 店名 → 推断招牌餐品 */
const SIGNATURE_DISH = [
  { keywords: ['沙茶面'], food: '招牌沙茶面 + 加料', reason: '厦门沙茶面的代表，汤头浓郁花生酱香' },
  { keywords: ['牛肉面', '拉面', '兰州'], food: '牛肉拉面', reason: '手工拉面筋道弹牙，汤清味浓' },
  { keywords: ['麻辣烫'], food: '自选麻辣烫（人均）', reason: '食材自选随心搭配，汤底鲜香麻辣' },
  { keywords: ['麻辣香锅'], food: '自选麻辣香锅（人均）', reason: '自选食材爆炒出锅，麻辣入味超下饭' },
  { keywords: ['螺蛳粉'], food: '招牌螺蛳粉 + 炸蛋', reason: '酸笋够味辣油醇厚，加炸蛋吸满汤汁' },
  { keywords: ['沙县'], food: '飘香拌面 + 扁食汤', reason: '国民小吃经典搭配，实惠又管饱' },
  { keywords: ['火锅', '海底捞'], food: '番茄锅底 + 招牌涮品', reason: '聚餐首选，锅底浓郁涮什么都香' },
  { keywords: ['烧烤'], food: '烤串组合（荤素搭配）', reason: '现烤现吃烟火气足，夜宵首选' },
  { keywords: ['烤肉'], food: '烤肉套餐', reason: '现烤现吃，五花肉滋滋冒油' },
  { keywords: ['酸菜鱼'], food: '老坛酸菜鱼', reason: '酸菜比鱼好吃，酸辣开胃下饭' },
  { keywords: ['烤鱼'], food: '香辣烤鱼', reason: '外焦里嫩香辣入味，配菜丰富' },
  { keywords: ['面线糊'], food: '面线糊 + 油条', reason: '闽南早餐经典，面线细腻配酥脆油条' },
  { keywords: ['花生汤'], food: '花生汤 + 糯米鸡', reason: '厦门古早味，花生绵密汤清甜' },
  { keywords: ['卤面'], food: '漳州卤面 + 五香卷', reason: '浓稠卤汤配酥脆五香卷，地道闽南味' },
  { keywords: ['冬粉鸭'], food: '冬粉鸭 + 五香条', reason: '鸭汤清甜冬粉滑溜，厦门名小吃' },
  { keywords: ['卤味', '卤肉'], food: '卤味拼盘饭', reason: '卤汁浓郁入味，下饭神器' },
  { keywords: ['煲仔'], food: '腊味煲仔饭', reason: '现煲锅巴焦脆，揭盖腊味香扑鼻' },
  { keywords: ['米线'], food: '过桥米线', reason: '滚烫鸡汤现场烫熟，仪式感拉满' },
  { keywords: ['水饺', '饺子'], food: '手工水饺', reason: '皮薄馅大手作现包，家的味道' },
  { keywords: ['炸鸡'], food: '炸鸡套餐', reason: '外酥里嫩汁水充沛，解馋首选' },
  { keywords: ['汉堡'], food: '经典牛肉堡套餐', reason: '厚切牛肉饼汁水饱满，西式快餐之选' },
  { keywords: ['披萨'], food: '招牌披萨', reason: '现烤饼底芝士拉丝，适合分享' },
  { keywords: ['轻食', '沙拉'], food: '鸡胸肉沙拉碗', reason: '新鲜蔬菜配现煎鸡胸，健康无负担' },
  { keywords: ['日料', '日式', '寿司'], food: '日式定食套餐', reason: '精致摆盘，一人食的仪式感' },
  { keywords: ['韩式', '韩国', '韩料'], food: '石锅拌饭', reason: '石锅滋滋作响，拌着辣酱吃锅巴' },
  { keywords: ['湘菜'], food: '辣椒炒肉 + 米饭', reason: '湘味十足锅气满满，下饭一绝' },
  { keywords: ['川菜'], food: '水煮肉片 + 米饭', reason: '麻辣鲜香川味正宗，重口味福音' },
  { keywords: ['海鲜', '大排档'], food: '酱油水杂鱼 + 炒米粉', reason: '厦门酱油水做法最地道，海味新鲜' },
  { keywords: ['食堂'], food: '大众套餐', reason: '食堂出品干净实惠，日常首选' },
  { keywords: ['包子', '馒头'], food: '肉包 + 豆浆', reason: '现蒸大肉包配豆浆，赶早课标配' },
  { keywords: ['粥'], food: '皮蛋瘦肉粥 + 油条', reason: '熬得绵密暖胃，早餐经典搭配' },
  { keywords: ['肠粉'], food: '鸡蛋肠粉', reason: '现拉肠粉滑嫩，广式早餐经典' },
  { keywords: ['铁锅炖', '东北'], food: '排骨炖豆角 + 贴饼子', reason: '东北铁锅炖分量豪迈，适合宿舍聚餐' },
  { keywords: ['客家'], food: '客家酿豆腐 + 盐焗鸡', reason: '客家菜咸香入味，地道闽西风味' },
  { keywords: ['大牌档', '排档'], food: '酱油水杂鱼 + 炒米粉', reason: '厦门大排档的灵魂，酱油水鲜甜地道' },
  { keywords: ['鸡公煲', '鸡煲'], food: '招牌鸡公煲', reason: '浓油赤酱的鸡公煲，配米饭连吃三碗' },
  { keywords: ['意面', '意大利面', '焗饭'], food: '番茄肉酱意面', reason: '意面酱汁浓郁，偶尔换换西式口味' },
  { keywords: ['咖啡'], food: '拿铁 + 可颂', reason: '咖啡配可颂，提神醒脑的小确幸', mealOnly: ['breakfast'] },
];

/** 高德 type 二级分类 → 标签 */
const TYPE_TAG_MAP = {
  '中餐厅': ['中餐'],
  '火锅': ['火锅', '聚餐'],
  '烧烤': ['烧烤', '夜宵'],
  '小吃快餐': ['快餐', '实惠'],
  '面包甜点': ['甜点', '下午茶'],
  '日韩菜': ['日韩料理', '精致'],
  '东南亚菜': ['东南亚', '异域风味'],
  '西餐': ['西餐', '约会'],
  '海鲜': ['海鲜', '厦门味'],
  '茶餐厅': ['港式', '茶餐厅'],
  '福建菜': ['闽菜', '福州味'],
  '川菜': ['川味', '麻辣'],
  '湘菜': ['湘味', '下饭'],
  '粤菜': ['粤菜', '清淡'],
  '面馆': ['面食', '管饱'],
  '米粉米线': ['米粉', '汤鲜'],
  '麻辣烫': ['麻辣', '自选'],
  '饺子': ['手工', '实惠'],
  '卤味鸭脖': ['卤味', '解馋'],
  '韩国料理': ['韩式', '仪式感'],
  '日本料理': ['日料', '精致'],
  '咖啡厅': ['咖啡', '有座位'],
  '冷饮店': ['饮品', '解暑'],
  '自助餐': ['自助', '管饱']
};

// ======================== 补全逻辑 ========================

/**
 * 对一条高德POI原始数据执行规则补全
 * @param {object} poi 高德 POI 解析后的中间格式
 * @param {string} schoolName 学校名称
 * @returns {object} 完整的 food 数据
 */
function enhancePOI(poi, schoolName = '华侨大学厦门校区') {
  const name = poi.restaurantName || '';
  const amapType = poi.amapType || '';

  // 0. 过滤非餐饮类
  if (isNonFood(name)) return [];

  // 1. 推断餐别
  let mealTypes = inferMealTypes(name, amapType);

  // 过滤：纯饮品/咖啡/甜点店不作为正餐推荐
  if (isDrinkOnly(name, amapType)) {
    mealTypes = mealTypes.filter(t => t === 'breakfast');
    if (mealTypes.length === 0) return []; // 全部被过滤则不生成记录
  }

  // 2. 推断价格区间
  const { price, range } = inferPrice(name, amapType, poi.avgCost);

  // 3. 推断招牌餐品 + 推荐理由
  const { foodName, reason } = inferSignature(name, amapType);

  // 4. 提取标签
  const tags = inferTags(name, amapType);

  // 5. 格式化位置描述
  const locationDesc = formatLocation(poi.distance);

  // 为每个可服务的餐别生成一条记录
  const results = [];
  for (const mealType of mealTypes) {
    results.push({
      schoolName,
      restaurantName: name,
      foodName,
      mealType,
      price,
      priceRange: range,
      distance: poi.distance,
      tags,
      locationDesc,
      reason,
      popularity: poi.popularity,
      isOpen: true,
      sourceType: 'amap',
      amapId: poi.amapId,
      amapType: poi.amapType,
      photos: poi.photos || [],
      tel: poi.tel || '',
      address: poi.address || '',
      avgCost: poi.avgCost,
      rating: poi.rating,
      createdAt: new Date().toISOString()
    });
  }

  return results;
}

/** 按关键词匹配推断可服务的餐别 */
function inferMealTypes(name, amapType) {
  const text = (name + amapType).toLowerCase();
  const types = [];

  if (MEAL_KEYWORDS.breakfast.some(k => text.includes(k))) types.push('breakfast');
  if (MEAL_KEYWORDS.lunch.some(k => text.includes(k))) types.push('lunch');
  if (MEAL_KEYWORDS.dinner.some(k => text.includes(k))) types.push('dinner');

  // 兜底：大部分餐饮都支持午餐和晚餐
  if (types.length === 0) {
    return ['lunch', 'dinner'];
  }

  return [...new Set(types)];
}

/** 推断价格 */
function inferPrice(name, amapType, avgCost) {
  const text = (name + amapType).toLowerCase();

  // 高德返回了 cost 则直接使用
  if (avgCost && avgCost > 0) {
    const intCost = Math.round(avgCost);
    let range;
    if (intCost <= 10) range = '0-10';
    else if (intCost <= 20) range = '10-20';
    else if (intCost <= 30) range = '20-30';
    else range = '30+';
    return { price: intCost, range };
  }

  // 关键词匹配
  for (const rule of PRICE_INFERENCE) {
    if (rule.keywords.some(k => text.includes(k))) {
      return { price: rule.price, range: rule.range };
    }
  }

  // 兜底
  return { price: 18, range: '10-20' };
}

/** 推断招牌餐品 */
function inferSignature(name, amapType) {
  const text = (name + amapType).toLowerCase();

  for (const rule of SIGNATURE_DISH) {
    if (rule.keywords.some(k => text.includes(k))) {
      return { foodName: rule.food, reason: rule.reason };
    }
  }

  // 兜底
  return {
    foodName: name,
    reason: '周边人气不错，有空来试试'
  };
}

/** 推断标签 */
function inferTags(name, amapType) {
  const tags = [];

  // 从高德 type 提取标签
  const typeParts = (amapType || '').split(';');
  for (const part of typeParts) {
    for (const [key, tagList] of Object.entries(TYPE_TAG_MAP)) {
      if (part.includes(key)) {
        tags.push(...tagList);
        break;
      }
    }
  }

  // 从店名补充
  const nameLower = name.toLowerCase();
  if (/食堂|餐厅/.test(nameLower) && !tags.includes('实惠')) tags.push('实惠');
  if (/老店|老字号/.test(nameLower)) tags.push('老店');
  if (/新店/.test(nameLower)) tags.push('新店');

  // 去重并限制数量
  return [...new Set(tags)].slice(0, 5);
}

/** 格式化距离为可读位置描述 */
function formatLocation(distance) {
  if (distance <= 100) return '校内，步行约1分钟';
  if (distance <= 200) return '学校附近，步行约2-3分钟';
  if (distance <= 500) return '学校周边，步行约5-7分钟';
  if (distance <= 1000) return '步行约10-15分钟';
  if (distance <= 2000) return '稍远一些，建议骑车约5-10分钟';
  if (distance <= 3000) return '稍远，建议骑车约10-15分钟';
  return '距学校较远';
}

/**
 * 判断是否为纯饮品/甜点店（不适合作为正餐推荐）
 * 高德 type 包含以下分类且无正餐关键词 → 过滤
 */
function isDrinkOnly(name, amapType) {
  const drinkTypes = ['咖啡厅', '冷饮店', '奶茶店', '茶餐厅', '甜品店', '面包甜点', '冰淇淋店', '酸奶'];
  const hasDrinkType = drinkTypes.some(t => amapType.includes(t));
  if (!hasDrinkType) return false;

  // 如果店名包含正餐关键词，保留（如"咖啡厅+简餐"的店）
  const mealKeywords = ['饭', '面', '粉', '锅', '煲', '烤', '卤', '排档', '食堂', '餐厅', '套餐', '快餐'];
  const hasMealKeyword = mealKeywords.some(k => name.includes(k));
  return !hasMealKeyword;
}

/** 非餐饮类关键词（网吧、KTV、台球等会被高德归入部分餐饮分类的例外） */
const NON_FOOD_KEYWORDS = ['网咖', '网吧', '网苑', '台球', 'KTV', '棋牌', '沐足', '足浴', '按摩', '酒店'];

function isNonFood(name) {
  return NON_FOOD_KEYWORDS.some(k => name.includes(k));
}

/**
 * 批量增强：将一批 POI 全部补全为完整数据
 * @param {Array} pois 高德 POI 列表
 * @param {string} schoolName
 * @returns {Array} 扁平化的完整 food 列表
 */
function batchEnhance(pois, schoolName) {
  const results = [];
  for (const poi of pois) {
    try {
      const enhanced = enhancePOI(poi, schoolName);
      results.push(...enhanced);
    } catch (e) {
      console.error('增强失败:', poi.restaurantName, e);
    }
  }
  return results;
}

module.exports = {
  enhancePOI,
  batchEnhance,
  inferMealTypes,
  inferPrice,
  inferSignature
};
