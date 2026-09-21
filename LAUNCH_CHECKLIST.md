# 🚀 Gutsy Launch Checklist

**Target Launch Date:** [Enter date]  
**Status:** In Progress

---

## 📱 App Store Submission

### App Store Screenshots & Description
- [ ] Take 5-6 high-quality screenshots of key flows:
  - [ ] Onboarding welcome
  - [ ] Scan result with scores
  - [ ] Better alternatives
  - [ ] Profile/streaks
  - [ ] Premium features
- [ ] Write App Store description (160 chars)
- [ ] Write subtitle/tagline
- [ ] Select 2-3 primary keywords (e.g., "gut health", "food scanner", "nutrition")
- [ ] Write keyword field (up to 100 chars)
- [ ] Add app preview video (optional but recommended)

### App Icon & Assets
- [ ] 1024x1024 app icon finalized and tested
- [ ] App icon looks good at all sizes (check 60x60, 120x120)
- [ ] Privacy icon (if using Camera/Photo Library)
- [ ] Alternative app icons (optional)

### App Store Metadata
- [ ] App name: "Gutsy"
- [ ] Subtitle: [Your tagline]
- [ ] Primary Category: Health & Fitness
- [ ] Secondary Category: Lifestyle
- [ ] Age Rating: 4+ (confirm with questionnaire)
- [ ] Content Restrictions: None
- [ ] Export Compliance: Confirm no encryption restrictions

### Support & Legal
- [ ] Privacy Policy URL: https://gutsyapp.vercel.app/privacy
- [ ] Terms of Service URL: https://gutsyapp.vercel.app/terms
- [ ] Support email: gutsyai.app@gmail.com
- [ ] Support website: https://gutsyapp.vercel.app
- [ ] Copyright: © 2026 Gutsy (or your legal entity)

---

## 🔧 In-App Fixes & Polish

### Critical Links
- [ ] Update website footer (app/create-account.tsx):
  - [ ] "Terms of Service" is tappable → navigates to `/profile/terms-of-use`
  - [ ] "Privacy Policy" is tappable → navigates to `/profile/privacy`
- [ ] Update website hero `#download` links:
  - [ ] Replace with real App Store URL once live
  - [ ] Test all links work
- [ ] Test all external links (email, website, etc.)

### Onboarding & First Experience
- [ ] Onboarding flow completes without crashes (15 screens)
- [ ] First scan works flawlessly (camera, barcode, gallery)
- [ ] Sign-up flow works (email + password, Google, Apple)
- [ ] Login flow works for returning users
- [ ] Forgot password flow works

### Core Features
- [ ] Photo scanning identifies foods correctly
- [ ] Barcode scanning works reliably
- [ ] Scores display correctly (0-100 Gutsy Score + 4 impact chips)
- [ ] Better alternatives show relevant results
- [ ] Streaks display and calculate correctly
- [ ] Profile page loads without errors
- [ ] Settings page functional

### RevenueCat Integration
- [ ] Free tier works (3 scans/day limit enforced)
- [ ] Premium subscription displays correctly
- [ ] Restore purchases works
- [ ] Subscription cancellation flows correctly
- [ ] Premium features unlock after purchase
- [ ] Test in sandbox mode before launch

### Performance & Crashes
- [ ] App doesn't crash on first launch
- [ ] No crashes during onboarding
- [ ] No crashes during scanning
- [ ] No memory leaks during extended use
- [ ] Load times are reasonable (<2 sec per screen)
- [ ] Handle poor network gracefully

---

## ⚠️ App Store Rejection Prevention

### Payment & Monetization (Guideline 3.1, 3.1.2)
- [ ] **No external payment links** — all premium purchases go through in-app purchase only
- [ ] No links to websites offering cheaper subscriptions
- [ ] No "Buy Premium" links that direct to web checkout
- [ ] RevenueCat correctly configured (don't show web payment option in app)
- [ ] Free trial period clearly explained
- [ ] Subscription terms visible before purchase (duration, auto-renewal, cancellation info)
- [ ] Verify app store price matches RevenueCat settings
- [ ] **No misleading trial offers** — "Free 3-day trial" is clear and honest

### Privacy & Data (Guideline 5.1)
- [ ] Privacy Policy fully explains what data you collect (scans, photos, user profile)
- [ ] Privacy Policy covers how long data is retained
- [ ] Privacy Policy explains third-party integrations (Supabase, RevenueCat, GPT-4 Vision)
- [ ] Users can delete their account + all data from within the app
- [ ] Account deletion actually removes data (test this!)
- [ ] No selling/sharing user data without explicit consent
- [ ] Camera/Photo Library usage reason is clear in-app
- [ ] Location data collection (if any) justified and disclosed

### Health Claims & Disclaimers (Guideline 4.2.4)
- [ ] **No medical claims** — "predict" is okay, "cure" or "treat" is not
- [ ] Health disclaimer visible somewhere in app (Settings or About)
- [ ] Don't claim to diagnose conditions (e.g., no "detect IBS" or "diagnose bloating")
- [ ] Don't promise guaranteed results (e.g., no "eliminate bloating")
- [ ] Phrasing: "may help", "suggests", "shows patterns" — NOT "will fix" or "cures"
- [ ] Review all on-screen text for over-claims
- [ ] If screenshots show medical-looking UI, tone it down (not a medical device)

### Crashes & Performance (Guideline 2.1)
- [ ] **App doesn't crash on launch** — test on physical device
- [ ] **App doesn't crash during critical flows:**
  - [ ] Onboarding completion
  - [ ] First scan (camera, barcode, gallery)
  - [ ] Subscription purchase
  - [ ] Sign-up and sign-in
  - [ ] Account deletion
- [ ] App doesn't hang for >5 seconds on any screen
- [ ] No infinite loading spinners
- [ ] Network timeouts handled gracefully (show error, allow retry)
- [ ] Test on poor connection (throttle network in dev tools)

### App Functionality (Guideline 2.3.1)
- [ ] **Core feature works without paid content:**
  - [ ] Users can scan at least 1 meal to see results
  - [ ] Free tier works as advertised (3 scans/day limit enforced)
  - [ ] Premium paywall doesn't prevent basic functionality
- [ ] "Get the app" buttons and links work (no placeholder URLs)
- [ ] No broken features marked as "coming soon"
- [ ] If you mention features in description, they must be in the app
- [ ] Settings page has functioning options

### Metadata & Screenshots (Guideline 5.2.3)
- [ ] Screenshots are **actual app screenshots**, not mock-ups or renderings
- [ ] Screenshots don't show fake data or unreal results
- [ ] Screenshots don't include competitor app names
- [ ] Screenshots show real features (not vaporware)
- [ ] No "beta", "test", or "demo" in app name or screenshots
- [ ] No misleading before/after comparisons (if showing results)
- [ ] App name matches what's on the home screen
- [ ] No profanity or offensive content in screenshots

### URLs & Deep Links (Guideline 5.1.3)
- [ ] Privacy Policy URL loads correctly (test it!)
- [ ] Terms of Service URL loads correctly (test it!)
- [ ] Support email is monitored (don't use a fake address)
- [ ] Support website URL works
- [ ] No 404 errors on legal page URLs
- [ ] Links don't redirect to App Store or competitor apps

### Permissions (Guideline 5.3)
- [ ] Only request Camera permission (don't request Photo Library unless needed)
- [ ] Permission requests have clear reason text
- [ ] Don't request permissions you don't actually use
- [ ] No "accept all permissions" dark pattern
- [ ] App works with permission denials (graceful fallback)

### Content & Age Rating (Guideline 1.3)
- [ ] No profanity in app text or user-generated content handling
- [ ] No sexual or violent content
- [ ] No references to illegal drugs or activity
- [ ] Age rating (4+) is appropriate for content
- [ ] Parental controls (if applicable)

### Technical Issues (Guideline 2)
- [ ] App uses current iOS APIs (no deprecated methods)
- [ ] No console errors or warnings (run `console.error` tests)
- [ ] No infinite redirects or routing loops
- [ ] Proper error handling for network failures
- [ ] No hardcoded test API keys or credentials in build
- [ ] No console logs left in production code (or minimal, non-sensitive logs)
- [ ] Background modes properly configured (if used)
- [ ] No App Store/Play Store links in external links

### Device Compatibility (Guideline 4.5)
- [ ] App works on iPhone SE (smallest screen)
- [ ] App works on iPhone 15 Plus (largest screen)
- [ ] No crashes on older iOS versions (test iOS 15+)
- [ ] Landscape mode works (or is locked if not supported)
- [ ] Safe area respected (notch, Dynamic Island, home indicator)
- [ ] All interactive elements are ≥44pt touch targets

### Account & Sign-In (Guideline 5.1.1)
- [ ] Sign-in with Apple is included (required if offering third-party sign-in)
- [ ] Email + password sign-up works (or Apple only is fine)
- [ ] Forgot password flow works
- [ ] Account deletion flow is obvious and works
- [ ] No forced sign-in before trying the app (free trial should work without account)
- [ ] User data is preserved after sign-out/sign-in

### Offline Functionality (Guideline 2.1)
- [ ] App shows appropriate message when offline
- [ ] App doesn't crash when network is lost mid-operation
- [ ] Graceful handling of slow/flaky connections
- [ ] No infinite "loading" states

---

## 🧪 Testing

### TestFlight Beta
- [ ] Internal testing (team + trusted users) — 1 week minimum
- [ ] External beta (100+ beta testers) — 2 weeks
- [ ] Collect feedback and prioritize critical bugs
- [ ] Fix critical bugs before App Store submission

### Device Testing
- [ ] Test on iPhone 12, 13, 14, 15 (if possible)
- [ ] Test on iPhone SE (small screen)
- [ ] Test on latest iOS version
- [ ] Test on iOS 15+ (check deployment target)
- [ ] Test Dark Mode
- [ ] Test Landscape orientation (if supported)

### Functionality Testing
- [ ] Sign up → Onboarding → First scan → Save result
- [ ] Subscription flow: View premium → Subscribe → Unlock features
- [ ] View history & statistics
- [ ] Edit profile preferences
- [ ] Delete account flow

### Accessibility
- [ ] VoiceOver works on key screens
- [ ] Color contrast meets WCAG AA standards
- [ ] Buttons are 44pt minimum touch targets
- [ ] No text is smaller than 11pt

---

## 📊 Analytics & Monitoring

### Setup
- [ ] Firebase/Segment connected (if using)
- [ ] Event tracking for key flows:
  - [ ] Onboarding complete
  - [ ] First scan
  - [ ] Subscribe/purchase
  - [ ] Share result (if feature exists)
- [ ] Crash reporting enabled (Firebase Crashlytics)
- [ ] Test analytics data appears in dashboard

### Error Monitoring
- [ ] Sentry or similar error tracker configured
- [ ] Alert rules set up for critical errors
- [ ] Team has access to error dashboard

---

## 💰 Monetization

### Subscription Setup
- [ ] RevenueCat project configured
- [ ] App Store Connect subscriptions set up:
  - [ ] Premium Monthly ($12.99)
  - [ ] Premium Annual ($99)
  - [ ] Lifetime ($199) — optional
- [ ] Test all subscription SKUs in sandbox
- [ ] Billing grace period configured (if desired)
- [ ] Introductory offer tested (optional)

### Payment Processing
- [ ] All payment flows tested end-to-end
- [ ] Receipts generated correctly
- [ ] Refund policy documented
- [ ] Tax/VAT handling correct for each region

---

## 🌐 Website & Marketing

### Website Polish
- [ ] gutsyapp.vercel.app loads without errors
- [ ] All pages render correctly (mobile + desktop)
- [ ] Privacy Policy page works: /privacy
- [ ] Terms of Use page works: /terms
- [ ] "Get the app" button has correct App Store link (post-launch)
- [ ] Mobile-responsive design works on all devices

### Pre-Launch Marketing
- [ ] Launch day announcement written (email/social)
- [ ] Product Hunt post drafted (if launching there)
- [ ] Social media posts drafted for TikTok, Instagram, Twitter
- [ ] Influencer/beta tester list created
- [ ] Press release drafted (optional)
- [ ] Email list built (waitlist → launch notification)

### Post-Launch
- [ ] Marketing emails scheduled
- [ ] Social media calendar planned for first 2 weeks
- [ ] Monitoring reviews/feedback on App Store

---

## 🔐 Legal & Compliance

### Privacy & Data
- [ ] GDPR compliance review (if serving EU users)
- [ ] CCPA compliance review (if serving CA users)
- [ ] Privacy Policy covers all data collection
- [ ] Terms of Service covers limitations of liability
- [ ] User consent for camera/photo library explained in-app
- [ ] Health data handling disclosed

### App Store Review
- [ ] No external payment links in app (only in-app purchase)
- [ ] No URLs to App Store competitors
- [ ] No misleading screenshots or claims
- [ ] No beta/test builds submitted (clean version only)
- [ ] App icon doesn't use Apple trademarks

### Account Recovery
- [ ] Users can reset password
- [ ] Users can delete their account + all data
- [ ] Account deletion actually removes all user data from Supabase
- [ ] Backup/recovery process documented

---

## 📝 Documentation

### Internal
- [ ] LAUNCH_CHECKLIST.md (this file) updated
- [ ] API endpoints documented (for team reference)
- [ ] Known issues/limitations listed
- [ ] Rollback plan documented (if critical issue post-launch)

### User-Facing
- [ ] FAQ page on website (optional but helpful)
- [ ] In-app help/tips for key features
- [ ] Support email monitored daily

---

## 🎯 Pre-Launch Review (1 Week Before)

- [ ] Run full checklist one more time
- [ ] TestFlight release notes written
- [ ] App Store description finalized and approved by team
- [ ] Screenshots approved by team
- [ ] Privacy Policy and Terms reviewed by legal (if budget allows)
- [ ] RevenueCat sandbox testing complete
- [ ] Crashlytics / error monitoring active
- [ ] Database backups working
- [ ] Emergency contact list (who to call if launch fails)

---

## 🚀 Launch Day

### Final Checks
- [ ] App Store submission ready to go
- [ ] All team members notified of launch time
- [ ] Social media scheduled to post
- [ ] Email blast scheduled
- [ ] Team monitoring Crashlytics + Analytics
- [ ] Support email actively monitored

### After Launch
- [ ] Check App Store for appearance (may take 30 min - 1 hour)
- [ ] Verify app is searchable by name and keywords
- [ ] Monitor first reviews/ratings
- [ ] Check analytics for user flow
- [ ] Fix any bugs reported in first 24 hours

---

## 📊 Success Metrics (First 30 Days)

- [ ] X downloads
- [ ] Y% onboarding completion rate
- [ ] Z% first scan completion rate
- [ ] Average rating ≥ 4.0
- [ ] <0.5% crash rate

---

## 🔗 Quick Links

- **Website:** https://gutsyapp.vercel.app
- **Privacy Policy:** https://gutsyapp.vercel.app/privacy
- **Terms of Use:** https://gutsyapp.vercel.app/terms
- **App Store Connect:** [Your link]
- **RevenueCat Dashboard:** [Your link]
- **Supabase Dashboard:** [Your link]
- **Analytics Dashboard:** [Your link]
- **Email:** gutsyai.app@gmail.com

---

**Last Updated:** July 15, 2026  
**Next Review:** [Enter date]
