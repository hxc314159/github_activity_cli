// ------------------------------------
// 步骤 1: 引入 (无变化)
// ------------------------------------
import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';

// ------------------------------------
// 步骤 2: 初始化 (无变化)
// ------------------------------------
const app = express();
const PORT = 3000;
const prisma = new PrismaClient();

// ------------------------------------
// 步骤 3: 中间件 (无变化)
// ------------------------------------
app.use(cors());
app.use(express.json());

// ------------------------------------
// 步骤 4: GitHub API 抓取逻辑 (无变化)
// ------------------------------------
async function getGitHubActivityFromAPI(username) {
  // (这个函数和原来一模一样，保持不变)
  const url = `https://api.github.com/users/${username}/events`;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) throw new Error(`用户 "${username}" 未找到。`);
      throw new Error(`HTTP 错误! 状态: ${response.status}`);
    }
    const events = await response.json();
    return events;
  } catch (error) {
    console.error("GitHub API 抓取失败:", error.message);
    throw error;
  }
}

// ------------------------------------
// 步骤 5: (新功能) 过滤逻辑
// ------------------------------------
// 我们把过滤逻辑单独拿出来，这样缓存和新数据都能用
function filterEvents(events, hoursStr, typesStr) {
  let filtered = [...events]; // 复制一份原始数据

  // --- 特性 1: 时间过滤 ---
  if (hoursStr) {
    const hours = parseInt(hoursStr, 10);
    if (!isNaN(hours) && hours > 0) {
      const cutoffDate = new Date();
      cutoffDate.setHours(cutoffDate.getHours() - hours);
      
      console.log(`[Filter] 过滤 ${hours} 小时内的数据...`);
      // GitHub 的 event 对象有一个 'created_at' 字段
      filtered = filtered.filter(event => new Date(event.created_at) > cutoffDate);
    }
  }

  // --- 特性 2: 类型过滤 ---
  if (typesStr && typesStr.length > 0) {
    // 前端会传来 "CreateEvent,WatchEvent,PushEvent"
    const allowedTypes = typesStr.split(',');
    console.log(`[Filter] 过滤类型: ${allowedTypes.join(', ')}`);
    filtered = filtered.filter(event => allowedTypes.includes(event.type));
  }

  return filtered;
}

// ------------------------------------
// 步骤 6: 格式化逻辑 (无变化)
// ------------------------------------
function formatEvents(events) {
  // (这个函数和原来一模一样，保持不变)
  // 它现在会格式化被过滤后的数据
  const formattedActivities = [];
  events.slice(0, 15).forEach(event => { // 只取过滤后结果的前 15 条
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
      case "CreateEvent":
        if (event.payload.ref_type === "repository") {
          output = `Created a new repository: ${repoName}`;
        }
        break;
      case "IssuesEvent":
        if (event.payload.action === "opened") {
          output = `Opened a new issue in ${repoName}`;
        }
        break;
      // ... 你可以添加更多 case ...
    }
    if (output) formattedActivities.push(output);
  });
  return formattedActivities;
}

// ------------------------------------
// 步骤 7: (重大更新) API 路由
// ------------------------------------
app.get('/api/activity/:username', async (req, res) => {
  try {
    const { username } = req.params;
    // --- 新功能: 从 URL Query 中获取过滤器 ---
    const { hours, types } = req.query;

    console.log(`收到请求: ${username}, 小时: ${hours}, 类型: ${types}`);

    let cachedData = await prisma.activityCache.findUnique({
      where: { username: username },
    });

    // --- 特性 3: 10小时强制刷新 ---
    if (cachedData) {
      // 计算缓存年龄 (毫秒 -> 小时)
      const cacheAgeHours = (new Date() - new Date(cachedData.createdAt)) / (1000 * 60 * 60);
      
      if (cacheAgeHours > 10) {
        console.log(`[Cache] 缓存失效: ${username} (已 ${cacheAgeHours.toFixed(1)} 小时)`);
        cachedData = null; // 将缓存设为 null，强制执行 API 抓取
      } else {
        console.log(`[Cache] 命中缓存: ${username} (剩余 ${10 - cacheAgeHours.toFixed(1)} 小时)`);
      }
    }

    let eventsToProcess; // 用来存放原始 event 数组

    if (cachedData) {
      // 缓存命中且有效
      eventsToProcess = cachedData.data; // 从缓存中获取原始 JSON
    } else {
      // 缓存未命中 或 缓存已失效
      console.log(`[API] 抓取新数据: ${username}`);
      const rawEvents = await getGitHubActivityFromAPI(username);
      
      // --- (重大更新) 使用 upsert 代替 create ---
      // upsert = "update or insert" (更新或插入)
      // 这会覆盖掉旧的缓存，而不是报错
      await prisma.activityCache.upsert({
        where: { username: username },
        update: { data: rawEvents, createdAt: new Date() }, // 更新数据和时间戳
        create: { username: username, data: rawEvents, createdAt: new Date() },
      });
      
      console.log(`[Cache] 已缓存新数据: ${username}`);
      eventsToProcess = rawEvents;
    }
    
    // --- (新) 统一的过滤和格式化 ---
    // 无论数据来自缓存还是 API，我们都用相同的逻辑进行过滤和格式化
    const filteredEvents = filterEvents(eventsToProcess, hours, types);
    const formattedData = formatEvents(filteredEvents);

    res.json({
      success: true,
      username: username,
      data: formattedData,
      source: cachedData ? 'cache' : 'api' // 告诉前端数据源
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
// 步骤 8: 启动服务器 (无变化)
// ------------------------------------
app.listen(PORT, () => {
  console.log(`✅ 服务器已启动! 正在监听 http://localhost:${PORT}`);
});