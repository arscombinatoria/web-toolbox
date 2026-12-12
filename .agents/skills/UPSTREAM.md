
## UI 監査用スキル

[Impeccable 4.13.8](https://github.com/pbakaus/impeccable/tree/d5d8b7526ed8818e8715ae446ed60dc3d949c900/.agents/skills/impeccable)（d5d8b7526ed8818e8715ae446ed60dc3d949c900）の Codex 版を収録しました。[Apache-2.0](impeccable/LICENSE) と [第三者の権利表記](impeccable/NOTICE.md) を同梱しています。更新時は同じディレクトリと権利表記を取得し、差分と実行スクリプトを確認して、この記録を更新します。

[Vercel Web Design Guidelines](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines)（18e8440f8e9eebe072fe1617bf19af957e942a97、[MIT](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/README.md#license)）は同梱の規則も一緒に更新し、SKILL.md 記載の SHA-256 と照合します。

Codex での自動選択を避けるため、各スキルの agents/openai.yaml に allow_implicit_invocation を false とする設定を追加しました。更新時もこの設定を維持します。

Impeccable の reference 内の extract.md、harden.md、optimize.md は行末の空白と末尾の空行を整理しました。実行時に専用エンジンがない場合、ランチャーは対応版のダウンロードとチェックサムの照合を行います。
