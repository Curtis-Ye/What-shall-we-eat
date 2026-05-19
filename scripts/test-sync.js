/**
 * 本地同步测试脚本
 *
 * 用法:
 *   node scripts/test-sync.js                              → 默认华侨大学厦门校区
 *   node scripts/test-sync.js 北京大学 116.310182 39.992590  → 自定义学校
 *
 * 验证链路:
 *   高德API → POI解析 → 规则增强 → 去重 → 输出结果
 *
 * 与小程序版 amap.js 的区别:
 *   用 Node.js https 模块替代 wx.request
 *   其余逻辑完全一致
 */

const https = require('https');
const path = require('path');

// ── 配置 ──────────────────────────────────────────
const AMAP_KEY = require('../config').AMAP_KEY;

// 支持命令行传参: node test-sync.js <学校名> <经度> <纬度>
const args = process.argv.slice(2);
const SCHOOL_NAME = args[0] || '华侨大学厦门校区';
const CENTER = {
  lng: parseFloat(args[1]) || 118.086863,
  lat: parseFloat(args[2]) || 24.605983
};

// ── 高德 API 请求 (Node.js版) ─────────────────────
function amapRequest(pathname, params = {}) {
  const query = Object.entries({ key: AMAP_KEY, ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const url = `https://restapi.amap.com/v3${pathname}?${query}`;

  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.status === '1') resolve(json);
          else reject(new Error(json.info || '高德API错误'));
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function searchNearby(page = 1) {
  const res = await amapRequest('/place/around', {
    location: `${CENTER.lng},${CENTER.lat}`,
    radius: 3000,
    types: '050000',
    offset: 50,
    page,
    extensions: 'all'
  });
  return (res.pois || []);
}

function parsePOI(poi) {
  const rating = poi.biz_ext ? parseFloat(poi.biz_ext.rating) : 0;
  const popularity = rating > 0 ? Math.round(rating * 20) : 50;
  const cost = poi.biz_ext ? parseFloat(poi.biz_ext.cost) : 0;

  return {
    amapId: poi.id,
    amapType: poi.type || '',
    amapTypeCode: poi.typecode || '',
    restaurantName: poi.name || '未知店铺',
    address: poi.address || '',
    distance: parseInt(poi.distance) || 0,
    tel: poi.tel || '',
    popularity,
    avgCost: cost,
    rating: rating.toFixed(1),
    // 待补全
    foodName: '', mealType: '', price: 0, priceRange: '',
    tags: [], locationDesc: '', reason: '',
    schoolName: '',
    sourceType: 'amap',
    isOpen: true,
    createdAt: new Date().toISOString()
  };
}

// ── 规则引擎 (精简内联版，与 services/enhance.js 逻辑一致) ──

const MEAL_KEYWORDS = {
  breakfast: ['早餐','早龙','粥','豆浆','油条','包子','馒头','面线糊','花生汤','早茶','肠粉','煎饼','豆花','蛋饼','三明治','面包','烘焙','糕点','馄饨','扁食','小笼','蒸饺'],
  lunch: ['快餐','套餐','便当','食堂','餐厅','排档','大排档','小吃','牛肉面','拉面','盖浇','盖码','拌面','炒饭','卤肉','卤味','麻辣烫','冒菜','米线','米粉','酸辣粉','水饺','饺子','煲仔','铁板','石锅','干锅','烤鱼','酸菜鱼','沙茶面','卤面'],
  dinner: ['火锅','烧烤','烤肉','串串','海鲜','料理','私房菜','湘菜','川菜','粤菜','闽菜','日料','韩式','泰国','牛排','西餐','披萨','汉堡','炸鸡','酒吧','小酒馆','轻食','沙拉','螺蛳粉','冬粉鸭']
};

const PRICE_RULES = [
  { keywords: ['火锅','海底捞','烤肉','日料','料理','私房','海鲜','牛排','自助','酸菜鱼','烤鱼'], price: 50, range: '30+' },
  { keywords: ['湘菜','川菜','粤菜','闽菜','排档','大排档','西餐','披萨','烧烤','串串','韩国'], price: 25, range: '20-30' },
  { keywords: ['麻辣烫','冒菜','麻辣香锅','米线','煲仔','铁板','石锅','螺蛳粉','沙茶面','冬粉鸭','卤面'], price: 18, range: '10-20' },
  { keywords: ['快餐','小吃','拉面','牛肉面','盖浇','盖码','拌面','水饺','饺子','卤味','炒饭','食堂','套餐'], price: 14, range: '10-20' },
  { keywords: ['豆浆','包子','油条','馒头','粥','面线糊','花生汤','煎饼','沙县','扁食'], price: 8, range: '0-10' }
];

const SIGNATURE_DISH = [
  { keywords: ['沙茶面'], food: '招牌沙茶面 + 加料', reason: '厦门沙茶面的代表，汤头浓郁花生酱香' },
  { keywords: ['牛肉面','拉面','兰州'], food: '牛肉拉面', reason: '手工拉面筋道弹牙，汤清味浓' },
  { keywords: ['麻辣烫'], food: '自选麻辣烫（人均）', reason: '食材自选随心搭配，汤底鲜香麻辣' },
  { keywords: ['麻辣香锅'], food: '自选麻辣香锅（人均）', reason: '自选食材爆炒出锅，麻辣入味超下饭' },
  { keywords: ['螺蛳粉'], food: '招牌螺蛳粉 + 炸蛋', reason: '酸笋够味辣油醇厚，加炸蛋吸满汤汁' },
  { keywords: ['沙县'], food: '飘香拌面 + 扁食汤', reason: '国民小吃经典搭配，实惠管饱' },
  { keywords: ['火锅','海底捞'], food: '番茄锅底 + 招牌涮品', reason: '聚餐首选，锅底浓郁涮什么都香' },
  { keywords: ['烧烤'], food: '烤串组合（荤素搭配）', reason: '现烤现吃烟火气足，夜宵首选' },
  { keywords: ['烤肉'], food: '烤肉套餐', reason: '现烤现吃，五花肉滋滋冒油' },
  { keywords: ['酸菜鱼'], food: '老坛酸菜鱼', reason: '酸菜比鱼好吃，酸辣开胃下饭' },
  { keywords: ['烤鱼'], food: '香辣烤鱼', reason: '外焦里嫩香辣入味，配菜丰富' },
  { keywords: ['面线糊'], food: '面线糊 + 油条', reason: '闽南早餐经典，面线细腻配酥脆油条' },
  { keywords: ['花生汤'], food: '花生汤 + 糯米鸡', reason: '厦门古早味，花生绵密汤清甜' },
  { keywords: ['卤面'], food: '漳州卤面 + 五香卷', reason: '浓稠卤汤配酥脆五香卷，地道闽南味' },
  { keywords: ['冬粉鸭'], food: '冬粉鸭 + 五香条', reason: '鸭汤清甜冬粉滑溜，厦门名小吃' },
  { keywords: ['卤味','卤肉'], food: '卤味拼盘饭', reason: '卤汁浓郁入味，下饭神器' },
  { keywords: ['煲仔'], food: '腊味煲仔饭', reason: '现煲锅巴焦脆，揭盖腊味香扑鼻' },
  { keywords: ['米线'], food: '过桥米线', reason: '滚烫鸡汤现场烫熟，仪式感拉满' },
  { keywords: ['水饺','饺子'], food: '手工水饺', reason: '皮薄馅大手作现包，家的味道' },
  { keywords: ['炸鸡'], food: '炸鸡套餐', reason: '外酥里嫩汁水充沛，解馋首选' },
  { keywords: ['汉堡'], food: '经典牛肉堡套餐', reason: '厚切牛肉饼汁水饱满' },
  { keywords: ['披萨'], food: '招牌披萨', reason: '现烤饼底芝士拉丝，适合分享' },
  { keywords: ['轻食','沙拉'], food: '鸡胸肉沙拉碗', reason: '新鲜蔬菜配现煎鸡胸，健康无负担' },
  { keywords: ['日料','日式','寿司'], food: '日式定食套餐', reason: '精致摆盘，一人食的仪式感' },
  { keywords: ['韩式','韩国','韩料'], food: '石锅拌饭', reason: '石锅滋滋作响，拌着辣酱吃锅巴' },
  { keywords: ['湘菜'], food: '辣椒炒肉 + 米饭', reason: '湘味十足锅气满满，下饭一绝' },
  { keywords: ['川菜'], food: '水煮肉片 + 米饭', reason: '麻辣鲜香川味正宗' },
  { keywords: ['海鲜','大排档'], food: '酱油水杂鱼 + 炒米粉', reason: '厦门酱油水做法最地道，海味新鲜' },
  { keywords: ['食堂'], food: '大众套餐', reason: '食堂出品干净实惠，日常首选' },
  { keywords: ['包子','馒头'], food: '肉包 + 豆浆', reason: '现蒸大肉包配豆浆，赶早课标配' },
  { keywords: ['粥'], food: '皮蛋瘦肉粥 + 油条', reason: '熬得绵密暖胃，早餐经典搭配' },
  { keywords: ['肠粉'], food: '鸡蛋肠粉', reason: '现拉肠粉滑嫩，广式早餐经典' },
  { keywords: ['铁锅炖','东北'], food: '排骨炖豆角 + 贴饼子', reason: '东北铁锅炖分量豪迈，适合宿舍聚餐' },
  { keywords: ['客家'], food: '客家酿豆腐 + 盐焗鸡', reason: '客家菜咸香入味，地道闽西风味' },
  { keywords: ['大牌档','排档'], food: '酱油水杂鱼 + 炒米粉', reason: '厦门大排档的灵魂，酱油水鲜甜地道' },
  { keywords: ['鸡公煲','鸡煲'], food: '招牌鸡公煲', reason: '浓油赤酱的鸡公煲，配米饭连吃三碗' },
  { keywords: ['意面','意大利面','焗饭'], food: '番茄肉酱意面', reason: '意面酱汁浓郁，偶尔换换西式口味' },
  { keywords: ['咖啡'], food: '拿铁 + 可颂', reason: '咖啡配可颂，提神醒脑的小确幸' },
];

function isDrinkOnly(name, amapType) {
  const drinkTypes = ['咖啡厅','冷饮店','奶茶店','茶餐厅','甜品店','面包甜点','冰淇淋店','酸奶'];
  const hasDrinkType = drinkTypes.some(t => amapType.includes(t));
  if (!hasDrinkType) return false;
  const mealKeywords = ['饭','面','粉','锅','煲','烤','卤','排档','食堂','餐厅','套餐','快餐'];
  return !mealKeywords.some(k => name.includes(k));
}

const NON_FOOD_KEYWORDS = ['网咖','网吧','网苑','台球','KTV','棋牌','沐足','足浴','按摩','酒店'];
function isNonFood(name) { return NON_FOOD_KEYWORDS.some(k => name.includes(k)); }

function inferMealTypes(name, amapType) {
  const text = (name + amapType).toLowerCase();
  const types = [];
  if (MEAL_KEYWORDS.breakfast.some(k => text.includes(k))) types.push('breakfast');
  if (MEAL_KEYWORDS.lunch.some(k => text.includes(k))) types.push('lunch');
  if (MEAL_KEYWORDS.dinner.some(k => text.includes(k))) types.push('dinner');
  return types.length > 0 ? [...new Set(types)] : ['lunch', 'dinner'];
}

function inferPrice(name, amapType, avgCost) {
  const text = (name + amapType).toLowerCase();
  if (avgCost > 0) {
    const c = Math.round(avgCost);
    if (c <= 10) return { price: c, range: '0-10' };
    if (c <= 20) return { price: c, range: '10-20' };
    if (c <= 30) return { price: c, range: '20-30' };
    return { price: c, range: '30+' };
  }
  for (const rule of PRICE_RULES) {
    if (rule.keywords.some(k => text.includes(k))) {
      return { price: rule.price, range: rule.range };
    }
  }
  return { price: 18, range: '10-20' };
}

function inferSignature(name, amapType) {
  const text = (name + amapType).toLowerCase();
  for (const rule of SIGNATURE_DISH) {
    if (rule.keywords.some(k => text.includes(k))) {
      return { foodName: rule.food, reason: rule.reason };
    }
  }
  return { foodName: name, reason: '周边人气不错，有空来试试' };
}

function formatLocation(distance) {
  if (distance <= 100) return '校内，步行约1分钟';
  if (distance <= 200) return '学校附近，步行约2-3分钟';
  if (distance <= 500) return '学校周边，步行约5-7分钟';
  if (distance <= 1000) return '步行约10-15分钟';
  if (distance <= 2000) return '稍远一些，建议骑车约5-10分钟';
  if (distance <= 3000) return '稍远，建议骑车约10-15分钟';
  return '距学校较远';
}

function enhancePOI(poi) {
  const name = poi.restaurantName || '';
  if (isNonFood(name)) return [];

  const { price, range } = inferPrice(name, poi.amapType, poi.avgCost);
  const { foodName, reason } = inferSignature(name, poi.amapType);
  let mealTypes = inferMealTypes(name, poi.amapType);
  const tags = [...new Set(poi.amapType.split(';').filter(Boolean))].slice(0, 4);

  // 饮品/咖啡/甜点店只保留早餐
  if (isDrinkOnly(name, poi.amapType)) {
    mealTypes = mealTypes.filter(t => t === 'breakfast');
    if (mealTypes.length === 0) return [];
  }

  return mealTypes.map(mealType => ({
    schoolName: SCHOOL_NAME,
    restaurantName: name,
    foodName,
    mealType,
    price,
    priceRange: range,
    distance: poi.distance,
    tags,
    locationDesc: formatLocation(poi.distance),
    reason,
    popularity: poi.popularity,
    isOpen: true,
    sourceType: 'amap',
    amapId: poi.amapId,
    amapType: poi.amapType,
    avgCost: poi.avgCost,
    rating: poi.rating,
    address: poi.address
  }));
}

// ── 主函数 ────────────────────────────────────────
async function main() {
  console.log('═══════════════════════════════════════');
  console.log('  高德同步链路测试');
  console.log('  学校:', SCHOOL_NAME);
  console.log('  坐标:', `${CENTER.lng}, ${CENTER.lat}`);
  console.log('  搜索半径: 3000m');
  console.log('═══════════════════════════════════════\n');

  // 1. 获取 POI
  const allPois = [];
  for (let page = 1; page <= 3; page++) {
    try {
      console.log(`正在获取第 ${page} 页...`);
      const pois = await searchNearby(page);
      if (pois.length === 0) break;
      allPois.push(...pois);
      console.log(`  获取到 ${pois.length} 条`);
    } catch (e) {
      console.error(`  第 ${page} 页失败:`, e.message);
      break;
    }
  }

  console.log(`\n共获取 ${allPois.length} 条原始 POI\n`);

  // 2. 解析 + 增强
  const parsed = allPois.map(parsePOI);
  const allEnhanced = [];
  for (const poi of parsed) {
    const enhanced = enhancePOI(poi);
    allEnhanced.push(...enhanced);
  }

  // 3. 去重
  const seen = new Map();
  const deduped = [];
  for (const f of allEnhanced) {
    const key = `${f.amapId}_${f.mealType}`;
    const existing = seen.get(key);
    if (!existing || f.popularity > existing.popularity) {
      seen.set(key, f);
    }
  }
  // 转为数组
  for (const [, v] of seen) deduped.push(v);

  // 4. 统计
  const breakfast = deduped.filter(f => f.mealType === 'breakfast').length;
  const lunch = deduped.filter(f => f.mealType === 'lunch').length;
  const dinner = deduped.filter(f => f.mealType === 'dinner').length;
  const byPrice = { '0-10': 0, '10-20': 0, '20-30': 0, '30+': 0 };
  deduped.forEach(f => { if (byPrice[f.priceRange] !== undefined) byPrice[f.priceRange]++; });

  console.log('═══════════════════════════════════════');
  console.log('  增强去重结果');
  console.log('═══════════════════════════════════════');
  console.log(`  总计: ${deduped.length} 条`);
  console.log(`  早餐: ${breakfast}  |  午餐: ${lunch}  |  晚餐: ${dinner}`);
  console.log(`  10元以下: ${byPrice['0-10']}  |  10-20元: ${byPrice['10-20']}  |  20-30元: ${byPrice['20-30']}  |  30元以上: ${byPrice['30+']}`);
  console.log();

  // 5. 按距离分组展示前20条
  const sorted = deduped.sort((a, b) => a.distance - b.distance);
  console.log('── 距离最近的前 20 条 ──');
  sorted.slice(0, 20).forEach((f, i) => {
    const mealLabel = f.mealType === 'breakfast' ? '早' : f.mealType === 'lunch' ? '午' : '晚';
    console.log(`  ${String(i+1).padStart(2)}. [${mealLabel}] ${f.foodName} @${f.restaurantName}  ${f.price}元(${f.priceRange})  ${f.distance}m  🔥${f.popularity}`);
    console.log(`      ${f.locationDesc} | ${f.reason}`);
  });

  // 6. 输出完整 JSON
  const outPath = path.join(__dirname, 'sync-output.json');
  require('fs').writeFileSync(outPath, JSON.stringify(deduped, null, 2), 'utf-8');
  console.log(`\n完整结果已保存至: ${outPath}`);
  console.log(`文件大小: ${(require('fs').statSync(outPath).size / 1024).toFixed(1)} KB`);
}

main().catch(e => {
  console.error('测试失败:', e);
  process.exit(1);
});
