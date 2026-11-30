import { renderTabShell } from '../../ui/advanced/tab-shell';
import type { TabShellHandle } from '../../ui/advanced/tab-shell';
import type { AppContext } from './context';

/** Containers of every panel; the view modules render into them. */
export interface Layout {
  tabs: TabShellHandle;
  /** The YouTube card is shared by both modes (a quick tile may open it in the kids view). */
  youtubeRoot: HTMLElement;
  simpleRoot: HTMLElement;
  advancedRoot: HTMLElement;
  /** Parental gate dialog and the modal dialogs of the advanced mode. */
  gateRoot: HTMLElement;
  dialogRoot: HTMLElement;
  /** Big media access notice at the top of the kids view. */
  kidsNoticeRoot: HTMLElement;
  start: {
    /** The share banner renders here; the feedback line sits right below it. */
    shareRoot: HTMLElement;
    /** Backup reminder and media access banner at the top of the start tab. */
    noticeRoot: HTMLElement;
    scanRoot: HTMLElement;
    simulatorRoot: HTMLElement;
    recentRoot: HTMLElement;
    mediaRoot: HTMLElement;
    sleepRoot: HTMLElement;
  };
  libraryRoot: HTMLElement;
  history: { historyRoot: HTMLElement; diagnosticsRoot: HTMLElement };
  settings: {
    statusRoot: HTMLElement;
    mediaFoldersRoot: HTMLElement;
    settingsRoot: HTMLElement;
    kidsRoot: HTMLElement;
    backupRoot: HTMLElement;
    privacyRoot: HTMLElement;
  };
  /** One-line feedback under the share banner (assignment results and errors). */
  showFeedback(text: string): void;
  /** Called when a tab is selected (the views refresh their lists). */
  onTabSelected(listener: () => void): void;
}

const div = (): HTMLDivElement => document.createElement('div');

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined; // blocked storage: the first tab is shown after every start
  }
}

/**
 * Creates the page skeleton: two exclusive views (kids = simple, administration = advanced) and, inside the
 * advanced one, the four tabs (Start & Scan, Library, History & Diagnostics, Settings & Data).
 */
export function createLayout(ctx: AppContext): Layout {
  const youtubeRoot = div();
  youtubeRoot.className = 'mx-auto max-w-md px-4';
  const simpleRoot = div();
  const kidsNoticeRoot = div();
  kidsNoticeRoot.className = 'mx-auto max-w-md px-4 pt-4';
  simpleRoot.append(kidsNoticeRoot);
  const advancedRoot = div();
  const gateRoot = div();
  const dialogRoot = div();
  ctx.root.append(youtubeRoot, simpleRoot, advancedRoot, gateRoot, dialogRoot);

  const tabListeners: Array<() => void> = [];
  const tabs = renderTabShell(advancedRoot, {
    storage: safeStorage(),
    onSelect: () => {
      for (const listener of tabListeners) listener();
    },
  });

  const shareBlock = div();
  const start = {
    noticeRoot: div(),
    shareRoot: div(),
    scanRoot: div(),
    simulatorRoot: div(),
    recentRoot: div(),
    mediaRoot: div(),
    sleepRoot: div(),
  };
  const libraryRoot = div();
  const history = { historyRoot: div(), diagnosticsRoot: div() };
  const settings = {
    statusRoot: div(),
    mediaFoldersRoot: div(),
    settingsRoot: div(),
    kidsRoot: div(),
    backupRoot: div(),
    privacyRoot: div(),
  };
  const feedback = document.createElement('p');
  feedback.setAttribute('role', 'status');
  feedback.className = 'text-sm font-medium';
  shareBlock.append(start.shareRoot, feedback);
  tabs.panels.start.append(
    start.noticeRoot,
    shareBlock,
    start.scanRoot,
    start.simulatorRoot,
    start.recentRoot,
    start.mediaRoot,
    start.sleepRoot,
  );
  tabs.panels.library.append(libraryRoot);
  tabs.panels.history.append(history.historyRoot, history.diagnosticsRoot);
  tabs.panels.settings.append(
    settings.statusRoot,
    settings.mediaFoldersRoot,
    settings.settingsRoot,
    settings.kidsRoot,
    settings.backupRoot,
    settings.privacyRoot,
  );

  return {
    tabs,
    youtubeRoot,
    simpleRoot,
    advancedRoot,
    gateRoot,
    dialogRoot,
    kidsNoticeRoot,
    start,
    libraryRoot,
    history,
    settings,
    showFeedback: (text) => {
      feedback.textContent = text;
    },
    onTabSelected: (listener) => {
      tabListeners.push(listener);
    },
  };
}
