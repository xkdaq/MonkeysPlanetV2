import type { FastifyInstance } from 'fastify';
import type {
  FeedbackItemDTO,
  MaterialCategoryDTO,
  MaterialDetailDTO,
  MaterialSubjectDTO,
  StatsOverviewDTO,
} from '@mp/shared';
import { requireAdmin } from '../plugins/auth.js';
import { formatShanghaiDate, normalizeDateRange } from '../utils/date.js';
import { fail, ok, paginate } from '../utils/response.js';

/**
 * 本地演示模式路由（仅当 DEMO_MODE=true 时挂载，方便无 MySQL 连接时直接体验全端真实交互）
 */
const demoSubjects: MaterialSubjectDTO[] = [
  { id: 1, name: '考研政治', code: 'zhengzhi', sort: 40, status: 1, createTime: '2026-12-01T08:00:00Z', updateTime: '2026-12-01T08:00:00Z' },
  { id: 2, name: '333教育综合', code: 'edu333', sort: 30, status: 1, createTime: '2026-12-01T08:00:00Z', updateTime: '2026-12-01T08:00:00Z' },
  { id: 3, name: '考研英语', code: 'english', sort: 20, status: 1, createTime: '2026-12-01T08:00:00Z', updateTime: '2026-12-01T08:00:00Z' },
  { id: 4, name: '考研数学', code: 'math', sort: 10, status: 1, createTime: '2026-12-01T08:00:00Z', updateTime: '2026-12-01T08:00:00Z' },
];

const demoCategories: MaterialCategoryDTO[] = [
  { id: 11, subjectId: 1, subjectName: '考研政治', name: '真题习题', code: 'zz_exam', sort: 30, status: 1, createTime: null, updateTime: null },
  { id: 12, subjectId: 1, subjectName: '考研政治', name: '思维导图', code: 'zz_map', sort: 20, status: 1, createTime: null, updateTime: null },
  { id: 13, subjectId: 1, subjectName: '考研政治', name: '冲刺背诵', code: 'zz_recite', sort: 10, status: 1, createTime: null, updateTime: null },
  { id: 21, subjectId: 2, subjectName: '333教育综合', name: '背诵手册', code: 'e333_recite', sort: 20, status: 1, createTime: null, updateTime: null },
  { id: 22, subjectId: 2, subjectName: '333教育综合', name: '框架真题', code: 'e333_exam', sort: 10, status: 1, createTime: null, updateTime: null },
  { id: 31, subjectId: 3, subjectName: '考研英语', name: '阅读手译', code: 'en_read', sort: 20, status: 1, createTime: null, updateTime: null },
  { id: 32, subjectId: 3, subjectName: '考研英语', name: '作文模板', code: 'en_write', sort: 10, status: 1, createTime: null, updateTime: null },
  { id: 41, subjectId: 4, subjectName: '考研数学', name: '公式汇总', code: 'ma_formula', sort: 20, status: 1, createTime: null, updateTime: null },
];

const demoMaterials: MaterialDetailDTO[] = [
  // 5 条置顶资料，展示上方「置顶精选」横向滚动效果
  {
    id: 101,
    title: '2027 考研政治肖秀荣 1000 题精刷版 + 高频考点思维导图全套',
    coverImage: null,
    subjectId: 1,
    subjectName: '考研政治',
    categoryId: 11,
    categoryName: '真题习题',
    tags: ['真题习题'],
    hasBaidu: true,
    hasQuark: true,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemo2027ZhengZhi',
    baiduCode: 'hg88',
    quarkUrl: 'https://pan.quark.cn/s/demo2027zz',
    quarkCode: 'MK27',
    linkRemark: '含 2027 最新修订勘误表，建议先转存到自己网盘防止链接失效。',
    content: '本套资料按马原、毛中特、史纲、思修法基四大模块重新排版，支持 GoodNotes / Notability 直接导入手写批注，附带近十年真题高频陷阱整理与一页纸速记图。',
    isTop: 1,
    sort: 100,
    status: 1,
    createTime: '2026-12-21T02:00:00Z',
    updateTime: '2026-12-21T02:00:00Z',
  },
  {
    id: 102,
    title: '333 教育综合 2027 新大纲核心背诵手册（教原/中教/外教/教心四科合订）',
    coverImage: null,
    subjectId: 2,
    subjectName: '333教育综合',
    categoryId: 21,
    categoryName: '背诵手册',
    tags: ['背诵手册'],
    hasBaidu: true,
    hasQuark: true,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemo333Recite',
    baiduCode: '333a',
    quarkUrl: 'https://pan.quark.cn/s/demo333recite',
    quarkCode: 'EDU3',
    linkRemark: '已按全国统考最新框架重新编号，可直接 A4 双面打印装订。',
    content: '精选高频可考大题 86 道，每道题附带「关键词记忆口诀 + 答题采分点拆分 + 真题溯源」，适合一轮理解与冲刺背诵。',
    isTop: 1,
    sort: 95,
    status: 1,
    createTime: '2026-12-20T12:00:00Z',
    updateTime: '2026-12-20T12:00:00Z',
  },
  {
    id: 103,
    title: '考研英语一/二 2010–2026 历年阅读真题手译本 + 长难句逐句拆解 PDF',
    coverImage: null,
    subjectId: 3,
    subjectName: '考研英语',
    categoryId: 31,
    categoryName: '阅读手译',
    tags: ['阅读手译'],
    hasBaidu: true,
    hasQuark: false,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemoEnglishRead',
    baiduCode: 'eng1',
    quarkUrl: null,
    quarkCode: null,
    linkRemark: '逐句标注核心词汇与语法结构，适合早读精翻。',
    content: '涵盖英语一与英语二全套近 17 年阅读真题原文、逐词释义、选项干扰项类型复盘，双栏留白方便批注。',
    isTop: 1,
    sort: 90,
    status: 1,
    createTime: '2026-12-19T08:00:00Z',
    updateTime: '2026-12-19T08:00:00Z',
  },
  {
    id: 104,
    title: '考研数学高数 / 线代 / 概率论核心公式速查手册（高清矢量打印版）',
    coverImage: null,
    subjectId: 4,
    subjectName: '考研数学',
    categoryId: 41,
    categoryName: '公式汇总',
    tags: ['公式汇总'],
    hasBaidu: false,
    hasQuark: true,
    baiduUrl: null,
    baiduCode: null,
    quarkUrl: 'https://pan.quark.cn/s/demomathformula',
    quarkCode: 'MATH',
    linkRemark: '矢量 PDF 放大不模糊，建议 A4 彩印随身翻看。',
    content: '覆盖极限、一元微积分、多元微积分、级数、线性代数、概率论全部高频公式与典型反例清单。',
    isTop: 1,
    sort: 85,
    status: 1,
    createTime: '2026-12-18T08:00:00Z',
    updateTime: '2026-12-18T08:00:00Z',
  },
  {
    id: 105,
    title: '2027 考研政治腿姐冲刺背诵带背音频 + 考点精缩 30 页讲义',
    coverImage: null,
    subjectId: 1,
    subjectName: '考研政治',
    categoryId: 13,
    categoryName: '冲刺背诵',
    tags: ['冲刺背诵'],
    hasBaidu: true,
    hasQuark: true,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemoTuijie',
    baiduCode: 'tj27',
    quarkUrl: 'https://pan.quark.cn/s/demotuijie27',
    quarkCode: 'TJ27',
    linkRemark: '含音频 + PDF 讲义，建议先转存。',
    content: '碎片时间磨耳朵专用，配套讲义标注了选择题常见干扰说法与分析题万能逻辑链。',
    isTop: 1,
    sort: 80,
    status: 1,
    createTime: '2026-12-17T08:00:00Z',
    updateTime: '2026-12-17T08:00:00Z',
  },
  // 普通资源列表
  {
    id: 201,
    title: '马原哲学原理关系图谱 + 历年分析题高频原理汇总表',
    coverImage: null,
    subjectId: 1,
    subjectName: '考研政治',
    categoryId: 12,
    categoryName: '思维导图',
    tags: ['思维导图'],
    hasBaidu: true,
    hasQuark: true,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemoMayuanMap',
    baiduCode: 'my01',
    quarkUrl: 'https://pan.quark.cn/s/demomayuan',
    quarkCode: null,
    linkRemark: null,
    content: '将唯物论、辩证法、认识论、唯物史观浓缩为 4 张高清 XMind 导图与 PDF 打印版。',
    isTop: 0,
    sort: 50,
    status: 1,
    createTime: '2026-12-20T06:00:00Z',
    updateTime: '2026-12-20T06:00:00Z',
  },
  {
    id: 202,
    title: '333 中国教育史时间轴人物事件一页通（孔孟到陶行知全梳理）',
    coverImage: null,
    subjectId: 2,
    subjectName: '333教育综合',
    categoryId: 22,
    categoryName: '框架真题',
    tags: ['框架真题'],
    hasBaidu: true,
    hasQuark: false,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemoZhongjiao',
    baiduCode: 'zj33',
    quarkUrl: null,
    quarkCode: null,
    linkRemark: '按朝代横向对比官学/私学/书院演变。',
    content: '一页理清中教史全部高频人物思想与制度变迁，附带近 10 年真题出题频次标星。',
    isTop: 0,
    sort: 45,
    status: 1,
    createTime: '2026-12-19T05:00:00Z',
    updateTime: '2026-12-19T05:00:00Z',
  },
  {
    id: 203,
    title: '考研英语大小作文高分功能句 + 18 类图表与书信通用模板',
    coverImage: null,
    subjectId: 3,
    subjectName: '考研英语',
    categoryId: 32,
    categoryName: '作文模板',
    tags: ['作文模板'],
    hasBaidu: true,
    hasQuark: true,
    baiduUrl: 'https://pan.baidu.com/s/1xMpDemoWriting',
    baiduCode: 'wr27',
    quarkUrl: 'https://pan.quark.cn/s/demowriting',
    quarkCode: 'WR27',
    linkRemark: '提供基础版与进阶替换表达，防雷同。',
    content: '包含建议信、邀请信、通知、柱状图、折线图、漫画寓意等全部常考题材的高分句型库。',
    isTop: 0,
    sort: 40,
    status: 1,
    createTime: '2026-12-18T05:00:00Z',
    updateTime: '2026-12-18T05:00:00Z',
  },
  {
    id: 204,
    title: '高数中值定理证明题 12 种常见辅助函数构造套路精讲',
    coverImage: null,
    subjectId: 4,
    subjectName: '考研数学',
    categoryId: 41,
    categoryName: '公式汇总',
    tags: ['公式汇总'],
    hasBaidu: false,
    hasQuark: true,
    baiduUrl: null,
    baiduCode: null,
    quarkUrl: 'https://pan.quark.cn/s/demomathproof',
    quarkCode: 'MP09',
    linkRemark: null,
    content: '总结罗尔、拉格朗日、柯西、泰勒中值定理的典型题眼识别与构造技巧，配 24 道经典母题。',
    isTop: 0,
    sort: 35,
    status: 1,
    createTime: '2026-12-16T05:00:00Z',
    updateTime: '2026-12-16T05:00:00Z',
  },
];

export async function registerDemoRoutes(app: FastifyInstance): Promise<void> {
  let demoNoticeId = 3;
  const demoNotices = [
    { id: 1, content: '防走丢 · 关注公众号「猴子考研」', sort: 100, status: 1, createTime: '2026-12-21T08:00:00Z', updateTime: '2026-12-21T08:00:00Z' },
    { id: 2, content: '27 考研数学/英语/政治最新冲刺资料已全部更新，建议先转存网盘', sort: 90, status: 1, createTime: '2026-12-21T08:05:00Z', updateTime: '2026-12-21T08:05:00Z' },
  ];

  const demoSupport = {
    wechatId: 'monkeys_helper',
    qrcodeUrl: '',
    officialAccount: '猴子考研',
    email: 'monkeys.xu@qq.com',
    tip: '遇到网盘失效、缺资料或合作咨询，欢迎随时联系客服。',
  };
  let demoFeedbackId = 3;
  const demoFeedbacks: FeedbackItemDTO[] = [
    {
      id: 1,
      userId: null,
      nickname: 'H5访客',
      contact: 'wx_demo01',
      feedbackType: 6,
      source: 'h5',
      title: '链接失效',
      content: '27考研英语阅读手译本百度网盘提示失效，麻烦补一下链接~',
      images: null,
      status: 0,
      handleRemark: null,
      handleTime: null,
      createTime: '2026-12-21T06:00:00Z',
    },
    {
      id: 2,
      userId: null,
      nickname: 'H5访客',
      contact: null,
      feedbackType: 5,
      source: 'h5',
      title: '求资料',
      content: '想要 333 教育心理学冲刺背诵口诀 PDF',
      images: null,
      status: 2,
      handleRemark: '已整理上传到 333 分类',
      handleTime: '2026-12-20T10:00:00Z',
      createTime: '2026-12-20T08:00:00Z',
    },
  ];

  // ===== C 端公开接口 =====
  app.get('/api/v1/support', async () => ok(demoSupport));
  app.post('/api/v1/feedbacks', async (req) => {
    const body = req.body as { feedbackType?: number; title?: string; content?: string; contact?: string };
    const item = {
      id: demoFeedbackId++,
      userId: null,
      nickname: 'H5访客',
      contact: body.contact || null,
      feedbackType: Number(body.feedbackType) || 4,
      source: 'h5',
      title: body.title || '反馈',
      content: String(body.content || ''),
      images: null,
      status: 0,
      handleRemark: null,
      handleTime: null,
      createTime: new Date().toISOString(),
    };
    demoFeedbacks.unshift(item);
    return ok({ id: item.id }, '反馈已提交');
  });
  app.get('/api/v1/notices', async () =>
    ok(demoNotices.filter((n) => n.status === 1).sort((a, b) => b.sort - a.sort || b.id - a.id)),
  );
  app.get('/api/v1/notice', async () => {
    const active = demoNotices.filter((n) => n.status === 1).sort((a, b) => b.sort - a.sort || b.id - a.id);
    return ok({ enabled: active.length > 0, content: active[0]?.content || '' });
  });
  app.get('/api/v1/subjects', async () => ok(demoSubjects));

  app.get('/api/v1/categories', async (req) => {
    const q = req.query as { subjectId?: string };
    const sid = q.subjectId ? Number(q.subjectId) : undefined;
    return ok(sid ? demoCategories.filter((c) => c.subjectId === sid) : demoCategories);
  });

  app.get('/api/v1/materials', async (req) => {
    const q = req.query as {
      subjectId?: string;
      categoryId?: string;
      isTop?: string;
      keyword?: string;
      page?: string;
      pageSize?: string;
    };
    const page = Math.max(1, Number(q.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(q.pageSize) || 12));
    const filtered = demoMaterials.filter((m) => {
      if (m.status !== 1) return false;
      if (q.subjectId && m.subjectId !== Number(q.subjectId)) return false;
      if (q.categoryId && m.categoryId !== Number(q.categoryId)) return false;
      if (q.isTop !== undefined && q.isTop !== '' && m.isTop !== Number(q.isTop)) return false;
      if (q.keyword?.trim()) {
        const kw = q.keyword.trim().toLowerCase();
        return (
          m.title.toLowerCase().includes(kw) ||
          (m.subjectName || '').toLowerCase().includes(kw) ||
          (m.categoryName || '').toLowerCase().includes(kw)
        );
      }
      return true;
    });
    const slice = filtered
      .slice((page - 1) * pageSize, page * pageSize)
      .map(({ content: _c, baiduUrl: _b, baiduCode: _bc, quarkUrl: _q, quarkCode: _qc, linkRemark: _r, ...rest }) => rest);
    return paginate(slice, filtered.length, page, pageSize);
  });

  app.get('/api/v1/materials/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const hit = demoMaterials.find((m) => m.id === id && m.status === 1);
    if (!hit) return reply.code(404).send(fail('资料不存在或已下架', 404));
    return ok(hit);
  });

  app.post('/api/v1/visits', async () => ok({ recorded: true }));

  // ===== 管理台演示接口 =====
  app.post('/api/admin/auth/login', async (req, reply) => {
    const body = req.body as { username?: string; password?: string };
    if (body.username !== 'admin' || body.password !== 'admin123456') {
      return reply.code(401).send(fail('演示模式请使用 admin / admin123456 登录', 401));
    }
    const token = app.jwt.sign({ sub: 1, username: 'admin' });
    return ok({
      token,
      user: { id: 1, username: 'admin', nickname: '管理员（演示模式）', lastLoginAt: new Date().toISOString() },
    });
  });

  app.get('/api/admin/auth/me', { preHandler: [requireAdmin] }, async () =>
    ok({ id: 1, username: 'admin', nickname: '管理员（演示模式）', lastLoginAt: new Date().toISOString() }),
  );

  app.get('/api/admin/subjects', { preHandler: [requireAdmin] }, async () => ok(demoSubjects));
  app.get('/api/admin/notices', { preHandler: [requireAdmin] }, async () =>
    ok([...demoNotices].sort((a, b) => b.sort - a.sort || b.id - a.id)),
  );
  app.post('/api/admin/notices', { preHandler: [requireAdmin] }, async (req) => {
    const body = req.body as { content?: string; sort?: number; status?: number };
    const item = {
      id: demoNoticeId++,
      content: String(body.content || '').trim(),
      sort: Number(body.sort) || 0,
      status: body.status === 0 ? 0 : 1,
      createTime: new Date().toISOString(),
      updateTime: new Date().toISOString(),
    };
    demoNotices.push(item);
    return ok({ id: item.id }, '公告创建成功');
  });
  app.put('/api/admin/notices/:id', { preHandler: [requireAdmin] }, async (req) => {
    const id = Number((req.params as { id: string }).id);
    const body = req.body as { content?: string; sort?: number; status?: number };
    const hit = demoNotices.find((n) => n.id === id);
    if (hit) {
      if (body.content !== undefined) hit.content = String(body.content).trim();
      if (body.sort !== undefined) hit.sort = Number(body.sort) || 0;
      if (body.status !== undefined) hit.status = body.status === 0 ? 0 : 1;
    }
    return ok(null, '公告已更新');
  });
  app.patch('/api/admin/notices/:id/status', { preHandler: [requireAdmin] }, async (req) => {
    const id = Number((req.params as { id: string }).id);
    const body = req.body as { sort?: number; status?: number };
    const hit = demoNotices.find((n) => n.id === id);
    if (hit) {
      if (body.sort !== undefined) hit.sort = Number(body.sort) || 0;
      if (body.status !== undefined) hit.status = body.status === 0 ? 0 : 1;
    }
    return ok(null, '更新成功');
  });
  app.delete('/api/admin/notices/:id', { preHandler: [requireAdmin] }, async (req) => {
    const id = Number((req.params as { id: string }).id);
    const idx = demoNotices.findIndex((n) => n.id === id);
    if (idx >= 0) demoNotices.splice(idx, 1);
    return ok(null, '公告已删除');
  });
  app.get('/api/admin/feedbacks', { preHandler: [requireAdmin] }, async () => ({
    ...paginate(demoFeedbacks, demoFeedbacks.length, 1, 15),
    data: {
      list: demoFeedbacks,
      total: demoFeedbacks.length,
      page: 1,
      pageSize: 15,
      totalPages: 1,
      pendingCount: demoFeedbacks.filter((f) => f.status === 0).length,
    },
  }));
  app.put('/api/admin/feedbacks/:id/handle', { preHandler: [requireAdmin] }, async (req) => {
    const id = Number((req.params as { id: string }).id);
    const body = req.body as { status?: number; handleRemark?: string };
    const hit = demoFeedbacks.find((f) => f.id === id);
    if (hit) {
      if (body.status !== undefined) hit.status = body.status;
      hit.handleRemark = body.handleRemark ?? null;
      hit.handleTime = new Date().toISOString();
    }
    return ok(null, '反馈状态已更新');
  });
  app.delete('/api/admin/feedbacks/:id', { preHandler: [requireAdmin] }, async (req) => {
    const id = Number((req.params as { id: string }).id);
    const idx = demoFeedbacks.findIndex((f) => f.id === id);
    if (idx >= 0) demoFeedbacks.splice(idx, 1);
    return ok(null, '反馈已删除');
  });
  app.get('/api/admin/support', { preHandler: [requireAdmin] }, async () => ok(demoSupport));
  app.put('/api/admin/support', { preHandler: [requireAdmin] }, async (req) => {
    Object.assign(demoSupport, req.body || {});
    return ok(demoSupport, '客服配置已保存');
  });
  app.get('/api/admin/categories', { preHandler: [requireAdmin] }, async () => ok(demoCategories));

  app.get('/api/admin/materials', { preHandler: [requireAdmin] }, async () =>
    paginate(demoMaterials, demoMaterials.length, 1, 50),
  );

  app.get('/api/admin/materials/:id', { preHandler: [requireAdmin] }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const hit = demoMaterials.find((m) => m.id === id);
    if (!hit) return reply.code(404).send(fail('资料不存在', 404));
    return ok(hit);
  });

  app.patch('/api/admin/materials/:id/status', { preHandler: [requireAdmin] }, async (req) => {
    const id = Number((req.params as { id: string }).id);
    const body = req.body as { status?: number; isTop?: number };
    const hit = demoMaterials.find((m) => m.id === id);
    if (hit) {
      if (body.status !== undefined) hit.status = body.status;
      if (body.isTop !== undefined) hit.isTop = body.isTop;
    }
    return ok(null, '演示数据已更新');
  });

  app.get('/api/admin/stats/overview', { preHandler: [requireAdmin] }, async (req) => {
    const q = req.query as { startDate?: string; endDate?: string; clientType?: 'all' | 'h5' | 'mini' };
    const range = normalizeDateRange(q.startDate, q.endDate, 7);
    const payload: StatsOverviewDTO = {
      startDate: range.startDate,
      endDate: range.endDate,
      clientType: q.clientType || 'all',
      kpi: {
        pv: { value: 18420, previousValue: 15550, changeRate: 18.5 },
        uv: { value: 4612, previousValue: 4085, changeRate: 12.9 },
        detailView: { value: 9380, previousValue: 7740, changeRate: 21.2 },
        panClick: { value: 6418, previousValue: 5150, changeRate: 24.6 },
        baiduClick: { value: 3722, previousValue: 3010, changeRate: 23.7 },
        quarkClick: { value: 2696, previousValue: 2140, changeRate: 26.0 },
        conversionRate: 68.4,
      },
      clientBreakdown: [
        { clientType: 'h5', pv: 11790, uv: 3040, detailView: 6120, panClick: 4310 },
        { clientType: 'mini', pv: 6630, uv: 1572, detailView: 3260, panClick: 2108 },
      ],
      trend: range.dates.map((date, idx) => ({
        date,
        pv: 2100 + idx * 180 + (idx % 2) * 240,
        uv: 540 + idx * 38,
        detailView: 1100 + idx * 95,
        panClick: 740 + idx * 68,
      })),
      hourly: Array.from({ length: 24 }, (_, h) => ({
        hour: `${String(h).padStart(2, '0')}:00`,
        pv: h < 7 ? 20 + h * 5 : h >= 19 && h <= 22 ? 360 + (h - 19) * 35 : 180 + (h % 5) * 32,
        uv: h < 7 ? 10 + h * 2 : 90 + (h % 6) * 24,
      })),
      topMaterials: demoMaterials.slice(0, 6).map((m, idx) => ({
        materialId: m.id,
        materialTitle: m.title,
        detailView: 1850 - idx * 210,
        baiduClick: 780 - idx * 90,
        quarkClick: 510 - idx * 65,
        panClick: 1290 - idx * 155,
        conversionRate: Number((((1290 - idx * 155) / (1850 - idx * 210)) * 100).toFixed(1)),
      })),
    };
    void formatShanghaiDate;
    return ok(payload);
  });
}
