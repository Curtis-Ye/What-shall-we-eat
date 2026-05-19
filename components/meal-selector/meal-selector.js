/**
 * 餐别选择器组件
 */
Component({
  properties: {
    value: {
      type: String,
      value: ''
    }
  },

  data: {
    options: [
      { key: 'breakfast', label: '早餐', icon: '🌅', desc: '开启元气一天' },
      { key: 'lunch', label: '午餐', icon: '☀️', desc: '补充午间能量' },
      { key: 'dinner', label: '晚餐', icon: '🌙', desc: '犒劳辛苦的自己' }
    ]
  },

  methods: {
    onSelect(e) {
      const { key } = e.currentTarget.dataset;
      this.triggerEvent('change', { value: key });
    }
  }
});
