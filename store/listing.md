# 上架文案（Google Play 和 App Store）

规矩见 `docs/06` 第 7 节：只写游戏里真有的东西，不提任何别的游戏；数字跟着配置改（关卡数 = 关卡索引的 `total`，现在 100；道具、标签的叫法和游戏里一致，见 `i18n/strings.csv` 的 `H_SKILL_*`、`UI_TAG_SUPER`、`UI_SIGNIN`）。每种语言按当地休闲游戏的说法写，不直译。字数上限按各商店当时的规定，提交前在后台再核一次（`python3 tools/store/check_listing.py`）。

> **2026-12-02 草稿**：名字「喷喷小龙 / Dragon Puffs」和小龙题材是工作名（`game.json`、文案 `BOOT_NAME` 现在用的），用户还没定题材（小龙还是猫咪）。题材一定，名称、副标题、关键词和说明里的「小龙 / 栖位」跟着换，玩法句子不用动。收藏册、转盘、每日任务、每日挑战现在关着（`economy.json` 的 `features` = 99999），说明里不提；开了再加。

- 包名：`com.tengdagames.<待定>`（建 Play 应用时定，定了不能改）
- 名称：喷喷小龙 / 噴噴小龍 / Dragon Puffs；英文商店标题「Dragon Puffs: Block Pop」（23 字符）
- 类别：App Store「游戏 → 解谜」，副类别「休闲」；Google Play「解谜」
- 内购：有（去广告、金币包、新手礼包；首版只上去广告，`config/offers.json` 的 `live`）；广告：有（AdMob，激励视频）
- 上架图：还没出（美术方向没定）

---

## App Store（只上海外，不选中国大陆）

每种语言：Name（30）、Subtitle（30）、Keywords（100，逗号分隔不加空格，不重复名称和副标题里的词）、Promotional Text（170）、Description（4000）。Google Play 的完整说明用同一份 Description。

### English (U.S.) — 主语言 · `en`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Block Pop |
| Subtitle | Turn, tap and clear the statue |
| Keywords | puzzle,voxel,3d,color,match,sort,cube,brain,casual,relax,logic,perch |
| Promotional Text | A cupcake, a castle, a little dragon, all built from colorful blocks. Turn each statue, send the right dragons and puff it away block by block. |

**Description**

```
Every statue is built from hundreds of colorful blocks. Your dragons can pop them, but only the blocks they can see.

How to play
• Tap a dragon at the front of the nest. It flies to a perch and puffs away every visible block of its color.
• The number on a dragon shows how many puffs it has left. At 0 it flies off and frees its perch.
• Drag to turn the statue. Colors hidden inside appear as the outer layers come off.
• Think ahead: if every perch fills up with dragons that have nothing to hit, the level is over.
• In some levels, three dragons of one color merge into a big dragon and free two perches.

What's inside
• 100 hand-built statues, from a toadstool and a cupcake to a pirate ship and a pagoda.
• Hard and Super Hard levels hide whole colors deep inside the statue.
• Handy tools: Call any dragon from the nest, Shuffle the nest, or add a Perch.
• Replay any level you've cleared, and drop by every day for a Daily Gift.

Free to play with ads. Optional in-app purchases include Remove Ads and coin packs.
```

### 简体中文 · `zh_CN`

（App Store 不上中国大陆，这份给新加坡、马来西亚等地区的简体中文用户）

| 字段 | 内容 |
|---|---|
| Name | 喷喷小龙：方块雕像 |
| Subtitle | 转一转，点一点，喷光它 |
| Keywords | 益智,解谜,休闲,消除,3D,立体,积木,配色,分类,烧脑,放松,栖位 |
| Promotional Text | 纸杯蛋糕、城堡、小龙，全是彩色方块搭的。转动雕像，派对颜色的小龙，一块一块把它喷光。 |

**Description**

```
每座雕像都由几百块彩色方块搭成。小龙能把方块喷掉，可它只打得到看得见的那几块。

怎么玩
• 点龙巢最前面的小龙，它会飞上栖位，把看得见的同色方块全部喷掉。
• 小龙身上的数字是还能喷几口，喷完就飞走，把栖位让出来。
• 拖动转动雕像。外面一层喷掉，藏在里面的颜色才会露出来。
• 想好再派：栖位全被打不着方块的小龙占满，这一关就输了。
• 有的关里，三条同色小龙会合成一条大龙，一下腾出两个栖位。

游戏里有什么
• 100 座原创雕像，从蘑菇屋、纸杯蛋糕到海盗船和宝塔。
• 难关和超难关会把整种颜色藏在雕像最里面。
• 道具帮忙：点名叫出龙巢里任意一条小龙、洗牌重排龙巢、加一个栖位。
• 过了的关随时能重玩，每天上线还能领签到奖励。

游戏免费，含广告；可选的应用内购买有去除广告和金币包。
```

### 繁體中文 · `zh_TW`

| 字段 | 内容 |
|---|---|
| Name | 噴噴小龍：方塊雕像 |
| Subtitle | 轉一轉、點一點，噴光它 |
| Keywords | 益智,解謎,休閒,消除,3D,立體,積木,配色,分類,燒腦,紓壓,棲位 |
| Promotional Text | 杯子蛋糕、城堡、小龍，全是彩色方塊堆成的。轉動雕像，派出對的小龍，一塊一塊把它噴光。 |

**Description**

```
每座雕像都由幾百塊彩色方塊堆成。小龍能把方塊噴掉，但牠只打得到看得見的那幾塊。

怎麼玩
• 點龍巢最前面的小龍，牠會飛上棲位，把看得見的同色方塊全部噴掉。
• 小龍身上的數字是還能噴幾口，噴完就飛走，把棲位讓出來。
• 拖曳轉動雕像。外層噴掉之後，藏在裡面的顏色才會露出來。
• 想好再派：棲位全被打不到方塊的小龍佔滿，這一關就輸了。
• 有些關卡裡，三條同色小龍會合體成一條大龍，一口氣空出兩個棲位。

遊戲內容
• 100 座原創雕像，從蘑菇屋、杯子蛋糕到海盜船和寶塔。
• 難關和超難關會把整種顏色藏在雕像最深處。
• 道具幫忙：點名叫出龍巢裡任一條小龍、洗牌重排龍巢、多加一個棲位。
• 過了的關卡隨時能重玩，每天上線還能領簽到獎勵。

遊戲免費，含廣告；可選的應用程式內購買有移除廣告和金幣包。
```

### 日本語 · `ja`

| 字段 | 内容 |
|---|---|
| Name | ドラゴンパフ：ブロック像パズル |
| Subtitle | まわして、タップして、消しきろう |
| Keywords | パズル,脳トレ,3D,ボクセル,色合わせ,仕分け,キューブ,暇つぶし,癒し,とまり木 |
| Promotional Text | カップケーキもお城もドラゴンも、ぜんぶカラフルなブロックでできてる。像をまわして、ぴったりの色のドラゴンを送り出し、ひとつずつ消していこう。 |

**Description**

```
どの像も、何百個ものカラフルなブロックでできています。ドラゴンはブロックを消せるけれど、届くのは見えているブロックだけ。

あそびかた
• 巣のいちばん前にいるドラゴンをタップ。とまり木に飛んで、見えている同じ色のブロックをぜんぶ消します。
• ドラゴンの数字はブレスの残り回数。0になると飛びたって、とまり木が空きます。
• ドラッグで像を回そう。外側が消えると、中にかくれた色が見えてきます。
• よく考えて送り出そう。消せるブロックがないドラゴンでとまり木が埋まると失敗です。
• ステージによっては、同じ色のドラゴンが3びきそろうと大きなドラゴンに合体し、とまり木が2つ空きます。

ゲームの中身
• キノコの家やカップケーキから、お城やドラゴンまで、オリジナルの像が100体。
• ハードと超ハードのステージでは、ある色がまるごと像の奥深くにかくれています。
• 便利なアイテム：巣のどのドラゴンでも呼べる「よぶ」、巣を並べ替える「シャッフル」、「とまり木+1」。
• クリアしたステージはいつでも遊び直せます。毎日ログインでログボももらえます。

基本プレイ無料（広告あり）。広告削除やコインパックなどのアプリ内課金もあります（任意）。
```

### 한국어 · `ko`

| 字段 | 内容 |
|---|---|
| Name | 드래곤 퍼프: 블록 조각상 |
| Subtitle | 돌리고 누르고 싹 비워요 |
| Keywords | 퍼즐,두뇌,3D,복셀,색깔,맞추기,분류,큐브,힐링,캐주얼,횃대 |
| Promotional Text | 컵케이크도 성도 드래곤도 모두 알록달록한 블록으로 만들었어요. 조각상을 돌리고 알맞은 색의 드래곤을 보내 한 블록씩 없애 보세요. |

**Description**

```
조각상마다 수백 개의 알록달록한 블록으로 만들어져 있어요. 드래곤은 블록을 없앨 수 있지만, 눈에 보이는 블록만 맞힐 수 있어요.

플레이 방법
• 둥지 맨 앞의 드래곤을 누르세요. 횃대로 날아가 보이는 같은 색 블록을 모두 없애요.
• 드래곤의 숫자는 남은 뿜기 횟수예요. 0이 되면 날아가고 횃대가 비어요.
• 드래그해서 조각상을 돌려요. 바깥 블록이 사라지면 안에 숨은 색이 드러나요.
• 잘 생각해서 보내세요. 맞힐 블록이 없는 드래곤으로 횃대가 꽉 차면 실패예요.
• 어떤 레벨에서는 같은 색 드래곤 셋이 큰 드래곤으로 합쳐지고 횃대 두 개가 비어요.

게임 속에는
• 버섯 집과 컵케이크부터 성과 드래곤까지, 직접 만든 조각상 100개.
• 어려움, 매우 어려움 레벨에서는 한 가지 색이 통째로 조각상 깊숙이 숨어 있어요.
• 편리한 아이템: 둥지의 아무 드래곤이나 불러오는 '부르기', 둥지를 섞는 '섞기', '횃대 +1'.
• 깬 레벨은 언제든 다시 할 수 있고, 매일 출석하면 보상도 받아요.

무료로 즐길 수 있으며 광고가 포함되어 있어요. 광고 제거, 코인 팩 등 선택형 인앱 구매가 있어요.
```

### Deutsch · `de`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Klötzchen-Puzzle |
| Subtitle | Drehen, tippen, abräumen |
| Keywords | puzzle,denkspiel,3d,voxel,farben,sortieren,würfel,knobeln,entspannen,logik,stange |
| Promotional Text | Ein Cupcake, eine Burg, ein kleiner Drache – alles aus bunten Klötzchen. Dreh jede Statue, schick die richtigen Drachen los und puste sie Stück für Stück weg. |

**Description**

```
Jede Statue besteht aus Hunderten bunter Klötzchen. Deine Drachen können sie wegpusten – aber nur die, die sie sehen.

So wird gespielt
• Tippe auf einen Drachen vorne im Nest. Er fliegt auf eine Stange und pustet alle sichtbaren Klötzchen seiner Farbe weg.
• Die Zahl am Drachen zeigt, wie oft er noch pusten kann. Bei 0 fliegt er davon und die Stange wird frei.
• Wische, um die Statue zu drehen. Innen versteckte Farben kommen zum Vorschein, sobald die äußeren Schichten weg sind.
• Plane voraus: Sind alle Stangen mit Drachen belegt, die nichts treffen können, ist das Level verloren.
• In manchen Leveln verschmelzen drei gleichfarbige Drachen zu einem großen und machen zwei Stangen frei.

Was dich erwartet
• 100 selbst gebaute Statuen – vom Pilzhaus und Cupcake bis zur Burg und dem kleinen Drachen.
• Schwere und superschwere Level verstecken ganze Farben tief im Inneren.
• Praktische Helfer: Rufen holt jeden Drachen aus dem Nest, Mischen sortiert das Nest neu, Stange +1 gibt dir mehr Platz.
• Geschaffte Level kannst du jederzeit wiederholen, und jeden Tag wartet ein Tagesbonus.

Kostenlos spielbar mit Werbung. Optionale In-App-Käufe wie „Werbung entfernen“ und Münzpakete.
```

### Français · `fr`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs : Puzzle de blocs |
| Subtitle | Tourne, touche, tout disparaît |
| Keywords | casse-tête,3d,voxel,couleurs,trier,cube,réflexion,détente,logique,perchoir,jeu |
| Promotional Text | Un cupcake, un château, un petit dragon : tout est fait de blocs colorés. Fais tourner chaque statue, envoie les bons dragons et fais-la disparaître bloc par bloc. |

**Description**

```
Chaque statue est faite de centaines de blocs colorés. Tes dragons peuvent les souffler, mais seulement ceux qu'ils voient.

Comment jouer
• Touche un dragon à l'avant du nid. Il s'envole sur un perchoir et souffle tous les blocs visibles de sa couleur.
• Le nombre sur un dragon indique combien de souffles il lui reste. À 0, il s'envole et libère son perchoir.
• Fais glisser pour tourner la statue. Les couleurs cachées à l'intérieur apparaissent quand les couches extérieures disparaissent.
• Réfléchis avant d'envoyer : si tous les perchoirs sont occupés par des dragons qui n'ont rien à toucher, c'est perdu.
• Dans certains niveaux, trois dragons de la même couleur fusionnent en un grand dragon et libèrent deux perchoirs.

Au programme
• 100 statues originales, de la maison champignon au cupcake, jusqu'au château et au petit dragon.
• Les niveaux difficiles et très difficiles cachent des couleurs entières au cœur de la statue.
• Des bonus pratiques : Appeler n'importe quel dragon du nid, Mélanger le nid ou ajouter un Perchoir.
• Rejoue les niveaux réussis quand tu veux, et reviens chaque jour pour ton cadeau du jour.

Gratuit avec publicités. Achats intégrés facultatifs, comme la suppression des pubs et des packs de pièces.
```

### Español · `es`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Puzle de bloques |
| Subtitle | Gira, toca y vacía la estatua |
| Keywords | rompecabezas,3d,vóxel,colores,ordenar,cubo,mente,relax,lógica,percha,juego |
| Promotional Text | Un cupcake, un castillo, un dragoncito: todo hecho de bloques de colores. Gira cada estatua, envía los dragones correctos y deshazla bloque a bloque. |

**Description**

```
Cada estatua está hecha de cientos de bloques de colores. Tus dragones pueden soplarlos, pero solo los que ven.

Cómo se juega
• Toca un dragón de la parte delantera del nido. Vuela a una percha y sopla todos los bloques visibles de su color.
• El número de cada dragón indica cuántos soplidos le quedan. Al llegar a 0, se va volando y libera su percha.
• Desliza para girar la estatua. Los colores escondidos aparecen al quitar las capas de fuera.
• Piensa antes de enviar: si todas las perchas se llenan de dragones sin nada que soplar, pierdes el nivel.
• En algunos niveles, tres dragones del mismo color se fusionan en uno grande y liberan dos perchas.

Qué encontrarás
• 100 estatuas originales, desde una casita seta y un cupcake hasta un castillo y un dragoncito.
• Los niveles difíciles y muy difíciles esconden colores enteros en lo más hondo de la estatua.
• Ayudas útiles: Llamar a cualquier dragón del nido, Mezclar el nido o sumar una Percha.
• Repite cuando quieras los niveles superados y entra cada día por tu regalo diario.

Gratis con anuncios. Compras opcionales dentro de la app, como quitar anuncios y packs de monedas.
```

### Português (Brasil) · `pt`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Quebra-blocos |
| Subtitle | Gire, toque e limpe a estátua |
| Keywords | quebra-cabeça,puzzle,3d,voxel,cores,separar,cubo,raciocínio,relaxar,lógica,poleiro |
| Promotional Text | Um cupcake, um castelo, um dragãozinho: tudo feito de blocos coloridos. Gire cada estátua, mande os dragões certos e desmonte tudo bloco por bloco. |

**Description**

```
Cada estátua é feita de centenas de blocos coloridos. Seus dragões conseguem soprá-los, mas só os que eles enxergam.

Como jogar
• Toque num dragão da frente do ninho. Ele voa até um poleiro e sopra todos os blocos visíveis da cor dele.
• O número no dragão mostra quantos sopros ainda restam. No 0, ele vai embora e libera o poleiro.
• Arraste para girar a estátua. As cores escondidas aparecem quando as camadas de fora somem.
• Pense antes de mandar: se todos os poleiros ficarem com dragões sem nada para acertar, você perde a fase.
• Em algumas fases, três dragões da mesma cor viram um dragão grande e liberam dois poleiros.

O que tem no jogo
• 100 estátuas originais, da casinha de cogumelo e do cupcake até o castelo e o dragãozinho.
• As fases difíceis e muito difíceis escondem cores inteiras bem no fundo da estátua.
• Ajudinhas: Chamar qualquer dragão do ninho, Embaralhar o ninho ou ganhar mais um Poleiro.
• Jogue de novo as fases que já passou e volte todo dia para pegar o presente diário.

Grátis com anúncios. Compras opcionais no app, como remover anúncios e pacotes de moedas.
```

### Italiano · `it`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Puzzle a blocchi |
| Subtitle | Gira, tocca e svuota la statua |
| Keywords | rompicapo,3d,voxel,colori,ordinare,cubo,logica,relax,mente,trespolo,gioco |
| Promotional Text | Un cupcake, un castello, un draghetto: tutto fatto di blocchi colorati. Gira ogni statua, manda i draghi giusti e falla sparire blocco dopo blocco. |

**Description**

```
Ogni statua è fatta di centinaia di blocchi colorati. I tuoi draghi possono soffiarli via, ma solo quelli che vedono.

Come si gioca
• Tocca un drago davanti al nido. Vola su un trespolo e soffia via tutti i blocchi visibili del suo colore.
• Il numero sul drago indica quanti soffi gli restano. A 0 vola via e libera il trespolo.
• Trascina per girare la statua. I colori nascosti dentro compaiono man mano che sparisce lo strato esterno.
• Pensa prima di mandarli: se tutti i trespoli si riempiono di draghi senza niente da colpire, il livello è perso.
• In alcuni livelli, tre draghi dello stesso colore si uniscono in un drago grande e liberano due trespoli.

Cosa troverai
• 100 statue originali, dalla casetta fungo al cupcake fino al castello e al draghetto.
• I livelli difficili e molto difficili nascondono interi colori nel cuore della statua.
• Aiuti utili: Chiama qualsiasi drago dal nido, Mescola il nido o aggiungi un Trespolo.
• Rigioca quando vuoi i livelli superati e passa ogni giorno per il regalo del giorno.

Gratis con pubblicità. Acquisti in-app facoltativi, come la rimozione della pubblicità e pacchetti di monete.
```

### Русский · `ru`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Блочные статуи |
| Subtitle | Крути, жми и разбирай |
| Keywords | головоломка,пазл,3d,воксели,цвета,сортировка,кубики,логика,релакс,мозг,жёрдочка |
| Promotional Text | Капкейк, замок, маленький дракон — всё из разноцветных кубиков. Крути статую, отправляй нужных драконов и сдувай её кубик за кубиком. |

**Description**

```
Каждая статуя собрана из сотен разноцветных кубиков. Драконы умеют их сдувать, но только те, что видят.

Как играть
• Нажми на дракона в начале гнезда. Он сядет на жёрдочку и сдует все видимые кубики своего цвета.
• Число на драконе — сколько у него осталось выдохов. На нуле он улетает и освобождает жёрдочку.
• Проведи пальцем, чтобы повернуть статую. Спрятанные внутри цвета появляются, когда снят внешний слой.
• Думай наперёд: если все жёрдочки займут драконы, которым нечего сдувать, уровень проигран.
• На некоторых уровнях три дракона одного цвета сливаются в большого и освобождают две жёрдочки.

Что внутри
• 100 оригинальных статуй — от грибного домика и капкейка до замка и маленького дракона.
• На сложных и очень сложных уровнях целые цвета спрятаны глубоко внутри статуи.
• Полезные бонусы: «Позвать» любого дракона из гнезда, «Перемешать» гнездо или «Жёрдочка +1».
• Пройденные уровни можно переиграть, а каждый день ждёт подарок дня.

Игра бесплатная, есть реклама. Необязательные покупки в приложении: отключение рекламы и наборы монет.
```

### Türkçe · `tr`

| 字段 | 内容 |
|---|---|
| Name | Dragon Puffs: Blok Bulmaca |
| Subtitle | Çevir, dokun, heykeli temizle |
| Keywords | zeka,3d,voksel,renk,eşleştir,ayır,küp,rahatla,mantık,tünek,oyun |
| Promotional Text | Bir kek, bir şato, minik bir ejderha; hepsi renkli bloklardan. Her heykeli çevir, doğru ejderhaları gönder ve blok blok yok et. |

**Description**

```
Her heykel yüzlerce renkli bloktan yapılmış. Ejderhaların blokları üfleyip yok edebilir, ama yalnızca görebildiklerini.

Nasıl oynanır
• Yuvanın önündeki bir ejderhaya dokun. Bir tüneğe uçar ve kendi rengindeki görünen tüm blokları üfler.
• Ejderhanın üstündeki sayı kalan üfleme hakkını gösterir. 0 olunca uçup gider ve tüneği boşaltır.
• Heykeli çevirmek için sürükle. Dış katmanlar gidince içeride saklı renkler ortaya çıkar.
• Önceden düşün: Tüneklerin hepsi vuracak bloğu olmayan ejderhalarla dolarsa seviye biter.
• Bazı seviyelerde aynı renkten üç ejderha birleşip büyük bir ejderhaya dönüşür ve iki tüneği boşaltır.

Neler var
• Mantar evden keke, şatodan minik ejderhaya 100 özgün heykel.
• Zor ve çok zor seviyeler, bütün bir rengi heykelin en derinine saklar.
• Yardımcılar: Yuvadan istediğin ejderhayı Çağır, yuvayı Karıştır ya da bir Tünek daha ekle.
• Geçtiğin seviyeleri istediğin zaman yeniden oyna, her gün günlük hediyeni al.

Ücretsiz, reklam içerir. Reklamları kaldırma ve jeton paketleri gibi isteğe bağlı uygulama içi satın almalar vardır.
```

---

## Google Play

应用名称（30）与 App Store 的 Name 一致，完整说明（4000）用上面同语言的 Description。

| 语言 | 应用名称 |
|---|---|
| en | Dragon Puffs: Block Pop |
| zh_CN | 喷喷小龙：方块雕像 |
| zh_TW | 噴噴小龍：方塊雕像 |
| ja | ドラゴンパフ：ブロック像パズル |
| ko | 드래곤 퍼프: 블록 조각상 |
| de | Dragon Puffs: Klötzchen-Puzzle |
| fr | Dragon Puffs : Puzzle de blocs |
| es | Dragon Puffs: Puzle de bloques |
| pt | Dragon Puffs: Quebra-blocos |
| it | Dragon Puffs: Puzzle a blocchi |
| ru | Dragon Puffs: Блочные статуи |
| tr | Dragon Puffs: Blok Bulmaca |

简短说明（80）：

| 语言 | 简短说明 |
|---|---|
| en | Turn colorful block statues and send dragons to puff them away. 100 levels. |
| zh_CN | 转动方块雕像，派同色小龙一块块喷光它。100 座雕像，越往里藏得越深。 |
| zh_TW | 轉動方塊雕像，派同色小龍一塊塊噴光它。100 座雕像，越往裡藏得越深。 |
| ja | ブロックの像をまわして、同じ色のドラゴンで消していこう！全100ステージ。 |
| ko | 블록 조각상을 돌리고 같은 색 드래곤으로 하나씩 없애요. 100개 레벨! |
| de | Dreh bunte Klötzchen-Statuen und lass Drachen sie wegpusten. 100 Level. |
| fr | Tourne des statues de blocs et envoie des dragons les souffler. 100 niveaux. |
| es | Gira estatuas de bloques y envía dragones a soplarlas. 100 niveles. |
| pt | Gire estátuas de blocos e mande dragões soprarem tudo. 100 fases. |
| it | Gira statue di blocchi e manda i draghi a soffiarle via. 100 livelli. |
| ru | Крути статуи из кубиков и отправляй драконов сдувать их. 100 уровней. |
| tr | Blok heykelleri çevir, ejderhaları gönder, hepsini üflet. 100 seviye. |
