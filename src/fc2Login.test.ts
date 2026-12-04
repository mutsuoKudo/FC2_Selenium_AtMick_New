import assert from "assert";
import { isBlogAdminAuthenticated, LoginState, waitForFc2Login } from "./fc2Login";
import { WebDriver } from "selenium-webdriver";

const authenticated: LoginState = {
  hostname: "admin.blog.fc2.com", pathname: "/control.php",
  challenge: false, passwordVisible: false, logoutVisible: true, managementVisible: true,
};
assert(isBlogAdminAuthenticated(authenticated));
const editor = { ...authenticated, logoutVisible: false, editorVisible: true };
assert(isBlogAdminAuthenticated(editor));
assert(!isBlogAdminAuthenticated({ ...editor, challenge: true }));
assert(!isBlogAdminAuthenticated({ ...editor, passwordVisible: true }));
assert(!isBlogAdminAuthenticated({ ...editor, hostname: "example.org" }));
for (const override of [
  { challenge: true }, { passwordVisible: true }, { logoutVisible: false },
  { managementVisible: false }, { hostname: "fc2.com" },
  { hostname: "admin.blog.fc2.com.example.org" }, { pathname: "/login.php" },
]) assert(!isBlogAdminAuthenticated({ ...authenticated, ...override }));

async function testWait() {
  let polls = 0;
  const mock = {
    executeScript: async () => (++polls === 1 ? { ...authenticated, challenge: true } : authenticated),
    wait: async (condition: () => Promise<boolean>, timeout: number) => {
      assert.equal(timeout, 300000);
      assert.equal(await condition(), false);
      assert.equal(await condition(), true);
    },
  };
  await waitForFc2Login(mock as unknown as WebDriver);
  assert.equal(polls, 2);
  console.log("PASS: authentication challenge waits; authenticated dashboard succeeds; incomplete/untrusted states rejected");
}
testWait().catch(error => { console.error(error); process.exitCode = 1; });
