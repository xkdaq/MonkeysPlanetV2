const {
  getSubjects,
  getCategories,
  getNotices,
  getSupportConfig,
  submitFeedback,
  getMaterials,
  reportVisit,
  resolveAssetUrl
} = require('../../utils/api.js')

// 低饱和莫兰迪高级色板（统一明度与墨韵，与克莱因蓝主题色自然融合）
const SUBJECT_ACCENTS = [
  { bar: '#9F3A54', soft: '#FAF1F3', border: '#F2DCE2', text: '#9F3A54' }, // 豆沙绯（考研政治）
  { bar: '#1E4ED8', soft: '#EFF5FF', border: '#D7E6FF', text: '#1E4ED8' }, // 雾钴蓝（考研数学）
  { bar: '#5B4B9E', soft: '#F3F1FC', border: '#E2DCF7', text: '#5B4B9E' }, // 雾丁香（考研英语）
  { bar: '#8E5B24', soft: '#FAF5EB', border: '#EFE3CA', text: '#8E5B24' }, // 暖杏茶（考研教育学）
  { bar: '#236B58', soft: '#EEF7F4', border: '#D3EBE3', text: '#236B58' }, // 鼠尾草（考研专业二）
  { bar: '#24637D', soft: '#EEF6FA', border: '#D4E8F2', text: '#24637D' }, // 烟岚蓝（其他考研）
  { bar: '#526071', soft: '#F3F5F8', border: '#E3E8EF', text: '#526071' }  // 石板灰（非考研）
]

const FEEDBACK_TYPES = [
  { label: '链接失效', value: 6 },
  { label: '求资料', value: 5 },
  { label: '内容错误', value: 2 },
  { label: '功能建议', value: 1 },
  { label: '其他问题', value: 4 }
]

function getAccent(seed, subjectName) {
  const s = String(subjectName || '')
  if (s.includes('政治')) return SUBJECT_ACCENTS[0]
  if (s.includes('数学')) return SUBJECT_ACCENTS[1]
  if (s.includes('英语')) return SUBJECT_ACCENTS[2]
  if (s.includes('教育')) return SUBJECT_ACCENTS[3]
  if (s.includes('专业')) return SUBJECT_ACCENTS[4]
  if (s.includes('非考研')) return SUBJECT_ACCENTS[6]
  if (s.includes('其他')) return SUBJECT_ACCENTS[5]
  const idx = Math.abs(Number(seed || 0)) % SUBJECT_ACCENTS.length
  return SUBJECT_ACCENTS[idx]
}

function getSubjectGlyph(subjectName, title) {
  const s = String(subjectName || '').trim()
  if (s.includes('数学')) return '数'
  if (s.includes('英语')) return '英'
  if (s.includes('政治')) return '政'
  if (s.includes('教育')) return '教'
  if (s.includes('专业')) return '专'
  if (s) return s.slice(0, 1)
  return String(title || '资').replace(/^[【\[（(]+/, '').slice(0, 1) || '资'
}

function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const m = d.getMonth() + 1
  const day = String(d.getDate()).padStart(2, '0')
  return `${m}-${day}`
}

Page({
  data: {
    subjects: [],
    categories: [],
    notices: [],
    activeNoticeIndex: 0,
    pinnedList: [],
    activePinnedIndex: 0,
    list: [],
    activeSubjectId: '',
    activeCategoryId: '',
    keyword: '',
    submittedKeyword: '',
    page: 1,
    pageSize: 12,
    total: 0,
    hasMore: true,
    loading: false,
    loadingMore: false,
    supportOpen: false,
    feedbackOpen: false,
    support: {
      wechatId: '',
      qrcodeUrl: '',
      officialAccount: '猴子考研',
      email: 'monkeys.xu@qq.com',
      tip: '遇到网盘失效、缺资料或合作咨询，欢迎随时联系客服。'
    },
    feedbackTypes: FEEDBACK_TYPES,
    feedbackType: 6,
    feedbackContent: '',
    feedbackContact: '',
    submittingFeedback: false
  },

  async onLoad() {
    reportVisit({ eventType: 'page_view', pagePath: 'pages/home/home' })
    const [subjects, notices] = await Promise.all([
      getSubjects().catch(() => []),
      getNotices().catch(() => [])
    ])
    this.setData({ subjects, notices })
    await Promise.all([this.loadPinned(), this.loadMaterials(true)])
  },

  async onPullDownRefresh() {
    try {
      const notices = await getNotices().catch(() => this.data.notices)
      this.setData({ notices })
      await Promise.all([this.loadPinned(), this.loadMaterials(true)])
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  async onReachBottom() {
    if (!this.data.hasMore || this.data.loadingMore) return
    await this.loadMaterials(false)
  },

  async loadPinned() {
    try {
      const res = await getMaterials({
        subjectId: this.data.activeSubjectId,
        isTop: 1,
        page: 1,
        pageSize: 10
      })
      const pinnedList = (res.list || []).map((item) => {
        const accent = getAccent(item.subjectId, item.subjectName)
        return {
          ...item,
          accentBar: accent.bar,
          accentSoft: accent.soft,
          accentBorder: accent.border,
          accentText: accent.text
        }
      })
      this.setData({ pinnedList, activePinnedIndex: 0 })
    } catch (e) {
      this.setData({ pinnedList: [], activePinnedIndex: 0 })
    }
  },

  async loadMaterials(refresh = true) {
    const nextPage = refresh ? 1 : this.data.page + 1
    if (refresh) {
      this.setData({ loading: true })
    } else {
      this.setData({ loadingMore: true })
    }

    const seq = (this._seq || 0) + 1
    this._seq = seq

    try {
      const shouldExcludeTop = !this.data.submittedKeyword && !this.data.activeCategoryId
      const res = await getMaterials({
        subjectId: this.data.activeSubjectId,
        categoryId: this.data.activeCategoryId,
        isTop: shouldExcludeTop ? 0 : '',
        keyword: this.data.submittedKeyword,
        page: nextPage,
        pageSize: this.data.pageSize
      })
      if (seq !== this._seq) return

      const formatted = (res.list || []).map((item) => {
        const accent = getAccent(item.subjectId, item.subjectName)
        return {
          ...item,
          coverUrl: resolveAssetUrl(item.coverImage),
          glyph: getSubjectGlyph(item.subjectName, item.title),
          accentSoft: accent.soft,
          accentBorder: accent.border,
          accentText: accent.text,
          dateLabel: formatDate(item.createTime)
        }
      })
      const merged = refresh ? formatted : this.data.list.concat(formatted)
      this.setData({
        list: merged,
        page: nextPage,
        total: res.total || 0,
        hasMore: merged.length < (res.total || 0)
      })
    } catch (err) {
      wx.showToast({ title: '加载失败，请下拉重试', icon: 'none' })
    } finally {
      if (seq === this._seq) {
        this.setData({ loading: false, loadingMore: false })
      }
    }
  },

  onNoticeChange(e) {
    this.setData({ activeNoticeIndex: e.detail.current || 0 })
  },

  onPinnedChange(e) {
    this.setData({ activePinnedIndex: e.detail.current || 0 })
  },

  onSearchInput(e) {
    this.setData({ keyword: e.detail.value })
  },

  async onSearchConfirm() {
    const kw = (this.data.keyword || '').trim()
    this.setData({ submittedKeyword: kw })
    if (kw) {
      reportVisit({ eventType: 'search', pagePath: `pages/home/home?q=${kw}` })
    }
    await this.loadMaterials(true)
  },

  async onClearSearch() {
    this.setData({ keyword: '', submittedKeyword: '' })
    await Promise.all([this.loadPinned(), this.loadMaterials(true)])
  },

  async onSubjectTap(e) {
    const id = e.currentTarget.dataset.id || ''
    if (String(id) === String(this.data.activeSubjectId)) return
    this.setData({
      activeSubjectId: id,
      activeCategoryId: '',
      categories: []
    })
    if (id) {
      const categories = await getCategories(id).catch(() => [])
      this.setData({ categories })
    }
    await Promise.all([this.loadPinned(), this.loadMaterials(true)])
  },

  async onCategoryTap(e) {
    const id = e.currentTarget.dataset.id || ''
    if (String(id) === String(this.data.activeCategoryId)) return
    this.setData({ activeCategoryId: id })
    await this.loadMaterials(true)
  },

  onItemTap(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  },

  async onOpenSupport() {
    this.setData({ supportOpen: true })
    if (!this._supportLoaded) {
      this._supportLoaded = true
      const cfg = await getSupportConfig().catch(() => null)
      if (cfg) {
        this.setData({
          support: {
            ...cfg,
            qrcodeUrl: resolveAssetUrl(cfg.qrcodeUrl)
          }
        })
      }
    }
  },

  onCloseSupport() {
    this.setData({ supportOpen: false })
  },

  onPreviewQr() {
    const url = this.data.support.qrcodeUrl
    if (!url) return
    wx.previewImage({ urls: [url], current: url })
  },

  onCopyText(e) {
    const { value, label } = e.currentTarget.dataset
    if (!value) return
    wx.setClipboardData({
      data: value,
      success: () => wx.showToast({ title: `已复制${label || '内容'}`, icon: 'none' })
    })
  },

  onOpenFeedback() {
    this.setData({ supportOpen: false, feedbackOpen: true })
  },

  onCloseFeedback() {
    this.setData({ feedbackOpen: false })
  },

  onSelectFeedbackType(e) {
    this.setData({ feedbackType: Number(e.currentTarget.dataset.value) || 6 })
  },

  onFeedbackContentInput(e) {
    this.setData({ feedbackContent: e.detail.value })
  },

  onFeedbackContactInput(e) {
    this.setData({ feedbackContact: e.detail.value })
  },

  async onSubmitFeedback() {
    const content = (this.data.feedbackContent || '').trim()
    if (!content) {
      wx.showToast({ title: '请先描述问题或想要的资料', icon: 'none' })
      return
    }
    const typeObj = FEEDBACK_TYPES.find((t) => t.value === this.data.feedbackType) || FEEDBACK_TYPES[0]
    this.setData({ submittingFeedback: true })
    try {
      await submitFeedback({
        feedbackType: this.data.feedbackType,
        title: typeObj.label,
        content,
        contact: (this.data.feedbackContact || '').trim() || undefined
      })
      wx.showToast({ title: '反馈已提交，感谢支持', icon: 'success' })
      this.setData({
        feedbackOpen: false,
        feedbackContent: '',
        feedbackContact: ''
      })
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '提交失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submittingFeedback: false })
    }
  },

  noop() {},

  onShareAppMessage() {
    return { title: '猴哥星球 · 考研免费资料库' }
  },

  onShareTimeline() {
    return { title: '猴哥星球 · 考研免费资料库' }
  }
})
