# Roadmap

- [x] Deliver compiled CSS, JavaScript, images, and fonts through protected asset grants.
- [x] Inline stylesheets and keep repository credentials out of browser asset URLs.
- [x] Publish and verify live subdomain routing and a real styled GitHub preview; IBONA's uploaded HTML has no body, and inaccessible repositories still require valid GitHub access.

- [x] Isolate every live-updates subscriber and clean up channels on unmount.
- [x] Show actionable connected-repository and uploaded-source errors.
- [x] Add in-place preview and live-update retry controls to the workspace.
- [x] Verify the affected workspace loads without a page crash.
- [x] Protect preview POST requests from redirect method downgrades and verify a signed-in preview build.

- [x] Test Deploy live as a temporary account and inspect the resulting styled public page.
- [x] Check existing live subdomains and run the 10 asset/preview regression tests.
- [x] Record partial-pass evidence and unresolved production asset failures in .lovable/reviews/live-deployment-check.md.
