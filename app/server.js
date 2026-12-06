const express = require('express');
const { MongoClient, ObjectId, Int32 } = require('mongodb');
const app = express(); app.use(express.json()); app.use(express.static('public'));
const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27018';
let db;
// Список постів: пагінація + пошук за тегами (усі вказані) + повнотекстовий пошук (aggregation pipeline)
app.get('/api/posts', async (req, res) => {
  const page = Math.max(1, +req.query.page || 1), limit = 6;
  const match = {};
  if (req.query.tags) match.tags = { $all: req.query.tags.split(',').filter(Boolean) };
  if (req.query.category) match.category = req.query.category;
  if (req.query.q) match.$text = { $search: req.query.q };
  const [r] = await db.collection('posts').aggregate([
    { $match: match }, { $sort: { created_at: -1 } },
    { $facet: { total: [{ $count: 'n' }],
      items: [{ $skip: (page - 1) * limit }, { $limit: limit },
        { $lookup: { from: 'users', localField: 'author_id', foreignField: '_id', as: 'author' } }, { $unwind: '$author' },
        { $project: { title: 1, category: 1, tags: 1, views: 1, likes: 1, dislikes: 1, created_at: 1, author: '$author.username',
          comments_count: { $size: { $filter: { input: '$comments', cond: { $eq: ['$$this.status', 'approved'] } } } } } }] } }]).toArray();
  res.json({ page, pages: Math.ceil((r.total[0]?.n || 0) / limit), total: r.total[0]?.n || 0, items: r.items });
});
// Деталі поста + лічильник переглядів
app.get('/api/posts/:id', async (req, res) => {
  const r = await db.collection('posts').findOneAndUpdate({ _id: new ObjectId(req.params.id) }, { $inc: { views: 1 } }, { returnDocument: 'after' });
  if (!r) return res.status(404).json({ error: 'Not found' });
  r.comments = r.comments.filter(c => c.status === 'approved'); res.json(r);
});
app.post('/api/posts', async (req, res) => {
  const { title, content, category, tags } = req.body;
  const author = await db.collection('users').findOne({ role: 'author' });
  try {
    const r = await db.collection('posts').insertOne({ title, content, category, tags: (tags || []).filter(Boolean), author_id: author._id, created_at: new Date(),
      views: new Int32(0), likes: new Int32(0), dislikes: new Int32(0), comments: [] });
    res.status(201).json({ id: r.insertedId });
  } catch (e) { res.status(400).json({ error: 'Валідація схеми не пройдена' }); }
});
app.post('/api/posts/:id/vote', async (req, res) => {
  const f = req.body.type === 'like' ? 'likes' : 'dislikes';
  const r = await db.collection('posts').findOneAndUpdate({ _id: new ObjectId(req.params.id) }, { $inc: { [f]: 1 } }, { returnDocument: 'after', projection: { likes: 1, dislikes: 1 } });
  res.json(r);
});
// Додавання коментаря — одразу в статусі pending (модерація)
app.post('/api/posts/:id/comments', async (req, res) => {
  await db.collection('posts').updateOne({ _id: new ObjectId(req.params.id) }, { $push: { comments: { user: req.body.user || 'гість', text: req.body.text, status: 'pending', created_at: new Date() } } });
  res.status(201).json({ ok: true });
});
// Модерація: список очікуючих і зміна статусу
app.get('/api/moderation', async (req, res) => {
  res.json(await db.collection('posts').aggregate([{ $unwind: { path: '$comments', includeArrayIndex: 'idx' } }, { $match: { 'comments.status': 'pending' } },
    { $project: { post: '$title', idx: 1, comment: '$comments' } }, { $limit: 20 }]).toArray());
});
app.post('/api/moderation', async (req, res) => {
  await db.collection('posts').updateOne({ _id: new ObjectId(req.body.id) }, { $set: { [`comments.${req.body.idx}.status`]: req.body.status } });
  res.json({ ok: true });
});
app.get('/api/stats', async (req, res) => {
  const P = db.collection('posts');
  res.json({
    topAuthors: await P.aggregate([{ $group: { _id: '$author_id', posts: { $sum: 1 } } }, { $sort: { posts: -1 } }, { $limit: 10 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } }, { $project: { _id: 0, author: { $first: '$u.username' }, posts: 1 } }]).toArray(),
    topCategories: await P.aggregate([{ $group: { _id: '$category', posts: { $sum: 1 } } }, { $sort: { posts: -1 } }]).toArray(),
    comments: (await P.aggregate([{ $group: { _id: null, total: { $sum: { $size: '$comments' } }, avg: { $avg: { $size: '$comments' } } } }]).toArray())[0] });
});
MongoClient.connect(uri).then(c => { db = c.db('blog'); app.listen(3000, () => console.log('http://localhost:3000')); });
