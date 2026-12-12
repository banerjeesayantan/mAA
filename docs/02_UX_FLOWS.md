# 02 — UX Flows and Information Architecture

## Main navigation

- Main companion screen
- Left drawer: workspace label, agent search, agent list, New Agent, Account, Help
- Top-right: Add Agent
- Bottom composer: text, upload, camera (permission-gated), microphone
- Agent row three-dot menu: View, Edit, Delete

## Agent View

Overview, identity/personality, memory, knowledge/files, training jobs, voice/language, conversations, permissions/safety, activity.

## Agent Edit

Rename, avatar, persona, language, voice, memory preferences, upload management, permissions and safety. Do not expose account payment methods here.

## Account settings

Profile, login/security, subscription plan, payment management, invoices/receipts, restore purchases, cancel/manage subscription, export account data, delete account.

## Onboarding

1. Welcome and clear AI/privacy disclosure.
2. Sign up/sign in.
3. Create first agent.
4. Configure basic identity and communication settings.
5. Upload material or skip.
6. Explain that processing continues in background and unreviewed extraction is not guaranteed truth.
7. Optional guardian/child setup when relevant.
8. Enter companion screen.

## Agent creation

Create an empty private agent namespace first. Uploads and configuration are attached to that agent. Do not clone data from existing agents.

## Subscription flow

- Show plan name, exact price, billing interval, renewal terms, included limits, overage behaviour and cancellation path before purchase.
- Monthly and annual options must be equally understandable.
- No preselected paid option that misleads users.
- Provide restore purchases.
- Show active plan and next renewal date from verified billing state.
- Link to platform subscription management/cancellation.
- Never remove access immediately after cancellation if the store entitlement remains active through the paid period.

## Error and empty states

Design explicit states for no agents, no memories, no files, upload failure, processing failure, no microphone permission, network unavailable, payment pending, expired subscription and restore-purchase failure.
