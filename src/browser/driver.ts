/**
 * Drives one build of the demo app in Chromium. The app is served from memory on a made-up host and
 * every other request is blocked, so a run needs no network and can reach nothing else (REQ-BLIND-002).
 */
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { findTarget, formatNode, type Action, type PageNode, type Target } from "../lib/snapshot.ts";
import { buildApp } from "./build-app.ts";
import { readPage } from "./read-page.ts";

const HOST = "http://lakeside.test/";
const ACTION_TIMEOUT_MS = 2_000;

export class Driver {
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private errors: string[] = [];
  private nodes: PageNode[] = [];
  /** Every bug switch the app has looked at since the last reset. Never shown to the explorer. */
  readonly asked = new Set<string>();
  /** Skips Playwright's wait for elements to stop moving. Nothing in the app moves. */
  quick = false;
  private readonly browser: Browser;
  private readonly html: string;
  private readonly build: string;

  private constructor(browser: Browser, html: string, build: string) {
    this.browser = browser;
    this.html = html;
    this.build = build;
  }

  static async launch(): Promise<{ browser: Browser; html: string }> {
    const [browser, html] = await Promise.all([chromium.launch(), buildApp()]);
    return { browser, html };
  }

  /** Opens a build ("planted", "clean", …) with empty storage. */
  static async open(shared: { browser: Browser; html: string }, build: string): Promise<Driver> {
    const driver = new Driver(shared.browser, shared.html, build);
    await driver.reset();
    return driver;
  }

  private get live(): Page {
    if (!this.page) throw new Error("The browser is closed");
    return this.page;
  }

  /** A new visitor: empty storage, front page. */
  async reset(): Promise<void> {
    await this.context?.close();
    this.context = await this.browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1.5 });
    await this.context.route("**/*", (route) =>
      route.request().url() === HOST ? route.fulfill({ contentType: "text/html", body: this.html }) : route.abort(),
    );
    // tsx compiles named functions with a __name helper that the page doesn't have.
    await this.context.addInitScript(`globalThis.__name = (f) => f; globalThis.LAKESIDE_BUILD = ${JSON.stringify(this.build)};`);
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(ACTION_TIMEOUT_MS);
    this.errors = [];
    this.asked.clear();
    this.page.on("pageerror", (error) => this.errors.push(`page error: ${error.name}: ${error.message}`));
    await this.page.goto(HOST);
    await this.read();
  }

  /** The page as lines of text, plus any script errors since the last action. */
  async read(): Promise<string[]> {
    this.nodes = await this.live.evaluate(readPage);
    for (const bug of await this.live.evaluate(() => [...globalThis.LAKESIDE_ASKED])) this.asked.add(bug);
    return this.lines();
  }

  lines(): string[] {
    const route = this.live.url().slice(HOST.length) || "#/";
    return [`page: ${route}`, ...this.nodes.map(formatNode), ...this.errors];
  }

  get visible(): readonly PageNode[] {
    return this.nodes;
  }

  /** Does one action and returns the new page. Throws when the target isn't there or can't take it. */
  async act(action: Action): Promise<string[]> {
    if ("target" in action && !findTarget(this.nodes, action.target)) throw new Error(`No ${action.target.role} "${action.target.name}" on this page`);
    this.errors = [];
    if (action.do === "open") {
      await this.live.evaluate((route) => { location.hash = route; }, action.route);
    } else if (action.do === "reload") {
      await this.live.reload();
    } else {
      const field = this.live.locator(`[data-ref="${findTarget(this.nodes, action.target)?.ref ?? ""}"]`);
      if (action.do === "click") {
        // A person can click a disabled button: nothing happens.
        if (await field.isEnabled()) await field.click({ force: this.quick });
      } else if (action.do === "fill") await field.fill(action.value);
      else await field.selectOption({ label: action.value });
    }
    // hashchange fires in a later task than the click that caused it.
    await this.live.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 0))));
    return this.read();
  }

  async screenshot(): Promise<Buffer> {
    return this.live.screenshot({ type: "jpeg", quality: 72 });
  }

  async close(): Promise<void> {
    await this.context?.close();
    this.context = null;
    this.page = null;
  }
}

export interface Replay {
  /** The page after the last action. */
  lines: string[];
  /** Actions that couldn't be done in this build. */
  failed: number;
  /** The bug switches the app looked at on the way. */
  asked: ReadonlySet<string>;
}

let running = 0;
const waiting: (() => void)[] = [];

/** At most 6 replays at once, so slow machines don't hit action timeouts. */
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 6) await new Promise<void>((go) => waiting.push(go));
  else running += 1;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

/** Repeats recorded actions from a fresh start in another build (REQ-SCORE-002). */
export function replay(shared: { browser: Browser; html: string }, build: string, actions: readonly Action[]): Promise<Replay> {
  return inTurn(() => replayNow(shared, build, actions));
}

async function replayNow(shared: { browser: Browser; html: string }, build: string, actions: readonly Action[]): Promise<Replay> {
  const driver = await Driver.open(shared, build);
  driver.quick = true;
  let failed = 0;
  try {
    for (const action of actions) await driver.act(action).catch(() => { failed += 1; });
    return { lines: await driver.read(), failed, asked: driver.asked };
  } finally {
    await driver.close();
  }
}

export type { Action, Target };
