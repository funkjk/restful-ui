# UI 全面改善 実装方針（2026-12）

## 1. 背景・コンセプト・前提

### 1.1 プロダクトコンセプト（不変）
**「RESTful という約束（規約）が守られた API 仕様を、個別の専用 UI ではなく汎用的な UI で操作できるようにする」**

- OpenAPI 仕様（v2 / v3）からエンドポイントと構造を読み取り、**階層（パス構造）やリソース間の関係（下位パス / `x-restfului-link` / User Link Mappings）をもとに探索**できる。
- 一覧（Collection GET）から対象リソースへドリルダウンし、**取得した実データをベースに簡易に確認・更新（PUT / PATCH / DELETE）**できる。
- Swagger UI / Scalar のような「API 仕様書閲覧・単発デバッグツール」ではなく、**RESTful API に対する汎用リソースブラウザ／汎用クライアント UI** であることを主軸とする。

### 1.2 デバイス位置づけ
- **PC（主戦場）**: 情報密度と一覧性・操作効率を重視した高密度ワークベンチ（常駐サイドバー、多列データテーブル、キーボード操作）。
- **スマホ（出先での閲覧・軽操作）**: 出先でリソースをさっと確認・辿る・軽く更新するときにストレスなく使えるアダプティブ UI（カードリスト、ボトムシート、パンくず、1タップお気に入り）。

### 1.3 技術・開発制約
- **フレームワーク・言語は維持**: SvelteKit + Svelte 5 + TypeScript。
- **画面表示・コード内・コメントは英語表記**（日本語混在箇所は今回あわせて英語へ統一）。
- **Svelte 依存／非依存の分離を維持**: ビジネスロジック（Favorites 管理、パンくず生成、レスポンス構造解析など）は `src/lib/restful/` や `src/lib/types/` に純粋な TypeScript で実装し、Vitest で単体テスト可能にする。
- **ビルドモード両対応**: Static ビルド（GitHub Pages 等）と Server ビルド（Vercel / ローカル dev、ConfigStore・Proxy・Auth・MCP 含む）の両方で破綻しない設計とする。

---

## 2. UI 基盤とデザインシステム

### 2.1 UI 基盤の刷新（脱 SMUI）
- **採用**: **Tailwind CSS v4 + shadcn-svelte（Bits UI ベース）+ Lucide Icons (`@lucide/svelte`)**
  - Vite 7 環境に `@tailwindcss/vite` を導入。
  - Dialog / Sheet（Drawer・ボトムシート） / Popover / DropdownMenu / Tabs / Select / Command（クイック検索）などのアクセシブルなプリミティブは `src/lib/components/ui/` に配置して自前で所有・カスタマイズする。
- **撤去対象（Phase 4 完了時に完全削除）**:
  - `@smui/*`, `@smui-extra/*`, `@material/*`, `svelte-material-ui`, `smui-theme`
  - `src/theme/`, `static/smui.css`, `static/smui-dark.css`
  - `package.json` の `smui-theme-light` / `smui-theme-dark` スクリプトおよび `src/app.html` の SMUI CSS / Material Icons 参照
- **継続利用する主要ライブラリ**:
  - `svelte-jsoneditor`（リクエスト Body 編集・Storage 編集で継続。ライト／ダークテーマ調整とスマホ向け全画面拡大表示を追加）

### 2.2 デザイン原則：「ミニマルなツール感 × 抜群の使い勝手」
- **Quiet Chrome, Loud Data（静かな枠、主役はデータ）**
  - 現行 `src/app.css` の背景グラデーションや派手な装飾を廃止し、ニュートラルなグレースケール＋1px ボーダー＋整理された余白で構成。
  - パス・ID・ステータスコード・技術値には等幅フォント（`Fira Mono` / monospace）を使用。
- **色を使うのは「意味がある要素」のみ**
  - HTTP メソッドバッジ（Path Tree・ヘッダー・パンくず・Link シート全体で統一）：
    - `GET`: Blue系 / `POST`: Emerald系 / `PUT`: Amber系 / `PATCH`: Violet系 / `DELETE`: Rose系
  - ドリルダウン可能なリンク要素（PathLink / `x-restfului-link` / User Links）
  - プライマリ CTA（`Execute` など）およびステータス表示（`2xx` / `4xx` / `5xx`）
- **ライト／ダークモード完全対応**
  - すべての色を CSS 変数（デザイントークン：`--background`, `--surface`, `--muted`, `--border`, `--foreground`, `--primary`, `--destructive` 等）で定義し、ハードコード色（`white`, `#f5f5f5`, `#666` 等）を一掃。
  - システム設定（`prefers-color-scheme`）に追従しつつ、トップバーから `System / Light / Dark` の手動切替を可能にする。
  - `svelte-jsoneditor` にもダークテーマ用クラス（`.jse-theme-dark` 相当のスタイル調整）を連動させる。

### 2.3 レスポンシブ・モバイル操作基準
- **ブレイクポイント**:
  - Mobile: `< 768px`（`md` 未満）
  - Tablet: `768px – 1023px`（`md`）
  - Desktop: `>= 1024px`（`lg` 以上）
- **モバイル UX 基準**:
  - インタラクティブ要素のタップ領域は最小 `44×44px`（または十分なヒットエリアを確保）。
  - テキスト入力・Select のフォントサイズはモバイルで `16px` 以上（iOS Safari の自動ズーム防止）。
  - `viewport-fit=cover` + `env(safe-area-inset-*)` をトップバー・下部バー・ボトムシートに適用。
  - 横方向の予期しないページスクロール（`overflow-x` 漏れ）を完全排除。

---

## 3. アーキテクチャとモジュール構成

```text
src/lib/
├── types/
│   ├── favorite.ts                # [NEW] FavoriteItem 型定義（Svelte非依存）
│   ├── link-mapping.ts            # 既存
│   └── request-config.ts          # 既存
├── restful/
│   ├── favorite.ts                # [NEW] お気に入り生成・正規化・URL構築・一致判定（単体テスト対象）
│   ├── breadcrumbs.ts             # [NEW] 現在のパス＋パラメータから階層パンくず生成（単体テスト対象）
│   ├── responseDetail.ts          # [NEW] 単一オブジェクトKey-Value表示用整形・リンク列解決（単体テスト対象）
│   └── config-server/
│       └── ServerSupport.ts       # [UPDATE] ServerConfig に favorites?: FavoriteItem[] を追加
├── stores/
│   ├── theme.ts                   # [NEW] Light / Dark / System テーマ管理
│   ├── recentSpecs.ts             # [NEW] 最近開いた Spec 履歴（localStorage）
│   └── ui.ts                      # 既存（loading, logMessages, notifyMessage）
└── components/
    ├── ui/                        # [NEW] shadcn-svelte / Bits UI ベースの汎用プリミティブ
    │   ├── button/
    │   ├── input/
    │   ├── select/
    │   ├── badge/
    │   ├── card/
    │   ├── tabs/
    │   ├── dialog/
    │   ├── sheet/                 # Drawer（左）& Bottom Sheet（下）両対応
    │   ├── popover/
    │   ├── dropdown-menu/
    │   ├── collapsible/
    │   ├── command/               # Quick Jump (Cmd/Ctrl + K)
    │   └── tooltip/
    ├── app/
    │   ├── AppShell.svelte        # [NEW] 統一トップバー・レイアウト枠
    │   └── ThemeToggle.svelte     # [NEW]
    ├── common/
    │   ├── BodyEditor.svelte      # [UPDATE] テーマ連動 + スマホ全画面編集モーダル
    │   ├── GeneralDataTable.svelte        # [UPDATE] レスポンシブツールバー・ページネーション
    │   ├── ObjectNestableDataTable.svelte # [UPDATE] 既存全機能維持 + 整理されたUI
    │   ├── ResourceCardList.svelte        # [NEW] スマホ向けカードリスト表示
    │   ├── ResourceDetailView.svelte      # [NEW] 単一オブジェクト Key-Value 詳細ビュー
    │   ├── GeneralJsonCard.svelte         # [UPDATE] レイアウト修正・折り返し・コピー改善
    │   └── TreeView.svelte                # [UPDATE] ミニマルデザイン・検索ハイライト対応
    └── restful/
        ├── base/
        │   ├── RestfulApiContent.svelte   # [UPDATE] 300ms遅延撤廃・Sidebar/Drawer・Favorites・パンくず統合
        │   ├── PathTreeView.svelte        # [UPDATE] 検索/フィルタ・メソッド色バッジ・選択時自動クローズ
        │   ├── FavoritesList.svelte       # [NEW] サイドバー＆API TOP共通のお気に入り表示
        │   ├── ApiTopDashboard.svelte     # [NEW] API TOP 刷新（Favorites + 概要 + 入口GET + Raw Spec）
        │   ├── Operation.svelte           # [UPDATE] リソース主役レイアウト・同パスメソッド切替・Pin
        │   ├── QuickJumpDialog.svelte     # [NEW] Cmd/Ctrl+K で Favorites / Operations を高速検索
        │   ├── LogPanel.svelte            # [UPDATE] デフォルト閉・ボトムシート/リサイズドロワー化
        │   └── Settings.svelte            # [UPDATE] 横スクロールタブ化
        ├── request/
        │   └── ParamsForm.svelte          # [UPDATE] 折りたたみ対応・レスポンシブフォーム・Load from GET
        ├── response/
        │   ├── ResponseViiewer.svelte     # [UPDATE] List/Table/Detail/JSON 統合・ツールバー整理
        │   └── PathLinkColumn.svelte      # [UPDATE] PC Popover / Mobile Bottom Sheet・英語統一
        ├── operation/
        │   ├── FavoriteButton.svelte      # [NEW] Endpoint / Resource Pin 登録ポップオーバー
        │   └── QuickAddLink.svelte        # [UPDATE] ツールバー起動の Dialog/Sheet 化
        ├── call/
        │   ├── explorer/                  # [UPDATE] モバイル1カラム・Recent Specs・クイックサンプル
        │   └── config-loader/             # [UPDATE] favorites の ConfigStore 同期・上部カード統合
        └── setting/                       # [UPDATE] Request/Variables/Security/Links/Storage/Document/Persist 刷新
```

---

## 4. 画面・機能ごとの詳細設計

### 4.1 アプリシェル & ナビゲーション
- **1段コンパクト TopBar（高さ 48–52px）**
  - `Header.svelte`、`ActiveSpecBar.svelte`、`ConfigRestfulApi.svelte` の上部カードを1段の TopBar に統合。
  - 左: モバイル用ハンバーガーボタン（Sidebar Drawer 開閉） / API 名（タップで Spec 情報・切替・Clear のポップオーバー）
  - 中央（PC）: `Quick Jump (⌘K)` トリガー（モバイルは検索アイコン）
  - 右: `Logs` ステータスチップ（最新ステータス＆件数バッジ、タップでボトムシート開閉）、`Settings`、`Theme`、`Auth`（Server モード時）
- **Path Tree ナビゲーション**
  - **PC (`>= 1024px`)**: 左サイドバー（折りたたみ可能、上部に `Favorites`、下部に検索付き `PathTreeView`）。
  - **Mobile (`< 768px`)**: 左スライドイン Sheet。操作をタップすると自動的に閉じる。
  - 検索バーでパス文字列・HTTP メソッド（例: `get`, `put`）・OpenAPI タグによるリアルタイム絞り込みに対応。
- **画面遷移の改善**
  - `RestfulApiContent.svelte` にある `pageNavigating = true; setTimeout(..., 300)` を撤廃し、Svelte のキーイング（`{#key}`）またはリアクティブ状態リセットで瞬時に切り替える。
- **LogPanel（オンデマンド・ボトムシート）**
  - デフォルトは閉じ（`open = false`）、メイン領域への固定 `padding-bottom: 200px` を廃止。
  - 必要なときのみ TopBar のログボタンからボトムシート（PC はリサイズ可能ドロワー、スマホは高さ 50–70vh シート）として表示。既存の Clear / Lock / Save (TSV) / Copy を維持。

### 4.2 お気に入り（Favorites / Pins）機能
#### 要件（確定事項）
- **2つの粒度**を単一モデルでサポート：
  1. **Endpoint Pin（機能・一覧）**: パス＋メソッドのみ（例: `GET /configs`）
  2. **Resource / Query Pin（特定リソース・条件）**: パス＋メソッド＋`params`（例: `GET /configs/{configurationId}` + `{ configurationId: "prod-01" }`、`GET /items?status=open`）
- **永続化**:
  - ブラウザ側: `RestfulComponentConfig.storage.favorites`（`localStorage` ベースの `persisted` ストア、Spec/Config キーごとに分離）。
  - サーバーモード（`LOAD_CONFIG` / Persist）: `ServerConfig.favorites?: FavoriteItem[]` として ConfigStore に保存。`ConfigRestfulApi.svelte` で `linkMappings` と同様に購読・自動永続化し、**PC で登録したお気に入りを出先のスマホから `/cid/[cid]` でそのまま利用可能**にする。`Persist.svelte` の新規保存・更新・ダウンロードにも含める。
- **GET お気に入りを開いたときの挙動**:
  - **キャッシュがあれば即表示**（既存の `SvelteCacheStore` を参照）。
  - **未キャッシュ時**は、お気に入りごとの設定（`autoExecute?: boolean`、デフォルト `false` または登録時トグル）に応じて「自動 GET 実行」または「パラメータ入力済み状態で待機（ユーザーが Execute を押す）」を選択可能とする。
    - ※ 安全な読み取り（`GET`）のみ自動実行を許可し、`POST` / `PUT` / `PATCH` / `DELETE` は誤実行防止のため常に手動 `Execute` とする。

#### データモデル案（`src/lib/types/favorite.ts`）
```ts
export type FavoriteScope = "endpoint" | "resource";

export interface FavoriteItem {
	id: string;
	label: string;
	path: string;
	method: string;
	scope: FavoriteScope;
	/** Path and query parameters when scope === "resource". */
	params?: Record<string, string>;
	/** If true and method === "get", execute automatically when no cached response exists. */
	autoExecute?: boolean;
	createdAt: string;
}
```

#### UI 導線
- **登録（`FavoriteButton.svelte`）**:
  - Operation ヘッダーの `★` ボタンからポップオーバーを開き、`Endpoint only` / `With current parameters`（パラメータ存在時）、`Label`、`Auto-fetch on open if uncached`（GET のみ）を選んで保存。登録済みなら編集・削除が可能。
- **利用（`FavoritesList.svelte`）**:
  - **API TOP（`ApiTopDashboard.svelte`）**: 画面最上部にカードグリッドで表示（並び替え・削除対応）。
  - **Sidebar / Mobile Drawer**: Path Tree の上部にコンパクトなリストで常駐。
  - **Quick Jump (`Cmd/Ctrl + K`)**: お気に入りを検索候補の最優先に表示。

### 4.3 API TOP（ホーム画面の刷新）
現在の `GeneralJsonCard`（OpenAPI 生 JSON）一択から、実用的な入口ダッシュボードへ刷新する。
1. **Favorites セクション**: 登録済みお気に入りカード（空のときは「操作画面の ★ からよく使う一覧やリソースをピン留めできます」の簡潔なガイド）。
2. **Entry Points（Quick Start）**: OpenAPI 内のパラメータ不要なトップレベル `GET` 操作を自動抽出し、1クリックで一覧探索を始められるチップとして表示。
3. **API Overview**: `info.title`, `info.version`, `info.description`, `servers` を簡潔に表示。
4. **OpenAPI Spec（折りたたみ）**: 生の OpenAPI JSON は折りたたみの `Inspect OpenAPI Spec` に収める。

### 4.4 Operation 画面（リソース主役・デバッグ裏方）
- **Resource Header**:
  - **パンくずリスト（`breadcrumbs.ts`）**: 現在のパス階層とバインド済みパラメータを表示（例: `configs` / `prod-01` / `items`）。親パスに `GET` が存在するセグメントはリンク化し、1タップで親階層へ戻れる。
  - **同パスメソッド切替ピル**: 同じパスに定義されているメソッド（例: `GET | PUT | PATCH | DELETE`）を横に並べ、現在バインド済みのパスパラメータを引き継いだまま 1 タップで切替可能にする。
  - 右側アクション: `★ Favorite`、`Inspect Schema`（Operation 定義 JSON をサイドシート／ダイアログで表示）。
  - 既存のデバッグ生文字列 `parameters={JSON.stringify(currentOperation.parameters)}` は削除。
- **リクエスト領域（折りたたみ可能）**:
  - **コンパクトバー（折りたたみ時）**: 解決済みリクエストパス（等幅＋コピーボタン）＋ `Parameters (N)` 展開ボタン＋**`Execute` プライマリボタン**＋最終実行時刻／キャッシュ表示バッジ。
  - パラメータが無い `GET` やキャッシュ／取得結果が表示された状態では自動的にコンパクト表示（または1タップで開閉）し、**レスポンスデータを画面の主役**にする。
  - **展開時（`ParamsForm.svelte`）**:
    - Path / Query / Header をグループ化し、モバイル 1 カラム・PC 2〜3 カラムのレスポンシブグリッドへ。HelperText の `used in query` 等の不要な引用符を修正。
    - Body がある操作（POST / PUT / PATCH）ではツールバーに `Content-Type` 切替、`Load from GET`（旧 `call get`）、`History`（`ParameterHistoriesMenu`）、`Expand`（スマホ向け全画面編集モーダル）を整理配置。
    - `svelte-jsoneditor` は現行ライブラリを継続し、ライト／ダークテーマ調整＋モバイル時の全画面モーダル編集（画面いっぱいにエディタを展開して編集→`Done`で反映）を実装。

### 4.5 レスポンスビュー（Collection / Detail / PathLink / JSON）
レスポンスエリア上部に共通ツールバーを設け、レスポンス形状に応じた最適なビューをデフォルト表示する。

#### A. 配列レスポンス（Collection）
- **表示切替**: `Table | Cards | JSON`
  - **PC デフォルト**: `Table`（`ObjectNestableDataTable` 刷新版）
  - **Mobile デフォルト**: `Cards`（`ResourceCardList`）
  - ユーザーの手動切替はセッション内で尊重。
- **`ObjectNestableDataTable` 刷新（既存機能 100% 維持）**:
  - **維持する全機能**:
    - ネストオブジェクトの展開・折りたたみ（`expand` / `shrink`）
    - カラムの非表示（`deselect`）および非表示カラムの再表示（`select`）
    - カラムの左右順序移動（`moveSelected`）
    - カラム表示形式の切替（`DEFAULT` / `TIMESTAMP` / `LONG_STING`）
    - `SelectTableKey`（ネスト配列のキー選択）
    - スペース区切りキーワードフィルタ（`min-width: 400px` 固定を撤廃し `w-full max-w-sm` 等へ）
    - ページネーション（10 / 25 / 100 件・ページ移動）
  - **UI 改善**:
    - フィルタ、`SelectTableKey`、`Columns` 管理ポップオーバー（非表示カラムの復元や一括操作）、`Add Link`（旧 `QuickAddLink`）を 1 段のツールバーへ集約。
    - ヘッダセルの操作メニューはクリックしやすい控えめなトリガー（DropdownMenu）に統一し、横幅の無駄を削減。
    - ページネーションはモバイルで折り返しても崩れない 2 段／コンパクトレイアウトへ。
- **`ResourceCardList`（モバイル向け新設）**:
  - `selectedColumns` / `displayTypes` / `filter` / `pagination` をテーブルと完全共有。
  - 各行を 1 枚のミニマルなカードで表示（先頭タイトル系/ID フィールドを強調＋残りの表示カラムをコンパクトな Key-Value 形式で配置）。
  - リンク対象カラム（PathLink）はカード内に押しやすいリンクチップ（例: `configurationId: prod-01 ↗`）として表示。

#### B. 単一オブジェクトレスポンス（Detail — 新設）
- **表示切替**: `Detail | JSON`（デフォルト `Detail`）
- **`ResourceDetailView.svelte`**:
  - オブジェクトのプロパティをクリーンな Key-Value リストで表示（PC は 2 カラム、スマホは視認性の高い縦積み／コンパクト 2 列）。
  - ネストされたオブジェクトは折りたたみインライン展開、配列プロパティはコンパクトなチップ一覧または小テーブル表示。
  - 各プロパティ値のコピーボタン。
  - **リンク統合**: `columnView` と同じ判定（下位パスパラメータ / `x-restfului-link` / User Link Mappings）を単一オブジェクトのプロパティにも適用し、該当フィールドの横に直接ドリルダウンボタン（`↗`）を表示。

#### C. PathLink ドリルダウン UI（`PathLinkColumn.svelte`）
- **レスポンシブオーバーレイ**:
  - **PC**: クリックした要素から開く Popover（リンク数が多い場合はスクロール可）または Dialog。
  - **Mobile**: 画面下から開く **Bottom Sheet**。
- **中身**:
  - 値が配列の場合、対象要素を選択する UI をタップしやすいチップ／リストに改善（混在していた日本語「配列要素を選択:」「選択された値:」を英語 `"Select item"`, `"Selected value"` へ統一）。
  - 遷移先をセクション分け（`Child Operations` / `x-restfului-link` / `User Links`）し、HTTP メソッド色バッジ付きで 1 タップ遷移。
- **`QuickAddLink`**:
  - レスポンス下に常設せず、ツールバーの `+ Link` ボタンから Dialog / Bottom Sheet で開く形へ整理。

#### D. 生 JSON ビュー（`GeneralJsonCard.svelte`）
- 絶対座標（`left: -30px; top: 100px`）のコピーボタンを廃止し、パネルヘッダー内に正常配置。
- `Wrap`（折り返し ON/OFF）トグルと仮想スクロール（大量行でも軽快）を維持しつつ、ダークモード対応のシンタックス配慮・余白調整を行う。

### 4.6 スタート画面（Explorer）& Settings
- **スタート画面（`ExplorerPage.svelte` / `SpecSourceSwitcher.svelte` / `ConfigList.svelte`）**:
  - 固定の横並び `width: 70%` を廃止し、モバイル 1 カラム・PC 中央寄せのレスポンシブレイアウトへ。
  - `URL` / `Paste` / `File` タブと、サンプル OAS のワンクリック起動チップ、さらにブラウザ側の `Recent Specs`（直近で開いた URL 履歴）および Server モード時の `Saved Configs` カードをスッキリ配置。
  - 右下固定の `built at ...` はフッター控えめ表示へ。
- **Settings（`Settings.svelte` 配下）**:
  - ラジオボタン切替を廃止し、横スクロール可能な **Tabs**（`Document` / `Request` / `Variables` / `Security` / `Links` / `Storage` / `Persist`）へ刷新。
  - `Request.svelte`（`width: 30%`, `50%`）、`Variables.svelte`（`width: 20%`, `45%`）、`Security.svelte`（`width: 60%`）のインライン固定幅をすべて撤廃し、モバイル 1 カラム・PC グリッドへ統一。
  - ヘッダーや変数の各行に削除ボタンを追加し、使い勝手を向上。

---

## 5. 段階的移行ロードマップ

既存機能を壊さず着実に進めるため、4 フェーズに分割して実装する。各フェーズ完了ごとに `pnpm run check` / `pnpm run test` / `pnpm run build` を通す。

### Phase 1: UI 基盤・デザインシステム構築
- **作業内容**:
  - Tailwind CSS v4（`@tailwindcss/vite`）、`bits-ui`、`@lucide/svelte`、`clsx`、`tailwind-merge`、`tailwind-variants` を導入。
  - `src/app.css` にデザイントークン（Light / Dark CSS 変数）とベーススタイルを構築（SMUI と一時共存する間はスタイル競合しないようスコープ管理）。
  - `src/lib/components/ui/` に shadcn-svelte ベースの基本コンポーネント一式を整備。
  - `src/lib/stores/theme.ts`（System / Light / Dark 切替）と `ThemeToggle.svelte` を実装。
- **完了条件**: 既存画面が壊れず動作し、新 UI プリミティブがライト／ダーク両方で描画できる。

### Phase 2: アプリシェル・ナビゲーション・お気に入り基盤
- **作業内容**:
  - Svelte 非依存ロジック実装＆単体テスト作成：
    - `src/lib/types/favorite.ts` & `src/lib/restful/favorite.ts`
    - `src/lib/restful/breadcrumbs.ts`
  - `RestfulComponentConfig.storage.favorites`、`ServerConfig.favorites`、`RestfulSvelteAdapter.ts`、`ConfigRestfulApi.svelte`、`Persist.svelte` への Favorites 永続化統合。
  - `AppShell.svelte`（統一 TopBar）、レスポンシブ Sidebar / Mobile Drawer、`PathTreeView.svelte`（検索＋メソッド色バッジ）、`FavoritesList.svelte`、`ApiTopDashboard.svelte`、`QuickJumpDialog.svelte`（`Cmd/Ctrl + K`）、`LogPanel.svelte`（ボトムシート化）を実装。
  - `RestfulApiContent.svelte` から `300ms` 遷移遅延を撤廃。
- **完了条件**: PC／スマホ双方でナビゲーション・お気に入り登録/参照（Session & ConfigStore）・ログ表示がスムーズに動作し、単体テストが通る。

### Phase 3: Operation 画面 & レスポンスビュー全面刷新
- **作業内容**:
  - `Operation.svelte`: パンくず、同パスメソッド切替、FavoriteButton、Inspect Schema シート、折りたたみ式リクエストバー、生デバッグ出力削除。
  - `ParamsForm.svelte` & `BodyEditor.svelte`: レスポンシブフォーム、`Load from GET`・履歴メニュー整理、`svelte-jsoneditor` ダーク対応＋スマホ全画面編集モーダル。
  - `ResponseViiewer.svelte`:
    - `ObjectNestableDataTable.svelte` & `GeneralDataTable.svelte` の新 UI 刷新（既存全機能維持）。
    - `ResourceCardList.svelte`（スマホ向けカードリスト）新設。
    - `ResourceDetailView.svelte`（単一リソース Key-Value 詳細ビュー＋リンク対応）新設。
    - `PathLinkColumn.svelte`（PC Popover / Mobile Bottom Sheet・英語統一）＆ `QuickAddLink.svelte` 刷新。
    - `GeneralJsonCard.svelte` のコピーボタン修正・折り返しトグル対応。
- **完了条件**: 一覧（Table/Cards）→ ドリルダウン → 単一リソース詳細（Detail）→ 同パス PUT 編集の一連の REST ワークフローが PC・スマホ両方で快適に完結する。

### Phase 4: Explorer・Settings 刷新 & SMUI 完全撤去・総合検証
- **作業内容**:
  - `ExplorerPage.svelte`、`SpecSourceSwitcher.svelte`、`UrlBasePage.svelte`、`PasteSpecForm.svelte`、`FileSpecForm.svelte`、`ConfigList.svelte`、`Recent Specs` を新 UI へ刷新。
  - `Settings.svelte` および配下 7 タブ（`Document`, `Request`, `Variables`, `Security`, `Links`, `Storage`, `Persist`）を新 UI へ刷新。
  - SMUI / MDC 関連パッケージ・テーマファイル・`app.html` の SMUI 参照・`package.json` の `smui-theme-*` スクリプトを完全削除。
  - Playwright E2E テストのセレクタ更新（`.mdc-*` 依存の除去）およびモバイルビューポート（`390×844`）テスト追加。
  - Static ビルド（`build:gh-pages`）および Server ビルド（`build`）双方の動作確認。
- **完了条件**: SMUI 依存ゼロ、全単体テスト・E2E テスト・`svelte-check`・`eslint`・Static/Server 両ビルドがグリーン。

---

## 6. テスト・検証方針

- **単体テスト（Vitest）**:
  - `favorite.ts`: Endpoint / Resource の作成、一致判定、URL 生成、マイグレーション／バリデーション。
  - `breadcrumbs.ts`: パス分割、バインド済みパラメータ解決、親 GET リンク有無判定。
  - `responseDetail.ts`: 単一オブジェクトのプロパティ整形・リンク列マッチング。
  - 既存の `linkMapping.test.ts`, `specSource.test.ts`, `ObjectStore.test.ts`, `ServerSupport.test.ts`, `variables/*.test.ts` がすべて継続パスすること。
- **E2E テスト（Playwright）**:
  - Desktop (`1280×800`) と Mobile (`390×844`) の2サイズで主要フローを検証：
    - OpenAPI 読み込み → Path Tree 検索 → 一覧 GET（PC: Table / Mobile: Cards）→ PathLink ドリルダウン → 単一リソース Detail → 同パス PUT 切替 → Favorites 登録＆再アクセス → Settings 変更 → LogPanel 開閉。
- **静的検証・ビルド**:
  - `pnpm run check`（`svelte-check`）
  - `pnpm run lint`
  - `pnpm run build`（Server モード）および `pnpm run build:gh-pages`（Static モード）
