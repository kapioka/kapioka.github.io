# 作品棚の検索・AI参照対策

目的は、作品名を知らない人にも役立つ一次情報を届け、AIが機能を誤って説明しないようにすること。検索登録・引用・順位は保証しない。

## 継続更新の手順
1. 作品ごとの公開README・リリース記録・検証記録を確認する。実際の配布版と開発版、実測と未確認を区別する。
2. 利用者の悩みを2〜4個選び、作品棚の専用ページに、導入手順、具体例、FAQ、適用範囲、制約、根拠リンク、確認日をまとめる。似た検索語ごとに量産せず、1作品1代表ページを基本とする。既存の7作品の例と共通CSS（docs/works/styles.css）を利用する。
3. 表示本文とtitle、description、canonicalを一致させる。作品棚カードは「詳しく見る」を主要リンクとし、直接入手・利用は補助リンクに残す。専用ページに入手・遊ぶボタン、利用方法、公式資料、作品棚へ戻る導線を置く。正式な配布先は維持する。
4. docs/sitemap.xmlに公開する代表URLのみを追加する。robots.txtは同一ホストの他作品にも影響するため、検索用途と学習用途の方針を決めるまで変更しない。llms.txtや専用Markdownの量産は行わない。
5. python3 geo/check.py で構造確認。360/412/1280pxで横はみ出し、リンク往復、既存ボタンをブラウザ確認。公開承認後にmainへ反映し、公開URLとsitemapを読み直す。

## 検証と計測
questions.csvは初回の固定質問。公開前後で同じサービス・モデル・検索可否・言語・質問を使い、独立した新規チャットで実行する。製品名なし3問と製品名あり3問を区別し、紹介の有無・引用元・仕様との一致を採点する。検索不能と検索結果なしを区別。個々の回答は変動するため一回の結果で因果関係は断定しない。
Search Consoleの登録/URL検査・サイトマップ送信、Bing Webmaster ToolsのAI Performanceは所有権及び許可確認後に行う。未接続なら未確認。登録後2週・4週で比較する。追加料金・自動計測・計測タグは導入しない。GitHubのダウンロード数と検索・AI引用の数は別に扱う。

一次資料:
- https://developers.google.com/search/docs/fundamentals/ai-optimization-guide?hl=ja
- https://developers.openai.com/api/docs/bots
- https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/
