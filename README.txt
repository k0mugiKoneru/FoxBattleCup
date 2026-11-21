FoxBattleCup 大会集計ページ - GitHub更新用パッチ

■ZIPに含まれるファイル
index.html                  既存トップページに大会集計のナビ・CTA・フッターリンクを追加した版
aggregation.html            新しい大会集計ページ
assets/aggregation.css      集計ページ専用スタイル
assets/aggregation.js       集計処理とPNG/CSV出力

■GitHubリポジトリへの反映
1. ZIPを展開します。
2. index.html をリポジトリ直下の既存ファイルに上書きします。
3. aggregation.html をリポジトリ直下に追加します。
4. assets/aggregation.css と assets/aggregation.js をリポジトリの assets/ に追加します。
5. GitHubで変更をコミットし、GitHub Pagesの更新後にサイトを確認します。

assets/style.css、assets/site.js、assets/fbc-logo.png は既存サイトのファイルを使います。ZIPには含めていません。

ページではStats APIから保存したJSONを読み込み、完了試合選択、順位ポイント・キル上限設定、チーム名編集、順位表のPNG/CSV出力ができます。JSONはブラウザー内で処理します。Stats Tokenの取得・保存やStats APIへの直接アクセスはしません。GitHub Pagesのような静的サイトからAPIを直接取得するには、API側CORS許可またはサーバー中継が必要です。
