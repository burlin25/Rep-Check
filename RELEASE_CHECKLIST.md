# RepCheck release checklist

This is the working release plan for taking RepCheck from the current local web MVP to a production-backed iOS app.

## Completed in the current hardening pass

- [x] Five-item navigation: Feed, People, plus, Chats, Profile.
- [x] Streaks are available from Profile without taking a bottom-nav slot.
- [x] The centered plus button opens the workout composer.
- [x] Signed-in sessions refresh the community feed when the tab returns to the foreground and every 15 seconds while visible.
- [x] Added a connection-retry screen instead of silently showing sign-in when the server is unavailable.
- [x] Added a React error boundary with a reload path for unexpected UI errors.
- [x] Added `GET /api/health` for deployment health checks.
- [x] Disabled Express fingerprinting and trusted one production proxy hop so secure cookies and same-origin checks work behind a TLS load balancer.
- [x] `npm run lint`, `npm run build`, and mobile-width overflow checks pass.

## P0 — required before TestFlight or App Store submission

### Native product

- [ ] Add an iOS target (Capacitor or a native Swift shell) with a stable bundle identifier.
- [ ] Configure the production API URL for the native build; the current app assumes same-origin `/api/social` requests.
- [ ] Add the App Store icon set, launch/splash treatment, app name, version, and build number.
- [ ] Test camera/photo-library permissions, image upload, safe areas, keyboard behavior, rotation, and poor connectivity on physical iPhones.

### Production backend and data

- [ ] Deploy the Node/Express server over HTTPS.
- [ ] Replace the local JSON file and local image directory with managed durable storage, or attach and back up a production disk. Never use the developer laptop as the production data store.
- [ ] Configure encrypted environment secrets, backups, restore drills, log retention, rate-limit monitoring, and a deployment rollback path.
- [ ] Add a real database migration strategy before multiple server instances are used.
- [ ] Configure the production health check to use `/api/health` and verify cookie/session behavior through the proxy.

### Account lifecycle and safety

- [ ] Verify email ownership and provide password reset/recovery.
- [ ] Add account deletion and data export flows.
- [ ] Add report, block, mute, and moderation/admin workflows for user-generated posts, comments, photos, and group messages.
- [ ] Add abuse/spam controls beyond the in-memory rate limiter and define an incident response owner.
- [ ] Write and publish Terms of Use, Privacy Policy, Community Guidelines, and support/contact information.
- [ ] Record the user’s acceptance of the current Terms/Privacy versions during account creation.

### Quality and observability

- [ ] Add automated API tests for auth, session expiry, follows, posts/photos, likes, comments, groups, permissions, and malformed input.
- [ ] Add browser/device smoke tests for sign-up, sign-in, posting, image upload, profile edits, streaks, discovery, and chat.
- [ ] Verify accessibility: VoiceOver labels, Dynamic Type/text scaling, contrast, focus order, reduced motion, and touch target sizes.
- [ ] Add crash/error monitoring and basic product analytics with documented consent and retention.
- [ ] Run a dependency/security audit and fix all high/critical findings.

## P1 — required for a strong public launch

- [ ] Push notifications for group messages and meaningful social activity.
- [ ] Offline-friendly drafts and clear retry behavior for failed uploads.
- [ ] Search/discovery safeguards, content pagination, image resizing/CDN delivery, and storage quotas.
- [ ] App Store Connect listing: description, keywords, screenshots for required iPhone sizes, preview video if used, age rating, support URL, privacy-policy URL, and App Privacy answers.
- [ ] TestFlight beta with representative users; triage crashes, moderation reports, and performance before widening access.

## Submission gate

RepCheck is ready to submit only when every P0 item is checked, the TestFlight build has no release-blocking defects, production restore has been rehearsed, and the App Store metadata/privacy answers match the shipped behavior.
