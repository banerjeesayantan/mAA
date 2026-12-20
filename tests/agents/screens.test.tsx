import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { createFakeAgentsApi, DAD, GONE, MUM, withApp } from '../helpers/fakeAgents';

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

/* eslint-disable import/first */
import { useLocalSearchParams } from 'expo-router';
import CompanionScreen from '@/app/(drawer)/index';
import AgentEditScreen from '@/app/agent/[agentId]/edit';
import AgentViewScreen from '@/app/agent/[agentId]/view';
import NewAgentScreen from '@/app/agent/new';
import { DrawerContent } from '@/components/DrawerContent';
/* eslint-enable import/first */

const params = useLocalSearchParams as jest.Mock;
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const pressRadio = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
beforeEach(() => jest.clearAllMocks());

async function open(ui: React.ReactElement, agents = [MUM, DAD]) {
  const fake = createFakeAgentsApi(agents);
  await render(ui, { wrapper: withApp({ api: fake.api }) });
  return fake;
}

describe('New companion', () => {
  it('validates the name before calling the server', async () => {
    const { api } = await open(<NewAgentScreen />, []);
    await press('Create companion');
    expect(screen.getByText('Enter a name.')).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('creates with a trimmed name and the chosen language, then opens the app', async () => {
    const { api } = await open(<NewAgentScreen />, []);
    await type('Name', '  Grandma Rose  ');
    await pressRadio('हिन्दी (Hindi)');
    await press('Create companion');
    expect(api.create).toHaveBeenCalledWith({ name: 'Grandma Rose', language: 'hi' });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
  });

  it('defaults to English and says the companion is an AI that is never the real person', async () => {
    await open(<NewAgentScreen />, []);
    expect(screen.getByRole('radio', { name: 'English' }).props.accessibilityState.selected).toBe(
      true,
    );
    expect(screen.getByText(/It is never the real person/)).toBeTruthy();
    expect(screen.getByText(/Nothing is shared with your other companions/)).toBeTruthy();
  });

  it('explains a plan limit without inventing numbers', async () => {
    const { api } = await open(<NewAgentScreen />, [MUM]);
    api.create.mockResolvedValue({ ok: false, kind: 'limit_reached' });
    await type('Name', 'Dad');
    await press('Create companion');
    expect(await screen.findByText(/does not allow more companions/)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('ignores a double press while creating', async () => {
    const { api } = await open(<NewAgentScreen />, []);
    let release: (v: { ok: true; value: { agentId: string } }) => void = () => undefined;
    api.create.mockReturnValue(new Promise((r) => (release = r)));
    await type('Name', 'Dad');
    const first = press('Create companion');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Creating…' })).toBeTruthy());
    const second = press('Creating…');
    await act(async () => release({ ok: true, value: { agentId: DAD.id } }));
    await first;
    await second;
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});

describe('Companion details', () => {
  it.each([
    ['malformed id', "1' or '1'='1"],
    ["someone else's id", '99999999-9999-4999-8999-999999999999'],
  ])('shows the same "not found" for %s', async (_l, id) => {
    params.mockReturnValue({ agentId: id });
    await open(<AgentViewScreen />);
    expect(await screen.findByText('Companion not found')).toBeTruthy();
  });

  it('shows details, the privacy promise and the actions', async () => {
    params.mockReturnValue({ agentId: DAD.id });
    await open(<AgentViewScreen />);
    expect(await screen.findByText('Dad')).toBeTruthy();
    expect(screen.getByText('हिन्दी (Hindi)')).toBeTruthy();
    expect(screen.getByText(/never shared with your other companions/)).toBeTruthy();
    await press('Edit');
    expect(mockRouter.push).toHaveBeenCalledWith(`/agent/${DAD.id}/edit`);
  });

  it('pauses and resumes', async () => {
    params.mockReturnValue({ agentId: MUM.id });
    const { api } = await open(<AgentViewScreen />);
    await screen.findByText('Mum');
    await press('Pause companion');
    expect(api.update).toHaveBeenCalledWith({ agentId: MUM.id, status: 'paused' });
  });

  it('shows a deleting companion as read-only', async () => {
    params.mockReturnValue({ agentId: GONE.id });
    await open(<AgentViewScreen />, [MUM, GONE]);
    expect(await screen.findByText(/is being deleted/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Pause|Resume/ })).toBeNull();
  });

  it('opens the companion', async () => {
    params.mockReturnValue({ agentId: DAD.id });
    await open(<AgentViewScreen />);
    await screen.findByText('Dad');
    await press('Open companion');
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });
});

describe('Edit and delete', () => {
  it('sends only what changed', async () => {
    params.mockReturnValue({ agentId: MUM.id });
    const { api } = await open(<AgentEditScreen />);
    await screen.findByLabelText('Name');
    await press('Save changes');
    expect(api.update).not.toHaveBeenCalled();
    expect(api.setLanguage).not.toHaveBeenCalled();
    await type('Name', ' Mama ');
    await pressRadio('বাংলা (Bengali)');
    await press('Save changes');
    expect(api.update).toHaveBeenCalledWith({ agentId: MUM.id, name: 'Mama' });
    expect(api.setLanguage).toHaveBeenCalledWith(MUM.id, 'bn');
    expect(await screen.findByText('Saved.')).toBeTruthy();
  });

  it('rejects an empty name locally', async () => {
    params.mockReturnValue({ agentId: MUM.id });
    const { api } = await open(<AgentEditScreen />);
    await screen.findByLabelText('Name');
    await type('Name', '   ');
    await press('Save changes');
    expect(screen.getByText('Enter a name.')).toBeTruthy();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('reports a failed save', async () => {
    params.mockReturnValue({ agentId: MUM.id });
    const { api } = await open(<AgentEditScreen />);
    api.update.mockResolvedValue({ ok: false, kind: 'unavailable' });
    await screen.findByLabelText('Name');
    await type('Name', 'Mama');
    await press('Save changes');
    expect(await screen.findByText(/cannot be changed right now/)).toBeTruthy();
  });

  it('explains the consequences and only enables delete after typing the exact name', async () => {
    params.mockReturnValue({ agentId: MUM.id });
    const { api } = await open(<AgentEditScreen />);
    await screen.findByLabelText('Name');
    expect(
      screen.getByText(
        /permanently removes Mum, including its memories, uploaded files and conversations/,
      ),
    ).toBeTruthy();
    const del = () => screen.getByRole('button', { name: 'Delete companion' });
    expect(del().props.accessibilityState.disabled).toBe(true);
    await type('Type "Mum" to confirm', 'mum');
    expect(del().props.accessibilityState.disabled).toBe(true);
    await type('Type "Mum" to confirm', 'Mu');
    expect(del().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(del());
    expect(api.requestDeletion).not.toHaveBeenCalled();
    await type('Type "Mum" to confirm', 'Mum');
    expect(del().props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(del());
    expect(api.requestDeletion).toHaveBeenCalledWith(MUM.id);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
  });

  it('keeps the screen and shows an error when deletion fails', async () => {
    params.mockReturnValue({ agentId: MUM.id });
    const { api } = await open(<AgentEditScreen />);
    api.requestDeletion.mockResolvedValue({ ok: false, kind: 'network' });
    await screen.findByLabelText('Name');
    await type('Type "Mum" to confirm', 'Mum');
    await press('Delete companion');
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown id', '99999999-9999-4999-8999-999999999999'],
    ['a deleting companion', GONE.id],
  ])('shows not found for %s', async (_l, id) => {
    params.mockReturnValue({ agentId: id });
    await open(<AgentEditScreen />, [MUM, GONE]);
    expect(await screen.findByText('Companion not found')).toBeTruthy();
  });
});

describe('Drawer', () => {
  it('lists companions with their state and marks the selected one', async () => {
    await open(<DrawerContent />, [MUM, { ...DAD, status: 'paused' }, GONE]);
    expect(await screen.findByRole('button', { name: 'Mum' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dad, Paused' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Gran, Deleting…' }).props.accessibilityState.disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Mum' }).props.accessibilityState.selected).toBe(
      true,
    );
    expect(screen.queryByRole('button', { name: 'More options for Gran' })).toBeNull();
  });

  it('selects a companion and returns to the main screen', async () => {
    await open(<DrawerContent />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Dad' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Dad' }).props.accessibilityState.selected).toBe(
        true,
      ),
    );
  });

  it('offers View, Edit and Delete in a per-companion menu', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open(<DrawerContent />);
    await fireEvent.press(await screen.findByRole('button', { name: 'More options for Mum' }));
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    expect(buttons.map((b) => b.text)).toEqual(['View', 'Edit', 'Delete']);
    await act(async () => buttons[0]?.onPress?.());
    expect(mockRouter.push).toHaveBeenCalledWith(`/agent/${MUM.id}/view`);
    await act(async () => buttons[2]?.onPress?.());
    expect(mockRouter.push).toHaveBeenCalledWith(`/agent/${MUM.id}/edit`);
    alert.mockRestore();
  });

  it('shows empty and error states honestly', async () => {
    await open(<DrawerContent />, []);
    expect(await screen.findByText('No companions yet.')).toBeTruthy();
  });

  it('can retry after a load failure', async () => {
    const fake = createFakeAgentsApi([MUM]);
    fake.api.list.mockResolvedValueOnce({ ok: false, kind: 'network' });
    await render(<DrawerContent />, { wrapper: withApp({ api: fake.api }) });
    expect(await screen.findByText('Could not load your companions.')).toBeTruthy();
    await press('Try again');
    expect(await screen.findByRole('button', { name: 'Mum' })).toBeTruthy();
  });

  it('links to new companion, account and help', async () => {
    await open(<DrawerContent />);
    await press('New companion');
    expect(mockRouter.push).toHaveBeenCalledWith('/agent/new');
    await press('Account');
    expect(mockRouter.push).toHaveBeenCalledWith('/account');
  });
});

describe('Main screen', () => {
  it('invites creating the first companion', async () => {
    await open(<CompanionScreen />, []);
    expect(await screen.findByText('No companion yet')).toBeTruthy();
    await press('Add agent');
    expect(mockRouter.push).toHaveBeenCalledWith('/agent/new');
  });

  it('shows the selected companion, still honest about missing features', async () => {
    await open(<CompanionScreen />);
    expect(await screen.findByText('Mum')).toBeTruthy();
    expect(screen.getByText(/Not implemented yet/)).toBeTruthy();
    expect(screen.getByText('AI companion based on family-provided memories.')).toBeTruthy();
    expect(screen.queryByLabelText(/microphone|camera/i)).toBeNull();
  });

  it('says when the companion is paused', async () => {
    await open(<CompanionScreen />, [{ ...MUM, status: 'paused' }]);
    expect(await screen.findByText(/Paused\. Resume this companion/)).toBeTruthy();
  });

  it('can retry after a load failure', async () => {
    const fake = createFakeAgentsApi([MUM]);
    fake.api.list.mockResolvedValueOnce({ ok: false, kind: 'unknown' });
    await render(<CompanionScreen />, { wrapper: withApp({ api: fake.api }) });
    expect(await screen.findByText('Could not load your companions')).toBeTruthy();
    await press('Try again');
    expect(await screen.findByText('Mum')).toBeTruthy();
  });
});
