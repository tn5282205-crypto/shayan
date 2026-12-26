import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeleteDirectChat,
  applyDeleteGroup,
  applyLeaveGroup,
  removeChatFromClientState,
  restoreDirectChatForUser,
  shouldSeedStarterChat,
  userCanAccessChat,
  type ChatActionStore,
} from './chatActions';

function makeStore(): ChatActionStore {
  return {
    users: {
      'user-1': { id: 'user-1', starterSeeded: true },
      'user-2': { id: 'user-2', starterSeeded: true },
      'contact-maya': { id: 'contact-maya' },
    },
    chats: {
      'dm-1-maya': {
        id: 'dm-1-maya',
        name: 'Maya Lin',
        isGroup: false,
        memberIds: ['user-1', 'contact-maya'],
        updatedAt: 1000,
      },
      'dm-1-2': {
        id: 'dm-1-2',
        name: 'Alex',
        isGroup: false,
        memberIds: ['user-1', 'user-2'],
        updatedAt: 1000,
      },
      'group-general-lounge': {
        id: 'group-general-lounge',
        name: 'General Lounge',
        isGroup: true,
        memberIds: ['*', 'contact-maya'],
        updatedAt: 1000,
      },
      'group-da': {
        id: 'group-da',
        name: 'da',
        isGroup: true,
        memberIds: ['user-1', 'user-2'],
        updatedAt: 1000,
      },
    },
    messages: {
      'dm-1-maya': [
        { id: 'm1', chatId: 'dm-1-maya', senderId: 'contact-maya', readBy: ['contact-maya'] },
      ],
      'dm-1-2': [
        { id: 'm2', chatId: 'dm-1-2', senderId: 'user-2', readBy: ['user-2'] },
      ],
      'group-general-lounge': [
        { id: 'm3', chatId: 'group-general-lounge', senderId: 'contact-maya', readBy: ['contact-maya'] },
      ],
      'group-da': [
        { id: 'm4', chatId: 'group-da', senderId: 'user-1', readBy: ['user-1'] },
      ],
    },
  };
}

test('userCanAccessChat respects membership, deletedFor, and leftUserIds', () => {
  const store = makeStore();
  assert.equal(userCanAccessChat(store.chats['group-general-lounge'], 'user-1'), true);
  assert.equal(userCanAccessChat(store.chats['group-da'], 'user-1'), true);
  assert.equal(userCanAccessChat(store.chats['group-da'], 'user-3'), false);

  store.chats['group-general-lounge'].leftUserIds = ['user-1'];
  assert.equal(userCanAccessChat(store.chats['group-general-lounge'], 'user-1'), false);
  assert.equal(userCanAccessChat(store.chats['group-general-lounge'], 'user-2'), true);
});

test('shouldSeedStarterChat seeds only once per user', () => {
  assert.equal(shouldSeedStarterChat(undefined), true);
  assert.equal(shouldSeedStarterChat({ id: 'u1' }), true);
  assert.equal(shouldSeedStarterChat({ id: 'u1', starterSeeded: true }), false);
});

test('applyDeleteDirectChat removes starter contact DM globally and stays inaccessible on refresh', () => {
  const store = makeStore();
  const res = applyDeleteDirectChat(store, 'dm-1-maya', 'user-1');
  assert.equal(res.ok, true);
  assert.equal(store.chats['dm-1-maya'], undefined);
  assert.equal(store.messages['dm-1-maya'], undefined);
});

test('applyDeleteDirectChat between two real users hides chat for deleter only until both delete', () => {
  const store = makeStore();
  const res1 = applyDeleteDirectChat(store, 'dm-1-2', 'user-1');
  assert.equal(res1.ok, true);
  if (res1.ok) assert.equal(res1.removedGlobally, false);
  assert.equal(userCanAccessChat(store.chats['dm-1-2'], 'user-1'), false);
  assert.equal(userCanAccessChat(store.chats['dm-1-2'], 'user-2'), true);
  assert.deepEqual(store.messages['dm-1-2'][0].deletedFor, ['user-1']);

  const res2 = applyDeleteDirectChat(store, 'dm-1-2', 'user-2');
  assert.equal(res2.ok, true);
  if (res2.ok) assert.equal(res2.removedGlobally, true);
  assert.equal(store.chats['dm-1-2'], undefined);
});

test('restoreDirectChatForUser restores hidden DM when explicitly reopened via New chat', () => {
  const store = makeStore();
  applyDeleteDirectChat(store, 'dm-1-2', 'user-1');
  assert.equal(userCanAccessChat(store.chats['dm-1-2'], 'user-1'), false);

  const restored = restoreDirectChatForUser(store.chats['dm-1-2'], 'user-1', 2000);
  assert.equal(restored, true);
  assert.equal(userCanAccessChat(store.chats['dm-1-2'], 'user-1'), true);
  assert.equal(store.chats['dm-1-2'].updatedAt, 2000);
});

test('applyLeaveGroup removes user from both wildcard and explicit groups without deleting for others', () => {
  const store = makeStore();
  const resWild = applyLeaveGroup(store, 'group-general-lounge', 'user-1');
  assert.equal(resWild.ok, true);
  assert.equal(userCanAccessChat(store.chats['group-general-lounge'], 'user-1'), false);
  assert.equal(userCanAccessChat(store.chats['group-general-lounge'], 'user-2'), true);

  const resExplicit = applyLeaveGroup(store, 'group-da', 'user-1');
  assert.equal(resExplicit.ok, true);
  assert.equal(userCanAccessChat(store.chats['group-da'], 'user-1'), false);
  assert.equal(userCanAccessChat(store.chats['group-da'], 'user-2'), true);
  assert.deepEqual(store.chats['group-da'].memberIds, ['user-2']);
});

test('applyDeleteGroup permanently removes the group and messages', () => {
  const store = makeStore();
  const res = applyDeleteGroup(store, 'group-da', 'user-1');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.targets, ['user-1', 'user-2']);
  }
  assert.equal(store.chats['group-da'], undefined);
  assert.equal(store.messages['group-da'], undefined);
});

test('removeChatFromClientState clears deleted chat and activeChatId safely', () => {
  const next = removeChatFromClientState({
    chats: [{ id: 'a' }, { id: 'b' }],
    messagesByChat: { a: [1], b: [2] },
    activeChatId: 'a',
    chatId: 'a',
  });
  assert.deepEqual(next.chats, [{ id: 'b' }]);
  assert.deepEqual(next.messagesByChat, { b: [2] });
  assert.equal(next.activeChatId, null);

  const keepActive = removeChatFromClientState({
    chats: [{ id: 'a' }, { id: 'b' }],
    messagesByChat: { a: [1], b: [2] },
    activeChatId: 'b',
    chatId: 'a',
  });
  assert.equal(keepActive.activeChatId, 'b');
});
