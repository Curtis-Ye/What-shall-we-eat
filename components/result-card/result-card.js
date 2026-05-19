const { mealTypeMap, mealIconMap, formatDistance } = require('../../utils/util');

Component({
  properties: {
    food: {
      type: Object,
      value: null
    },
    matchType: {
      type: String,
      value: 'exact'
    },
    reason: {
      type: String,
      value: ''
    },
    favorited: {
      type: Boolean,
      value: false
    },
    showActions: {
      type: Boolean,
      value: true
    }
  },

  observers: {
    'food'(val) {
      if (val) {
        this.setData({
          mealLabel: mealTypeMap[val.mealType] || '',
          mealIcon: mealIconMap[val.mealType] || '',
          distanceText: formatDistance(val.distance || 0),
          matchTypeLabel: this.getMatchTypeLabel(this.data.matchType)
        });
      }
    }
  },

  methods: {
    getMatchTypeLabel(type) {
      const map = {
        'exact': '精准匹配',
        'relaxed_price': '放宽价格',
        'relaxed_all': '综合推荐'
      };
      return map[type] || '';
    },

    onFavorite() {
      this.triggerEvent('favorite', { food: this.data.food });
    },

    onShare() {
      this.triggerEvent('share', { food: this.data.food });
    }
  }
});
