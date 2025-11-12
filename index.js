// ------------------------------------
// 步骤 1: 引入所有依赖
// ------------------------------------
import express from 'express';
import cors from 'cors';
// 引入 Prisma“管家”
import { PrismaClient } from '@prisma/client';

// ------------------------------------
// 步骤 2: 初始化
// ------------------------------------
const app = express();
const PORT = 3000;
// 创建一个“管家”的实例
const prisma = new PrismaClient();

// ------------------------------------
// 步骤 3: 中间件 (和之前一样)
// ------------------------------------
app.use(cors());
app.use(express.json());

// ------------------------------------
// 步骤 4: GitHub API 抓取逻辑 (和之前一样)
// ------------------------------------
async function getGitHubActivityFromAPI(username) {
  const url = `https://api.github.com/users/${username}/events`;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) throw new Error(`用户 "${username}" 未找到。`);
      throw new Error(`HTTP 错误! 状态: ${response.status}`);
    }
    const events = await response.json();
    
    // 我们将把原始的 JSON 数组直接存入数据库
    // Prisma 的 Json 类型可以帮我们处理
    return events; // <--- 注意：我们返回原始 events

  } catch (error) {
    console.error("GitHub API 抓取失败:", error.message);
    throw error;
  }
}

// ------------------------------------
// 步骤 5: 格式化逻辑 (我们把它单独拿出来)
// ------------------------------------
function formatEvents(events) {
  const formattedActivities = [];
  events.slice(0, 15).forEach(event => {
    const repoName = event.repo.name;
    let output = "";

    switch (event.type) {
      case "PushEvent":
        if (event.payload.deleted) {
          output = `Deleted a branch in ${repoName}`;
        } else {
          const commitCount = event.payload.commits?.length || 0;
          if (commitCount > 0) output = `Pushed ${commitCount} commit(s) to ${repoName}`;
          else output = `Made a push to ${repoName}`;
        }
        break;
      case "WatchEvent":
        if (event.payload.action === "started") output = `Starred ${repoName}`;
        break;
      // ... 在这里添加你其他的 case ...
    }
    if (output) formattedActivities.push(output);
  });
  return formattedActivities;
}

// ------------------------------------
// 步骤 6: 定义我们的 API 路由 (已集成 Prisma)
// ------------------------------------
app.get('/api/activity/:username', async (req, res) => {
  try {
    const { username } = req.params;
    console.log(`收到请求：正在为 ${username} 获取活动...`);

    // 1. 检查缓存 (用 Prisma!)
    // "管家，请去 ActivityCache 货架，找一个 username 匹配的"
    const cachedData = await prisma.activityCache.findUnique({
      where: {
        username: username,
      }
    });

    // (我们还可以加一个时间戳检查，比如 10 分钟内才算有效，但现在先简化)
    if (cachedData) {
      console.log(`命中缓存: ${username}`);
      // 从缓存中取出原始 JSON 数据并格式化
      const formatted = formatEvents(cachedData.data);
      res.json({
        success: true,
        username: username,
        data: formatted,
        source: 'cache'
      });
      return; // 提前结束
    }

    //print num

    console.log();

    // 2. 缓存未命中，调用 API
    console.log(`未命中缓存: ${username}。正在调用 GitHub API...`);
    const rawEvents = await getGitHubActivityFromAPI(username);

    // 3. 存入缓存 (用 Prisma!)
    // "管家，请在 ActivityCache 货架上，创建一个新条目"
    await prisma.activityCache.create({
      data: {
        username: username,
        data: rawEvents // Prisma 会自动处理 JSON 存储
      }
    });
    console.log(`已缓存: ${username}`);
    
    // 4. 返回新数据 (格式化后)
    const formatted = formatEvents(rawEvents);
    res.json({
      success: true,
      username: username,
      data: formatted,
      source: 'api'
    });

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// ------------------------------------
// 步骤 7: 启动服务器
// ------------------------------------
app.listen(PORT, () => {
  console.log(`✅ 服务器已启动! 正在监听 http://localhost:${PORT}`);
});