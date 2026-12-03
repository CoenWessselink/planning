import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {DEMO_SECTORS} from '../../../demo/functions/_demo_core.js';

const read = path => readFileSync(new URL('../../../' + path, import.meta.url), 'utf8');
const branches = JSON.parse(read('website/branches.json'));
const sandbox = {window:{}, Date, Intl};
vm.runInNewContext(read('js/demo/fixtures.js'), sandbox);
const fixtures = sandbox.window.CWSDemoFixtures;

test('every advertised branch opens the same named projects, departments and tasks in the protected demo', () => {
  assert.deepEqual(branches.map(branch => branch.slug), DEMO_SECTORS.map(sector => sector.id));
  assert.equal(branches.length, 11);
  const projectNames = new Set();
  for (const branch of branches) {
    const fixture = fixtures.sectors[branch.slug];
    assert.ok(fixture, branch.slug);
    assert.equal(branch.name, fixture.name, branch.slug + ' display name');
    assert.deepEqual(branch.projects, Array.from(fixture.projects), branch.slug + ' projects');
    assert.deepEqual(branch.phases, Array.from(fixture.departments), branch.slug + ' departments');
    assert.deepEqual(branch.tasks, Array.from(fixture.tasks), branch.slug + ' tasks');
    assert.equal(branch.group, fixture.group, branch.slug + ' filter group');
    branch.projects.forEach(name => projectNames.add(name));
    const state = fixtures.create(branch.slug, new Date('2027-01-05T12:00:00Z'));
    assert.equal(state.meta.fictitious, true);
    assert.equal(state.meta.demoAnchor, '2027-01-04');
    assert.equal(state.projects.order.length, 3);
    assert.equal(state.resources.order.length, 8);
    assert.ok(branch.exercise.some(line => branch.projects.some(name => line.includes(name))), branch.slug + ' exercise names a real demo project');
  }
  assert.equal(projectNames.size, 33);
});
