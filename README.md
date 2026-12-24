# MyProgress

PersonalHub と連携して、YouTube の視聴履歴と日々の習慣を可視化・管理する React アプリケーションです。

## 主な機能

### ダッシュボード

- 指定期間の YouTube 視聴状況と習慣記録をまとめて表示
- 視聴回数、推定視聴時間、視聴した動画数・日数を集計
- 習慣の記録回数、取り組み時間、取り組んだ習慣数を集計
- 日別の視聴推移をグラフ表示

### YouTube 視聴記録

- 視聴回数、推定視聴時間、視聴した動画数・日数を表示
- タグ別に視聴実績を集計し、タグごとの詳細ページを表示
- タグ別ページで動画ごとの視聴実績を確認
- 動画ごとの詳細ページで日別の視聴回数を確認
- MediaPlayer で動画を開くリンクを提供
- 期間を「日」「週」「月」「日付指定」で切り替え

### 習慣記録

- 習慣の登録・名称変更・削除
- 習慣ごとの記録を日付、所要時間または回数、メモとともに登録・編集・削除
- 習慣ごとの日別実績をグラフ表示
- 期間内の記録一覧を習慣ごとに表示
- Weekly Note への出力

## 技術スタック

- React 19
- TypeScript 7
- Vite 8
- React Router 7
- Oxlint

## 開発環境

### 必要なもの

- Node.js
- npm
- PersonalHub（Flask API サーバー）

### セットアップ

リポジトリを取得し、依存パッケージをインストールします。

```bash
git clone <repository-url>
cd MyProgress
npm install
```

### 開発サーバー

```bash
npm run dev
```

Vite の開発サーバーからの `/api` リクエストは、`vite.config.ts` の設定により `http://127.0.0.1:5000` へ転送されます。PersonalHub の Flask サーバーを起動してから利用してください。

### ビルド

```bash
npm run build
```

ビルド時には TypeScript のプロジェクトビルドと Vite による本番ビルドを実行します。生成物は `dist/` に出力されます。

### Lint

```bash
npm run lint
```

### ビルド成果物のプレビュー

```bash
npm run preview
```

## PersonalHub との連携

本アプリは PersonalHub の API を利用します。主に次の API を呼び出します。

| 用途 | API |
| --- | --- |
| YouTube 視聴集計 | `GET /api/my-progress/youtube` |
| タグ別視聴集計 | `GET /api/my-progress/youtube/tags/:tag` |
| 動画別視聴集計 | `GET /api/my-progress/youtube/videos/:video_id` |
| 習慣一覧 | `GET /api/my-progress/habits` |
| 習慣の登録・更新・削除 | `/api/my-progress/habits` |
| 習慣記録の取得・登録 | `/api/my-progress/habit-records` |
| 習慣記録の更新・削除 | `/api/my-progress/habit-records/:id` |
| Weekly Note 出力 | `POST /api/my-progress/habits/export` |

YouTube と習慣記録の集計 API には、期間を指定する `start=YYYY-MM-DD` と `end=YYYY-MM-DD` クエリパラメーターを渡します。

API の実装・データ管理は PersonalHub 側が担当します。本リポジトリにはフロントエンドが含まれます。

## ディレクトリ構成

```text
.
├── public/              # 静的アセット
├── src/
│   ├── assets/          # アプリ内アセット
│   ├── App.tsx          # ルーティング・ダッシュボード・YouTube 分析
│   ├── App.css          # 共通画面スタイル
│   ├── HabitPage.tsx    # 習慣記録ページ
│   ├── index.css        # グローバルスタイル
│   └── main.tsx         # React エントリーポイント
├── index.html
├── vite.config.ts
└── package.json
```

## パス設定

Vite の `base` と React Router の `basename` は、PersonalHub 上の配置先である `/react/MyProgress/` に設定されています。配置先を変更する場合は、`vite.config.ts` と `src/main.tsx` の両方を確認してください。
