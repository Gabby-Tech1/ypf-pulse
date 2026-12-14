/**
 * The copy-paste snippets Pulse shows next to a secret: a check-in call for a scheduled job, and the GitHub Actions
 * step that tells Pulse a release went out. Pure text builders (no imports), so they are unit-tested with `npm test`.
 * The secret is never part of a snippet: it is a repository secret or an environment variable the person fills in.
 */

/** The public base of the API as the browser knows it, e.g. https://api.ypfafrica.org/api/v1 */
export const publicUrl = (apiUrl: string, path: string) => `${apiUrl.replace(/\/$/, "")}/pulse-public${path}`

/** A cron job or script calls this when it finishes. `ok:false` tells Pulse it ran but failed. */
export function checkinCurl(apiUrl: string, key: string): string {
  return [
    `curl -fsS -X POST "${publicUrl(apiUrl, `/checkin/${key}`)}" \\`,
    `  -H "x-checkin-secret: $PULSE_CHECKIN_SECRET" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"ok": true}'`,
  ].join("\n")
}

/**
 * The last step of a deploy job in a repository's workflow. It signs the notice with the hook's secret
 * (HMAC-SHA256 over "timestamp.body", as services/run/deploys.ts checks it) and posts it to Pulse.
 */
export function githubDeployStep(apiUrl: string, app: string, env: string): string {
  return `# Add the secret once: repository Settings > Secrets and variables > Actions > New repository secret
#   Name: PULSE_DEPLOY_SECRET   Value: the secret Pulse showed you (it is shown only once)
# Then add this as the LAST step of the job that deploys ${app} (${env}).
- name: Tell YPF Pulse about this release
  if: always()
  env:
    PULSE_DEPLOY_SECRET: \${{ secrets.PULSE_DEPLOY_SECRET }}
    JOB_STATUS: \${{ job.status }}
    COMMIT_MESSAGE: \${{ github.event.head_commit.message }}
  run: |
    STATUS=failed; [ "$JOB_STATUS" = "success" ] && STATUS=success
    NOTE=$(printf '%s' "$COMMIT_MESSAGE" | head -n 1 | cut -c1-280)
    BODY=$(jq -cn --arg commit "$GITHUB_SHA" --arg version "\${GITHUB_REF_NAME}" --arg actor "$GITHUB_ACTOR" --arg note "$NOTE" --arg status "$STATUS" \\
      '{app:"${app}",env:"${env}",version:$version,commit:$commit,actor:$actor,note:$note,status:$status}')
    TS=$(date +%s)
    SIG="sha256=$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$PULSE_DEPLOY_SECRET" | sed 's/^.* //')"
    curl -fsS -X POST "${publicUrl(apiUrl, "/deploys")}" \\
      -H "Content-Type: application/json" -H "x-pulse-timestamp: $TS" -H "x-pulse-signature: $SIG" \\
      --data "$BODY"
`
}

/** "62 days", "50 hours" for how old a backup may get. */
export function ageText(min: number): string {
  if (min >= 2 * 1440) return `${Math.round(min / 1440)} days`
  if (min >= 120) return `${Math.round(min / 60)} hours`
  return `${min} minutes`
}

/** A schedule as the person writes it, to the minutes between runs: "daily" and "every 6 hours" and "weekly". */
export function everyMinutes(label: "hourly" | "daily" | "weekly" | "monthly"): number {
  return { hourly: 60, daily: 1440, weekly: 7 * 1440, monthly: 31 * 1440 }[label]
}
