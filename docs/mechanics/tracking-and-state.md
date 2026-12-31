# 追蹤、API 與存檔

[返回機制索引](README.md)

## 角色從哪裡來

角色需先初始化／註冊；沒有已註冊角色時追蹤直接跳過。[runRegistry](../../scripts/registry.js)讀取指定目標、角色卡、世界書與既有資料，呼叫 API，再由 [applyRegistryResult](../../scripts/registry.js)寫入角色。目標名稱由呼叫端決定，不能靠模型輸出重新命名。技能初始化、衣櫃準備、日記補建是註冊流程中各自的子流程；不是每次追蹤都重新初始化。相關入口見 [registry.js](../../scripts/prompts/rules.js)。

每個聊天有獨立的 `chatState`，包含角色字典、累積時間、技能目錄、場景摘要、最後結果與快照。角色的 `profile` 再分成 `base`、`pregnant`、`experience`、`psychology`、`bio`、`metabolism`、`wardrobe` 等區塊；另有 `runtime` 儲存時間零頭與生理原值。[預設結構](../../scripts/state.js)中的角色字典使用無原型物件，避免特殊角色名碰到 JavaScript 內建屬性。

概覽階段進度直接讀取角色生理時鐘，與引擎共用門檻；各階段起算點、分母與單位見[階段進度核對](../v110-ui-stage-progress.md)。

## 一樓訊息的處理路徑

1. [runTracker](../../scripts/tracker.js)先從宿主載入聊天狀態與最新聊天視圖，並取得已註冊角色。
2. 自動輪詢確認宿主生成完成、Agent 提交完成、AI 訊息已穩定；啟用 MVU 額外分析時還會等其結束。Luker 多智能體安全模式預設要求手動分析。相同對話的失敗自動重試會暫停。
3. 對帳快照後逐樓處理。手動分析使用自己的尾樓重放路徑；自動分析從尚未處理的樓層繼續。[主迴圈](../../scripts/tracker.js)。
4. [buildTrackerPayload](../../scripts/tracker.js)組出角色卡、世界書或主流程上下文、近期訊息、已註冊角色、優先角色、精簡既有狀態、可用工具和功能開關。這是給模型看的投影，不是整份持久化資料。近期訊息裡，上一次實際送去分析的樓層以前的訊息會標上 `already_settled`，其餘的新訊息標上 `new_message`：已結算的只供理解前情，提示詞要求模型只為帶 `new_message` 的訊息結算時間、技能、衣著等（只靠「沒有 `already_settled`」辨認新訊息時，模型曾把最後一則也當成已結算），避免同一件事被算兩次（只記 skip 的使用者訊息不算已分析）。
5. [callOpenAICompatible](../../scripts/api.js)送往所選 OpenAI 相容端點，按設定套用 API 格式、超時、預設提示與 JSON 回覆模式。若 JSON 解析失敗，API 層有修正請求／重試路徑。
6. 回覆正規化後，[applyToolCallsResult](../../scripts/tools.js)按順序執行每個工具；呼叫順序會影響結果。它保存場景摘要、原始結果摘要和每步操作紀錄。
7. 處理完成後記錄對應訊息簽名與快照。若請求期間聊天被編輯或刪除，當次結果可被丟棄，交由下一輪重新對帳。[單樓處理](../../scripts/tracker.js)。

### 為甚麼有時候沒有追蹤

常見跳過條件包括空聊天、正在跑另一輪、沒有已註冊角色、宿主仍在生成、Agent 還沒提交、訊息尚未穩定、沒有新內容、MVU 額外解析未結束，以及同一聊天簽名上次已失敗。[門控集中在此](../../scripts/tracker.js)。輪詢還會辨識宿主無聲替換尾樓正文的情形，重新錨定簽名。手動分析可用於上次失敗的訊息。

`lastAttemptedSignature`、`lastProcessedSignature`、`lastFailedChatSignature` 的用途不同：發起過、成功處理過、整段聊天上次失敗。最後一項阻止聊天毫無變化時不停自動重送。[簽名建構](../../scripts/state.js)、[重試判定](../../scripts/tracker.js)。

## 工具呼叫是狀態邊界

模型只能選擇[公開工具定義](../../scripts/tools.js)中的名稱與參數。分派器再次處理角色名和參數；未知工具或未知角色會回報未套用。[applyToolCall](../../scripts/tools.js)在前後整理胚胎 ID、羊膜、胎位與供養扣分。多個工具不是交易：前一步已成功套用時，後一步跳過不會自動撤回前一步。工具結果及 `applied` 旗標會進操作紀錄。

[追蹤結果正規化](../../scripts/tracker.js)優先讀 `arguments`、`args`、`parameters`、`params` 或 `function.arguments`。都沒給時，也能讀與工具名同層的參數。例如 `{"name":"bsPassedTime","day":1}` 與 `{"name":"bsPassedTime","arguments":{"day":1}}` 等效。已有參數物件時不會再混入同層欄位。

主要工具分組：

| 類別 | 工具 |
| --- | --- |
| 時間與身體 | `bsPassedTime`、`bsUpdateCharacterStatus`、`bsAdjustMetabolism`、`bsReproductiveIntervention`、`bsPhysiology`（`state`／`derived`／`body`／`fetus`）、`bsSetCharacterPresence` |
| 生殖與分娩 | `bsAddSperm`、`bsDrainSperm`、`bsImplantEmbryo`、`bsAbortion`、`bsChildbirth`、`bsIncubateEgg`、`bsAssistFetalPosition`、`bsFetalEvent`（`treatment`／`eggTransition` 等）、`bsReproductiveCare`（含 `target=policy` 產前護理方針）、`bsReproductiveExam`、`bsWombReturn` |
| 記錄與描述 | `bsWriteDiary`、`bsRecordExperience`（`cognition` 含 `belief` 與 `psychology`、關係、`child`、`claim`、`companion`）、`bsSetDescription` |
| 技能與衣物 | `bsTrainSkill`（含 `define` 登記新技能）、`bsAddWardrobeItem`、`bsChangeOutfit`（含 `discardItemIds` 刪衣物） |
| 測試／診斷 | `bsDebugInjectPregnancy`、`bsDebugClearContainers`、`bsDebugSetGestationModifier`、`bsDebugSetProdromal`、`bsDebugSetFetalPosition`、`bsDebugSetGestationFluid`、`bsDebugSetAfterbirth` |

實際支援的名稱以[分派器](../../scripts/tools.js)為準；可送給追蹤模型的清單還會依設定及角色狀態過濾，見 [getTrackerToolDefinitions](../../scripts/tracker.js)。

這個投影有兩個容易踩到的邊界。世界書排除／白名單處理後，會重新建立只含書名與通過篩選條目的物件；宿主原物件的 `originalData` 可能仍有被排除的完整條目，不能整包傳給模型。[世界書投影](../../scripts/state.js)。角色狀態則遞迴省略 `null`、空字串、空陣列與空物件，但保留 `outfit.mainItemId=null`，因為它表示「衣著未記錄」。只有妊娠相關階段才傳 `pregnantDescription`。[狀態投影](../../scripts/tracker.js)、[妊娠欄位條件](../../scripts/tracker.js)。

1.7.3 起，主線與追蹤共用三層妊娠說明，依序提供共通規則、可見胚型及當輪相關情境。主線先過濾不可見狀態，再產生物種與妊娠摘要。多人同場時依事件所屬角色選取情境，追蹤端的手足記憶不送入主線。單人可見胎數達五胎時，主線可將重複資料合併為共有欄位與逐胎表格，行號只供本輪指認。

1.7.6 起，主線提示支援依 `payload.narrative_perspective` 切換**全知 GM（`gm`）**與**角色視角（`character`）**（[narrative_perspective.js](../../scripts/prompts/narrative_perspective.js)、[rules.js](../../scripts/prompts/rules.js)）：
- **`gm`（預設）**：保留既有隱藏胎防洩漏，並以四層規則區分 GM 客觀真相、角色私有認知（`profile.belief` 與跨週期永久滾動的 `cognitionRecords`）、公開說法（`paternityClaims`）與他人知情；若 `payload.pregnancy_companions` 存在，僅在 GM 模式輸出 `[有向伴侣知情范围（GM 参考）]`，限定特定伴侶對特定孕育者的知情狀態，不得跨角色遷移或推論胎數與生父；`belief.fetuses[*].embryoId` 內部編號不暴露給主線。
- **`character`**：在進入種族生理、標籤與妊娠共通規則之前先將 `existing_state` 投影為純主觀＋可感知體感（`perceivedBody`），徹底移除整個 `profile.lastExam`（不直接送 `checkup` 或 `truth`，避免未告知本人的秘診污染主觀；角色實際獲知內容改由本人 `belief`／`cognitionRecords` 呈現；GM、追蹤與玩家面板仍保留 `checkup` 與 `truth` 兩字串），同時移除真實 `pregnant.fetuses`、`fathers`、`embryoType`、未察覺孕期／假孕階段名、秘密步調狀態、`recent_operation_results`、有向伴侶表、離場角色私有認知／摘要／日記以及離場精方，避免透過主線狀態、種族指引、特殊標籤或深度 1 導演提示旁路劇透。
- 紀錄摘要整理器（`buildRecordNotesSystemPrompt`）嚴格規定認知摘要只讀同一角色的 `cognition` 原文，不可根據胎兒事件、`birth_logs` 或 GM 旁白補寫或糾正認知。

追蹤 payload 的 `pregnant.fetuses` 按胎提供 `size`（胎重分級）、`growth`（相對受孕潛力的發育遲緩）與 `supply`（供養狀況）。符合門檻才附標籤，待著床胚胎省略三欄。1.7.2 的卵胎生供養文字會提示在膜內等候或孵出後的子宮乳不足。器官種類、位置、共用及狀態另由 `placenta` 摘要提供。胎兒的 `row`、`lane`、`knockReadyAt`、`angleSeen`、`cephalopelvic` 和妊娠的 `familiarMinutes` 留在存檔。[每胎追蹤投影](../../scripts/tracker.js)、[標籤門檻](pregnancy-and-labor.md#追蹤標籤)。

**與變數系統隔離（1.1.7）**：插件注入給主流的 `<bs_biotracker>` 狀態段是一段 JSON，變數系統的模型會把它當成自己的變數。MVU 會另外送一次額外解析：送出前（提示詞就緒或設定就緒時）若正在進行 MVU 額外解析，就把整段拿掉。[隔離](../../index.js)。小白 X 變數 2.0 由主流模型在回覆裡寫 `<state>`，無法從主流請求拿掉，改由注入裡的說明防範：這段不是 MVU、小白 X 或任何變數系統的變數，不得輸出變數更新。酒館本身的變數只由腳本與巨集寫入，不受影響。送給追蹤模型的近期訊息先去掉 MVU 的 `<UpdateVariable>`，小白 X 的變數模組載入時也去掉 `<state>`（這個標籤太通用，有些卡拿來做狀態欄，所以只在小白 X 載入時處理）。[去掉更新區塊](../../scripts/variable_isolation.js)。

**主流模式的世界書（1.1.6）**：世界書傳輸模式只有主流與參考兩種。參考模式只送手動勾選的條目；主流模式送酒館這一刻觸發的條目，排除名單在這裡生效，舊版的「正常模式」讀設定時就改成主流模式。[模式](../../scripts/state.js)。主流模式追蹤請求的世界書依序取自三處。
- **主流快照**：攔截主流送出前的最終請求，原樣複製；它保留了 EJS、酒館助手／MVU、小白 X 等擴充處理後的樣子，插件不必認識任何一套生態。只收酒館正式生成的那一次請求，兩道條件都要滿足：在酒館生成期間（`GENERATION_STARTED` 開門，背景生成 quiet 與只算 token 的試算不開，生成結束或停止關門），而且請求本身的 `type` 是正式生成（`normal`、`swipe`、`regenerate`、`continue` 等；借酒館發的背景請求是 `quiet`，插件自己直接打 API 的沒有這個欄位）。收下一份就關門。資料庫的劇情推進與紀要召回在主流送出前跑、填表在回覆後跑，MVU 額外解析、總結類插件也各自發請求，這些都不會蓋掉快照（1.1.7）。插件自己發出的請求另外記下選項物件略過，追蹤期間不停止攔截，追蹤還沒跑完就送出下一句也不會漏抓。主流由酒館助手腳本代為生成的卡不經過酒館的生成流程，收不到快照，改走下面的宿主試算。[攔截](../../index.js)、[開關門](../../scripts/mainflow_capture_gate.js)、[自己的請求](../../scripts/own_requests.js)。快照是「產生這則回覆的那次請求」，有兩個缺口，由宿主試算這一刻的世界書補上：被排除條目的原文從快照刪掉（含 `<% %>` 或巨集的條目渲染後對不上原文，刪不掉，主控台會列出）；回覆裡才觸發、快照裡沒有的關鍵字條目，以純文字附在 `mainflow_new_worldinfo`，常駐條目與含模板語法的條目不補。比對都忽略空白差異，因為宿主合併深度注入時會改縮排與空行。[補快照](../../scripts/tracker.js)、[補漏](../../scripts/worldinfo_resolve.js)、[刪排除](../../scripts/worldinfo_resolve.js)。
- **宿主試算**：沒有快照時（重新整理或切換聊天後、文字補全），呼叫宿主的 `getWorldInfoPrompt` 試跑：聊天照宿主格式「名字: 內容」、新的在前，觸發完全由宿主依掃描深度、包含組、機率、遞迴與 EJS `@@` 裝飾器判斷，不推進黏著與冷卻。排除名單在宿主載入條目時就從候選拿掉。這條路的條目內容是原文，`<% %>` 不會渲染。[試算](../../scripts/worldinfo_resolve.js)。
- **插件自己比對關鍵字**：只在宿主沒有試算 API 時使用。只掃最近 2 則（條目自訂的掃描深度優先），次要關鍵字照宿主的四種邏輯，支援 `/正則/`；包含組、機率、黏著冷卻與遞迴不模擬。[後備比對](../../scripts/worldbook_match.js)。

衣櫃與技能是可關閉的擴充系統，由系統頁的 `着衣系统`、`技能系统` 開關決定（預設開啟）。開啟時即使全員衣著未記錄，衣櫃工具與資料也照送，模型可直接換裝；關閉著衣系統時不送衣櫃工具、衣櫃說明與 wardrobe／outfit，關閉技能系統時不送技能工具、技能圖鑑、技能基準、技能說明與角色與胎兒的技能天賦。模型即使呼叫已關閉系統的工具也不執行。[開關](../../scripts/state.js)、[工具過濾](../../scripts/tracker.js)、[狀態投影](../../scripts/tracker.js)。

### 生殖狀態與提示投影

- 待孵蛋的進度保存在產下者的 `profile.hatchingEggs`。追蹤用 `hatchingEggList` 提供可操作的蛋與待保育成員，代孵者不另存一份。失去的成員進 `profile.lostEggs`。[體外孵蛋](pregnancy-and-labor.md#體外孵蛋)
- 袋內育幼存在孩子自己的 `pouchCare`：出生分鐘、離袋天數、生母、現任照護者與各人累計。代育者不另存一份。可移交的幼體列在追蹤用的 `pouchChildList`，主線只收到袋裡有幾名與進度。[袋內育幼](pregnancy-and-labor.md#袋內育幼)
- 1.8.2 起，巢穴與設備存在聊天頂層的 `nests`，隨快照回溯。角色身邊的冷熱存在卵方 `profile` 或精方檔案的 `envHeat`，另記到期時間。感溫的內部抽樣值不送給模型。[環境與巢穴](../../scripts/environment.js)
- 1.8.3 起，純精方的日常資料存在 `sires[名字].profile`，隨快照回溯。卵方與雙身份的正本仍是 `characters[名字].profile`，雙身份不存兩份。程式一律從[人物入口](../../scripts/person.js)讀寫，不必判斷資料放在哪一邊。在場的純精方會把身材、狀態、衣著、認知與開著的心情送給模型；需求免疫時不送需求，離場時完整資料不送。
- `self_test` 說明世界設定。最近兩則非系統訊息提到驗孕時，主線才可能收到 `self_test_results`。結果不會自動寫進角色認知。[自行驗孕](reproductive-tracking.md#自行驗孕)

1.7.2 的追蹤模型會收到各可見胎的白話 `memories`，手足用角色已知的「第 N 胎」稱呼。每胎最多送 5 條；可見胎數 ≥ 5，每胎只送強度最高的 3 條。這只裁切這次送出的文字，存檔仍保留對人 3 格、自身與宮內環境 2 格。相殘危機出現時，`pregnant.broodCrisis` 只提示腹中幼體缺乳躁動。[胎兒記憶投影](../../scripts/tracker.js)、[相殘危機](pregnancy-and-labor.md#同胞相殘危機)。

每個角色的 `base.spermPool`（共池、卵門檻、隨機種子）與逐次接觸 `base.spermContacts` 保存在角色狀態；其中 `spermPool.segment` 是連續段的錨點、凍結來源、係數與首穿資料，存檔重載後從原段續算。建立追蹤 payload 與主流程提示時，深複製後刪除**整個池**及接觸歷史；匯總精源只保留敘事白名單，胎兒的公開審計只留顯示分鐘，孩子的受孕審計從日常提示省略。這項投影不修改保存中的池。[投影](../../scripts/tracker.js)。

妊娠、產兆前驅及產程中，只要仍有已著床胎兒，追蹤與全知主線就會附上 `pregnant.burden`，未顯懷時也一樣。角色視角只在 `perceivedBody.burden` 描述可感知的行動負擔，不揭露原因。這是由內部 `fetalEnergyDrain` 轉成的行動與體力拖累文字。[提示投影](../../scripts/tracker.js)、[孕期拖累](pregnancy-and-labor.md#孕期拖累)。

1.8.1 起，獨立肛門的脫肛、肛裂與支撐、休養期限存在 `profile.base`。提示投影移除原始數值與期限，有症狀才把分級與體感文字放在 `base.analProlapse`。卵方的 `experience.analVirginity` 只有生殖器細節開著、肛門獨立時才送出；純精方經歷存在聊天頂層的 `sires`，與卵方一起隨快照回溯，初次未記錄就省略。見[精方檔案](registration.md#精方檔案)、[狀態投影](../../scripts/tracker.js)。

追蹤與主線提示的 `children` 逐筆保留原順序，工具可照這個順序用 `childIndex`。常駐欄位限 `name`、`gender`、`age`、`race`、`bloodline`、`derivedType`、`fathers`、`selectedFather`、`paternityClaims`、`ovumFusion`、`provider`、`identicalGroup`、`tags`、`registeredAs`。有出生紀錄時加一行 `birthNote`，例如「早產手術產，2 胞胎中第 2 個出生」。詳細出生紀錄、孕期紀錄、胎兒記憶、天賦及父方細節用於[從子女紀錄註冊](registration.md#從子女紀錄註冊)，系統編號等內部欄位留在狀態中。[子女投影](../../scripts/tracker.js)、[出生概況](../../scripts/tools.js)。

胎兒事件造成器官受損時，`pregnant.fetalEvents` 裡的該筆紀錄加 `organs`，以器官 ID 對應實際完整度扣減（負值）。追蹤提示的事件窗口省略這個數值表。[事件結算](../../scripts/tools.js)、[事件窗口](../../scripts/fetal_health.js)。

### 主線看到的是文字，追蹤模型看到的是數字

追蹤模型要算增減（`bsUpdateCharacterStatus` 給的是增減量），所以它那份狀態照舊是數字。寫劇情的主線模型看裸數字讀不出輕重，例如宮壓 40 是輕是重要看上限，而上限又隨孕程改變。所以從 1.5.3 起，主線那份把數值照各自的上限換成文字，用不到的數值直接拿掉（只改送出的那份，不碰存檔）。[narrateStateNumbers](../../scripts/tracker.js)。

| 欄位 | 主線看到的 |
|---|---|
| 活力 | 虛脫、筋疲力盡、疲憊、尚有精神、精力充沛（照活力上限） |
| 情壓 | 放鬆、平穩、緊繃、焦慮不安、瀕臨崩潰（初始值是上限一半，算平穩） |
| 性欲 | 平靜、微有欲念、情動、欲火難耐、到了頂點 |
| 宮壓 | 鬆弛、偶爾發緊、明顯發緊、緊繃發硬（宮壓危機）、劇烈緊縮（宮壓危機）；產兆與產程中改寫宮縮強弱 |
| 代謝需求 | 低／中／高／滿／爆，與通知同一套字；沒有的不列 |
| 體內精液的量 | 殘留少許、一些、不少、大量 |
| 羊膜 | 完好、變薄、很薄、已破 |
| 孕肚大小 | 平坦、微隆、明顯隆起、渾圓、足月大小、碩大、巨大 |
| 胎兒個頭、母胎親密度 | 偏小／適中／偏大；親近、略親、一般、疏離、排斥 |
| 用力疲勞 | 還有餘力、疲憊、力竭 |
| 生效中的藥 | 「避孕药（剩 29 天）」這種文字（追蹤模型也一樣，1.5.4） |

拿掉的：卵子品質、這一輪的卵子品質、週期長度係數、胎兒的卵子品質、可受精卵數、受精天數、季內輪數、活力與情壓的等級數字（已有文字）、有文字版的胎位角度、有效孕日。留下的數字是讀得懂的：階段第幾天、年齡、孕齡天數、經歷次數、血統比例。

### 追蹤請求的順序與提示快取

DeepSeek、Gemini 等服務會自動快取「從開頭起完全相同」的提示內容，命中的部分計價便宜得多。所以追蹤請求的順序是刻意排的（1.5.4）：系統提示詞只放同一個聊天裡不變的規則（今天的日期、優先角色的名字改放 payload），payload 先放工具定義、設定、藥物名錄、曆法本身與角色卡，接著是會隨關鍵字變的世界書，最後才是在場精方、角色狀態、今天（`calendar_today`）與最近對話。連續兩輪之間從開頭起相同的部分約 97%。角色卡的描述與世界書只送一份。[buildTrackerPayload](../../scripts/tracker.js)。

## 快照與宿主保存

1.8.3 將存檔結構從 v28 升到 v29，聊天、停用的身體檔與每一層快照一併處理：

| 資料 | 升級後 |
|---|---|
| 身材 | 補上體格、骨架 50、肌肉量 50。卵方補女體格，純精方補男體格。已有的體重、胸、臀不動，不看活力推算。 |
| 長期變化 | 當作還沒用過，升級當季就能記一次。`bodyChangedAtAge` 保留但不再使用。 |
| 心理 | 換成[繁育心情](reproductive-tracking.md#舊存檔)，舊推演內容留在 `psychology.legacy`。 |
| 純精方 | 補上自己的 `profile`，代謝需求預設免疫。 |
| 雙身份 | 以卵方那份為準，精方檔只留精方專屬欄位。 |

遷移是單向的。1.8.2 不認得 v29 的欄位，升級後不要再用舊版開啟；要退回請還原升級前的備份。

1.8.2 將存檔結構從 v27 升到 v28，聊天、停用的身體檔與快照各自按當時的時間處理：甲殼族與蚊族改成新名、衣物換成新四維、待孵蛋照舊倍率結算到當下，袋內幼體改成逐名計時。已懷上的胎兒保留原性別，修格斯與伊斯族的舊胎保留原胚型與孕速。1.8.1 不認得 v28 的衣物欄位，會改回預設檔位，所以升級後不要再用舊版開啟。

[存檔遷移](../../scripts/state_migration.js)從 v26 升到 v27 時，聊天與快照各自按當時的時間補上舊蛋計時。已懷上的受影響胎兒保留 `legacyEggSpeed`，已知性別不改回「未定」。沉睡胚胎醒來著床後才用新孕速，手動設定的母體孕速保持原值。

1.7.2 的存檔會記住這些妊娠資料，讀檔後接著原本的進度結算。

| 欄位 | 保存內容 |
|---|---|
| 胎兒 `row`、`lane` | 子宮內的排與層內格位；舊存檔首次推進時補齊。 |
| `pregnant.uterineMilk` | 供乳結算進度 `settledTo`、每胎供需比 `ratios`、敲壁六小時限額 `window`、相殘危機 `crisis`。 |
| `pregnant.inletContest`、`pregnant.membraneWear` | 已結算的入盆爭奪與卵膜磨損節點，避免同一輪重擲或重扣。 |
| `pregnant.pregnancyKey`、孩子的 `birthPregnancy` | 同一次妊娠的識別，用於對應手足記憶。 |
| 孩子的 `birth.membrane`、`birth.yolkReserve` | 出生時的卵膜狀況與剩餘卵黃。 |

1.7.6 另存 `couvade`（伴孕反應的伴侶紀錄、固定抽值、還在的反應、命名與導演冷卻）與 `pregnancyViews`（跨人懷孕認知與各方向歷史，[pregnancy_views.js](../../scripts/pregnancy_views.js)）；舊快照沒有這兩欄，還原後視為沒有紀錄。於介面註銷角色（或刪除未兼具卵方身分的精方）時，寫入註銷快照前會一併移除與該角色姓名完全相符的 `pregnancyViews`（持有人或對象）及 `couvade`（配對、反應、風味與暫存），避免同名新角色繼承舊人私密認知；既有歷史快照不被刪改仍可回滾，且若存檔落盤失敗會完整回復原狀態（[index.js](../../index.js)）。

快照與聊天訊息邊界綁定。回頭編輯訊息後，[對帳邏輯](../../scripts/tracker.js)會尋找仍吻合的最近快照，將狀態還原到該邊界再往前處理；不能假設會從最早一則訊息完整重跑。快照以差量為主，定期或差量過大時改存完整內容，修剪時保留可還原的基底。[快照記錄／還原](../../scripts/state.js)、[匹配](../../scripts/state.js)。

SillyTavern 的聊天狀態在擴充設定內，另存一份在聊天檔的 metadata（`chat_metadata.bs_biotracker`，含全部快照），匯出、匯入、改名與分支都帶著走；TauriTavern／Luker 使用每聊天的宿主 sidecar，存檔時同樣另寫一份進聊天檔 metadata：它們的聊天旁存檔不會跟著匯出（Luker 的匯出只帶標頭、`chat_metadata` 與訊息；TT 的聊天旁存檔按穩定 ID 放在聊天資料夾旁），開聊天時聊天旁讀不到資料（匯入後拿到新 ID）就改用聊天檔那份，平常仍以聊天旁為準。[寫入 metadata](../../scripts/host.js)。SillyTavern 開聊天時，擴充設定裡沒有這個聊天的狀態（例如重新匯入後聊天 ID 變了），或聊天檔那份的存檔版本較新，就採用聊天檔那份；快照照常依訊息內容對帳，所以分支會停在分支點。寫入聊天檔時只寫當下開著的聊天，排程到寫入之間換了聊天就不寫；還沒讀過聊天檔的空狀態不寫，免得蓋掉匯入的進度。[讀聊天檔](../../scripts/host.js)、[採用條件](../../scripts/state.js)。TauriTavern 剛開的聊天在穩定 ID 解析出來前，暫時用聊天檔名當 key；解析出來時，檔名 key 下已寫的狀態搬到穩定 ID 那份（穩定 ID 已有資料就不蓋）。註冊等 API 回來後重新取一次當前聊天的狀態再寫入，等待期間切到別的聊天就不寫、回報要回原聊天重註冊。[搬 key](../../scripts/state.js)、[註冊寫入](../../scripts/registry.js)。載入前避免把空狀態覆寫尚未水合的資料，保存會合併／延遲，必要時立即 flush。[宿主載入](../../scripts/host.js)、[延遲保存](../../scripts/host.js)、[立即保存](../../scripts/host.js)。

**存檔時機與多分頁（1.1.5）**：宿主把插件資料整份寫回，舊做法有兩個丟資料的情況，三個宿主都重現過：
- **存完很快就重新整理**：SillyTavern 的設定存檔有約 1 秒延遲，送出前還要先壓縮整份設定；頁面在這之前刷新，資料就沒寫進去。離開確認框跳出時頁面腳本是暫停的，補存也送不出去。現在插件只合併 0.05 秒內的連續存檔，隨即呼叫宿主的立即存檔並依序送出；TauriTavern／Luker 的聊天旁檔案延遲同樣是 0.05 秒。仍有存檔沒寫完時關閉或刷新，會跳確認框，讓正在傳的請求傳完。[設定存檔排程](../../scripts/state.js)、[離開前防護](../../index.js)。
- **舊分頁蓋掉新資料**：每個聊天狀態帶存檔版本號 `saveRevision`，最新版本記在同源分頁共享的 `localStorage`；內容真的變了才領新號，載入時的例行存檔不搶號。存檔前，記憶體裡比別的分頁舊、而且自己沒改過的聊天先從宿主讀回，不拿舊副本覆蓋；這個分頁剛有改動的則以它為準；輪詢自己記的暫存欄位（等 AI 正文穩定用的 `pendingAssistantSignature`、`pendingAssistantUpdatedAt`），以及打開聊天組主線提示時補寫的症狀風味標記（`symptomFlavorIdentity`、`symptomFlavorBand`、`symptomFlavorFetalRaces`，1.7.6 起）都不算改動，閒著的分頁不會因此拿舊副本強制蓋掉別的分頁的追蹤結果。每輪追蹤開始前，當前聊天若過期又沒改過也先讀回。[暫存欄位](../../scripts/state.js)。存檔寫完後用 `BroadcastChannel` 通知其他分頁讀回並重繪。只涵蓋同一個瀏覽器的分頁，跨裝置（手機與電腦）不共享 `localStorage`，管不到。[版本號](../../scripts/save_sync.js)、[領號](../../scripts/state.js)、[讀回](../../scripts/state.js)。

**聊天鍵（1.7.6）**：SillyTavern 與 Luker 的聊天狀態以「角色卡 avatar 檔名／聊天檔名」為鍵，群組聊天用 `group/聊天檔名`；檔名只在同一張卡內唯一，所以不同卡的同名聊天各有一格。TauriTavern 仍用穩定 ID，只有穩定 ID 的快取與解析出來前的暫時鍵帶歸屬。訊息簽名與送給模型的 `chat_id` 不含歸屬，升級或角色卡改名不會讓已處理的訊息重新追蹤。[組鍵](../../scripts/host.js)。SillyTavern 的舊鍵只有檔名，打開聊天時才搬：舊格的快照要有一個對得上這個聊天的訊息（整段摘要或邊界訊息），對不上就視為別張卡的同名聊天、原樣保留。[搬舊鍵](../../scripts/state.js)。

**改名**：聊天改名時把舊鍵搬到新鍵，新鍵已有較新的版本就只清舊鍵。角色卡改名時先讓新舊鍵指向同一份，等宿主切到新卡名後才清舊鍵。[改名](../../scripts/state.js)。

刪除聊天時，宿主的刪除事件帶著被刪聊天的名稱（SillyTavern 傳檔名字串，其他宿主可能包成物件），但不含是哪張卡；插件向宿主查詢同名各格的聊天檔是否還在，只清檔案已經不在的那格，查不到就保留。認不出是哪個聊天就什麼都不清，不會牽連目前開著的聊天。[刪除事件解析](../../scripts/host.js)、[查證](../../scripts/state.js)。

樓層快照的 `runtime` 只保存兩類：孕期的孕前原值（`runtime.originalPregnancyBio`），回溯後分娩才能還原正確的承載耐受、分娩難度與孕速；以及時間零頭（不滿一小時、一天、一週的分鐘：`hourCarryMinutes`、`dayCarryMinutes`、`lifestyleWeekCarryMinutes`）。追蹤每一輪開始都從最近的快照還原狀態，1.1.7 以前零頭不進快照、每輪歸零，每輪推進短於一小時、一天、一週時永遠湊不滿，按小時、天、週結算的事（產程胎動、停滯、快速通道、每小時代謝與冷卻重置、每日恢復與跨日提醒、每週生活習慣等）都不會發生；現在零頭跟著快照走，回溯到某一樓也還原到那一樓的零頭。舊快照沒有零頭，從 0 開始。

聊天狀態帶有存檔結構版本 `schemaVersion`（1.0.5 以前的存檔沒有此欄位，視為 1）。讀取時若版本較舊，會逐版遷移角色資料與每一層樓層快照，完成後寫回。v2（1.0.6）把仍等於舊內置值的承載耐受換成新內置值（自訂過的不動），並為不在產後恢復的角色按新公式重算恢復天數。v3（1.0.7）補上延產次數、延產到期日與子宮乏力級數，舊存檔一律從「沒延產過、沒有乏力」開始。v8（1.1.5）把角色描述從「欄名|內容;;」字串改成帶時間戳的陣列，見[角色系統](character-systems.md#衣櫃服裝和描述)。v11（1.2.3）把經期倍率仍等於舊內建值的長週期、季節性物種角色換成新倍率、乏情天數與每季輪數（百科或手動改過的不動），正處於活動週期某一期中間的，已過天數按新舊倍率等比縮放。v15（1.3.1）補上身材（體重 50、胸 40、臀 50；母體傾向與胸臀增長傾向按名字固定抽樣，主檔與樓層快照一致）與身材錨點（當下年齡），進行中、沒設產前護理的妊娠補成一般，見[母胎分配與孕期身體](pregnancy-and-labor.md#母胎分配與孕期身體)。v26（1.7.6）清掉擴容並把超過 150 的需求夾回、換症狀風味編號，另替進行中的怪魚類孕程記下原本的胚型與生長方式，讓那一胎照舊規則走完；變速的欄位缺值等同 1，不另補。[v2→v3](../../scripts/state_migration.js)。[遷移入口](../../scripts/state.js)、[v1→v2](../../scripts/state_migration.js)。


v4（v1.1.0）遷移關係名單、舊損失歸入流產、單側心理與子女選定身份，也保留原資料備查。認知、接觸來源、抽樣与來源去重隨角色快照還原；詳見[生殖認知與避孕](reproductive-tracking.md)。

v5（v1.1.2）依種族補上血統比例。[v4→v5](../../scripts/state_migration.js)。v6（v1.1.3）把既有聊天與樓層快照標記為已處理卡片技能種子，升級後不會突然新增技能。v7（v1.1.4）把存下的種族字串與血統比例的鍵改寫成新名稱（百足姬→百足氏、獸人→歐克等），繁體或混寫的內建名稱一併收斂成規範字形；只認種族欄位，人名不動，查不到的自訂種族原樣保留。[v6→v7](../../scripts/state_migration.js)。
