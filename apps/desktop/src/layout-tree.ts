// The saved layout of the window (`workspace-model.ts`, kept as it was so that the layouts people saved still load) as the
// serialized layout that Sigrid's `Dock` draws and changes (`SerializedDockview`), and back. Pure: no window, no React,
// and type-only imports from Sigrid so Node tests run without a bundler.
//
// What Dockview does not say stays with the layout: the views (what each tab is: a terminal of a session, a team map, the
// files...), the pane that fills the area and each group's last usable size. What Dockview cannot hold is normalized by
// `layoutFromDock`:
//  - `hidden`: a view is either a tab or closed, so every view of a layout that was saved hidden is a tab;
//  - `collapsed`: a pane is either there or closed;
//  - `lastUsableSize`: kept for a pane that stays, a default for one that is new.
import type { DockTabParams, SerializedDockview } from '@acaprino/sigrid/dock';
import type { IconName } from '@acaprino/sigrid/primitives';
import {
  emptyWorkspace, parseWorkspaceLayout, tabGroups,
  type LayoutNode, type LayoutResult, type PanelView, type SplitNode, type TabGroup, type WorkspaceLayout,
} from './workspace-model.ts';

/** The single panel component key registered on Sigrid's `Dock`. */
export const DOCK_COMPONENT = 'pane';

/** A tab of the dock: what a view is, and how it is named. `kind` is the kind of the view's resource (a terminal, a team map...). */
export interface PaneTab {
  id: string;
  title: string;
  icon?: IconName | undefined;
  closable?: boolean | undefined;
  /** The colour of the thread the tab belongs to (one of Sigrid's 18), when that thread is on. */
  color?: string | undefined;
  kind: PanelView['resource']['kind'];
  /** The session a terminal tab stands for, when it stands for one. */
  threadId: string | null;
}

/** The parameters stored on each Dockview panel for its tab header and body. */
export type PaneParams = DockTabParams & {
  readonly kind: PanelView['resource']['kind'];
  readonly threadId: string | null;
};

/** Live visibility and focus of a tab inside its pane, read from `DockviewPanelApi`. */
export interface TabState {
  readonly groupId: string;
  readonly active: boolean;
  readonly focused: boolean;
  readonly visible: boolean;
}

/** How a tab is named and drawn, given the view: the controllers know (a session's name, a thread's colour). */
export type DescribeView = (view: PanelView) => Pick<PaneTab, 'title' | 'icon' | 'closable' | 'color'>;

type DockOrientation = SerializedDockview['grid']['orientation'];
type DockGridNode = SerializedDockview['grid']['root'];
type DockLeafData = DockGridNode['data'] extends infer Data ? Exclude<Data, unknown[]> : never;

const HORIZONTAL = 'HORIZONTAL' as DockOrientation;
const VERTICAL = 'VERTICAL' as DockOrientation;
const orthogonal = (orientation: DockOrientation): DockOrientation => (orientation === HORIZONTAL ? VERTICAL : HORIZONTAL);
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;

/** Flattens nested splits that share one axis so every Dockview grid level alternates HORIZONTAL and VERTICAL. */
function flattenSplit(split: SplitNode): { children: LayoutNode[]; weights: number[] } {
  const children: LayoutNode[] = [];
  const weights: number[] = [];
  for (let i = 0; i < split.children.length; i++) {
    const child = split.children[i]!;
    const weight = split.weights[i] ?? 1;
    if (child.kind === 'split' && child.axis === split.axis) {
      const nested = flattenSplit(child);
      const total = nested.weights.reduce((sum, item) => sum + item, 0) || nested.children.length || 1;
      for (let j = 0; j < nested.children.length; j++) {
        children.push(nested.children[j]!);
        weights.push(weight * ((nested.weights[j] ?? 1) / total));
      }
    } else {
      children.push(child);
      weights.push(weight);
    }
  }
  return { children, weights };
}

/** The layout as a `SerializedDockview` for Sigrid's `Dock`, or null when the window holds no open tab. */
export function layoutToDock(
  layout: WorkspaceLayout,
  describe: DescribeView,
  viewport: { width: number; height: number } = { width: 1200, height: 800 },
): SerializedDockview | null {
  const width = Math.max(1, Math.round(viewport.width));
  const height = Math.max(1, Math.round(viewport.height));
  const views = new Map(layout.views.map(view => [view.id, view]));
  const panels: SerializedDockview['panels'] = {};
  const groupIds = new Set<string>();

  const toLeaf = (group: TabGroup, alongParent: number): DockGridNode | null => {
    const tabs: string[] = [];
    for (const id of group.tabs) {
      const view = views.get(id);
      if (!view) continue;
      const info = describe(view);
      const params: PaneParams = {
        icon: info.icon,
        color: info.color,
        closable: info.closable,
        kind: view.resource.kind,
        threadId: view.resource.kind === 'terminal' ? view.resource.threadId : null,
      };
      panels[id] = { id, contentComponent: DOCK_COMPONENT, title: info.title, params };
      tabs.push(id);
    }
    if (tabs.length === 0) return null;
    groupIds.add(group.id);
    const activeView = group.activeTabId !== null && tabs.includes(group.activeTabId) ? group.activeTabId : tabs[0]!;
    return {
      type: 'leaf',
      size: Math.max(1, Math.round(alongParent)),
      data: { id: group.id, views: tabs, activeView } as DockLeafData,
    };
  };

  const toNode = (current: LayoutNode, orientation: DockOrientation, alongParent: number, acrossParent: number): DockGridNode | null => {
    if (current.kind === 'group') return toLeaf(current, alongParent);
    const expected = current.axis === 'columns' ? HORIZONTAL : VERTICAL;
    if (expected !== orientation) {
      const inner = toNode(current, expected, acrossParent, alongParent);
      return inner ? { type: 'branch', size: Math.max(1, Math.round(alongParent)), data: [inner] } : null;
    }
    const { children, weights } = flattenSplit(current);
    const total = weights.reduce((sum, weight) => sum + weight, 0) || children.length || 1;
    const built: DockGridNode[] = [];
    for (let i = 0; i < children.length; i++) {
      const share = acrossParent * ((weights[i] ?? 1) / total);
      const node = toNode(children[i]!, orthogonal(orientation), share, alongParent);
      if (node) built.push(node);
    }
    if (built.length === 0) return null;
    return { type: 'branch', size: Math.max(1, Math.round(alongParent)), data: built };
  };

  if (layout.root.kind === 'group') {
    const leaf = toLeaf(layout.root, width);
    if (!leaf) return null;
    return {
      grid: { orientation: HORIZONTAL, width, height, root: { type: 'branch', size: height, data: [leaf] } },
      panels,
      activeGroup: layout.focusedGroupId !== null && groupIds.has(layout.focusedGroupId) ? layout.focusedGroupId : layout.root.id,
    };
  }

  const orientation: DockOrientation = layout.root.axis === 'columns' ? HORIZONTAL : VERTICAL;
  const alongRoot = orientation === HORIZONTAL ? height : width;
  const acrossRoot = orientation === HORIZONTAL ? width : height;
  const root = toNode(layout.root, orientation, alongRoot, acrossRoot);
  if (!root || Object.keys(panels).length === 0) return null;
  const branchRoot: DockGridNode = root.type === 'branch' ? root : { type: 'branch', size: alongRoot, data: [root] };
  const activeGroup = layout.focusedGroupId !== null && groupIds.has(layout.focusedGroupId) ? layout.focusedGroupId : undefined;
  return {
    grid: { orientation, width, height, root: branchRoot },
    panels,
    ...(activeGroup ? { activeGroup } : {}),
  };
}

/** What the person did in `Dock`, as a saved layout: the views are the previous layout's, in the panes the dock says. */
export function layoutFromDock(
  previous: WorkspaceLayout,
  dock: SerializedDockview | null,
  keep: { focusedGroupId?: string | null; maximizedGroupId?: string | null } = {},
): LayoutResult<WorkspaceLayout> {
  const previousGroups = tabGroups(previous.root);
  const fallbackGroupId = previousGroups[0]?.id ?? 'group-main';
  if (!dock || !dock.grid?.root || !dock.panels || Object.keys(dock.panels).length === 0) {
    return parseWorkspaceLayout(emptyWorkspace(fallbackGroupId));
  }

  const views = new Map(previous.views.map(view => [view.id, view]));
  const before = new Map(previousGroups.map(group => [group.id, group]));
  const inTree: PanelView[] = [];
  const used = new Set<string>();
  const groupIds = new Map<string, string>();
  const claim = (id: string) => { used.add(id); return id; };
  const fresh = (base: string) => {
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    return claim(id);
  };

  // Claim every known tab id first so neither a group id nor a generated split id can collide with a view id.
  for (const id of Object.keys(dock.panels)) claim(id);
  const assignGroups = (node: DockGridNode) => {
    if (node.type === 'leaf') {
      const data = node.data as DockLeafData | undefined;
      const rawId = typeof data?.id === 'string' ? data.id : '';
      if (rawId && ID_PATTERN.test(rawId) && !used.has(rawId)) {
        groupIds.set(rawId, claim(rawId));
      } else {
        const assigned = fresh('group');
        if (rawId) groupIds.set(rawId, assigned);
      }
      return;
    }
    if (Array.isArray(node.data)) node.data.forEach(assignGroups);
  };
  assignGroups(dock.grid.root);

  let missing = false;
  const build = (node: DockGridNode, orientation: DockOrientation, path: readonly number[]): LayoutNode | null => {
    if (node.type === 'leaf') {
      const data = node.data as DockLeafData | undefined;
      const rawTabs = Array.isArray(data?.views) ? data.views : [];
      if (rawTabs.length === 0) return null;
      const rawId = typeof data?.id === 'string' ? data.id : '';
      const groupId = (rawId && groupIds.get(rawId)) || fresh('group');
      const old = before.get(groupId);
      const tabs = rawTabs.map(tabId => {
        const view = views.get(tabId);
        if (!view) { missing = true; return tabId; }
        inTree.push(view.hidden ? { ...view, hidden: false } : view);
        return tabId;
      });
      const activeView = typeof data?.activeView === 'string' ? data.activeView : null;
      return {
        kind: 'group',
        id: groupId,
        tabs,
        activeTabId: activeView !== null && tabs.includes(activeView) ? activeView : tabs[0] ?? null,
        collapsed: false,
        lastUsableSize: old?.lastUsableSize ?? { width: 640, height: 480 },
      };
    }
    const rawChildren = Array.isArray(node.data) ? node.data : [];
    const kept: { node: LayoutNode; weight: number }[] = [];
    for (let i = 0; i < rawChildren.length; i++) {
      const rawChild = rawChildren[i]!;
      const built = build(rawChild, orthogonal(orientation), [...path, i]);
      if (!built) continue;
      const size = typeof rawChild.size === 'number' && Number.isFinite(rawChild.size) && rawChild.size > 0 ? rawChild.size : 1;
      kept.push({ node: built, weight: size });
    }
    if (kept.length === 0) return null;
    if (kept.length === 1) return kept[0]!.node;
    return {
      kind: 'split',
      id: fresh(`split-${path.join('-') || 'root'}`),
      axis: orientation === HORIZONTAL ? 'columns' : 'rows',
      children: kept.map(item => item.node),
      weights: kept.map(item => item.weight),
    };
  };

  const rootOrientation = dock.grid.orientation === VERTICAL ? VERTICAL : HORIZONTAL;
  const root = build(dock.grid.root, rootOrientation, []);
  if (missing) return { ok: false, error: 'unknown-target' };
  if (!root) return parseWorkspaceLayout(emptyWorkspace(fallbackGroupId));

  const groups = tabGroups(root);
  const usable = (id: string | null | undefined) => id != null && groups.some(group => group.id === id && group.activeTabId !== null);
  const resolveGroup = (id: string | null | undefined) => (id ? groupIds.get(id) ?? id : null);
  const wantedFocus = resolveGroup(keep.focusedGroupId ?? dock.activeGroup ?? previous.focusedGroupId);
  const focusedGroupId = usable(wantedFocus) ? wantedFocus : groups.find(group => group.activeTabId !== null)?.id ?? null;
  const wantedMax = resolveGroup(keep.maximizedGroupId);
  const maximizedGroupId = usable(wantedMax) ? wantedMax : null;
  return parseWorkspaceLayout({ version: 1, root, views: inTree, focusedGroupId, maximizedGroupId });
}

/** Whether two layouts have the same panes, tabs, order and split weights (ignoring focus, active tab and maximize). */
export function sameDockStructure(a: WorkspaceLayout, b: WorkspaceLayout): boolean {
  if (a === b) return true;
  const sameNode = (left: LayoutNode, right: LayoutNode): boolean => {
    if (left.kind !== right.kind) return false;
    if (left.kind === 'group' && right.kind === 'group') {
      return left.id === right.id && left.tabs.length === right.tabs.length && left.tabs.every((tab, i) => tab === right.tabs[i]);
    }
    if (left.kind === 'split' && right.kind === 'split') {
      return left.axis === right.axis
        && left.children.length === right.children.length
        && left.weights.length === right.weights.length
        && left.weights.every((weight, i) => weight === right.weights[i])
        && left.children.every((child, i) => sameNode(child, right.children[i]!));
    }
    return false;
  };
  return sameNode(a.root, b.root);
}

/** The icon of a tab, by what it holds. */
export const TAB_ICONS: Record<PanelView['resource']['kind'], IconName> = {
  terminal: 'terminal', team: 'graph', chat: 'mail', browser: 'globe', files: 'file', markdown: 'file', preview: 'file',
  sessions: 'history', acp: 'terminal', companion: 'terminal', 'mini-app': 'layout',
};
