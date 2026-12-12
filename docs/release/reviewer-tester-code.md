# Reviewer tester code · 审核专用测试邀请码

## English

For the release operator. The reviewer uses the same connection screen and features as other testers. A separate invitation reserves device slots. It does not bypass service limits.

### Before submission

1. Confirm which API the submitted build uses. In a private terminal at the repository root, use that environment’s approved `DATABASE_URL` and installed workspace dependencies. Check that the API is ready, migrations are current, tester invitations are required and new connections are open. Check network, global enrollment and reading capacity. A successful health check alone does not prove that a reviewer can connect.
2. List invitations and pick a unique label using the build number and review round. The command shows device counts and revocation status. It does not show codes. The commands below use an illustrative label. Replace it with your own unused label.

   ```sh
   node lib/db/scripts/invites.mjs list
   ```

3. Create one dedicated invitation. The example reserves five active devices, one for a verification run and four for review. Adjust for the review plan. The script allows 1 to 20 and defaults to 3.

   ```sh
   node lib/db/scripts/invites.mjs create --label "app-review-build42-round1" --max-devices 5
   ```

4. Save the eight-character code from that output directly to the team’s private credential store. Only its hash is stored in the database. Keep the terminal output private, including the suggested link. Never put the code in Git, screenshots, logs, public TestFlight copy or the general tester invitation.
5. On a spare device with no prior Hint session, use the exact review build and code. Follow the [App Review notes](app-review-notes.md) from Begin through Connect, the sample profile and consent. Open Today’s letter, add a Daily note, complete a Tarot reading, reopen History and check Privacy Policy and Support. Relaunch and verify the same saved letter. Preserve existing installations. A device that skips the code prompt cannot verify first entry.
6. Run the list command again. Confirm that the correct label is active and has spare slots. Paste one language of the notes into the private App Review information in App Store Connect. Replace `{{REVIEWER_CODE}}` there only and verify the actual code is present. Include a monitored contact. Use the private Beta App Review notes for a separate TestFlight review if needed.

### During and after review

Keep the service and invitation active through review and any resubmission. If the code fails, check the target environment, label, device count and retry time before trying again. For a lost or full code, create a replacement with a fresh label, verify it and update the private notes. Inform the reviewer through the review channel if review is underway. A new code will not clear a network rate limit.

Only after review and any retest are complete, confirm that the exact label belongs solely to this review and retire it when authorized. Revocation affects **every active invite with that label** and blocks its enrolled devices on their next request. It does not erase their records. Run the list command afterward to verify the revoked status.

```sh
node lib/db/scripts/invites.mjs revoke --label "app-review-build42-round1"
node lib/db/scripts/invites.mjs list
```

## 简体中文

供负责提交版本的同事使用。审核人员使用和其他测试人员相同的连接页面及功能。单独创建邀请码可以预留设备名额，服务端的使用限制仍然适用。

### 提交前

1. 确认送审版本实际连接的 API。在私密终端中进入仓库根目录，使用已安装的项目依赖及对应环境获授权的 `DATABASE_URL`。确认服务就绪、数据库迁移已完成、测试邀请码验证已开启，且允许新设备连接。检查同一网络及全局的注册额度和解读服务余量。仅通过健康检查，无法确认审核人员能顺利连接。
2. 列出已有邀请码，按构建号和审核轮次选一个从未使用过的标签。列表会显示设备数及撤销状态，不显示邀请码原文。以下命令中的标签仅为示例，请换成本次审核的唯一标签。

   ```sh
   node lib/db/scripts/invites.mjs list
   ```

3. 创建一个审核专用邀请码。示例预留 5 台设备，其中 1 台用于提交前验证，另外 4 台留给审核人员。可按需调整，允许范围为 1 到 20 台，默认 3 台。

   ```sh
   node lib/db/scripts/invites.mjs create --label "app-review-build42-round1" --max-devices 5
   ```

4. 创建时会显示 8 位邀请码。请立即将其保存到团队的私密凭据库，数据库只保留哈希值。终端输出及其中的邀请链接都应保密。请勿把邀请码写入 Git、截图、日志、公开的 TestFlight 测试说明或普通测试邀请。
5. 用一台从未连接过 Hint 的备用设备，安装实际送审版本，使用本次审核邀请码。按照[审核备注](app-review-notes.md)从“开始”进入“连接”，填写示例资料并查看服务授权说明。打开今日的信，在“每日”写一句话，完成一次塔罗解读，再到“历史”查看。检查“隐私政策”和“支持”。重新打开应用，确认保存的信仍在。请保留其他设备上的原有安装。已自动跳过邀请码页面的设备无法验证首次连接流程。
6. 再次运行列表命令，确认对应标签仍有效且有空余名额。选择一种语言，将审核备注正文粘贴到 App Store Connect 的非公开 App 审核信息中。只在该处替换 `{{REVIEWER_CODE}}`，核对实际邀请码，并留下能及时联系到人的方式。如需单独进行 TestFlight 测试版审核，请使用相应的非公开审核备注栏。

### 审核期间及结束后

审核及重新提交期间，请保持服务和邀请码有效。连接失败时，先核对目标环境、标签、设备数和重试时间。若原码遗失或设备名额已满，用新标签创建替代码，验证后更新非公开审核备注。如果审核已经开始，请通过审核沟通渠道告知对方。更换邀请码无法解除网络限流。

等审核和复测都结束后，确认该标签仅用于本次审核，获授权后方可撤销。撤销会影响**该标签下所有仍有效的邀请码**，已连接的设备从下一次请求起将无法继续访问，原有记录仍会保留。最后再次查看列表，确认状态已变为已撤销。

```sh
node lib/db/scripts/invites.mjs revoke --label "app-review-build42-round1"
node lib/db/scripts/invites.mjs list
```
