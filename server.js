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
  
  console.log('Mock数据已插入');
}

app.get('/', (req, res) => {
  const sort = req.query.sort || 'latest';
  let orderBy = 'created_at DESC';
  
  if (sort === 'hot') {
    orderBy = 'views DESC';
  }
  
  const posts = db.prepare(`
    SELECT p.*, 
           (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
    FROM posts p
    ORDER BY ${orderBy}
  `).all();
  
  res.render('index', { posts, sort, query: '' });
});

app.get('/search', (req, res) => {
  const query = req.query.q || '';
  const sort = req.query.sort || 'latest';
  let orderBy = 'created_at DESC';
  
  if (sort === 'hot') {
    orderBy = 'views DESC';
  }
  
  let posts;
  if (query.trim()) {
    posts = db.prepare(`
      SELECT p.*, 
             (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
      FROM posts p
      WHERE p.title LIKE ?
      ORDER BY ${orderBy}
    `).all(`%${query}%`);
  } else {
    posts = db.prepare(`
      SELECT p.*, 
             (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
      FROM posts p
      ORDER BY ${orderBy}
    `).all();
  }
  
  res.render('index', { posts, sort, query });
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
  
  const comments = db.prepare('SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC').all(postId);
  
  res.render('post', { post, comments });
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
