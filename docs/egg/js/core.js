/* 偷蛋小英雄 3D — core.js（共用規格，所有模組都依賴這支）
   座標：遊戲邏輯沿用 2D 平面座標 (x,y)，單位「px」。x 往右 0..WW，y 往下 0..WH。
   3D 換算：X = x*K，Z = y*K，Y 為高度（公尺）。K=0.05 → 1 px = 5 公分，玩家半徑約 1 公尺。
   所有模組掛在全域 window.SE 上，script 載入順序：three.min.js → core.js → world.js → actors.js → items.js → ui.js → game.js */
(function(){
const SE=window.SE={};
SE.K=0.05;
SE.to3=(x,y,h=0)=>new THREE.Vector3(x*SE.K,h,y*SE.K);

/* ---------- 世界配置 ---------- */
SE.WH=760; SE.BASE_X1=800; SE.NB=108;SE.NCN=16;SE.CNY=16;SE.CTW=17;SE.BSP=96; SE.CHL=6;SE.NCH=SE.NB/SE.CHL;SE.WW=800+SE.CHL*1400+400;
SE.BIOMES=[
 {name:'森林',req:0,mult:1,guard:'公雞將軍',sky:'#9fe0ff',ground:'#6cc650'},
 {name:'湖泊',req:150,mult:3,guard:'天鵝女王',sky:'#a8ecff',ground:'#7fd0a8'},
 {name:'沙漠',req:800,mult:8,guard:'沙漠蠍王',sky:'#ffe2a8',ground:'#f2cf7a'},
 {name:'雪地',req:4000,mult:20,guard:'冰霜雪怪',sky:'#dff1ff',ground:'#e4eef8'},
 {name:'火山',req:20000,mult:50,guard:'熔岩犬',sky:'#ff9a6b',ground:'#6b3a2e'},
 {name:'太空',req:100000,mult:120,guard:'星空龍',sky:'#1a1440',ground:'#2b2350'},
 {name:'糖果王國',req:500000,mult:300,guard:'軟糖熊國王',sky:'#ffd9f0',ground:'#ffb8dc'},
 {name:'海底世界',req:2500000,mult:800,guard:'大鯊魚隊長',sky:'#5fc8e8',ground:'#e9d7a6'},
 {name:'天空之城',req:12000000,mult:2000,guard:'雲朵巨人',sky:'#bfe6ff',ground:'#f4f8ff'},
 {name:'水晶洞窟',req:60000000,mult:5000,guard:'水晶石像',sky:'#3a2a6a',ground:'#5b4a8f'},
 {name:'機械城',req:300000000,mult:12000,guard:'機器人警長',sky:'#cfd8e3',ground:'#9aa7b8'},
 {name:'彩虹仙境',req:1500000000,mult:30000,guard:'彩虹獨角獸王',sky:'#fff0fb',ground:'#d8f5c8'}
];
SE.BIOMES_EXT=[{k:'mushroom',name:'蘑菇森林',guard:'蘑菇騎士',sky:'#d9f5d0',ground:'#7cc46a'},
 {k:'bamboo',name:'竹林秘境',guard:'熊貓武士',sky:'#e2f6d6',ground:'#8fcf6e'},
 {k:'sakura',name:'櫻花山谷',guard:'狐狸巫女',sky:'#ffe8f0',ground:'#f6c9d8'},
 {k:'autumn',name:'楓葉森林',guard:'松鼠國王',sky:'#ffe6c4',ground:'#e8a35a'},
 {k:'jungle',name:'熱帶叢林',guard:'猩猩大王',sky:'#c9f0c0',ground:'#4fa64a'},
 {k:'swamp',name:'青蛙沼澤',guard:'鱷魚國王',sky:'#d8ecc8',ground:'#6f9e5a'},
 {k:'canyon',name:'紅岩峽谷',guard:'老鷹酋長',sky:'#ffd8b0',ground:'#d9824f'},
 {k:'savanna',name:'大草原',guard:'長頸鹿巨人',sky:'#fff0c0',ground:'#d8c26a'},
 {k:'beach',name:'熱帶海灘',guard:'螃蟹將軍',sky:'#bff0ff',ground:'#f5e2a8'},
 {k:'glacier',name:'冰河世界',guard:'海象長老',sky:'#e6f7ff',ground:'#cfe9f7'},
 {k:'aurora',name:'極光凍原',guard:'北極熊將軍',sky:'#2a3a6a',ground:'#dfe9ff'},
 {k:'storm',name:'雷雨高原',guard:'雷鳥巨神',sky:'#8d9bb8',ground:'#7d8aa6'},
 {k:'moon',name:'月球基地',guard:'太空兔艦長',sky:'#10162e',ground:'#c9cbd6'},
 {k:'mars',name:'火星沙丘',guard:'火星章魚',sky:'#ffb48a',ground:'#c9643c'},
 {k:'saturn',name:'土星環帶',guard:'星環水母',sky:'#2a1f4f',ground:'#b9a2e0'},
 {k:'nebula',name:'星雲深淵',guard:'黑洞貓頭鷹',sky:'#12082a',ground:'#3b2a6e'},
 {k:'dino',name:'恐龍谷',guard:'暴龍爺爺',sky:'#e8f3c6',ground:'#9cbf5e'},
 {k:'temple',name:'古代神殿',guard:'石獅守護神',sky:'#fff1d6',ground:'#d8c39a'},
 {k:'pyramid',name:'金字塔',guard:'法老貓',sky:'#ffe9b8',ground:'#e9c77a'},
 {k:'pirate',name:'海盜灣',guard:'鸚鵡船長',sky:'#a6e3ff',ground:'#e8d5a2'},
 {k:'haunted',name:'幽靈城堡',guard:'南瓜吸血鬼',sky:'#3a2a52',ground:'#4b3f63'},
 {k:'pumpkin',name:'萬聖南瓜田',guard:'稻草人大王',sky:'#ffb870',ground:'#7a5a3a'},
 {k:'xmas',name:'聖誕小鎮',guard:'馴鹿將軍',sky:'#e8f2ff',ground:'#f2f7ff'},
 {k:'toy',name:'玩具工廠',guard:'發條兵隊長',sky:'#ffe7ef',ground:'#f2d0a0'},
 {k:'music',name:'音樂王國',guard:'指揮家青蛙',sky:'#f3e6ff',ground:'#e1cdf5'},
 {k:'dessert',name:'甜點工廠',guard:'蛋糕主廚熊',sky:'#fff0e0',ground:'#f7d6b0'},
 {k:'jelly',name:'果凍湖',guard:'果凍史萊姆王',sky:'#e0fbff',ground:'#9fe3e0'},
 {k:'zodiac',name:'星座天宮',guard:'星座天馬',sky:'#1c1446',ground:'#2f2a6b'},
 {k:'dragon',name:'神龍山脈',guard:'金龍王',sky:'#ffd6a8',ground:'#b5603e'},
 {k:'heaven',name:'神話天堂',guard:'天使大將',sky:'#fffaf0',ground:'#fff4d6'},
 // R30：機關挑戰關（42–53，玩法在 chal.js）。tip＝第一次走進來時的語音
 {k:'ballv',name:'滾球山谷',guard:'保齡球大王',sky:'#bfeaff',ground:'#8fd06a',tip:'大球滾過來了，看準空隙再過去！'},
 {k:'windmill',name:'風車高原',guard:'風車騎士',sky:'#c8f0ff',ground:'#a8d86a',tip:'大風車會轉，跟著它一起繞過去！'},
 {k:'gatec',name:'城門迷宮',guard:'磚牆巨人',sky:'#ffe6c0',ground:'#d8b88a',tip:'牆上的洞會跑來跑去，從洞鑽過去！'},
 {k:'geyser',name:'噴泉溫泉',guard:'河馬澡堂長',sky:'#d8f6f4',ground:'#a8dcc8',tip:'水要噴出來前會冒泡泡，等水停了再走！'},
 {k:'bell',name:'大鐘廣場',guard:'大鐘爺爺',sky:'#ffd8a0',ground:'#c89a6a',tip:'大鐘晃過去的時候，趕快衝！'},
 {k:'carnival',name:'嘉年華城',guard:'馬戲團獅王',sky:'#ffd0ea',ground:'#ffb8d0',tip:'所有機關都來了，慢慢看，不要急！'},
 {k:'race',name:'賽車大道',guard:'賽車冠軍',sky:'#cfe4ff',ground:'#8a93a6',tip:'過馬路要看車，沒有車再過去！'},
 {k:'typhoon',name:'颱風海岸',guard:'颱風章魚',sky:'#8fa8c8',ground:'#c8c0a0',tip:'龍捲風到處跑，離它遠一點！'},
 {k:'bubble',name:'泡泡海溝',guard:'河豚將軍',sky:'#2a5aa0',ground:'#3a7ab8',tip:'泡泡會追你，繞一圈把它甩掉！'},
 {k:'slime',name:'史萊姆峽谷',guard:'史萊姆皇帝',sky:'#e0ffd0',ground:'#9fe08a',tip:'史萊姆跳起來的時候，從下面鑽過去！'},
 {k:'laser',name:'雷射要塞',guard:'機甲司令',sky:'#1a2448',ground:'#3a4668',tip:'光線關掉的時候，趕快通過！'},
 {k:'champ',name:'冠軍神殿',guard:'黃金冠軍龍',sky:'#fff0b8',ground:'#ffe08a',tip:'最後一關！你是最厲害的小英雄！'},
 // R34：第 10–13 章（54–77）。每章第 6 關是魔王關（boss）。玩法在 chal.js
 {k:'lotus',name:'荷葉碼頭',guard:'水獺船長',sky:'#bfeef0',ground:'#8fd8a0',tip:'站上荷葉，它會載你過河！'},
 {k:'tramp',name:'彈跳農場',guard:'袋鼠農夫',sky:'#c8ecff',ground:'#b8dc6a',tip:'踩彈跳床，咻！飛過柵欄！'},
 {k:'slide',name:'滑水道樂園',guard:'海獅救生員',sky:'#a8e8ff',ground:'#8fe0f0',tip:'踩上滑水道，會衝得超級快！'},
 {k:'whale',name:'鯨魚渡口',guard:'鯨魚老船長',sky:'#a8c8f0',ground:'#d8dcc0',tip:'荷葉、彈跳床、噴泉都來了，慢慢過！'},
 {k:'dolphin',name:'海豚飛躍灣',guard:'海豚特技王',sky:'#8fdcff',ground:'#ffe8b8',tip:'一直跳一直跳，把金幣全部吃光光！'},
 {k:'squid',name:'大烏賊砲台',guard:'大烏賊魔王',sky:'#5a6ab0',ground:'#7a8ac8',boss:1,tip:'魔王來了！站上西瓜砲，看準了就按按鈕！'},
 {k:'keytown',name:'鑰匙小鎮',guard:'鎖匠浣熊',sky:'#ffe8c0',ground:'#e8c888',tip:'撿到鑰匙，就能打開一樣顏色的門！'},
 {k:'snowball',name:'雪球斜坡',guard:'雪人工頭',sky:'#d8f0ff',ground:'#e8f4ff',tip:'把大雪球推進洞裡，門就會打開！'},
 {k:'brick',name:'積木工地',guard:'挖土機隊長',sky:'#ffe0a0',ground:'#f0c060',tip:'踩一下大按鈕，門就打開了！'},
 {k:'toybox',name:'巨人玩具箱',guard:'大熊玩偶',sky:'#ffd8e8',ground:'#f0b8c8',tip:'兩把鑰匙、兩扇門，還有大雪球！'},
 {k:'mine',name:'金礦小火車',guard:'礦工穿山甲',sky:'#6a4a3a',ground:'#a87848',tip:'跳上小火車，一路吃金幣！'},
 {k:'mole',name:'鼴鼠大王坑',guard:'鼴鼠大王',sky:'#c8a070',ground:'#a88050',boss:1,tip:'魔王來了！把三個木桶推進三個洞！'},
 {k:'chick',name:'小雞幼兒園',guard:'母雞園長',sky:'#fff4b8',ground:'#b8e078',tip:'小雞迷路了，帶牠們回雞窩！'},
 {k:'bull',name:'蠻牛牧場',guard:'牛仔蠻牛',sky:'#ffd8a0',ground:'#d8a860',tip:'讓蠻牛衝過來，幫你撞破木牆！'},
 {k:'hide',name:'躲貓貓草叢',guard:'變色龍偵探',sky:'#c8f0b8',ground:'#78b858',tip:'抱著蛋躲進草叢，守衛就找不到你！'},
 {k:'honey',name:'蜂蜜森林',guard:'蜂蜜大熊',sky:'#ffe08a',ground:'#c8a048',tip:'蠻牛和草叢都在這裡，動動腦！'},
 {k:'parade',name:'企鵝大遊行',guard:'企鵝司令',sky:'#c8e8ff',ground:'#dff0fa',tip:'帶著一整排小企鵝去遊行！'},
 {k:'rhino',name:'犀牛競技場',guard:'犀牛魔王',sky:'#ffb87a',ground:'#d89a68',boss:1,tip:'魔王來了！站在大鼓前面，等牠衝過來再閃開！'},
 {k:'warp',name:'傳送門車站',guard:'時空站長',sky:'#3a2a78',ground:'#6a5ab0',tip:'走進傳送門，會從一樣顏色的門出來！'},
 {k:'clock',name:'時光鐘塔',guard:'時鐘兔爵士',sky:'#d8c8f0',ground:'#b8a0d0',tip:'撿到時鐘，大家都變慢，只有你不會！'},
 {k:'giant',name:'巨人變身城',guard:'變身巨人',sky:'#ffe8a8',ground:'#e8c070',tip:'吃到大星星，你就變成巨人！'},
 {k:'mirror',name:'鏡子魔法館',guard:'鏡子魔術師',sky:'#4a3a70',ground:'#8a78b8',tip:'傳送門、鑰匙、雷射光，小心走！'},
 {k:'firework',name:'煙火大道',guard:'煙火狐狸',sky:'#1c1a50',ground:'#4a4888',tip:'變大衝衝衝，放煙火囉！'},
 {k:'eggking',name:'蛋蛋魔王城',guard:'蛋蛋魔王',sky:'#5a2a5a',ground:'#9a5a8a',boss:1,tip:'最後的魔王！繞到牠背後，偷走牠的皇冠！'},
 // R35：第 14–16 章（78–95）、2027 新年廟會（96–101）、無盡塔（102–107）。新機關在 chal3.js
 {k:'hotair',name:'熱氣球起飛場',guard:'熱氣球大象',sky:'#9fdcff',ground:'#a8e08a',tip:'跳進熱氣球，飛過大雲牆！'},
 {k:'windy',name:'強風吹吹谷',guard:'大風扇企鵝',sky:'#c8f0ee',ground:'#8fd6b0',tip:'大風扇會把你吹走，抓好方向！'},
 {k:'kite',name:'風箏草原',guard:'風箏螳螂',sky:'#b8e4ff',ground:'#c8e070',tip:'風好大！踩彈跳床飛過去！'},
 {k:'trapeze',name:'空中飛人棚',guard:'空中飛猴',sky:'#ff9ab8',ground:'#f0c890',tip:'照 一、二、三 踩圈圈，門就打開！'},
 {k:'ribbon',name:'彩帶大道',guard:'彩帶小丑熊',sky:'#ffd8f4',ground:'#f4b0e0',tip:'一路衝衝衝，金幣全部吃光光！'},
 {k:'rocbird',name:'風暴巨鳥巢',guard:'風暴巨鳥',sky:'#6a80b8',ground:'#9aa8d0',boss:1,tip:'魔王來了！撿起派，看到牠就按按鈕丟過去！'},
 {k:'pianost',name:'鋼琴大街',guard:'鋼琴斑馬',sky:'#e8dcff',ground:'#c0a8e8',tip:'踩在琴鍵上，會彈出音樂喔！'},
 {k:'tinytown',name:'小小人國',guard:'大頭兵螞蟻',sky:'#d8f4c0',ground:'#98d870',tip:'喝下小小藥水，鑽過老鼠洞！'},
 {k:'drumv',name:'打鼓山谷',guard:'打鼓猩猩',sky:'#ffd0a0',ground:'#d88a58',tip:'大鼓咚咚咚，照順序踩圈圈！'},
 {k:'disco',name:'迪斯可舞廳',guard:'迪斯可羊駝',sky:'#3a1a6a',ground:'#6a3ab0',tip:'燈光關掉的時候，趕快通過！'},
 {k:'rock',name:'搖滾舞台',guard:'搖滾刺蝟',sky:'#2a1a3a',ground:'#7a3a5a',tip:'變小、彈琴、躲大鐘，全部一起來！'},
 {k:'frogking',name:'大嘴蛙歌劇院',guard:'大嘴蛙歌王',sky:'#4a2a5a',ground:'#8a4a78',boss:1,tip:'魔王來了！去踩會發光的圈圈！'},
 {k:'digbeach',name:'挖寶沙灘',guard:'寄居蟹船員',sky:'#a8ecf8',ground:'#ffe09a',tip:'站在叉叉上面挖挖挖，找出鑰匙！'},
 {k:'monden',name:'小怪獸洞',guard:'獨眼小巨怪',sky:'#8ad0a8',ground:'#5a9a78',tip:'撿起泡泡球，丟小怪獸！'},
 {k:'ruins',name:'叢林古城',guard:'古城石猴',sky:'#d0f0b0',ground:'#a8b070',tip:'先挖鑰匙，再躲大石球！'},
 {k:'lavavault',name:'岩漿寶庫',guard:'岩漿寶箱怪',sky:'#ff8a5a',ground:'#8a4a3a',tip:'小怪獸擋路！丟泡泡球把牠們趕走！'},
 {k:'goldfall',name:'黃金瀑布',guard:'黃金鱷魚王',sky:'#ffe88a',ground:'#f0c048',tip:'滿滿的金幣！坐熱氣球飛過去！'},
 {k:'sharkcap',name:'海盜鯊魚船',guard:'海盜鯊魚王',sky:'#3a6aa8',ground:'#b08a5a',boss:1,tip:'最後的魔王！先丟炸彈，再踩亮圈圈！'},
 {k:'nymarket',name:'年貨大街',guard:'年糕師傅熊',sky:'#ffd0a0',ground:'#e88a68',tip:'新年快樂！撿鞭炮，把小年獸嚇跑！'},
 {k:'lionsq',name:'舞獅廣場',guard:'醒獅隊長',sky:'#ffe0a0',ground:'#e06a50',tip:'照 一、二、三 打鼓，獅子就醒來！'},
 {k:'dragonst',name:'舞龍長街',guard:'舞龍大頭寶寶',sky:'#ffc890',ground:'#d85a48',tip:'大金龍來了！看牠飛過去再跑！'},
 {k:'lanternnt',name:'燈籠夜市',guard:'燈籠貓老闆',sky:'#3a1a4a',ground:'#8a3a58',tip:'小羊迷路了，帶牠們回家過年！'},
 {k:'fwpier',name:'煙火碼頭',guard:'煙火海豹',sky:'#1a1a50',ground:'#4a4a98',tip:'吃大星星變大，撞開煙火箱！'},
 {k:'nian',name:'年獸來了',guard:'大年獸',sky:'#5a1a3a',ground:'#a83a48',boss:1,tip:'年獸來了！牠最怕鞭炮，撿起來丟牠！'},
 {k:'tw1',name:'雲朵樓',guard:'星光母雞',sky:'#cfe8ff',ground:'#e8f2ff',tip:'歡迎來到無盡塔！每次來都不一樣喔！'},
 {k:'tw2',name:'彩虹樓',guard:'星光企鵝司令',sky:'#ffe0f4',ground:'#d8f0c8',tip:'慢慢看，一層一層往上爬！'},
 {k:'tw3',name:'水晶樓',guard:'星光機器人',sky:'#c8d8ff',ground:'#b0a8f0',tip:'你已經爬得好高了！'},
 {k:'tw4',name:'烈焰樓',guard:'星光火狐',sky:'#ffc8a0',ground:'#e89070',tip:'小心一點，慢慢過！'},
 {k:'tw5',name:'星空樓',guard:'星光時鐘兔',sky:'#1c1a58',ground:'#4a48a8',tip:'快到頂樓了，加油！'},
 {k:'tw6',name:'頂樓魔王',guard:'星塔守護龍',sky:'#3a1a6a',ground:'#8a68d0',boss:1,tip:'頂樓魔王來了！打贏牠，就能再往上爬！'}];
SE.BIOMES_EXT.forEach((b,i)=>{const bi=12+i;b.req=i<30?Math.round(5e9*2.6**i):i<42?Math.round(1.5e24*2**(i-30)):Math.round(4e27*1.8**(i-42));if(bi<SE.BSP)b.mult=Math.round(75000*2.5**i);if(bi>=SE.BSP){b.sp=1;b.req=Infinity;Object.defineProperty(b,'mult',{get:()=>SE.BIOMES[SE.hiB()].mult*(bi<102?1.5:2)})}SE.BIOMES.push(b)});
SE.BIOMES.forEach((b,i)=>Object.assign(b,{x0:800+(i%SE.CHL)*1400,x1:2200+(i%SE.CHL)*1400}));
/* R16 章節：42 區分 7 章、每章 6 區，7 章共用同一段座標（都接在基地右邊），同時間只有 SE.chap 那一章存在。蛋和寵物的 b 仍是 0–41 */
/* R35：特別章節（新年、無盡塔）不看速度；那裡的寵物收入永遠跟著「你目前最遠的一關」 */
SE.isSp=b=>b>=SE.BSP;let hiV=0,hiT=-1;SE.hiB=()=>{const n=performance.now();if(hiT<0||n-hiT>700){hiT=n;let h=0;for(let i=0;i<SE.BSP;i++)if(SE.S.sp>=SE.BIOMES[i].req)h=i;hiV=Math.max(h,SE.chTop()*SE.CHL)}return hiV};
SE.chap=0;SE.chOf=b=>b/SE.CHL|0;SE.inCh=b=>(b/SE.CHL|0)===SE.chap;
SE.CHAPS=[['出發冒險','#5fcf55'],['夢幻樂園','#ff8ac4'],['四季山谷','#ff9a4a'],['星空遠征','#7a6af0'],['古蹟尋寶','#e0b040'],['派對小鎮','#ff6a6a'],['神話之巔','#48c8e8'],['機關樂園','#ff7a3a'],['冠軍試煉','#8a5aff'],['水上探險','#2ab8d8'],['鑰匙工程','#f0902a'],['動物總動員','#6ab83a'],['時空魔法塔','#a04ae0'],['天空馬戲團','#ff5a9a'],['音樂魔法屋','#7a5af0'],['寶藏大冒險','#e8902a'],['新年廟會','#e8382e'],['無盡塔','#4a6af0']];SE.chLab=c=>c===SE.CNY?'🏮':c===SE.CTW?'🗼':''+(c+1);SE.chName=c=>c>=SE.NCN?SE.CHAPS[c][0]:'第 '+(c+1)+' 章　'+SE.CHAPS[c][0];SE.lvLab=b=>b>=102?'塔'+(b-101):b>=SE.BSP?'年'+(b-95):''+(b+1);SE.CH0=42;SE.CH1=54;
/* R34：第 9 章起，「速度夠」或「前一章拿到 9 顆星」都能開 */
SE.STARNEED=9;SE.chStars=c=>{let n=0;for(let j=0;j<SE.CHL;j++)n+=(SE.S.cst||{})[c*SE.CHL+j]||0;return n};
SE.chOpen=c=>c===SE.CNY?SE.S.tut>=4&&SE.NY.on():c===SE.CTW?SE.S.tut>=4&&SE.chTop()>=9:c>=0&&c<SE.NCN&&(SE.S.sp>=SE.BIOMES[c*SE.CHL].req||c*SE.CHL>SE.CH0&&SE.chOpen(c-1)&&SE.chStars(c-1)>=SE.STARNEED);SE.chTop=()=>{let t=0;for(let c=0;c<SE.NCN;c++)if(SE.chOpen(c))t=c;return t};
SE.KINDS=['forest','lake','desert','snow','volcano','space','candy','ocean','cloud','crystal','robot','rainbow'].concat(SE.BIOMES_EXT.map(b=>b.k));
SE.BASE={ground:'#8fdc6a',sky:'#9fe0ff'};
SE.biomeAt=x=>{const j=Math.floor((x-800)/1400);return j<0||j>=SE.CHL?-1:SE.chap*SE.CHL+j}; // -1 = 基地
// 巢：每區 5 個
SE.NEST_POS=[];SE.BIOMES.forEach((b,bi)=>{for(let i=0;i<5;i++)SE.NEST_POS.push({bi,depth:i/4,x:b.x0+230+i*250,y:i%2?200+(i*29%50):555-(i*41%60)})});
SE.GUARD_HOME=SE.BIOMES.map(b=>({x:b.x0+760,y:380}));
// 基地
SE.SPAWN={x:330,y:392};
SE.HOUSE={x0:50,x1:240,y0:230,y1:400};
SE.INCUBATOR={x0:285,x1:755,y0:112,y1:370};       // 孵化器平台
SE.SLOTMAX=48;                                     // 畫面上的孵化墊數量（只放蛋；R15 起總容量可到 144，寵物不佔墊子）
SE.slotPos=i=>({x:313+(i%8)*59,y:146+(i/8|0)*40}); // 第 i 個孵化格：每排 8 格 × 6 排
SE.PEN={x0:300,x1:740,y0:440,y1:700};              // 寵物樂園（圍欄）
SE.TMR={x0:60,x1:250,y0:478,y1:560};               // 跑步機
SE.BOUNDS={x0:40,x1:SE.BIOMES[SE.NB-1].x1-40,y0:70,y1:SE.WH-30};

/* ---------- 遊戲數值（照 2D V3） ---------- */
SE.TM=[{n:'木頭跑步機',g:1,p:0,c:'#b07a45'},{n:'科幻跑步機',g:3,p:60,c:'#45a8ff'},{n:'火焰跑步機',g:10,p:500,c:'#ff6b3d'},{n:'黃金跑步機',g:30,p:3000,c:'#ffd23f'},{n:'冰凍跑步機',g:100,p:20000,c:'#9fe3ff'},{n:'彩虹跑步機',g:300,p:120000,c:'rainbow'},
 {n:'星光跑步機',g:1000,p:600000,c:'#7b5cff'},{n:'糖果跑步機',g:3000,p:3500000,c:'#ff7ac8'},{n:'海浪跑步機',g:10000,p:20000000,c:'#2fb5d8'},{n:'雷電跑步機',g:30000,p:120000000,c:'#ffe14a'},{n:'水晶跑步機',g:100000,p:700000000,c:'#c79bff'},{n:'傳奇跑步機',g:300000,p:4000000000,c:'rainbow'}];
(function(){const N=['薄荷','竹影','櫻花','楓紅','叢林','沼澤','峽谷','草原','椰林','冰河','極光','風暴','月光','火星','星環','星雲','恐龍','神殿','黃金沙','海盜','幽靈','南瓜','聖誕','玩具','音樂','甜點','果凍','星座','神龍','神話'];
 const C=['#7fe0b0','#6fbf5a','#ff9fbf','#e07a3a','#3fc45a','#8fbf5a','#d9824f','#d8c26a','#4fc0a0','#9fe3ff','#7af0d8','#7d8aa6','#e8e8ff','#e0603a','#b9a2e0','#a07aff','#9cbf5e','#d8c39a','#ffc84a','#c98a3a','#8a6aff','#ff9a3a','#ff5a5a','#ff8ab0','#8a6aff','#ffb8d8','#6ad0ff','#c8b8ff','#ffc84a','rainbow'];
 for(let i=0;i<30;i++){SE.TM.push({n:N[i]+'跑步機',g:Math.round(300000*2.6**(i+1)),p:Math.round(3e5*30000*2.5**i),c:C[i]})}})();
['滾球','風車','噴泉','賽車','雷射','冠軍'].forEach((n,i)=>SE.TM.push({n:n+'跑步機',g:Math.round(SE.TM[41].g*3**(i+1)),p:Math.round(2e25*5**i),c:['#4a8aff','#6fd06a','#4fd8d0','#ff5a3a','#5af0ff','rainbow'][i]}));['荷葉','彈簧','鯨魚','金鑰匙','積木','礦車','小雞','蠻牛','企鵝','時空門','巨人','魔王'].forEach((n,k)=>SE.TM.push({n:n+'跑步機',g:Math.round(SE.TM[47].g*4**(k+1)),p:Math.round(3e29*5**k),c:['#4ac89a','#ff8ab0','#4a8ae0','#ffc83a','#ff6a4a','#b8804a','#ffe04a','#c8703a','#7ac8f0','#9a5aff','#ffb03a','rainbow'][k]}));['熱氣球','電風扇','風箏','鋼琴','迪斯可','搖滾','寶箱','岩漿','海盜王'].forEach((n,k)=>SE.TM.push({n:n+'跑步機',g:Math.round(SE.TM[59].g*4**(k+1)),p:Math.round(3e29*5**(12+k)),c:['#ff8a5a','#5ad0c8','#7ac83a','#8a6af0','#ff5ad0','#e83a5a','#ffb82a','#ff5a2a','rainbow'][k]}));SE.TMMAX=SE.TM.length-1;
/* R29：造型跑步機（從蛋裡開出來）。mul＝每步速度再乘幾倍，w＝開到的權重，pal＝主色；造型在 tmx.js
   存檔：S.tmk={編號:星數}（0 顆星起，重複開到 +1 星，最多 5 星，每星倍率再 +20%）、S.tme＝現在用哪一台（0＝原本的）、S.tmp＝連續幾顆蛋沒開到 */
SE.TMK=[null,
 {n:'蝸牛慢慢跑',mul:1.5,w:26,pal:['#3a2a10','#ffb86a','#fff0c8'],v:'蝸牛跑步機，慢慢跑也會變快'},
 {n:'西瓜跳跳跑',mul:2,w:21,pal:['#0c3a18','#ff5a66','#7ae06a'],v:'西瓜跑步機，踩著西瓜往前衝'},
 {n:'恐龍大腳跑',mul:3,w:16,pal:['#12401a','#ff9a3a','#a8f07a'],v:'恐龍跑步機，跟恐龍一起跺腳跑'},
 {n:'火焰賽車跑',mul:4.5,w:12,pal:['#2a0a0a','#ffb02a','#ff4a2a'],v:'火焰賽車跑步機，引擎噴火了'},
 {n:'冰晶極光跑',mul:7,w:9,pal:['#0a2a4a','#bff0ff','#7ad0ff'],v:'冰晶跑步機，頭上有漂亮的極光'},
 {n:'火山爆發跑',mul:10,w:6.5,pal:['#2a0a10','#ff9a2a','#ff3a1a'],v:'火山跑步機，火山爆發了，快跑'},
 {n:'雷神機甲跑',mul:15,w:4.3,pal:['#060c24','#5ae8ff','#ffe14f'],v:'雷神跑步機，閃電幫你加速'},
 {n:'黃金神龍跑',mul:25,w:2.7,pal:['#3a0608','#ffd24a','#ff6a3a'],v:'黃金神龍跑步機，神龍陪你跑'},
 {n:'銀河傳送跑',mul:40,w:1.6,pal:['#0a0424','#d88aff','#6ae0ff'],v:'銀河跑步機，跑進宇宙裡'},
 {n:'彩虹天王跑',mul:70,w:.9,pal:['#2a1050','#fff0b0','#ff9ad8'],v:'彩虹天王跑步機，全世界最厲害的跑步機'}];
/* R32：六屬性時裝（純造型，不影響能力）。p＝價錢；造型在 outfits.js。存檔：S.of={編號:1} 擁有的、S.ofe＝現在穿哪套（0＝原本的） */
SE.OF=[null,{n:'蒼龍戰士',t:'龍系',e:'🐉',c:'#6a74f0',p:5e10,v:'龍系，蒼龍戰士！張開翅膀飛起來'},{n:'雷光騎士',t:'電系',e:'⚡',c:'#ffd21f',p:3e7,v:'電系，雷光騎士！全身都是閃電'},{n:'烈焰勇者',t:'火系',e:'🔥',c:'#ff6a3a',p:8e8,v:'火系，烈焰勇者！頭上燒起來了'},{n:'星月魔法師',t:'超能力系',e:'🔮',c:'#a86af0',p:6e9,v:'超能力系，星月魔法師！星星繞著你轉'},{n:'武道小宗師',t:'格鬥系',e:'🥊',c:'#e8705a',p:5e4,v:'格鬥系，武道小宗師！喝，看我的拳頭'},{n:'天翼飛行員',t:'飛行系',e:'🪶',c:'#5ab4f8',p:1e6,v:'飛行系，天翼飛行員！揮揮翅膀出發'},
 // R33：以下 10 套不能買。set＝要收集過的 4 隻寵物（圖鑑有亮就算，賣掉也沒關係），集滿免費解鎖
 {n:'鯊魚小勇士',t:'水系',e:'💧',c:'#4aa0f0',set:[5,21,62,60],v:'水系，鯊魚小勇士！大口咬下去'},
 {n:'森林守護者',t:'草系',e:'🌿',c:'#6ac84a',set:[0,39,36,51],v:'草系，森林守護者！頭上開花了'},
 {n:'冰雪王子',t:'冰系',e:'❄️',c:'#7ad8ff',set:[9,10,11,65],v:'冰系，冰雪王子！好冷好漂亮'},
 {n:'鋼鐵機甲',t:'鋼系',e:'⚙️',c:'#a8b4c8',set:[30,32,77,160],v:'鋼系，鋼鐵機甲！火箭噴射出發'},
 {n:'南瓜幽靈王',t:'幽靈系',e:'👻',c:'#8a6ae0',set:[96,97,98,99],v:'幽靈系，南瓜幽靈王！不給糖就搗蛋'},
 {n:'甲蟲騎士',t:'蟲系',e:'🪲',c:'#4ac07a',set:[31,89,101,33],v:'蟲系，甲蟲騎士！看我的大角'},
 {n:'糖果妖精',t:'妖精系',e:'🍬',c:'#ff9ad0',set:[18,35,114,113],v:'妖精系，糖果妖精！變變變'},
 {n:'岩石巨人',t:'岩石系',e:'🪨',c:'#b89878',set:[27,29,87,54],v:'岩石系，岩石巨人！硬邦邦的拳頭'},
 {n:'毒液博士',t:'毒系',e:'🧪',c:'#a05ae0',set:[53,116,157,158],v:'毒系，毒液博士！咕嚕咕嚕冒泡泡'},
 {n:'暗影忍者',t:'惡系',e:'🥷',c:'#6a5a9a',set:[28,82,100,47],v:'惡系，暗影忍者！咻，看不到我'},
 // R35：need＝[現在,目標]，達成就免費解鎖；h＝怎麼拿（去哪一章 c）
 {n:'燈籠仙子',t:'新年限定',e:'🏮',c:'#ff5a4a',need:()=>[SE.S.ny.n,5],h:'新年紅包',ic:'🧧',c2:16,v:'新年限定，燈籠仙子！亮晶晶的'},
 {n:'舞獅勇士',t:'新年限定',e:'🦁',c:'#ffb82a',need:()=>[SE.S.ny.n,12],h:'新年紅包',ic:'🧧',c2:16,v:'新年限定，舞獅勇士！咚咚鏘'},
 {n:'財神小童',t:'新年限定',e:'💰',c:'#ffd23f',need:()=>[SE.S.ny.n,22],h:'新年紅包',ic:'🧧',c2:16,v:'新年限定，財神小童！恭喜發財'},
 {n:'煙火超人',t:'新年限定',e:'🎆',c:'#7a5af0',need:()=>[SE.S.ny.n,36],h:'新年紅包',ic:'🧧',c2:16,v:'新年限定，煙火超人！咻，砰'},
 {n:'年獸小霸王',t:'新年限定',e:'👹',c:'#e83a6a',need:()=>[Math.min(1,SE.S.bw[101]||0),1],h:'打贏大年獸',ic:'👹',c2:16,v:'新年限定，年獸小霸王！吼'},
 {n:'金羊武士',t:'羊年限定',e:'🐏',c:'#ffe08a',need:()=>[SE.ZOD.filter(p=>SE.S.index[p]).length,12],h:'集滿十二生肖',ic:'🐾',c2:16,v:'羊年限定，金羊武士！咩，衝啊'},
 {n:'星界王者',t:'無盡塔',e:'👑',c:'#6a7af8',need:()=>[SE.S.tw.n*6,30],h:'爬到 30 樓',ic:'🗼',c2:17,v:'無盡塔，星界王者！你是最強的'},
 {n:'海盜船長',t:'寶藏系',e:'🏴‍☠️',c:'#c83a3a',set:[274,286,289,291],v:'寶藏系，海盜船長！出發找寶藏'}];SE.OFN=SE.OF.length-1;SE.ZOD=Array.from({length:12},(_,i)=>96*3+4+i);SE.OFORD=[17,18,19,20,21,22,23,24,5,6,2,3,4,1,9,11,7,8,12,14,16,13,10,15];
/* 寵物編號 → 第幾關（0 起算） */
SE.biOfPid=i=>{const x=i>=130?i-4:i;return Math.floor(x/3)};
/* 集滿了還沒領的那一套（沒有就 0） */
SE.ofReady=()=>SE.OFORD.find(i=>{const k=SE.OF[i];return !SE.S.of[i]&&(k.set?k.set.every(p=>SE.S.index[p]):k.need?k.need()[0]>=k.need()[1]:false)})||0;
SE.TMKN=SE.TMK.length-1;SE.TMSTAR=5;SE.TMPITY=20;
SE.tmkMul=(id,st)=>id&&SE.TMK[id]?SE.TMK[id].mul*(1+.2*(st==null?(SE.S.tmk[id]||0):st)):1;
/* 每孵出一隻寵物抽一次：基本機率 SE.FXC.tm（家長可調）；第一台最多等 5 顆蛋，之後最多等 20 顆；越後面的章節越容易開到高級的 */
SE.rollTm=(bi,rnd,sure)=>{rnd=rnd||Math.random;const s=SE.S,c=sure?1:SE.FXC.tm;if(!(c>0))return 0;const own=Object.keys(s.tmk).length;s.tmp=(s.tmp||0)+1;if(!(rnd()<c||s.tmp>=(own?SE.TMPITY:5)))return 0;s.tmp=0;
 const ch=Math.max(0,Math.floor((bi||0)/6)),w=SE.TMK.map((k,i)=>!k?0:k.w*Math.pow(1+.22*ch,(i-1)/2)*(s.tmk[i]==null?2.5:s.tmk[i]>=SE.TMSTAR?.25:1));let r=rnd()*w.reduce((a,b)=>a+b,0);for(let i=1;i<w.length;i++){r-=w[i];if(r<=0)return i}return 1};
/* 收下一台：新的→擁有（比現在這台強就自動換上）；重複→升星；五顆星滿了→換金幣 */
SE.gainTm=id=>{const s=SE.S,o={id,isNew:s.tmk[id]==null,coins:0,star:0,equipped:false};if(o.isNew)s.tmk[id]=0;else if(s.tmk[id]<SE.TMSTAR)s.tmk[id]++;else{let inc=0;s.slots.forEach(x=>{if(x.k==='pet')inc+=SE.incOf(x.p)});o.coins=Math.round(Math.max(100,inc*60*id));s.coins+=o.coins}o.star=s.tmk[id];if(SE.tmkMul(id)>SE.tmkMul(s.tme)){s.tme=id;o.equipped=true}SE.mark();SE.emit('tmk',{id:s.tme});return o};
/* 新升級（商店）：lv 存在 SE.S[k]，最高 max 級 */
SE.UPG={
 slot:{max:45,price:l=>Math.round(l<9?100*1.9**l:l<21?100*1.9**9*4**(l-8):100*1.9**9*4**13*2.2**(l-21))},   // R15：21 級以後每級 +4 格，最多 144
 hat:{max:16,price:l=>Math.round(150*2.2**l)},
 boot:{max:45,price:l=>Math.round(1500*3**l)},     // 跑步鞋：跑步機每步 +30%/級
 luck:{max:25,price:l=>Math.round(5000*3.2**l)},   // 幸運星：稀有/傳說機率 +20%/級
 cb:{max:45,price:l=>Math.round(8000*3**l)},       // 金幣磁鐵：寵物收入 +25%/級
 // R15 新升級
 twin:{max:15,price:l=>Math.round(5e7*4**l)},      // 雙胞胎蛋：放進孵化器時 +3%/級 機率多一顆
 sneak:{max:10,price:l=>Math.round(1e6*6**l)},     // 隱身斗篷：守衛醒來多花 0.12 秒/級
 night:{max:10,price:l=>Math.round(1e5*6**l)},     // 夜間撲滿：離線收入 50%→100%，時數 2→12 小時
 fxl:{max:10,price:l=>Math.round(1e9*6**l)},       // 彩光磁石：蛋帶光影特效的機率 +1.5%/級
 feast:{max:20,price:l=>Math.round(1e26*6**l)},   // R34 寵物大餐：總收入 +5%/級
 deco:{max:12,price:l=>Math.round(1e26*20**l)},    // R34 基地裝飾：每級基地多一樣東西（deco.js）
 gold:{max:10,price:l=>Math.round(1e8*5**l)}       // 黃金巢：金色、彩虹蛋的機率 +30%/級
};
SE.RN=['普通','稀有','傳說'];SE.RCOL=['#c3ccd6','#45a8ff','#ffb21f'];
SE.RINC=[1,6,30];SE.RT=[8,14,24];
SE.SZN=['','大','巨大'];SE.SZM=[1,1.5,2];SE.SZSLOW=[1,.85,.72];SE.SZDRAW=[1,1.2,1.4];
SE.MN=['','金色','彩虹'];SE.MM=[1,2,3];
/* R5：20 種光影特效（開蛋機率抽到，寵物身上發光；收集後可裝在主角身上當跑步拖尾）
   t=等級 0普通 1稀有 2史詩 3神話；cols=主要顏色 */
SE.FXT=['普通','稀有','史詩','神話'];SE.FXTC=['#7fd6ff','#b07aff','#ff7ad0','#ffd23f'];SE.FXB=[1.5,2,3,5];
SE.FX=[null,
 {n:'閃亮星塵',t:0,cols:['#fff6a8','#ffffff']},{n:'愛心泡泡',t:0,cols:['#ff7ab0','#ffd0e8']},{n:'櫻花飛舞',t:0,cols:['#ffb8d0','#ffffff']},{n:'糖果雨',t:0,cols:['#ff7ab0','#7ad0ff','#ffe24a']},{n:'音符跳躍',t:0,cols:['#8a6aff','#ffffff']},{n:'冰晶風暴',t:0,cols:['#9fe3ff','#ffffff']},
 {n:'彩虹拖尾',t:1,cols:['rainbow']},{n:'雷電環繞',t:1,cols:['#ffe14a','#7ad0ff']},{n:'火焰之翼',t:1,cols:['#ff6a2a','#ffd23f']},{n:'極光彩帶',t:1,cols:['#7af0d8','#a07aff','#7ab0ff']},{n:'煙火綻放',t:1,cols:['#ff5a5a','#ffe24a','#7ad0ff']},{n:'水晶稜光',t:1,cols:['#c8b8ff','#9fe3ff','#ffffff']},
 {n:'熔岩爆發',t:2,cols:['#ff4a1a','#ffb02a']},{n:'幽靈魂火',t:2,cols:['#7affd8','#a07aff']},{n:'龍捲旋風',t:2,cols:['#c8f0ff','#ffffff']},{n:'黃金光環',t:2,cols:['#ffd23f','#fff6a8']},{n:'銀河漩渦',t:2,cols:['#6a5aff','#ff7ad0','#ffffff']},
 {n:'天使光翼',t:3,cols:['#ffffff','#fff2b0']},{n:'黑洞引力',t:3,cols:['#2a1050','#a07aff','#ffffff']},{n:'創世神光',t:3,cols:['rainbow','#ffffff']},
 {n:'聖誕彩燈',t:2,cols:['#ff3b3b','#2fc35a','#ffd23f','#ffffff'],xmas:1},
 // R9：7 種自然元素神話（22–28）。連同天使(光)、黑洞(暗)、創世(彩虹) 神話級共 10 種
 {n:'火鳳凰烈焰',t:3,cols:['#ff5a1a','#ffc02a','#fff0a0','#7a2a18']},{n:'海神巨浪',t:3,cols:['#36b8ff','#1f6fe0','#e6fbff']},{n:'萬雷飛龍',t:3,cols:['#ffe23a','#a56bff','#ffffff']},{n:'冰狼極寒',t:3,cols:['#8fe4ff','#4aa6ff','#ffffff']},{n:'颶風神鷹',t:3,cols:['#7ff0e0','#ffffff','#9fd4ff']},{n:'大地岩龜',t:3,cols:['#a8743c','#ffb82e','#fff0a0','#6e4a2a']},{n:'花神森林',t:3,cols:['#ff7ab8','#ffd0e6','#4fc45a','#ffe45a']},
 // R12：6 種屬性神話（29–34），神話級共 16 種
 {n:'金鱗祥龍',t:3,cols:['#ff4030','#ffc62e','#fff4c8']},{n:'霸拳犀王',t:3,cols:['#ff7a24','#ffb84a','#fff2c0','#8a4a26']},{n:'齒輪巨象',t:3,cols:['#9fc0dc','#ffb93e','#f4fbff','#6d86a4']},{n:'占星夜梟',t:3,cols:['#ff6ad0','#7a4cf0','#ffe0ff']},{n:'劇毒彩蛙',t:3,cols:['#b04cf0','#7a22c0','#ff9a3c']},{n:'幽燈水母',t:3,cols:['#54c8ff','#5a4ce0','#dcf6ff']},
 // R21：10 種即時光影神話（35–44，畫法在 fx2.js），神話級共 26 種
 {n:'極光天幕',t:3,cols:['#3dffa8','#4ab8ff','#b06aff']},{n:'星河萬象',t:3,cols:['#ff8ad0','#6a8aff','#fff2d0']},{n:'萬花晶宮',t:3,cols:['#ff8af0','#7ad8ff','#fff08a']},{n:'千瓣蓮華',t:3,cols:['#ff8ac0','#ffd06a','#fff4e0']},{n:'幻夢蝶舞',t:3,cols:['#4ac8ff','#c86aff','#ff9ad8']},{n:'時空之門',t:3,cols:['#3df0e0','#ffc850','#e0fffa']},{n:'烈日神輪',t:3,cols:['#ff6a1a','#ffc83a','#fff4c0']},{n:'流星花火',t:3,cols:['#7ab8ff','#ffd86a','#ff9ae0']},{n:'彩虹泡泡國',t:3,cols:['rainbow','#ffffff','#8ad8ff']},{n:'月夜天燈',t:3,cols:['#ffb04a','#ffe8a0','#9ac0ff']},
 // R22：50 款主題庫存（45–94，畫法在 fx3.js／fx4.js）。預設不上架，由管理者後台決定
 {n:'青花瓷韻',t:3,sr:3,cols:['#1f4fc0','#f4f9ff','#8fc0ff']},{n:'水墨仙山',t:3,sr:3,cols:['#1c2430','#f2efe4','#e0483a']},{n:'宮燈夜宴',t:3,sr:3,cols:['#ff4a3a','#ffc93f','#fff0b0']},{n:'仙鶴祥雲',t:3,sr:3,cols:['#ffb63a','#ff6a3a','#fff2c8']},{n:'牡丹盛世',t:3,sr:3,cols:['#ff5a9a','#ffc93f','#fff0d8']},
 {n:'千本鳥居',t:3,sr:4,cols:['#ff4a30','#ffb63a','#fff0c0']},{n:'富士櫻雪',t:3,sr:4,cols:['#5a7ad8','#ffd0e4','#ff9ac8']},{n:'錦鯉躍浪',t:3,sr:4,cols:['#2a8aff','#0f4aa8','#e8faff']},{n:'和傘花舞',t:3,sr:4,cols:['#ff4a6a','#ffe0a0','#ffffff']},{n:'夏祭風鈴',t:3,sr:4,cols:['#4ac8ff','#ff6a9a','#ffe27a']},
 {n:'草莓蛋糕塔',t:3,sr:5,cols:['#ffd0e2','#fff6ea','#ff8ab8']},{n:'甜甜圈雨',t:3,sr:5,cols:['#ff8ac0','#fff0dc','#ffd86a']},{n:'冰淇淋山',t:3,sr:5,cols:['#ffb0d4','#a8ecff','#fff8e0']},{n:'棒棒糖摩天輪',t:3,sr:5,cols:['#ff5a9a','#fff0f6','#ffe24a']},{n:'巧克力瀑布',t:3,sr:5,cols:['#5a2a14','#9a5a30','#ffe0b0']},
 {n:'珊瑚龍宮',t:3,sr:6,cols:['#ff7a9a','#3dd8e0','#ffe9a0']},{n:'人魚珍珠',t:3,sr:6,cols:['#ff9ad0','#9fe0ff','#fff6ff']},{n:'海龜漫遊',t:3,sr:6,cols:['#3dd89a','#4ac8ff','#f0ffd0']},{n:'沉船寶藏',t:3,sr:6,cols:['#ffc93f','#2a7ac8','#fff2b0']},{n:'鯊魚風暴',t:3,sr:6,cols:['#5a7aa8','#9fd4ff','#ffffa0']},
 {n:'霓虹都市',t:3,sr:7,cols:['#3df0ff','#ff4ad0','#fff27a']},{n:'火箭升空',t:3,sr:7,cols:['#ff6a3a','#4ab0ff','#fff2c0']},{n:'飛碟來襲',t:3,sr:7,cols:['#5affb0','#c86aff','#f0ffb0']},{n:'機甲核心',t:3,sr:7,cols:['#3dc8ff','#ffc93f','#ffffff']},{n:'復古夕陽',t:3,sr:7,cols:['#ffd23f','#ff3fa0','#3df0ff']},
 {n:'金字塔神光',t:3,sr:8,cols:['#ffd23f','#ff9a2a','#5ad8ff']},{n:'希臘神殿',t:3,sr:8,cols:['#4a7aff','#fff8ea','#ffd86a']},{n:'叢林神廟',t:3,sr:8,cols:['#3fc88a','#e8483a','#ffd23f']},{n:'維京長船',t:3,sr:8,cols:['#4affc0','#7a6aff','#ffd86a']},{n:'巨石符文',t:3,sr:8,cols:['#5affe0','#8a9aff','#f4f0d8']},
 {n:'飛天魔法書',t:3,sr:9,cols:['#a86aff','#ffc93f','#fff2c8']},{n:'魔藥實驗室',t:3,sr:9,cols:['#7aff6a','#ff4ad8','#d8ffb0']},{n:'水晶球占卜',t:3,sr:9,cols:['#b46aff','#ff6ac8','#ffe27a']},{n:'魔女之夜',t:3,sr:9,cols:['#fff0c0','#ff9a2a','#8a5aff']},{n:'彩繪玻璃',t:3,sr:9,cols:['#ff4a6a','#3a8aff','#ffd23f']},
 {n:'春芽花開',t:3,sr:10,cols:['#8fe86a','#ff9ac8','#fff6b0']},{n:'盛夏葵園',t:3,sr:10,cols:['#ffd23f','#6fd66a','#fff6c0']},{n:'楓紅秋色',t:3,sr:10,cols:['#ff5a24','#ffb01f','#ffe27a']},{n:'冬雪松林',t:3,sr:10,cols:['#9fe4ff','#6a8aff','#ffffff']},{n:'雷雨小烏雲',t:3,sr:10,cols:['#7a8ad8','#8fd4ff','#ffe83a']},
 {n:'彩虹鋼琴',t:3,sr:11,cols:['#ff5ab0','#4ac8ff','#ffe27a']},{n:'黑膠唱片',t:3,sr:11,cols:['#ff4a8a','#3df0ff','#fff27a']},{n:'迪斯可之夜',t:3,sr:11,cols:['#ff5ad0','#5ae0ff','#fff27a']},{n:'搖滾舞台',t:3,sr:11,cols:['#e8263a','#ffb01f','#ffe27a']},{n:'馬戲團嘉年華',t:3,sr:11,cols:['#ff3f4a','#fff6e8','#ffd23f']},
 {n:'積木城堡',t:3,sr:12,cols:['#ff3f3a','#ffd02a','#2f8aff']},{n:'旋轉木馬',t:3,sr:12,cols:['#ff8ad0','#fff0fa','#ffd86a']},{n:'熱氣球節',t:3,sr:12,cols:['#a8dcff','#ffe0b8','#ff8a5a']},{n:'小火車出發',t:3,sr:12,cols:['#ff5a5a','#3f9a52','#ffe27a']},{n:'紙飛機飛行隊',t:3,sr:12,cols:['#8fd4ff','#ffb0d8','#ffffff']},
 // R23：侏羅紀時代（95–104，fx5.js）
 {n:'暴龍怒吼',t:3,sr:13,cols:['#8a6a3a','#ff8a2a','#ffe27a']},{n:'三角龍衝鋒',t:3,sr:13,cols:['#a8743c','#ffb63a','#fff0c0']},{n:'劍龍晶背',t:3,sr:13,cols:['#ff6a3a','#4ae0b0','#ffd86a']},{n:'長頸龍森林',t:3,sr:13,cols:['#4fb85a','#a8e8d0','#fff2b0']},{n:'翼龍風暴',t:3,sr:13,cols:['#6a7ac0','#9fd4ff','#ffe83a']},{n:'迅猛龍小隊',t:3,sr:13,cols:['#2a8a7a','#4a7ae0','#f4f4d0']},{n:'鎧龍堡壘',t:3,sr:13,cols:['#ffc93f','#ff8a3a','#fff4d0']},{n:'滄龍巨浪',t:3,sr:13,cols:['#2a9aff','#0c3a8a','#d8f8ff']},{n:'火山大爆發',t:3,sr:13,cols:['#ff3a0a','#ff9a1a','#fff0a0']},{n:'恐龍蛋孵化',t:3,sr:13,cols:['#8fe07a','#ff9ac0','#fff2b0']},
 // R24：山海神獸（105–114，fx6.js）
 {n:'青龍盤雲',t:3,sr:14,cols:['#1fae8a','#7affe0','#ffe27a']},{n:'白虎嘯月',t:3,sr:14,cols:['#8fdcff','#e8f4ff','#ffe27a']},{n:'朱雀焚天',t:3,sr:14,cols:['#ff4a24','#ffb01f','#fff0a0']},{n:'玄武鎮海',t:3,sr:14,cols:['#2a6ad8','#4ae0ff','#e8fbff']},{n:'麒麟獻瑞',t:3,sr:14,cols:['#ffb63a','#ff6a3a','#fff2c0']},{n:'九尾靈狐',t:3,sr:14,cols:['#ff7ab8','#c86aff','#fff0fa']},{n:'鯤鵬展翅',t:3,sr:14,cols:['#3a7ae8','#8fd8ff','#ffe27a']},{n:'貔貅招財',t:3,sr:14,cols:['#ffc21f','#3ad8a0','#fff2b0']},{n:'三足金烏',t:3,sr:14,cols:['#ff8a1a','#ffd23f','#fff6c0']},{n:'月宮玉兔',t:3,sr:14,cols:['#ffe8a8','#9ac0ff','#ffffff']},
 // R27：蟲蟲王國（115–124，fx7.js）
 {n:'獨角仙將軍',t:3,sr:15,cols:['#4fc23a','#c8823a','#ffd84a']},{n:'鍬形蟲對決',t:3,sr:15,cols:['#ff4a3a','#3a8aff','#ffe85a']},{n:'螢火蟲之夜',t:3,sr:15,cols:['#2fae6a','#c8ff4a','#fff6a0']},{n:'蜜蜂女王',t:3,sr:15,cols:['#ff9a1a','#ffc42a','#fff0a8']},{n:'瓢蟲疊疊樂',t:3,sr:15,cols:['#ff3a3a','#ff9ac8','#ffffff']},{n:'蜻蜓點水',t:3,sr:15,cols:['#1f9ab8','#ff9a6a','#ffe6a8']},{n:'螳螂武士',t:3,sr:15,cols:['#2f9a4a','#a8f05a','#fff6d0']},{n:'毛毛蟲列車',t:3,sr:15,cols:['#5fc83a','#ffd84a','#f4ffc0']},{n:'螞蟻搬糖隊',t:3,sr:15,cols:['#ff5a5a','#ffb84a','#fff8ec']},{n:'露珠蜘蛛網',t:3,sr:15,cols:['#5a7aff','#8af0ff','#f4fbff']},
 // R27：工程車隊（125–134，fx8.js）
 {n:'挖土機尋寶',t:3,sr:16,cols:['#ffb81f','#8a5a30','#7affe0']},{n:'消防車彩虹',t:3,sr:16,cols:['#ff3a2a','#4ac8ff','#ffffff']},{n:'彩色攪拌車',t:3,sr:16,cols:['#2fa8ff','#ff6ab0','#ffe24a']},{n:'高空大吊車',t:3,sr:16,cols:['#2a7aff','#ffb81f','#e8f8ff']},{n:'寶石砂石車',t:3,sr:16,cols:['#b45aff','#ffc21f','#7affea']},{n:'彩虹壓路機',t:3,sr:16,cols:['#ff8a1f','#5ad86a','#fff2b0']},{n:'警車大追逐',t:3,sr:16,cols:['#ff3048','#2f6aff','#ffffff']},{n:'愛心救護車',t:3,sr:16,cols:['#ff5a8a','#4fe0c8','#fff0f4']},{n:'怪獸大腳車',t:3,sr:16,cols:['#8ae01f','#ff5a1a','#ffe24a']},{n:'直升機救援',t:3,sr:16,cols:['#ff7a1f','#3ac0ff','#fff2a0']},
 // R27：運動冠軍（135–144，fx9.js）
 {n:'烈焰足球',t:3,sr:17,cols:['#ff4a1a','#ffc21f','#fff6d0']},{n:'灌籃籃球雨',t:3,sr:17,cols:['#7a2ae8','#ff7a1a','#ffe27a']},{n:'小熊全壘打',t:3,sr:17,cols:['#2a6aff','#ff3a4a','#fff2a0']},{n:'保齡球全倒',t:3,sr:17,cols:['#ff3ad0','#3ad8ff','#ffe23a']},{n:'網球龍捲風',t:3,sr:17,cols:['#7ae8ff','#3ab4ff','#d8ff3a']},{n:'賽車衝線',t:3,sr:17,cols:['#ff2a3a','#2a8aff','#ffd23f']},{n:'企鵝滑板王',t:3,sr:17,cols:['#ff4a9a','#3affe0','#ffe23a']},{n:'袋鼠拳擊賽',t:3,sr:17,cols:['#ff2a3a','#3a7aff','#ffd23f']},{n:'青蛙游泳賽',t:3,sr:17,cols:['#ff4a5a','#2ab8ff','#ffe04a']},{n:'冠軍金獎盃',t:3,sr:17,cols:['#ffb01f','#ffd23f','#fff2b0']},
 // R27：極地冒險（145–154，fx10.js）
 {n:'企鵝大遊行',t:3,sr:18,cols:['#ff8a1f','#ffd23f','#fff2dc']},{n:'白熊釣魚趣',t:3,sr:18,cols:['#1560d8','#3fe0e8','#fff6e0']},{n:'雪橇犬衝刺',t:3,sr:18,cols:['#ff3340','#3a4a8a','#fff0f0']},{n:'冰屋烤棉花糖',t:3,sr:18,cols:['#ff8a2a','#b0203a','#ffe6a8']},{n:'海豹頂球秀',t:3,sr:18,cols:['#ff4f9a','#ffd21f','#25d0c8']},{n:'獨角鯨破冰',t:3,sr:18,cols:['#2affa0','#1ac0d8','#e0fff0']},{n:'猛獁象家族',t:3,sr:18,cols:['#c8762a','#ffb03a','#ffe8b8']},{n:'雪怪雪球戰',t:3,sr:18,cols:['#8a4af0','#b8f03a','#ffffff']},{n:'破冰船出航',t:3,sr:18,cols:['#ff3b30','#ffd02a','#eaf4ff']},{n:'粉晶冰城堡',t:3,sr:18,cols:['#ff7ac0','#c89aff','#fff0f8']},
 // R27：騎士王國（155–164，fx11.js）
 {n:'石中聖劍',t:3,sr:19,cols:['#3a7aff','#ffd23f','#e8fbff']},{n:'騎士衝鋒',t:3,sr:19,cols:['#2f5ae0','#ffc93f','#ff4a4a']},{n:'紅龍守寶',t:3,sr:19,cols:['#ff3a24','#ffc21f','#fff0a0']},{n:'國王大皇冠',t:3,sr:19,cols:['#d81f4a','#ffd23f','#fff4e0']},{n:'彩蛋投石車',t:3,sr:19,cols:['#ff9a3a','#3ab0ff','#fff0a0']},{n:'魔法盾牆',t:3,sr:19,cols:['#7a4aff','#3ad8ff','#ffd86a']},{n:'城堡吊橋',t:3,sr:19,cols:['#4a9aff','#ff8ac0','#ffe27a']},{n:'獅鷲飛騎',t:3,sr:19,cols:['#e8a03a','#6ac8ff','#fff4d0']},{n:'精靈神射手',t:3,sr:19,cols:['#3fc86a','#b8ff6a','#fff2a0']},{n:'石巨人守護',t:3,sr:19,cols:['#c09a72','#ffa52a','#7ae06a']},
 // R27：水果農場（165–174，fx12.js）
 {n:'西瓜滾滾樂',t:3,sr:20,cols:['#ff3b4e','#4fc84a','#eaffb0']},{n:'鳳梨小火箭',t:3,sr:20,cols:['#ffb81f','#3fc85a','#fff3a0']},{n:'香蕉彎月船',t:3,sr:20,cols:['#ffd23f','#6a7aff','#fff6c0']},{n:'葡萄飛天籃',t:3,sr:20,cols:['#9a4cf0','#5fc84a','#f0d8ff']},{n:'蘋果大豐收',t:3,sr:20,cols:['#f0283a','#6ad84e','#fff2b0']},{n:'乳牛牛奶瀑布',t:3,sr:20,cols:['#ff9fc0','#5ab8ff','#ffffff']},{n:'小豬泥巴池',t:3,sr:20,cols:['#ff9dbd','#a8683c','#ffe0c8']},{n:'公雞報日出',t:3,sr:20,cols:['#ffb02a','#ff6a5a','#fff0b0']},{n:'綿羊跳柵欄',t:3,sr:20,cols:['#c8b0ff','#ff9ad0','#fff6c8']},{n:'曳引機菜園',t:3,sr:20,cols:['#ff7a2a','#6ad04a','#fff0a8']},
 // R27：機甲戰隊（175–184，fx13.js）
 {n:'黃金機獅',t:3,sr:21,cols:['#ffb81f','#ff7a1a','#36e8ff']},{n:'鋼翼獵鷹',t:3,sr:21,cols:['#2b3246','#ff2f3a','#c6d2e2']},{n:'鑽地突擊隊',t:3,sr:21,cols:['#ff7a14','#ffd02a','#c8d4e0']},{n:'機鯊潛艇',t:3,sr:21,cols:['#0fb0b4','#ffd23a','#5afff0']},{n:'噴射巨人',t:3,sr:21,cols:['#2f5cf0','#ffdc2e','#dfe9ff']},{n:'磁浮戰車隊',t:3,sr:21,cols:['#35c94a','#c8ff3a','#5afff0']},{n:'鐵拳猩猩',t:3,sr:21,cols:['#e8202e','#ffcf2a','#fff0b0']},{n:'光盾浮游隊',t:3,sr:21,cols:['#3aa0ff','#4af4ff','#f0faff']},{n:'合體劍鬥士',t:3,sr:21,cols:['#ff5fb2','#4a34c0','#6af6ff']},{n:'雷尾機蠍',t:3,sr:21,cols:['#8a34e8','#b8ff2a','#c89aff']},
 // R27：寶島台灣（185–194，fx14.js）
 {n:'珍奶大噴泉',t:3,sr:22,cols:['#d8985a','#ff7a9a','#fff0d8']},{n:'小籠包蒸籠',t:3,sr:22,cols:['#e2ac5c','#ff9a5a','#fff4dc']},{n:'夜市撈金魚',t:3,sr:22,cols:['#2a9ae8','#ff5a2a','#fff0a0']},{n:'台灣黑熊',t:3,sr:22,cols:['#3fae5a','#ffd23f','#fff6d0']},{n:'藍鵲長尾陣',t:3,sr:22,cols:['#1f6af0','#5ac0ff','#ffe27a']},{n:'雲海神木',t:3,sr:22,cols:['#ff9a6a','#2f9a5a','#fff0b0']},{n:'芒果冰山',t:3,sr:22,cols:['#ff9f14','#5ad0f4','#fffbe6']},{n:'龍舟競渡',t:3,sr:22,cols:['#1fa4d8','#e8322a','#ffe27a']},{n:'醒獅鞭炮',t:3,sr:22,cols:['#e82a1e','#ffd23f','#fff0b0']},{n:'梅花鹿飛躍',t:3,sr:22,cols:['#5cc84a','#d8763a','#ff7aa8']},
 // R27：太陽系之旅（195–204，fx15.js）
 {n:'水星隕石坑',t:3,sr:23,cols:['#ff9a3a','#ffd27a','#fff2d0']},{n:'金星硫酸雲',t:3,sr:23,cols:['#ffb02a','#ff6a1a','#fff0b0']},{n:'地球在腳下',t:3,sr:23,cols:['#2a8aff','#5ae08a','#eaf8ff']},{n:'火星探測車',t:3,sr:23,cols:['#ff6a3a','#ffb27a','#bfe4ff']},{n:'木星大紅斑',t:3,sr:23,cols:['#ff7a3a','#ffd9a0','#fff4e0']},{n:'土星光環',t:3,sr:23,cols:['#ffc24a','#ffe2a0','#fffbe8']},{n:'天王星躺躺',t:3,sr:23,cols:['#3ad0d8','#a8fff4','#ffffff']},{n:'海王星風暴',t:3,sr:23,cols:['#1f5aff','#5ac8ff','#f0fcff']},{n:'月球登陸',t:3,sr:23,cols:['#8fa4d8','#cfe0ff','#ffd27a']},{n:'彗星長尾巴',t:3,sr:23,cols:['#4ab0ff','#ffe0a0','#ffffff']},
 // R27：海盜傳說（205–214，fx16.js）
 {n:'海盜船起航',t:3,sr:24,cols:['#1f8ae8','#e8334a','#e8fbff']},{n:'章魚大海怪',t:3,sr:24,cols:['#1a5ad0','#3ad0e8','#ffb0e8']},{n:'鸚鵡船長',t:3,sr:24,cols:['#ff3f3a','#2a7aff','#ffd02a']},{n:'骷髏嘉年華',t:3,sr:24,cols:['#ff4a8a','#28c8c0','#ffd23f']},{n:'煙火大砲',t:3,sr:24,cols:['#ff4a8a','#3ad8ff','#ffd23f']},{n:'藏寶圖探險',t:3,sr:24,cols:['#ff4a3a','#3ab8b0','#ffe27a']},{n:'航海羅盤',t:3,sr:24,cols:['#ffb82a','#2a6ae8','#fff2b8']},{n:'幽靈海盜船',t:3,sr:24,cols:['#1f8a9a','#5affd8','#d8fff0']},{n:'暴風燈塔',t:3,sr:24,cols:['#2a7ad8','#142a6a','#bfe8ff']},{n:'椰島螃蟹軍',t:3,sr:24,cols:['#ff5a3a','#1fa8e8','#ffe9a0']}];
/* 系列：0 經典 1 守護神獸 2 夢幻光影 3 起是主題系列（每系列 5 款） */
SE.SR=[['經典特效','✨'],['守護神獸','🐉'],['夢幻光影','🌌'],['東方神韻','🏮'],['和風祭典','⛩️'],['甜點王國','🍰'],['深海奇境','🐠'],['未來科技','🚀'],['古文明','🏛️'],['魔法學院','🔮'],['四季之歌','🍁'],['音樂派對','🎸'],['玩具樂園','🧸'],['侏羅紀時代','🦖'],['山海神獸','🐲'],['蟲蟲王國','🪲'],['工程車隊','🚧'],['運動冠軍','🏆'],['極地冒險','🐧'],['騎士王國','🏰'],['水果農場','🍉'],['機甲戰隊','🤖'],['寶島台灣','🧋'],['太陽系之旅','🪐'],['海盜傳說','🏴‍☠️']];
SE.srOf=id=>{const f=SE.FX[id];return !f?0:f.sr!=null?f.sr:f.t<3?0:id>=35?2:1};
SE.FXN=SE.FX.length-1;SE.FXROLL=20; // 1–20 是第一批；21 聖誕彩燈是活動獎勵、不開放抽；22 起是自然元素
/* R22：特效上架設定（管理者後台）。大玩家和小玩家共用一份：on=上架、w=四個等級的機率、x=單一款的出現倍率、q=蛋帶特效的倍率 */
SE.FXSTOCK=45;SE.FXCD={v:1,ts:0,w:[45,25,15,15],on:{},x:{},q:1,tm:.08};SE.FXC=JSON.parse(JSON.stringify(SE.FXCD));
SE.fxFix=c=>{const o=JSON.parse(JSON.stringify(SE.FXCD));if(!c||typeof c!=='object')return o;const n=(v,a,b,d)=>typeof v==='number'&&isFinite(v)?Math.min(b,Math.max(a,v)):d;o.ts=n(c.ts,0,1e14,0);if(Array.isArray(c.w)&&c.w.length===4)o.w=c.w.map((v,i)=>n(v,0,100,o.w[i]));if(!(o.w[0]+o.w[1]+o.w[2]+o.w[3]>0))o.w=SE.FXCD.w.slice();o.q=n(c.q,.25,3,1);o.tm=n(c.tm,0,1,.08);
 for(let i=1;i<=SE.FXN;i++){if(c.on&&(c.on[i]===0||c.on[i]===1))o.on[i]=c.on[i];if(c.x&&typeof c.x[i]==='number')o.x[i]=n(c.x[i],.1,5,1)}return o};
SE.fxOn=id=>{const f=SE.FX[id];if(!f||f.xmas)return false;const v=SE.FXC.on[id];return v==null?id<SE.FXSTOCK:!!v};
try{const j=localStorage.getItem('stealegg_fxcfg');if(j)SE.FXC=SE.fxFix(JSON.parse(j))}catch(e){}
SE.fxPool=t=>{const o=[];for(let i=1;i<=SE.FXN;i++)if(SE.FX[i].t===t&&SE.fxOn(i))o.push(i);return o};
/* 抽特效：先抽等級，再從「有上架」的裡面抽；神話優先給還沒收集到的；那一級全下架就往低一級找 */
SE.rollFx=()=>{const P=[0,1,2,3].map(SE.fxPool),w=SE.FXC.w.map((v,i)=>P[i].length?v:0);if(!(w[0]+w[1]+w[2]+w[3]>0))return 0;const t=SE.pickW(w);let ids=P[t];
 if(t===3){const nw=ids.filter(i=>!SE.S.fxs[i]);if(nw.length)ids=nw}return ids[SE.pickW(ids.map(i=>SE.FXC.x[i]||1))]};
/* 寵物：id = 生態域*3 + 稀有度。img = Gemini 2D 圖（art/xxx.png，UI 與孵化畫面用）。
   shape 是給 3D 模型用的描述：body 主色、belly 肚子色、ears 耳朵型、extra 特徵、look 外觀說明 */
SE.PETS=[
 {n:'葉耳兔',c:'#b6e388',c2:'#effbd9',e:'long',look:'嫩綠圓兔，長耳朵內側粉紅'},
 {n:'橡果小刺蝟',c:'#a8d89a',c2:'#fbe9cc',e:'round',x:'acorn',img:'pet_forest',look:'薄荷綠刺蝟，背上蓬鬆圓刺，奶油色臉與肚，頭戴棕色橡果帽+兩片小綠芽'},
 {n:'古樹龍',c:'#3fae5a',c2:'#cdf0b0',e:'horn',x:'wings',look:'綠色小龍，奶黃小角，葉子形小翅膀'},
 {n:'泡泡青蛙',c:'#8fd6a0',c2:'#eafbe9',e:'none',look:'淺綠青蛙，大眼睛在頭頂'},
 {n:'睡蓮小水獺',c:'#a8dbe8',c2:'#fbf3dc',e:'round',img:'pet_lake',look:'粉藍水獺，奶油色臉肚，頭頂綠荷葉+粉紅睡蓮，扁尾巴'},
 {n:'水晶小鯨',c:'#7fc8ff',c2:'#e6f6ff',e:'none',x:'tail',look:'水藍半透明小鯨，背上噴小水花'},
 {n:'沙沙雞',c:'#e3c193',c2:'#fff1dc',e:'none',x:'beak',look:'沙色圓滾滾鵪鶉，身上棕色斑點，頭頂一根捲起的棕色小羽毛'},
 {n:'仙人掌小狐狸',c:'#a6d6a0',c2:'#fbe9cc',e:'tri',x:'spikes',img:'pet_desert',look:'薄荷綠仙人掌身狐狸，大耳朵，身上淡黃小圓點，頭側一朵珊瑚粉花，蓬尾奶油尾尖'},
 {n:'烈陽鳳凰',c:'#e0456b',c2:'#ffe6a8',e:'comb',x:'flame',look:'玫瑰紅圓鳳凰，腦後金色太陽環，三根細冠羽，往上翹的金色尾羽'},
 {n:'冰晶兔',c:'#bfe6ff',c2:'#f3fbff',e:'long',look:'冰藍兔子，耳尖有冰晶'},
 {n:'雪花小海豹',c:'#f4f8ff',c2:'#ffffff',e:'none',img:'pet_snow',look:'棉花糖白海豹，淡紫藍蓬鬆雲朵圍脖，頭頂淡青雪花，小鰭足'},
 {n:'冰晶龍',c:'#7fb8ff',c2:'#e2f0ff',e:'horn',x:'wings',look:'冰藍小龍，水晶角與冰晶翅膀'},
 {n:'熔岩鼠',c:'#e3724f',c2:'#ffe0c8',e:'round',look:'橘紅小鼠，背上熔岩裂紋'},
 {n:'火山小恐龍',c:'#f59c7c',c2:'#fdf0c2',e:'none',img:'pet_volcano',look:'珊瑚橘小恐龍，奶黃肚子，頭頂迷你火山口冒小白煙，背上金黃圓點，短尾'},
 {n:'火焰小龍',c:'#c8325a',c2:'#fde9c8',e:'horn',x:'flame',look:'紅莓色圓頭小龍，奶油肚，背上一排發光小火苗鱗片，短圓尾'},
 {n:'星星兔',c:'#b9a3e8',c2:'#f1ebff',e:'long',look:'淡紫兔子，身上星星點點'},
 {n:'土星小章魚',c:'#c7b6ee',c2:'#f1ebff',e:'none',img:'pet_space',look:'薰衣草紫圓章魚，6 隻短胖觸手，腰間繞一圈粉彩行星環，頭頂觸角頂著發光小星星'},
 {n:'銀河鳥',c:'#6f5fd8',c2:'#e9e4ff',e:'none',x:'wings',look:'靛紫漸層小鳥，頭頂一根捲曲觸羽頂著小星星，身上星點'},
 {n:'棉花糖小羊',c:'#ffe3f1',c2:'#ffffff',e:'round',x:'fluff',look:'粉白棉花糖捲毛小羊，捲毛像一顆顆棉花糖，小粉紅蹄，頭上一顆紅櫻桃'},
 {n:'甜甜圈貓',c:'#f2c28c',c2:'#fff4e0',e:'tri',x:'donut',look:'焦糖色小貓，身體圍著一圈粉紅糖霜甜甜圈游泳圈，上面有彩色糖粒'},
 {n:'糖果獨角馬',c:'#fff2fa',c2:'#ffffff',e:'tri',x:'horn1',look:'白色圓胖小馬，額頭一根粉藍黃螺旋糖果角，粉紫色波浪鬃毛像棒棒糖'},
 {n:'珊瑚小魚',c:'#ff9a6b',c2:'#fff0dc',e:'none',x:'fins',look:'珊瑚橘圓胖小魚，白色條紋，大魚鰭，頭頂一小株粉紅珊瑚'},
 {n:'海星寶寶',c:'#ffcf5a',c2:'#fff3c8',e:'none',x:'star5',look:'鵝黃色胖胖五角海星，表面小圓點，站著走路'},
 {n:'水母仙子',c:'#c9b8ff',c2:'#f4f0ff',e:'none',x:'jelly',look:'半透明淡紫水母，圓傘頭，下面飄著 5 條粉色緞帶觸手，頭頂小珍珠'},
 {n:'雲朵小狗',c:'#ffffff',c2:'#eaf4ff',e:'round',x:'cloud',look:'白雲做的蓬鬆小狗，耳朵是小雲朵，脖子繫天藍色領巾'},
 {n:'風鈴鳥',c:'#8fd3ff',c2:'#f0faff',e:'none',x:'wings',look:'天藍色圓鳥，尾巴掛一個金色小風鈴，翅膀像紙飛機'},
 {n:'閃電小龍',c:'#ffd84a',c2:'#fff7cf',e:'horn',x:'bolt',look:'檸檬黃小龍，背上一排藍色閃電形鱗片，尾巴尖是閃電'},
 {n:'寶石蝸牛',c:'#a9e6d6',c2:'#f0fffa',e:'none',x:'gemshell',look:'薄荷綠小蝸牛，背著一顆紫色多面寶石殼，觸角頂著小亮點'},
 {n:'水晶蝙蝠',c:'#9b8cff',c2:'#ece8ff',e:'tri',x:'batwing',look:'藍紫小蝙蝠，翅膀是半透明水晶片，大眼睛，小尖牙'},
 {n:'鑽石烏龜',c:'#7fd6b0',c2:'#e8fff4',e:'none',x:'diashell',look:'綠色小烏龜，龜殼是閃亮淡藍鑽石切面'},
 {n:'齒輪小貓',c:'#c9d2de',c2:'#f4f7fb',e:'tri',x:'gear',look:'銀灰機器小貓，背上一顆轉動的金色齒輪，眼睛是藍色發光螢幕'},
 {n:'電池毛毛蟲',c:'#7ee07a',c2:'#e8ffe6',e:'none',x:'battery',look:'綠色毛毛蟲，身體一節一節像電池，頭上天線閃光'},
 {n:'機械恐龍',c:'#5aa0ff',c2:'#e6f0ff',e:'none',x:'mech',look:'寶藍色機器小恐龍，背上一排橘色螺絲刺，胸口愛心燈'},
 {n:'彩虹蝴蝶',c:'#ffb3d1',c2:'#fff0f6',e:'none',x:'butterfly',look:'圓胖粉紅小蝴蝶，大翅膀是彩虹漸層，觸角頂著愛心'},
 {n:'星光小鹿',c:'#f3d19c',c2:'#fff6e4',e:'round',x:'antler',look:'奶茶色小鹿，鹿角是金色星星枝，身上白色星點'},
 {n:'夢幻獨角獸',c:'#ffffff',c2:'#fdf4ff',e:'tri',x:'horn1',look:'白色獨角獸，彩虹鬃毛和尾巴，金色角，背上一對小羽翼'}];
SE.PETS_EXT=[{n:'蘑菇小兔',a:'bunny',c:'#f2e0c8',c2:'#ffffff',acc:'mushhat'},{n:'孢子精靈',a:'slime',c:'#ff7b7b',c2:'#ffffff',acc:'dots'},{n:'蘑菇小龍',a:'dragon',c:'#c8504a',c2:'#ffeedd',acc:'mushhat'},{n:'竹子熊貓',a:'panda',c:'#ffffff',c2:'#333344',acc:'bamboo'},{n:'竹葉小蛇',a:'snake',c:'#7fd06a',c2:'#e8ffd8',acc:'leaf'},{n:'竹筍小鼠',a:'mouse',c:'#c9a36a',c2:'#fff2d8',acc:'sprout'},{n:'櫻花小狐',a:'fox',c:'#ffc9da',c2:'#ffffff',acc:'flower'},{n:'花瓣小鳥',a:'bird',c:'#ff9fbf',c2:'#ffffff',acc:'flower'},{n:'櫻花小鹿',a:'deer',c:'#f6d2b0',c2:'#ffffff',acc:'flower'},{n:'楓葉松鼠',a:'mouse',c:'#e07a3a',c2:'#ffe2c0',acc:'leaf'},{n:'橡果刺蝟',a:'mouse',c:'#a0703a',c2:'#ffe8c8',acc:'spikes'},{n:'楓葉貓頭鷹',a:'owl',c:'#d98a3a',c2:'#ffe0b0',acc:'leaf'},{n:'鸚鵡寶寶',a:'bird',c:'#3fc45a',c2:'#ffe24a',acc:'crest'},{n:'香蕉小猴',a:'monkey',c:'#b07a4a',c2:'#ffe0c0',acc:'none'},{n:'香蕉小蛇',a:'snake',c:'#ffe04a',c2:'#fff6c0',acc:'none'},{n:'荷葉青蛙',a:'frog',c:'#6fd06a',c2:'#e8ffd0',acc:'leaf'},{n:'荷葉烏龜',a:'turtle',c:'#5aa85a',c2:'#d8f0c0',acc:'leaf'},{n:'泡泡史萊姆',a:'slime',c:'#8fbf5a',c2:'#e8ffd0',acc:'bubbles'},{n:'紅岩蜥蜴',a:'dino',c:'#e0703a',c2:'#ffd8b0',acc:'none'},{n:'仙人掌小狗',a:'dog',c:'#6fbf5a',c2:'#e8ffd0',acc:'spikes'},{n:'羽毛小鷹',a:'bird',c:'#a0623a',c2:'#ffffff',acc:'crest'},{n:'長頸鹿寶寶',a:'deer',c:'#f2c45a',c2:'#fff0c0',acc:'spots'},{n:'斑馬小馬',a:'horse',c:'#ffffff',c2:'#333344',acc:'stripes'},{n:'鬃毛小獅',a:'lion',c:'#f2b04a',c2:'#fff0c8',acc:'none'},{n:'小紅蟹',a:'crab',c:'#ff6a4a',c2:'#ffe0d0',acc:'none'},{n:'椰子小猴',a:'monkey',c:'#8a5a3a',c2:'#fff0d8',acc:'flower'},{n:'海龜寶寶',a:'turtle',c:'#4fc0a0',c2:'#e8fff4',acc:'none'},{n:'海豹寶寶',a:'seal',c:'#d8e8f2',c2:'#ffffff',acc:'none'},{n:'冰晶企鵝',a:'penguin',c:'#3a5a8a',c2:'#ffffff',acc:'scarf'},{n:'猛瑪小象',a:'pig',c:'#a07a5a',c2:'#f0e0d0',acc:'tusks'},{n:'極光小狐',a:'fox',c:'#e8f4ff',c2:'#ffffff',acc:'glow'},{n:'雪白貓頭鷹',a:'owl',c:'#ffffff',c2:'#e8f0ff',acc:'none'},{n:'極光小鯨',a:'fish',c:'#6a8aff',c2:'#e0f0ff',acc:'glow'},{n:'雷雲小羊',a:'sheep',c:'#b8c4d8',c2:'#ffffff',acc:'bolt'},{n:'風暴小鷹',a:'bird',c:'#5a6a9a',c2:'#e0e8ff',acc:'bolt'},{n:'閃電小狼',a:'dog',c:'#4a5a8a',c2:'#d8e0ff',acc:'bolt'},{n:'月亮小兔',a:'bunny',c:'#f2f2f8',c2:'#ffffff',acc:'star'},{n:'隕石烏龜',a:'turtle',c:'#8a8a9a',c2:'#d8d8e0',acc:'none'},{n:'太空小狗',a:'dog',c:'#ffffff',c2:'#d8e8ff',acc:'helmet'},{n:'火星章魚寶寶',a:'octopus',c:'#e0603a',c2:'#ffd0b0',acc:'none'},{n:'紅沙小貓',a:'cat',c:'#d8643a',c2:'#ffe0c8',acc:'none'},{n:'火星機器人',a:'robot',c:'#c9643c',c2:'#ffe0c8',acc:'none'},{n:'星環小貓',a:'cat',c:'#b9a2e0',c2:'#ffffff',acc:'ring'},{n:'星環小象',a:'pig',c:'#9a8ad8',c2:'#f0e8ff',acc:'ring'},{n:'衛星小鳥',a:'bird',c:'#8fd8ff',c2:'#ffffff',acc:'ring'},{n:'星雲水母',a:'octopus',c:'#a07aff',c2:'#f0e8ff',acc:'glow'},{n:'黑洞小貓',a:'cat',c:'#2a2050',c2:'#8a7ad8',acc:'glow'},{n:'彗星小龍',a:'dragon',c:'#4a8aff',c2:'#e0f0ff',acc:'star'},{n:'三角龍寶寶',a:'dino',c:'#7fc45a',c2:'#e8ffd0',acc:'horns'},{n:'小翼龍',a:'bird',c:'#c98a5a',c2:'#ffe8d0',acc:'crest'},{n:'圓圓恐龍',a:'dino',c:'#f2a04a',c2:'#fff0d8',acc:'spots'},{n:'石獅寶寶',a:'lion',c:'#d8c39a',c2:'#fff4e0',acc:'none'},{n:'神殿小蛇',a:'snake',c:'#4fc0a0',c2:'#e8fff4',acc:'crown'},{n:'黃金甲蟲',a:'bee',c:'#ffc84a',c2:'#fff0c0',acc:'none'},{n:'法老小貓',a:'cat',c:'#e9c77a',c2:'#fff4d8',acc:'crown'},{n:'駱駝寶寶',a:'horse',c:'#d8b07a',c2:'#fff0d8',acc:'none'},{n:'繃帶小兔',a:'bunny',c:'#f2ecd8',c2:'#ffffff',acc:'stripes'},{n:'水手鸚鵡',a:'bird',c:'#ff5a4a',c2:'#ffe24a',acc:'hat'},{n:'章魚船員',a:'octopus',c:'#ff8a6a',c2:'#ffe0d0',acc:'hat'},{n:'寶箱小怪',a:'slime',c:'#c98a3a',c2:'#ffd84a',acc:'crown'},{n:'小幽靈',a:'ghost',c:'#f2f0ff',c2:'#ffffff',acc:'none'},{n:'蝙蝠小貓',a:'cat',c:'#5a4a7a',c2:'#c8b8e8',acc:'wings'},{n:'燭火精靈',a:'slime',c:'#ffb84a',c2:'#fff0c0',acc:'flame'},{n:'南瓜小狗',a:'dog',c:'#ff9a3a',c2:'#ffe0c0',acc:'pumpkin'},{n:'稻草小鴉',a:'bird',c:'#3a3a4a',c2:'#ffd84a',acc:'hat'},{n:'糖果蜘蛛',a:'octopus',c:'#8a5ad8',c2:'#f0e0ff',acc:'dots'},{n:'小馴鹿',a:'deer',c:'#b07a4a',c2:'#fff0d8',acc:'scarf'},{n:'雪人寶寶',a:'slime',c:'#ffffff',c2:'#e8f4ff',acc:'scarf'},{n:'薑餅小熊',a:'bear',c:'#c98a4a',c2:'#ffffff',acc:'scarf'},{n:'發條小兔',a:'bunny',c:'#ff8ab0',c2:'#ffffff',acc:'key'},{n:'積木機器狗',a:'robot',c:'#4aa8ff',c2:'#ffd84a',acc:'none'},{n:'絨毛小熊',a:'bear',c:'#e8b88a',c2:'#fff0e0',acc:'none'},{n:'音符小鳥',a:'bird',c:'#8a6aff',c2:'#ffffff',acc:'note'},{n:'鼓鼓青蛙',a:'frog',c:'#ff8a5a',c2:'#ffe0c8',acc:'note'},{n:'小號小象',a:'pig',c:'#6ac8ff',c2:'#e0f4ff',acc:'note'},{n:'馬卡龍兔',a:'bunny',c:'#ffb8d8',c2:'#ffffff',acc:'none'},{n:'布丁小狗',a:'dog',c:'#ffd88a',c2:'#c98a3a',acc:'none'},{n:'冰淇淋貓',a:'cat',c:'#c8f0ff',c2:'#ffffff',acc:'cone'},{n:'果凍小熊',a:'bear',c:'#ff7ab0',c2:'#ffd0e8',acc:'glow'},{n:'果凍小魚',a:'fish',c:'#7ae0d8',c2:'#e0fffa',acc:'glow'},{n:'汽水史萊姆',a:'slime',c:'#6ad0ff',c2:'#e0f8ff',acc:'bubbles'},{n:'星座小羊',a:'sheep',c:'#e8e0ff',c2:'#ffffff',acc:'star'},{n:'星座小貓',a:'cat',c:'#c8b8ff',c2:'#ffffff',acc:'star'},{n:'雙子小兔',a:'bunny',c:'#ffe08a',c2:'#ffffff',acc:'star'},{n:'小金龍',a:'dragon',c:'#ffc84a',c2:'#fff0c0',acc:'horns'},{n:'雲朵小龍',a:'dragon',c:'#8fd8ff',c2:'#ffffff',acc:'cloud'},{n:'火焰龍寶寶',a:'dragon',c:'#ff6a4a',c2:'#ffe0c8',acc:'flame'},{n:'天使小貓',a:'cat',c:'#ffffff',c2:'#fff4d8',acc:'halo'},{n:'天馬寶寶',a:'horse',c:'#fff8f0',c2:'#ffe8f8',acc:'wings'},{n:'鳳凰寶寶',a:'bird',c:'#ff8a4a',c2:'#ffe24a',acc:'halo'}];SE.PETS_EXT.forEach(p=>{p.gen=1;SE.PETS.push(p)});
/* R7：聖誕限定寵物 126–129（產生器 pets_gen 依 a/acc 自動建模；xr=稀有度） */
SE.XPETS=[{n:'鈴鐺小熊',a:'bear',c:'#c8513f',c2:'#fff4e6',acc:'scarf',xr:0,xmas:1},{n:'雪花精靈',a:'slime',c:'#dff3ff',c2:'#ffffff',acc:'star',xr:1,xmas:1},{n:'禮物盒小貓',a:'cat',c:'#ff6a6a',c2:'#fff0d8',acc:'hat',xr:1,xmas:1},{n:'星光聖誕龍',a:'dragon',c:'#3fae5a',c2:'#fff2b0',acc:'halo',xr:2,xmas:1}];
SE.XPID0=SE.PETS.length;SE.XPETS.forEach(p=>{p.gen=1;SE.PETS.push(p)});
/* R30：機關挑戰關的寵物（id 130–165，每區普通／稀有／傳說） */
[['保齡球小豬','pig','#6a8af0','#ffe4ea','dots'],['彈珠青蛙','frog','#5fd0a0','#f0fff4','bubbles'],['滾滾刺甲龍','dragon','#4a7ae0','#fff0c8','spikes'],
 ['風車小雞','bird','#ffd86a','#fff8dc','crest'],['牧場小狗','dog','#fff4e4','#c88a5a','scarf'],['風車天馬','horse','#eaf8ff','#8fd0ff','wings'],
 ['磚塊小鼠','mouse','#e08a5a','#ffe8d0','hat'],['城牆機器人','robot','#b8a890','#fff0d8','key'],['城堡守護獅','lion','#f0b04a','#fff2d0','crown'],
 ['溫泉小猴','monkey','#e8a87a','#ffe8d8','cloud'],['毛巾水豚','bear','#b88a5a','#f4dcb8','hat'],['噴泉神鯨','fish','#4fc8e0','#e8fcff','crown'],
 ['鬧鐘小貓','cat','#ff8a7a','#fff2e4','key'],['咕咕鐘貓頭鷹','owl','#a8703a','#ffe8c0','ring'],['時光鹿','deer','#e8c06a','#fff8e0','halo'],
 ['爆米花小羊','sheep','#fff4c0','#ffe0b0','hat'],['彩球海豹','seal','#a8c8ff','#ffffff','star'],['馬戲團小象','pig','#c0a8f0','#ffe0f0','crown'],
 ['賽車小兔','bunny','#ff6a5a','#fff0e8','helmet'],['極速小狗','dog','#4a9aff','#eef6ff','bolt'],['冠軍獵豹','cat','#ffc23a','#fff4d0','flame'],
 ['雨衣小鴨','bird','#ffe04a','#fffbe0','cloud'],['颱風章魚寶寶','octopus','#7a9ad8','#e8f0ff','ring'],['風神龍','dragon','#6ad0c8','#eafffa','wings'],
 ['泡泡河豚','fish','#ffd07a','#fff8e8','spikes'],['珍珠小蟹','crab','#ff8ab0','#fff0f6','ring'],['深海燈籠龍','dragon','#3a5ac8','#c8f0ff','glow'],
 ['草莓史萊姆','slime','#ff7a9a','#ffe8ee','dots'],['黃金史萊姆','slime','#ffc83a','#fff6c8','crown'],['史萊姆熊王','bear','#6ad86a','#e8ffe0','horns'],
 ['雷射小機兵','robot','#5a8af0','#e0f4ff','star'],['衛星小狐狸','fox','#ff9a4a','#fff4e4','helmet'],['機甲暴龍','dino','#7a6af0','#e8e4ff','bolt'],
 ['金牌小熊','bear','#ffcf4a','#fff6d8','star'],['獎盃獨角獸','horse','#fff6e0','#ffd86a','horns'],['冠軍聖龍','dragon','#ffb82a','#fffbe8','halo']].forEach(([n,a,c,c2,acc])=>SE.PETS.push({n,a,c,c2,acc,gen:1}));
/* R34：第 55–78 關的寵物（id 166–237） */
[['荷葉小鴨','bird','#ffe06a','#fffbe0','leaf'],['蓮花水獺','seal','#a8805a','#ffe8c8','leaf'],['翡翠荷葉龍','dragon','#3fc08a','#e0ffe8','leaf'],
 ['彈跳小袋鼠','bunny','#e0a068','#fff0d8','scarf'],['乾草小馬','horse','#d8a848','#fff4d0','scarf'],['彈簧羊大王','sheep','#ffc8dc','#ff9ac0','crown'],
 ['泳圈小豬','pig','#ffa0b8','#fff0f4','ring'],['衝浪小狗','dog','#5ab8e8','#f0fbff','star'],['水花虎鯨','fish','#3a4a78','#ffffff','bubbles'],
 ['水手小貓','cat','#f4f8ff','#5a8ad8','hat'],['燈塔貓頭鷹','owl','#e86a5a','#fff4e8','glow'],['藍寶石鯨王','fish','#4a7af0','#e0ecff','crown'],
 ['沙灘小蟹','crab','#ff8a5a','#fff0e0','dots'],['貝殼海龜','turtle','#4ac0a8','#fff0d0','star'],['彩虹海豚馬','horse','#8ad8ff','#ffe0f8','wings'],
 ['墨水小章魚','octopus','#6a5ab8','#ece4ff','hat'],['西瓜砲手熊','bear','#5ac86a','#ffe0e4','helmet'],['深海烏賊龍','dragon','#5a4ac0','#ffc8f0','glow'],
 ['鑰匙小鼠','mouse','#c8b8a0','#fff4e4','key'],['寶箱浣熊','bear','#8a8f9e','#f0f2f8','key'],['黃金鎖龍','dragon','#e8b02a','#fff8d0','key'],
 ['雪球小兔','bunny','#cfe2ff','#ffd0dc','scarf'],['滑雪小企鵝','penguin','#4a6ac8','#ffffff','hat'],['冰晶白熊王','bear','#a8dcff','#ffffff','crown'],
 ['積木小狗','dog','#ff6a5a','#ffe8a0','dots'],['吊車長頸鹿','deer','#ffc84a','#fff4d8','helmet'],['積木暴龍','dino','#4a9af0','#ffe07a','cone'],
 ['發條小鴨','bird','#ffd04a','#fff4c8','key'],['布偶小獅子','lion','#f0a868','#fff0d8','scarf'],['玩具城堡龍','dragon','#ff8ac0','#fff0fa','star'],
 ['煤炭小鼠','mouse','#6a6470','#ffe0b8','helmet'],['金塊小豬','pig','#ffd04a','#fff6cc','glow'],['寶石地龍','dino','#b06ae0','#e0fff8','crown'],
 ['挖洞小狗','dog','#a87850','#ffe8cc','leaf'],['蚯蚓小蛇','snake','#ff9a9a','#fff0ec','ring'],['大地鼴鼠神','bear','#7a5a48','#ffd8a8','halo'],
 ['蛋殼小雞','bird','#fff08a','#ffffff','hat'],['圍兜兔寶寶','bunny','#ffc8d8','#ffffff','note'],['太陽鳳凰雞','bird','#ff8a3a','#fff0a8','flame'],
 ['鈴鐺小牛','pig','#c88a5a','#fff4ec','horns'],['牛仔小馬','horse','#b87848','#ffe8c8','hat'],['黃金公牛王','lion','#e0a030','#fff0c0','horns'],
 ['草叢小刺蝟','mouse','#8ab860','#fff4d8','leaf'],['隱身變色蛙','frog','#5ad0a8','#ffe0f0','dots'],['森林躲躲龍','dragon','#58a848','#f0ffd0','sprout'],
 ['蜜蜂小隊長','bee','#ffd03a','#fff4c0','crest'],['蜂蜜罐小熊','bear','#d89040','#ffe8b0','flower'],['蜂后水晶獅','lion','#ffc04a','#fff8e0','wings'],
 ['樂隊小企鵝','penguin','#5a78b8','#ffffff','note'],['花車小海豹','seal','#a8c8f0','#ffffff','crown'],['極光企鵝皇帝','penguin','#6a5ad0','#f0fff8','crown'],
 ['小鼓犀牛','pig','#8a94b8','#f0f0f8','horns'],['拳擊袋鼠','bunny','#c87a50','#ffe8d0','bolt'],['鋼甲犀牛龍','dino','#7a88a0','#ffd06a','horns'],
 ['車票小鳥','bird','#7ac0ff','#ffffff','star'],['傳送門小貓','cat','#9a6af0','#e8fff8','ring'],['時空列車龍','dragon','#5a4ad0','#a8fff0','bolt'],
 ['懷錶小兔','bunny','#f0d8b0','#ffffff','ring'],['沙漏小狐狸','fox','#e8a050','#fff4e0','ring'],['時光守護鹿','deer','#a890e0','#fff8e8','halo'],
 ['變大小鼠','mouse','#ffb0a0','#fff4f0','star'],['大力小猩猩','monkey','#8a6a5a','#ffe0c8','bolt'],['巨人岩石獅','lion','#c0a888','#fff0dc','crown'],
 ['鏡子小幽靈','ghost','#b8ccff','#ffffff','star'],['魔術師白兔','bunny','#e4d4ff','#ffffff','star'],['稜鏡獨角馬','horse','#c8dcff','#ffb0f0','glow'],
 ['仙女棒小狐','fox','#ff9a6a','#fff4d8','star'],['煙火小鼠砲','mouse','#5a6ae0','#ffe0a0','cone'],['星空煙火鳳','bird','#ff5a9a','#ffe88a','flame'],
 ['蛋殼小惡魔','ghost','#c08ae0','#fff0ff','horns'],['皇冠小史萊姆','slime','#ff8ad8','#fff0fa','crown'],['彩虹蛋龍王','dragon','#ff7ab8','#fff8d0','wings']].forEach(([n,a,c,c2,acc])=>SE.PETS.push({n,a,c,c2,acc,gen:1}));
/* R35：第 79–96 關、新年、無盡塔的寵物（id 238–327） */
[['熱氣球小羊','sheep','#ff9a7a','#fff4e0','flower'],['起飛小鴨','bird','#ffe04a','#fffbe0','helmet'],['雲朵飛象龍','dragon','#8ac8ff','#ffffff','cloud'],
 ['風車小鼠','mouse','#8ae0c8','#f0fffa','flower'],['電風扇企鵝','penguin','#4ab0c8','#ffffff','ring'],['颶風獨角馬','horse','#a8f0e0','#ffffff','wings'],
 ['風箏小狐','fox','#ff8a4a','#fff4e0','star'],['草原小羚羊','deer','#d8a050','#fff6e0','leaf'],['彩虹風箏鳳','bird','#ff6ab0','#ffe88a','flame'],
 ['飛人小猴','monkey','#c87848','#ffe4c8','tophat'],['鞦韆小熊','bear','#ff9ac0','#fff0f6','scarf'],['馬戲星獅王','lion','#ffb02a','#fff4d0','tophat'],
 ['彩帶小兔','bunny','#f0a0f0','#fff4ff','scarf'],['小丑小豬','pig','#ffb0c0','#ffffff','cone'],['彩帶天馬','horse','#ffd0f0','#8adcff','wings'],
 ['閃電小貓頭鷹','owl','#7a8ae8','#f0f4ff','bolt'],['烏雲小羊','sheep','#8a94b8','#e8ecff','cloud'],['暴風龍王','dragon','#4a6ae0','#e0f0ff','bolt'],
 ['琴鍵小斑馬','horse','#ffffff','#3a3a4a','stripes'],['音符小鳥','bird','#a88af0','#fff8ff','note'],['鋼琴貓王','cat','#3a3450','#ffffff','phones'],
 ['小不點螞蟻','bee','#e8704a','#ffe8d0','sprout'],['頂針小鼠','mouse','#c8c0d8','#ffffff','hat'],['拇指小龍','dragon','#7ad86a','#f8ffd8','leaf'],
 ['咚咚小熊','bear','#d8743a','#ffe8c8','phones'],['鼓棒松鼠','fox','#e89a4a','#fff4d8','note'],['大鼓暴龍','dino','#e84a5a','#ffe08a','crest'],
 ['霓虹小貓','cat','#ff5ad0','#e8fff8','glow'],['亮片小狗','dog','#6ae0ff','#ffffff','phones'],['迪斯可羊駝王','sheep','#c88aff','#fff0ff','star'],
 ['電吉他小刺蝟','mouse','#e83a5a','#ffe8ec','crest'],['搖滾小雞','bird','#ffd83a','#fffbe0','phones'],['重金屬龍','dragon','#4a4460','#ff8a5a','spikes'],
 ['合唱小青蛙','frog','#6ad86a','#f8ffe0','note'],['麥克風企鵝','penguin','#8a4ab0','#ffffff','phones'],['歌劇天鵝王','bird','#ffffff','#ffd0e8','crown'],
 ['鏟子小狗','dog','#e8b070','#fff6e4','pirate'],['貝殼小蟹','crab','#ff7a6a','#fff0e0','shellx'],['藏寶海龜王','turtle','#4ac0a0','#ffe08a','crown'],
 ['獨眼小怪','slime','#9ae05a','#f8ffe0','horns'],['洞穴小蝠','owl','#8a7ab0','#f4f0ff','glow'],['毛怪大王','bear','#7a6ae8','#f0e8ff','horns'],
 ['石頭小猴','monkey','#a8a890','#f4f4e0','leaf'],['古城小蛇','snake','#6ab85a','#fff8c8','ring'],['翡翠石獅','lion','#4ac088','#e8fff0','halo'],
 ['岩漿小鼠','mouse','#ff6a3a','#ffe8a0','flame'],['寶箱小怪','robot','#c87a3a','#ffe08a','star'],['熔岩寶龍','dragon','#e8402a','#ffd84a','flame'],
 ['金幣小豬','pig','#ffd23f','#fffbe0','pirate'],['黃金小鱷','dino','#f0b82a','#fff8d0','spikes'],['瀑布金龍','dragon','#ffc02a','#8ae8ff','crown'],
 ['海盜鸚鵡','bird','#ff5a4a','#ffe04a','pirate'],['砲彈小章魚','octopus','#5a5a78','#f0f0ff','pirate'],['寶藏鯊魚王','fish','#4a7ab8','#ffffff','pirate'],
 ['福氣小鼠','mouse','#d8ccc0','#fff8f0','nyhat'],['元寶小牛','pig','#b8743a','#fff0e0','horns'],['招財小老虎','cat','#ff9a2a','#fff6e8','nyhat'],
 ['月餅小兔','bunny','#ffffff','#ffd0d8','nyhat'],['銅錢小蛇','snake','#6ac86a','#fff4b0','lan'],['祥雲小青龍','dragon','#2ab890','#fff0b0','lan'],
 ['奔騰小紅馬','horse','#e84a3a','#ffe8c0','nyhat'],['桃子小猴','monkey','#c8824a','#ffe4d0','lan'],['羊年吉祥金羊','sheep','#ffd84a','#fffbe0','lan'],
 ['報喜小公雞','bird','#ff6a3a','#fff4c0','crest'],['旺旺小狗','dog','#f0c078','#fffaf0','nyhat'],['發財小金豬','pig','#ffc8a0','#fff4ec','nyhat'],
 ['紅包小精靈','ghost','#ff4a4a','#ffe08a','nyhat'],['燈籠貓頭鷹','owl','#e8383a','#ffe08a','lan'],['煙火鳳凰','bird','#ff4ab0','#ffe04a','flame'],
 ['年獸寶寶','bear','#e84a7a','#ffe8a0','horns'],['舞獅小貓','lion','#ff5a3a','#fff4d8','lionh'],['金元寶神龍','dragon','#ffb81a','#e8382e','nyhat'],
 ['雲端小雞','bird','#f0f8ff','#ffe08a','halo'],['雲梯小松鼠','fox','#d8c8f0','#ffffff','cloud'],['雲中天馬','horse','#ffffff','#b8e0ff','halo'],
 ['彩虹小龜','turtle','#8ae08a','#ffe0f4','star'],['彩虹小蜂','bee','#ffb0e0','#fffbe0','halo'],['七彩鹿王','deer','#ffc0d8','#e0fff0','crystal'],
 ['水晶小貓','cat','#a8b8ff','#f4f6ff','crystal'],['稜鏡小蛇','snake','#c0a0ff','#f0ffff','glow'],['水晶機甲龍','robot','#8a9aff','#e8f8ff','crystal'],
 ['火苗小狐','fox','#ff7a3a','#fff0c0','flame'],['炭火小熊','bear','#8a4a3a','#ffd08a','flame'],['烈焰獅王','lion','#ff5a2a','#ffe88a','crown'],
 ['星星小虎','cat','#5a5ae0','#f0f0ff','star'],['月光小兔','bunny','#c8d0ff','#ffffff','halo'],['銀河神鳥','bird','#7a4ae8','#ffe0ff','glow'],
 ['塔頂小騎士','mouse','#a0a8c0','#ffe08a','helmet'],['塔頂小法師','owl','#8a5ae8','#fff0c0','tophat'],['星塔守護龍王','dragon','#6a5aff','#ffe88a','crown']].forEach(([n,a,c,c2,acc])=>SE.PETS.push({n,a,c,c2,acc,gen:1}));
if(SE.PETS.length!==328)console.error('PETS',SE.PETS.length);
SE.EGGIMG=['egg_forest','egg_lake','egg_desert','egg_snow','egg_volcano','egg_space'].concat(Array(36).fill(null));

/* ---------- 小工具 ---------- */
SE.fmt=n=>{n=Math.floor(n);if(n<10000)return n.toLocaleString('zh-TW');const U=[[1e48,'極'],[1e44,'載'],[1e40,'正'],[1e36,'澗'],[1e32,'溝'],[1e28,'穰'],[1e24,'秭'],[1e20,'垓'],[1e16,'京'],[1e12,'兆'],[1e8,'億'],[1e4,'萬']];for(const[v,u]of U)if(n>=v){const q=n/v;if(q>=1e4&&u==='極')return Math.round(q).toLocaleString('zh-TW')+u;return q.toFixed(q<10?1:0).replace(/\.0$/,'')+u}};
SE.rnd=(a,b)=>a+Math.random()*(b-a);
SE.pickW=w=>{let t=w.reduce((a,b)=>a+b,0)*Math.random();for(let i=0;i<w.length;i++){if((t-=w[i])<=0)return i}return 0};
SE.pidOf=(b,r)=>b*3+r+(b>=42?4:0); // 126–129 是聖誕限定，42 區以後往後排 4 號
SE.petId=p=>p.pid!=null?p.pid:SE.pidOf(p.b,p.r);

/* ---------- 存檔（與 2D 版同一個 key 與雲端路徑，進度延續） ---------- */
/* R14 兩個玩家共用一個登入、各自一份存檔。kid 沿用原本的 key 與雲端路徑（舊進度就是小玩家的），dad 另開一份 */
SE.ROLES={kid:{n:'小玩家',sfx:'',pal:null,sc:1},dad:{n:'大玩家',sfx:'_dad',sc:1.16,pal:{HAT:'#3f86ee',HAT2:'#2a5cc0',SHIRT:'#fff6e6',BLUE:'#4fae6c',BLUE2:'#37894f',CAPE:'#ffb21f',HAIR:'#3b2a22'}}};
/* 網頁版（公開、免登入）：四頂帽子，名字自己取 */
if(window.SE_WEB){SE.WEB=1;SE.ROLES={kid:{n:'紅帽',col:'#ffb09a',sfx:'',pal:null,sc:1},dad:{n:'藍帽',col:'#9fd0ff',sfx:'_dad',sc:1,pal:{HAT:'#3f86ee',HAT2:'#2a5cc0',SHIRT:'#fff6e6',BLUE:'#ff9a3c',BLUE2:'#d9741f',CAPE:'#ffd23f',HAIR:'#3b2a22'}},grn:{n:'綠帽',col:'#a6f09a',sfx:'_grn',sc:1,pal:{HAT:'#3fb85a',HAT2:'#27863e',SHIRT:'#fff6e6',BLUE:'#8a5cf0',BLUE2:'#6a3fd0',CAPE:'#ff7a5a',HAIR:'#2e2420'}},pur:{n:'紫帽',col:'#dcb6ff',sfx:'_pur',sc:1,pal:{HAT:'#9a5cf0',HAT2:'#6f38c4',SHIRT:'#fff6e6',BLUE:'#2fb8a8',BLUE2:'#1f8a7e',CAPE:'#ff8ac0',HAIR:'#6b3a1a'}}};
 for(const k in SE.ROLES)try{const v=localStorage.getItem('se_nick_'+k);if(v)SE.ROLES[k].n=v}catch(e){}}
let role0='kid';try{const r=localStorage.getItem('stealegg_role');if(SE.ROLES[r])role0=r}catch(e){}
SE.role=role0;SE.roleOK=!!navigator.webdriver&&!window.__askRole;   // 選好玩家之前：不連雲端、不寫存檔、不賺離線金幣
let KEY='stealegg_v1'+SE.ROLES[SE.role].sfx;
SE.defSave=()=>({v:2,coins:20,sp:0,tm:0,slot:0,hat:0,slots:[],index:{},pity:0,boot:0,luck:0,cb:0,fxs:{},trail:0,tmk:{},tme:0,tmp:0,cst:{},of:{},ofe:0,bud:-1,cmb:0,bw:{},sbx:{},deco:0,xm:{n:0,got:{},hat:0,day:''},lose:Array(SE.NB).fill(0),tut:0,stats:{eggs:0,hatched:0,earned:0},voice:1,ny:{n:0,got:{}},tw:{n:0},adm:{xmas:'auto',ny:'auto',guard:1,coin:1,hatch:1},pin:'0510',pv:1,ts:Date.now()});
SE.fix=function(s){const d=SE.defSave();/* R28：家長密碼統一改一次（pv＝已改過）；之後自己再改的會保留。網頁版只換掉舊的預設值，不動別人自己設的 */
 const oldPin=s&&!s.pv?String(s.pin||''):null;s=Object.assign(d,s||{});if(oldPin!==null){if(!SE.WEB||oldPin==='1234'||!oldPin)s.pin='0510';s.pv=1}s.adm=Object.assign(SE.defSave().adm,s.adm||{});s.stats=Object.assign(SE.defSave().stats,s.stats||{});if(!Array.isArray(s.slots))s.slots=[];
 if(!(s.v>=2)){const BM=[0,2,3],RM=[0,0,1,1,2,2],cv=e=>{if(e&&e.b!=null){e.b=BM[e.b]??0;e.r=RM[e.r]??0}};
  s.slots.forEach(x=>{cv(x.e);cv(x.p)});const ni={};Object.keys(s.index||{}).forEach(k=>{const b=BM[(k/6|0)],r=RM[k%6];if(b!=null)ni[b*3+r]=1});s.index=ni;
  const v=160*(1+.12*(s.spd||0));s.sp=Math.max(0,Math.round(15*(Math.exp((v-140)/38)-1)));delete s.spd;s.lose=Array(SE.NB).fill(0);if(s.tut>=3)s.tut=3;s.v=2}
 if(!Array.isArray(s.lose))s.lose=[];while(s.lose.length<SE.NB)s.lose.push(0);['boot','luck','cb','twin','sneak','night','fxl','gold','feast','deco'].forEach(k=>{if(!(s[k]>=0))s[k]=0});if(!(Number.isInteger(s.bud)&&s.bud>=-1&&s.bud<SE.PETS.length&&(s.bud<0||s.index&&s.index[s.bud])))s.bud=-1;s.cmb=Math.max(0,Math.min(4,s.cmb|0));['bw','sbx'].forEach(k=>{if(!s[k]||typeof s[k]!=='object')s[k]={}});if(!['auto','high','save'].includes(s.adm.q))s.adm.q='auto';if(!s.fxs||typeof s.fxs!=='object')s.fxs={};if(!s.xm||typeof s.xm!=='object')s.xm={n:0,got:{},hat:0,day:''};if(!s.xm.got)s.xm.got={};if(!(s.xm.n>=0))s.xm.n=0;if(!['auto','on','off'].includes(s.adm.xmas))s.adm.xmas='auto';if(!['auto','on','off'].includes(s.adm.ny))s.adm.ny='auto';if(!s.ny||typeof s.ny!=='object')s.ny={n:0,got:{}};if(!s.ny.got||typeof s.ny.got!=='object')s.ny.got={};s.ny.n=Math.max(0,s.ny.n|0);if(!s.tw||typeof s.tw!=='object')s.tw={n:0};s.tw.n=Math.max(0,s.tw.n|0);if(!(s.trail>=0&&s.trail<=SE.FXN))s.trail=0;{const o={},q=s.tmk&&typeof s.tmk==='object'?s.tmk:{};for(let i=1;i<=SE.TMKN;i++)if(q[i]!=null&&q[i]>=0)o[i]=Math.min(SE.TMSTAR,Math.floor(+q[i])||0);s.tmk=o;if(o[s.tme]==null)s.tme=0;if(!(s.tmp>=0))s.tmp=0;{const o2={},q3=s.of&&typeof s.of==='object'?s.of:{};for(let i=1;i<=SE.OFN;i++)if(q3[i])o2[i]=1;s.of=o2;if(!o2[s.ofe])s.ofe=0}const cs={},q2=s.cst&&typeof s.cst==='object'?s.cst:{};for(let b=SE.CH0;b<SE.NB;b++)if(q2[b]>0)cs[b]=Math.min(3,q2[b]|0);s.cst=cs;if(![.75,1,1.25].includes(s.adm.chal))s.adm.chal=1}return s};
SE.prog=s=>(s.stats?.earned||0)+(s.stats?.hatched||0)*500+(s.sp||0);
SE.S=SE.defSave();
const H={};SE.on=(n,f)=>{(H[n]=H[n]||[]).push(f)};SE.emit=(n,d)=>{(H[n]||[]).forEach(f=>{try{f(d)}catch(e){console.error(n,e)}})};
/* R8 存檔核心。規則：
   1. 雲端沒有「確定讀到」之前絕不寫雲端；讀不到就一直自動重連。
   2. 比新舊用 SE.newer：先比存檔世代 ep（重新開始／載入存檔碼會 +1），再比進度（扣掉這次的離線收益），平手比時間。
   3. 平常 5 秒存一次雲端；買東西、放蛋、孵化約 1 秒內存；切到背景或關掉的瞬間立刻存。
   4. 手動存檔 SE.saveNow() 等雲端真的寫完才回報成功，並多存一份備份 stealegg_bak。 */
SE.hadLocal=false;
try{const r=localStorage.getItem(KEY);if(r){SE.S=SE.fix(JSON.parse(r));SE.hadLocal=true}}catch(e){}
const SID=Math.random().toString(36).slice(2)+Date.now().toString(36);
let dirtyL=false,dirtyC=false,ref=null,bak=null,cloudOK=false,offG=0,baseTs=SE.S.ts,writing=null,lastW=0,soonT=0,connecting=false,retryT=0,hiddenAt=0;
SE.cloudSt='只存在這台';SE.cloudReady=()=>cloudOK;SE.lastSaved=0;
SE.mark=()=>{dirtyL=dirtyC=true;SE.S.ts=Date.now()};
SE.saveLocal=()=>{if(!dirtyL||!SE.roleOK)return true;try{localStorage.setItem(KEY,JSON.stringify(SE.S));dirtyL=false;return true}catch(e){return false}};
SE.setCloud=t=>{SE.cloudSt=t;SE.emit('cloud',t)};
SE.newLine=s=>{s.ep=Math.max(s.ep||0,SE.S.ep||0)+1;offG=0;return s};
const limit=(p,ms)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),ms))]);
const packS=()=>({json:JSON.stringify(SE.S),p:SE.prog(SE.S),ts:SE.S.ts,sid:SID});
/* 雲端存檔 cs 是否比手上的新 */
SE.newer=cs=>{const a=cs.ep||0,b=SE.S.ep||0;if(a!==b)return a>b;const pa=SE.prog(cs),pb=SE.prog(SE.S)-offG;return pa!==pb?pa>pb:(cs.ts||0)>(baseTs||0)};
/* 同一時間只寫一筆；寫的途中又有變動就接著再寫 */
function saveCloud(){if(writing)return writing;if(!dirtyC||!ref||!cloudOK)return Promise.resolve(cloudOK&&!dirtyC);
 dirtyC=false;const d=packS();lastW=Date.now();
 writing=(async()=>{try{await limit(ref.set(d),12000);offG=0;baseTs=d.ts;SE.lastSaved=Date.now();SE.setCloud('已存到雲端 ✓');return true}
  catch(e){dirtyC=true;SE.setCloud('雲端暫時存不了，先存在這台');return false}finally{writing=null}})();return writing}
SE.saveSoon=()=>{if(soonT)return;soonT=setTimeout(()=>{soonT=0;SE.saveLocal();saveCloud()},Math.max(800,2500-(Date.now()-lastW)))};
SE.saveNow=async()=>{SE.mark();const local=SE.saveLocal();
 if(!cloudOK)try{await limit(connect(),8000)}catch(e){}
 let cloud=false;if(cloudOK){if(writing)await writing;dirtyC=true;cloud=await saveCloud();if(cloud&&bak)try{await limit(bak.set(packS()),6000)}catch(e){}}
 return{cloud,local}};
const flush=()=>{SE.saveLocal();if(writing)writing.then(()=>saveCloud());else saveCloud()};
setInterval(SE.saveLocal,1000);setInterval(saveCloud,5000);
addEventListener('pagehide',flush);addEventListener('freeze',flush);
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();flush()}
 else if(ref&&cloudOK&&Date.now()-hiddenAt>1500){cloudOK=false;connect()}else if(!cloudOK)connect()});
['buy','sold','hatched','tmk','outfit','fxGet','xmasProg','xmasHat','trail','saveReplaced'].forEach(k=>SE.on(k,()=>SE.saveSoon()));
SE.applyOffline=function(s){const nl=s.night||0,sec=Math.min(7200+3600*nl,Math.max(0,(Date.now()-(s.ts||Date.now()))/1000));if(sec<30)return 0;
 let g=0;s.slots.forEach(x=>{if(x.k==='pet')g+=SE.incOf(x.p,s);else x.t=Math.max(0,x.t-sec)});g=Math.round(g*sec*(.5+.05*nl));s.coins+=g;s.stats.earned+=g;if(s===SE.S)offG+=g;return g};
function retry(ms){clearTimeout(retryT);retryT=setTimeout(connect,ms)}
/* 連雲端：讀到「確定」的結果才算連上；回傳 Promise */
let connP=null;
function connect(){if(!SE.roleOK)return Promise.resolve(false);if(cloudOK)return Promise.resolve(true);if(connP)return connP;
 connP=(async()=>{try{
  if(!window.claude||!window.claude.use){SE.setCloud(SE.WEB?'進度存在這台裝置 ✓':'只存在這台（沒登入雲端）');return false}
  if(!ref){const user=await window.claude.use('user'),d=await window.claude.use('db');
   if(!user||!d){SE.setCloud('只存在這台（沒登入雲端）');retry(15000);return false}
   const id=await user.id();if(!id){SE.setCloud('只存在這台（沒登入雲端）');return false}
   const x=SE.ROLES[SE.role].sfx;SE.uid=id;SE.db=d;bak=d.doc('data/users/'+id+'/stealegg_bak'+x);ref=d.doc('data/users/'+id+'/stealegg'+x)}
  const snap=await limit(ref.get(),10000),cached=!!(snap&&snap.metadata&&snap.metadata.fromCache);
  if(snap&&snap.exists){const dt=snap.data();
   if(dt.sid!==SID){let cs=null;try{cs=SE.fix(JSON.parse(dt.json))}catch(e){}
    if(!cs||typeof cs.coins!=='number'){SE.setCloud('雲端存檔讀不出來，先存在這台');return false}
    const old=SE.S;if(!SE.newer(cs)){if(SE.union(SE.S,cs))SE.mark()}else{SE.union(cs,old);SE.S=cs;offG=0;baseTs=cs.ts;const g=SE.applyOffline(SE.S);SE.mark();SE.emit('saveReplaced',{offline:g})}}
  }
  if(cached){SE.emit('cloudLoad',{found:!!snap.exists});retry(2500);return false}
  cloudOK=true;SE.setCloud('已連上雲端 ✓');SE.emit('cloudLoad',{ok:true,found:!!(snap&&snap.exists)});SE.giftFix();dirtyC=true;await saveCloud();return true;
 }catch(e){SE.setCloud('雲端連不上，正在重連…');retry(4000);return false}finally{connP=null}})();return connP}
SE.initCloud=connect;
/* R31：兩台裝置（或兩份存檔）碰在一起時，只留進度多的那份，但收藏類（跑步機、圖鑑、特效、星星、皇冠）兩邊合併，不會再不見。家長改過數值（ep 不同）就以新的為準，不合併 */
SE.union=(a,b)=>{if(!a||!b||(a.ep||0)!==(b.ep||0))return false;let ch=false;for(const k of['tmk','index','fxs','cst','star','of','bw','sbx']){const x=a[k],y=b[k];if(!x||!y||typeof x!=='object'||typeof y!=='object')continue;for(const i in y){const v=y[i],w=x[i];if(w==null||typeof v==='number'&&typeof w==='number'&&v>w){x[i]=v;ch=true}}}return ch};
/* R31：補發小玩家的銀河、彩虹天王跑步機（只發一次，只在自己家的版本） */
SE.giftFix=()=>{const s=SE.S;if(SE.WEB||SE.role!=='kid'||s.g28)return;s.g28=1;[9,10].forEach(i=>{if(s.tmk[i]==null)s.tmk[i]=0});if(SE.tmkMul(10)>SE.tmkMul(s.tme))s.tme=10;SE.mark();SE.emit('tmk',{id:s.tme})};
/* 玩的時候每 30 秒看一下雲端：如果另一台裝置也在存同一份，就把它的收藏併進來 */
setInterval(async()=>{if(!cloudOK||!ref||writing||document.hidden||!SE.roleOK)return;const rf=ref;try{const n=await limit(rf.get(),8000);if(rf!==ref||!n||!n.exists)return;const d=n.data();if(d.sid===SID)return;if(SE.union(SE.S,SE.fix(JSON.parse(d.json)))){SE.mark();SE.emit('tmk',{id:SE.S.tme})}}catch(e){}},30000);
/* 選玩家／換人玩：先把目前這位的進度存完，再換成另一位的存檔 */
SE.pickRole=async r=>{if(!SE.ROLES[r])return false;const sw=r!==SE.role;
 if(SE.roleOK&&!sw)return true;
 if(SE.roleOK){SE.saveLocal();clearTimeout(retryT);if(connP)try{await connP}catch(e){}if(writing)await writing;if(cloudOK){dirtyC=true;await saveCloud()}SE.roleOK=false}
 clearTimeout(retryT);clearTimeout(soonT);soonT=0;ref=bak=null;cloudOK=false;offG=0;dirtyL=dirtyC=false;SE.lastSaved=0;
 if(sw){SE.role=r;KEY='stealegg_v1'+SE.ROLES[r].sfx;SE.hadLocal=false;let s=null;try{const j=localStorage.getItem(KEY);if(j){s=SE.fix(JSON.parse(j));SE.hadLocal=true}}catch(e){}SE.S=s||SE.defSave()}
 try{localStorage.setItem('stealegg_role',r)}catch(e){}
 baseTs=SE.S.ts;SE.roleOK=true;const g=SE.applyOffline(SE.S);if(SE.hadLocal)SE.mark();else SE.S.ts=0;
 SE.emit('role',{role:r});SE.emit('saveReplaced',{offline:g,reason:'role'});connect();return true};
SE.mate=()=>SE.role==='kid'?'dad':'kid';

/* ---------- 規則計算 ---------- */
SE.incOf=(p,s=SE.S)=>Math.max(1,Math.round(SE.RINC[p.r]*SE.BIOMES[p.b].mult*SE.SZM[p.s]*SE.MM[p.m]*(p.fx?SE.FXB[SE.FX[p.fx].t]:1)*s.adm.coin*(1+.25*(s.cb||0))*(1+.05*(s.feast||0))));
SE.tmGain=()=>Math.round(SE.TM[SE.S.tm].g*(1+.3*(SE.S.boot||0))*SE.tmkMul(SE.S.tme));
SE.hatchT=e=>Math.max(2,Math.round(SE.RT[e.r]*.85**SE.S.hat*SE.S.adm.hatch));
SE.capAt=l=>6+2*Math.min(l,21)+4*Math.max(0,l-21);SE.cap=()=>SE.capAt(SE.S.slot);
/* ===== R7：聖誕節特別活動 =====
   期間 2026/12/20–2027/1/1（不含 1/1）。家長後台 S.adm.xmas：'auto'（依日期）| 'on' | 'off'。
   活動中巢裡會出現「聖誕禮物蛋」（e.ev=1，孵出聖誕限定寵物 126–129；b 是撿到的區，收入跟著那區倍率）。
   聖誕襪進度 S.xm.n＝孵出的禮物蛋數；里程碑獎勵 SE.XMAS.goals，領過的記在 S.xm.got。 */
SE.XMAS={start:new Date(2026,11,20),end:new Date(2027,0,1),xday:new Date(2026,11,25),
 goals:[{n:1,k:'coins',min:10,t:'金幣大禮包'},{n:3,k:'hat',t:'主角聖誕帽'},{n:6,k:'fx',fx:21,t:'限定特效・聖誕彩燈'},{n:10,k:'egg',pid:3,t:'星光聖誕龍禮物蛋'},{n:15,k:'coins',min:60,t:'超級金幣大禮包'}],
 on(){const m=SE.S.adm&&SE.S.adm.xmas;if(m==='on')return true;if(m==='off')return false;const d=new Date();return d>=this.start&&d<this.end},
 isXday(){const d=new Date();return d.getFullYear()===2026&&d.getMonth()===11&&(d.getDate()===24||d.getDate()===25)},
 chance(){return this.isXday()?.3:.15},
 pick(){return SE.pickW([50,22,22,6])},
 make(bi,pidx,base){const P=SE.PETS[SE.XPID0+pidx];const e=Object.assign({},base||{s:0,m:0,fx:0},{b:bi,r:P.xr,pid:SE.XPID0+pidx,ev:1});return e}};

/* ===== R35：2027 新年廟會（羊年）=====  期間 2027/1/1–2/21。家長後台 S.adm.ny：auto｜on｜off。
   S.ny.n＝拿到的紅包（在廟會偷到蛋帶回家，幾顆星就幾個）；里程碑領過的記在 S.ny.got。時裝的里程碑寫在 SE.OF.need */
SE.NY={start:new Date(2027,0,1),end:new Date(2027,1,22),on(){const m=SE.S.adm&&SE.S.adm.ny;if(m==='on')return true;if(m==='off')return false;const d=new Date();return d>=this.start&&d<this.end},
 goals:[{n:3,k:'fx',fx:SE.FX.findIndex(f=>f&&f.n==='宮燈夜宴')},{n:5,k:'of',of:17},{n:8,k:'coins',min:30},{n:12,k:'of',of:18},{n:16,k:'fx',fx:SE.FX.findIndex(f=>f&&f.n==='醒獅鞭炮')},{n:22,k:'of',of:19},{n:28,k:'tm'},{n:36,k:'of',of:20},{n:45,k:'egg'},{n:60,k:'egg'},{n:80,k:'egg'},{n:100,k:'egg'}]};
SE.twFloor=b=>SE.S.tw.n*6+b-101;

SE.mv=p=>140+38*Math.log(1+p/15);                       // 速度點數 → 移動 px/秒
/* R30：機關挑戰關（第 8、9 章）改用「看得清楚機關」的速度，練得越多還是越快（最多 +20%）；基地裡照舊 */
SE._px=0;SE.cBase=700;
SE.cSpeed=bi=>SE.isSp(bi)?SE.cBase*1.05:SE.cBase*Math.max(.94,Math.min(1.2,1+.07*Math.log10(Math.max(1,SE.S.sp)/SE.BIOMES[bi].req)));
SE.pSpeed=egg=>{const z=egg?SE.SZSLOW[egg.s]:1,v=SE.mv(SE.S.sp)*z;if(SE.chap*SE.CHL<SE.CH0||SE._px<=SE.BASE_X1)return v;const bi=Math.max(SE.CH0,SE.biomeAt(SE._px)),u=Math.min(1,(SE._px-SE.BASE_X1)/200);return v+(SE.cSpeed(bi)*z-v)*u};
/* R16：速度遠超過這一區時，守衛至少跑到你的 82–92%（含抱蛋變慢），舊章重玩也有壓力；不會超過你，所以練速度永遠有用 */
SE.gSpeed=(bi,egg)=>bi>=SE.CH0?SE.cBase*((bi>=102?.82+.01*(bi%SE.CHL)+Math.min(.07,.007*SE.S.tw.n):bi>=SE.BSP?.8+.01*(bi%SE.CHL):(bi/SE.CHL|0)<8?.78+.012*(bi%SE.CHL):.8+.012*(bi%SE.CHL)+Math.min(.045,.01*((bi/SE.CHL|0)-8)))-(bi===53?.06:0))*(egg?.05+.95*SE.SZSLOW[egg.s]:1)*Math.sqrt(SE.S.adm.chal||1)*SE.S.adm.guard*Math.max(.7,1-.08*SE.S.lose[bi]):Math.max(bi===0?125:SE.mv(SE.BIOMES[bi].req)*.97,SE.S.tut>=4?SE.pSpeed(egg)*(.82+.02*(bi%SE.CHL)):0)*SE.S.adm.guard*Math.max(.7,1-.08*SE.S.lose[bi])*(SE.S.tut<2?.6:1);
/* 第 l 級升下一級的價錢；SE.bulk 算一次買 n 級（最多買到錢夠為止）要多少 */
SE.priceAt=(k,l)=>k==='tm'?(l>=SE.TMMAX?0:SE.TM[l+1].p):l>=SE.UPG[k].max?0:SE.UPG[k].price(l);
SE.bulk=(k,n)=>{let l=SE.S[k]||0,sum=0,c=0;while(c<n){const p=SE.priceAt(k,l);if(!p||c&&sum+p>SE.S.coins)break;sum+=p;l++;c++}return{n:c,sum}};
SE.price={tm:()=>SE.S.tm>=SE.TMMAX?0:SE.TM[SE.S.tm+1].p};Object.keys(SE.UPG).forEach(k=>{SE.price[k]=()=>(SE.S[k]||0)>=SE.UPG[k].max?0:SE.UPG[k].price(SE.S[k]||0)});
SE.rollEgg=function(bi,depth,rainbow){
 const L=1+.2*(SE.S.luck||0),w=[75,21,4].map((v,i)=>i>=1?v*(1+1.5*depth)*L:v);let r=SE.pickW(w);
 if(SE.S.pity>=25&&r<1)r=1;
 const s=Math.random()<.1?2:Math.random()<.28?1:0;const gk=1+.3*(SE.S.gold||0);let m=Math.random()<.02*gk?2:Math.random()<.08*gk?1:0;
 if(rainbow){m=2;r=Math.min(2,r+1)}
 let fx=0;const fc=(.05+.01*Math.min(15,SE.S.luck||0)+.015*(SE.S.fxl||0))*SE.FXC.q*(rainbow?3:1)*(1+r*.5);
 if(Math.random()<fc){fx=SE.rollFx()}
 return{b:bi,r,s,m,fx}};

/* ---------- 事件匯流排 ---------- */

SE.canWin=bi=>bi>=SE.CH0?SE.S.sp>=SE.BIOMES[bi].req||SE.cSpeed(bi)>=SE.gSpeed(bi)*1.02:SE.mv(SE.S.sp)>=SE.mv(SE.BIOMES[bi].req);
/* 事件清單（game.js 發出，ui/world 可監聽）：
   'grab' {egg}  'caught' {bi}  'deposit' {egg,slot}  'full'  'hatched' {slot}  'coins'  'buy' {k}
   'rainbow' {bi}  'tmStep' {gain}  'tut' {step}  'cloud' text  'saveReplaced' {offline}  'biome' {bi} */
})();
/* R7：聖誕禮物蛋（包住 rollEgg，放在檔尾確保包到最後版本） */
(function(){const SE=window.SE;const R=SE.rollEgg;SE.rollEgg=function(bi,depth,rainbow){const e=R.apply(this,arguments);
 if(SE.XMAS.on()&&!rainbow&&Math.random()<SE.XMAS.chance()){const x=SE.XMAS.make(bi,SE.XMAS.pick(),e);if(!x.fx&&Math.random()<.12){const ids=[];for(let i=1;i<=SE.FXROLL;i++)if(SE.FX[i].t<=1)ids.push(i);x.fx=ids[Math.random()*ids.length|0]}return x}
 return e}})();
