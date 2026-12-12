# Live deployment end-to-end check

## Result
Partial pass. A real public GitHub repository deployed successfully through the signed-in **Deploy live** button and rendered styled HTML on a newly assigned HTTPS subdomain. Asset delivery is not healthy in production.

## Checks
- Signed in as a temporary test user, not the owner's account.
- Clicked Deploy live in the local running dashboard against the shared production backend. The button showed Deploying, returned to enabled, and displayed the success notice.
- Deployment persisted online; published_builds contained the pinned GitHub commit and home-page snapshot; Cloudflare created the project CNAME.
- Public Chromium visit rendered octocat/octocat.github.io, including its actual heading, 42px heading font and rgb(33,33,33) body background. Screenshot visually confirmed inline CSS and layout.
- Signed blacktocat.png request through the project subdomain returned HTTP 200 **text/html**, not image/png.
- The same signed path requested directly on deploy-spark-africa.lovable.app returned HTTP 500. Published logs show the failure but no actionable application exception stack.
- Ten existing asset/signature/preview-transport regression tests passed. Latest available build log says build OK.

## Existing live projects inspected
- rapid-systems-maintenance and elysian-grants: HTTP 200 but show repository README preview content rather than compiled application pages.
- ibona: HTTP 200, metadata but blank visible body.
- it: text and some styling render; image and icon-font URLs return HTML, not their binary content.
- egreed-flow: explicit repository-access failure notice.

## Limits
- Authenticated Deploy live was exercised at localhost, not in the published dashboard. Its resulting public site and published handlers were checked live.
- No existing owner's project was redeployed or modified.
- Full multipage navigation and compiled application's JavaScript runtime were not verified successfully.
- No claim that production asset delivery passes, or that a complete Vercel/Netlify-equivalent build runtime exists.
- Test database projects and dependent rows were deleted by their recorded IDs. Five identifiable test CNAMEs were deleted. An unmatched e2e-af2841f8ed record was left untouched rather than deleting an unverified record.

## Follow-up findings
1. Diagnose the production signed-asset HTTP 500 with an actionable server exception.
2. Verify deployed wildcard worker forwards signed asset paths unchanged.
3. Replace README fallback snapshots with verified compiled build output where applicable.
4. Upload serving must support the actual image/font files and paths; HTTP 200 HTML is not successful asset delivery.
