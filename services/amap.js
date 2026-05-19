/**
 * 高德地图 Web 服务 API 封装
 *
 * API 文档: https://lbs.amap.com/api/webservice/guide/api/search
 * 免费额度: 5000次/天
 *
 * 两种使用方式:
 *   1. 小程序直接调用 (需在后台配置 request 合法域名: https://restapi.amap.com)
 *   2. 云函数中调用 (推荐，无需配置域名)
 */

const config = require('../config');
const AMAP_KEY = config.AMAP_KEY;
const AMAP_BASE = 'https://restapi.amap.com/v3';

/**
 * 通用请求封装
 * @param {string} path API 路径
 * @param {object} params 查询参数 (不含 key)
 * @returns {Promise<object>}
 */
function amapRequest(path, params = {}) {
  const query = Object.entries({ key: AMAP_KEY, ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const url = `${AMAP_BASE}${path}?${query}`;

  return new Promise((resolve, reject) => {
    wx.request({
      url,
      success(res) {
        if (res.statusCode === 200 && res.data.status === '1') {
          resolve(res.data);
        } else {
          reject(new Error(res.data.info || '高德API请求失败'));
        }
      },
      fail(err) {
        reject(err);
      }
    });
  });
}

/**
 * 周边搜索 — 获取学校周边餐饮 POI
 *
 * @param {object} center 学校坐标
 * @param {number} center.lng 经度
 * @param {number} center.lat 纬度
 * @param {number} radius 搜索半径(米)，默认3000
 * @param {number} page 页码，默认1
 * @returns {Promise<Array>} POI 列表
 */
async function searchNearbyRestaurants(center, radius = 3000, page = 1) {
  const res = await amapRequest('/place/around', {
    location: `${center.lng},${center.lat}`,
    radius,
    types: '050000',          // 餐饮大类
    offset: 50,               // 每页最多50条
    page,
    extensions: 'all'         // 返回详细信息（含评分、电话等）
  });

  return (res.pois || []).map(parsePOI);
}

/**
 * 批量搜索（翻页获取更多结果）
 * @param {object} center
 * @param {number} totalPages 最多翻几页
 */
async function searchAllPages(center, radius = 3000, totalPages = 3) {
  const allResults = [];
  for (let page = 1; page <= totalPages; page++) {
    try {
      const pois = await searchNearbyRestaurants(center, radius, page);
      allResults.push(...pois);
      if (pois.length < 50) break; // 不够一页说明没有了
    } catch (e) {
      console.error(`第${page}页获取失败:`, e);
      break;
    }
  }
  return allResults;
}

/**
 * 将高德 POI 数据解析为统一中间格式
 */
function parsePOI(poi) {
  // 计算距离（高德返回的 distance 是直线距离，单位米）
  const distance = parseInt(poi.distance) || 0;

  // 评分转换：高德 biz_ext.rating 是 0-5 的浮点数，转为 0-100 热度
  const rating = poi.biz_ext ? parseFloat(poi.biz_ext.rating) : 0;
  const popularity = rating > 0 ? Math.round(rating * 20) : 50;

  // 价格信息（高德偶尔返回 cost 字段，取均值）
  const cost = poi.biz_ext ? parseFloat(poi.biz_ext.cost) : 0;

  return {
    // 原始 POI 信息
    amapId: poi.id,
    amapType: poi.type || '',           // 高德分类，如 "餐饮服务;中餐厅;川菜"
    amapTypeCode: poi.typecode || '',

    // 基础字段
    restaurantName: poi.name || '未知店铺',
    address: poi.address || '',
    distance,
    location: poi.location || '',       // "lng,lat"
    tel: poi.tel || '',

    // 可提取的业务信息
    popularity,
    avgCost: cost,                       // 高德标价（仅供参考）
    photos: (poi.photos || []).map(p => p.url),
    rating: rating.toFixed(1),

    // 以下字段需要规则引擎补全
    foodName: '',
    mealType: '',
    price: 0,
    priceRange: '',
    tags: [],
    locationDesc: '',
    reason: '',

    // 数据来源标记
    schoolName: '',
    sourceType: 'amap',
    isOpen: true,                        // 默认营业
    createdAt: new Date().toISOString()
  };
}

/**
 * 地理编码 — 地址/地名 → 坐标
 * @param {string} address 地址或地名，如 "北京大学"
 * @param {string} city 可选城市限定，如 "北京"
 * @returns {Promise<Array<{ name, lng, lat, address, city }>>}
 */
async function geocode(address, city = '') {
  const params = { address };
  if (city) params.city = city;

  const res = await amapRequest('/geocode/geo', params);

  if (!res.geocodes || res.geocodes.length === 0) {
    return [];
  }

  return res.geocodes.map(g => {
    const [lng, lat] = (g.location || '0,0').split(',').map(Number);
    return {
      name: g.formatted_address || g.name || address,
      lng,
      lat,
      address: g.formatted_address || '',
      city: g.city || '',
      district: g.district || '',
      level: g.level || ''  // 匹配精度：门牌号/兴趣点/道路/城市
    };
  });
}

/**
 * 周边学校搜索 — 找出附近的大学/高等院校
 * 高德POI type: 141200 = 高等院校
 * @param {object} center { lng, lat }
 * @param {number} radius 搜索半径(米)
 * @returns {Promise<Array<{ name, lng, lat, address, distance }>>}
 */
async function searchNearbySchools(center, radius = 5000) {
  const res = await amapRequest('/place/around', {
    location: `${center.lng},${center.lat}`,
    radius,
    types: '141200',     // 高等院校
    offset: 50,
    extensions: 'all'
  });

  if (!res.pois || res.pois.length === 0) return [];

  // 过滤：只要大学/学院，排除校内建筑（如"XX系""XX楼""XX馆"）
  const isSchoolName = (name) => {
    if (!name) return false;
    // 大学/学院名称
    if (/大学$/.test(name) || /学院$/.test(name)) return true;
    // 大学的分校区（常见格式）
    if (/大学.*校区/.test(name)) return true;
    return false;
  };

  // 按名称去重（同一学校可能有多个 POI）
  const seen = new Map();
  const schools = [];

  for (const p of res.pois) {
    if (!isSchoolName(p.name)) continue;

    // 取距离最近的条目
    const existing = seen.get(p.name);
    const dist = parseInt(p.distance) || 0;
    if (existing && dist >= existing.distance) continue;

    const [lng, lat] = (p.location || '0,0').split(',').map(Number);
    const entry = {
      name: p.name,
      lng,
      lat,
      address: p.address || '',
      distance: dist,
      type: p.type || ''
    };
    seen.set(p.name, entry);
    schools.push(entry);
  }

  // 按距离排序
  schools.sort((a, b) => a.distance - b.distance);
  return schools;
}

/**
 * 逆地理编码 — 坐标 → 地址描述
 * @param {number} lng 经度
 * @param {number} lat 纬度
 * @returns {Promise<{ address, city, district, township }>}
 */
async function regeocode(lng, lat) {
  const res = await amapRequest('/geocode/regeo', {
    location: `${lng},${lat}`,
    extensions: 'base'
  });

  const comp = (res.regeocode && res.regeocode.addressComponent) || {};
  return {
    address: (res.regeocode && res.regeocode.formatted_address) || '',
    city: comp.city || '',
    district: comp.district || '',
    township: comp.township || ''
  };
}

module.exports = {
  searchNearbyRestaurants,
  searchAllPages,
  searchNearbySchools,
  geocode,
  regeocode,
  AMAP_BASE
};
