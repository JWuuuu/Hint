// @vitest-environment jsdom
// Keyboard focus for the demo sign-in code field in OnboardingGate's account step.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { OnboardingGate } from './OnboardingGate';

const saveLocalAccount = vi.hoisted(() => vi.fn());
vi.mock('wouter', () => ({ useLocation: () => ['/app', vi.fn()] }));
vi.mock('../../lib/auth', () => ({ useLocalAccount: () => null, saveLocalAccount }));
vi.mock('../../lib/useProfile', () => ({ useProfile: () => ({ anonId: 'isolated', profile: null, saveProfile: vi.fn(), isSaving: false }) }));
vi.mock('../../lib/i18n', () => ({ useLanguage: () => ({ t: (key: string) => key, language: 'en' }) }));
vi.mock('../../lib/LocalizedText', () => ({ translateText: (text: string) => text, LocalizedText: ({ text }: { text: string }) => <>{text}</> }));
vi.mock('./LocalProfileSwitcher', () => ({ LocalProfileSwitcher: () => null }));
// The mascot guide and welcome layout have another owner; pin the gate to its plain, guide-off path.
vi.mock('../mascot/HintGuide', () => ({
  HintGuideSlot: ({ fallback }: { fallback?: ReactNode }) => <>{fallback}</>,
  useHintGuideEnabled: () => false,
  useHintGuideGesture: () => undefined,
  useHintGuideFrames: () => {},
}));
vi.mock('../mascot/HintOnboarding', () => ({
  HintOnboardingBackdrop: () => null,
  HintOnboardingWelcome: () => null,
  onboardingGuideContext: () => 'onboarding',
}));

// The account step belongs to the sign-in preview, which only a build that asks for it includes.
beforeEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/app'); vi.stubEnv('VITE_HINT_SHOW_PROFILE_ACCESS', '1'); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllEnvs(); saveLocalAccount.mockClear(); });

const emailField = () => screen.getByTestId('onboarding-email') as HTMLInputElement;
const codeField = () => screen.getByTestId('onboarding-code') as HTMLInputElement;
const authButton = () => screen.getByTestId('button-onboarding-auth');
const newCodeButton = () => screen.getByRole('button', { name: 'Send a new code' });
const shownCode = () => screen.getByText(/^\d{6}$/).textContent ?? '';

// Enter or Space on a focused button: the button holds focus and the browser dispatches click.
function press(button: HTMLElement) { button.focus(); fireEvent.click(button); }
// A tap in WebKit: click is dispatched but the button never takes focus, so focus stays on <body>.
function tap(button: HTMLElement) { fireEvent.click(button); }

async function reachAccountStep(email = 'Robin@Example.test') {
  const view = render(<OnboardingGate><p>Inside Hint</p></OnboardingGate>);
  fireEvent.click(screen.getByTestId('button-start-onboarding'));
  fireEvent.change(screen.getByTestId('onboarding-name'), { target: { value: 'Robin Example' } });
  fireEvent.change(screen.getByTestId('onboarding-birth-month'), { target: { value: '04' } });
  fireEvent.change(screen.getByTestId('onboarding-birth-day'), { target: { value: '09' } });
  fireEvent.change(screen.getByTestId('onboarding-birth-year'), { target: { value: '1990' } });
  fireEvent.click(screen.getByTestId('button-save-onboarding-profile'));
  fireEvent.click(await screen.findByTestId('onboarding-focus-self'));
  fireEvent.click(screen.getByTestId('button-save-onboarding-focus'));
  fireEvent.change(emailField(), { target: { value: email } });
  return view;
}

it.each([
  ['a keyboard press that leaves focus on the button', press],
  ['a tap that leaves focus on the page body', tap],
])('moves focus into the new code field after %s', async (_label, activate) => {
  await reachAccountStep();
  activate(authButton());
  expect(document.activeElement).toBe(codeField());
});

it('returns focus to the emptied code field after a replacement code, even when the digits repeat', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5); // every request yields 550000
  await reachAccountStep();
  press(authButton());
  fireEvent.change(codeField(), { target: { value: '55' } });
  press(newCodeButton());
  expect(shownCode()).toBe('550000');
  expect(codeField().value).toBe('');
  expect(document.activeElement).toBe(codeField());
});

it('leaves focus where the user put it while the code is edited and the gate re-renders', async () => {
  const view = await reachAccountStep();
  press(authButton());
  fireEvent.change(codeField(), { target: { value: '12' } });
  expect(document.activeElement).toBe(codeField());

  newCodeButton().focus(); // Tab onward without activating
  fireEvent.change(codeField(), { target: { value: '123' } }); // value changes while focus is elsewhere (autofill)
  view.rerender(<OnboardingGate><p>Inside Hint</p></OnboardingGate>);
  expect(document.activeElement).toBe(newCodeButton());

  authButton().focus();
  view.rerender(<OnboardingGate><p>Inside Hint</p></OnboardingGate>);
  expect(document.activeElement).toBe(authButton());
  expect(codeField().value).toBe('123');
});

it('keeps focus in the email field when an email edit withdraws the code, then focuses the next code field', async () => {
  await reachAccountStep();
  press(authButton());
  emailField().focus();
  fireEvent.change(emailField(), { target: { value: 'robin.two@example.test' } });
  expect(screen.queryByTestId('onboarding-code')).toBeNull();
  expect(document.activeElement).toBe(emailField());

  press(authButton());
  expect(document.activeElement).toBe(codeField());
});

it('does not show a code field or move focus for an invalid email', async () => {
  await reachAccountStep('robin');
  press(authButton());
  expect(screen.getByRole('alert').textContent).toBe('Enter a valid email address.');
  expect(screen.queryByTestId('onboarding-code')).toBeNull();
  expect(document.activeElement).toBe(authButton());
});

it('keeps a wrong code and the user\'s focus for recovery, then verifies the right code', async () => {
  await reachAccountStep();
  press(authButton());
  const wrong = shownCode() === '000000' ? '111111' : '000000';
  fireEvent.change(codeField(), { target: { value: wrong } });
  press(authButton());
  expect(screen.getByRole('alert').textContent).toBe('That code does not match. Try the six digits shown below.');
  expect(codeField().value).toBe(wrong);
  expect(document.activeElement).toBe(authButton());

  fireEvent.change(codeField(), { target: { value: shownCode() } });
  press(authButton());
  expect(screen.getByText('Inside Hint')).toBeTruthy();
  expect(screen.queryByTestId('onboarding-flow')).toBeNull();
  expect(saveLocalAccount).toHaveBeenCalledWith(expect.objectContaining({ provider: 'email', identifier: 'robin@example.test', email: 'robin@example.test' }));
});
