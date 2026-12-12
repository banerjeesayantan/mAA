# 03 — Design System

## Visual direction

Clean, fresh, premium, warm, calm, modern and emotionally respectful. Avoid a clinical dashboard, excessive gradients, clutter, gamification and manipulative emotional cues.

## Layout principles

- Avatar-first main screen.
- Minimal persistent controls.
- Agent list in compact drawer.
- Agent-specific settings in a dedicated screen.
- Account billing separated from agent management.
- Use consistent spacing, readable type and touch targets.
- Support small Android screens, large text and screen readers.

## Design tokens

Define tokens centrally for:

- Color: background, surface, text, muted text, border, primary, success, warning, error.
- Typography: display, heading, body, caption, label.
- Spacing scale.
- Radius scale.
- Elevation.
- Motion durations and easing.
- Icon sizes.
  Do not scatter raw hex values or spacing values across components.

## Core components

Button, icon button, avatar stage, agent row, status pill, composer, upload tile, training progress row, settings row, subscription plan card, confirmation dialog, toast, empty state, error state, skeleton.

## Avatar states

- Idle: calm subtle motion.
- Listening: visible microphone/listening cue.
- Thinking: restrained processing animation.
- Speaking: synchronized animation where available.
- Paused: clear paused label and no recording.
- Error: retry/help state.

## Accessibility

- Contrast meets WCAG AA where applicable.
- Minimum touch target follows platform accessibility guidance.
- Dynamic text scaling.
- Screen-reader names for all controls.
- Do not rely on colour alone for status.
- Provide text alternatives to voice interactions.
