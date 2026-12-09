import test from 'node:test';
import assert from 'node:assert/strict';
import type { SerializedDockview } from '@acaprino/sigrid/dock';
import { DOCK_COMPONENT, layoutFromDock, layoutToDock, sameDockStructure } from '../src/layout-tree.ts';
import { emptyWorkspace, reduceWorkspaceLayout, tabGroups, type LayoutAction, type WorkspaceLayout } from '../src/workspace-model.ts';

type DockGridNode = SerializedDockview['grid']['root'];
type DockLeafData = DockGridNode['data'] extends infer Data ? Exclude<Data, unknown[]> : never;

const terminal = (id: string, threadId: string | null = null) => ({ id, resource: { kind: 'terminal' as const, instanceId: null, threadId, profileId: null }, hidden: false });
const apply = (layout: WorkspaceLayout, action: LayoutAction) => { const result = reduceWorkspaceLayout(layout, action); assert.ok(result.ok, JSON.stringify(result)); return result.layout; };
const describe = (view: { id: string }) => ({ title: `Tab ${view.id}` });

/** Two panes side by side: a and b in the first, c in the second. */
function sample(): WorkspaceLayout {
  let layout = emptyWorkspace();
  layout = apply(layout, { type: 'add-view', groupId: 'group-main', view: terminal('a') });
  layout = apply(layout, { type: 'add-view', groupId: 'group-main', view: terminal('b') });
  layout = apply(layout, { type: 'split', groupId: 'group-main', view: terminal('c'), axis: 'columns', side: 'after', newGroupId: 'g-c', newSplitId: 's-c' });
  return apply(layout, { type: 'focus', groupId: 'g-c' });
}

test('an empty layout serializes to null, and an empty dock restores an empty layout', () => {
  const empty = emptyWorkspace();
  assert.equal(layoutToDock(empty, describe), null);
  const restored = layoutFromDock(sample(), null);
  assert.ok(restored.ok);
  if (!restored.ok) return;
  assert.deepEqual(restored.value.views, []);
  assert.equal(restored.value.root.kind, 'group');
  assert.equal(restored.value.root.id, 'group-main');
});

test('the layout is a Dockview grid: columns are a horizontal root branch, every tab is named by the app', () => {
  const dock = layoutToDock(sample(), describe, { width: 1000, height: 600 });
  assert.ok(dock);
  assert.equal(dock.grid.orientation, 'HORIZONTAL');
  assert.equal(dock.grid.root.type, 'branch');
  assert.equal(dock.activeGroup, 'g-c');
  assert.equal(dock.panels.a?.title, 'Tab a');
  assert.equal(dock.panels.a?.contentComponent, DOCK_COMPONENT);
  const children = dock.grid.root.data as DockGridNode[];
  assert.deepEqual(children.map(child => (child.data as DockLeafData).views), [['a', 'b'], ['c']]);
});

test('a dock that nobody changed is the same layout apart from what the dock cannot hold', () => {
  const layout = sample();
  const dock = layoutToDock(layout, describe);
  assert.ok(dock);
  const result = layoutFromDock(layout, dock);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.deepEqual(tabGroups(result.value.root).map(group => [group.id, group.tabs, group.activeTabId]), tabGroups(layout.root).map(group => [group.id, group.tabs, group.activeTabId]));
  assert.equal(result.value.focusedGroupId, 'g-c');
  assert.deepEqual(result.value.views, layout.views);
});

test('a tab moved in Dockview to the other pane is moved in the layout, and the views are the layout\'s own', () => {
  const layout = sample();
  const dock = layoutToDock(layout, describe)!;
  const [first, second] = dock.grid.root.data as DockGridNode[];
  const moved: SerializedDockview = {
    ...dock,
    grid: {
      ...dock.grid,
      root: {
        ...dock.grid.root,
        data: [
          { ...first!, data: { ...(first!.data as DockLeafData), views: ['b'], activeView: 'b' } },
          { ...second!, data: { ...(second!.data as DockLeafData), views: ['c', 'a'], activeView: 'a' } },
        ],
      },
    },
  };
  const result = layoutFromDock(layout, moved);
  assert.ok(result.ok);
  if (!result.ok) return;
  const groups = tabGroups(result.value.root);
  assert.deepEqual(groups.map(group => group.tabs), [['b'], ['c', 'a']]);
  assert.deepEqual(result.value.views.map(view => view.id).sort(), ['a', 'b', 'c']);
});

test('a tab closed in the dock leaves the layout, and a pane left empty is folded away', () => {
  const layout = sample();
  const dock = layoutToDock(layout, describe)!;
  const [first] = dock.grid.root.data as DockGridNode[];
  const { c: _removed, ...restPanels } = dock.panels;
  const closed: SerializedDockview = {
    ...dock,
    panels: restPanels,
    grid: { ...dock.grid, root: { ...dock.grid.root, data: [first!] } },
  };
  const result = layoutFromDock(layout, closed);
  assert.ok(result.ok, JSON.stringify(result));
  if (!result.ok) return;
  assert.deepEqual(result.value.views.map(view => view.id).sort(), ['a', 'b']);
  assert.equal(result.value.root.kind, 'group', 'one pane is left: no split');
});

test('a view that was saved hidden comes back as a tab, and a tab the layout does not know is refused', () => {
  let layout = sample();
  layout = apply(layout, { type: 'hide', viewId: 'b', hidden: true });
  const dock = layoutToDock(layout, describe)!;
  const result = layoutFromDock(layout, dock);
  assert.ok(result.ok);
  if (result.ok) assert.equal(result.value.views.find(view => view.id === 'b')?.hidden, false);
  const [first, second] = dock.grid.root.data as DockGridNode[];
  const foreign: SerializedDockview = {
    ...dock,
    panels: { ...dock.panels, nope: { id: 'nope', contentComponent: DOCK_COMPONENT, title: 'x' } },
    grid: {
      ...dock.grid,
      root: {
        ...dock.grid.root,
        data: [
          { ...first!, data: { id: 'x', views: ['nope'], activeView: 'nope' } },
          second!,
        ],
      },
    },
  };
  assert.equal(layoutFromDock(layout, foreign).ok, false);
});

test('a pane divided vertically inside a horizontal root gets a nested row split with preserved weights', () => {
  const layout = sample();
  const dock = layoutToDock(layout, describe, { width: 1000, height: 600 })!;
  const [first, second] = dock.grid.root.data as DockGridNode[];
  const divided: SerializedDockview = {
    ...dock,
    grid: {
      ...dock.grid,
      root: {
        ...dock.grid.root,
        data: [
          { ...first!, size: 400, data: { ...(first!.data as DockLeafData), views: ['a'], activeView: 'a' } },
          {
            type: 'branch',
            size: 600,
            data: [
              { ...second!, size: 200 },
              { type: 'leaf', size: 400, data: { id: 'pane-9', views: ['b'], activeView: 'b' } },
            ],
          },
        ],
      },
    },
  };
  const result = layoutFromDock(layout, divided);
  assert.ok(result.ok, JSON.stringify(result));
  if (!result.ok) return;
  assert.deepEqual(tabGroups(result.value.root).map(group => group.id), ['group-main', 'g-c', 'pane-9']);
  assert.equal(result.value.root.kind, 'split');
  if (result.value.root.kind !== 'split') return;
  assert.equal(result.value.root.axis, 'columns');
  assert.deepEqual(result.value.root.weights, [400, 600]);
  const nested = result.value.root.children[1];
  assert.equal(nested?.kind, 'split');
  if (nested?.kind !== 'split') return;
  assert.equal(nested.axis, 'rows');
  assert.deepEqual(nested.weights, [200, 400]);
});

test('nested splits on the same axis flatten cleanly for Dockview and keep proportional sizes', () => {
  let layout = sample();
  layout = apply(layout, { type: 'split', groupId: 'g-c', view: terminal('d'), axis: 'columns', side: 'after', newGroupId: 'g-d', newSplitId: 's-d' });
  const dock = layoutToDock(layout, describe, { width: 800, height: 600 })!;
  assert.equal(dock.grid.orientation, 'HORIZONTAL');
  const leaves = dock.grid.root.data as DockGridNode[];
  assert.equal(leaves.length, 3);
  assert.deepEqual(leaves.map(leaf => (leaf.data as DockLeafData).id), ['group-main', 'g-c', 'g-d']);
  assert.deepEqual(leaves.map(leaf => leaf.size), [400, 200, 200]);
});

test('sameDockStructure distinguishes focus/maximize changes from structural changes', () => {
  const base = sample();
  const refocused = apply(base, { type: 'focus', groupId: 'group-main' });
  const maximized = apply(base, { type: 'maximize', groupId: 'g-c' });
  const added = apply(base, { type: 'add-view', groupId: 'g-c', view: terminal('d') });
  assert.equal(sameDockStructure(base, refocused), true);
  assert.equal(sameDockStructure(base, maximized), true);
  assert.equal(sameDockStructure(base, added), false);
});
