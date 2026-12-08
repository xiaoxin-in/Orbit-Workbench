export const ROLE_FAMILIES = [
  {
    name: "后端开发",
    category: "技术研发",
    evidenceFocus: "亲自设计与实现的服务模块、数据库表结构与索引、接口契约、并发/缓存处理及测试验证记录",
    probeFocus: "为什么选这套存储或架构方案、异常边界与幂等怎么处理、性能瓶颈如何复现和定位",
    pitfall: "避免把项目整体功能当成个人全部产出，避免没有压测依据就声称高并发性能提升",
    coreSkills: ["Java", "Go", "Python", "SQL", "Redis", "Docker", "Linux", "Git", "API 开发", "自动化测试"],
    softSkills: ["工程排查思路", "模块边界意识", "团队协作", "学习与复盘能力"],
    questionTypes: ["计算机基础（网络/OS/数据库）", "项目架构与异常排查深挖", "数据结构与算法思路", "接口与表结构设计题"],
  },
  {
    name: "前端开发",
    category: "技术研发",
    evidenceFocus: "独立交付的复杂交互组件、状态管理方案、构建打包或首屏性能优化前后对比、跨端兼容处理",
    probeFocus: "状态流转为什么这样拆分、渲染卡顿或包体积如何量化定位、可访问性与异常兜底如何保障",
    pitfall: "避免只罗列框架名字而不谈解决的具体交互或工程问题",
    coreSkills: ["TypeScript", "JavaScript", "React", "Vue", "HTML/CSS", "Node.js", "Vite/Webpack", "Git", "前端性能优化"],
    softSkills: ["用户体验敏感度", "与产品/后端联调沟通", "代码规范与组件抽象"],
    questionTypes: ["JS/TS 与浏览器渲染原理", "框架状态与生命周期机制", "手写工具函数/组件设计", "项目性能优化深挖"],
  },
  {
    name: "AI 应用与 Agent 开发",
    category: "AI 与数据",
    evidenceFocus: "端到端可运行的智能体或 RAG 链路、工具调用容错机制、上下文管理以及基于评测集的量化基线对比",
    probeFocus: "为什么不用普通工作流而用 Agent、检索召回失败或工具超时如何兜底、Prompt/分块改动靠什么评测集验证",
    pitfall: "避免只调通一次 Demo 就当成稳定系统，避免没有测试样本就声称准确率提升",
    coreSkills: ["Python", "LLM 应用", "Agent 编排", "工具调用", "RAG", "向量检索", "Prompt 工程", "模型评测", "LangGraph", "MCP", "FastAPI"],
    softSkills: ["Badcase 归因分析", "工程落地闭环", "快速跟进前沿技术"],
    questionTypes: ["Agent 状态机与工具调用容错深挖", "RAG 切块/召回/重排调优", "Eval 评测体系设计", "后端异步接口与编程基础"],
  },
  {
    name: "算法工程",
    category: "AI 与数据",
    evidenceFocus: "数据清洗与特征/样本构建管线、模型训练或微调实验对比表、离线指标与线上推理耗时权衡",
    probeFocus: "基线模型是什么、特征或微调策略解决了哪类错例、过拟合与数据泄漏如何防范",
    pitfall: "避免直接照搬开源脚本跑通却讲不清损失函数、数据分布与消融实验结论",
    coreSkills: ["Python", "PyTorch", "模型微调", "机器学习基础", "数据结构与算法", "Linux", "模型评测", "SQL"],
    softSkills: ["实验严谨性", "数学与直觉表达", "论文与方案复现能力"],
    questionTypes: ["模型原理与损失函数推导", "项目消融实验与 Badcase 深挖", "算法编程题", "开放业务场景建模题"],
  },
  {
    name: "测试与测开",
    category: "技术研发",
    evidenceFocus: "系统化的测试用例矩阵、自动化测试脚本/框架、缺陷复现链路、接口压测报告或 CI 质量门禁",
    probeFocus: "边界与异常用例怎么覆盖、偶发 Bug 如何定位根因、自动化测试投入产出比如何衡量",
    pitfall: "避免把单纯的用例数量等同于质量提升",
    coreSkills: ["自动化测试", "Python", "Java", "SQL", "Linux", "接口测试", "性能压测", "Git", "Docker"],
    softSkills: ["严谨细致", "推动研发修复缺陷的沟通方式", "风险预判"],
    questionTypes: ["具体功能场景的测试用例设计", "线上偶发故障排查思路", "自动化脚本与数据库/网络基础"],
  },
  {
    name: "数据分析与商业分析",
    category: "AI 与数据",
    evidenceFocus: "明确的数据来源与指标口径说明、SQL/Python 清洗查询过程、异动拆解逻辑及支撑的具体业务动作",
    probeFocus: "重复与缺失值如何处理、相关性与因果性怎么区分、分析结论最终改变了什么业务决策",
    pitfall: "避免把跑出一张图表等同于完成业务分析，避免混淆相关变化与因果关系",
    coreSkills: ["SQL", "Python", "指标体系搭建", "A/B 实验分析", "统计学基础", "数据可视化", "Excel"],
    softSkills: ["金字塔结论先行表达", "口径严谨度", "业务同理心"],
    questionTypes: ["现场 SQL 编写（窗口函数/多表关联）", "核心指标异动下跌排查题", "A/B 实验样本与显著性判断", "分析报告深挖"],
  },
  {
    name: "产品经理",
    category: "产品与业务",
    evidenceFocus: "真实用户痛点调研记录、需求优先级取舍依据、流程图与 PRD/原型产物、上线或可用性验证结果",
    probeFocus: "哪条用户证据或数据让你修改了初版方案、舍弃了什么功能及代价、用什么指标衡量做对了",
    pitfall: "避免把画过原型图等同于解决了用户需求，避免把课堂展示等同于真实上线效果",
    coreSkills: ["需求调研与分析", "PRD 与原型设计", "产品方案取舍", "数据指标意识", "竞品拆解", "AI 能力边界理解"],
    softSkills: ["先结论后展开的结构化表达", "跨角色沟通推动", "用户同理心", "复盘反思"],
    questionTypes: ["简历项目需求取舍深挖", "常用产品优缺点与功能设计拆解", "给定业务目标从零设计方案", "核心指标定义题"],
  },
  {
    name: "互联网运营",
    category: "产品与业务",
    evidenceFocus: "目标人群分层、触达渠道与活动/内容 SOP 执行、转化漏斗各环节数据及针对流失点的迭代动作",
    probeFocus: "为什么选这个渠道和钩子、哪个漏斗环节流失最严重、做了什么低成本调整拿到验证",
    pitfall: "避免把发帖数量直接等同于增长成果，避免把整个团队的曝光/报名量全算在个人头上",
    coreSkills: ["活动与内容策划", "转化漏斗复盘", "用户分层与访谈", "文案与钩子设计", "基础数据分析", "跨部门资源协调"],
    softSkills: ["强执行力与结果导向", "网感与用户敏感度", "多线程抗压协调"],
    questionTypes: ["过往活动/账号增长经历深挖", "给定冷启动目标设计运营方案", "某项活跃/转化指标下滑排查"],
  },
];

export const DEFAULT_DIRECTIONS = ROLE_FAMILIES.map((r) => r.name);

export function getRolePlaybook(direction = "") {
  const clean = direction.trim().toLowerCase();
  const exact = ROLE_FAMILIES.find(
    (r) => r.name.toLowerCase() === clean || clean.includes(r.name.toLowerCase()) || r.name.toLowerCase().includes(clean)
  );
  if (exact) return exact;
  return {
    name: direction || "通用实习岗位",
    category: "自定义方向",
    evidenceFocus: "按目标 JD 日常核心职责倒推的可验证交付物、个人具体执行动作、关键判断依据与实际结果",
    probeFocus: "当时为什么选择该做法、遇到什么阻碍如何解决、区分团队成果与本人贡献",
    pitfall: "避免只罗列岗位职责而不写个人具体动作与可核验的产物证据",
    coreSkills: [],
    softSkills: ["逻辑结构化表达", "快速上手能力", "主动性与责任心", "复盘改进意识"],
    questionTypes: ["核心经历真实性与细节深挖", "岗位典型业务情境应对题", "专业工具与方法论考察", "求职动机与协作沟通"],
  };
}

export const INTERVIEW_ROUNDS = {
  业务一面: {
    label: "业务一面",
    focus: "核实简历经历真实性、本人负责的具体细节，以及岗位必需的基础硬技能是否扎实、能否快速上手实习工作",
    defaultQuestions: 5,
    maxFollowUpsPerQuestion: 2,
    interviewerRole: "一线业务骨干 / 实习导师",
  },
  业务二面: {
    label: "业务二面",
    focus: "深挖主经历中的方案取舍与备选对比、改变条件后的举一反三能力、复杂边界问题拆解与质量意识",
    defaultQuestions: 4,
    maxFollowUpsPerQuestion: 3,
    interviewerRole: "资深工程师 / 业务小组负责人",
  },
  主管终面: {
    label: "主管终面",
    focus: "评估全局业务理解、学习成长速度、遇到挫折时的复盘深度、团队协作分歧处理与长期潜力",
    defaultQuestions: 4,
    maxFollowUpsPerQuestion: 2,
    interviewerRole: "部门主管 / 业务 Leader",
  },
  "HR 面": {
    label: "HR 面",
    focus: "确认求职动机、城市意向、最快到岗时间、每周可出勤天数与连续实习月数、抗压稳定性及手头流程情况",
    defaultQuestions: 4,
    maxFollowUpsPerQuestion: 1,
    interviewerRole: "校招 HRBP",
  },
};

export const RESUME_THEMES = [
  { id: "navy", name: "墨蓝商务", desc: "默认推荐 · 稳重干练，校招全岗位通用", accent: "#1e3a5f" },
  { id: "classic", name: "经典单栏", desc: "极简黑白 · ATS 解析最友好，研发大厂首选", accent: "#18181b" },
  { id: "cobalt", name: "钴蓝边栏", desc: "现代明快 · 强化核心技能栈与量化成果", accent: "#2563eb" },
  { id: "cinnabar", name: "朱砂时间轴", desc: "温润朱红 · 时间脉络清晰，适合产品/运营/综合岗", accent: "#b91c1c" },
  { id: "pine", name: "松绿成果版", desc: "沉稳松绿 · 突出项目交付产物与指标改进", accent: "#166534" },
  { id: "paper", name: "暖纸书刊", desc: "雅致人文 · 适合策略、研究、咨询与跨行业岗位", accent: "#78350f" },
];

export const TRUTHFULNESS_RULES = `
【不可逾越的真实性红线（GetOffer Truthfulness Guardrails）】
1. 只使用用户「真实经历库」「项目记录」或本轮输入中明确陈述的事实，绝不把 JD 上的要求直接当成候选人已经做过的经历。
2. 严禁夸大角色或熟练度：不把“参与/协助”改成“主导/独立负责”，不把“了解/课堂用过”改成“精通”，不把课程练习或模拟补练包装成真实企业上线项目。
3. 严禁编造任何数字、百分比、用户量、QPS 或准确率。如果某条经历缺少量化结果或关键证据，必须输出醒目的占位标记，格式为：[待补：说明需要核实或补充测试的具体数据/事实]，让用户补充或去项目工坊实测拿到真实数据。
4. 可以用目标岗位的专业术语“翻译”同一件真实做过的事（可迁移能力翻译），但每一句描述都必须能回指到候选人的真实动作。
`.trim();
