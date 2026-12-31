# 呈現與程式地圖

[返回機制索引](README.md)

## 畫面讀到甚麼

PDA 從聊天狀態讀資料；部分欄位會經過解釋、裁切或視覺化。追蹤器另產生 `existing_state` 的精簡投影給非同步模型，[buildTrackerPayload](../../scripts/tracker.js)；主流程提示使用[buildMainFlowStatePrompt](../../scripts/prompts/rules.js)將狀態轉成給聊天模型看的文字。兩者並非完整存檔，也不保證顯示每個內部欄位。種族與胚胎的背景提示分別由[種族設定](../../scripts/prompts/rules.js)及[胚胎型態設定](../../scripts/prompts/rules.js)組成；所有送給模型的提示文字都集中在 [prompts/rules.js](../../scripts/prompts/rules.js)，工具說明在 [prompts/tool_definitions.js](../../scripts/prompts/tool_definitions.js)。

像素子宮畫板先由 [computeUterusLayout](../../scripts/uterus_layout.js)根據已知且可顯示的胎兒、胎位、宮壓等計算位置；同屏最多繪製五胎。接著 [fetus_sprite.js](../../scripts/fetus_sprite.js)產生胎兒格點，[uterus_render.js](../../scripts/uterus_render.js)負責色盤、像素、動態及親近表情。畫板是狀態的視圖，繪圖本身不會推進妊娠。宮腔裡的精液液面按「目前量 ÷ 容量」畫，容量以人類未孕排卵期為 100，再乘女方子宮容積倍率（每級體型翻倍），所以同樣的量在小體型身上更滿。追蹤頁精液來源圖環的中央顯示「目前量／容量」；引擎也用同一個容量讓超出的精液流出。[精液容量](../../scripts/semen_capacity.js)。

子宮圖的宮腔顯示前排（Z0），依格位排左右，一屏最多五胎。中央骨盆入口與產道另行投影，可顯示從其他排入盆的胎兒。開啟妊娠頁時，畫面會捲至互鎖警語可見的位置，背景重繪則保留閱讀位置。伴生卵只在胎兒詳情顯示剩餘枚數。六胎以上有後排時，詳情標題列前、後排數量，胎兒卡標示後排（更多排時標第幾排）；同殼或同囊跨排時會提示方向。子宮圖下方另有缺乳躁動警示條，只提示照料，不顯示危機涉及哪一胎或有幾胎。[子宮排位](../../scripts/womb_space.js)、[浮層與警示](../../index.js)。

胎兒詳細浮層撐滿可用寬度，父母、血脈、胎位與供養等以左側短標配右側值排列。供養一列摘要器官種類、位置、共用與鈣化、微裂、受壓等狀況。份量、發育、供養等各以不斷行的狀態膠囊顯示，缺乳會反白。健康條與衍生遺傳氣泡的觸發範圍加大，提示文字精簡，一般韌性胎只顯示一行健康。[胎兒卡](../../index.js)、[浮層樣式](../../style.css)、[標籤門檻](pregnancy-and-labor.md#追蹤標籤)。

家系圖由 [lineage.js](../../scripts/lineage.js)把子女和父母來源組成圖，再由 [lineage_view.js](../../scripts/lineage_view.js)建立聚焦視圖。若來源欄位不完整，圖上自然只能呈現已記錄的關係。

家系卡片的肖像顯示種族圖示（七巧板風，見 [race_icons.js](../../scripts/race_icons.js)）：每個內建種族一個象徵物，衍生類型加上專屬外框（修煉八卦爻、魔導法陣與盧恩、妖怪勾玉、神祇光芒祭壇、不死棺木、血族蝙蝠血滴、星際行星、機械齒輪、器靈劍魂、變異輻射、序列階章、獸化爪痕、咒縛鎖鏈與契約鎖）。混血時圖示取有圖示的成分中血統占比最高者；平手照[混血平手規則](cycles-and-conception.md#種族和遺傳)：平常取母方（遺傳母親，代孕時為卵源）占比較高的，母方也平手取種族文字中排在後面的（「父x母」的母系）；母親受孕時有萬族相容的孩子改看父方，再平手取前面的。血統比例本身仍是父母各半，母系只在選圖示時稍占上風，並在底下墊按血統占比斜切的拼色底；自訂或未知種族沒有圖示，肖像退回姓名首字。圖形以 `currentColor` 填色，隨主題變色。

寫實世界全是人類，種族圖示與「人類」一行不帶資訊，肖像改用一組植物生長的人生階段圖示，副標改寫階段名，血脈一行與詳情的種族、血脈改為「階段」：未註冊、只當過父方（含胎內回歸的前身）的人是**精方**（雄蕊與花粉），只當過遺傳母方（如代孕的卵源）的是**卵方**（盛開的花）；有年齡的人按顯示的整數歲分段，**嬰兒** 0–2（破土嫩芽）、**孩童** 3–11（幼苗）、**少年** 12–17（從初潮起，含苞）、**成人** 18–44（茂盛的樹）、**中年** 45–59（從更年期起，葉漸稀疏的秋樹）、**長者** 60 以上（光禿的冬枝）。精方、卵方不畫地面線，與有年齡的人區分；未註冊者兩種身分都當過，或已註冊角色沒有年齡時，退回姓名首字。[階段判定](../../scripts/lineage_view.js)。

待孵清單按蛋顯示進度。符合溫度判性的成員在離殼前顯示「未定」，早孵者在追上進度前顯示體弱。[體外孵蛋](pregnancy-and-labor.md#體外孵蛋)

1.8.2 起，概覽與精方頁有「育儿袋」一行，寫出幼體、團塊與待孵蛋的數量，展開後逐名顯示離袋進度、是否代育與已照護天數，可以移交、全部移交、交還生母或查看待孵蛋。沒有袋的生母從經歷頁的「袋内育幼」託付。族譜顯示目前或過去的照護者。[袋內育幼](pregnancy-and-labor.md#袋內育幼)

每張蛋卡有「自己孵」「交给他人」「放下」三個按鈕。自己孵指使用者目前的人設；人設沒有登記時先選人，有育兒袋時先選抱孵或袋孵。位置、溫度、感溫階段、照護時間、修殼與移巢收在「进阶管理」，破膜預警與保育按鈕不收合。面板刷新時保留填到一半的內容，蛋的照護已改變時換成新表單。儲精囊畫成左右對稱，兩側共用同一份庫存；單側卵巢的種族只在發達側畫出。[追蹤頁](../../index.js)、[子宮圖](../../scripts/uterus_render.js)

1.8.1 起，卵方狀態頁的症狀列可顯示「痔疮」「脱肛」「肛裂」小標。外陰圖照脫肛分級（I～IV 度）與肛裂畫出肛門的變化，並跟著便意與擴張的動畫；共用開口的身體不另畫脫肛。精方卡在「经历与关系」列出經歷，扶她的精方段另有「插入方初次」，卵方經歷頁在細節開啟且有獨立肛門時顯示「肛门初次」。[追蹤頁與調試表單](../../index.js)。

1.8.3 起，追蹤頁只有一份名單，純精方與卵方用同一種外框。純精方有概覽、描述、經歷、心情四個分頁，雙身份在卵方頁多一段精方資料。[追蹤頁](../../index.js)

孕體特寫依男女體格底模、骨架與肌肉量改變輪廓，肌肉線條隨肌肉量與體重變化，孕肚撐開時腹肌變淡。胸部晃動的幅度與快慢看目前罩杯和肌肉量，0 時不晃，有胸罩或被孕肚托住時較小。[體格畫面](../../scripts/belly_physique.js)、[動畫](../../scripts/belly_anim.js)

心情分頁上方是常態心情的雷達圖，下方一次顯示一組本胎或親職心情，由選單切換。未知的軸標成未明，不畫成 0。[心情畫面](../../scripts/ui_v183_mood.js)

## 模組索引

| 模組 | 責任 |
| --- | --- |
| [index.js](../../index.js) | 擴充入口、設定與 PDA 介面接線。 |
| [host.js](../../scripts/host.js) | SillyTavern、TauriTavern、Luker 的聊天、設定、世界書與保存介面。 |
| [anal_prolapse.js](../../scripts/anal_prolapse.js) | 獨立肛門的脫肛、肛裂、回復與處置，以及排便折扣、憋忍與症狀小標。 |
| [pouch_care.js](../../scripts/pouch_care.js) | 袋內育幼的天數、離袋日、照護累計、舊檔補計時與袋內摘要。 |
| [egg_incubation.js](../../scripts/egg_incubation.js) | 孵期、孵育習性、代孵、體內外溫度判性、內膜磨損、修殼、保育與早孵體弱。 |
| [environment.js](../../scripts/environment.js) | 角色與精方身邊的冷熱、命名巢穴、控溫設備與蛋的位置。 |
| [self_test.js](../../scripts/self_test.js) | 自行驗孕等級、訊息關鍵詞與驗出時機。 |
| [state.js](../../scripts/state.js) | 預設值、正規化、角色與聊天狀態、訊息簽名及快照。 |
| [save_sync.js](../../scripts/save_sync.js) | 存檔版本號、待寫入標記與同一瀏覽器的跨分頁同步。 |
| [tracker.js](../../scripts/tracker.js) | 輪詢門控、逐樓分析、上下文投影和快照對帳。 |
| [api.js](../../scripts/api.js) | OpenAI 相容 API、端點、安全檢查、超時和回覆解析。 |
| [own_requests.js](../../scripts/own_requests.js) | 記下插件自己發出的請求，讓 fetch 攔截只略過它們。 |
| [mainflow_capture_gate.js](../../scripts/mainflow_capture_gate.js) | 主流快照只在酒館正式生成期間收第一份請求，其他插件的請求不收。 |
| [variable_isolation.js](../../scripts/variable_isolation.js) | 與卡片的變數系統隔離：MVU 額外解析時拿掉插件狀態段、追蹤前去掉變數更新區塊。 |
| [worldinfo_resolve.js](../../scripts/worldinfo_resolve.js) | 主流模式的世界書：宿主試算、排除名單、快照補漏與刪除排除條目。 |
| [worldbook_match.js](../../scripts/worldbook_match.js) | 宿主無法試算時的關鍵字後備比對。 |
| [character_library.js](../../scripts/character_library.js) | 全域角色庫：卵方與精方基礎資料的存入、帶入與刪除。 |
| [record_notes.js](../../scripts/record_notes.js) | 胎兒事件堆與認知紀錄壓縮後，追蹤結束時整理要點的請求。 |
| [registry.js](../../scripts/registry.js) | 角色初始化及衣櫃、日記、技能的請求與結果套用。1.8.3 起三種身分共用 `runPersonRegistry`。 |
| [registry_psy_config.js](../../scripts/registry_psy_config.js) | 舊心理軸的名稱與定義，供升級前的認知紀錄顯示。 |
| [person.js](../../scripts/person.js) | 以人為單位讀寫：卵方、純精方、雙身份走同一個入口。 |
| [sire_profile.js](../../scripts/sire_profile.js) | 純精方日常資料的預設、正規化與合併。 |
| [mood_axes.js](../../scripts/mood_axes.js) | 繁育心情的軸、分級文字、開關預設、變化、封存與舊檔換算。 |
| [mood.js](../../scripts/mood.js) | 心情頁與調試頁讀寫心情的接口。 |
| [appearance.js](../../scripts/appearance.js) | 外觀分頁的草稿、預覽與套用。 |
| [growth_season.js](../../scripts/growth_season.js) | 長期身材變化的季度判定。 |
| [level_caps.js](../../scripts/level_caps.js) | 活力與情壓等級對應的上限。 |
| [maternal_body.js](../../scripts/maternal_body.js) | 體格數值與文字、孕期身材增量、顯懷係數。 |
| [pace_panel.js](../../scripts/pace_panel.js) | 需求、妊娠與分娩變速的讀寫。 |
| [edit_gate.js](../../scripts/edit_gate.js) | 修改最新一樓後的重追判斷與決策來源。 |
| [ui_v183_adapter.js](../../scripts/ui_v183_adapter.js) | 介面讀寫三種身分的共用接口。 |
| [ui_v183_register.js](../../scripts/ui_v183_register.js) | 共用註冊頁的草稿、檢查與補登。 |
| [ui_v183_appearance.js](../../scripts/ui_v183_appearance.js) | 外觀分頁與即時預覽。 |
| [ui_v183_mood.js](../../scripts/ui_v183_mood.js) | 繁育心情的雷達圖與開關。 |
| [tools.js](../../scripts/tools.js) | 工具分派，生理、時間、代謝及分娩狀態轉換。 |
| [nourishment.js](../../scripts/nourishment.js) | 供養器官、著床位置、同卵分組、器官轉換、供給倍率與器官摘要。 |
| [womb_space.js](../../scripts/womb_space.js) | 三維格位、相鄰與換位、娩出遞補、入盆競爭。 |
| [ovovivi.js](../../scripts/ovovivi.js) | 卵黃消耗、待破敲膜、子宮乳供需、敲壁限額、成熟訊號及薄膜卵產程公式。 |
| [sibling_feed.js](../../scripts/sibling_feed.js) | 手足讓食與搶食的資源分配，伴生卵分享與爭奪。 |
| [fetal_size.js](../../scripts/fetal_size.js) | 胎重分級，以及相對受孕潛力的發育遲緩標籤。 |
| [calculator.js](../../scripts/calculator.js) | 精源暴露、受精／著床預覽、後代及衍生類型計算。 |
| [calendar.js](../../scripts/calendar.js) | 對話曆法：公曆與自訂曆、從故事經過的分鐘讀出日期、當地的歲與月年長度。 |
| [story_calendar.js](../../scripts/story_calendar.js) | 日曆頁：生理階段排到故事時間軸（快照回推與往後推算）。 |
| [stage_config.js](../../scripts/stage_config.js) | 月經、孕期、產程基準常數。 |
| [race_config.js](../../scripts/race_config.js) | 種族生理合成、遺傳、胚胎型態與伴生卵。 |
| [skill_config.js](../../scripts/skill_config.js) | 技能定義、等級、經驗、天賦與歷史。 |
| [wardrobe_config.js](../../scripts/wardrobe_config.js) | 衣物欄位、尺寸、配件與正規化。 |
| [prompts/rules.js](../../scripts/prompts/rules.js) | 送給模型的寫作規則與提示文字：追蹤系統提示與變量說明、主流程狀態提示、種族與胚胎設定、註冊、衣櫃、描述範本與日記寫作預設、紀錄摘要整理。 |
| [prompts/tool_definitions.js](../../scripts/prompts/tool_definitions.js) | 送給模型的工具說明：追蹤工具，以及原生工具呼叫的檢查清單、備裝與起始著衣提交工具。 |
| [fetus_tags.js](../../scripts/fetus_tags.js) | 胎兒特殊標記與標籤。 |
| [fetus_sprite.js](../../scripts/fetus_sprite.js) | 胎兒像素格點。 |
| [uterus_layout.js](../../scripts/uterus_layout.js) | 子宮畫板的位置與比例。 |
| [semen_capacity.js](../../scripts/semen_capacity.js) | 子宮當下的精液容量；子宮圖、精液圖環與引擎的溢出共用。 |
| [uterus_render.js](../../scripts/uterus_render.js) | 子宮畫板繪製。 |
| [belly_data.js](../../scripts/belly_data.js) | 孕體特寫的輪廓資料檔（`assets/belly/closeup-data.bin`）的編解碼與載入。資料由 `tools/build-belly-data.mjs` 從作者的輪廓烘出。 |
| [belly_layout.js](../../scripts/belly_layout.js) | 孕體特寫的取形與成圖：體型、罩杯、孕肚大小之間的混合，修補規則與手修的修正點。 |
| [belly_render.js](../../scripts/belly_render.js) | 孕體特寫的色表（各主題的單色、半彩、全彩）與上色。 |
| [belly_anim.js](../../scripts/belly_anim.js) | 孕體特寫的動畫：用位移搬靜止畫面，胎動、宮縮、需求類效果與事件。 |
| [belly_physique.js](../../scripts/belly_physique.js) | 孕體特寫的體格、骨架與肌肉線條。 |
| [belly_reference.js](../../scripts/belly_reference.js) | 體格底模的輪廓資料，由 `tools/build-physique.mjs` 產生。 |
| [belly_state.js](../../scripts/belly_state.js) | 追蹤器狀態換成孕體特寫的狀態。 |
| [lineage.js](../../scripts/lineage.js) | 家系資料圖。 |
| [lineage_view.js](../../scripts/lineage_view.js) | 家系聚焦視圖與寫實世界的人生階段判定。 |
| [race_icons.js](../../scripts/race_icons.js) | 種族圖示、衍生外框、混血拼色底，以及寫實世界人生階段圖示的 SVG。 |
| [calculator_ui.js](../../scripts/calculator_ui.js) | 計算器畫面的輸入與結果。 |
| [doc_viewer.js](../../scripts/doc_viewer.js) | 插件內的說明閱讀器，讀取隨插件安裝的 docs。 |

## 查一個數值時的路線

先從 [state.js](../../scripts/state.js)確認欄位預設值，再到 [tools.js](../../scripts/tools.js)找哪個工具會改它；若涉及時間，從 [applyTimeToCharacter](../../scripts/tools.js)追到該階段分支。機率與預覽看 [calculator.js](../../scripts/calculator.js)，種族係數看 [race_config.js](../../scripts/race_config.js)，畫面解釋則看 `index.js` 及對應的 render 模組。最後檢查 [tracker.js](../../scripts/tracker.js)是否把該欄位提供給模型；有些內部數值只參與程式計算。
