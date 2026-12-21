const {
  getMaterialDetail,
  submitFeedback,
  reportVisit,
  resolveAssetUrl
} = require('../../utils/api.js')

const FEEDBACK_TYPES = [
  { label: '链接失效', value: 6 },
  { label: '求资料', value: 5 },
  { label: '内容错误', value: 2 },
  { label: '功能建议', value: 1 },
  { label: '其他问题', value: 4 }
]

function normalizeRichHtml(raw) {
  if (!raw) return ''
  const isHtml = /<\/?[a-z][\s\S]*>/i.test(raw)
  const html = isHtml
    ? raw
    : raw
        .split(/\r?\n/)
        .map((line) => `<p>${line.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
        .join('')

  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(
      /(<img[^>]+src=["'])(\/profile\/upload\/[^"']+)(["'])/gi,
      (_m, p1, rel, p3) => `${p1}${resolveAssetUrl(rel)}${p3}`
    )
    .replace(/<img(?![^>]*style=)/gi, '<img style="max-width:100%;height:auto;border-radius:12px;display:block;margin:8px 0;"')
    .replace(
      /<img([^>]*?)style=(["'])([^"']*)\2/gi,
      '<img$1style=$2$3;max-width:100%;height:auto;border-radius:12px;display:block;margin:8px 0;$2'
    )
}

Page({
  data: {
    loading: true,
    detail: null,
    richHtml: '',
    feedbackOpen: false,
    feedbackTypes: FEEDBACK_TYPES,
    feedbackType: 6,
    feedbackContent: '',
    feedbackContact: '',
    submittingFeedback: false
  },

  async onLoad(options) {
    const id = Number(options.id)
    if (!id) {
      wx.showToast({ title: '参数错误', icon: 'none' })
      this.setData({ loading: false })
      return
    }
    try {
      const detail = await getMaterialDetail(id)
      const richHtml = normalizeRichHtml(detail.content || '')
      this.setData({ detail, richHtml, loading: false })
      wx.setNavigationBarTitle({ title: detail.title.slice(0, 14) })
      reportVisit({
        eventType: 'detail_view',
        materialId: detail.id,
        materialTitle: detail.title,
        pagePath: `pages/detail/detail?id=${detail.id}`
      })
    } catch (e) {
      this.setData({ loading: false })
      wx.showToast({ title: '资料不存在或已下架', icon: 'none' })
    }
  },

  onCopyCode(e) {
    const code = e.currentTarget.dataset.code
    if (!code) return
    wx.setClipboardData({
      data: code,
      success: () => wx.showToast({ title: `提取码 ${code} 已复制`, icon: 'none' })
    })
  },

  onCopyPan(e) {
    const { pan, url, code } = e.currentTarget.dataset
    const detail = this.data.detail
    if (detail && (pan === 'baidu' || pan === 'quark')) {
      reportVisit({
        eventType: `${pan}_click`,
        materialId: detail.id,
        materialTitle: detail.title,
        pagePath: `pages/detail/detail?id=${detail.id}`
      })
    }
    const text = code ? `${url} 提取码: ${code}` : url
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({
          title: '链接与提取码已复制',
          icon: 'success'
        })
      }
    })
  },

  onOpenFeedback() {
    const title = this.data.detail ? this.data.detail.title : ''
    this.setData({
      feedbackOpen: true,
      feedbackType: 6,
      feedbackContent: this.data.feedbackContent || (title ? `资料「${title}」链接异常：` : '')
    })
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
      wx.showToast({ title: '请先描述遇到的问题', icon: 'none' })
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
    const detail = this.data.detail
    return {
      title: (detail && detail.title) || '猴哥星球资料',
      path: detail ? `/pages/detail/detail?id=${detail.id}` : '/pages/home/home'
    }
  },

  onShareTimeline() {
    const detail = this.data.detail
    return {
      title: (detail && detail.title) || '猴哥星球资料',
      query: detail ? `id=${detail.id}` : ''
    }
  }
})
