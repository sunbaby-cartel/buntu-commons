const test = require('node:test');
const assert = require('node:assert/strict');

const adminId = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
const memberId = '60e979a8-2570-4bb7-ad55-dce5a208e336';
const admin = { id: adminId, authVersion: 0 };
const member = { id: memberId, authVersion: 0 };
function fakeStore() {
  const accounts = new Map([
    [adminId, { id: adminId, role: 'ADMIN', active: true, authVersion: 0 }],
    [memberId, { id: memberId, role: 'MEMBER', active: true, authVersion: 0, passwordHash: 'private' }],
  ]);
  const audit = [];
  const tx = {
    findAccount: async id => accounts.get(id) ?? null,
    countActiveAdministrators: async () => [...accounts.values()].filter(a => a.role === 'ADMIN' && a.active).length,
    updateAccount: async (id, update) => { const value = { ...accounts.get(id), ...update }; accounts.set(id, value); return value; },
    recordAudit: async entry => { audit.push(entry); },
  };
  return { accounts, audit, withAdminMutationLock: async work => work(tx) };
}

test('only an active administrator can change roles and statuses', async () => {
  const { AccountAdministration } = await import('../dist/users/account-administration.js');
  const store = fakeStore();
  const service = new AccountAdministration(store);
  assert.equal((await service.update(member, memberId, { role: 'ADMIN' })).kind, 'forbidden');
  assert.equal((await service.update({ ...admin, authVersion: 1 }, memberId, { role: 'ADMIN' })).kind, 'forbidden');
  assert.equal((await service.update(admin, memberId, { role: 'ADMIN', passwordHash: 'x' })).kind, 'invalid');
  assert.equal((await service.update(admin, memberId, {})).kind, 'invalid');
  const result = await service.update(admin, memberId, { role: 'STAFF' });
  assert.equal(result.kind, 'updated');
  assert.deepEqual(result.account, { id: memberId, role: 'STAFF', active: true, authVersion: 1 });
  assert.deepEqual(store.audit, [{ actorId: adminId, targetId: memberId, roleChanged: true, activeChanged: false }]);
  assert.equal((await service.update(admin, memberId, { role: 'STAFF' })).kind, 'unchanged');
  assert.equal(store.audit.length, 1);
  store.accounts.get(adminId).active = false;
  assert.equal((await service.update(admin, memberId, { active: false })).kind, 'forbidden');
});

test('last active administrator cannot be demoted or disabled', async () => {
  const { AccountAdministration } = await import('../dist/users/account-administration.js');
  const store = fakeStore();
  const service = new AccountAdministration(store);
  assert.equal((await service.update(admin, adminId, { role: 'MEMBER' })).kind, 'last-admin');
  assert.equal((await service.update(admin, adminId, { active: false })).kind, 'last-admin');
  assert.equal(store.audit.length, 0);
  assert.equal((await service.update(admin, memberId, { role: 'ADMIN' })).kind, 'updated');
  assert.equal((await service.update(admin, adminId, { active: false })).kind, 'updated');
  assert.equal(store.accounts.get(adminId).authVersion, 1);
});
