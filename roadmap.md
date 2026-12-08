# 当前：画布状态同步全渠道通用（V16）
- [x] 画布图片/视频节点提交前预设任务编号，回复丢失后自动找回任务（A/B/C/Muse及图片通用）；上游取消按失败处理（A、C）；生成历史显示生成中/失败的图片任务。
- [x] 修复 Muse 视频任务无法保存（数据库来源限制缺D），新增迁移0032并同步新库安装文件。
- [x] 384项测试通过；临时账号零费用实测找回与失败原因显示；打包V16，附部署说明（含一段数据库更新）。

# 当前：部署说明与画布失败状态
- [x] 补齐部署说明；最终合并为V15安全包，deploy内附独立完整步骤，保留生产配置，不执行全量建库。
- [x] A/B画布按当前任务ID同步，避免前20条批量刷新遗漏；B失败待退款不再显示生成中、继续确认退款；同步异常不静默成功。375项检查通过，真实临时账号A/B零费用失败节点与历史显示通过，无运行错误；未获取生产真实任务响应，未付费生成，不改结算规则。

# 当前：新问题修复后再打安全更新包
- [x] 音频截取与视频转音频优先无重编码复制音轨，不支持时保留原兼容路径；裁切打开时预取原文件。真实画布12秒视频转音频1.19秒、MP3截取0.36秒出现新节点（不含上传完成耗时）；原素材不删，未测生产大文件或手机性能。
- [x] 生成视频顶部裁切/转音频、截帧、下载、放大共用素材操作；图片生成结果同步裁切/下载/放大，操作前按任务续期。发现并修复预取时续期重复刷新裁切地址导致metadata无法稳定加载；真实画布点击处理通过，临时零费用任务已删除。
- [x] 手机侧栏等明确横向手势松手后再打开，纵向/控制区不触发；三条横线固定屏幕左上。393px截图及手势验证：滑动中未弹窗、松手后打开且保持、纵向不打开。
- [x] 视频/图片创作保存账号隔离的本地二进制草稿，刷新恢复原素材、描述、选项与引用文档，完成上传保留原ID、未完成上传仅恢复素材上传不自动生成。真实三类上传完成→刷新：ID不变、预览恢复、描述保留；图片原图320×240及描述恢复。11文件46项相关回归通过，build OK；被用户停止的全站测试未重启。
- [x] 已打 `szsnine-update-v11-safe.zip`（396文件、CRC通过、逐文件与源代码一致），无环境变量文件、所有.example模板、依赖、构建产物或仓库元数据；附本轮无环境/数据库变更说明与保留配置更新步骤，新增媒体工具已锁定，安装使用npm ci --legacy-peer-deps。生产部署及实际大素材速度需服务器验收；此前被停止的全站测试未重启。

# 画布生成后再次编辑与统一历史
- [x] 图片/视频结果空白处点击重开编辑，居中视频播放键只播放；保留描述、引用文档、选项、连线与最新任务，成功后替换输出、旧任务留在历史；退出前等待完整保存。
- [x] 图片通过所属任务刷新地址（不限最新60条，遵守原48小时），休眠返回/加载失败可刷新；历史按视频任务/图片任务分类。临时账号实测过期图片恢复、两类点击编辑和立即退出重开后描述一致；各一次拦截付费请求的再次生成替换最新任务并保留旧历史，页面无错误。70文件352项回归通过；不改OBS上传、计费、数据库结构或环境变量，未实测生产那条任务、未付费生成、未重新打包。

# 画布休眠后视频预览恢复
- [x] 修复未播放就显示进度条、首帧加载失败黑屏以及休眠后短时链接恢复；只改共享视频显示，不改生成、计费、存储或环境变量。
- [x] 临时账号＋零费用完成任务＋真实640×360视频实测：首次预览、点击播放0.8秒（无弹窗）、一次404恢复、模拟31分钟休眠、刷新及项目重开均恢复已解码预览且未自动播放；手机预览正常，无页面错误。69个文件347项回归通过，build OK；临时任务已清理。未核验用户生产服务器那条黑屏视频，未付费生成，尚未重新打包。

# V10 视频播放安全更新包
- [x] 生成 `szsnine-update-v10-safe.zip`：399个源码/资源文件，CRC通过；含V10视频节点内播放修复及V9全部更新，附部署说明；排除.env、所有环境变量模板、依赖、构建产物与仓库元数据。69个测试文件344项通过、类型检查通过；无本轮数据库或环境变量变化。

# 画布视频节点内播放
- [x] 生成视频只在节点内播放，不打开预览弹窗；设置按钮上移避免遮住原生播放键，仅顶部“放大预览”打开弹窗，其他任务列表保持原行为。真实临时账号实测播放1.39秒、播放前后弹窗均为0、放大后弹窗与视频正常显示，无运行错误；未付费生成。

# 画布本地上传与隐形四角缩放
- [x] 去除四角可见方块，保留角部拉伸光标和拖动缩放。
- [x] 追加确认：用户指画布右键→上传图片；已复现远端请求等待时没有本地预览，并确认V7曾改为FormData远端暂存。
- [x] 改为原图本地立即预览、后台继续原二进制上传，显示真实进度；临时预览不保存、不当作可提交素材，远端URL持久化不变。
- [x] 临时测试账号实测右键上传：人为延迟请求5秒时，原图0.77秒显示，远端5.65秒接受；隐形角部拖动260→320px、刷新恢复远端图片通过；27项相关测试通过，build OK。仅改善显示等待，未测生产服务器真实传输速度，未改后端、OBS、数据库或计费。

# 按模型素材限制与四个创作入口统一
- [x] 移除网页、画布和外部API统一10MB及按渠道写死的音视频大小；仅执行当前模型明确提供的体积、格式、分辨率和时长限制，未知规则由上游响应决定。
- [x] 视频创作、图片创作、画布视频/图片节点、上传卡片、任务队列与历史共用校验和中文错误转换；保留上游具体数值并清理敏感信息。
- [x] 68个测试文件342项及类型检查通过；真实11MB图片验证画布二进制暂存、Muse零请求拦截、渠道A进入上传、图片页可选中，无运行错误、未付费生成。
- [x] 复核OBS、数据库、计费和生成供应商文件未改；生成 `szsnine-update-v8-model-limits-safe.zip`（383文件、CRC通过、无环境模板），附V8部署说明并准备提交。

# 参考素材二进制上传与前置校验
- [x] 画布与视频创作参考图彻底改用 FormData，移除 Base64 上传；画布新素材节点只保存服务器返回的 URL，不保存文件本体，保留旧项目兼容读取。真实IndexedDB记录确认无Blob/Base64。
- [x] 图片/视频/音频在上传前校验格式、体积和可读取时长；上游明确提供时长限制时按当前模型拦截并显示具体文件名与上限，不虚构未提供的秒数。
- [x] 67个测试文件332项通过；真实临时账号验证两页超限零上传、三类素材FormData完成、画布刷新恢复及URL-only记录，无运行错误；不改OBS上传、数据库、计费或视频生成逻辑，未付费生成。
- [x] 生成 `szsnine-update-v7-upload-safe.zip`：381个文件、CRC通过，包内V7说明完整；排除.env、所有环境变量模板、依赖、构建产物、截图与仓库元数据。无本轮数据库或环境变量变化，须build并重启。

# 图片代理下载与安全更新包
- [x] 图片下载改为本站服务器读取存储并返回附件，验证权限与目标地址，不开放任意网址代理；共用任务队列、后台和画布图片下载 helper，保留本地Blob和AI标识。
- [x] 325项测试通过；临时账户真实图片下载得到639字节PNG、与源文件完全一致、附件响应200、页面不跳转、仅一个标签页、浏览器跨域图片fetch为0、无运行错误。本轮不改数据库结构、OBS上传或视频逻辑，未付费生成。
- [x] 制作最终V6安全ZIP：380个文件、CRC检查通过，排除.env、全部.example模板、依赖、构建产物与仓库元数据；完整暂存清单逐项检查，新说明附软链接保护、build重启及上轮渠道B数据库更新区别。图片修复本轮无数据库结构/环境变量/OBS上传/视频逻辑变更；临时测试任务已删除。

# 渠道B手动余额
- [x] 仅渠道B增加管理员手动设置的上游可用积分，保存防并发覆盖。
- [x] 按原始上游报价原子记账，确定退款只返还一次；共用视频/画布/API路径，不改变其他渠道；47项检查通过。
- [x] 继续完成验收：完整65个文件309项测试通过；临时管理员实际保存200→刷新读回→任务记账188→确定退款200，393/768/1321px输入无溢出、无运行错误；清除临时任务与权限并恢复未设置。自托管须执行0031新增数据库更新并build重启，说明已附，无.env变更；未提交付费生成。

# 最终 V5 更新包与全局回归
- [x] 审查今天全部提交及关键链路；独立复核发现历史参考图保存静默失败与画布图片下载未统一 Blob，已只修这两处；OBS、视频提交/轮询/Range 路由未被今天改动，权限与接口保持。
- [x] 最终全套63个测试文件、282项通过；真实浏览器验证图片PNG下载且无新页面、画布视频播放1.22秒（320×180）及无运行错误；393/768/1322px视频与图片创作页无横向溢出。未做生产OBS真实写入或付费生成，边界写入部署说明。
- [x] 制作最终 V5 纯代码 ZIP `szsnine-update-v5-final.zip`：372个源码/资源文件，排除 `.env`、所有环境变量模板、依赖、构建产物与仓库元数据；附 `deploy/README-更新-V5-最终版.md`，明确无数据库或环境变量变化、必须build并重启，已检查暂存与压缩包清单。

# Current upload and submission corrections
- [x] 只调整画布音频外观：匹配参考图的浅炭灰卡片层次、无额外黑底的灰色波形区与珊瑚红播放线；真实音频截图确认层次和颜色，播放1.4秒波形12→-30.99、拖动与媒体信息正常，无运行错误；保持横向扁条，不改功能、后端或.env。
- [x] 画布媒体信息：音频使用固定宽度滚动波形，播放时跟随进度；素材与生成结果顶部右侧显示真实图片/视频分辨率或音频秒数，保持音频横向扁条和拖动。真实上传320×180图片/视频及12秒WAV验证标签、拖动、播放1.4秒波形位移（12→-31.99）通过，无运行错误；13项相关测试通过、build OK，不改其他功能、后端或.env。
- [x] 默认蓝色主题创作页：渠道、分组、生成方式、清晰度、画面比例选中底色与生成按钮改为站长确认的柔和黄；导航、积分、登录、画布与页面底色不动。
- [x] 用户撤回整轮蓝黄配色：恢复提出改色前的原版样式，包括选中项与生成按钮原色；保留此前画布光标和无效滚动条修复，其他功能不动。
- [x] 恢复画布渠道/模型共用入口中性灰底灰边，悬停和焦点不带彩色描边；真实测试账户验证深浅主题打开/关闭与悬停均为中性色，无运行错误、build OK；同步图片/视频，不动其他样式和功能。
- [x] 视频创作和画布时长统一改拖动选择：按当前模型最低/最高与非连续档位选择，不固定30秒；真实测试账户验证两页4–30秒、Muse切换5/6/8至15秒、拖动/触屏、393/768/1322px及深浅画布，40项回归测试通过、无运行错误、build OK；未付费生成，不动渠道、价格或.env。
- [x] 画布模型/模式选项、选择入口及底部导航轻微放大；选中用中性灰底框而非蓝字，深浅主题一致适配。临时账号实测菜单选中/切换、入口与底栏悬停放大和减少动画设置通过，无运行错误；不动双击图标、业务逻辑或.env。
- [x] 生成节点左加号创建左侧图片/视频上级并自动连线；参考素材显示待生成占位并同步完成结果，多个下级共享；生成节点间拖线按左到右确定方向，待生成素材不提交付费生成。临时账号实测两类加号创建、占位、使用本地完成结果模拟同步、反向拖线及两个下级共享通过；修复已有连线拦截端口中心；9项测试通过，未实际付费生成，未动后端/.env。
- [x] 按最新要求：图片/视频节点初始16:9，生成后外框按实际比例自适应（9:16结果用9:16框），保持完整显示和连线居中；临时账号导入实际图片结果在393/768/1578px验证16:9、3:4、9:16、1:4及视频编辑入口；独立视频节点验证1:4原比例，5项测试通过；仅改显示，不动.env。
- [x] 画布 VIP 与积分移到右上角，底部工具栏保留；320/393/768/1578px位置及上传、指南/历史关闭后操作通过；修复图片/视频共用节点中央占位图标拦截编辑点击，实际上传并编辑描述通过，未付费生成或改.env。
- [x] 用户确认全屏灰色不可点击已自行恢复；测试账户未复现全屏遮挡，不额外修改遮罩或权限。
- [ ] 画布全部改完后，在使用指南最后补充“鼠标停在连线上，点击剪刀可断开连线”的说明（用户要求连线上不再弹提示）。
- [x] 修复剪刀命中区域导致离线仍黏着鼠标：按连线实际命中范围判断，线上跟随、离线立即消失。复现缓慢离线60px仍出现→修复后消失；实际连线独立挂载验证50%/100%/200%和减少动画下跟随、缓慢离开、返回重新等待及点击断线通过，build OK。读取全站相关代码：图片/视频/音频、生成结果和组合完成连线共用此处理；临时连线不可点击且无剪刀，素材裁切及视频裁切为固定按钮无此问题；本地项目保存不存悬停状态，不涉及后台任务或数据库函数。未改现有项目记录、权限、设置、后端或.env。
- [x] 连线光带改柔和渐隐流光，恢复白底黑剪刀并跟随鼠标在线上的位置，保留半秒延迟和仅剪刀点击断线；实际连线独立挂载验证50%/100%/200%缩放下跟随准确、流光移动、提前移开取消、点击断线以及减少动画设置通过，无运行错误、build OK；未改后端或.env。
- [x] 按用户纠正移除连线圆圈与白底剪刀，悬停蓝光沿连线流动，半秒后仅显示剪刀图标；实际连线独立挂载验证光带持续移动、提前移开取消、重新等待、点击剪刀断线和减少动画设置通过，无运行错误、build OK；未改后端或.env。
- [x] 画布连线悬停先亮起，停留半秒后剪刀渐显；提前移开不出现，重新进入重新等待，不改变仅点击剪刀才断线的规则。独立挂载实际连线验证普通/减少动画两种设置下延迟、取消、重置、等待期间点击不删线、剪刀点击断线通过，无运行错误、build OK；未改后端或.env。
- [x] 画布图片/视频模型选择框取消200px固定上限，完整显示名称和积分；受限空间自动换行，箭头不覆盖文字。实际选择控件独立挂载验证320/393/768/1322px、Flare与长Sunburst名称切换通过，无运行错误、build OK；未改后端、定价或.env。
- [x] 修复画布顶部工具栏右侧积分截断：宽屏使用内容实际宽度，窄屏自动换行；独立挂载实际工具栏，使用VIP与899973.5积分验证320/393/768/1024/1322px全部控件完整，无运行错误、build OK；未改其他画布操作、后端或.env。
- [x] 图片/视频结果预览按原比例适配屏幕，同步创作任务、后台与画布；后台/画布历史缩略图不再裁切。393/768/1322px独立真实预览控件验证3:2、1:4图片/视频及大尺寸图片完整显示，无运行错误，7项相关测试通过，build OK；使用本地测试素材与模拟任务，未付费生成、未改媒体文件/.env/后端。
- [x] 后台任务改为“视频任务 / 图片任务”两类，显示用户、渠道/线路、模型、状态，并提供视频预览窗口和图片预览；只读，不改扣费、渠道或任务流程。
- [x] 本轮仅修复：创作/作品/画布个人视频任务按账号隔离，后台保留全站任务；视频结果缩略预览；图片逐秒计时；画布连线误剪、空格抓手和完成视频预览/轮询。不得改变渠道、价格、环境配置。
- [x] 手机视频创作改固定单列轨道，队列和模型选择限制最小宽度、长错误换行；独立挂载真实控件验证320/393/430/768/1280px空队列/已有长任务及切换模型无溢出。手机页面中部左滑打开真实导航、上下滑动/输入框/素材横滑不误开；14项测试通过、build OK，无运行错误，不改.env或渠道扣费。当前请求账号无法自动登录预览，服务器真实会话仍需更新后验收，未付费生成。
- [x] 登录视频末帧声明仅手机自动换行、各行居中，不截断；320/393px实际播放末尾验证为两行完整显示，768/1280px原单行及高度不变，无运行错误、build OK；不改.env。
- [x] 手机导航图标与Logo左侧对齐，用户名放设置页顶部“当前账户”，不挤顶栏；真实会话读取用户名成功，393/430px两图标左侧均8px，768/1280px无横向溢出，无运行错误，6项用户名测试通过、build OK。站长验证遮罩阻止完整视觉操作，未绕过；无生产环境字段改动。
- [x] 公告增加每日已看内容历史与跨挂载内存去重；复现的存储受限/缓存回退重复弹窗修复，7项公告测试通过，真实浏览器关闭→刷新→手动查看→登录页往返验证通过；全套241项测试通过。
- [x] 本轮更新检查：393/768/1024/1280宽度七页无页面级溢出，无浏览器运行错误，build OK；与上一更新包对比无新增环境字段或迁移，生产.env与模板不改，更新说明写明保留现有配置。
- [ ] 本次服务器完整验收：站长身份验证阻止完整创作与渠道只读实测，未绕过、未付费生成；服务器Node构建/启动、OBS图片预览下载及实时渠道Key仍需服务器AI和站长核验，限制已写入更新说明。
- [x] 画布增加使用指南（现有快捷键、手机操作、素材与引用），单指空白平移及双指缩放；拖线松手选择创作类型期间保留虚线和蓝色端点，选定后才建立实线。393px独立真实编辑器使用触屏事件实测平移40/30px、放大150%/缩小75%、拖线松手及移动鼠标保持、选图片建立1条实线；无运行错误，4项测试通过，build OK。未绕过站长验证、未付费生成。
- [x] 统一Banana/GPT所有图片模型清晰度、画面比例按钮大小与基础布局，移除像素说明，仅线路一保留折叠自定义和图片质量；图片页与画布共用ImageSettings。393/1280px独立控件切换验证按钮位置和宽高完全一致、无溢出或运行错误，10项回归测试通过，build OK；完整登录页面仍受站长验证遮挡，未绕过。
- [x] 线路一去掉自动尺寸入口，自定义比例或尺寸默认收起，点击才显示输入框和应用；图片页与画布共用紧凑设置。393/1280px独立真实控件点击展开、4K、高质量、5000x3000应用验证通过，无溢出及运行错误。
- [x] 根据线路一截图及上游公开尺寸表增加1K/2K/4K、图片质量、自定义比例或尺寸；文生图/改图共享参数，保留站长定价，不虚构2K/4K上游成本；上游失败原文仅遮蔽凭据。19项测试通过，build OK；真实登录被既有站长验证遮挡，未绕过、未付费生成。
- [x] 视频队列、图片任务、我的作品及画布历史增加统一手动刷新；独立按钮点击→等待禁用→完成恢复验证通过，完整登录页操作受站长验证遮挡，未付费生成。
- [x] 图片/视频/作品页面登录后刷新均保持原URL、无运行错误；客户端保存会话并自动续期，实际托管会话时间限制未从元数据验证且自托管新库设置不可读取。新账号标识缓存改账号隔离，换账号与确认回归测试通过，build OK。
- [x] 导航放大从1.045提高到1.065，默认冰蓝扫光透明度22%→30%，保留减少动画设置。
- [x] 游戏排行榜改顶部点击查看前十名，个人排名放画面下方；手机改4:3画面，393px实测高度196→262px，按可见宽度绘制避免拉伸，桌面保持16:9。独立窗口模拟排行榜验证320/393/1280px、排行展开/Escape关闭、放大缩小与跳跃，无运行错误，build OK；未触发付费生成。
- [x] 手机小游戏减少外框留白、扩大画面、排行榜改横向一排、跳跃提示移入画面、生成状态移至顶部；三处共用窗口同步。独立挂载真实窗口以模拟排行榜验证320/393/1280px、放大/缩小与点击跳跃，无运行错误、build OK；未触发付费生成，真实生成通知未实测。
- [x] 按用户确认恢复导航淡冰蓝扫光，保留轻微放大与选中底色；浏览器悬停样式验证扫光透明度0→1→0、缩放1→1.045→1，build OK；站长验证仍遮挡真实鼠标操作。
- [x] 左侧导航顶部与内容区同步上移（桌面16px）；移除禁止缩放的覆盖，未选中菜单悬停实际比例1.045、移开恢复1、减少动画时不缩放，页面无溢出且build OK；站长验证遮挡真实鼠标操作，使用浏览器悬停样式验证，现有底色不变。
- [x] 统一导航下方留空并收紧：手机内容顶部12px，桌面16px，导航间隙减至4px；登录后六页测量一致且无横向溢出、无运行错误，站长验证遮挡完整视觉检查，后台受验证限制；画布全屏不变。外层按用户确认保持无阴影。
- [x] 顶部去掉英文恢复单行，视频与图片创作整体上移12px；393px手机模拟VIP与长积分无重叠，build OK；真实自托管登录待用户更新后核验。
- [x] 本轮上线检查：228项测试通过；登录弹窗窄屏无溢出、画布深浅窗口跟随页面、无运行错误。完整创作/后台/画布操作被站长验证挡住，未绕过，未付费生成。
- [x] 本轮自部署资料：Node配置、空值环境模板、31项规则合并、4个私有存储、3项定时工作、指定UUID站长、备份更新和HTTPS验收说明；完整新库安装及兑换测试通过。
- [x] 本轮交付：准备排除密钥/依赖/仓库的源码部署包；素材本地打包，字体改为随依赖本地安装。
- [ ] 用户Ubuntu与新库实际验收：等待部署AI安装、填写新库及渠道密钥、站长自己验证与批准最小付费生成；Node生产输出未在此环境构建测试。
- [x] 视频本站缓存延长到48小时，同步自动清理；13项缓存/保留/权限测试通过，页面检查正常；未实测真实视频下载，缓存失败保留代理回退。当前仍为云存储，不是新服务器磁盘。
- [x] 每个模型每个改价规格实时显示人民币上游成本、售价和预计毛利；后台模型定价与模型变动弹窗共用同步；23项测试通过。A成本比例未知不虚构利润，真实后台点击验证等待登录会话。
- [x] 批次“修改”弹窗提供数量、单张售价、每张积分；读取完整批次含归档，减少数量列出未用卡密确认，已用积分不变，新增卡密可复制。12项相关测试通过，页面检查正常。
- [ ] 三项批次修改真实后台保存验证：浏览器仍被站长身份验证挡住，未绕过；真实卡密数量、售价、积分未改。
- [x] 卡密增加按批次“修改单张售价”入口，整批含已用/归档同步，积分和兑换状态不变；8项相关测试通过，页面检查正常。
- [ ] 批次售价真实后台保存验证：本次浏览器被既有站长身份验证挡住，未绕过；需站长验证后操作，未改真实售价。
- [x] 卡密按批次归档已用记录、保留找回密码；增加到账前后余额凭证，失败回滚。5项独立数据库测试通过：整批10张、重复请求、账户缺失、错额回滚、批次隔离；页面检查通过。
- [ ] 真实后台批次归档与用户兑换验证：站长身份验证挡住本次浏览器，未绕过，等待站长完成验证后的实际页面信号。
- [x] 本轮修改中出现的类型报错已排除，最新页面检查正常；已说明只改卡密归档和到账保护。
- [ ] 定位站长所说“网站乱套”的具体显示问题：尚无异常截图，需站长提供当前画面，不能据此认定已恢复。
- [x] GPT image dropdown groups original Junli under line 1 and new C under line 2; selected label includes line, provider IDs/prices unchanged. Signed-in both 2.6 Flare choices show 1.3/0.3 respectively; desktop/mobile dropdown verified, no overflow, build OK. No paid generation.
- [x] Model notice adds explicit later action and per-user persisted dismissed fingerprints; real owner dismissal → prompt/2K editing → reload → manual notice → create/images navigation verified, no same-change popup. First-day announcement also needed closing; announcement behavior unchanged. Four tests pass, build OK, no browser page errors.
- [x] Replace old C entry with channel C; wire Seedance 2.5 Flash and two GPT Image 2.6 models with upstream /10 conversion and source-specific image payloads. Signed-in admin shows all three at 25/0.3/0.3, 29 tests pass, build OK. Models await owner's existing pricing/publish action; no paid generation submitted.
- [x] Restore channel A model reads after mixed new/existing review upserts; real signed-in A selector and quote return, B returns 401 invalid/disabled key, C upstream omits supported special2 model. No paid generation; B recovery blocked on a valid owner key, C on upstream restoring its supported model.
- [x] Reduce ripple GPU load: idle draws fall from 28 in 3.1 seconds to 0; pointer motion still animates and settles, login/register inputs respond, signed-in admin loads with no runtime errors; build OK.
- [x] Video/audio add entries stay beside the scrollable materials, with an explicit disabled full-capacity state; real two simultaneous uploads plus third-before-completion verified for both kinds.
- [x] Fresh signed-in A→B restoration displays 1 image, 3 videos, 3 audio players and 7 chips from private cloud originals; task row/provider reupload response simulated without paid generation. Same-model owner's real image reuse also verified; 11 related tests pass, build OK.
- [x] Fix mode-reset loss during task reuse: signed-in copy from text mode restores the owner's three original images in the image upload area and three filename chips in the prompt.
- [x] Audio/video reserve immediate local previews with individual progress and concurrent uploads; signed-in B video/audio uploads succeed and progress disappears, 29 related tests pass. No paid generation.
- [x] Three previews appear immediately with independent progress and three concurrent uploads, stable selection order and reserved count limits; signed-in real batch verified.
- [x] @ picker anchors beside the caret and remains within mobile viewport; real selection inserts the filename chip.
- [x] Map atomic filename chips to ordered upstream references before charging; show submission stages and refresh saved queue rows on every outcome independently of slow upstream polling/local snapshot copies.
- [x] 29 relevant tests pass; signed-in durable save → intercepted submission → persistent failure notice → editor released verified without paid generation. Build OK; owner's existing live task remains visible and advances. New paid completion is not verified.

# Admin credits
- [x] Verify and harden administrator isolation: freeze completed owner bootstrap, revoke ordinary role writes, fail closed on role lookup errors; 23 tests pass. Real temporary signup has no backend link, direct /admin denies access, all five admin functions deny calls, direct role escalation/credit RPC denied; test account removed and original owner retained, build OK.
- [x] Improve existing administrator credit adjustment for self and registered users: explicit add/deduct, no arbitrary per-adjustment cap, checked persistence and refreshed balances; 14 tests pass, signed-in self +1/-1 verified with reload and header refresh, original 0 balance restored, build OK. Only one registered account exists, other-user permissions covered by tests.

# Announcements
- [x] Replace banner with spaced bell beside site name; publish notice, daily-first-visit dialog, X close and manual reopening verified on desktop/mobile; same-day reload stays closed, next Chinese-calendar day opens again, 4 tests pass.
- [x] Add admin announcement settings and a top-of-page notice for users, with enable switch and independent save.
- [x] Signed-in admin save → create-page notice → signed-out mobile notice → disable retains text → restore original blank settings verified; 2 rule tests pass, build OK, no runtime errors.

# Task queue and durable reuse
- [x] Persist task settings, original references, playable previews and @ chips per account for cross-device restoration; fresh signed-in browser restores cloud originals, three reference chips, video thumbnail and playable video/audio.
- [x] Add completed-task playback/download and show upstream failure reasons without rewriting them or exposing secrets; owner-issued expiring video links protect private content.
- [x] Test restoration and queue interactions without paid generation; 23 tests pass, cloud restore and queue playback verified, mobile has no overflow, no runtime errors.
- [ ] Verify actual provider-completed video download (blocked: no completed video on the test account; mocked download is canceled by browser, so actual saved-file behavior remains unverified).

# Reference image preview
- [x] Click an uploaded reference image thumbnail to open an enlarged preview dialog; signed-in upload → click → 605×941 picture in dialog → Escape keeps the material, delete X removes it without opening the dialog, 82 tests pass, build OK. No paid generation.

# Upload progress and clip replacement
- [x] Show a separate add-image entry alongside the first in-flight image; signed-in real upload verified selecting the second before the first finishes, both images accepted, completion indicator disappears; 17 related tests pass, build OK. No paid generation.
- [x] Refine orange gradient, frosted curved surfaces and transparent-to-white enlarged navigation hover; signed-in desktop/mobile verified, hover changes transparent to white at 1.045 scale, reduced motion respected, prompt editing works, build OK. No paid generation.
- [x] Apply UIi reference white/gray layers, blue accents, dark generation action and spacious layout; preserve fonts, branding, text and business behavior. Signed-in image upload/reference and desktop/804px/mobile verified, 16 tests pass, build OK. No paid generation.
- [x] Remove decorative cover and restore the pre-redesign layout, retaining pointer feedback; signed-in desktop/mobile, prompt editing and hover verified, 16 related tests pass, build OK. No paid generation.
- [x] Isolate loading by media kind and show measured upload progress through 100%; signed-in A upload confirms no image spinner, clip 1–3s replaces the old video and prompt chip, desktop/804px verified, 9 tests pass and build OK. No paid generation.

# Video clipping
- [x] Recover interrupted reference uploads with one bounded retry; channel A original → clip → injected network failure → successful new reference and filename chip verified, 10 related tests pass and build OK. Owner's exact video was not supplied; no paid generation.
- [x] Open reference video playback in a dialog with start/end timeline selection, generate a clean new clip and allow download or use as a separate reference; verified signed-in B upload → 1–4s selection → 3s MP4 download → new uploaded reference and filename chip, original preserved. Original title metadata absent; desktop, 804px and 390px layouts verified, 13 relevant tests pass, build OK. No paid generation.

# Reference mentions
- [x] Replace numbered mentions with filename chips, square previews/audio icons and red removal controls; verified signed-in real B image/video/audio uploads, @ picker selection, reference-only deletion and 804px layout. No paid generation.
- [x] Add clickable uploaded-media references and an @ picker in the prompt; verified real B image/video/audio uploads, caret insertion, all-material selection, keyboard selection and source reset at desktop/current viewport. No paid generation.

# Username registration
- [x] Switch registration and login to username credentials and password confirmation.
- [x] Store unique normalized usernames with signup-trigger validation.
- [x] Verify validation, invalid login, desktop and mobile layouts; 11 tests pass.
- [x] Immediate login after registration (server creates confirmed accounts; no settings toggle needed).
- [x] Verified real registration → profile + admin role → lands on create page; test account removed.

# Model selection
- [x] Verify Qora series, versions and generation channels against documentation and live listing (15 routes).
- [x] Replace flat model selection with linked series, version and generation-plan selectors; unavailable channels are disabled.
- [x] Test classification and verify signed-in selection across desktop and mobile; 10 tests pass, no generation submitted.

# Channel B
- [x] Restore original A pricing; convert only B upstream credits ×5 for site 10 CNY = 100 credits. Signed-in A quote restored to 70, B quote stays 120; 22 tests pass including display/charge agreement and stale-quote rejection. No paid submission or balance/history changes.
- [x] Remove video and audio link inputs; signed-in Channel B verification confirmed both local upload buttons remain and no URL inputs are present.
- [x] Add local reference video/audio uploads for both channels with count, format and size validation; signed-in real MP4 and WAV uploads succeeded on A and B with previews, no paid generation.
- [x] Connect the new API securely; generated-app credentials verified with HTTP 200.
- [x] Adapt 12 live models, pricing and image uploads; retain channel A selection layout. Video/audio references use local uploads only.
- [x] Route creation, 30-second polling and streamed playback by source; persist idempotent retries and atomically refund confirmed failures.
- [x] Test source isolation and model rules; verify signed-in live models, price, media URL inputs, A/B switching and mobile layout.
- [ ] Verify a paid generation through completion, playback and refunds (blocked on owner's approval to spend credits and a funded test account).

# Channel C
- [x] Read provided API documentation and securely link Yingman Video; live API identifies Seedance 2.5.
- [x] Confirm site flat price: owner corrects C to fixed 70 site credits per video, not an upstream quote; live description gives 1080p, 5–30 seconds, 9 images and 3 audio references.
- [x] Add only C's 2.5 model, private local uploads, submission/polling/playback and independent C balance/task tabs; fixed site tariff bypasses markup, A/B rules preserved. Ambiguous C submissions are not auto-retried because video idempotency is undocumented.
- [x] Verify 70-credit charging and stale-quote rejection; all 51 tests pass, build OK. Signed-in desktop/mobile verifies C quote at 5/30 seconds, local image upload and C admin balance/task tabs.
- [ ] Verify paid C generation through completion, playback and refunds (blocked: C upstream balance and test user's site balance are both 0; needs funding and owner's approval to spend credits).

- [x] 后台“模型定价”可为每个模型按清晰度单独定价（按秒模型填每秒价，按条模型填每条价）；122 项测试通过，站长登录实测。
- [x] 站长模型变动提醒：上新隐藏待定价、改价自动暂停；实测弹窗→定价并发布→恢复上架。

# 任务保留 48 小时
- [x] 每条任务显示北京时间精确到秒的开始时间、进行中每秒用时与网站确认结束后的固定用时；11 项测试通过，站长真实历史任务在队列与作品页显示一致，无运行错误，build OK。
- [x] 进行中的任务显示已用时长（队列每秒刷新、作品页随轮询刷新），已完成任务继续显示 48 小时剩余清除时间；7 项规则测试通过。
- [x] 任务记录保留 48 小时：完成/失败/过期任务超过 48 小时后不再显示，视频链接同步拒绝；队列与作品页显示保留提示与剩余时间；6 项规则测试通过，全站 131 项测试通过，build OK。
- [x] 数据库每小时自动清除超过 48 小时的已完成/失败/过期任务记录（进行中任务不受影响）。
- [ ] 用户上传的参考素材保留策略（未定：生成后删除 / 30 天 / 永久），需站长确认后再做。

- [x] 接入新站点（junlistudio）：Muse 视频渠道 + 图片创作页（待站长定价后对用户可见）

# 登录后页面配色
- [x] 参考66.png统一蓝调、低对比透明层；清理废弃浅色/旧深色背景及无人使用的水波纹代码。复现加载前旧背景并验证加载前后均为当前蓝调，真实登录可编辑，登录视频页保留原配色，build OK，无运行错误；原有手机顶栏超宽未在本次调整中修改。

# 当前显示调整
- [x] 顶栏主题默认→黑→白→默认实测通过；站长顶部历史入口支持搜索、分类、分页和重新定价，Muse真实保存原价4.2后刷新仍保留记录，28项相关测试通过，手机无横向溢出，build OK。此前未保存的完整上游变动不可补回，现有模型作为历史起点。
- [x] 调价步长可自填（如3），真实模型4.2→7.2→4.2，上新/改价提醒同样验证加减3；支持小数，24项相关测试通过，手机无溢出，未保存或改变实际售价。
- [x] 所有模型定价输入增加加1/减1按钮；真实模型及上新/改价提醒操作验证，保留手动输入，手机无溢出，20项相关测试通过，未修改实际售价。
- [x] 修正今天接入的9个模型实际保存售价为上游积分÷10；真实创作页图片0.9积分、Muse4.2积分，39项相关测试通过，上游余额保持原始积分，未付费生成。
- [x] 补上图片/Muse共用上游余额，真实账户97积分约0.97元；按上游1元100积分修正自动建议价，保留站长已定售价，30项相关测试通过。
- [x] 加入设置页、默认/白/黑主题与顶部月亮/太阳切换；真实登录验证选择、刷新记忆、393px手机无横向溢出。
- [x] 原密码验证后改密码：独立真实测试账号错误原密码被拒绝、正确原密码修改成功、旧密码登录失败新密码成功；13项测试通过，用户名唯一索引已核实。不提供密码查看；测试账号保留，未改站长密码或积分。
- [x] 稍微收紧参考音频和参考视频框：减少内部留白和空态上传按钮高度，保留96px素材预览；真实登录全参考方案在电脑与手机验证，无横向溢出或运行错误，build OK。
- [x] 说明任务列表旁滚动条来源：列表高度由网站设置，滚动条由浏览器原生显示。
- [x] 设置页加入站长专属 Muse、渠道B、渠道C 连接检测、失败原因、检测时间和重新检测；只读接口并遮蔽敏感信息，8项测试通过，build OK。
- [x] 站长真实登录验证：Muse与渠道C连通，渠道B返回401「API密钥无效或已停用」。
- [x] 设置页看似卡住是弹窗遮罩挡住操作：取消演示自动打开，保留手动演示和真实提醒；公告关闭后重新检测和主题切换均可操作。Muse、C连通，B重复返回401；8项测试通过，build OK。
- [x] 后台按卡密查用户名并可重置密码
- [x] 后台任务列表显示用户名/模型/渠道并可下载

# Canvas (done)
- [ ] Reference thumbnails inset 8px, click-to-rename project title and right-side toolbar implemented; tests pass and build OK. Signed-in rename persistence/control check blocked: no active preview session and requesting account could not be minted.
- [x] Make composer reference upload entry functional, soften thumbnail corners, align thumbnails and increase prompt spacing; signed-in direct upload auto-connects, left edges align, prompt remains borderless and editable; project tests pass.
- [x] Prompt box keeps a faint translucent hint word (描述你的画面，输入 @ 引用素材) when empty; visible in dark and light.
- [x] Dragging a reference line: grabbing cursor while dragging; line drawn in front of node boxes; releasing inside or past a node box auto-connects.
- [x] Uploaded material filename label: double-click to rename, prompt chips follow the new name.
- [x] Canvas top bar: 生成历史 button opening a dialog with the user's own works, same 48-hour retention rules as outside pages.
- [x] Uploaded media frames: corners squared to 3px.
- [x] History dialog: backdrop and panel follow the canvas (dark and light, no blue); 一键复制提示词 copies the prompt and restores materials, model and settings into a new canvas node.

- [x] Canvas home: new project, history (4 + 全部), download/import
- [x] Match the narrower dark new-project reference and show the first uploaded image as a large history-project preview; signed-in two-image upload, first-image preview, project reopen and mobile layout verified; rule test passes, build OK.

# Canvas micro-animations
- [x] Subtle hover motion across canvas: media 1.012 scale, gen card lift only while composer closed, port/toolbar/send/chip micro feedback, composer+menu fade-in, home & works-dialog card lift, reduced-motion off-switch. Playwright measured transforms confirmed, no console errors, build OK.
- [x] Canvas editor toolbar: dropped 图片生成/视频生成 buttons; toolbar is 上传/一键整理/撤回/生成历史/主题+积分, empty hint 双击画布生成节点 stays, double-click chooser still offers 图片生成/视频生成/上传素材…. Signed-in Playwright confirmed, no page errors, build OK.
- [x] Upload/menu popovers get a slight zoom-in feel: menu opens from 0.94 scale, items from 0.9 with stagger, hovered item 1.025 scale; animation fill switched to backwards so hover transforms apply again. Measured transforms confirmed, build OK.

# Admin 上游余额卡片
- [x] 兑换比例改为每张卡片正上方一行居中小字（1元 = X 积分），去掉卡片内框与 ×5/÷10 赘述；六张卡片顶部对齐。

# Deep blue unification + video playback
- [x] Unify every blue in the site UI and task queue to the owner's deep cobalt (#2563eb / oklch(0.546 0.215 263)); dark theme text accent lifted to oklch(0.64 0.2 264) for legibility. Queue cards, 播放/下载 buttons and 我的作品 tiles now read deep cobalt; signed-in screenshot confirmed.
- [x] Fix stuttering video playback: the video route now forwards the browser's Range header to the provider (follows provider redirects, retries un-ranged if refused) and caches per signed URL. Signed-in play measured 206 partial responses, full duration loaded, seeking fires a new range request, no page errors.
- [x] Show the same "about to be cleared" countdown inside the canvas: generation history rows (video and image) and the video node preview each show 剩 X 小时后自动清除 on their own line so nothing truncates; signed-in dialog text verified. Node overlay not yet screenshot-verified (no canvas project with a finished video in the test browser).
- [x] 后台用户：删除、封禁（含IP），封禁后无法注册/登录
- [x] 站长专属渠道提醒（掉线/余额不足，标明渠道）
- [x] ~~后台渠道网址~~（站长取消）
- [ ] 全站与画布操作流畅度检查优化
- [x] 小游戏全站排名
- [x] 用户侧 VIP 标识：积分左边一枚金色 VIP 徽标（顶部栏、画布、充值页），积分本身颜色不变

# 布局间距 + 浏览器记住密码 + 手机访问- [x] 图片创作/视频创作内容区左移：导航与内容间距 68px → 42px（全站 .studio-shell 间隙 12→6，各页主容器左内边距 40→20），签名后量测并截图确认排布正常。
- [x] 降低浏览器"记住密码"弹窗概率：登录密码、设置页原密码、站长验证答案均改为 new-password；实际弹窗行为未经浏览器验证。
- [ ] 手机访问未发布网站：向站长说明共享预览链接与发布两种途径。

# 兑换提示与记录（两个独立入口）
- [x] 兑换成功提示显示本次到账积分与兑换后余额（数据库直接返回凭证）；5 项兑换测试通过。
- [x] 用户侧「兑换记录」入口：充值页显示本人已兑换卡密的积分与时间；签名后实测显示 SZ-N7A7…（+100.0 积分、时间），无截断，5 项兑换测试通过。
- [x] 后台批次入口标注生成时间：批次行文字改为「批次生成时间：…」；代码已保存、build OK，后台页面被站长身份验证挡住未截图。
- [x] Logo和背景视频放进源代码，自托管下载即完整

# 创作区强调色改为站长橙色色块
- [x] 按站长色块（#EB6927）稍微提亮，创作页选中项（渠道、分组、生成方式、清晰度、画面比例）与生成按钮底色改为橙色；实测 /create 与 /images 全部选中项及生成按钮为 oklch(0.72 0.18 45)。
- [x] 橙色只限视频/图片创作两页：新增 studio-accent 标记，设置页「保存新密码」等仍为原蓝色 oklch(0.88 0.04 235)；背景、导航、积分未变。
