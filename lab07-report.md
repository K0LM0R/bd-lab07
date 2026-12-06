# Лабораторна робота 7. Повний цикл розробки NoSQL застосунку з інтеграцією

## Загальна інформація

**Здобувач освіти:** Морозюк Микола Вікторович  
**Група:** ІПЗ-32  
**Обраний рівень складності:** 2

## Виконання завдань


### 1. Схема даних і валідація

Колекції: `users` (ролі author/reader/admin), `posts` (вбудовані коментарі зі статусами pending/approved/rejected, теги, лічильники лайків/переглядів, геоточка), `categories`. Валідація схеми виконується через `$jsonSchema` (див. `app/seed.js`).

#### 1. Колекції та кількість документів

```javascript
({users:db.users.countDocuments(),categories:db.categories.countDocuments(),posts:db.posts.countDocuments(),
 comments:db.posts.aggregate([{$group:{_id:null,n:{$sum:{$size:"$comments"}}}}]).toArray()[0].n})
```

Пояснення: 20 користувачів, 10 категорій, 60 постів, 300 коментарів — вимоги виконано.

![Результат запиту 1](screenshots/q01.png)

#### 2. Перевірка валідації: пост без обов'язкових полів відхиляється

```javascript
try { db.posts.insertOne({title:"x"}) } catch(e) { print(e.errmsg) }
```

![Результат запиту 2](screenshots/q02.png)


### 2. Агрегаційні запити

#### 3. Топ-10 авторів за кількістю постів

```javascript
db.posts.aggregate([{$group:{_id:"$author_id",posts:{$sum:1}}},{$sort:{posts:-1}},{$limit:10},{$lookup:{from:"users",localField:"_id",foreignField:"_id",as:"u"}},{$project:{_id:0,author:{$first:"$u.username"},posts:1}}]).toArray()
```

![Результат запиту 3](screenshots/q03.png)

#### 4. Популярні категорії

```javascript
db.posts.aggregate([{$group:{_id:"$category",posts:{$sum:1}}},{$sort:{posts:-1}}]).toArray()
```

![Результат запиту 4](screenshots/q04.png)

#### 5. Статистика коментарів

```javascript
db.posts.aggregate([{$group:{_id:null,total:{$sum:{$size:"$comments"}},avg_per_post:{$avg:{$size:"$comments"}}}}]).toArray()
```

![Результат запиту 5](screenshots/q05.png)


### 3. Індекси

#### 6. Індекси колекції posts (автор+дата, категорія, теги, дата, повнотекстовий)

```javascript
db.posts.getIndexes().map(i=>i.name)
```

![Результат запиту 6](screenshots/q06.png)

#### 7. Перевірка: пошук за категорією використовує індекс

```javascript
db.posts.find({category:"Технології"}).explain("executionStats").queryPlanner.winningPlan.inputStage.stage
```

![Результат запиту 7](screenshots/q07.png)


### Рівень 2: функціональність

#### 8. Пошук за кількома тегами ($all)

```javascript
db.posts.find({tags:{$all:["mongodb","nodejs"]}},{title:1,tags:1,_id:0}).toArray()
```

![Результат запиту 8](screenshots/q08.png)

#### 9. Повнотекстовий пошук ($text) із ранжуванням

```javascript
db.posts.find({$text:{$search:"архітектура"}},{title:1,score:{$meta:"textScore"},_id:0}).sort({score:{$meta:"textScore"}}).limit(3).toArray()
```

![Результат запиту 9](screenshots/q09.png)

#### 10. Пагінація через aggregation ($facet, $skip, $limit)

```javascript
db.posts.aggregate([{$sort:{created_at:-1}},{$facet:{total:[{$count:"n"}],page2:[{$skip:6},{$limit:6},{$project:{title:1,_id:0}}]}}]).toArray()
```

![Результат запиту 10](screenshots/q10.png)

#### 11. Лайки та перегляди: атомарна інкрементація

```javascript
db.posts.findOneAndUpdate({title:/Стаття №1:/},{$inc:{likes:1,views:1}},{returnDocument:"after",projection:{title:1,likes:1,views:1,_id:0}})
```

![Результат запиту 11](screenshots/q11.png)

#### 12. Модерація коментарів: кількість за статусами

```javascript
db.posts.aggregate([{$unwind:"$comments"},{$group:{_id:"$comments.status",n:{$sum:1}}}]).toArray()
```

![Результат запиту 12](screenshots/q12.png)


### 4. Веб-інтерфейс (Node.js + Express)

Серверна частина — `app/server.js` (REST API), клієнтська — `app/public/index.html`. Запуск: `npm install && node seed.js && node server.js`, далі відкрити http://localhost:3000.

**Список статей із пагінацією**

![Список статей із пагінацією](screenshots/ui1_list.png)

**Пошук за кількома тегами (mongodb, nodejs)**

![Пошук за кількома тегами (mongodb, nodejs)](screenshots/ui2_tags.png)

**Повнотекстовий пошук, деталі статті, лайки та схвалені коментарі**

![Повнотекстовий пошук, деталі статті, лайки та схвалені коментарі](screenshots/ui3_detail_search.png)

**Форма додавання нової статті**

![Форма додавання нової статті](screenshots/ui4_add.png)

**Модерація коментарів**

![Модерація коментарів](screenshots/ui5_moderation.png)

**Статистика**

![Статистика](screenshots/ui6_stats.png)


## Висновки

Розроблено повний цикл NoSQL-застосунку: схема з валідацією, наповнення даними (20/10/60/300), агрегації, індекси, REST API на Express та веб-інтерфейс з пагінацією, пошуком за тегами й текстом, лайками, переглядами, модерацією коментарів і формою додавання статей.

**Самооцінка**: 4

**Обґрунтування**: виконано рівні 1 і 2; рівень 3 не виконувався.
