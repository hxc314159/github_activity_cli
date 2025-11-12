// (文件的最上方不需要改动)

async function main() {
    const username = "zxjcarrot";
    const url = `https://api.github.com/users/${username}/events`;
  
    console.log(`正在获取 ${username} 的活动...`);
    console.log("---"); // 添加一个分隔符
  
    try {
      const response = await fetch(url);
  
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(`错误：用户 "${username}" 未找到。`);
        }
        throw new Error(`HTTP 错误! 状态: ${response.status}`);
      }
  
      const events = await response.json();
  
      // ---------------------------------------------
      // 第 4 步：解析与格式化逻辑（新代码开始）
      // ---------------------------------------------
      
      // 我们只显示最近的 15 条活动，以免刷屏
      const recentEvents = events.slice(0, 15);
  
      if (recentEvents.length === 0) {
        console.log("未找到该用户的近期公开活动。");
        return; // 结束函数
      }
  
      // 遍历每一条事件
      recentEvents.forEach(event => {
        // event.repo.name 包含了 "用户名/仓库名"
        const repoName = event.repo.name; 
        let output = ""; // 准备我们格式化后的输出
        let Type = event.type;
  
        // 使用 switch 语句来判断事件类型
        switch (Type) {
          
          case "PushEvent":
            if(event.payload.deleted) {
                output = `Delet a branch in ${repoName}`;
            } else {
                const commitCount = event.payload.commits?.length || 0;

                if(commitCount > 0) {
                    output = `pushed ${commitCount} commit(s) to ${repoName}`
                } else {
                    output = `made a push to ${repoName}`
                }
            }
  
          case "IssuesEvent":
            // 这是需求中的 "Opened a new issue..."
            if (event.payload.action === "opened") {
              output = `Opened a new issue in ${repoName}`;
            }
            break;
  
          case "WatchEvent":
            // 这是需求中的 "Starred..." (WatchEvent 在 GitHub 里就是 "Star")
            if (event.payload.action === "started") {
              output = `Starred ${repoName}`;
            }
            break;
  
          case "CreateEvent":
            if (event.payload.ref_type === "repository") {
              output = `Created a new repository: ${repoName}`;
            } else if (event.payload.ref_type === "branch") {
              output = `Created a new branch in ${repoName}`;
            }
            break;
        
        //   case "ForkEvent":
        //     if
          
          // 我们可以添加更多事件类型...
          // case "PullRequestEvent":
          //   if (event.payload.action === "opened") {
          //     output = `Opened a Pull Request in ${repoName}`;
          //   }
          //   break;
  
          default:
            console.log(`--undefined event: ${Type}`);
            // 如果是我们不关心的事件类型，就跳过
            break;
        }
  
        // 如果 output 不是空字符串（意味着我们处理了它），就打印出来
        if (output) {
          console.log(`- ${output}`);
        }
      });
  
    } catch (error) {
      console.error("获取数据失败:", error.message);
    }
  }
  
  // 运行主函数 (这一行也不用变)
  main();
