# 安装说明（给 AI 助手执行）

用户让你安装 taobao-compare 时，按下面的步骤操作。每步成功后再做下一步，失败就停下，把报错告诉用户。

## 1. 确认环境

- 必须是用户自己的 Windows 电脑。如果你运行在云端、容器或 WSL 里，停下并告诉用户：这个工具要打开本机的 Chrome，需要换成能在本机执行命令的 AI 工具。
- 运行 `git --version` 和 `node --version`，Node.js 要 24.2 或更高。
- 确认装了 Google Chrome，通常在 `C:\Program Files\Google\Chrome\Application\chrome.exe`。

缺少的软件先征得用户同意再装，可以用 winget：

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Google.Chrome -e
```

装完要重新打开终端，命令才能用。用户已经用 fnm、nvm 等工具管理 Node.js 时，用原来的工具升级，不要另装一份。

## 2. 下载

先告诉用户准备装到哪个文件夹，没有指定就用当前目录下的 `taobao-compare`。

```powershell
git clone https://github.com/seansongx/taobao-compare.git
```

文件夹已经存在，并且就是这个仓库时，改为在里面运行 `git pull --ff-only` 更新。不要删除或覆盖已有文件夹，里面可能有用户的登录状态和采集结果。

## 3. 安装依赖

在 `taobao-compare` 文件夹里运行：

```powershell
npm ci
```

下载太慢或超时，可以改用国内镜像：`npm ci --registry=https://registry.npmmirror.com`。不需要另外下载浏览器。

## 4. 检查

```powershell
npm ls patchright
node cli.js help
```

第一条显示 `patchright` 的版本，第二条列出命令，就是装好了。安装过程中不要访问淘宝，也不要运行采集。

## 5. 告诉用户

- 装在哪个文件夹。
- 点选使用：双击文件夹里的 `start.cmd`，点"检查登录"，在弹出的 Chrome 窗口里自己登录淘宝。
- 对话使用：用 AI 工具打开这个文件夹，新开一个会话，直接说要找什么。提示是否信任该文件夹时，由用户自己决定。
- 自动化访问可能触发淘宝的验证或账号限制；本工具仅限非商业用途。
