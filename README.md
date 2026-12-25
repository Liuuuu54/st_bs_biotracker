# BS BioTracker

![芭絲特查看 BS BioTracker PDA 的品牌插畫](assets/branding/bs-biotracker-cover.png)

BS BioTracker 是用於角色扮演的生理狀態追蹤擴充，目前開發版本為 **v1.7.6**。它會根據對話更新角色狀態，並讓角色的生理週期、妊娠、需求與時間流逝持續影響故事。

本版新增 12 個物種、妊娠增益與伴孕反應。你可以在「調適」設定孕期天數及身體步調，在「心情」查看角色對自己與他人懷孕的看法，也能在系統頁切換[敘事視角](docs/mechanics/settings-and-encyclopedia.md#敘事視角)。詳見[更新紀錄](Changelog.md#v176)。

支援 SillyTavern、TauriTavern、Luker；已知測試版本為 SillyTavern `1.19.0`、TauriTavern `2.5.1`、Luker `2.10.0`。

## 安裝與開始使用

1. 在擴充安裝介面使用 Git URL 安裝：`https://github.com/Liuuuu54/st_bs_biotracker`，然後重新載入。
2. 打開 **BS BioTracker**，設定 OpenAI 相容 API 的 Base URL、API Key 與模型。模型需能穩定輸出 JSON。
3. 啟用異步追蹤，註冊角色，再於角色追蹤頁手動分析一次對話以確認設定。

插件也提供角色狀態查看、時間推進、種族資料、技能與天賦、衣櫃，以及多種介面主題。操作時可按 PDA 右上角的 `?` 查看內建說明，或閱讀[使用說明](docs/guide.md)與[機制說明](docs/mechanics/README.md)。

## 升級提醒

從 1.7.5 升級時，擴充會將聊天存檔與樓層快照從 `v25` 自動遷移至 `v26`。原有聊天可以繼續使用。怪魚類已改為卵生，升級時正在進行的妊娠仍沿用原本的胚型。

v1.0.0 以新的存檔結構作為正式基準，不再讀取或轉換 0.x 的舊存檔；從舊版升級請開新聊天。版本變更見 [Changelog](Changelog.md)。
