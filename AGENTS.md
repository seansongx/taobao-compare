# taobao-compare

淘宝、天猫跨店商品对比工具，在用户自己的 Windows 电脑上运行。

## 帮用户找商品、对比店铺

先完整阅读 [.agents/skills/taobao-compare/SKILL.md](.agents/skills/taobao-compare/SKILL.md)，按里面的流程和规则操作。所有操作都通过项目根目录的 `node cli.js` 完成。

## 修改 skill

完整内容只写在 `.agents/skills/` 里，其他目录（`.claude`、`.trae`、`.codebuddy`、`.qoder`、`.lingma`、`.codeartsdoer`）只是指向它的入口。改了 `description` 要同步到所有入口文件。

## 修改代码

- Node.js 24.2 以上，ES modules，不需要构建。
- `taobao.js` 操作淘宝页面，`server.js` 是本地服务，`app.html` 是选店页面，`build-page.js` 和 `page.template.html` 生成对比页，`cli.js` 是命令行入口，`categories.js` 检查和套用分类规则。
- 只提供采集流程和各品类通用的功能，不要在代码里内置某个品类的分类或筛选项，分类由用户的 agent 生成。
- `start.cmd` 通过 `launch.js` 在后台启动服务，日志在 `server.log`。改完 `.js` 文件要在页面上点"退出程序"再重新启动才生效，改 `.html` 刷新页面即可。
- 测试时给 `createApp` 传入模拟的 `taobao` 对象和临时 `dataDir`，不要反复访问真实网站。
- 不要加入绕过验证码、伪装身份或自动下单的功能。
- 不要读取、输出或提交 `.browser-profile/`、`shops.json`、`results/`、`categories/`，里面是用户的个人数据。
