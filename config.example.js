/**
 * 配置文件模板
 *
 * 使用方式:
 *   1. 复制此文件为 config.js
 *   2. 填入你的真实 Key（在高德开放平台 https://lbs.amap.com 申请"Web服务"类型）
 *
 * config.js 已加入 .gitignore，不会被提交到 Git
 */

module.exports = {
  /** 高德地图 Web 服务 API Key（免费额度 5000次/天） */
  AMAP_KEY: '在此填入你的高德Key',

  /** 微信小程序 AppID（可选，project.config.json 中也需要同步修改） */
  APP_ID: '在此填入你的AppID'
};
