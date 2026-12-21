const { BASE_URL } = require('./config.js')

function request(path, method = 'GET', data) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${BASE_URL}${path}`,
      method,
      data,
      header: { 'Content-Type': 'application/json' },
      success(res) {
        const body = res.data
        if (res.statusCode >= 200 && res.statusCode < 300 && body && body.code === 0) {
          resolve(body.data)
        } else {
          reject(new Error((body && body.message) || '请求失败'))
        }
      },
      fail(err) {
        reject(err)
      }
    })
  })
}

function resolveAssetUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return `${BASE_URL}${path.startsWith('/') ? path : '/' + path}`
}

function getSubjects() {
  return request('/api/v1/subjects')
}

function getCategories(subjectId) {
  const q = subjectId ? `?subjectId=${subjectId}` : ''
  return request(`/api/v1/categories${q}`)
}

function getNotices() {
  return request('/api/v1/notices')
}

function getSupportConfig() {
  return request('/api/v1/support')
}

function submitFeedback(payload) {
  return request('/api/v1/feedbacks', 'POST', {
    source: 'mp',
    ...payload
  })
}

function getMaterials(params = {}) {
  const parts = []
  Object.keys(params).forEach((k) => {
    const v = params[k]
    if (v !== undefined && v !== null && v !== '') {
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    }
  })
  const query = parts.length ? `?${parts.join('&')}` : ''
  return request(`/api/v1/materials${query}`)
}

function getMaterialDetail(id) {
  return request(`/api/v1/materials/${id}`)
}

function reportVisit(payload = {}) {
  if (!payload.eventType) return
  wx.request({
    url: `${BASE_URL}/api/v1/visits`,
    method: 'POST',
    header: { 'Content-Type': 'application/json' },
    data: {
      clientType: 'mini',
      ...payload
    },
    fail() {}
  })
}

module.exports = {
  resolveAssetUrl,
  getSubjects,
  getCategories,
  getNotices,
  getSupportConfig,
  submitFeedback,
  getMaterials,
  getMaterialDetail,
  reportVisit
}
