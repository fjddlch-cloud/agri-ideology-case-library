# 农林课程思政案例库外网部署说明

这个项目现在可以作为团队共享网站部署。团队成员通过公网网址登录，所有素材库数据统一保存到服务器端。

## 一、推荐部署方式

### 方案 0：Render 部署（没有域名也可以）

Render 会自动提供一个公网网址，格式类似：

```text
https://agri-ideology-case-library.onrender.com
```

本项目已经提供 `render.yaml`，可使用 Render Blueprint 部署。

步骤：

1. 把本项目推送到 GitHub 仓库。
2. 打开 Render 控制台，选择 **New +**。
3. 选择 **Blueprint**，连接刚才的 GitHub 仓库。
4. Render 会读取 `render.yaml`，自动创建 Web Service 和 1GB 持久化磁盘。
5. 在环境变量中填写：

```text
ADMIN_USERNAME=你的管理员账号
ADMIN_PASSWORD=你的强密码
ADMIN_NAME=管理员姓名
```

6. 部署完成后，Render 会显示公网访问地址。团队成员用该地址登录即可。

注意：

- `render.yaml` 已配置 `DATA_DIR=/data`，素材库会保存到 Render 持久化磁盘。
- 后续修改代码并推送到 GitHub 后，Render 会自动重新部署。
- 重新部署不会清空 `/data` 中的素材数据。

### 方案 A：云服务器/VPS

适合学校或课题组长期使用，数据可控性最好。

1. 准备一台 Linux 云服务器，开放 80/443 端口。
2. 安装 Node.js 20 或以上。
3. 上传本项目文件到服务器。
4. 设置环境变量：

```bash
export PORT=8080
export HOST=0.0.0.0
export DATA_DIR=/var/lib/agri-case-library
export ADMIN_USERNAME=你的管理员账号
export ADMIN_PASSWORD=你的强密码
export ADMIN_NAME=管理员姓名
```

5. 启动：

```bash
npm start
```

6. 用 Nginx 或宝塔面板反向代理到 `http://127.0.0.1:8080`，并配置 HTTPS。

### 方案 B：支持持久化磁盘的云平台

适合快速上线。关键要求是必须配置持久化磁盘/卷，并把挂载路径设为 `DATA_DIR`。

部署参数：

- Build command：无需构建，可留空或使用 `npm install`
- Start command：`npm start`
- Port：使用平台自动提供的 `PORT`，本项目会自动读取
- Persistent disk / volume mount path：例如 `/data`
- Environment variable：`DATA_DIR=/data`

如果使用 Docker 部署，项目已包含 `Dockerfile`，容器内默认使用 `/data` 保存素材库。

## 二、数据与代码分离

不要把 `data/*.json` 提交到 Git 仓库。它们是平台运行中积累的真实素材数据：

- `data/platform-state.json`：知识点、思政元素、案例库、审核队列、官方来源库
- `data/users.json`：用户账号

代码更新时，只更新 `index.html`、`server.js` 等程序文件，不覆盖 `DATA_DIR`。

## 三、后续修改如何同步到网站

推荐使用 GitHub 或学校代码仓库：

1. 在本机修改 `index.html`、`server.js` 等文件。
2. 提交代码：

```bash
git add index.html server.js package.json Dockerfile DEPLOY.md
git commit -m "Update case library platform"
git push
```

3. 云平台连接该仓库后，会在每次 push 后自动重新部署。
4. 由于素材数据保存在 `DATA_DIR` 持久化目录，重新部署不会清空素材库。

## 四、安全建议

- 首次部署后立即修改默认管理员密码。
- 正式外网访问必须配置 HTTPS。
- 不要把 DeepSeek 或其他模型 API Key 存在网页共享数据中。本项目已经在保存共享状态时清空 `apiKey`。
- 如果团队成员较多，建议后续升级到数据库和更完整的用户权限系统。

## 五、本地测试

```bash
npm start
```

访问：

```text
http://localhost:8080
```

默认账号：

```text
admin / admin123
```
