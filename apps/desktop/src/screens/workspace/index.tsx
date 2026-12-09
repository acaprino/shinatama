// WORKSPACE. The pane area of the Workspace view: Sigrid's `Dock` (`@acaprino/sigrid/dock`) over the layout the controller
// keeps. A terminal in each tab of a session (`terminal-tab.tsx`: Sigrid's `Terminal`, fed by `app.terminals`), and beside
// the terminals the tabs of a thread's team map and conversation, of a browser page and of a file opened in a pane. Every
// tab stays mounted (`defaultRenderer="always"` and `reuseExistingPanels`) while it is moved or hidden, so a terminal keeps
// running and keeps what it printed. In a narrow window one pane is shown at a time (the one the person works in), and a
// row of buttons above it goes to another.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useMedia, useWords } from '@acaprino/sigrid';
import {
  Dock, DockGroupActions, DockTab, useDockTitle,
  type DockviewApi, type DockviewPanelApi, type GetTabContextMenuItemsParams,
  type IDockviewHeaderActionsProps, type IDockviewPanelHeaderProps, type IDockviewPanelProps,
  type ReactContextMenuItemConfig, type SerializedDockview,
} from '@acaprino/sigrid/dock';
import { Empty } from '@acaprino/sigrid/components';
import { Button, Cell, Cluster, Column, Icon, ToggleGroup, ToggleGroupItem, Tooltip } from '@acaprino/sigrid/primitives';
import {
  DOCK_COMPONENT, TAB_ICONS, sameDockStructure,
  type DescribeView, type PaneParams, type TabState,
} from '../../layout-tree.ts';
import type { WorkspaceLayout } from '../../workspace-model.ts';
import { useApp, useController } from '../../hooks.ts';
import { threadOfChatView, threadOfTeamView } from '../../view-ids.ts';
import { BrowserTab } from '../browser/index.tsx';
import { Team } from '../team/index.tsx';
import { FileTab } from './file-tab.tsx';
import { TerminalFind } from './terminal-find.tsx';
import { startTerminalDrops } from './terminal-io.ts';
import { TerminalTab } from './terminal-tab.tsx';
import { ThreadChat } from './thread-chat.tsx';

/** Under this width (the shell's own step) the panes are shown one at a time. */
const NARROW = '(width < 620px)';

/** Live tab state inside Dockview (`groupId`, `active`, `focused`, `visible`). */
function useTabState(api: DockviewPanelApi): TabState {
  const subscribe = useCallback((notify: () => void) => {
    const subscriptions = [
      api.onDidActiveChange(notify),
      api.onDidActiveGroupChange(notify),
      api.onDidGroupChange(notify),
      api.onDidVisibilityChange(notify),
    ];
    return () => { subscriptions.forEach(subscription => subscription.dispose()); };
  }, [api]);
  const snapshot = useCallback(
    () => `${api.group.id}\0${api.isActive ? '1' : '0'}\0${api.isGroupActive ? '1' : '0'}\0${api.isVisible ? '1' : '0'}`,
    [api],
  );
  const key = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => {
    const [groupId = '', active, focused, visible] = key.split('\0');
    return { groupId, active: active === '1', focused: focused === '1', visible: visible === '1' };
  }, [key]);
}

function PaneBody({ api, params }: IDockviewPanelProps) {
  const app = useApp();
  const ui = useController(app.ui);
  const state = useTabState(api);
  const title = useDockTitle(api);
  const view = app.layout.view(api.id);
  const kind = view?.resource.kind ?? (params as PaneParams | undefined)?.kind;
  switch (kind) {
    case 'terminal': return <TerminalTab id={api.id} state={state} />;
    case 'chat': return <ThreadChat threadId={threadOfChatView(api.id) ?? ''} state={state} />;
    // The map keeps drawing and reading its team only while its tab is shown.
    case 'team': return state.visible && ui.view === 'workspace' ? <Team threadId={threadOfTeamView(api.id) ?? ''} /> : null;
    case 'browser': return <BrowserTab viewId={api.id} visible={state.visible} />;
    case 'files': return <FileTab viewId={api.id} />;
    default: return <Empty fill title={title} description="This kind of tab has no screen in this window." />;
  }
}

/** Tab header wrapping Sigrid's `DockTab` so close clicks and middle presses go through `app.threads.closeTab` (asking before stopping live sessions). */
function PaneTabHeader(props: IDockviewPanelHeaderProps) {
  const app = useApp();
  const words = useWords().dock;
  const title = useDockTitle(props.api);
  const params = (props.params ?? {}) as Partial<PaneParams>;
  const canClose = params.closable !== false;
  const middle = useRef(false);
  return (
    <Cluster
      gap="xs"
      align="center"
      wrap={false}
      onPointerDown={event => { middle.current = event.button === 1; }}
      onPointerUp={event => {
        if (middle.current && event.button === 1 && canClose) {
          event.preventDefault();
          app.threads.closeTab(props.api.id);
        }
        middle.current = false;
      }}
      onPointerLeave={() => { middle.current = false; }}
    >
      <DockTab {...props} closable={false} />
      {canClose ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={words.close(title)}
          tabIndex={-1}
          onPointerDown={event => event.stopPropagation()}
          onClick={event => { event.stopPropagation(); app.threads.closeTab(props.api.id); }}
        >
          <Icon name="close" />
        </Button>
      ) : null}
    </Cluster>
  );
}

/** Group bar actions: a `+` button to open a new session in this pane, beside Sigrid's own group actions. */
function GroupHeaderActions(props: IDockviewHeaderActionsProps) {
  const app = useApp();
  return (
    <Cluster gap="xs" align="center" wrap={false}>
      <Tooltip label="New session">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="New session"
          onPointerDown={event => event.stopPropagation()}
          onClick={() => { void app.opens.newSession('thread', props.group.id); }}
        >
          <Icon name="plus" />
        </Button>
      </Tooltip>
      <DockGroupActions {...props} />
    </Cluster>
  );
}

const COMPONENTS = { [DOCK_COMPONENT]: PaneBody };

/** Applies the desired maximized group on `api`, or exits maximize when none is wanted. */
function applyMaximize(api: DockviewApi, targetId: string | null): void {
  if (targetId) {
    const group = api.getGroup(targetId);
    const panel = group?.activePanel ?? group?.panels[0];
    if (panel && !group?.api.isMaximized()) api.maximizeGroup(panel);
  } else if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  }
}

export function Workspace() {
  const app = useApp();
  const layout = useController(app.layout);
  useController(app.ui);
  useController(app.threads);
  useController(app.terminals);
  useController(app.chat);
  useController(app.opens);
  useController(app.browser);
  useController(app.fileTabs);
  const words = useWords().dock;
  const narrow = useMedia(NARROW);
  const [api, setApi] = useState<DockviewApi | null>(null);

  const syncing = useRef(false);
  const syncedLayout = useRef<WorkspaceLayout | null>(null);
  const appliedFromDock = useRef<WorkspaceLayout | null>(null);
  const narrowRef = useRef(narrow);
  narrowRef.current = narrow;

  // Files and folders dropped on the window paste their paths into the terminal under the pointer.
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    void startTerminalDrops().then(off => { if (gone) off(); else stop = off; }, () => {});
    return () => { gone = true; stop?.(); };
  }, []);

  const describe: DescribeView = useCallback(view => {
    const color = app.threads.tabTone(view.id) ?? undefined;
    return {
      title: app.threads.tabTitle(view),
      icon: color ? undefined : TAB_ICONS[view.resource.kind],
      closable: true,
      color,
    };
  }, [app]);

  const initialDock = useMemo(() => layout.dock(describe), []);
  const groups = layout.groups.filter(group => group.activeTabId !== null);

  const onReady = useCallback((ready: DockviewApi) => {
    syncedLayout.current = app.layout.layout;
    const targetMax = narrowRef.current
      ? (app.layout.groups.filter(group => group.activeTabId !== null).length > 1 ? app.layout.focusedGroup() : null)
      : app.layout.maximizedId;
    if (targetMax) {
      syncing.current = true;
      try { applyMaximize(ready, targetMax); } finally { syncing.current = false; }
    }
    setApi(ready);
  }, [app]);

  // Immediate Dockview -> controller updates for active tab, active group and maximize changes.
  useEffect(() => {
    if (!api) return;
    const subscriptions = [
      api.onDidActivePanelChange(event => {
        if (syncing.current || event.origin === 'api' || !event.panel) return;
        const { id, group } = event.panel;
        const known = app.layout.groupOf(id);
        if (!known || known.id !== group.id) return;
        if (app.layout.layout.focusedGroupId !== group.id || known.activeTabId !== id) {
          app.layout.change({ type: 'activate', groupId: group.id, viewId: id });
          appliedFromDock.current = app.layout.layout;
        }
      }),
      api.onDidActiveGroupChange(group => {
        if (syncing.current || !group) return;
        if (app.layout.groups.some(candidate => candidate.id === group.id) && app.layout.layout.focusedGroupId !== group.id) {
          app.layout.focus(group.id);
          appliedFromDock.current = app.layout.layout;
        }
      }),
      api.onDidMaximizedGroupChange(({ group, isMaximized }) => {
        if (syncing.current || narrowRef.current) return;
        const nextMax = isMaximized ? group.id : null;
        if (app.layout.maximizedId !== nextMax && (nextMax === null || app.layout.groups.some(candidate => candidate.id === nextMax))) {
          app.layout.maximize(nextMax);
          appliedFromDock.current = app.layout.layout;
        }
      }),
    ];
    return () => { subscriptions.forEach(subscription => subscription.dispose()); };
  }, [api, app]);

  const onLayoutChange = useCallback((next: SerializedDockview) => {
    if (syncing.current || next.grid.width === 0 || next.grid.height === 0 || (api && (api.width === 0 || api.height === 0))) return;
    const maxGroup = api?.groups.find(group => group.api.isMaximized())?.id ?? null;
    app.layout.applyDock(next, {
      focusedGroupId: api?.activeGroup?.id ?? next.activeGroup ?? null,
      maximizedGroupId: narrowRef.current ? app.layout.maximizedId : maxGroup,
    });
    appliedFromDock.current = app.layout.layout;
  }, [api, app]);

  // Controller -> Dockview sync (structural updates preserve mounted panels via `reuseExistingPanels`,
  // focus/active/maximize updates apply directly, and live titles/colours update panels in place).
  useEffect(() => {
    if (!api) return;
    const current = layout.layout;
    const desiredMax = narrow ? (groups.length > 1 ? layout.focusedGroup() : null) : layout.maximizedId;

    if (current !== syncedLayout.current && current !== appliedFromDock.current) {
      const previous = syncedLayout.current;
      syncing.current = true;
      try {
        if (previous && sameDockStructure(previous, current)) {
          for (const group of layout.groups) {
            if (group.activeTabId) {
              const panel = api.getPanel(group.activeTabId);
              if (panel && !panel.api.isActive) panel.api.setActive();
            }
          }
          const focused = layout.groups.find(group => group.id === current.focusedGroupId);
          if (focused?.activeTabId) api.getPanel(focused.activeTabId)?.api.setActive();
        } else {
          const nextDock = layout.dock(describe, { width: api.width || 1200, height: api.height || 800 });
          if (nextDock === null) api.clear();
          else api.fromJSON(nextDock, { reuseExistingPanels: true });
        }
        applyMaximize(api, desiredMax);
      } finally {
        syncing.current = false;
      }
      syncedLayout.current = current;
    } else {
      syncedLayout.current = current;
      const currentMax = api.groups.find(group => group.api.isMaximized())?.id ?? null;
      if (currentMax !== desiredMax) {
        syncing.current = true;
        try { applyMaximize(api, desiredMax); } finally { syncing.current = false; }
      }
    }

    // Keep live titles, icons and thread colours current without rebuilding the layout.
    for (const panel of api.panels) {
      const view = layout.view(panel.id);
      if (!view) continue;
      const info = describe(view);
      if (panel.api.title !== info.title) panel.api.setTitle(info.title);
      const now = (panel.params ?? {}) as Partial<PaneParams>;
      if (now.icon !== info.icon || now.color !== info.color || now.closable !== info.closable) {
        panel.api.updateParameters({ icon: info.icon, color: info.color, closable: info.closable });
      }
    }
  });

  const getTabContextMenuItems = useCallback(
    ({ panel, group, api: dockApi }: GetTabContextMenuItemsParams): ('separator' | ReactContextMenuItemConfig)[] => {
      const items: ('separator' | ReactContextMenuItemConfig)[] = [];
      const view = app.layout.view(panel.id);
      const kind = view?.resource.kind ?? (panel.params as Partial<PaneParams> | undefined)?.kind;
      const thread = kind === 'chat' ? threadOfChatView(panel.id) : kind === 'team' ? threadOfTeamView(panel.id) : app.threads.tabWorkset(panel.id)?.id ?? null;
      if (kind === 'terminal' && app.terminals.get(panel.id)) {
        items.push({ label: 'Find in terminal', action: () => app.terminals.openFind(panel.id) });
      }
      if (thread) {
        items.push({ label: 'Thread settings', action: () => app.ui.openPanel({ kind: 'thread', threadId: thread }) });
      }
      if (items.length > 0) items.push('separator');
      const others = group.panels.filter(other => other !== panel);
      const all = [...group.panels];
      items.push(
        { label: words.close(panel.title ?? ''), action: () => app.threads.closeTab(panel.id) },
        { label: words.closeOthers, action: () => { others.forEach(other => app.threads.closeTab(other.id)); }, disabled: others.length === 0 },
        { label: words.closeAll, action: () => { all.forEach(each => app.threads.closeTab(each.id)); }, disabled: all.length === 0 },
      );
      if (!narrowRef.current && group.api.location.type === 'grid') {
        items.push(
          'separator',
          group.api.isMaximized()
            ? { label: words.restore, action: () => group.api.exitMaximized() }
            : { label: words.maximize, action: () => group.api.maximize(), disabled: dockApi.groups.length < 2 },
        );
      }
      return items;
    },
    [app, words],
  );

  const panes = (
    <Dock
      label="Terminals"
      components={COMPONENTS}
      defaultTabComponent={PaneTabHeader}
      rightHeaderActionsComponent={GroupHeaderActions}
      defaultRenderer="always"
      disableFloatingGroups
      groupActions={narrow ? false : ['maximize']}
      layout={initialDock ?? undefined}
      onReady={onReady}
      onLayoutChange={onLayoutChange}
      layoutDelay={150}
      getTabContextMenuItems={getTabContextMenuItems}
      empty={(
        <Empty
          fill
          title="No open tabs"
          description="Open a session or choose a thread from the sidebar."
          action={<Button variant="outline" onClick={() => { void app.opens.newSession('thread'); }}>New session</Button>}
        />
      )}
    />
  );
  return (
    <>
      <Column fill gap="xs">
        {narrow && groups.length > 1 ? (
          <Cluster gap="xs" pad="xs">
            <ToggleGroup aria-label="Panes" value={layout.focusedGroup()} onValueChange={groupId => layout.focus(groupId)}>
              {groups.map((group, index) => <ToggleGroupItem key={group.id} value={group.id}>{`Pane ${index + 1}`}</ToggleGroupItem>)}
            </ToggleGroup>
          </Cluster>
        ) : null}
        <Cell grow>{panes}</Cell>
      </Column>
      <TerminalFind />
    </>
  );
}
