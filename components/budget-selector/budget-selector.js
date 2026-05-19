Component({
  properties: {
    value: {
      type: String,
      value: ''
    }
  },

  data: {
    options: [
      { key: '0-10', label: '10元以下', desc: '实惠吃饱', emoji: '💰' },
      { key: '10-20', label: '10-20元', desc: '丰盛搭配', emoji: '🍱' },
      { key: '20-30', label: '20-30元', desc: '品质享受', emoji: '🍖' },
      { key: '30+', label: '30元以上', desc: '犒劳自己', emoji: '🌟' }
    ]
  },

  methods: {
    onSelect(e) {
      const { key } = e.currentTarget.dataset;
      this.triggerEvent('change', { value: key });
    }
  }
});
