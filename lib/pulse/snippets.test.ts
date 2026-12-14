import { test } from "node:test"
import assert from "node:assert/strict"
import { ageText, checkinCurl, everyMinutes, githubDeployStep, publicUrl } from "./snippets.ts"

const API = "https://api.ypfafrica.org/api/v1/"

test("public URLs sit under pulse-public without a double slash", () => {
  assert.equal(publicUrl(API, "/deploys"), "https://api.ypfafrica.org/api/v1/pulse-public/deploys")
})

test("the check-in example carries the key and never a secret", () => {
  const s = checkinCurl(API, "nightly-sync")
  assert.match(s, /pulse-public\/checkin\/nightly-sync/)
  assert.match(s, /\$PULSE_CHECKIN_SECRET/)
  assert.doesNotMatch(s, /pcs_/)
})

test("the GitHub step names the app and environment and signs timestamp.body", () => {
  const s = githubDeployStep(API, "Finance", "production")
  assert.match(s, /app:"Finance",env:"production"/)
  assert.match(s, /printf '%s\.%s' "\$TS" "\$BODY"/)
  assert.match(s, /x-pulse-signature/)
  assert.match(s, /secrets\.PULSE_DEPLOY_SECRET/)
  assert.doesNotMatch(s, /pdh_/)
})

test("ages read as people say them", () => {
  assert.equal(ageText(30), "30 minutes")
  assert.equal(ageText(26 * 60), "26 hours")
  assert.equal(ageText(62 * 1440), "62 days")
  assert.equal(everyMinutes("daily"), 1440)
})
