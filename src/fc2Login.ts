import { WebDriver } from "selenium-webdriver";

export type LoginState = {
  hostname: string;
  pathname: string;
  challenge: boolean;
  passwordVisible: boolean;
  logoutVisible: boolean;
  managementVisible: boolean;
  editorVisible?: boolean;
};

export function isBlogAdminAuthenticated(state: LoginState): boolean {
  return state.hostname === "admin.blog.fc2.com" &&
    state.pathname === "/control.php" &&
    !state.challenge && !state.passwordVisible &&
    state.managementVisible && (state.logoutVisible || state.editorVisible === true);
}

export async function waitForFc2Login(driver: WebDriver, timeoutMs = 300000) {
  await driver.wait(async () => {
    // Only return classification flags. Do not collect codes, tokens, URLs with
    // query strings, cookies, or page text in application logs.
    const state = await driver.executeScript<LoginState>(function () {
      const visible = (element: Element) => {
        const style = window.getComputedStyle(element);
        return style.display !== "none" && style.visibility !== "hidden" &&
          element.getClientRects().length > 0;
      };
      const controls = Array.from(document.querySelectorAll("a, button, input[type=submit]"))
        .filter(visible);
      const labels = controls.map(element =>
        (element.textContent || (element as HTMLInputElement).value || "").trim());
      const body = document.body?.innerText || "";
      const hasLabel = (pattern: RegExp) => labels.some(label => pattern.test(label));
      // The new editor does not always expose a visible logout link.
      // Require multiple administrative controls AND an actual editing surface.
      const editorVisible = hasLabel(/新しく記事を書く|新しい記事を書く/) &&
        hasLabel(/記事の管理/) && hasLabel(/コメントの管理/) &&
        hasLabel(/記事を保存/) &&
        Array.from(document.querySelectorAll("textarea, [contenteditable=true], iframe" )).some(visible);
      return {
        hostname: location.hostname,
        pathname: location.pathname,
        challenge: /認証コード|確認コード|ワンタイムパスワード|セキュリティコード|verification code|one.time password/i.test(body) &&
          Array.from(document.querySelectorAll("input:not([type=hidden])")).some(visible),
        passwordVisible: Array.from(document.querySelectorAll("input[type=password]")).some(visible),
        logoutVisible: labels.some(label => /ログアウト|log\s*out|sign\s*out/i.test(label)),
        managementVisible: hasLabel(/新しく記事を書く|新しい記事を書く|記事を書く|記事の管理|過去の記事の管理|環境設定/),
        editorVisible,
      };
    });
    return isBlogAdminAuthenticated(state);
  }, timeoutMs, "FC2ログイン完了を確認できませんでした。手動認証の待機時間（5分）を超過しました。", 1000);
}
