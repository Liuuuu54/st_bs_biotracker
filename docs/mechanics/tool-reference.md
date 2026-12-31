# 全部工具參考

[返回機制索引](README.md) · [服裝與技能細節](wardrobe-and-skills.md)

本頁按[公開工具定義](../../scripts/prompts/tool_definitions.js)與[實際分派器](../../scripts/tools.js)逐項核對。`female` 是已註冊角色名稱，需要指定卵方時填寫，體外孵蛋改用蛋的 ID。1.8.3 起，`bsUpdateCharacterStatus`、`bsAdjustMetabolism`、`bsWriteDiary`、`bsAddWardrobeItem`、`bsChangeOutfit` 與 `bsTrainSkill` 也接受純精方，改用 `male` 指名，與 `female` 二選一；未知角色會拒絕。`applied=false` 表示該次呼叫未完成其預定變更。多個工具依回覆順序執行，不會整批回滾。[結果紀錄](../../scripts/tools.js)。

下表的「必填」依模型可見的 schema；實作仍會再次檢查有效值。`bsDebug*` 有分派實作，但不在公開 `TOOL_DEFINITIONS` 中；它們由 UI 診斷功能呼叫。[UI 入口](../../index.js)。

## 時間與基本狀態

| 工具 | 參數 | 成功效果與拒絕條件 |
| --- | --- | --- |
| [`bsPassedTime`](../../scripts/tools.js) | `minute`、`hour`、`day`、`week`、`month`、`year`，至少一個正數。 | 單位相加，月=30 日、年=365 日（設了[對話曆法](settings-and-encyclopedia.md#對話曆法)時照曆法的月、年長度），推進**整個聊天所有角色**，並增加 `minutesPassed`。沒有正時間則拒絕；胎內回歸且承載者仍在的角色凍結。生殖（週期、受精、著床）以連續事件積分，回傳 `conceptionEvents`（`atMinute` 是真實時刻，`minute` 向上取整顯示），不要求整數分鐘、不設單次上限；其他系統照段批次處理，不承諾完整狀態拆時全等。時間零頭和各階段規則見[時間機制](cycles-and-conception.md#時間怎樣推進)及[精源與受精](cycles-and-conception.md#精源與受精)。 |
| [`bsUpdateCharacterStatus`](../../scripts/tools.js) | 必填 `female`、`options`；可傳 `vitality`、`psyStress`、`libido`、`uterinePressure`，以及布林 `orgasm`、冷熱 `envHeat`（1.8.2，`cool/mild/hot/season`）。精方改用 `male` 指名，1.8.3 起可給宮壓以外的各項。 | 四項都是**增減量**，受各自上限限制。`orgasm=true` 表示劇情中高潮：系統把性欲推到上限、走高潮排卵結算，結束後性欲歸零；冷卻中或不排卵的物種也歸零，不會停在上限。活力會連動代謝，性欲連動乳意，達上限時可能高潮排卵（額外排卵傾向的每一顆按當前活力占比排出；每週期黃體期前、黃體期各一次），宮壓可磨損羊膜並更新風險。空 `options` 在實作中仍會回報套用，但沒有數值變化。 |
| [`bsSetCharacterPresence`](../../scripts/tools.js) | 必填 `female`、明示布林 `isPresent`。 | 寫入 `base.isHere`；離場後追蹤 payload 預設不送完整狀態，部分在場代謝略過。設回在場也會解除 `wombReturnHost` 凍結；省略布林值會拒絕。`female` 查不到卵方但有同名[精方檔案](registration.md#精方檔案)時改切精方的在場。 |
| [`bsReproductiveIntervention`](../../scripts/tools.js) | 必填 `female`（已註冊的卵方，或精方檔案的名字）；`drug`（藥物名錄的藥名）或 `effect`（`phase/emergency/pill/regulate/ovulation/fertility/twinning/chimera/amnion/ovumBond/aphrodisiac/cleanse/abortifacient/induce/gain/lose`）；`stop: true` 是停藥，配 `drug`（藥名）或 `effect` 提早結束生效中的那一筆，不算藥、開關不擋，`phase` 另給 `stage`；可傳 `strength`（`light/normal/strong`，省略為 normal）與 `days` 或 `hours`。 | 1.5.3 起取代 `bsSetMenstrualPhases` 與 `bsAbortion` 的事後避孕。有藥單時按藥名給藥。可直接切換階段，單給 `effect=emergency` 會從藥單選最可靠的事後藥。藥單沒有對應效果就不能用避孕藥或事後藥，兩者不分強度；各效果見[藥物名錄](settings-and-encyclopedia.md#藥物名錄)。`phase` 只接受卵泡、排卵、黃體、月經、乏情、產後恢復、假孕，階段天數歸零並調整排卵冷卻（切到排卵期或乏情期重新允許高潮排卵，切到黃體期吃到黃體期那一次刷新），已有胚胎、受精進度、真妊娠、回歸期、產兆或產程時拒絕；`emergency` 的成功率見[生殖認知與避孕](reproductive-tracking.md)。`phase`、`emergency` 立即生效，持續效果存進服藥者的 `reproEffects` 到期為止。「生殖藥物」關掉時仍可切換階段、停藥及使用藥單已有的事後避孕；寫實世界不提供助孕、促分裂、促嵌合；`amnion` 為[保胎](pregnancy-and-labor.md#供給倍率與保胎)，寫實世界也可用。`gain`／`lose` 為[增重／減重](character-systems.md#身材與體重藥)，預設 30 天，推進時間時改變 `base.build`，孕期依母胎分配也會改變胎重。劇情寫到她服用減重藥時，即使她尚未察覺懷孕，也照常記用藥。胎歸冷凍期間拒絕。1.5.4 起藥不分男女：避孕、助孕（強精）、催情也作用在精方，其餘效果對精方沒有作用。 |

## 精源、受孕與分娩

代孕／注卵（`bsImplantEmbryo`）、延產（`bsExtendPregnancy`）、胎歸（`bsWombReturn`）可在百科「基準」頁個別關閉；關閉時不提供給追蹤模型。

| 工具 | 參數 | 成功效果與拒絕條件 |
| --- | --- | --- |
| [`bsAddSperm`](../../scripts/tools.js) | 必填 `female/male/race/action/amount`；`action=insert/deposit/withdraw/external`（`external` 只需 `male`），可傳 bool `hasCondom`；insert 另可傳 `maleBodySize`（精方個體體型）與 bool `femaleAltForm`、`maleAltForm`、`sizeBridge`。`vigor`（`gentle`／`normal`／`rough`）三種行動都可傳，`minutes` 只給 deposit／withdraw。 | `male` 是沒有精方檔的已註冊卵方時（1.6.5）：在融卵藥效中走貼合與卵液，沒吃藥就拒絕，見[百合妊娠](cycles-and-conception.md#百合妊娠)。`external`（1.8.3）記精方射在體外：只扣他的存量，不受孕、不留殘精。insert／withdraw 的量為 0；deposit 必須來源相同且已插入，量須正數。insert 預設未戴套，deposit 省略時承接、明示時更新。量超容量必失敗，否則抽可靠度；成功全擋，失敗全進。每次有效 deposit 有來源時間，重試不重抽，不清旧殘留。受精留待時間推進。insert 結算體型契合（見[物種體型](settings-and-encyclopedia.md#物種體型)）；劍明顯比鞘大時，插入與抽送的時長、激烈程度會加重宮脫或獨立肛門的脫肛（見[劍比鞘大的宮脫](reproductive-tracking.md#劍比鞘大的宮脫)）。`male` 是已註冊卵方（扶她）或[精方檔案](registration.md#精方檔案)時，種族、血脈、衍生類型與體型以檔案為準，傳入的 `race` 不同時照檔案記錄並提示；檔案沒填體型才用 `maleBodySize`；精子品質也由檔案帶入並記在精液紀錄上。insert 與內射同時更新卵方的[性愛紀錄與契合度](settings-and-encyclopedia.md#性愛紀錄與契合度)。1.8.1 起，成功的 insert／deposit 另依實際通道記錄精方初次、最近對象與卵方肛門初次，見[精方檔案](registration.md#精方檔案)。 |
| [`bsDrainSperm`](../../scripts/tools.js) | 必填 `female`、正數 `amount`；選填 `mode=drain/store/release/transfer`（預設 drain）、`male`（只給 store／release／transfer）、`to`（只給 transfer）。 | `store` 把子宮裡的按比例收進儲精囊、`release` 從儲精囊放回輸卵管，給 `male` 只動那位精方的，只給有儲精能力的角色，孕中期起封住（見[儲精囊](cycles-and-conception.md#儲精囊)）。`transfer`（1.6.5）把她子宮裡的搬進 `to` 那一位體內，身份不變、父親仍是原精方（見[精液轉移](cycles-and-conception.md#精液轉移)）。以下是 drain：`amount` 是絕對嘗試量，不暗乘體型、不推進時間。沿當下比例連續減少各筆殘留，品質阻力為 ×品質^-0.25；不逐筆取整、不封頂嘗試量，同一時刻無中間變化時，拆多次與合計量一次等效（含混合品質）。全清所需量為 `Σ殘量×品質^0.25`，回覆寫明剩多少、哪些來源難洗。清空只消除未來該批精源的受孕機會，不撤銷既有胚胎。詳見[排出機制](cycles-and-conception.md#沉積容量與主動排出)。零、負數或非有限值拒絕。 |
| [`bsImplantEmbryo`](../../scripts/tools.js) | 必填 `female`、`provider`；可傳 `fathers`、`count`（1–50）、`race`、`fatherRace`、`hostFetusIndex`、`sleepDays`（1–3650）、`wakeOnTransform`。 | 建立外源、**尚未著床**的胚胎；`provider` 必須異於承載者，給了 `hostFetusIndex` 時可以是承載者自己。`hostFetusIndex`（從 0 起、按可見順序）把胚胎植入腹中那一胎體內，成為它的孕中孕，限制同孕期追加；宿主五種胚型都可以，卵生、卵胎生、胎轉卵生宿主的內胎封在宿主裡、隨宿主娩出（1.5.2）。`count` 是有效胎兒卡數，不是伴生卵枚數。孕期追加只允許胚前期、孕早期有已著床胎且異期窗口未關閉；回歸期拒絕。`sleepDays`（1.6.4）讓胚體先潛伏那麼多天才著床，任何階段都能種，不能與 `hostFetusIndex` 同用，世界關閉滯育時拒絕；`wakeOnTransform`（1.6.5）要她正在衍生轉化，胚體睡到轉化完成那一刻才著床，`provider` 可以是她本人（她自己的卵），與 `sleepDays` 二擇一（見[胚胎滯育](cycles-and-conception.md#胚胎滯育)）。供體歸屬與種族細節見[特殊流程](special-cases.md#外源胚胎植入)。 |
| [`bsAbortion`](../../scripts/tools.js) | 必填 `female`；可傳 `purpose=termination/miscarriage`（省略為 termination）、`fetusIndex`、`force`。 | 只處理已成立的妊娠，結果確定、不擲骰：用在手術或正文已確認流掉。事後避孕改走 `bsReproductiveIntervention` 的 `effect=emergency`；吃藥、草藥、法術這類結果不確定的墮胎走名錄裡的墮胎藥。確定結果分別累計人工終止／自然流產，著床前不计损失；減胎未結束整次妊娠時不计整次損失。 |
| [`bsExtendPregnancy`](../../scripts/tools.js) | 必填 `female`、`action=extend/induce`、`reason`。 | `extend`：在逾期，或由逾期／延產期進入的產兆前驅延產，每次延 28 天，終點超過 52 週的那幾次子宮乏力 +1；已破水、已進產程時拒絕。`induce`：只在延產期，立即進入產兆前驅。 |
| [`bsWombReturn`](../../scripts/tools.js) | 必填 `female`、`returner`；可傳 `returnerRace`、非負 `hours`。 | 清空承載者原有子宮內容、建立回歸胎並按小時過渡；已註冊回歸者凍結。只可在月經階段／無經期使用，不可自我回歸或重複回歸。詳見[胎內回歸](special-cases.md#胎內回歸)。 |
| [`bsChildbirth`](../../scripts/tools.js) | 必填 `female`；可傳 `mode`（`surgical` 預設、`natural`）。 | 將剩餘已著床胎兒轉為 `children`，結束妊娠並進產後恢復；直接呼叫記為手術產（剖腹、手術取胎、急救），胚前期起任何妊娠階段都能用，不必等發動；自然走完產程則記自然產。`mode=natural` 用來同步劇情搶在第二產程前寫出的自然分娩，記為自然產；胚前期、孕早期、孕中期拒絕自然產。沒有已著床胎兒或未進入妊娠／產兆／產程時拒絕。 |
| [`bsAssistFetalPosition`](../../scripts/tools.js) | 必填 `female`、`action`，可傳 `fetusIndex`、`targetAngle`、`backSide`、`actor`。`sibling` 另有 `otherFetusIndex`、`interaction`。 | `rotate` 轉角／胎背或解肩難產，`lift` 托高，`descend` 推低，`rupture` 破膜，`extract` 助產取出先露胎，`push`／`rest` 明確指定產婦一直用力或休息；下降與娩出不指定時由系統自動輪替，見[推／休](pregnancy-and-labor.md#推休)。`tighten` 只演假宮縮，適用於胎量夠大（人類型約孕 20 週）至延產期。`sibling`、`knock`、`devour` 的條件見下。未指定索引時，單胎操作預設選領頭胎；索引按可見胎從 0 起算。`actor=fetus` 不耗母體活力，但不能自行 `extract` 或解自己的肩難產。階段、胎位、體力、宮壓不符會拒絕。[胎位與羊膜](pregnancy-and-labor.md#胎位羊膜與宮壓)、[假宮縮](pregnancy-and-labor.md#假宮縮與察覺分娩)。 |
| [`bsFetalEvent`](../../scripts/tools.js) | 必填 `female`、`content`；除了給 `routineId` 補寫（1.6.2）以外，`time`、`kind`、`change`（`slight/significant/severe` 加 `_increase`／`_decrease`，只看程度）也必填；可傳 `fetusIndex`、`pin`。 | `bonding` 母胎親近、`estrangement` 母胎疏離改親近度；傷害（`substance`、`trauma`、`overexertion`、`illness`、`curse`、`other_harm`）與照料（`medicine`、`treatment` 直接治療、`rest`、`blessing`、`other_care`）改胎兒健康；`eggTransition` 影響胎轉卵生的轉卵傾向，不加減健康（1.7.6 改名，舊的 `checkup`、`shell` 照收；純檢查用 `bsReproductiveExam`），外傷與過勞另加宮壓。省略 `fetusIndex` 時傷害與照料作用於全部已著床胎、親和作用於隨機一胎。同日同胎同 kind 只結算一次，親和與照料 7 天內遞減、每天有上限；每次都記進事件堆。沒有已著床胎時拒絕。給 `routineId` 時是補寫鏡頭外事件：只取 `content`，其餘照那一條、不另結算，見[產前護理](pregnancy-and-labor.md#產前護理)。見[胎兒事件](pregnancy-and-labor.md#胎兒事件)。 |

`bsReproductiveCare`（1.7.6）：必填 `female`、`time`、`target`（`policy/prolapse/analProlapse/fluid/placenta/core/shell/amnion/cervix`）、`operation`、`content`，多數對象另需 `degree`（`slight/significant/severe`），可傳 `fetusIndex`、`hours`、`independentCause`、`pin`。只處理直接作用在器官上的事；除宮脫、脫肛的下述例外，不屬於該對象的參數、未知胎兒、階段不符都會拒絕。幅度、上限與去重見[生殖處置](pregnancy-and-labor.md#生殖處置)。`analProlapse`（1.8.1 起）沿用 `prolapse` 的六種操作，兩者都不需要 `degree` 或 `fetusIndex`，只有 `support` 用得到 `hours`；多帶的會忽略、照常結算，只有 `strain_*` 的輕重與 `degree` 矛盾時拒絕；共用開口轉入 `prolapse` 結算。`target=policy` 設定護理方針，`operation` 為 `abusive/neglect/normal/attentive/devoted/reset`，見[產前護理](pregnancy-and-labor.md#產前護理)。

`bsReproductiveExam`（1.7.6）：必填 `female`、`time`、`checkup`、`truth`。記最近一次生殖或產前檢查，沒懷孕、假孕也能用；不改身體、健康或認知。見[目前的認知](reproductive-tracking.md#目前的認知176)。

`bsPhysiology`（1.7.6）：必填 `female`、`action`、`time`、`content`。`state` 是身體步調、`derived` 衍生轉化、`body` 母體或精方性轉、`fetus` 胎兒性轉；各自的參數與下方 `bsRecordExperience` 的 `physiology`、`transform` 相同，不能混用。模型只看得到這個入口，舊的呼叫仍照收、結果相同。「衍生轉化」「身體轉化」關掉時，對應的動作不送也不執行。

1.8.3 起，`body` 可同時給轉化後的 `physique`、`frame`、`bodySize`、`build`、`muscle`、`bust`、`hip`，寫的是變成多少，不是增減量；只變體格、器官沒變時省略 `body` 參數。轉化不受長期身材變化的季度限制。

`bsAssistFetalPosition` 的宮內互動：

- **`sibling`**：`fetusIndex` 是發起者，`otherFetusIndex` 是對象。兩胎必須直接相鄰（同排相鄰格或前後排同格）；省略對象時從相鄰胎挑，兩者都省略時挑一組相鄰胎。`kick` 讓對方小幅偏轉（已入盆不偏轉），`shove` 可能左右或前後換位，`cuddle` 維持位置。只限已知且已著床的胎兒，每角色每故事小時最多成功一次，不改親和、健康或母體活力。包在宿主體內的內胎只能與宿主互動，胎位不動。產兆前驅前可搶共用器官份額或壓住對方器官，依偎可拉近份額或解壓，被壓的胎也能推回解壓。[手足搶食與敲器官](pregnancy-and-labor.md#手足搶食與敲器官)。
- **`knock`**：孕中期起至產兆前驅前，已知胎兒夠得到且冷卻結束才可用。敲胎盤或不定型器官可補胎兒健康，母體增加餓與渴，抵免食意的衍生改推 `flux`。敲卵黃可補健康並加快消耗，敲蛋殼只磨損。卵胎生吃完卵黃還在殼內等候時改敲卵膜，磨穿可整殼孵出；已孵出的幼體可從最前或最深排敲宮壁，缺乳時索乳，孕週夠大時也會推高宮壓。[卵膜與敲膜](pregnancy-and-labor.md#卵胎生的卵黃與卵膜)、[敲宮壁](pregnancy-and-labor.md#子宮乳與伴生卵)。
- **`devour`**：只有追蹤已提示腹中幼體缺乳躁動，之後主線明確寫出母體沒能及時補食，才可使用。可省略 `fetusIndex`。工具重查缺乳、伴生卵與相鄰手足健康差；已緩解、產兆前驅或產程中都會跳過。[同胞相殘危機](pregnancy-and-labor.md#同胞相殘危機)、[公開工具定義](../../scripts/prompts/tool_definitions.js)。

## 體外孵蛋

[`bsIncubateEgg`](../../scripts/prompts/tool_definitions.js) 只記劇情明確發生的變化。平常由 `bsPassedTime` 推進，不能指定破殼時間、性別或成敗。[孵蛋規則](pregnancy-and-labor.md#體外孵蛋) · [工具結算](../../scripts/tools.js)

| 參數 | 用法 |
|---|---|
| `eggIds` | 必填字串陣列，取自 `hatchingEggList[].id`。一批可含多顆，有一顆不合法整批不改。 |
| `site`、`holder` | `environment` 不填人名。`brood`、`pouch` 可指定代孵者。換到新孵法未指定人名時由母體孵，同一孵法省略人名則保留原人選，所以換人接手一定要填，包括母體自己接回。剛產下的蛋已自動決定照護，劇情不同才改。明寫 `environment` 也表示把抱著或帶著的蛋原地放下。 |
| `heat` | `cool`、`mild`、`hot`，只用於環境孵，可單改冷熱而不填 `site`。省略時跟隨巢穴設備或季節。抱孵、袋孵看孵化者身邊的冷熱，改用 `bsUpdateCharacterStatus` 的 `envHeat`。 |
| `nestHeat` | 1.8.2。整個巢的控溫設備，`cool`、`mild`、`hot` 或 `off`。`eggIds` 給巢裡任一顆蛋，要單獨呼叫；重複寫明已成立的 `site=environment` 可以接受。 |
| `damage` | 依新傷填 `slight`、`significant`、`severe` 或 `broken`。不能同時保育或放棄，先記傷再看破膜結果。腹中蛋的處置用 `bsReproductiveCare`。 |
| `repair` | 1.8.2。已完成的修殼 `slight`、`significant` 或 `severe`，不能與 `damage` 同時給，內膜破了就不能用。 |
| `rescue`、`decline` | 只供破膜後尚未離殼的成員使用，二者擇一填 `true`。放棄不能同時更換孵法。未決定就留待下一輪。 |
| `memberIds` | 保育或放棄時可按 `rescue` 清單的 `memberId` 指定整數陣列，此時一次只選一顆蛋。省略時處理殼內全部成員。 |

例如把蛋交給有育兒袋的阿澄代孵，先從當輪清單取得實際 ID，再填 `{"eggIds":["egg-1"],"site":"pouch","holder":"阿澄"}`。

[`bsTransferEgg`](../../scripts/prompts/tool_definitions.js)（1.8.2）有兩種用法，一次只能選一種：`eggIds` 移動待孵蛋，`childIds` 移交[袋內育幼](pregnancy-and-labor.md#袋內育幼)的幼體。有一項不合法整批不動。蛋搬完一律變成環境孵，要有人孵或調溫再呼叫 `bsIncubateEgg`；幼體不需要。有待孵蛋，或有未到離袋日的幼體且有人能接手時，才提供這個工具。

| 參數 | 用法 |
|---|---|
| `eggIds` | 移蛋時必填，同上。 |
| `childIds` | 移交幼體時必填，取自 `pouchChildList[].id`。`destination` 固定為 `{"type":"pouch","name":"接手者"}`，接手者要有育兒袋。不能和 `exchangeEggIds`、`secret`、`actor` 同用。 |
| `destination` | 必填。移蛋時直接寫地名，第一次出現會建成新巢，同名沿用；或用物件 `{"type":"nest","nestId":"nest-1"}`、`{"type":"carried","name":"人名"}`、`{"type":"unknown"}`。 |
| `exchangeEggIds` | 只用於兩個巢互換，填原本在目的地、要換回來的蛋。 |
| `secret`、`actor` | 瞞著蛋主時填 `true` 與動手的人。 |

## 代謝、心理與記錄

| 工具 | 參數 | 成功效果與拒絕條件 |
| --- | --- | --- |
| [`bsAdjustMetabolism`](../../scripts/tools.js) | 必填 `female`、`options`、`reason`；`options` 的 `urine`、`stool`、`food`、`thirst`、`sleep`、`milk`、`odor`、`companionship` 各給 `slight`／`significant`／`severe` 加 `_increase` 或 `_decrease`；衍生類型另可給 `flux`（數值）；`hold`（1.6.2）標忍著：`needs`（省略＝尿、便、餓、渴）、`reason`、`release`。 | 幅度是那一項當下容量的 15%／40%／80%。降照解除的流程（堵塞打折、交叉回升、快積回彈），升直接加。1.8.1 起便意解除另受脫肛、肛裂折扣，尿意解除另受宮脫折扣；肛裂或 III 度起脫肛時記排便加 3 點情壓，開「痛即為爽」免加。處理前後需求等級影響胎兒健康。認不出的分級不動並在結果列出；代謝免疫會拒絕。降了某一項會放開那一項的忍著。舊名 `bsExcreteMetabolism` 與舊的數字減量照樣認得（不帶選項時用預設減量）。[代謝細節](character-systems.md#需求累積與處理)、[敘事導演](character-systems.md#敘事導演)。 |
| [`bsWriteDiary`](../../scripts/tools.js) | 必填 `female`、日期標題 `time`、正文 `content`。 | 追加一則主觀日記並記錄故事日；同角色同故事日（`floor(minutesPassed/1440)`）已有日記時拒絕。`time` 是文字標題，不決定故事日索引；角色離場仍可寫。 |
| [`bsSetDescription`](../../scripts/tools.js) | 必填 `female`、`options.normalDescription` 或 `pregnantDescription`，值為以欄位名為鍵的物件。 | 只傳有變化或被點名待確認的欄位，未傳的保留。逐欄處理：不存在的欄位名只略過那一欄並回報，其餘照常更新；內容與原文相同算「確認未變」，刷新時間戳；空字串不改。原本空白的描述可首次建立欄位。過渡期仍接受舊的「欄名|內容;;」字串。`female` 查不到卵方但有同名[精方檔案](registration.md#精方檔案)時改寫精方描述，只接受 `normalDescription`。[合併實作](../../scripts/descriptions.js)。 |
| [`bsRecordExperience`](../../scripts/tools.js) | 必填 `female/action/time`；`cognition` 另需 `method/content`，方法為 `perception/guess/informed/test/prenatal/experience`，可附 `pin`、`belief`（[目前的認知](reproductive-tracking.md#目前的認知176)）、`subject`（[對別人懷孕的看法](reproductive-tracking.md#對別人懷孕的看法176)）與 `psychology`（每軸 `slight/significant/severe` 加 `_increase/_decrease`，未知的軸可給 0～100 初值，見[繁育心情](character-systems.md#心理互動和經歷)）；給 `subject` 並記親職心情時，第一次要附 `parentalBasis`（`believesKin/named/claims/coparent`）；四種關係 action 需 `partner`；`child` 需從 0 起的 `childIndex` 及 `name`；`claim` 需 `fetusIndex` 或 `childIndex` 擇一及 `content`，選填 `selectedFather`；`transform`（1.5.0）需 `derivedType`（空字串為去衍生）或 `body`（1.5.1 性轉：`gainSword`／`loseSword`／`gainWomb`／`loseWomb`，二擇一）與 `content`，選填 `partner`（轉化者）、`hours`；`female` 也可以是已註冊的精方（1.5.1）。 | action 參數互斥，認知只追加角色主觀紀錄；關係一次一人，婚姻與交往各自獨立；1.8.1 起，`partner` 也有檔案時雙方名單同步，沒有檔案就只改 `female` 的名單。1.8.1 起，純精方可以填在 `female`，收 `date/breakup/marry/divorce`，1.8.3 起也收 `cognition`（不含 `belief`，`subject` 除外）；身體轉化仍走 `bsPhysiology`。`claim` 追加胎父認定紀錄，`selectedFather=null` 取消、省略保留，不改實際血緣與後臺經驗次數。`transform` 改衍生類型（有 `hours` 時先進入轉化中），懷孕中換大類或去衍生會引起血脈排斥；回歸期、產兆前驅、產程中與相同類型拒絕，「衍生轉化」開關關閉或寫實世界時不送也不執行。 |
| [`bsGrowBody`](../../scripts/tools.js) | 必填 `time`、`reason`，`female` 與 `male` 二選一。共用 `frame`、`bodySize`、`build`、`muscle`、`bust`、`hip`、`vitalityLevel`、`psyStressLevel`；卵方另有 `eggQuality`，精方另有 `spermQuality`、`swordOffset`。全部是變化量，至少一項。 | 記下身材與體質的長期變化。1.8.3 起每人每個曆法季最多成功一次，同一季再用會跳過並說明何時解鎖；未知欄位、給錯身分的欄位或 `physique` 會整筆拒絕，全部沒有變動也不算用過。雙身份共用同一次。只夾在欄位範圍內，懷孕中也能用；成功時記一條「身材變化：…」的經歷認知。體重藥用 `bsReproductiveIntervention` 記錄，由時間推進結算。見[母胎分配與孕期身體](pregnancy-and-labor.md#母胎分配與孕期身體)。 |

`bsRecordExperience` 在 1.7.6 的其他用法。前兩項改由 `bsPhysiology` 送給模型，這裡只留給舊呼叫：

- **`physiology`**：需 `content`（依據）與 `state`。`state` 給 `name`，加上 `gestation` 或 `gestationDays`（二擇一）、`labor`、`need`，以及 `duration`（`permanent/pregnancy/timed/condition`；`timed` 要 `hours`、`condition` 要 `condition`）。同名是修改，沒給的欄位照舊；`clear=true` 解除。超出範圍、三軸都是 1、沒有依據，或要動玩家設的狀態都會拒絕。見[身體變速](pregnancy-and-labor.md#身體變速)。
- **胎兒性轉**：`action=transform` 給 `fetusIndex` 與 `gender`（男／女／双／无），立刻改那一胎的性別，種族固定性別也能蓋過，同卵手足與宿主不受牽連，胎重不變。跟著「身體轉化」開關，不能與母體的 `body`、`derivedType` 同用。

- **`companion`**：記伴侶與懷孕的她。`female` 是懷孕的人，`partner` 是已註冊的伴侶（卵方精方皆可），需 `content`（依據）與 `bond`；`bond` 至少給一項布林值：`knows`、`livingTogether`、`activeCare`、`empathyPact`，省略的保留原紀錄。沒有已著床的胎兒、也不在假孕期時，`knows` 與 `activeCare` 不會記下。只記事實，不直接產生反應。追蹤請求的 `pregnancy_companions` 只列兩人都在場、而且寫過的紀錄；幾胎、多久、真假這些具體看法改用 `cognition` 的 `subject`。系統頁關閉伴孕反應時不提供。見[伴孕反應](character-systems.md#伴孕反應)。

宮脫、脫肛由 `bsReproductiveCare` 記錄。

## 服裝與技能

| 工具 | 參數 | 成功效果與拒絕條件 |
| --- | --- | --- |
| [`bsAddWardrobeItem`](../../scripts/tools.js) | 必填 `female`、`item`；衣物須有 `name/note/slot`，可帶 ID、`parts/fitProfile` 或 `category/effects`。 | 更新或新增長期衣櫃；主服與配件資料按各自規則正規化。`id=0` 保留，無效物件拒絕。詳見[衣櫃](wardrobe-and-skills.md#衣櫃與當前穿著是兩份資料)。 |
| [`bsChangeOutfit`](../../scripts/tools.js) | 必填 `female`；可傳 `mainItemId`、`main`、`accessories`、`scope`、配件 ID 清單或增減清單、`wearState`、`discardItemIds`。 | 同一次呼叫內換主服與配件，可引用既有或建立新衣；`discardItemIds` 在換裝後永久刪除長期衣物並清掉目前穿著對它的引用，有一件找不到或是 `id=0` 就拒絕整次（1.5.0 起取代 `bsRemoveWardrobeItem`，舊名仍可執行但不送給模型）。`mainItemId=0` 為全裸，`null` 為未記錄；無效引用拒絕整次提交。細節與數值見[服裝機制](wardrobe-and-skills.md#兩個服裝工具)。 |
| [`bsTrainSkill`](../../scripts/tools.js) | 必填 `female`、已登記技能 `skill`（ID／名稱）、整數 `skillExp`（0–1,000,000）、非空 `reason`；可傳 `awaken`、`define`（`description` 必填、`body` 選填）。 | 圖鑑沒有的技能給 `define` 時，先以 `skill` 為名登記再訓練（1.5.0 起取代 `bsRegisterSkillDefinition`，舊名仍可執行但不送給模型）。對角色技能加經驗、升級並記歷史；未覺醒時須 `awaken=true`。LLM 不可直接改角色天賦；特定孕期會把部分經驗轉為隨機胎兒的有號天賦經驗。[技能機制](wardrobe-and-skills.md#技能目錄角色技能與天賦)。 |

## UI 診斷工具

以下工具由[診斷 UI](../../index.js)透過 `applyToolCall` 呼叫，沒有列入模型的公開 `TOOL_DEFINITIONS`。它們可直接改寫或清除狀態，與自然故事流程的機率／階段門檻不同。每次 UI 成功操作會記錄快照並保存。

| 工具 | 主要參數 | 效果與限制 |
| --- | --- | --- |
| [`bsDebugInjectPregnancy`](../../scripts/tools.js) | `female`、`mode`（`normal/surrogacy/womb_return/superfetation/nested`）、`father/race/fetusCount/genders/equivalentDays`，以及模式用的 provider、returner、host 索引、強制同卵／嵌合旗標，以及強制同卵時逐顆的分裂胎數 `identicalSizes`（如 `4,3`，每顆 1–4，1 為不分裂；沒給到的沿用最後一個值，留空為雙胎）。[逐顆分裂](../../scripts/tools.js)。 | 直接建立測試胚胎或指定有效孕日；`fetusCount` 夾在 1–9，`equivalentDays` 夾在 0–300。追加異期／巢狀胚胎須在胚前期、孕早期窗口、有已著床胎；強制嵌合限一般／代孕且至少兩個基礎胚胎。 |
| [`bsDebugClearContainers`](../../scripts/tools.js) | `female`、`container=sperms/fetuses/children`。 | 清精源、子女紀錄或受孕狀態。清精源會同步將接觸物理量歸零，保留來源編號與既有胚胎關聯；混合池另使積分錨點失效並重建匯總，之後推進不恢復舊殘留或產生其新受精，不撤銷既有胚胎。清已著床妊娠會轉產後恢復並增加流產經歷，清著床前則只清胚胎。空容器拒絕。 |
| [`bsDebugSetGestationModifier`](../../scripts/tools.js) | `female`、`clear`，或 `name/multiplier/description`。 | 設定／清除妊娠速度修飾器；有效孕速最高 280，0 可凍結有效孕日；設定倍率會取消目標孕期天數。調試面板用對數刻度拉桿（0.03–280）加「凍結」勾選設定，並即時換算整個孕期長度。非清除操作須有名稱，已有孕胎時重算孕期生理。 |
| [`bsDebugSetGestationFluid`](../../scripts/tools.js) | `female`；`cervicalSeal`（0–100），或 `poolKey` 加 `volumeMl`／`ratio`。 | 直接改子宮頸封閉度或某一池羊水的實際量，不發事件、不改膜況；沒有懷孕時拒絕。 |
| [`bsDebugSetAfterbirth`](../../scripts/tools.js) | `female`；`items`（整張替換）、`headHours`。 | 第二、第三產程可用，改待排出的胎盤等清單與第一件的進度，不發事件。 |
| [`bsDebugSetFetalPosition`](../../scripts/tools.js) | `female`、**完整胎兒陣列**的 `fetusIndex`；可傳 `tendencyAngle/backSide/descentStage/makePresenting/allowPathologicalState`。 | 直接設定胎位與先露，再經下降位置校正；待著床胎拒絕。`allowPathologicalState` 限真實分娩模式下測試互鎖雙胎，與公開助產工具的可見胎索引不同。 |
| [`bsDebugSetProdromal`](../../scripts/tools.js) | `female`、`progressPercent`（0–100）。 | 在孕晚期、臨產期、逾期或已有產兆時，直接設前驅進度、剩餘小時及疼痛；其他階段拒絕。 |

## 工具間共用的邊界

同一輪內的 `fetusIndex`、`otherFetusIndex` 與 `hostFetusIndex` 都按模型收到的可見胎序，從 0 起算。若先前操作改變了排列，後續操作會追蹤原本那一胎。指定的宿主已不存在時，植入會被拒絕。省略 `hostFetusIndex` 或填 `null` 表示一般植入，空字串與數字字串都無效。跨人認知中的胎序依 `subject` 的可見清單解讀。

已脫離宿主的內胎會保留血緣紀錄。移除宿主時，只有仍包在宿主體內的後代會隨之移除。若因此沒有胎兒留下，系統會結束這次妊娠。

關閉代孕／注卵、胎歸或延產後，即使模型仍回傳相應工具，追蹤結算也會拒絕。正在延產的角色仍按原期限到期。除錯頁的直接操作另計。

歷史胎兒事件仍可讀取 `kind=checkup`。新模型回包使用此舊事件會被拒絕。純檢查用 `bsReproductiveExam`，實際治療才用 `bsFetalEvent` 的 `kind=treatment`。

人名參數中的完整 `user`、`{user}`、`{{user}}`、`<user>` 別名會解析成宿主使用者名稱，避免同一人在精源、子女和族譜裡變成多個節點。[名稱解析](../../scripts/tools.js)。每次工具前會同步胚胎 ID、羊膜與背向，工具後會同步供養「爆」扣分、巢狀胎釋放、先露參照與下降位置。[統一入口](../../scripts/tools.js)。若某工具被拒絕，仍須看操作紀錄中的 `applied` 與訊息，不應只根據模型曾呼叫它就認定故事狀態已改變。
