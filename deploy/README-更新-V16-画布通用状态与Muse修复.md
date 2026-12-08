# Szsnine V16 安全更新与部署说明

## 本次请使用 V16（V15 作废）

## 修改内容

- **Muse 视频任务无法保存（重要）**：数据库只允许保存渠道A/B/C的视频任务，Muse 视频提交后被拒并自动退款，任何页面都生成不了。本次放开 Muse，需执行下方第4步一段数据库更新。
- **画布提交中断也不会丢任务（所有渠道、图片和视频节点通用）**：节点提交前先确定任务编号；电脑休眠、刷新、断网导致没收到回复时，节点会自己找回这个任务，显示生成中、结果或上游失败原因，不再空白或一直卡住。从未成功创建的提交约3分钟后自动解除。
- **上游取消的任务**：渠道A、渠道C上游返回“已取消”时按失败处理（显示原因、按原规则退回积分），不再一直显示生成中；渠道C上游“已过期”同样处理。B、Muse 原本已按失败处理。
- **画布生成历史的图片任务**：以前只显示生成成功的图片；现在生成中和失败的图片任务也会显示，失败的附上具体原因，生成中会自动更新。
- V15 的视频节点按任务同步、B退款确认中显示，以及V14播放修复全部保留。未改动播放器、OBS上传、价格、扣费和其他页面。

## 配置与数据安全

- **本轮有一段数据库更新（第4步），无新增或修改环境变量。**
- 压缩包不含 `.env`、`.env.example`、环境变量模板、任何 `.example` 文件、依赖目录、构建产物或仓库元数据。
- 原 `/opt/szsnine/shared/.env`、站长账号、积分、模型定价、OBS与定时清理继续使用；不要重新配置或覆盖。
- 已有数据库**不执行** `deploy/00-new-database.sql` 或站长初始化文件（新空库安装文件已同步包含此项）。

## 逐步更新（交给服务器部署助手）

以下假设现有版本使用 `/opt/szsnine/current` 软链接、共享配置 `/opt/szsnine/shared/.env`、服务名 `szsnine`；如实际不同，沿用原站路径和服务名，不另建一套。

### 1. 保留旧版本与原配置

记录当前版本路径供回滚：

```bash
readlink -f /opt/szsnine/current
test -f /opt/szsnine/shared/.env || exit 1
```

不要删除旧版本、共享配置、数据库、素材或改动站长身份。

### 2. 解压到新的空目录

例如 `/opt/szsnine/releases/v16`，不要直接覆盖当前营业目录。

压缩包没有外层文件夹：解压后 `package.json`、`src/`、`public/`、`deploy/` 应直接位于新版本目录下；本说明就在 `deploy/README-更新-V16-部署说明与状态同步.md`。

### 3. 链接现有配置、安装并构建

```bash
cd /opt/szsnine/releases/v16
test -f package.json || exit 1
if test -e .env || test -L .env; then
  echo "新目录已有配置文件或链接，请停止核对，不要覆盖。"
  exit 1
fi
ln -s /opt/szsnine/shared/.env .env
npm ci --legacy-peer-deps && npm run build
```

任何一步失败就停止，保留旧版本继续运行；不要为解决报错重写原配置或密钥。

### 4. 执行本次数据库更新（只这一段）

在你自己的数据库（原来执行过SQL的地方，例如数据库后台的 SQL 编辑器）里，只执行下面两行，或执行包里的 `drizzle/migrations/0032_allow_muse_video_tasks.sql`，内容相同：

```sql
ALTER TABLE public.generations DROP CONSTRAINT generations_api_source_check;
ALTER TABLE public.generations ADD CONSTRAINT generations_api_source_check CHECK (api_source IN ('A', 'B', 'C', 'D'));
```

作用：允许保存 Muse 的视频任务。不删除、不修改任何已有数据，可以重复执行。不要执行 `00-new-database.sql`。

### 5. 构建成功后切换

确认 `current` 原来是软链接，再执行：

```bash
test -L /opt/szsnine/current || exit 1
ln -sfn /opt/szsnine/releases/v16 /opt/szsnine/current
sudo systemctl restart szsnine
sudo systemctl status szsnine --no-pager
```

保持原 Nginx、域名、HTTPS、端口和定时任务不变。

### 6. 验收

- 原站长正常登录，后台、积分和已有任务仍在。
- 画布图片/视频节点：已完成的显示结果，失败的显示上游原因，没有一直卡在生成中。
- 有积分时可试一次 Muse 视频：不再出现“创建任务失败”。
- 画布生成历史 → 图片任务：失败任务显示原因。

## 已检查与未检查

- 全站74个测试文件、384项测试通过，预览编译正常。
- 用临时账号和零费用模拟任务实测：图片节点、Muse视频节点在“提交后没收到回复”时，重新打开项目能找回任务并显示失败原因；从未创建的提交不再卡住；生成历史图片任务显示失败原因和生成中；页面无错误。测试数据已删除。
- 没有调用付费生成；Muse 真实生成和你服务器上的实际表现需部署后验收。

## 回滚

把 `/opt/szsnine/current` 指回第1步记录的旧版本目录并重启服务。第4步数据库更新只是多允许一种来源，回滚代码时不需要撤销。
