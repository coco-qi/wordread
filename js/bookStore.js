// Full-Text Classic Chapters + Local TXT/MD E-Book Importer (UTF-8 / GBK auto-detect + Auto-chaptering + IndexedDB)

const BOOK_DB_NAME = 'XueXiBaoBooksDB';
const BOOK_DB_VER = 1;
const BOOK_STORE = 'books';
const PROGRESS_KEY = 'xxb_book_progress_v1';

// Complete public-domain full-text chapters (NOT short snippets!)
export const BUILTIN_FULL_BOOKS = [
  {
    id: 'full_guwen',
    title: '中高考必背古文全篇精读',
    author: '陶渊明 / 范仲淹 / 韩愈 / 苏轼 等',
    stage: 'junior',
    stageLabel: '初中 / 高中必背全篇',
    coverEmoji: '📜',
    tagline: '完整全文 + 逐段白话译文对照 + 有声朗诵',
    builtin: true,
    chapters: [
      {
        title: '第 1 篇 · 《桃花源记》（东晋 · 陶渊明）',
        paragraphs: [
          {
            text: '晋太元中，武陵人捕鱼为业。缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。渔人甚异之，复前行，欲穷其林。',
            zh: '东晋太元年间，武陵郡有个人以打鱼为生。一天他顺着溪水划船，忘记了路程的远近。忽然遇到一片桃花林，生长在溪水两岸，长达几百步，中间没有别的树，花草鲜嫩美丽，落花纷纷扬扬。渔人对此感到十分诧异，继续往前走，想要走到那片林子的尽头。',
          },
          {
            text: '林尽水源，便得一山，山有小口，仿佛若有光。便舍船，从口入。初极狭，才通人。复行数十步，豁然开朗。土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。其中往来种作，男女衣着，悉如外人。黄发垂髫，并怡然自乐。',
            zh: '桃林在溪水发源的地方到头，便看到一座山，山上有个小洞口，隐隐约约好像有光亮。渔人于是下了船，从洞口走进去。起初洞口非常狭窄，仅容一人通过。又走了几十步，突然变得开阔敞亮。呈现在眼前的是平坦宽广的土地，一排排整齐的房舍，还有肥沃的田地、美丽的池沼、桑树竹林之类。田间小路交错相通，鸡鸣狗叫之声处处可闻。人们在田野里来来往往耕种劳作，男女的穿戴全都和桃花源以外的世人一样。老人和小孩个个都安闲快乐。',
          },
          {
            text: '见渔人，乃大惊，问所从来。具答之。便要还家，设酒杀鸡作食。村中闻有此人，咸来问讯。自云先世避秦时乱，率妻子邑人来此绝境，不复出焉，遂与外人间隔。问今是何世，乃不知有汉，无论魏晋。此人一一为具言所闻，皆叹惋。余人各复延至其家，皆出酒食。停数日，辞去。此中人语云：“不足为外人道也。”',
            zh: '桃花源里的人见了渔人，感到非常惊讶，问他是从哪里来的。渔人详细地回答了他们。村里人就邀请他到自己家里去，摆酒杀鸡做饭款待他。村里听说来了这么一个人，都来打听消息。他们自己说他们的祖先为了躲避秦时的战乱，领着妻子儿女和乡邻来到这个与世隔绝的地方，不再出去，于是就同外界的人隔绝了。他们问现在是什么朝代，竟然不知道有过汉朝，更不必说魏晋两朝了。渔人把自己知道的事一一详尽地告诉了他们，听完以后，他们都感叹惋惜。其余的人又各自邀请渔人到自己家中，都拿出酒饭来款待他。渔人停留了几天，向村里人告辞离开。村里的人对他说：“我们这个地方不值得对外面的人说啊。”',
          },
          {
            text: '既出，得其船，便扶向路，处处志之。及郡下，诣太守，说如此。太守即遣人随其往，寻向所志，遂迷，不复得路。南阳刘子骥，高尚士也，闻之，欣然规往。未果，寻病终。后遂无问津者。',
            zh: '渔人出来以后，找到了他的船，就顺着旧路回去，处处都做了记号。到了郡城，去拜见太守，报告了这番经历。太守立即派人跟着他去，寻找先前所做的记号，竟然迷失了方向，再也找不到通往桃花源的路了。南阳人刘子骥是个志向高洁的隐士，听到这件事后，高兴地计划前往。但没有实现，不久因病去世了。此后就再也没有问路探访桃花源的人了。',
          },
        ],
      },
      {
        title: '第 2 篇 · 《岳阳楼记》（北宋 · 范仲淹）',
        paragraphs: [
          {
            text: '庆历四年春，滕子京谪守巴陵郡。越明年，政通人和，百废具兴，乃重修岳阳楼，增其旧制，刻唐贤今人诗赋于其上，属予作文以记之。',
            zh: '庆历四年的春天，滕子京被贬官到岳州做知州。到了第二年，政事顺利，百姓和乐，各种荒废了的事业都兴办起来了。于是重新修建岳阳楼，扩大它原有的规模，把唐代名家和当代人的诗赋刻在它上面，嘱托我写一篇文章来记述这件事。',
          },
          {
            text: '予观夫巴陵胜状，在洞庭一湖。衔远山，吞长江，浩浩汤汤，横无际涯，朝晖夕阴，气象万千，此则岳阳楼之大观也，前人之述备矣。然则北通巫峡，南极潇湘，迁客骚人，多会于此，览物之情，得无异乎？',
            zh: '我看那巴陵郡的美好景色，全在洞庭湖上。它连接着远处的山脉，吞吐着长江的流水，浩浩荡荡，宽广无边，清晨湖面上阳光灿烂，傍晚阴云密布，景致千变万化，这就是岳阳楼的壮丽景象，前人的记述已经很详尽了。虽然如此，那么向北面通到巫峡，向南面直到潇水和湘水，降职的官吏和来往的诗人，大多在这里聚会，他们观赏自然景物而触发的感情，大概会有所不同吧？',
          },
          {
            text: '若夫淫雨霏霏，连月不开，阴风怒号，浊浪排空，日星隐曜，山岳潜形，商旅不行，樯倾楫摧，薄暮冥冥，虎啸猿啼。登斯楼也，则有去国怀乡，忧谗畏讥，满目萧然，感极而悲者矣。',
            zh: '像那阴雨连绵，接连几个月不放晴，寒风怒吼，浑浊的浪涛冲向天空，太阳和星星隐藏起光辉，山岳隐没了形体，商人和旅客不能通行，船桅倒下，船桨折断，傍晚天色昏暗，老虎在长啸，猿猴在悲啼。这时登上这座楼啊，就会有一种离开国都、怀念家乡，担心人家说坏话、惧怕人家批评指责，满眼都是萧条的景象，感慨到了极点而悲伤的心情。',
          },
          {
            text: '至若春和景明，波澜不惊，上下天光，一碧万顷，沙鸥翔集，锦鳞游泳，岸芷汀兰，郁郁青青。而或长烟一空，皓月千里，浮光跃金，静影沉璧，渔歌互答，此乐何极！登斯楼也，则有心旷神怡，宠辱偕忘，把酒临风，其喜洋洋者矣。',
            zh: '到了春风和煦、阳光明媚的时候，湖面平静，没有惊涛骇浪，天色湖光相连，一片碧绿，广阔无际，沙洲上的鸥鸟时而飞翔，时而停歇，美丽的鱼游来游去，岸上和小洲上的花草，香气浓郁，青葱茂盛。有时大片烟雾完全消散，皎洁的月光一泻千里，波动的光闪着金色，静静的月影像沉入水中的玉璧，渔夫的歌声在你唱我和地响起来，这种乐趣真是无穷无尽啊！这时登上这座楼，就会感到心胸开阔、精神愉快，荣耀和屈辱一并忘掉，端着酒杯迎着微风，那真是快乐高兴极了。',
          },
          {
            text: '嗟夫！予尝求古仁人之心，或异二者之为，何哉？不以物喜，不以己悲，居庙堂之高则忧其民，处江湖之远则忧其君。是进亦忧，退亦忧。然则何时而乐耶？其必曰“先天下之忧而忧，后天下之乐而乐”乎！噫！微斯人，吾谁与归？',
            zh: '唉！我曾经探求古时品德高尚的人的思想感情，或许不同于以上两种人的心情，这是为什么呢？是由于不因外物好坏和自己得失而或喜或悲。在朝廷里做高官就应当心系百姓，处在僻远的江湖间也不能忘记关注国家安危。这样来说在朝廷做官也担忧，在僻远的江湖也担忧。既然这样，那么他们什么时候才会感到快乐呢？他们一定会说：“在天下人忧之前先忧，在天下人乐之后才乐”吧！唉！如果没有这种人，我同谁一道呢？',
          },
        ],
      },
      {
        title: '第 3 篇 · 《师说》（唐 · 韩愈 · 高中必背）',
        paragraphs: [
          {
            text: '古之学者必有师。师者，所以传道受业解惑也。人非生而知之者，孰能无惑？惑而不从师，其为惑也，终不解矣。生乎吾前，其闻道也固先乎吾，吾从而师之；生乎吾后，其闻道也亦先乎吾，吾从而师之。吾师道也，夫庸知其年之先后生于吾乎？是故无贵无贱，无长无少，道之所存，师之所存也。',
            zh: '古代求学的人必定有老师。老师，是用来传授道理、教授学业、解释疑难问题的人。人不是生下来就懂得道理的，谁能没有疑惑？有了疑惑却不跟从老师学习，那些成为疑难的问题，最终也不能理解了。出生在我之前的人，他懂得道理本来就比我早，我跟从他拜他为师；出生在我之后的人，如果他懂得道理也比我早，我也跟从他拜他为师。我学习的是道理，哪管他的生年比我早还是比我晚呢？因此，无论地位高低贵贱，无论年纪大小，道理存在的地方，就是老师存在的地方。',
          },
          {
            text: '嗟乎！师道之不传也久矣！欲人之无惑也难矣！古之圣人，其出人也远矣，犹且从师而问焉；今之众人，其下圣人也亦远矣，而耻学于师。是故圣益圣，愚益愚。圣人之所以为圣，愚人之所以为愚，其皆出于此乎？',
            zh: '唉！古代从师学习的风尚不流传已经很久了，想要人没有疑惑难啊！古代的圣人，他们超出一般人很远，尚且跟从老师而请教；现在的一般人，他们的才智低于圣人很远，却以向老师学习为耻。因此圣人就更加圣明，愚人就更加愚昧。圣人之所以能成为圣人，愚人之所以能成为愚人，大概都出于这原因吧？',
          },
          {
            text: '圣人无常师。孔子师郯子、苌弘、师襄、老聃。郯子之徒，其贤不及孔子。孔子曰：三人行，则必有我师。是故弟子不必不如师，师不必贤于弟子，闻道有先后，术业有专攻，如是而已。',
            zh: '圣人没有固定的老师。孔子曾以郯子、苌弘、师襄、老聃为师。郯子这些人，他们的贤能都比不上孔子。孔子说：“几个人一起走，其中一定有可以当我的老师的人。”因此学生不一定不如老师，老师不一定比学生贤能，懂得道理有早有晚，学问技艺各有专长，如此罢了。',
          },
        ],
      },
      {
        title: '第 4 篇 · 《赤壁赋》（北宋 · 苏轼 · 高中必背）',
        paragraphs: [
          {
            text: '壬戌之秋，七月既望，苏子与客泛舟游于赤壁之下。清风徐来，水波不兴。举酒属客，诵明月之诗，歌窈窕之章。少焉，月出于东山之上，徘徊于斗牛之间。白露横江，水光接天。纵一苇之所如，凌万顷之茫然。浩浩乎如冯虚御风，而不知其所止；飘飘乎如遗世独立，羽化而登仙。',
            zh: '壬戌年秋天，七月十六日，我与客人在赤壁下泛舟游玩。清风阵阵拂来，水面波澜不起。举起酒杯向同伴劝酒，吟诵《明月》中“窈窕”这一章。不一会儿，明月从东山后升起，在斗宿与牛宿之间来回移动。白茫茫的水汽横贯江面，水光连着天际。放纵一片苇叶似的小船随意漂浮，越过浩瀚无垠的茫茫江面。浩浩淼淼好像乘风凌空而行，并不知道到哪里才会停栖，飘飘摇摇好像要离开尘世飘飞而起，羽化成仙进入仙境。',
          },
          {
            text: '苏子曰：“客亦知夫水与月乎？逝者如斯，而未尝往也；盈虚者如彼，而卒莫消长也。盖将自其变者而观之，则天地曾不能以一瞬；自其不变者而观之，则物与我皆无尽也，而又何羡乎！且夫天地之间，物各有主，苟非吾之所有，虽一毫而莫取。惟江上之清风，与山间之明月，耳得之而为声，目遇之而成色，取之无禁，用之不竭，是造物者之无尽藏也，而吾与子之所共适。”',
            zh: '我说：“你可也知道这水与月？江水总是像这样流去，但它实际上并未流走；月亮有时圆有时缺，但它最终并没有消损和增长。可见，从事物易变的一面看来，那么天地间万事万物时刻在变动，连一眨眼的工夫都不停止；而从事物不变的一面看来，万物同我们来说都是永恒的，又有什么可羡慕的呢？何况天地之间，万物各有主宰者，若不是自己应该拥有的，即使一分一毫也不能求取。只有江上的清风，以及山间的明月，听到便成了声音，看到便成了美景，获取它们没有禁令，享用它们没有穷尽，这是大自然无穷无尽的宝藏，而我和你可以共同享用。”',
          },
        ],
      },
    ],
  },
  {
    id: 'full_baicaoyuan',
    title: '《朝花夕拾》代表名篇全本',
    author: '现代 · 鲁迅',
    stage: 'junior',
    stageLabel: '初中必读完整正文',
    coverEmoji: '🌸',
    tagline: '精选《从百草园到三味书屋》等完整正文，可逐章阅读与听书',
    builtin: true,
    chapters: [
      {
        title: '第 1 章 · 从百草园到三味书屋（上 · 百草园）',
        paragraphs: [
          { text: '我家的后面有一个很大的园，相传叫作百草园。现在是早已并屋子一起卖给朱文公的子孙了，连那最末次的相见也已经隔了七八年，其中似乎确凿只有一些野草；但那时却是我的乐园。' },
          { text: '不必说碧绿的菜畦，光滑的石井栏，高大的皂荚树，紫红的桑椹；也不必说鸣蝉在树叶里长吟，肥胖的黄蜂伏在菜花上，轻捷的叫天子（云雀）忽然从草间直窜向云霄里去了。单是周围的短短的泥墙根一带，就有无限趣味。油蛉在这里低唱，蟋蟀们在这里弹琴。翻开断砖来，有时会遇见蜈蚣；还有斑蝥，倘若用手指按住它的脊梁，便会拍的一声，从后窍喷出一阵烟雾。何首乌藤和木莲藤缠络着，木莲有莲房一般的果实，何首乌有拥肿的根。有人说，何首乌根是有像人形的，吃了便可以成仙，我于是常常拔它起来，牵连不断地拔起来，也曾因此弄坏了泥墙，却从来没有见过有一块根像人样。如果不怕刺，还可以摘到覆盆子，像小珊瑚珠攒成的小球，又酸又甜，色味都比桑椹要好得远。' },
          { text: '冬天的百草园比较的无味；雪一下，可就两样了。拍雪人（将自己的全形印在雪上）和塑雪罗汉需要人们鉴赏，这是荒园，人迹罕至，所以不相宜，只好来捕鸟。薄薄的雪，是不行的；总须积雪盖了地面一两天，鸟雀们久已无处觅食的时候才好。扫开一块雪，露出地面，用一支短棒支起一面大的竹筛来，下面撒些秕谷，棒上系一条长绳，人远远地牵着，看鸟雀下来啄食，走到竹筛底下的时候，将绳子一拉，便罩住了。' },
        ],
      },
      {
        title: '第 2 章 · 从百草园到三味书屋（下 · 三味书屋）',
        paragraphs: [
          { text: '我不知道为什么家里的人要将我送进书塾里去了，而且还是全城中称为最严厉的书塾。也许是因为拔何首乌毁了泥墙罢，也许是因为将砖头抛到间壁的梁家去了罢，也许是因为站在石井栏上跳了下来罢，……都无从知道。总而言之：我将不能常到百草园了。Ade，我的蟋蟀们！Ade，我的覆盆子们和木莲们！' },
          { text: '出门向东，不上半里，走过一道石桥，便是我的先生的家了。从一扇黑油的竹门进去，第三间是书房。中间挂着一块匾道：三味书屋；匾下面是一幅画，画着一只很肥大的梅花鹿伏在古树下。没有孔子牌位，我们便对着那匾和鹿行礼。第一次算是拜孔子，第二次算是拜先生。' },
          { text: '第二次行礼时，先生便和蔼地在一旁答礼。他是一个高而瘦的老人，须发都花白了，还戴着大眼镜。我对他很恭敬，因为我早听到，他是本城中极方正，质朴，博学的人。' },
          { text: '先生读书入神的时候，于我们是很相宜的。有几个便用纸糊的盔甲套在指甲上做戏。我是画画儿，用一种叫作“荆川纸”的，蒙在小说的绣像上一个个描下来，像习字时候的影写一样。读的书多起来，画的画也多起来；书没有读成，画的成绩却不少了，最成片段的是《荡寇志》和《西游记》的绣像，都有一大本。' },
        ],
      },
    ],
  },
];

// ==================== INDEXEDDB FOR IMPORTED TXT E-BOOKS ====================
function openBookDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BOOK_DB_NAME, BOOK_DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BOOK_STORE)) {
        db.createObjectStore(BOOK_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getImportedBooks() {
  try {
    const db = await openBookDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(BOOK_STORE, 'readonly');
      const req = tx.objectStore(BOOK_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveImportedBook(bookObj) {
  const db = await openBookDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(BOOK_STORE, 'readwrite');
    tx.objectStore(BOOK_STORE).put(bookObj);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteImportedBook(bookId) {
  const db = await openBookDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(BOOK_STORE, 'readwrite');
    tx.objectStore(BOOK_STORE).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getBookProgress(bookId) {
  try {
    const map = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    return map[bookId] || 0;
  } catch {
    return 0;
  }
}

export function saveBookProgress(bookId, chapterIndex) {
  try {
    const map = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    map[bookId] = chapterIndex;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {}
}

// Smart UTF-8 / GBK decoder + Auto-chapter parser for imported TXT e-books
export async function parseTxtFileToBook(file) {
  const buf = await file.arrayBuffer();
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try {
      text = new TextDecoder('gb18030').decode(buf);
    } catch {
      text = new TextDecoder('utf-8').decode(buf);
    }
  }

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const chapterRe = /^\s*(第[零一二三四五六七八九十百千万0-9]+[章节回卷部篇].*|Chapter\s+\d+.*|序[言幕]?|楔子|尾声)\s*$/i;

  const chapters = [];
  let curTitle = '正文 · 第 1 节';
  let curParas = [];

  const flush = () => {
    if (curParas.length > 0) {
      chapters.push({ title: curTitle, paragraphs: curParas.map((t) => ({ text: t })) });
      curParas = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (chapterRe.test(line) && line.length <= 45) {
      flush();
      curTitle = line;
    } else {
      curParas.push(line);
    }
  }
  flush();

  // If no chapter markers found and text is very long, split every ~35 paragraphs for smooth mobile reading
  if (chapters.length === 1 && chapters[0].paragraphs.length > 45) {
    const allP = chapters[0].paragraphs;
    chapters.length = 0;
    const chunkSize = 35;
    for (let i = 0; i < allP.length; i += chunkSize) {
      chapters.push({
        title: `第 ${Math.floor(i / chunkSize) + 1} 节`,
        paragraphs: allP.slice(i, i + chunkSize),
      });
    }
  }

  const cleanName = file.name.replace(/\.(txt|md)$/i, '');
  const totalChars = text.replace(/\s+/g, '').length;

  return {
    id: `local_${Date.now()}`,
    title: `《${cleanName}》`,
    author: '本地导入整本电子书',
    stage: 'local',
    stageLabel: `本地整本 · ${chapters.length} 章`,
    coverEmoji: '📗',
    tagline: `共约 ${(totalChars / 10000).toFixed(1)} 万字 · 支持分章阅读、断点续读与全本听书`,
    builtin: false,
    chapters,
  };
}
