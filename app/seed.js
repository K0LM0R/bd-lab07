// Заповнення БД blog: 20 користувачів, 10 категорій, 60 постів, 240+ коментарів
const { MongoClient } = require('mongodb');
const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27018';
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
(async () => {
  const c = await MongoClient.connect(uri); const db = c.db('blog');
  await db.dropDatabase();
  await db.createCollection('users', { validator: { $jsonSchema: { bsonType: 'object', required: ['username','email','role'],
    properties: { username:{bsonType:'string',minLength:3}, email:{bsonType:'string',pattern:'^.+@.+\\..+$'}, role:{enum:['author','reader','admin']} } } } });
  await db.createCollection('categories', { validator: { $jsonSchema: { bsonType:'object', required:['name','slug'] } } });
  await db.createCollection('posts', { validator: { $jsonSchema: { bsonType:'object', required:['title','content','author_id','category','created_at'],
    properties: { title:{bsonType:'string',minLength:5}, tags:{bsonType:'array',items:{bsonType:'string'}}, likes:{bsonType:'int'}, dislikes:{bsonType:'int'}, views:{bsonType:'int'},
      comments:{bsonType:'array',items:{bsonType:'object',required:['text','user','status'],properties:{status:{enum:['pending','approved','rejected']}}}} } } } });
  await db.collection('users').createIndex({ username: 1 }, { unique: true });
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('categories').createIndex({ slug: 1 }, { unique: true });
  const roles = ['author','author','author','author','reader','reader','reader','admin'];
  const users = Array.from({length:20},(_,i)=>({ username:'user'+(i+1), email:`user${i+1}@blog.ua`, role: i<8?'author':(i===19?'admin':'reader'), created_at:new Date(2024,0,1+i) }));
  const ur = await db.collection('users').insertMany(users); const uids = Object.values(ur.insertedIds);
  const catNames = ['Технології','Наука','Подорожі','Кулінарія','Спорт','Музика','Кіно','Книги','Освіта','Здоров\'я'];
  const cats = catNames.map((n,i)=>({ name:n, slug:'cat'+(i+1) }));
  await db.collection('categories').insertMany(cats);
  const tagPool = ['mongodb','nodejs','javascript','ai','україна','огляд','поради','новини','tutorial','база-даних','web','огляд-книг'];
  const words = 'база даних документ колекція індекс запит агрегація сервер клієнт програмування розробка тестування архітектура продуктивність безпека хмара мережа алгоритм структура'.split(' ');
  const sent = (n)=>Array.from({length:n},()=>rnd(words)).join(' ');
  const posts = Array.from({length:60},(_,i)=>{
    const nc = 4 + (i%3);
    return { title:`Стаття №${i+1}: ${sent(3)}`, content:`Це змістовний текст статті №${i+1}. ${sent(25)}.`,
      author_id: uids[i%8], category: rnd(catNames), tags:[rnd(tagPool),rnd(tagPool),rnd(tagPool)].filter((v,k,a)=>a.indexOf(v)===k),
      created_at:new Date(2024,i%12,1+(i%27),10), views:NumberInt(Math.floor(Math.random()*500)), likes:NumberInt(Math.floor(Math.random()*40)), dislikes:NumberInt(Math.floor(Math.random()*5)),
      location:{type:'Point',coordinates:[24.0+Math.random(),50.5+Math.random()]},
      comments:Array.from({length:nc},(_,k)=>({ user:'user'+(1+(i+k)%20), text:'Коментар: '+sent(6), status:rnd(['approved','approved','approved','pending','rejected']), created_at:new Date(2024,i%12,2+(i%26)) })) };
  });
  function NumberInt(x){return x;}
  await db.collection('posts').insertMany(posts.map(p=>({...p,views:p.views|0,likes:p.likes|0,dislikes:p.dislikes|0})).map(p=>{ // BSON int32
    const {Int32}=require('mongodb'); return {...p,views:new Int32(p.views),likes:new Int32(p.likes),dislikes:new Int32(p.dislikes)}; }));
  const P = db.collection('posts');
  await P.createIndex({ author_id: 1, created_at: -1 });
  await P.createIndex({ category: 1 });
  await P.createIndex({ tags: 1 });
  await P.createIndex({ created_at: -1 });
  await P.createIndex({ title: 'text', content: 'text' }, { default_language: 'none' });
  console.log('users', await db.collection('users').countDocuments(), 'categories', await db.collection('categories').countDocuments(), 'posts', await P.countDocuments(),
    'comments', (await P.aggregate([{$group:{_id:null,n:{$sum:{$size:'$comments'}}}}]).toArray())[0].n);
  await c.close();
})().catch(e=>{console.error(e);process.exit(1)});
