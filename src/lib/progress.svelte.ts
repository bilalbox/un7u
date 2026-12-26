/**
 * Thin Svelte 5 reactive adapter over the plain-TypeScript LearnerProgress core.
 * Exposes the exact same narrow LearnerProgress interface while keeping Svelte
 * runes out of domain logic and storage adapters.
 */
import { drills, lessons } from '../content';
import { catalog } from './catalog';
import { askedIn } from './examples';
import {
  openLearnerProgress,
  type LearnerProgress,
  type ProgressCurriculum,
  type ProgressEvent,
} from './progress';
import { createBrowserStorage, type Storage } from './storage';

export const appStorage: Storage = createBrowserStorage();

export const appCurriculum: ProgressCurriculum = {
  lessons,
  drills,
  askedIn,
  authoredKeys: (id) => catalog.authoredKeys(id),
  drillKeysForLesson: (id) => catalog.drillKeysForLesson(id),
  drillKey: (passageId, wordIndex) => catalog.keyOf({ kind: 'drill', passageId, wordIndex }),
  isActiveKey: (key) => catalog.isActiveKey(key),
};

export function createReactiveProgress(core: LearnerProgress): LearnerProgress {
  let qVer = $state(0);
  let lVer = $state(0);
  let wVer = $state(0);
  let hVer = $state(0);
  let dVer = $state(0);

  core.subscribe((bucket) => {
    if (bucket === 'questions' || bucket === 'all') qVer++;
    if (bucket === 'lessons' || bucket === 'all') lVer++;
    if (bucket === 'words' || bucket === 'all') wVer++;
    if (bucket === 'hints' || bucket === 'all') hVer++;
    if (bucket === 'durability' || bucket === 'all') dVer++;
  });

  return {
    get durable() {
      void dVer;
      return core.durable;
    },
    snapshot() {
      void qVer;
      void lVer;
      void wVer;
      void hVer;
      return core.snapshot();
    },
    question(key) {
      void qVer;
      return core.question(key);
    },
    missingFor(word) {
      void lVer;
      return core.missingFor(word);
    },
    closedBy(sentenceKey) {
      void lVer;
      return core.closedBy(sentenceKey);
    },
    canPractise(lesson, exampleId) {
      void lVer;
      return core.canPractise(lesson, exampleId);
    },
    record(event: ProgressEvent) {
      core.record(event);
    },
    flush: () => core.flush(),
    exportBackup() {
      void qVer;
      void lVer;
      void wVer;
      void hVer;
      return core.exportBackup();
    },
    importBackup: (json) => core.importBackup(json),
    reset: () => core.reset(),
    subscribe: (listener) => core.subscribe(listener),
  };
}

let activeCore: LearnerProgress | null = null;
let ready: Promise<LearnerProgress> | null = null;
let boundVer = $state(0);

export async function loadProgress(): Promise<LearnerProgress> {
  if (!ready) {
    ready = openLearnerProgress({ storage: appStorage, curriculum: appCurriculum }).then((core) => {
      activeCore = createReactiveProgress(core);
      boundVer++;
      return activeCore;
    });
  }
  return ready;
}

const current = (): LearnerProgress => {
  void boundVer;
  if (!activeCore) throw new Error('Progress was accessed before loadProgress() completed');
  return activeCore;
};

/** App-wide reactive LearnerProgress proxy (initialized in `main.ts` before mount). */
export const progress: LearnerProgress = {
  get durable() {
    return current().durable;
  },
  snapshot: () => current().snapshot(),
  question: (key) => current().question(key),
  missingFor: (word) => current().missingFor(word),
  closedBy: (key) => current().closedBy(key),
  canPractise: (lesson, exampleId) => current().canPractise(lesson, exampleId),
  record: (event) => current().record(event),
  flush: () => current().flush(),
  exportBackup: () => current().exportBackup(),
  importBackup: (json) => current().importBackup(json),
  reset: () => current().reset(),
  subscribe: (listener) => current().subscribe(listener),
};
