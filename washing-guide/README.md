# 洗衣指南

17 種衣物怎樣洗、怎樣烘、怎樣晾，配上真實相片和洗標符號。內容整理自洗衣筆記，再補充國際洗標（ISO 3758）、北美洗衣機設定、污漬處理等保養知識；補充的部分在 App 裡標著「補充」。

## 功能

- **晾衣繩導覽**：最上面的相片夾在晾衣繩上，點一下就跳到那件衣物。
- **搜尋**：中英文和常見叫法都可以，例如 legging、羽絨、冷衫、Heattech。
- **篩選**：可以烘、不能烘、要手洗、用洗衣袋、別加柔軟精、怕太陽。
- **速查表**：一張表看完 17 種衣物，手機上自動變成直排卡片。
- **今天洗什麼**：點選要洗的衣服，自動分好每一缸的模式（附北美洗衣機設定），再分出哪些可以烘、哪些要晾；會記住上次的選擇。
- **洗標圖鑑**：洗滌、漂白、烘乾、自然晾乾、熨燙、專業清洗六大類，加上北美洗衣機和烘乾機對照表。
- **小提示**：洗之前、洗的時候、晾的時候、烘乾機，加上污漬急救、多久洗一次、洗衣機保養。
- **三種語言**：右上角可以切換繁體中文、簡體中文和英文，會記住你的選擇；用簡體字搜尋也找得到。
- 桌面版和手機版各有版面（手機有底部分頁），跟隨系統的深色模式，可以加到主畫面（PWA，離線也能看）。

## 檔案

- `index.html`：整個 App（HTML、CSS、JavaScript 都在裡面）
- `photos/`：23 張相片（WebP，已裁切成 4:3）
- `icons/`、`manifest.webmanifest`、`sw.js`：圖示、安裝設定和離線快取

## 相片來源

全部來自 Wikimedia Commons，以自由授權使用，並已裁切和縮小。

| 用在 | 原始檔案 | 作者 | 授權 |
|---|---|---|---|
| 棉質素色 T-shirt | [Washing line (6053910120).jpg](https://commons.wikimedia.org/wiki/File:Washing_line_(6053910120).jpg) | Caitriana Nicholson from 北京 ~ Beijing, 中国 ~ China | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| 有印花 T-shirt | [T shirt with print imitating traditional Belarusian embroidery.jpg](https://commons.wikimedia.org/wiki/File:T_shirt_with_print_imitating_traditional_Belarusian_embroidery.jpg) | Victoria | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| 牛仔褲 | [Jeans at a store..jpg](https://commons.wikimedia.org/wiki/File:Jeans_at_a_store..jpg) | KALX999 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| 棉質內褲 | [Striped boxer shorts.jpg](https://commons.wikimedia.org/wiki/File:Striped_boxer_shorts.jpg) | williamnyk | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| 一般運動棉襪 | [Woolen socks on the floor.JPG](https://commons.wikimedia.org/wiki/File:Woolen_socks_on_the_floor.JPG) | SeppVei | Public domain |
| 毛巾 / 床單 / 被套 | [HSY- Folded Towels.jpg](https://commons.wikimedia.org/wiki/File:HSY-_Folded_Towels.jpg) | HanSangYoon | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| 運動速乾衣 | [Adidas running outfit, red T-shirt and black skort.jpg](https://commons.wikimedia.org/wiki/File:Adidas_running_outfit,_red_T-shirt_and_black_skort.jpg) | Dana Beveridge | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| 瑜珈褲 | [Leggings (Berlin) 2019-001.jpg](https://commons.wikimedia.org/wiki/File:Leggings_(Berlin)_2019-001.jpg) | Simon Mannweiler | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| Heattech / 保暖內衣 | [Bielizna aktywna.jpg](https://commons.wikimedia.org/wiki/File:Bielizna_aktywna.jpg) | Kornatka at Polish Wikipedia | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| 羊毛衫 | [Knitted Sweater.jpg](https://commons.wikimedia.org/wiki/File:Knitted_Sweater.jpg) | Kyle Cassidy | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| 羊絨 | [Australian Cashmere Goat 2.jpg](https://commons.wikimedia.org/wiki/File:Australian_Cashmere_Goat_2.jpg) | Paul Esson from Bacchus Marsh, Australia | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| 蕾絲 / 雪紡 | [Strips of lace backlit by sun, 2022-09-23, 02.jpg](https://commons.wikimedia.org/wiki/File:Strips_of_lace_backlit_by_sun,_2022-09-23,_02.jpg) | Cbaile19 | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| 絲質 | [Silk scarf.JPG](https://commons.wikimedia.org/wiki/File:Silk_scarf.JPG) | Boranzohn | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| 絲襪 / 褲襪 | [Nylon stockings.jpg](https://commons.wikimedia.org/wiki/File:Nylon_stockings.jpg) | Tranquil Garden | [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/) |
| 羽絨外套 | [Down jackets (09-09-2022).jpg](https://commons.wikimedia.org/wiki/File:Down_jackets_(09-09-2022).jpg) | PaulGorduiz106 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| 亮片 / 燙印 | [Sequins-6184421018.jpg](https://commons.wikimedia.org/wiki/File:Sequins-6184421018.jpg) | Julia Koefender | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| 皮革 | [Leather jacket golden era.jpg](https://commons.wikimedia.org/wiki/File:Leather_jacket_golden_era.jpg) | kreativgarasch | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| 小提示：洗之前 | [Cat in Laundry Basket.jpg](https://commons.wikimedia.org/wiki/File:Cat_in_Laundry_Basket.jpg) | TWFHCOM | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| 小提示：洗的時候 | [Laundry detergent pods.jpg](https://commons.wikimedia.org/wiki/File:Laundry_detergent_pods.jpg) | ajcespedes | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| 小提示：晾的時候 | [Two clothespins.jpg](https://commons.wikimedia.org/wiki/File:Two_clothespins.jpg) | Luiz Carlos | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| 小提示：烘乾機 | [Dryer balls.jpg](https://commons.wikimedia.org/wiki/File:Dryer_balls.jpg) | Conrad 7 | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| 洗標圖鑑 | [Pflegesymbole Etikett.jpg](https://commons.wikimedia.org/wiki/File:Pflegesymbole_Etikett.jpg) | GinetexGermany | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| 洗衣機保養 | [Washing Machine Details - Flickr - dejankrsmanovic.jpg](https://commons.wikimedia.org/wiki/File:Washing_Machine_Details_-_Flickr_-_dejankrsmanovic.jpg) | Dejan Krsmanovic | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
