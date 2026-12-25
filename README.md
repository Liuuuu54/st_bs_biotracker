# BS BioTracker

![芭絲特查看 BS BioTracker PDA 的品牌插畫](assets/branding/bs-biotracker-cover.png)

BS BioTracker 是用於角色扮演的生理狀態追蹤擴充，目前開發版本為 **v1.8.0**。它會根據對話更新角色狀態，並讓角色的生理週期、妊娠、需求與時間流逝持續影響故事。

本版新增體外孵蛋與 17 個物種，內建種族增至 180 族。蛋可以環境孵、抱孵、放進育兒袋，或交給別人代孵。角色也能自行驗孕；抽送會加重宮脫，不需要的話可在系統頁關閉宮脫。詳見[更新紀錄](Changelog.md#v180)。

支援 SillyTavern、TauriTavern、Luker；已知測試版本為 SillyTavern `1.19.0`、TauriTavern `2.5.1`、Luker `2.10.0`。

## 安裝與開始使用

1. 在擴充安裝介面使用 Git URL 安裝：`https://github.com/Liuuuu54/st_bs_biotracker`，然後重新載入。
2. 打開 **BS BioTracker**，設定 OpenAI 相容 API 的 Base URL、API Key 與模型。模型需能穩定輸出 JSON。
3. 啟用異步追蹤，註冊角色，再於角色追蹤頁手動分析一次對話以確認設定。

插件也提供角色狀態查看、時間推進、種族資料、技能與天賦、衣櫃，以及多種介面主題。操作時可按 PDA 右上角的 `?` 查看內建說明，或閱讀[使用說明](docs/guide.md)與[機制說明](docs/mechanics/README.md)。

## 升級提醒

從 1.7.6 升級時，擴充會將聊天存檔與樓層快照從 `v26` 自動遷移至 `v27`，原有聊天可以繼續使用，舊蛋會補上孵化進度。原有卵生族的孕速加倍，升級前已懷上的不變。升級後的存檔不建議再用 1.7.6 開啟，請先備份重要的聊天。

v1.0.0 以新的存檔結構作為正式基準，不再讀取或轉換 0.x 的舊存檔；從舊版升級請開新聊天。版本變更見 [Changelog](Changelog.md)。
