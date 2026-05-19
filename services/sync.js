/**
 * 同步服务 — 从高德获取周边餐饮 → 规则增强 → 入库
 *
 * 动态定位: 从本地存储读取学校配置（名称+坐标），按用户所在位置同步
 *
 * 合并策略:
 *   - sourceType='manual' 的数据受保护，不被覆盖
 *   - sourceType='amap' 的数据按 schoolName+amapId 去重
 *   - 切换学校后同步，只替换对应学校的同步数据
 */

const amap = require('./amap');
const enhance = require('./enhance');
const storage = require('../utils/storage');

const DEFAULT_RADIUS = 3000;
const MAX_PAGES = 3;

/**
 * 执行完整同步流程
 * @returns {Promise<{ added: number, total: number, message?: string }>}
 */
async function runSync() {
  // 读取当前学校配置
  const school = storage.getSchoolConfig();
  if (!school || !school.lng || !school.lat) {
    return { added: 0, total: 0, success: false, message: '请先在管理页设置学校位置' };
  }

  const center = { lng: school.lng, lat: school.lat };
  const schoolName = school.name || '当前学校';
  const radius = school.radius || DEFAULT_RADIUS;

  console.log(`🔄 开始同步「${schoolName}」周边 ${radius}m 餐饮数据...`);
  console.log(`📍 坐标: ${center.lng}, ${center.lat}`);

  // 1. 从高德获取 POI
  const pois = await amap.searchAllPages(center, radius, MAX_PAGES);
  console.log(`📍 获取到 ${pois.length} 条 POI`);

  if (pois.length === 0) {
    return { added: 0, total: 0, success: true, message: '该位置周边暂无餐饮数据' };
  }

  // 2. 规则引擎批量增强（传入学校名称）
  const enhancedFoods = enhance.batchEnhance(pois, schoolName);
  console.log(`🔧 增强后得到 ${enhancedFoods.length} 条记录（含多餐别拆分）`);

  // 3. 去重
  const deduped = deduplicate(enhancedFoods);
  console.log(`📋 去重后 ${deduped.length} 条`);

  // 4. 合并入库
  const result = mergeToStorage(deduped, schoolName);
  console.log(`✅ 同步完成: 新增 ${result.added} 条，总计 ${result.total} 条`);

  return { ...result, success: true };
}

/** 去重 */
function deduplicate(foods) {
  const seen = new Map();
  for (const f of foods) {
    const key = `${f.amapId}_${f.mealType}`;
    const existing = seen.get(key);
    if (!existing || f.popularity > existing.popularity) {
      seen.set(key, f);
    }
  }
  return [...seen.values()];
}

/**
 * 合并策略:
 *   - 保留所有手动数据 (sourceType='manual')
 *   - 保留其他学校的同步数据 (sourceType='amap' 且 schoolName 不同)
 *   - 替换当前学校的同步数据
 */
function mergeToStorage(newSyncedFoods, schoolName) {
  const allFoods = storage.getFoods();

  // 保留手动数据 + 其他学校的同步数据
  const keepFoods = allFoods.filter(f =>
    f.sourceType === 'manual' || (f.sourceType === 'amap' && f.schoolName !== schoolName)
  );

  // 给新同步数据分配本地 ID
  const { generateId } = require('../utils/util');
  const syncedWithId = newSyncedFoods.map(f => ({
    ...f,
    id: generateId('s_'),
    schoolName
  }));

  const merged = [...keepFoods, ...syncedWithId];
  storage.setFoods(merged);

  return {
    added: syncedWithId.length,
    manual: keepFoods.filter(f => f.sourceType === 'manual').length,
    total: merged.length
  };
}

module.exports = { runSync };
