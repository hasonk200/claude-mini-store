// 內建食材筆記。
// - 豬大里脊、豬小里脊同對比表：轉寫自用戶嘅「食材 list」（轉做繁體、港式叫法）。
// - 其他部位（包括用戶清單入面未寫內容嘅牛後腿）：由 App 補基本建議，每頁頂都有註明，用戶可以自己改。
// 相片：用戶提供；五花腩同排骨兩張來自 Wikimedia Commons（CC BY-SA 3.0），出處見 photos/CREDITS.md。

const APP_NOTE = '> 呢頁係「煮意」幫你補嘅基本建議，撳「編輯」就可以改成你自己嘅筆記。';
const OWN_PHOTO = '相片：用戶提供';

export const GUIDE_PHOTOS = {
  'pork-loin': { src: 'photos/g-pork-loin.webp', credit: OWN_PHOTO },
  'pork-tenderloin': { src: 'photos/g-pork-tenderloin.webp', credit: OWN_PHOTO },
  'beef-sirloin-tip': { src: 'photos/g-beef-sirloin-tip.webp', credit: OWN_PHOTO },
  'pork-butt': { src: 'photos/g-pork-butt.webp', credit: OWN_PHOTO },
  'pork-belly': {
    src: 'photos/g-pork-belly.webp',
    credit: '相片：Rainer Zenz／CC BY-SA 3.0',
    author: 'Rainer Zenz',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Schweinebauch-2.jpg',
    file: 'Schweinebauch-2.jpg',
  },
  'pork-ribs': {
    src: 'photos/g-pork-back-ribs.webp',
    credit: '相片：BrokenSphere／CC BY-SA 3.0',
    author: 'BrokenSphere',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    source: 'https://commons.wikimedia.org/wiki/File:KS_pork_loin_backribs.JPG',
    file: 'KS pork loin backribs.JPG',
  },
  'beef-hotpot-slices': { src: 'photos/g-beef-hotpot-slices.webp', credit: OWN_PHOTO },
  'beef-top-blade': { src: 'photos/g-beef-top-blade.webp', credit: OWN_PHOTO },
  'beef-chuck': { src: 'photos/g-beef-chuck.webp', credit: OWN_PHOTO },
  'chicken-thigh': { src: 'photos/g-chicken-thigh.webp', credit: OWN_PHOTO },
  'chicken-breast': { src: 'photos/g-chicken-breast.webp', credit: OWN_PHOTO },
  'chicken-wings': { src: 'photos/g-chicken-wings.webp', credit: OWN_PHOTO },
  'fish-fillet': { src: 'photos/g-fish-fillet.webp', credit: OWN_PHOTO },
};
for (const p of Object.values(GUIDE_PHOTOS)) p.small = p.src.replace(/\.webp$/, '-sm.webp');

const G = [
  // ---------- 豬 ----------
  {
    key: 'pork-loin',
    name: '豬大里脊',
    english: 'Pork Loin（Half Loin）',
    group: 'pork',
    aliases: ['大里脊', '豬扒', '豬扒肉', '豬脊肉', '外脊', 'Pork Chop'],
    body: `**超市英文名：** Pork Loin／Pork Half Loin（香港街市多數叫「豬扒位」「豬脊肉」）

## 推介菜式

- **中式**
  - **炸豬扒／煎豬扒**：切 1.5–2 厘米厚片，拍鬆後上粉煎或炸，外脆內嫩，配椒鹽或甜酸汁。
  - **回鍋肉／農家小炒肉**：切稍厚嘅片，先煸出油，再同蒜苗、辣椒爆炒。
  - **菠蘿咕嚕肉**：切件上粉炸，甜酸味正好蓋過瘦肉可能有嘅「柴」口感。
  - **蒜泥白肉**：原舊烚熟後切薄片，淋蒜蓉紅油汁（火候要控制好，啱啱熟就得）。
- **西式**
  - **香煎豬扒（Pan-seared Pork Chop）**：有骨冇骨都得；大火煎香表面，轉中細火煎熟，最後加牛油同迷迭香淋汁。
  - **焗豬里脊卷（Stuffed Pork Loin）**：原舊切開攤平，捲入菠菜、芝士、蘋果或乾果，綁好後放焗爐慢焗。
  - **德式脆皮燒豬（Schweinebraten）**：保留面頭嗰層脂肪，高溫焗到皮脆，入面多汁。`,
  },
  {
    key: 'pork-tenderloin',
    name: '豬小里脊',
    english: 'Pork Tenderloin',
    group: 'pork',
    aliases: ['小里脊', '豬柳', '腰柳', 'Tenderloin'],
    body: `**超市英文名：** Pork Tenderloin（香港叫「豬柳」）

**特點：** 豬身上最嫩嘅部位，幾乎冇脂肪，纖維幼細，**好易熟，亦好易老**。

**處理秘訣：** **切絲、切片或切粒**，一定要**上漿**（生粉＋蛋白＋油）鎖住水分，**大火快炒**，轉色就熟，千祈唔好煮耐。

## 推介菜式

- **中式**
  - **京醬肉絲**：切絲上漿，泡油後兜勻甜麵醬，用豆腐皮包住食，經典嫩滑。
  - **魚香肉絲／青椒肉絲**：切絲，配木耳、筍絲或青椒，酸甜或鹹香，好送飯。
  - **滑溜里脊片**：切薄片，上漿後放入溫油滑散，再用清湯或蛋白埋芡，口感好似豆腐咁嫩。
  - **軟炸里脊**：切條，掛脆漿，低溫浸炸至金黃，灑椒鹽，外脆內嫩。
  - **糖醋里脊**：切條炸脆，兜勻甜酸汁，細路最鍾意。
- **西式**
  - **黑椒豬柳（Pepper Pork Medallions）**：切厚圓片，煎 3–5 分鐘就得，配蘑菇汁或紅酒汁。
  - **豬柳串（Pork Tenderloin Skewers）**：切件醃好串起燒；因為肉嫩，唔使醃好耐。
  - **蜜汁烤小里脊**：成條掃蜜糖芥末醬或照燒醬，焗爐 200°C 焗 15–20 分鐘（中間微微粉紅最好）。

---

**煮意補充：** 想穩陣可以用溫度計——美國農業部建議原件豬肉中心 63°C 再靜置 3 分鐘（會微微粉紅）；加拿大衞生部就建議煮到 71°C。`,
  },
  {
    key: 'pork-loin-vs-tenderloin',
    name: '豬大里脊定豬小里脊？',
    english: 'Pork Loin vs Tenderloin',
    group: 'pork',
    aliases: [],
    body: `## 總結對比表

| 特徵 | 豬大里脊（Half Loin） | 豬小里脊（Tenderloin） |
|---|---|---|
| **口感** | 實淨、有咬口，稍乾 | 極嫩，入口即化，幼滑 |
| **脂肪** | 邊緣有一層脂肪，入面少 | 幾乎全瘦，冇筋膜 |
| **切法** | 厚片、大件、成條 | 幼絲、薄片、細粒、圓片 |
| **火候** | 可煎、可焗、可燉（要保濕） | **一定要快炒、泡油、短時間焗** |
| **避雷** | ❌ 切太薄炒容易老 | ❌ 炒太耐／煮太耐好似咬木 |
| **代表菜** | 炸豬扒、回鍋肉、焗豬扒 | 京醬肉絲、魚香肉絲、軟炸里脊 |

**一句話建議：** 想整**碟頭飯、肉絲麵、送酒小炒**，就買**豬小里脊**；想整**大塊豬扒、燒肉、請客大菜**，就買**豬大里脊**。`,
  },
  {
    key: 'pork-butt',
    name: '豬梅頭',
    english: 'Pork Butt（Shoulder Butt）',
    group: 'pork',
    aliases: ['梅頭', '梅頭肉', '梅花肉', '豬梅肉', 'Boston Butt', 'Pork Shoulder Blade'],
    body: `${APP_NOTE}

**超市英文名：** Pork Butt／Boston Butt／Pork Shoulder Blade Roast（香港叫「梅頭」，內地叫「梅花肉」）

**特點：** 豬肩頸位，瘦肉之間有好多細細嘅脂肪紋，**夠油香、唔怕煮耐**，炆、燒、炒都得，係最易煮、最難失手嘅豬肉。

## 處理秘訣

- 整叉燒、燒肉：順住肉紋切 4–5 厘米厚長條，醃一晚更入味。
- 炒肉片：逆紋切 0.5 厘米片，用生抽、糖、生粉同少少油醃 15 分鐘。
- 炆：切大件，先煎香表面，再細火炆 1–1.5 小時，會好軟腍。

## 推介菜式

- **中式**
  - **蜜汁叉燒**：用叉燒醬、蜜糖、生抽、玫瑰露酒醃一晚，焗爐 200°C 焗 35–40 分鐘，中途反轉同掃蜜。
  - **尖椒炒肉片／腐竹炒肉片**：切薄片快炒，肥瘦均勻，好送飯。
  - **南乳炆豬肉／蘿蔔炆豬肉**：切大件慢炆，啲汁撈飯一流。
- **西式**
  - **手撕豬（Pulled Pork）**：成舊抹香料，150°C 慢焗 4–6 小時（視乎大細），焗到用叉一撕就散，夾漢堡包。
  - **燒豬肩扒（Pork Shoulder Steak）**：切 2 厘米厚扒，用燒烤醬醃，煎或燒都唔會韌。

## 避雷

- ❌ 切厚件又炒得太快：脂肪未化，咬落韌。
- ❌ 整叉燒揀全瘦：梅頭啲肥膏正正係叉燒滑嘅原因。`,
  },
  {
    key: 'pork-belly',
    name: '五花腩',
    english: 'Pork Belly',
    group: 'pork',
    aliases: ['五花肉', '豬五花', '豬腩肉', '五花腩肉', 'Pork Belly Slices'],
    body: `${APP_NOTE}

**超市英文名：** Pork Belly（有皮 Skin-on／去皮 Skinless；切片叫 Pork Belly Slices）

**特點：** 一層肥一層瘦，**油香最足**。原舊適合燒、炆；切薄片就炒、燒烤或者打邊爐。

## 處理秘訣

- 炆或燉之前**先飛水**：凍水落鍋，加薑片同料酒，煮滾後再滾 2–3 分鐘，撈起沖乾淨，冇咁腥。
- 切片炒：半解凍時最好切；先白鑊煎出油，再落配料，唔使再加好多油。
- 燒脆皮：豬皮要抹乾、刺孔，放雪櫃風乾一晚，皮先會起泡、夠脆。

## 推介菜式

- **中式**
  - **紅燒肉／東坡肉**：切大件，炒糖色後加生抽、老抽、料酒，細火炆 1 小時以上。
  - **回鍋肉**：原舊烚熟切薄片，再同豆瓣醬、蒜苗爆炒。
  - **脆皮燒肉**：先焗熟再高溫爆皮，配芥末同白飯。
  - **蔥爆五花肉片／泡菜豬肉鍋**：用現成五花肉片，最快手。
- **韓式／西式**
  - **韓式烤五花（Samgyeopsal）**：切厚片直接燒，用生菜包住食，配泡菜同蒜片。
  - **慢烤脆皮豬腩（Crispy Pork Belly）**：低溫焗腍，再高溫焗到皮脆。

## 避雷

- ❌ 厚件凍鑊大火炒：外面燶咗，入面肥膏仲未化。
- ❌ 燒肉前皮唔夠乾：皮會韌、唔起泡。`,
  },
  {
    key: 'pork-ribs',
    name: '豬排骨',
    english: 'Pork Ribs（Back Ribs／Spare Ribs）',
    group: 'pork',
    aliases: ['排骨', '豬肋排', '肋排', '腩排', '一字排', '豬背骨', 'Back Ribs', 'Baby Back Ribs', 'Spare Ribs', 'Side Ribs'],
    body: `${APP_NOTE}

**超市英文名：** Pork Back Ribs／Baby Back Ribs（肋排）、Pork Side Ribs／Spare Ribs（腩排）。相入面係 Costco 嘅 Pork Loin Back Ribs。

## 點揀

- **肋排（Back Ribs）**：近背脊，肉多、骨短而彎，比較瘦，適合燒烤、焗。
- **腩排（Spare Ribs／Side Ribs）**：近肚腩，骨扁、軟骨多，肥瘦相間；**糖醋排骨、豉汁蒸排骨**用佢最好食。
- **一字排**：腩排斬成長方條，整糖醋或者京都骨最靚。

## 處理秘訣

- 請肉檔或者超市幫手斬件（3–4 厘米），屋企刀好難斬骨。
- 背面嗰層白色薄膜（silver skin）用刀尖挑起，再用廚房紙捏住撕走，燒出嚟先唔韌。
- 蒸排骨：先浸水 15 分鐘去血水，抹乾再用生粉、豉汁醃。

## 推介菜式

- **中式**
  - **糖醋排骨**：先煎香再燜，收汁至黏亮。
  - **豉汁蒸排骨**：腩排斬細件，加豆豉、蒜蓉、生粉醃，大火蒸 15 分鐘。
  - **京都骨／椒鹽排骨**：一字排醃好炸香，再兜汁或者灑椒鹽。
  - **排骨湯**：同粟米、紅蘿蔔、淮山一齊煲。
- **西式**
  - **BBQ 焗豬肋排（BBQ Baby Back Ribs）**：抹乾香料，用錫紙包住 150°C 焗 2–2.5 小時，再掃燒烤醬，高溫焗到起焦糖。

## 避雷

- ❌ 唔撕背面薄膜：燒好會有層「韌皮」。
- ❌ 燒烤一開始就用大火：外面燶咗，入面仲未腍。`,
  },

  // ---------- 牛 ----------
  {
    key: 'beef-sirloin-tip',
    name: '後腿腱子肉',
    english: 'Sirloin Tip Roast',
    group: 'beef',
    aliases: ['腱子肉', '牛後腿', '和尚頭', 'Sirloin Tip', 'Round Tip', 'Knuckle'],
    body: `> 呢頁係「煮意」幫你補嘅基本建議（你原本嘅清單未寫內容）。撳「編輯」就可以改成你自己嘅筆記。

**超市英文名：** Sirloin Tip Roast（亦叫 Round Tip、Knuckle）

**特點：** 牛後腿近膝頭上面嘅一大舊肉，好瘦、幾乎冇肥膏，紋理比牛柳粗，帶少少筋膜。價錢抵，但**煮過龍會又韌又乾**。

> 留意名稱：真正嘅「腱子肉」（牛𦟌／牛腱，Beef Shank）係小腿位，多筋，要慢火燉幾個鐘；Sirloin Tip 就瘦好多，唔適合長時間燉。買嘅時候睇清楚英文標籤。

## 處理秘訣

- 切片一定要**逆紋切薄**（刀同肉紋成直角），咬落先唔韌。
- 炒之前**醃 15–30 分鐘**：每 300 克牛肉加生抽 1 湯匙、生粉 1 茶匙、水 2 湯匙、油 1 湯匙（想更嫩可以加 ¼ 茶匙梳打粉）。
- 大火快炒，七成熟就上碟，餘溫會令佢熟埋。
- 原舊焗就用中溫慢焗，出爐**靜置 15 分鐘**再切薄片，肉汁先唔會流走。

## 推介菜式

- **中式**
  - **滑蛋牛肉**：逆紋切薄片醃好，泡油至半熟，再同半熟蛋兜勻，送飯一流。
  - **薑蔥炒牛肉／芥蘭炒牛肉**：切薄片大火快炒，牛肉最後先回鑊。
  - **豉椒牛肉**：茶餐廳味道，醃得好就夠嫩。
  - **打邊爐牛肉片**：半解凍時切到好薄，灼幾秒就食得。
- **西式**
  - **烤牛肉（Roast Beef）**：抹鹽、黑椒、蒜粉，先煎香四邊，再放焗爐 160°C 焗到中心 63°C（約五成熟），靜置後切薄片，可以夾三文治。
  - **牛肉串（Beef Kebabs）**：切 3 厘米方粒，用橄欖油、蒜同檸檬汁醃一晚，燒到五、六成熟。
  - **Fajitas／牛肉炒甜椒**：切幼條，同甜椒、洋蔥大火快炒，用墨西哥薄餅包住食。

## 避雷

- ❌ 唔好當牛腩咁炆幾個鐘：太瘦，會越煮越韌、越乾。想炆就揀牛腩（Brisket）或者牛肩肉（Chuck）。
- ❌ 唔好順紋切：會好難咬。`,
  },
  {
    key: 'beef-hotpot-slices',
    name: '肥牛片',
    english: 'Hot Pot Beef Slices',
    group: 'beef',
    aliases: ['肥牛', '火鍋牛肉片', '肥牛卷', 'Shabu-shabu Beef', 'Sliced Beef Rolls'],
    body: `${APP_NOTE}

**超市英文名：** Shabu-shabu Beef／Hot Pot Sliced Beef／Beef Rolls（多數係牛胸腹 Short Plate 或牛肩 Chuck 刨片，急凍成卷）

**特點：** 刨到好薄，有雪花紋，**幾秒就熟**。急凍裝，放冰格最好 2–3 個月內食完。

## 處理秘訣

- 唔使完全解凍：放雪櫃下層 1–2 小時，或者凍住直接落鍋，散開就得。
- 灼或炒都係**轉色即熄火**，再煮就會韌、會縮。
- 想少啲油：先飛水 10 秒，撇走泡沫同油。

## 推介菜式

- **中式**
  - **金針菇肥牛**、**酸湯肥牛**：湯滾先落肥牛，轉色即上碟。
  - **打邊爐**：灼 5–8 秒，點沙茶醬或者豉油蔥花。
  - **肥牛炒烏冬／肥牛炒飯**：肥牛最後先回鑊。
- **日韓／西式**
  - **日式肥牛丼**：洋蔥同醬汁煮滾先落肥牛。
  - **韓式烤牛肉（Bulgogi）**：用梨蓉、蒜、生抽、糖醃 15 分鐘，大火快炒。
  - **芝士牛肉三文治（Philly Cheesesteak）**：同洋蔥、青椒炒香，夾芝士同長包。

## 避雷

- ❌ 灼完再浸住滾湯：越浸越韌。
- ❌ 解凍後再雪返：口感會差好多；一次用唔晒就分細包先急凍。`,
  },
  {
    key: 'beef-top-blade',
    name: '牛板腱',
    english: 'Top Blade／Flat Iron Steak',
    group: 'beef',
    aliases: ['板腱', '嫩肩', 'Top Blade', 'Flat Iron', 'Feather Blade'],
    body: `${APP_NOTE}

**超市英文名：** Top Blade Steak／Flat Iron Steak（英國叫 Feather Blade）

**特點：** 牛肩胛骨上面嘅一塊扁肉，**牛味濃、紋路好似羽毛**，中間有一條硬筋。切走條筋之後就係 Flat Iron，嫩度僅次於牛柳，價錢平好多。

## 處理秘訣

- 中間條筋煮唔腍：切扒前沿住條筋片走；切片時避開佢。
- 煎扒：室溫回溫 20 分鐘，大火每面煎 2–3 分鐘至五成熟（中心約 63°C），靜置 5 分鐘再逆紋切。
- 炒牛肉片：逆紋切薄，醃法同其他炒牛一樣（生抽、生粉、油）。

## 推介菜式

- **中式**
  - **黑椒牛柳粒**：切粒醃好，大火煎香再兜黑椒汁。
  - **蒜片牛肉粒**、**沙茶牛肉炒河**。
- **西式**
  - **香煎板腱扒（Flat Iron Steak）**：配薯菜、黑椒汁或者青醬。
  - **牛扒沙律（Steak Salad）**：煎好切薄片，鋪喺沙律菜上面。
  - **紅酒燉板腱（Braised Feather Blade）**：唔切筋原塊慢燉 3 小時，條筋會變到好軟糯。

## 避雷

- ❌ 唔切走中間條筋就煎扒：會咬到一條韌筋。
- ❌ 煎到全熟：瘦肉會乾。`,
  },
  {
    key: 'beef-chuck',
    name: '牛肩肉',
    english: 'Beef Chuck',
    group: 'beef',
    aliases: ['牛肩', '牛肩胛', 'Chuck', 'Chuck Roast', 'Chuck Roll', 'Blade Roast', 'Cross Rib Roast'],
    body: `${APP_NOTE}

**超市英文名：** Beef Chuck／Chuck Roast／Chuck Roll（加拿大超市常見嘅 Blade Roast、Cross Rib Roast 都係肩位）

**特點：** 牛前肩位，**肉味濃、筋膜同脂肪多**。快炒會韌，但**細火炆 2–3 小時就變得好腍**，啲汁仲有膠質，係炆牛肉嘅首選之一（另一個係牛腩）。

## 處理秘訣

- 炆之前切 4–5 厘米大件，抹乾再大火煎香每一面（唔好一次放太多件）。
- 細火、冚蓋，水或者湯要浸過大半件肉，炆到用筷子一插就入。
- 炆好放一晚，第二日脂肪浮面凝固，撇走再翻熱更好食。

## 推介菜式

- **中式**
  - **咖喱牛肉**：同薯仔、洋蔥、咖喱醬慢炆。
  - **紅燒牛肉麵**：用豆瓣醬、八角、生抽炆 2 小時，湯底連麵。
  - **番茄薯仔燉牛肉**：用牛肩代替牛腩都得，炆耐少少。
- **西式**
  - **紅酒燉牛肉（Beef Bourguignon）**：紅酒、洋蔥、甘筍、蘑菇慢燉。
  - **燉牛肉鍋（Pot Roast）**：原舊煎香，同薯仔、甘筍放焗爐 160°C 焗 3 小時。
  - **自己攪牛肉碎**：肥瘦比例啱啱好，整漢堡扒好多汁。

## 避雷

- ❌ 當牛扒咁快煎：除咗 Flat Iron 嗰類嫩肩扒，大部分肩肉快煎都會韌。
- ❌ 大火滾住炆：肉會「柴」，要細火微滾。`,
  },

  // ---------- 雞 ----------
  {
    key: 'chicken-thigh',
    name: '雞髀肉',
    english: 'Boneless Chicken Thigh',
    group: 'chicken',
    aliases: ['雞髀', '雞腿肉', '去骨雞髀', '雞扒', 'Chicken Thigh', 'Chicken Thighs'],
    body: `${APP_NOTE}

**超市英文名：** Boneless Skinless Chicken Thighs（去骨去皮）；煎雞扒就揀 Boneless Thighs with Skin（有皮）

**特點：** 雞嘅「黑肉」，有少少脂肪，**肉汁多、唔易乾**，煮耐咗都仲嫩，係新手最易成功嘅部位。

## 處理秘訣

- 剪走多餘肥膏同筋；肉厚嘅地方用刀界幾下，熟得均勻。
- 煎雞扒：有皮嗰面向下，中火煎 6–8 分鐘唔好郁，等皮脆金黃先反轉煎熟。
- 中心要去到 **74°C**（肉汁清、冇血水），用溫度計最穩陣。

## 推介菜式

- **中式**
  - **豉油雞髀**、**薑蔥雞**、**冬菇蒸雞**：切件醃好，大火蒸 15 分鐘。
  - **宮保雞丁**：切粒快炒，比雞胸嫩好多。
- **日式／西式**
  - **照燒雞扒**：煎到皮脆再兜照燒汁。
  - **一鍋西班牙雞肉飯**、**香菇雞肉湯烏冬**。
  - **香草焗雞髀**：同薯仔、甘筍一齊焗，200°C 焗 30 分鐘。

## 避雷

- ❌ 有皮雞扒一開始就大火：皮燶咗，入面仲生。
- ❌ 怕唔熟就煎到乾：雞髀耐煮，但都唔好煎過龍。`,
  },
  {
    key: 'chicken-breast',
    name: '雞胸肉',
    english: 'Chicken Breast',
    group: 'chicken',
    aliases: ['雞胸', '雞柳', 'Chicken Breast', 'Chicken Tenders'],
    body: `${APP_NOTE}

**超市英文名：** Boneless Skinless Chicken Breast（去骨去皮雞胸）；細條嘅雞柳叫 Chicken Tenders／Tenderloins

**特點：** 高蛋白、低脂肪，**好易煮過龍變得又乾又鞋**。

## 處理秘訣

- 厚薄要平均：用保鮮紙包住，用刀背或者木棍拍到約 2 厘米厚；或者橫切一開二。
- **鹽水浸**：1 公升水加 2 湯匙鹽（可以再加 1 湯匙糖），浸 30 分鐘至 1 小時，煎出嚟嫩好多。
- 煎好靜置 5 分鐘先切；中心 **74°C** 就熟，唔使再煎。

## 推介菜式

- **中式**
  - **口水雞／手撕雞**：水滾後放雞胸，再滾起就熄火冚蓋浸 15–20 分鐘（厚身要浸耐啲，用溫度計確認 74°C）。
  - **西蘭花炒雞柳**：切條上漿（生粉、蛋白），泡油後快炒。
- **西式**
  - **香煎雞胸配沙律**、**吉列雞扒**（拍薄上粉炸）、**雞肉凱撒沙律**。

## 避雷

- ❌ 唔拍平就成塊煎：薄嗰邊熟過龍，厚嗰邊仲未熟。
- ❌ 一煎好即刻切：肉汁會流晒出嚟。`,
  },
  {
    key: 'chicken-wings',
    name: '雞翼',
    english: 'Chicken Wings',
    group: 'chicken',
    aliases: ['雞中翼', '雞全翼', '雞翼尖', '翼根', 'Wingettes', 'Mid Wings', 'Drumettes'],
    body: `${APP_NOTE}

**超市英文名：** Chicken Wings（全翼）、Wingettes／Mid Wings（雞中翼）、Drumettes（翼根）

**特點：** 皮多、膠質多，**燜、焗、炸都好食**，好難煮失手。

## 處理秘訣

- 雞中翼兩面各界兩刀，容易入味，又熟得均勻。
- 醃之前用廚房紙抹乾；想焗到皮脆，可以撈少少泡打粉（baking powder，唔係梳打粉）同鹽。
- 中心 74°C 就熟；燜嘅話大約 15–20 分鐘。

## 推介菜式

- **中式**
  - **可樂雞翼**、**豉油雞翼**、**蝦醬雞翼**（炸）、**鹵水雞翼**。
- **西式**
  - **水牛城辣雞翼（Buffalo Wings）**：焗或炸脆之後，撈辣汁牛油醬。
  - **蜜糖芥末焗雞翼**：200°C 焗 35–40 分鐘，中途反轉。

## 避雷

- ❌ 未抹乾就煎：油會彈，皮又唔脆。
- ❌ 收汁時走開：甜汁一下就燶。`,
  },

  // ---------- 魚 ----------
  {
    key: 'fish-fillet',
    name: '魚柳',
    english: 'Fish Fillets（White Fish／Salmon）',
    group: 'seafood',
    aliases: ['三文魚', '三文魚扒', '三文魚柳', '龍脷柳', '鱸魚柳', '巴沙魚', '白身魚', '鱈魚', 'Salmon', 'Salmon Fillet', 'Basa', 'Sole', 'Cod'],
    body: `${APP_NOTE}

**超市英文名：** 白身魚柳：Basa（巴沙魚，香港超市好多時叫「龍脷柳」）、Sole、Cod（鱈魚）、Sea Bass（鱸魚柳）；三文魚：Salmon Fillet（有皮 Skin-on）

**特點：** 魚柳冇骨、熟得快（大約 1 厘米厚煎 3–4 分鐘）。白身魚肉質細、味道淡，適合蒸同炸；三文魚油份多，煎、焗都唔易乾。

## 處理秘訣

- 急凍魚柳：放雪櫃下層慢慢解凍一晚；趕時間就連真空包浸凍水，唔好用熱水。
- 煎之前**一定要抹乾**；灑少少鹽等 10 分鐘，再抹一次，皮先會脆、唔黐鑊。
- 三文魚皮向下，中火煎到皮脆；大部分時間都係煎皮嗰面，最後先反轉煎一陣。
- 熟嘅魚肉唔再透明，用叉輕輕一撥就散開。

## 推介菜式

- **中式**
  - **清蒸魚柳**：鋪薑絲、蔥絲，大火蒸 6–8 分鐘，淋蒸魚豉油同熱油。
  - **粟米魚柳**（用龍脷柳都得）、**豉汁蒸魚柳**、**椒鹽魚柳**。
  - **三文魚炒飯**：煎香後撕碎，同飯一齊炒。
- **西式**
  - **香煎三文魚配檸檬燉飯**、**牛油檸檬汁煎魚柳（Sole Meunière）**。
  - **炸魚薯條（Fish & Chips）**：鱈魚或巴沙魚上啤酒脆漿炸。

## 避雷

- ❌ 未抹乾就落鑊：皮會黐、肉會散。
- ❌ 不停反轉同郁：魚柳好易散，等佢自己離鑊先反。`,
  },
];

export const SEED_GUIDES = G.map(({ key, ...rest }) => {
  const photo = GUIDE_PHOTOS[key];
  return { ...rest, id: `guide-${key}`, seed: key, photo: photo ? photo.src : null, photoCredit: photo ? photo.credit : null };
});
export const SEED_GUIDE_IDS = SEED_GUIDES.map((g) => g.id);
