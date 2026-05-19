const dataService = require('../../services/data');
const storage = require('../../utils/storage');
const { mealTypeMap, budgetLabelMap, formatDistance } = require('../../utils/util');

const MEAL_OPTIONS = ['breakfast', 'lunch', 'dinner'];
const PRICE_OPTIONS = ['0-10', '10-20', '20-30', '30+'];

Page({
  data: {
    foods: [],
    filteredFoods: [],
    isEmpty: false,

    // 筛选
    filterMealType: '',
    filterPriceRange: '',
    filterKeyword: '',

    // 同步
    syncing: false,
    syncResult: null,
    stats: { total: 0, manual: 0, synced: 0 },
    showSourceFilter: 'all',

    // 学校/位置
    schoolConfig: null,
    showLocationEditor: false,
    locating: false,
    searching: false,
    searchKeyword: '',
    searchResults: [],         // 地理编码返回的候选结果

    // 自动定位找学校
    autoFinding: false,
    autoFindResults: [],       // 周边学校列表
    autoFindAddress: '',       // 当前定位地址

    locationForm: { name: '', lng: '', lat: '', radius: '3000' },

    // 常用学校预设
    schoolPresets: [
      { name: '华侨大学厦门校区', city: '厦门', lng: 118.086863, lat: 24.605983 },
      { name: '厦门大学思明校区', city: '厦门', lng: 118.089475, lat: 24.439778 },
      { name: '集美大学', city: '厦门', lng: 118.097323, lat: 24.583654 },
      { name: '福州大学旗山校区', city: '福州', lng: 119.195637, lat: 26.068678 },
      { name: '福建师范大学', city: '福州', lng: 119.307901, lat: 26.039571 },
      { name: '北京大学', city: '北京', lng: 116.310182, lat: 39.992590 },
      { name: '清华大学', city: '北京', lng: 116.326040, lat: 40.003194 },
      { name: '浙江大学紫金港', city: '杭州', lng: 120.086710, lat: 30.307550 },
      { name: '武汉大学', city: '武汉', lng: 114.364348, lat: 30.542403 },
      { name: '中山大学南校区', city: '广州', lng: 113.295390, lat: 23.101295 },
      { name: '四川大学望江校区', city: '成都', lng: 104.081530, lat: 30.631891 },
      { name: '上海交通大学闵行', city: '上海', lng: 121.436875, lat: 31.028312 }
    ],

    // 编辑弹窗
    showEditor: false,
    isEditing: false,
    editForm: {
      id: '',
      restaurantName: '',
      foodName: '',
      mealType: 'lunch',
      price: '',
      priceRange: '10-20',
      distance: '',
      tags: '',
      locationDesc: '',
      reason: '',
      popularity: '70',
      isOpen: true
    },

    mealIndex: 0,
    priceIndex: 1
  },

  onShow() {
    this.loadSchoolConfig();
    this.loadFoods();
  },

  /** 加载学校配置 */
  loadSchoolConfig() {
    const cfg = storage.getSchoolConfig();
    this.setData({
      schoolConfig: cfg,
      'locationForm.name': cfg ? cfg.name || '' : '',
      'locationForm.lng': cfg ? String(cfg.lng) : '',
      'locationForm.lat': cfg ? String(cfg.lat) : '',
      'locationForm.radius': cfg ? String(cfg.radius || 3000) : '3000'
    });
  },

  /** 加载全部数据 + 统计 */
  loadFoods() {
    const foods = dataService.getAllFoods();
    const stats = dataService.getStats();
    this.setData({ foods, isEmpty: foods.length === 0, stats });
    this.applyFilter();
  },

  /** 筛选 */
  onFilterMeal(e) {
    const mealType = MEAL_OPTIONS[e.detail.value];
    this.setData({ filterMealType: mealType === this.data.filterMealType ? '' : mealType });
    this.applyFilter();
  },

  onFilterPrice(e) {
    const priceRange = PRICE_OPTIONS[e.detail.value];
    this.setData({ filterPriceRange: priceRange === this.data.filterPriceRange ? '' : priceRange });
    this.applyFilter();
  },

  onToggleSource(e) {
    const { source } = e.currentTarget.dataset;
    this.setData({ showSourceFilter: source === this.data.showSourceFilter ? 'all' : source });
    this.applyFilter();
  },

  onSearchInput(e) {
    this.setData({ filterKeyword: e.detail.value });
    this.applyFilter();
  },

  applyFilter() {
    let list = this.data.foods;
    const { filterMealType, filterPriceRange, filterKeyword, showSourceFilter } = this.data;

    if (filterMealType) {
      list = list.filter(f => f.mealType === filterMealType);
    }
    if (filterPriceRange) {
      list = list.filter(f => f.priceRange === filterPriceRange);
    }
    if (showSourceFilter === 'currentSchool') {
      const schoolName = this.data.schoolConfig && this.data.schoolConfig.name;
      if (schoolName) list = list.filter(f => f.schoolName === schoolName);
    } else if (showSourceFilter !== 'all') {
      list = list.filter(f => f.sourceType === showSourceFilter);
    }
    if (filterKeyword) {
      const kw = filterKeyword.toLowerCase();
      list = list.filter(f =>
        f.foodName.toLowerCase().includes(kw) ||
        f.restaurantName.toLowerCase().includes(kw)
      );
    }

    this.setData({ filteredFoods: list });
  },

  // ==================== 同步 ====================

  /** 执行高德同步（带确认） */
  onSync() {
    if (this.data.syncing) return;

    const school = this.data.schoolConfig;
    if (!school || !school.lng || !school.lat) {
      wx.showToast({ title: '请先设置学校位置', icon: 'none' });
      return;
    }

    // 确认弹窗：明确告知将同步哪个学校
    wx.showModal({
      title: '确认同步',
      content: `将同步「${school.name}」周边 ${school.radius}m 的餐饮数据\n\n坐标: ${school.lng}, ${school.lat}`,
      confirmText: '开始同步',
      confirmColor: '#FF6B35',
      success: (res) => {
        if (res.confirm) {
          this.doSync();
        }
      }
    });
  },

  async doSync() {
    this.setData({ syncing: true, syncResult: null });

    wx.showLoading({ title: '正在同步周边餐饮...', mask: true });

    const school = this.data.schoolConfig;

    try {
      const result = await dataService.syncFromAmap();

      wx.hideLoading();

      if (result.success) {
        this.setData({
          syncing: false,
          syncResult: {
            type: 'success',
            text: `「${school.name}」同步成功！新增 ${result.added} 条餐饮`
          }
        });
        wx.showToast({ title: `新增 ${result.added} 条`, icon: 'success' });
      } else {
        this.setData({
          syncing: false,
          syncResult: {
            type: 'error',
            text: result.message || '同步失败，请检查网络或API Key'
          }
        });
        wx.showToast({ title: result.message || '同步失败', icon: 'none' });
      }
    } catch (e) {
      wx.hideLoading();
      this.setData({
        syncing: false,
        syncResult: { type: 'error', text: '网络请求失败。请确认已在小程序后台配置 request合法域名: https://restapi.amap.com' }
      });
      wx.showModal({
        title: '同步失败',
        content: '1. 检查小程序后台是否配置了 request合法域名\n2. 开发者工具中勾选「不校验合法域名」\n3. 检查网络连接',
        showCancel: false
      });
    }

    this.loadFoods();
  },

  /** 清空同步数据（保留手动数据） */
  onClearSynced() {
    const { synced } = this.data.stats;
    if (synced === 0) {
      wx.showToast({ title: '没有可清空的同步数据', icon: 'none' });
      return;
    }

    wx.showModal({
      title: '清空同步数据',
      content: `将删除全部 ${synced} 条自动同步的数据，手动录入的数据会保留。确定吗？`,
      confirmColor: '#E55A2B',
      success: (res) => {
        if (res.confirm) {
          dataService.clearSyncedData();
          wx.showToast({ title: '已清空同步数据', icon: 'none' });
          this.loadFoods();
        }
      }
    });
  },

  // ==================== 学校/位置设置 ====================

  /** 搜索学校名称获取坐标 */
  async onSearchSchool() {
    const keyword = this.data.searchKeyword.trim();
    if (!keyword) {
      wx.showToast({ title: '请输入学校名称', icon: 'none' });
      return;
    }

    this.setData({ searching: true, searchResults: [] });

    try {
      const amap = require('../../services/amap');
      const results = await amap.geocode(keyword);

      if (results.length === 0) {
        wx.showToast({ title: '未找到该学校，试试更详细的名称', icon: 'none' });
      } else {
        wx.showToast({ title: `找到 ${results.length} 个结果`, icon: 'success' });
      }

      this.setData({ searching: false, searchResults: results });
    } catch (e) {
      this.setData({ searching: false });
      wx.showToast({ title: '搜索失败，请检查网络', icon: 'none' });
    }
  },

  /** 选中搜索结果填入表单 */
  onSelectSearchResult(e) {
    const item = e.currentTarget.dataset.item;
    this.setData({
      'locationForm.name': item.name,
      'locationForm.lng': String(item.lng),
      'locationForm.lat': String(item.lat),
      searchResults: [],
      searchKeyword: item.name
    });
  },

  /** 搜索框输入 */
  onSearchInputChange(e) {
    this.setData({ searchKeyword: e.detail.value });
  },

  /** 自动获取当前位置 */
  onAutoLocate() {
    this.setData({ locating: true });

    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        const lng = res.longitude.toFixed(6);
        const lat = res.latitude.toFixed(6);
        this.setData({
          locating: false,
          'locationForm.lng': lng,
          'locationForm.lat': lat,
          showLocationEditor: true
        });
        wx.showToast({ title: '定位成功', icon: 'success' });
      },
      fail: (err) => {
        this.setData({ locating: false });
        if (err.errMsg.includes('auth deny')) {
          wx.showModal({
            title: '需要位置权限',
            content: '请在小程序设置中开启位置权限',
            confirmText: '去设置',
            success: (res) => {
              if (res.confirm) wx.openSetting();
            }
          });
        } else {
          wx.showToast({ title: '定位失败，请手动输入', icon: 'none' });
          this.setData({ showLocationEditor: true });
        }
      }
    });
  },

  /** 自动定位 + 搜索周边学校 */
  onAutoFindSchool() {
    this.setData({ autoFinding: true, autoFindResults: [], autoFindAddress: '' });

    wx.getLocation({
      type: 'gcj02',
      success: async (res) => {
        const lng = res.longitude;
        const lat = res.latitude;
        this.setData({
          'locationForm.lng': String(lng.toFixed(6)),
          'locationForm.lat': String(lat.toFixed(6)),
          autoFindAddress: `(${lng.toFixed(4)}, ${lat.toFixed(4)})`
        });

        try {
          const amap = require('../../services/amap');

          // 并行请求：逆地理编码 + 搜周边学校
          const [addrInfo, schools] = await Promise.all([
            amap.regeocode(lng, lat).catch(() => null),
            amap.searchNearbySchools({ lng, lat }, 8000).catch(() => [])
          ]);

          const addressText = addrInfo
            ? `${addrInfo.city || ''} ${addrInfo.district || ''} ${addrInfo.township || ''}`.trim()
            : `(${lng.toFixed(4)}, ${lat.toFixed(4)})`;

          if (schools.length === 0) {
            // 没找到学校，给提示但仍可手动搜索
            this.setData({
              autoFinding: false,
              autoFindAddress: `📍 ${addressText}`,
              autoFindResults: []
            });
            wx.showToast({ title: '附近未找到高等院校，请手动搜索', icon: 'none' });
          } else {
            this.setData({
              autoFinding: false,
              autoFindAddress: `📍 ${addressText}`,
              autoFindResults: schools
            });
          }
        } catch (e) {
          this.setData({ autoFinding: false });
          wx.showToast({ title: '搜索附近学校失败', icon: 'none' });
        }
      },
      fail: (err) => {
        this.setData({ autoFinding: false });
        if (err.errMsg.includes('auth deny')) {
          wx.showModal({
            title: '需要位置权限',
            content: '请在小程序设置中开启位置权限后再试',
            confirmText: '去设置',
            success: (r) => { if (r.confirm) wx.openSetting(); }
          });
        } else {
          wx.showToast({ title: '定位失败，请手动搜索', icon: 'none' });
        }
      }
    });
  },

  /** 选中周边学校 */
  onSelectNearbySchool(e) {
    const school = e.currentTarget.dataset.school;
    this.setData({
      'locationForm.name': school.name,
      'locationForm.lng': String(school.lng),
      'locationForm.lat': String(school.lat),
      autoFindResults: []
    });
    wx.showToast({ title: `已选择：${school.name}`, icon: 'success' });
  },

  /** 打开位置编辑弹窗 */
  onOpenLocationEditor() {
    const cfg = this.data.schoolConfig;
    this.setData({
      showLocationEditor: true,
      locationForm: {
        name: cfg ? cfg.name || '' : '',
        lng: cfg ? String(cfg.lng) : '',
        lat: cfg ? String(cfg.lat) : '',
        radius: cfg ? String(cfg.radius || 3000) : '3000'
      }
    });
  },

  /** 关闭位置编辑弹窗 */
  onCloseLocationEditor() {
    this.setData({ showLocationEditor: false });
  },

  /** 位置表单字段变更 */
  onLocationFieldChange(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [`locationForm.${field}`]: e.detail.value });
  },

  /** 半径选择器 */
  onRadiusChange(e) {
    const radii = ['1000', '2000', '3000', '5000'];
    this.setData({ 'locationForm.radius': radii[e.detail.value] });
  },

  /** 选择预设学校 */
  onSelectPreset(e) {
    const preset = e.currentTarget.dataset.preset;
    this.setData({
      'locationForm.name': preset.name,
      'locationForm.lng': String(preset.lng),
      'locationForm.lat': String(preset.lat)
    });
  },

  /** 保存学校配置 */
  onSaveSchool() {
    const form = this.data.locationForm;
    if (!form.name.trim()) {
      wx.showToast({ title: '请输入学校名称', icon: 'none' });
      return;
    }

    const lng = parseFloat(form.lng);
    const lat = parseFloat(form.lat);
    if (isNaN(lng) || isNaN(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90) {
      wx.showToast({ title: '请输入有效坐标', icon: 'none' });
      return;
    }

    const config = {
      name: form.name.trim(),
      lng,
      lat,
      radius: parseInt(form.radius) || 3000
    };

    storage.setSchoolConfig(config);

    this.setData({
      schoolConfig: config,
      showLocationEditor: false
    });

    wx.showToast({ title: '学校设置已保存', icon: 'success' });
  },

  // ==================== 编辑弹窗 ====================

  onEdit(e) {
    const food = e.currentTarget.dataset.food;
    this.setData({
      showEditor: true,
      isEditing: true,
      editForm: {
        id: food.id,
        restaurantName: food.restaurantName,
        foodName: food.foodName,
        mealType: food.mealType,
        price: String(food.price),
        priceRange: food.priceRange,
        distance: String(food.distance),
        tags: (food.tags || []).join('，'),
        locationDesc: food.locationDesc || '',
        reason: food.reason || '',
        popularity: String(food.popularity || 70),
        isOpen: food.isOpen !== false
      },
      mealIndex: MEAL_OPTIONS.indexOf(food.mealType),
      priceIndex: PRICE_OPTIONS.indexOf(food.priceRange)
    });
  },

  onDelete(e) {
    const { food } = e.currentTarget.dataset;
    wx.showModal({
      title: '确认删除',
      content: `确定删除「${food.foodName}」吗？此操作不可恢复`,
      confirmColor: '#E55A2B',
      success: (res) => {
        if (res.confirm) {
          dataService.deleteFood(food.id);
          wx.showToast({ title: '已删除', icon: 'none' });
          this.loadFoods();
        }
      }
    });
  },

  onCloseEditor() {
    this.setData({ showEditor: false });
  },

  onFieldChange(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({
      [`editForm.${field}`]: e.detail.value
    });
  },

  onMealPickerChange(e) {
    const idx = parseInt(e.detail.value);
    this.setData({
      mealIndex: idx,
      'editForm.mealType': MEAL_OPTIONS[idx]
    });
  },

  onPricePickerChange(e) {
    const idx = parseInt(e.detail.value);
    this.setData({
      priceIndex: idx,
      'editForm.priceRange': PRICE_OPTIONS[idx]
    });
  },

  onSwitchChange(e) {
    this.setData({
      'editForm.isOpen': e.detail.value
    });
  },

  onSave() {
    const form = this.data.editForm;

    if (!form.restaurantName.trim() || !form.foodName.trim()) {
      wx.showToast({ title: '店名和餐品名不能为空', icon: 'none' });
      return;
    }

    const price = parseFloat(form.price);
    if (isNaN(price) || price <= 0) {
      wx.showToast({ title: '请输入有效价格', icon: 'none' });
      return;
    }

    const distance = parseInt(form.distance);
    if (isNaN(distance) || distance < 0) {
      wx.showToast({ title: '请输入有效距离', icon: 'none' });
      return;
    }

    const foodData = {
      schoolName: (this.data.schoolConfig && this.data.schoolConfig.name) || '华侨大学厦门校区',
      restaurantName: form.restaurantName.trim(),
      foodName: form.foodName.trim(),
      mealType: form.mealType,
      price,
      priceRange: form.priceRange,
      distance,
      tags: form.tags.split(/[,，、]/).map(s => s.trim()).filter(Boolean),
      locationDesc: form.locationDesc.trim(),
      reason: form.reason.trim(),
      popularity: parseInt(form.popularity) || 70,
      isOpen: form.isOpen,
      sourceType: 'manual',
      createdAt: new Date().toISOString()
    };

    if (this.data.isEditing) {
      dataService.updateFood(form.id, foodData);
      wx.showToast({ title: '修改成功', icon: 'success' });
    } else {
      dataService.addFood(foodData);
      wx.showToast({ title: '添加成功', icon: 'success' });
    }

    this.setData({ showEditor: false });
    this.loadFoods();
  },

  noop() {}
});
