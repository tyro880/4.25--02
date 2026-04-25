const express = require('express');
const Database = require('better-sqlite3');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const db = new Database('forum.db');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));

db.exec(`
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    author TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    views INTEGER DEFAULT 0
  );
  
  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    author TEXT DEFAULT '匿名用户',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES posts(id)
  );
`);

function relativeTime(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now - date;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) {
    return '刚刚';
  } else if (diffMin < 60) {
    return `${diffMin}分钟前`;
  } else if (diffHour < 24) {
    return `${diffHour}小时前`;
  } else if (diffDay === 1) {
    return '昨天';
  } else if (diffDay < 7) {
    return `${diffDay}天前`;
  } else {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

function extractTags(title, content) {
  const tags = [];
  const text = (title + ' ' + content).toLowerCase();
  
  const tagMap = {
    '技术': ['技术', '前端', '后端', 'javascript', 'js', 'node', 'react', 'vue', 'angular', 'python', 'java', 'go', 'css', 'html', '代码', '编程', '开发', '框架', '插件'],
    '生活': ['生活', '周末', '爬山', '户外', '旅游', '美食', '电影', '音乐', '游戏', '运动', '健身'],
    '问答': ['请教', '问题', '为什么', '哪个', '如何', '怎么', '什么', '推荐', '哪个好', '求助', '疑问'],
    '分享': ['分享', '推荐', '记录', '学习', '心得', '经验', '技巧', '好用', '推荐'],
    '讨论': ['话题', '讨论', '征集', '建议', '哪个', '选择', '比较'],
    '书籍': ['书籍', '书', '读书', '阅读'],
    '职场': ['工作', '职场', '面试', '简历', '薪资', '加班']
  };

  for (const [tag, keywords] of Object.entries(tagMap)) {
    for (const keyword of keywords) {
      if (text.includes(keyword.toLowerCase())) {
        if (!tags.includes(tag)) {
          tags.push(tag);
        }
        break;
      }
    }
  }

  if (tags.length === 0) {
    tags.push('其他');
  }

  return tags;
}

function getSidebarData() {
  const hotPosts = db.prepare(`
    SELECT p.id, p.title, p.views, 
           (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
    FROM posts p
    ORDER BY p.views DESC
    LIMIT 5
  `).all();

  const allPosts = db.prepare('SELECT id, title, content FROM posts').all();
  const tagCounts = {};
  allPosts.forEach(post => {
    const tags = extractTags(post.title, post.content);
    tags.forEach(tag => {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    });
  });

  const tags = Object.entries(tagCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const totalPosts = db.prepare('SELECT COUNT(*) as count FROM posts').get().count;
  const totalComments = db.prepare('SELECT COUNT(*) as count FROM comments').get().count;
  const distinctAuthors = db.prepare("SELECT COUNT(DISTINCT author) as count FROM posts WHERE author != '匿名用户'").get().count;
  
  const today = new Date().toISOString().split('T')[0];
  const todayPosts = db.prepare(`
    SELECT COUNT(*) as count FROM posts 
    WHERE date(created_at) = ?
  `).get(today).count;

  return {
    hotPosts,
    tags,
    stats: {
      totalPosts,
      totalComments,
      totalUsers: distinctAuthors + 1,
      todayPosts
    }
  };
}

function truncateContent(content, maxLength = 80) {
  if (content.length <= maxLength) {
    return content;
  }
  return content.substring(0, maxLength) + '...';
}

const postCount = db.prepare('SELECT COUNT(*) as count FROM posts').get().count;

if (postCount === 0) {
  const mockPosts = [
    { title: '欢迎来到简易论坛！', content: '这是一个基于Express + SQLite + EJS构建的简易论坛系统。欢迎大家在此交流讨论。', author: '管理员' },
    { title: '如何正确使用Markdown格式发帖', content: '在本论坛中，虽然暂时不支持Markdown渲染，但你可以按照自己喜欢的方式组织内容。发帖时请遵守社区规范，文明发言。', author: '版主A' },
    { title: '今日话题：你最喜欢的前端框架是什么？', content: '现在前端框架层出不穷，React、Vue、Angular、Svelte... 你最喜欢哪一个？为什么？欢迎分享你的使用经验和心得。', author: '技术达人' },
    { title: '分享一个好用的VS Code插件', content: '推荐大家使用"Prettier"插件，它可以帮助你自动格式化代码，保持代码风格的一致性。配置也很简单，值得一试！', author: '码农小张' },
    { title: '周末有人一起去爬山吗？', content: '坐标北京，周末想去香山走走，有没有同好？预计早上8点出发，下午4点左右返回。有意者请留言。', author: '户外爱好者' },
    { title: '请教一个JavaScript异步问题', content: '最近在学习Promise和async/await，有些概念还是不太清楚。比如await到底在等待什么？有没有大神能用通俗易懂的方式解释一下？', author: '前端新手' },
    { title: '推荐几本值得一读的技术书籍', content: '1.《JavaScript高级程序设计》- 前端必看\n2.《算法导论》- 打牢基础\n3.《设计模式》- 提高代码质量\n4.《代码整洁之道》- 写出好代码\n大家还有什么补充？', author: '书虫程序员' },
    { title: 'Node.js和Python哪个更适合后端开发？', content: '这是一个老生常谈的问题了。从性能、生态、开发效率等多个角度来看，你会如何选择？欢迎分享你的项目经验。', author: '架构师小明' },
    { title: '记录一下今天学习的CSS技巧', content: '今天学到了使用CSS Grid实现复杂布局，真的太方便了！以前用float和position总是出各种问题，现在用Grid一切都变得简单了。推荐大家都来学习一下。', author: 'CSS爱好者' },
    { title: '征集论坛新功能建议', content: '为了让论坛更好用，现在向大家征集功能建议。你希望看到哪些新功能？比如点赞、收藏、标签系统等。请在下方留言，我们会认真考虑每一条建议！', author: '产品经理' },
    { title: 'JavaScript中的闭包是什么？', content: '闭包是JavaScript中一个重要的概念。简单来说，闭包就是能够读取其他函数内部变量的函数。在本质上，闭包是将函数内部和函数外部连接起来的桥梁。', author: 'JS大师' },
    { title: '周末想去看电影，有什么推荐吗？', content: '最近有什么好看的电影上映？科幻片、动作片、喜剧片都可以，大家推荐一下呗。最好是近期上映的，IMDb评分高一些的。', author: '电影迷' },
    { title: 'Python入门：从零基础到第一个项目', content: 'Python是一门非常适合初学者的编程语言。本文将带你从安装Python开始，学习基础语法，最后完成一个简单的项目。让我们开始吧！', author: 'Python导师' },
    { title: '职场新人如何快速融入团队？', content: '作为一名刚入职的新人，如何快速融入团队是一个很重要的问题。本文分享一些经验：1. 主动沟通 2. 多问问题 3. 认真完成任务 4. 积极参与团队活动。', author: '职场老司机' },
    { title: '分享我的健身计划', content: '健身已经坚持了半年，分享一下我的计划：周一胸+三头，周二背+二头，周三休息，周四肩+核心，周五腿+有氧，周末休息或轻量运动。大家有什么建议吗？', author: '健身达人' },
  ];

  const insertPost = db.prepare('INSERT INTO posts (title, content, author) VALUES (?, ?, ?)');
  
  mockPosts.forEach((post, index) => {
    const result = insertPost.run(post.title, post.content, post.author);
    
    if (index % 2 === 0) {
      const comments = [
        '说得太好了，我完全同意！',
        '这个问题我也遇到过，感谢分享。',
        '学习了，收藏备用。'
      ];
      const insertComment = db.prepare('INSERT INTO comments (post_id, content, author) VALUES (?, ?, ?)');
      comments.forEach(comment => {
        insertComment.run(result.lastInsertRowid, comment, ['热心网友', '路人甲', '匿名用户'][Math.floor(Math.random() * 3)]);
      });
    }
  });
  
  db.prepare('UPDATE posts SET views = views + 50 WHERE id = 3').run();
  db.prepare('UPDATE posts SET views = views + 35 WHERE id = 8').run();
  db.prepare('UPDATE posts SET views = views + 28 WHERE id = 6').run();
  db.prepare('UPDATE posts SET views = views + 20 WHERE id = 11').run();
  db.prepare('UPDATE posts SET views = views + 15 WHERE id = 4').run();
  
  console.log('Mock数据已插入');
}

const POSTS_PER_PAGE = 10;

app.get('/', (req, res) => {
  const sort = req.query.sort || 'latest';
  const page = parseInt(req.query.page) || 1;
  const offset = (page - 1) * POSTS_PER_PAGE;
  
  let orderBy = 'created_at DESC';
  if (sort === 'hot') {
    orderBy = 'views DESC';
  }
  
  const totalPosts = db.prepare('SELECT COUNT(*) as count FROM posts').get().count;
  const totalPages = Math.ceil(totalPosts / POSTS_PER_PAGE);
  
  const posts = db.prepare(`
    SELECT p.*, 
           (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
    FROM posts p
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(POSTS_PER_PAGE, offset);
  
  posts.forEach(post => {
    post.relativeTime = relativeTime(post.created_at);
    post.summary = truncateContent(post.content);
    post.tags = extractTags(post.title, post.content);
  });
  
  const sidebar = getSidebarData();
  sidebar.hotPosts.forEach(post => {
    post.relativeTime = relativeTime(post.created_at);
  });
  
  res.render('index', { 
    posts, 
    sort, 
    query: '',
    pagination: {
      currentPage: page,
      totalPages,
      totalPosts,
      hasPrev: page > 1,
      hasNext: page < totalPages
    },
    sidebar
  });
});

app.get('/search', (req, res) => {
  const query = req.query.q || '';
  const sort = req.query.sort || 'latest';
  const page = parseInt(req.query.page) || 1;
  const offset = (page - 1) * POSTS_PER_PAGE;
  
  let orderBy = 'created_at DESC';
  if (sort === 'hot') {
    orderBy = 'views DESC';
  }
  
  let posts;
  let totalPosts;
  
  if (query.trim()) {
    totalPosts = db.prepare(`
      SELECT COUNT(*) as count FROM posts 
      WHERE title LIKE ?
    `).get(`%${query}%`).count;
    
    posts = db.prepare(`
      SELECT p.*, 
             (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
      FROM posts p
      WHERE p.title LIKE ?
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(`%${query}%`, POSTS_PER_PAGE, offset);
  } else {
    totalPosts = db.prepare('SELECT COUNT(*) as count FROM posts').get().count;
    posts = db.prepare(`
      SELECT p.*, 
             (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
      FROM posts p
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(POSTS_PER_PAGE, offset);
  }
  
  const totalPages = Math.ceil(totalPosts / POSTS_PER_PAGE);
  
  posts.forEach(post => {
    post.relativeTime = relativeTime(post.created_at);
    post.summary = truncateContent(post.content);
    post.tags = extractTags(post.title, post.content);
  });
  
  const sidebar = getSidebarData();
  sidebar.hotPosts.forEach(post => {
    post.relativeTime = relativeTime(post.created_at);
  });
  
  res.render('index', { 
    posts, 
    sort, 
    query,
    pagination: {
      currentPage: page,
      totalPages,
      totalPosts,
      hasPrev: page > 1,
      hasNext: page < totalPages
    },
    sidebar
  });
});

app.get('/create', (req, res) => {
  res.render('create');
});

app.post('/create', (req, res) => {
  const { title, content, author } = req.body;
  
  if (!title || !content) {
    return res.render('create', { error: '标题和内容不能为空' });
  }
  
  db.prepare('INSERT INTO posts (title, content, author) VALUES (?, ?, ?)').run(
    title, 
    content, 
    author || '匿名用户'
  );
  
  res.redirect('/');
});

app.get('/post/:id', (req, res) => {
  const postId = req.params.id;
  
  db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(postId);
  
  const post = db.prepare(`
    SELECT p.*, 
           (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
    FROM posts p
    WHERE p.id = ?
  `).get(postId);
  
  if (!post) {
    return res.status(404).render('404');
  }
  
  post.relativeTime = relativeTime(post.created_at);
  post.tags = extractTags(post.title, post.content);
  
  const comments = db.prepare('SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC').all(postId);
  comments.forEach(comment => {
    comment.relativeTime = relativeTime(comment.created_at);
  });
  
  const sidebar = getSidebarData();
  sidebar.hotPosts.forEach(p => {
    p.relativeTime = relativeTime(p.created_at);
  });
  
  res.render('post', { post, comments, sidebar });
});

app.post('/post/:id/comment', (req, res) => {
  const postId = req.params.id;
  const { content, author } = req.body;
  
  if (!content) {
    return res.redirect(`/post/${postId}?error=评论内容不能为空`);
  }
  
  db.prepare('INSERT INTO comments (post_id, content, author) VALUES (?, ?, ?)').run(
    postId,
    content,
    author || '匿名用户'
  );
  
  res.redirect(`/post/${postId}`);
});

app.listen(3000, () => {
  console.log('论坛系统已启动，访问 http://localhost:3000');
});
